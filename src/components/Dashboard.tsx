import React, { useState, useEffect, useCallback } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useWallets } from '@privy-io/react-auth';
import {
  useSwitchChain,
  useChainId,
  useAccount,
  useBalance,
  useReadContract,
  usePublicClient,
} from 'wagmi';
import { formatUnits, encodeFunctionData, maxUint256 } from 'viem';
import { useSmartWallet } from '../hooks/useSmartWallet';
import { useSmartWalletTransactions } from '../hooks/useSmartWalletTransactions';
import { OnrampTransak } from './OnrampTransak';
import {
  fetchSwapTransactions,
  fetchBridgeTransactions,
} from '../utils/backend';

export function Dashboard() {
  const { user, logout, ready } = usePrivy();
  const { wallets } = useWallets();
  const { switchChain } = useSwitchChain();
  const chainId = useChainId();
  const { connector } = useAccount();
  const publicClient = usePublicClient();
  const {
    smartWallet,
    smartWalletInfo,
    isLoading: isSmartWalletLoading,
    error: smartWalletError,
    balance: smartWalletBalance,
    refresh: refreshSmartWallet,
    sendBatchTransactions,
  } = useSmartWallet();

  // Get token address from environment
  const tokenAddress = process.env.REACT_APP_ERC20_TOKEN_ADDRESS || '';
  const hypeToken = (process.env.REACT_APP_HYPE_TOKEN_ADDRESS ||
    '') as `0x${string}`;
  const usdt0Token = (process.env.REACT_APP_USDT0_TOKEN_ADDRESS ||
    '') as `0x${string}`;
  const arbitrumUsdtToken = (process.env
    .REACT_APP_ARBITRUM_USDT_TOKEN_ADDRESS ||
    '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9') as `0x${string}`;
  const hyperevmChainId = Number(
    process.env.REACT_APP_HYPEREVM_CHAIN_ID || '999'
  );
  const arbitrumChainId = 42161;

  const isHypeNative =
    !hypeToken || hypeToken === '0x0000000000000000000000000000000000000000';

  const {
    data: hypeNativeBalance,
    isLoading: isHypeNativeBalanceLoading,
    refetch: refetchHypeNativeBalance,
  } = useBalance({
    address:
      smartWallet?.address && isHypeNative && chainId === 999
        ? (smartWallet.address as `0x${string}`)
        : undefined,
    chainId: chainId === 999 ? 999 : undefined,
    query: {
      enabled: !!smartWallet?.address && isHypeNative && chainId === 999,
    },
  });

  const {
    data: hypeERC20Balance,
    isLoading: isHypeERC20BalanceLoading,
    refetch: refetchHypeERC20Balance,
  } = useReadContract({
    address:
      !isHypeNative && hypeToken ? (hypeToken as `0x${string}`) : undefined,
    abi: [
      {
        name: 'balanceOf',
        type: 'function',
        stateMutability: 'view',
        inputs: [{ name: 'account', type: 'address' }],
        outputs: [{ name: '', type: 'uint256' }],
      },
    ],
    functionName: 'balanceOf',
    args:
      smartWallet?.address && !isHypeNative && hypeToken && chainId === 999
        ? [smartWallet.address as `0x${string}`]
        : undefined,
    query: {
      enabled:
        !!hypeToken &&
        !isHypeNative &&
        !!smartWallet?.address &&
        chainId === 999,
    },
  });

  // Use native balance if HYPE is native token, otherwise use ERC20 balance
  const hypeBalance = isHypeNative
    ? hypeNativeBalance?.value
    : hypeERC20Balance;
  const isHypeBalanceLoading = isHypeNative
    ? isHypeNativeBalanceLoading
    : isHypeERC20BalanceLoading;
  const hypeDecimals = isHypeNative ? 18 : 18;
  const refetchHypeBalance = isHypeNative
    ? refetchHypeNativeBalance
    : refetchHypeERC20Balance;

  // Get USDT0 token balance (ERC20 token)
  const {
    data: usdt0Balance,
    isLoading: isUsdt0BalanceLoading,
    refetch: refetchUsdt0Balance,
  } = useReadContract({
    address: usdt0Token,
    abi: [
      {
        name: 'balanceOf',
        type: 'function',
        stateMutability: 'view',
        inputs: [{ name: 'account', type: 'address' }],
        outputs: [{ name: '', type: 'uint256' }],
      },
    ],
    functionName: 'balanceOf',
    args:
      smartWallet?.address && usdt0Token && chainId === 999
        ? [smartWallet.address as `0x${string}`]
        : undefined,
    query: {
      enabled: !!usdt0Token && !!smartWallet?.address && chainId === 999,
    },
  });

  const { data: usdt0Decimals } = useReadContract({
    address: usdt0Token,
    abi: [
      {
        name: 'decimals',
        type: 'function',
        stateMutability: 'view',
        inputs: [],
        outputs: [{ name: '', type: 'uint8' }],
      },
    ],
    functionName: 'decimals',
    query: {
      enabled: !!usdt0Token,
    },
  });

  // Get ERC20 balance for smart wallet
  const {
    data: smartWalletERC20Balance,
    isLoading: isSmartWalletERC20Loading,
    refetch: refetchSmartWalletERC20,
  } = useReadContract({
    address: tokenAddress as `0x${string}`,
    abi: [
      {
        name: 'balanceOf',
        type: 'function',
        stateMutability: 'view',
        inputs: [{ name: 'account', type: 'address' }],
        outputs: [{ name: '', type: 'uint256' }],
      },
    ],
    functionName: 'balanceOf',
    args:
      smartWallet?.address &&
      (chainId === 11155111 ||
        chainId === 84532 ||
        chainId === 10200 ||
        chainId === 999)
        ? [smartWallet.address as `0x${string}`]
        : undefined,
    query: {
      enabled:
        !!tokenAddress &&
        !!smartWallet?.address &&
        (chainId === 11155111 ||
          chainId === 84532 ||
          chainId === 10200 ||
          chainId === 999),
    },
  });

  // Get token decimals for smart wallet ERC20 balance
  const { data: smartWalletTokenDecimals } = useReadContract({
    address: tokenAddress as `0x${string}`,
    abi: [
      {
        name: 'decimals',
        type: 'function',
        stateMutability: 'view',
        inputs: [],
        outputs: [{ name: '', type: 'uint8' }],
      },
    ],
    functionName: 'decimals',
    query: {
      enabled: !!tokenAddress,
    },
  });
  const {
    executeERC20Transfer,
    isExecuting,
    lastTxHash,
    error: transactionError,
    clearError,
    clearLastTxHash,
  } = useSmartWalletTransactions();
  const [swapLoading, setSwapLoading] = useState(false);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [swapTxHash, setSwapTxHash] = useState<string | null>(null);
  const [swapAmount, setSwapAmount] = useState<string>('');

  // Bridge state
  const [bridgeLoading, setBridgeLoading] = useState(false);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [bridgeTxHash, setBridgeTxHash] = useState<string | null>(null);
  const [bridgeAmount, setBridgeAmount] = useState<string>('');

  // Reset allowances state
  const [resetAllowanceLoading, setResetAllowanceLoading] = useState(false);
  const [resetAllowanceError, setResetAllowanceError] = useState<string | null>(
    null
  );
  const [resetAllowanceTxHash, setResetAllowanceTxHash] = useState<
    string | null
  >(null);

  const executeSwap = useCallback(async () => {
    console.log('[Swap] Starting swap execution...');

    if (!smartWallet?.address) {
      const error = 'No smart wallet connected';
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    // Only validate USDT0 token address (must not be zero address)
    if (
      !hypeToken ||
      !usdt0Token ||
      (usdt0Token === '0x0000000000000000000000000000000000000000' &&
        hypeToken === '0x0000000000000000000000000000000000000000')
    ) {
      const error = `Invalid token addresses. HYPE is native token (can use 0x0000...0000), but USDT0 must be a valid ERC20 address. Current: HYPE=${
        hypeToken || 'NOT SET'
      }, USDT0=${usdt0Token || 'NOT SET'}`;
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    // Validate USDT0 is not zero address (since it's an ERC20 token, not native)
    if (usdt0Token === '0x0000000000000000000000000000000000000000') {
      const error =
        'USDT0 token address cannot be zero address. Please set a valid ERC20 token address.';
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    if (!hypeBalance || hypeBalance === BigInt(0)) {
      const error =
        'No HYPE balance to swap. Please ensure you have HYPE tokens in your smart wallet.';
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    // Validate swap amount input
    const swapAmountNum = parseFloat(swapAmount);
    if (!swapAmount || isNaN(swapAmountNum) || swapAmountNum <= 0) {
      const error = 'Please enter a valid swap amount greater than 0';
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    // Convert input amount (ETH) to wei
    const inputAmountWei = BigInt(Math.floor(swapAmountNum * 1e18));
    if (inputAmountWei > hypeBalance) {
      const error = `Insufficient balance. Available: ${formatUnits(
        hypeBalance,
        18
      )} HYPE, Requested: ${swapAmount} HYPE`;
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    const backendUrl = process.env.REACT_APP_BACKEND_URL;
    if (!backendUrl) {
      const error =
        'Backend URL not configured. Please set REACT_APP_BACKEND_URL in .env file.';
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    try {
      setSwapLoading(true);
      setSwapError(null);
      setSwapTxHash(null);

      // Use input amount in wei
      const amountWei = String(inputAmountWei);
      console.log('[Swap] Parameters:', {
        fromToken: hypeToken,
        toToken: usdt0Token,
        amountWei,
        chainId: hyperevmChainId,
        fromAddress: smartWallet.address,
        backendUrl,
      });

      // Call backend to get swap route
      console.log('[Swap] Calling backend API...');
      const backendResponse = await fetchSwapTransactions({
        fromToken: hypeToken,
        toToken: usdt0Token,
        amountWei,
        chainId: hyperevmChainId,
        fromAddress: smartWallet.address,
      });

      console.log('[Swap] Backend response:', {
        transactionCount: backendResponse.transactions.length,
        routeId: backendResponse.routeId,
      });

      // Execute transactions via Privy smart wallet (user signs)
      console.log('[Swap] Executing transactions via Privy smart wallet...');
      const txHash = await sendBatchTransactions(
        backendResponse.transactions.map((t) => {
          // Convert hex value to decimal string (ether units) if value exists
          // Backend returns value in hex format (e.g., "0x38d7ea4c68000")
          // parseEther expects decimal string (e.g., "0.001")
          let valueStr: string | undefined;
          if (t.value) {
            // Check if value is hex string
            if (t.value.startsWith('0x')) {
              // Convert hex to BigInt (wei), then to ether string
              const weiValue = BigInt(t.value);
              valueStr = formatUnits(weiValue, 18); // Convert wei to ether string
            } else {
              // Already a decimal string, use as-is
              valueStr = t.value;
            }
          }

          return {
            to: t.to,
            data: t.data,
            value: valueStr,
          };
        }),
        (h: string) => {
          console.log('[Swap] Transaction submitted:', h);
          setSwapTxHash(h);
          // Refresh balances after successful swap
          setTimeout(() => {
            refetchHypeBalance();
            refetchUsdt0Balance();
            refetchSmartWalletERC20();
          }, 3000); // Wait 3 seconds for transaction to be indexed
        },
        (e: string) => {
          console.error('[Swap] Transaction error:', e);

          // Decode common Solidity error messages for better UX
          let userFriendlyError = e;
          if (
            e.includes('Slippage limit exceeded') ||
            e.includes('insufficient output amount')
          ) {
            userFriendlyError =
              'Swap failed due to slippage protection. The price moved unfavorably. ' +
              'Try increasing the slippage tolerance or try again in a moment. ' +
              `Current slippage: ${(
                Number(process.env.REACT_APP_LIFI_SLIPPAGE || '0.01') * 100
              ).toFixed(1)}%`;
          } else if (e.includes('insufficient balance')) {
            userFriendlyError =
              'Insufficient balance for this swap. Please check your token balance.';
          } else if (e.includes('allowance')) {
            userFriendlyError =
              'Token approval required. Please approve the token first.';
          }

          setSwapError(userFriendlyError);
        }
      );

      if (txHash) {
        console.log('[Swap] Swap completed successfully:', txHash);
        setSwapTxHash(txHash);
      }
    } catch (e: any) {
      const errorMessage = e?.message || 'Swap failed';
      console.error('[Swap] Error:', e);
      setSwapError(errorMessage);
    } finally {
      setSwapLoading(false);
    }
  }, [
    smartWallet?.address,
    hypeToken,
    usdt0Token,
    hyperevmChainId,
    hypeBalance,
    swapAmount,
    sendBatchTransactions,
    refetchHypeBalance,
    refetchUsdt0Balance,
    refetchSmartWalletERC20,
  ]);

  const executeBridge = useCallback(async () => {
    console.log('[Bridge] Starting bridge execution...');

    if (!smartWallet?.address) {
      const error = 'No smart wallet connected';
      console.error('[Bridge Error]', error);
      setBridgeError(error);
      return;
    }

    if (
      !usdt0Token ||
      usdt0Token === '0x0000000000000000000000000000000000000000'
    ) {
      const error = 'USDT0 token address not configured';
      console.error('[Bridge Error]', error);
      setBridgeError(error);
      return;
    }

    if (!usdt0Balance || usdt0Balance === BigInt(0)) {
      const error =
        'No USDT0 balance to bridge. Please ensure you have USDT0 tokens in your smart wallet.';
      console.error('[Bridge Error]', error);
      setBridgeError(error);
      return;
    }

    // Validate bridge amount input
    const bridgeAmountNum = parseFloat(bridgeAmount);
    if (!bridgeAmount || isNaN(bridgeAmountNum) || bridgeAmountNum <= 0) {
      const error = 'Please enter a valid bridge amount greater than 0';
      console.error('[Bridge Error]', error);
      setBridgeError(error);
      return;
    }

    // Convert input amount to wei (assuming USDT0 has 18 decimals, adjust if different)
    const usdt0DecimalsValue = usdt0Decimals || 18;
    const inputAmountWei = BigInt(
      Math.floor(bridgeAmountNum * 10 ** usdt0DecimalsValue)
    );
    if (inputAmountWei > usdt0Balance) {
      const error = `Insufficient balance. Available: ${formatUnits(
        usdt0Balance,
        usdt0DecimalsValue
      )} USDT0, Requested: ${bridgeAmount} USDT0`;
      console.error('[Bridge Error]', error);
      setBridgeError(error);
      return;
    }

    const backendUrl = process.env.REACT_APP_BACKEND_URL;
    if (!backendUrl) {
      const error =
        'Backend URL not configured. Please set REACT_APP_BACKEND_URL in .env file.';
      console.error('[Bridge Error]', error);
      setBridgeError(error);
      return;
    }

    try {
      setBridgeLoading(true);
      setBridgeError(null);
      setBridgeTxHash(null);

      const amountWei = String(inputAmountWei);
      console.log('[Bridge] Parameters:', {
        fromChainId: hyperevmChainId,
        toChainId: arbitrumChainId,
        fromToken: usdt0Token,
        toToken: arbitrumUsdtToken,
        amountWei,
        fromAddress: smartWallet.address,
        backendUrl,
      });

      // Call backend to get bridge route
      console.log('[Bridge] Calling backend API...');
      const backendResponse = await fetchBridgeTransactions({
        fromChainId: hyperevmChainId,
        toChainId: arbitrumChainId,
        fromToken: usdt0Token,
        toToken: arbitrumUsdtToken,
        amountWei,
        fromAddress: smartWallet.address,
      });

      console.log('[Bridge] Backend response:', {
        transactionCount: backendResponse.transactions.length,
        routeId: backendResponse.routeId,
        estimatedTime: backendResponse.estimatedTime,
      });

      // Log all transactions for debugging
      console.log(
        '[Bridge] All transactions from backend:',
        backendResponse.transactions.map((t: any, idx: number) => ({
          index: idx,
          to: t.to,
          chainId: t.chainId || 'not specified',
          hasData: !!t.data,
          dataLength: t.data?.length || 0,
          value: t.value || '0x0',
        }))
      );

      // Filter transactions for the current chain (HypeEVM - 999)
      // Cross-chain bridges return transactions for both chains, but we can only execute on the current chain
      const sourceChainTransactions = backendResponse.transactions.filter(
        (t: any) => !t.chainId || t.chainId === hyperevmChainId
      );

      if (sourceChainTransactions.length === 0) {
        throw new Error(
          'No transactions found for the source chain. Please ensure you are on HypeEVM network.'
        );
      }

      console.log(
        `[Bridge] Executing ${sourceChainTransactions.length} transaction(s) on source chain (HypeEVM)...`
      );

      // Log transaction details for debugging
      console.log(
        '[Bridge] Source chain transactions:',
        sourceChainTransactions.map((t: any) => ({
          to: t.to,
          dataLength: t.data?.length,
          value: t.value,
          chainId: t.chainId,
          // Check if this looks like an approval transaction
          isApproval:
            t.data?.startsWith('0x095ea7b3') ||
            t.data?.startsWith('0x7af4e1e9'), // approve() or permit() selectors
        }))
      );

      // Check if ANY transaction in the batch is an approval transaction
      // The backend should include approval transactions if needed, but we'll add one if missing
      const hasApprovalTx = sourceChainTransactions.some(
        (t: any) =>
          t.data?.startsWith('0x095ea7b3') || // approve() selector
          t.data?.startsWith('0x7af4e1e9') // permit() selector
      );

      console.log('[Bridge] Approval check:', {
        totalTransactions: sourceChainTransactions.length,
        hasApprovalTx,
      });

      // If no approval transaction found in the batch, check if we need to add one
      if (!hasApprovalTx) {
        console.warn(
          '[Bridge] No approval transaction found in batch. Checking allowance and adding if needed...'
        );

        // Find the bridge contract address from the bridge execution transaction
        // It should be the transaction that's NOT an approval (usually the last one or the one with bridge data)
        const bridgeTx =
          sourceChainTransactions.find(
            (t: any) =>
              !t.data?.startsWith('0x095ea7b3') &&
              !t.data?.startsWith('0x7af4e1e9')
          ) || sourceChainTransactions[sourceChainTransactions.length - 1];

        const bridgeContract = bridgeTx.to as `0x${string}`;

        console.log('[Bridge] Bridge contract address:', bridgeContract);

        // Check current allowance using public client
        if (!publicClient) {
          throw new Error('Public client not available');
        }

        const currentAllowance = await publicClient.readContract({
          address: usdt0Token as `0x${string}`,
          abi: [
            {
              name: 'allowance',
              type: 'function',
              stateMutability: 'view',
              inputs: [
                { name: 'owner', type: 'address' },
                { name: 'spender', type: 'address' },
              ],
              outputs: [{ name: '', type: 'uint256' }],
            },
          ],
          functionName: 'allowance',
          args: [smartWallet.address as `0x${string}`, bridgeContract],
        });

        const requiredAmount = inputAmountWei;
        const allowance = currentAllowance || BigInt(0);

        console.log('[Bridge] Allowance check:', {
          bridgeContract,
          currentAllowance: allowance.toString(),
          requiredAmount: requiredAmount.toString(),
          sufficient: allowance >= requiredAmount,
        });

        // If allowance is insufficient, add approval transaction
        if (allowance < requiredAmount) {
          console.log(
            '[Bridge] Insufficient allowance. Adding approval transaction...'
          );

          // Create approval transaction: approve(bridgeContract, amount)
          const approvalData = encodeFunctionData({
            abi: [
              {
                name: 'approve',
                type: 'function',
                stateMutability: 'nonpayable',
                inputs: [
                  { name: 'spender', type: 'address' },
                  { name: 'amount', type: 'uint256' },
                ],
                outputs: [{ name: '', type: 'bool' }],
              },
            ],
            functionName: 'approve',
            args: [bridgeContract, maxUint256], // Approve max for future transactions
          });

          // Prepend approval transaction to the batch
          sourceChainTransactions.unshift({
            to: usdt0Token,
            data: approvalData,
            value: '0x0',
            chainId: hyperevmChainId,
          });

          console.log(
            '[Bridge] Added approval transaction. Total transactions:',
            sourceChainTransactions.length
          );
        }
      }

      // Execute transactions via Privy smart wallet (user signs)
      // Note: If the route includes approval transactions, they should be executed first.
      // The backend should include all necessary transactions (approvals + bridge execution).
      const txHash = await sendBatchTransactions(
        sourceChainTransactions.map((t: any) => {
          // Convert hex value to decimal string if value exists
          let valueStr: string | undefined;
          if (t.value) {
            if (t.value.startsWith('0x')) {
              const weiValue = BigInt(t.value);
              valueStr = formatUnits(weiValue, 18);
            } else {
              valueStr = t.value;
            }
          }

          return {
            to: t.to,
            data: t.data,
            value: valueStr,
          };
        }),
        (h: string) => {
          console.log('[Bridge] Bridge transaction submitted:', h);
          setBridgeTxHash(h);
          // Refresh balances after successful bridge initiation
          setTimeout(() => {
            refetchUsdt0Balance();
            refetchSmartWalletERC20();
          }, 3000);
        },
        (e: string) => {
          console.error('[Bridge] Bridge transaction error:', e);

          // Decode common Solidity error messages for better UX
          let userFriendlyError = e;

          // Check for custom error selector 0x7939f424 or other common bridge errors
          if (e.includes('0x7939f424') || e.includes('7939f424')) {
            userFriendlyError =
              'Bridge transaction failed. This could be due to:\n' +
              '1. Missing token approval - The bridge may need approval to spend your USDT0\n' +
              '2. Route expired - Please try getting a fresh bridge route\n' +
              '3. Invalid bridge parameters - The route may no longer be valid\n\n' +
              'Try refreshing the bridge route and ensure you have sufficient balance and approvals.';
          }
          setBridgeError(userFriendlyError);
        }
      );

      if (txHash) {
        console.log('[Bridge] Bridge initiated successfully:', txHash);
        setBridgeTxHash(txHash);
        if (backendResponse.estimatedTime) {
          console.log(
            `[Bridge] Estimated bridge time: ${Math.round(
              backendResponse.estimatedTime
            )} seconds`
          );
        }
      }
    } catch (e: any) {
      const errorMessage = e?.message || 'Bridge failed';
      console.error('[Bridge] Error:', e);
      setBridgeError(errorMessage);
    } finally {
      setBridgeLoading(false);
    }
  }, [
    smartWallet?.address,
    usdt0Token,
    arbitrumUsdtToken,
    hyperevmChainId,
    arbitrumChainId,
    usdt0Balance,
    usdt0Decimals,
    bridgeAmount,
    sendBatchTransactions,
    refetchUsdt0Balance,
    refetchSmartWalletERC20,
    publicClient,
  ]);

  // Function to reset token allowances (for testing)
  const resetAllowances = useCallback(async () => {
    console.log('[Reset Allowances] Starting allowance reset...');

    if (!smartWallet?.address) {
      const error = 'No smart wallet connected';
      console.error('[Reset Allowances Error]', error);
      setResetAllowanceError(error);
      return;
    }

    if (
      !usdt0Token ||
      usdt0Token === '0x0000000000000000000000000000000000000000'
    ) {
      const error = 'USDT0 token address not configured';
      console.error('[Reset Allowances Error]', error);
      setResetAllowanceError(error);
      return;
    }

    if (!publicClient) {
      const error = 'Public client not available';
      console.error('[Reset Allowances Error]', error);
      setResetAllowanceError(error);
      return;
    }

    try {
      setResetAllowanceLoading(true);
      setResetAllowanceError(null);
      setResetAllowanceTxHash(null);

      // Common LI.FI bridge contracts that might have allowances
      // The main LI.FI relay contract on HypeEVM
      const bridgeContracts = [
        '0x0a0758d937d1059c356D4714e57F5df0239bce1A', // LI.FI relay contract (from bridge response)
      ];

      console.log(
        '[Reset Allowances] Checking allowances for contracts:',
        bridgeContracts
      );

      const resetTransactions: Array<{
        to: `0x${string}`;
        data: `0x${string}`;
        value?: string;
      }> = [];

      // Check each contract's allowance and add reset transaction if needed
      for (const contract of bridgeContracts) {
        try {
          const allowance = await publicClient.readContract({
            address: usdt0Token as `0x${string}`,
            abi: [
              {
                name: 'allowance',
                type: 'function',
                stateMutability: 'view',
                inputs: [
                  { name: 'owner', type: 'address' },
                  { name: 'spender', type: 'address' },
                ],
                outputs: [{ name: '', type: 'uint256' }],
              },
            ],
            functionName: 'allowance',
            args: [
              smartWallet.address as `0x${string}`,
              contract as `0x${string}`,
            ],
          });

          if (allowance > BigInt(0)) {
            console.log(
              `[Reset Allowances] Found allowance for ${contract}: ${allowance.toString()}`
            );

            // Create approval transaction with 0 amount to reset allowance
            const approvalData = encodeFunctionData({
              abi: [
                {
                  name: 'approve',
                  type: 'function',
                  stateMutability: 'nonpayable',
                  inputs: [
                    { name: 'spender', type: 'address' },
                    { name: 'amount', type: 'uint256' },
                  ],
                  outputs: [{ name: '', type: 'bool' }],
                },
              ],
              functionName: 'approve',
              args: [contract as `0x${string}`, BigInt(0)], // Reset to 0
            });

            resetTransactions.push({
              to: usdt0Token,
              data: approvalData,
              // No value field needed for ERC20 approval (it's 0)
            });
          } else {
            console.log(
              `[Reset Allowances] No allowance found for ${contract}`
            );
          }
        } catch (error) {
          console.warn(
            `[Reset Allowances] Error checking allowance for ${contract}:`,
            error
          );
        }
      }

      if (resetTransactions.length === 0) {
        console.log('[Reset Allowances] No allowances to reset');
        setResetAllowanceError('No active allowances found to reset');
        return;
      }

      console.log(
        `[Reset Allowances] Resetting ${resetTransactions.length} allowance(s)...`
      );

      // Execute reset transactions
      const txHash = await sendBatchTransactions(
        resetTransactions.map((t) => ({
          to: t.to,
          data: t.data,
          // value is undefined for ERC20 approvals (no native token transfer needed)
        })),
        (h: string) => {
          console.log('[Reset Allowances] Reset transaction submitted:', h);
          setResetAllowanceTxHash(h);
          // Refresh balances after successful reset
          setTimeout(() => {
            refetchUsdt0Balance();
            refetchSmartWalletERC20();
          }, 3000);
        },
        (e: string) => {
          console.error('[Reset Allowances] Reset transaction error:', e);
          setResetAllowanceError(e);
        }
      );

      if (txHash) {
        console.log(
          '[Reset Allowances] Allowances reset successfully:',
          txHash
        );
        setResetAllowanceTxHash(txHash);
      }
    } catch (e: any) {
      const errorMessage = e?.message || 'Failed to reset allowances';
      console.error('[Reset Allowances] Error:', e);
      setResetAllowanceError(errorMessage);
    } finally {
      setResetAllowanceLoading(false);
    }
  }, [
    smartWallet?.address,
    usdt0Token,
    publicClient,
    sendBatchTransactions,
    refetchUsdt0Balance,
    refetchSmartWalletERC20,
  ]);

  const [isSwitchingNetwork, setIsSwitchingNetwork] = useState(false);

  // State for smart wallet creation
  const [walletCreationError, setWalletCreationError] = useState('');

  // State for ERC20 transfer modal
  const [showERC20Modal, setShowERC20Modal] = useState(false);
  const [erc20Recipient, setErc20Recipient] = useState('');
  const [erc20Amount, setErc20Amount] = useState('');

  // Auto-refresh smart wallet info when wallet changes
  useEffect(() => {
    if (smartWallet?.address) {
      refreshSmartWallet();
    }
  }, [smartWallet?.address, refreshSmartWallet]);

  const formatAddress = (address: string | undefined) => {
    if (!address) return 'N/A';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    // You could add a toast notification here
  };

  const switchToSepolia = useCallback(async () => {
    setIsSwitchingNetwork(true);
    try {
      // First try to switch to Sepolia testnet
      await switchChain({ chainId: 11155111 }); // Sepolia testnet
    } catch (error) {
      console.error('Failed to switch to Sepolia:', error);

      // If switching fails, try to add the network first
      try {
        if (connector && 'addChain' in connector) {
          await (connector as any).addChain({
            chainId: 11155111,
            name: 'Sepolia',
            nativeCurrency: {
              name: 'Ethereum',
              symbol: 'ETH',
              decimals: 18,
            },
            rpcUrls: {
              default: { http: ['https://rpc.sepolia.org'] },
            },
            blockExplorers: {
              default: {
                name: 'Etherscan',
                url: 'https://sepolia.etherscan.io',
              },
            },
          });

          // Then try to switch again
          await switchChain({ chainId: 11155111 });
        }
      } catch (addError) {
        console.error('Failed to add Sepolia network:', addError);
      }
    } finally {
      setIsSwitchingNetwork(false);
    }
  }, [switchChain, connector]);

  const switchToBaseSepolia = useCallback(async () => {
    setIsSwitchingNetwork(true);
    try {
      // First try to switch to Base Sepolia
      await switchChain({ chainId: 84532 }); // Base Sepolia
    } catch (error) {
      console.error('Failed to switch to Base Sepolia:', error);

      // If switching fails, try to add the network first
      try {
        if (connector && 'addChain' in connector) {
          await (connector as any).addChain({
            chainId: 84532,
            name: 'Base Sepolia',
            nativeCurrency: {
              name: 'Ethereum',
              symbol: 'ETH',
              decimals: 18,
            },
            rpcUrls: {
              default: {
                http: [
                  'https://base-sepolia.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
                ],
              },
            },
            blockExplorers: {
              default: {
                name: 'BaseScan',
                url: 'https://sepolia.basescan.org',
              },
            },
          });

          // Then try to switch again
          await switchChain({ chainId: 84532 });
        }
      } catch (addError) {
        console.error('❌ Failed to add Base Sepolia network:', addError);
      }
    } finally {
      setIsSwitchingNetwork(false);
    }
  }, [switchChain, connector]);

  const switchToGnosis = useCallback(async () => {
    setIsSwitchingNetwork(true);
    try {
      // First try to switch to Gnosis testnet
      await switchChain({ chainId: 10200 }); // Gnosis testnet
    } catch (error) {
      console.error('Failed to switch to Gnosis:', error);

      // If switching fails, try to add the network first
      try {
        if (connector && 'addChain' in connector) {
          await (connector as any).addChain({
            chainId: 10200,
            name: 'Gnosis Testnet',
            nativeCurrency: {
              name: 'XDAI',
              symbol: 'XDAI',
              decimals: 18,
            },
            rpcUrls: {
              default: { http: ['https://rpc.chiado.gnosis.gateway.fm'] },
            },
            blockExplorers: {
              default: {
                name: 'Gnosis Testnet Explorer',
                url: 'https://gnosis-chiado.blockscout.com',
              },
            },
          });

          // Then try to switch again
          await switchChain({ chainId: 10200 });
        }
      } catch (addError) {
        console.error('Failed to add Gnosis network:', addError);
      }
    } finally {
      setIsSwitchingNetwork(false);
    }
  }, [switchChain, connector]);

  const switchToHyperEVM = useCallback(async () => {
    setIsSwitchingNetwork(true);
    try {
      // First try to switch to HyperEVM mainnet
      await switchChain({ chainId: 999 }); // HyperEVM mainnet
    } catch (error) {
      console.error('Failed to switch to HyperEVM:', error);

      // If switching fails, try to add the network first
      try {
        if (connector && 'addChain' in connector) {
          await (connector as any).addChain({
            chainId: 999,
            name: 'HyperEVM Mainnet',
            nativeCurrency: {
              name: 'Ethereum',
              symbol: 'ETH',
              decimals: 18,
            },
            rpcUrls: {
              default: { http: ['http://52.220.52.92:9090'] },
            },
            blockExplorers: {
              default: {
                name: 'HyperEVM Explorer',
                url: 'https://explorer.hyperevm.com',
              },
            },
          });

          // Then try to switch again
          await switchChain({ chainId: 999 });
        }
      } catch (addError) {
        console.error('Failed to add HyperEVM network:', addError);
      }
    } finally {
      setIsSwitchingNetwork(false);
    }
  }, [switchChain, connector]);

  const getNetworkName = (chainId: number) => {
    switch (chainId) {
      case 1:
        return 'Ethereum';
      case 999:
        return 'HyperEVM Mainnet';
      case 11155111:
        return 'Sepolia Testnet';
      case 84532:
        return 'Base Sepolia';
      case 100:
        return 'Gnosis';
      case 10200:
        return 'Gnosis Testnet';
      case 42161:
        return 'Arbitrum One';
      default:
        return `Chain ${chainId}`;
    }
  };

  // Automatically switch to HyperEVM when component mounts
  useEffect(() => {
    const autoSwitchToHyperEVM = async () => {
      if (chainId && chainId !== 999) {
        setIsSwitchingNetwork(true);
        try {
          await switchChain({ chainId: 999 });
        } catch (error) {
          console.error('Failed to auto-switch to HyperEVM:', error);
        } finally {
          setIsSwitchingNetwork(false);
        }
      }
    };

    // Try multiple times with increasing delays to ensure the switch happens
    const timers = [
      setTimeout(autoSwitchToHyperEVM, 500),
      setTimeout(autoSwitchToHyperEVM, 1500),
      setTimeout(autoSwitchToHyperEVM, 3000),
    ];

    return () => {
      timers.forEach((timer) => clearTimeout(timer));
    };
  }, [chainId, switchChain]);

  // Additional effect to force network switch for unsupported networks only
  useEffect(() => {
    if (
      chainId &&
      chainId !== 999 &&
      chainId !== 11155111 &&
      chainId !== 84532 &&
      chainId !== 10200
    ) {
      switchToHyperEVM();
    }
  }, [chainId, switchToHyperEVM]);

  // Show loading state while wallet is not ready
  if (!ready) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>Loading wallet...</p>
      </div>
    );
  }

  // Note: Wallet creation is handled automatically by Privy's embeddedWallets config

  // Show loading state if no wallets are available
  if (wallets.length === 0) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>No wallet available. Please connect a wallet.</p>
      </div>
    );
  }

  // Component to display wallet balance
  const WalletBalance = ({ address }: { address: string }) => {
    const {
      data: balance,
      isLoading,
      refetch,
    } = useBalance({
      address:
        chainId === 11155111 ||
        chainId === 84532 ||
        chainId === 10200 ||
        chainId === 999
          ? (address as `0x${string}`)
          : undefined,
      chainId:
        chainId === 11155111
          ? 11155111
          : chainId === 84532
          ? 84532
          : chainId === 10200
          ? 10200
          : chainId === 999
          ? 999
          : undefined,
    });

    // Get ERC20 token balance
    const {
      data: erc20Balance,
      isLoading: isERC20Loading,
      refetch: refetchERC20,
    } = useReadContract({
      address: tokenAddress as `0x${string}`,
      abi: [
        {
          name: 'balanceOf',
          type: 'function',
          stateMutability: 'view',
          inputs: [{ name: 'account', type: 'address' }],
          outputs: [{ name: '', type: 'uint256' }],
        },
      ],
      functionName: 'balanceOf',
      args:
        tokenAddress &&
        (chainId === 11155111 ||
          chainId === 84532 ||
          chainId === 10200 ||
          chainId === 999)
          ? [address as `0x${string}`]
          : undefined,
      query: {
        enabled:
          !!tokenAddress &&
          (chainId === 11155111 ||
            chainId === 84532 ||
            chainId === 10200 ||
            chainId === 999),
      },
    });

    // Get token decimals
    const { data: tokenDecimals } = useReadContract({
      address: tokenAddress as `0x${string}`,
      abi: [
        {
          name: 'decimals',
          type: 'function',
          stateMutability: 'view',
          inputs: [],
          outputs: [{ name: '', type: 'uint8' }],
        },
      ],
      functionName: 'decimals',
      query: {
        enabled: !!tokenAddress,
      },
    });

    const formatBalance = (balance: bigint | undefined, decimals: number) => {
      if (!balance) return '0.000000';
      const divisor = BigInt(10 ** decimals);
      const whole = balance / divisor;
      const remainder = balance % divisor;
      const fractional = remainder
        .toString()
        .padStart(decimals, '0')
        .slice(0, 6);
      return `${whole.toString()}.${fractional}`;
    };

    const getTokenSymbol = () => {
      if (chainId === 11155111) return 'ETH';
      if (chainId === 84532) return 'ETH';
      if (chainId === 10200) return 'XDAI';
      if (chainId === 999) return 'ETH';
      return 'ETH';
    };

    // Format ERC20 balance
    const formattedERC20Balance = erc20Balance
      ? formatUnits(erc20Balance, tokenDecimals || 18)
      : '0';

    const isAnyLoading = isLoading || isERC20Loading;

    return (
      <div className="wallet-balance">
        <span className="balance-label">Balances:</span>
        <div className="balance-values">
          <div className="balance-item">
            <span className="balance-label-small">Native:</span>
            <span className="balance-value">
              {chainId !== 999 && chainId !== 11155111 && chainId !== 10200 ? (
                <span className="network-warning">
                  Switch to HyperEVM, Sepolia, or Gnosis Testnet
                </span>
              ) : isAnyLoading ? (
                <span className="loading">Loading...</span>
              ) : (
                `${formatBalance(balance?.value, balance?.decimals || 18)} ${
                  balance?.symbol || getTokenSymbol()
                }`
              )}
            </span>
          </div>
          {tokenAddress && (
            <div className="balance-item">
              <span className="balance-label-small">ERC20:</span>
              <span className="balance-value">
                {isAnyLoading ? (
                  <span className="loading">Loading...</span>
                ) : (
                  `${parseFloat(formattedERC20Balance).toFixed(6)} TOKEN`
                )}
              </span>
            </div>
          )}
        </div>
        <button
          onClick={() => {
            refetch();
            refetchERC20();
          }}
          className="refresh-balance-button"
          title="Refresh balances"
          disabled={
            isAnyLoading ||
            (chainId !== 999 && chainId !== 11155111 && chainId !== 10200)
          }
        >
          🔄
        </button>
      </div>
    );
  };

  // Note: Smart wallets are created automatically by Privy when needed

  // Function to handle ERC20 transfer
  const handleTransferERC20 = async () => {
    if (!erc20Recipient || !erc20Amount || !smartWallet) {
      alert('Please fill in all fields');
      return;
    }

    if (!tokenAddress) {
      alert(
        'Token address not configured. Please set REACT_APP_ERC20_TOKEN_ADDRESS environment variable.'
      );
      return;
    }

    try {
      await executeERC20Transfer(
        tokenAddress,
        erc20Recipient,
        erc20Amount,
        (txHash) => {
          setErc20Recipient('');
          setErc20Amount('');
          setShowERC20Modal(false);
        },
        (error) => {
          console.error('ERC20 transfer failed:', error);
          alert('ERC20 transfer failed: ' + error);
        }
      );
    } catch (error) {
      console.error('Failed to transfer ERC20:', error);
      alert('Failed to transfer ERC20: ' + (error as Error).message);
    }
  };

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h1>Dashboard</h1>
        <div className="header-actions">
          <div className="network-indicator">
            <span className="network-label">Network:</span>
            <span
              className={`network-name ${
                chainId === 11155111
                  ? 'sepolia'
                  : chainId === 10200
                  ? 'gnosis'
                  : 'other'
              }`}
            >
              {getNetworkName(chainId)} (ID: {chainId})
            </span>

            {isSwitchingNetwork &&
              (chainId === 11155111 ||
                chainId === 84532 ||
                chainId === 10200) && (
                <span className="switching-indicator">
                  Switching network...
                </span>
              )}
          </div>
          <button onClick={logout} className="logout-button">
            Logout
          </button>
        </div>
      </div>

      {/* Onramp: Transak. Not used for now */}
      <div className="info-card">
        <h2>Buy Crypto</h2>
        <OnrampTransak
          onSuccess={() => {
            refreshSmartWallet();
            refetchSmartWalletERC20();
          }}
        />
      </div>

      {/* Swap: HYPE -> USDT0 */}
      <div className="info-card">
        <h2>Swap HYPE → USDT0</h2>
        {(!hypeToken ||
          !usdt0Token ||
          usdt0Token === '0x0000000000000000000000000000000000000000') && (
          <div
            style={{
              marginBottom: '16px',
              padding: '12px',
              backgroundColor: '#fff3cd',
              borderRadius: '4px',
              border: '1px solid #ffc107',
              color: '#856404',
            }}
          >
            <strong>Configuration Required:</strong>
            <br />
            Please set USDT0 token address in your .env file:
            <br />• REACT_APP_HYPE_TOKEN_ADDRESS (currently:{' '}
            {hypeToken || 'NOT SET'} - can be 0x0000...0000 for native token)
            <br />• REACT_APP_USDT0_TOKEN_ADDRESS (currently:{' '}
            {usdt0Token || 'NOT SET'} - must be valid ERC20 address)
          </div>
        )}
        <div className="smart-wallet-balance">
          {hypeBalance !== undefined && (
            <div className="balance-item">
              <span className="label">HYPE Balance (Native):</span>
              <span className="value">
                {isHypeBalanceLoading
                  ? 'Loading...'
                  : `${formatUnits(hypeBalance, 18)} HYPE`}
              </span>
            </div>
          )}

          {usdt0Balance !== undefined && (
            <div className="balance-item" style={{ marginTop: '8px' }}>
              <span className="label">USDT0 Balance:</span>
              <span className="value">
                {isUsdt0BalanceLoading
                  ? 'Loading...'
                  : `${formatUnits(usdt0Balance, usdt0Decimals || 18)} USDT0`}
              </span>
            </div>
          )}
        </div>
        <div style={{ marginBottom: '16px' }}>
          <label
            htmlFor="swap-amount"
            style={{
              display: 'block',
              marginBottom: '8px',
              fontWeight: 'bold',
            }}
          >
            Swap Amount (HYPE):
          </label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              id="swap-amount"
              type="number"
              step="0.000000000000000001"
              min="0"
              max={hypeBalance ? formatUnits(hypeBalance, 18) : undefined}
              placeholder="0.0"
              value={swapAmount}
              onChange={(e) => {
                const value = e.target.value;
                // Allow empty, numbers, and one decimal point
                if (value === '' || /^\d*\.?\d*$/.test(value)) {
                  setSwapAmount(value);
                  setSwapError(null); // Clear error when user types
                }
              }}
              disabled={
                swapLoading || !hypeBalance || hypeBalance === BigInt(0)
              }
              style={{
                flex: 1,
                padding: '10px',
                fontSize: '16px',
                border: '1px solid #ddd',
                borderRadius: '4px',
              }}
            />
            <button
              type="button"
              onClick={() => {
                if (hypeBalance) {
                  setSwapAmount(formatUnits(hypeBalance, 18));
                }
              }}
              disabled={
                swapLoading || !hypeBalance || hypeBalance === BigInt(0)
              }
              style={{
                padding: '10px 16px',
                fontSize: '14px',
                backgroundColor: '#f0f0f0',
                border: '1px solid #ddd',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Max
            </button>
          </div>
          {hypeBalance && (
            <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
              Available: {formatUnits(hypeBalance, 18)} HYPE
            </div>
          )}
        </div>

        <div className="actions-row">
          <button
            className="action-button"
            disabled={
              swapLoading ||
              !hypeBalance ||
              hypeBalance === BigInt(0) ||
              !hypeToken ||
              !usdt0Token ||
              !process.env.REACT_APP_BACKEND_URL ||
              !swapAmount ||
              parseFloat(swapAmount) <= 0
            }
            onClick={executeSwap}
          >
            {swapLoading ? 'Swapping...' : 'Swap HYPE → USDT0'}
          </button>
        </div>
        {swapError && (
          <div
            className="error-text"
            style={{
              marginTop: '12px',
              color: '#dc3545',
              padding: '12px',
              backgroundColor: '#f8d7da',
              borderRadius: '4px',
              border: '1px solid #f5c6cb',
            }}
          >
            <strong>Error:</strong> {swapError}
          </div>
        )}
        {swapTxHash && (
          <div className="tx-hash" style={{ marginTop: '12px' }}>
            <span className="label">Swap Tx:</span>
            <span className="value">{swapTxHash}</span>
            <a
              href={`https://hyperevmscan.io/tx/${swapTxHash}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ marginLeft: '8px' }}
            >
              View on Explorer ↗
            </a>
          </div>
        )}
      </div>

      {/* Bridge: USDT0 (HypeEVM) → USDT (Arbitrum) */}
      <div className="info-card">
        <h2>Bridge USDT0 → USDT (Arbitrum)</h2>
        {(!usdt0Token ||
          usdt0Token === '0x0000000000000000000000000000000000000000') && (
          <div
            style={{
              marginBottom: '16px',
              padding: '12px',
              backgroundColor: '#fff3cd',
              borderRadius: '4px',
              border: '1px solid #ffc107',
              color: '#856404',
            }}
          >
            <strong>Configuration Required:</strong>
            <br />
            Please set USDT0 token address in your .env file:
            <br />• REACT_APP_USDT0_TOKEN_ADDRESS (currently:{' '}
            {usdt0Token || 'NOT SET'})
            <br />• REACT_APP_ARBITRUM_USDT_TOKEN_ADDRESS (currently:{' '}
            {arbitrumUsdtToken || 'NOT SET'} - defaults to{' '}
            {arbitrumUsdtToken || '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9'})
          </div>
        )}
        <div className="smart-wallet-balance">
          {usdt0Balance !== undefined && (
            <div className="balance-item">
              <span className="label">USDT0 Balance (HypeEVM):</span>
              <span className="value">
                {isUsdt0BalanceLoading
                  ? 'Loading...'
                  : `${formatUnits(usdt0Balance, usdt0Decimals || 18)} USDT0`}
              </span>
            </div>
          )}
        </div>
        <div style={{ marginBottom: '16px' }}>
          <label
            htmlFor="bridge-amount"
            style={{
              display: 'block',
              marginBottom: '8px',
              fontWeight: 'bold',
            }}
          >
            Bridge Amount (USDT0):
          </label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              id="bridge-amount"
              type="number"
              step="0.000000000000000001"
              min="0"
              max={
                usdt0Balance
                  ? formatUnits(usdt0Balance, usdt0Decimals || 18)
                  : undefined
              }
              placeholder="0.0"
              value={bridgeAmount}
              onChange={(e) => {
                const value = e.target.value;
                if (value === '' || /^\d*\.?\d*$/.test(value)) {
                  setBridgeAmount(value);
                  setBridgeError(null);
                }
              }}
              disabled={
                bridgeLoading || !usdt0Balance || usdt0Balance === BigInt(0)
              }
              style={{
                flex: 1,
                padding: '10px',
                fontSize: '16px',
                border: '1px solid #ddd',
                borderRadius: '4px',
              }}
            />
            <button
              type="button"
              onClick={() => {
                if (usdt0Balance) {
                  setBridgeAmount(
                    formatUnits(usdt0Balance, usdt0Decimals || 18)
                  );
                }
              }}
              disabled={
                bridgeLoading || !usdt0Balance || usdt0Balance === BigInt(0)
              }
              style={{
                padding: '10px 16px',
                fontSize: '14px',
                backgroundColor: '#f0f0f0',
                border: '1px solid #ddd',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Max
            </button>
          </div>
          {usdt0Balance && (
            <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
              Available: {formatUnits(usdt0Balance, usdt0Decimals || 18)} USDT0
            </div>
          )}
          <div
            style={{
              fontSize: '12px',
              color: '#666',
              marginTop: '8px',
              padding: '8px',
              backgroundColor: '#e7f3ff',
              borderRadius: '4px',
            }}
          >
            <strong>Bridge Info:</strong> This will bridge USDT0 from HypeEVM to
            USDT on Arbitrum. The bridge may take a few minutes to complete.
            You'll receive USDT on Arbitrum which can be used for offramping.
          </div>
        </div>

        <div className="actions-row">
          <button
            className="action-button"
            disabled={
              bridgeLoading ||
              !usdt0Balance ||
              usdt0Balance === BigInt(0) ||
              !usdt0Token ||
              !arbitrumUsdtToken ||
              !bridgeAmount ||
              parseFloat(bridgeAmount) <= 0 ||
              chainId !== 999
            }
            onClick={executeBridge}
          >
            {bridgeLoading ? 'Bridging...' : 'Bridge USDT0 → USDT (Arbitrum)'}
          </button>
        </div>
        {chainId !== 999 && (
          <div
            style={{
              marginTop: '12px',
              padding: '12px',
              backgroundColor: '#fff3cd',
              borderRadius: '4px',
              border: '1px solid #ffc107',
              color: '#856404',
            }}
          >
            <strong>Warning:</strong> Please switch to HypeEVM network (Chain
            ID: 999) to bridge tokens.
          </div>
        )}
        {bridgeError && (
          <div
            className="error-text"
            style={{
              marginTop: '12px',
              color: '#dc3545',
              padding: '12px',
              backgroundColor: '#f8d7da',
              borderRadius: '4px',
              border: '1px solid #f5c6cb',
            }}
          >
            <strong>Error:</strong> {bridgeError}
          </div>
        )}
        {bridgeTxHash && (
          <div className="tx-hash" style={{ marginTop: '12px' }}>
            <span className="label">Bridge Tx:</span>
            <span className="value">{bridgeTxHash}</span>
            <a
              href={`https://explorer.hyperevm.com/tx/${bridgeTxHash}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ marginLeft: '8px' }}
            >
              View on Explorer ↗
            </a>
          </div>
        )}

        {/* Testing: Reset Allowances Button */}
        <div
          style={{
            marginTop: '20px',
            padding: '12px',
            backgroundColor: '#f8f9fa',
            borderRadius: '4px',
            border: '1px solid #dee2e6',
          }}
        >
          <div
            style={{
              marginBottom: '8px',
              fontSize: '14px',
              color: '#6c757d',
              fontWeight: 'bold',
            }}
          >
            🧪 Testing Tools
          </div>
          <button
            type="button"
            onClick={resetAllowances}
            disabled={
              resetAllowanceLoading ||
              !smartWallet?.address ||
              !usdt0Token ||
              chainId !== 999
            }
            style={{
              padding: '8px 16px',
              fontSize: '14px',
              backgroundColor: resetAllowanceLoading ? '#6c757d' : '#dc3545',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: resetAllowanceLoading ? 'not-allowed' : 'pointer',
              fontWeight: 'bold',
            }}
            title="Reset all USDT0 token allowances to 0 (for testing approval functionality)"
          >
            {resetAllowanceLoading
              ? 'Resetting...'
              : 'Reset All Allowances (Testing)'}
          </button>
          {resetAllowanceError && (
            <div
              style={{
                marginTop: '8px',
                color: '#dc3545',
                fontSize: '12px',
                padding: '8px',
                backgroundColor: '#f8d7da',
                borderRadius: '4px',
                border: '1px solid #f5c6cb',
              }}
            >
              <strong>Error:</strong> {resetAllowanceError}
            </div>
          )}
          {resetAllowanceTxHash && (
            <div className="tx-hash" style={{ marginTop: '8px' }}>
              <span className="label" style={{ fontSize: '12px' }}>
                Reset Tx:
              </span>
              <span className="value" style={{ fontSize: '12px' }}>
                {resetAllowanceTxHash}
              </span>
              <a
                href={`https://explorer.hyperevm.com/tx/${resetAllowanceTxHash}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ marginLeft: '8px', fontSize: '12px' }}
              >
                View on Explorer ↗
              </a>
            </div>
          )}
          <div
            style={{
              marginTop: '8px',
              fontSize: '11px',
              color: '#6c757d',
              fontStyle: 'italic',
            }}
          >
            This will reset all USDT0 token allowances to 0 for bridge
            contracts. Use this to test the approval flow.
          </div>
        </div>
      </div>

      <div className="dashboard-content">
        {/* User Info */}
        <div className="info-card">
          <h2>User Information</h2>
          <div className="info-item">
            <span className="label">User ID:</span>
            <span className="value">{user?.id}</span>
          </div>
          {user?.email && (
            <div className="info-item">
              <span className="label">Email:</span>
              <span className="value">{user.email.address}</span>
            </div>
          )}
          <div className="info-item">
            <span className="label">Created:</span>
            <span className="value">
              {user?.createdAt
                ? new Date(user.createdAt).toLocaleDateString()
                : 'N/A'}
            </span>
          </div>
        </div>

        {/* Wallets */}
        <div className="info-card">
          <h2>Connected Wallets</h2>
          {wallets.length === 0 ? (
            <p className="no-wallets">No wallets connected</p>
          ) : (
            <div className="wallets-list">
              {wallets.map((wallet, index) => (
                <div key={index} className="wallet-item">
                  <div className="wallet-info">
                    <div className="wallet-type">
                      {wallet.walletClientType === 'privy' ? '🔐' : '🦊'}
                      {wallet.walletClientType === 'privy'
                        ? 'Privy Wallet'
                        : 'MetaMask'}
                    </div>
                    <div className="wallet-address">
                      {formatAddress(wallet.address)}
                      <button
                        onClick={() => copyToClipboard(wallet.address)}
                        className="copy-button"
                        title="Copy address"
                      >
                        📋
                      </button>
                    </div>
                  </div>
                  <div className="wallet-chain">Chain ID: {wallet.chainId}</div>
                  <WalletBalance address={wallet.address} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Smart Wallet Management */}
        <div className="info-card">
          <h2>Smart Wallet Management</h2>
          <div className="smart-wallet-section">
            {smartWallet ? (
              <div className="smart-wallet-info">
                <h3>Current Smart Wallet</h3>
                <div className="smart-wallet-address">
                  <span className="label">Address:</span>
                  <div className="address-container">
                    <span className="value">
                      {formatAddress(smartWallet.address)}
                    </span>
                    <button
                      onClick={() => copyToClipboard(smartWallet.address)}
                      className="copy-button"
                      title="Copy smart wallet address"
                    >
                      📋
                    </button>
                  </div>
                </div>

                {/* Balance Information */}
                <div className="smart-wallet-balance">
                  <h4>Balances</h4>
                  <div className="balance-item">
                    <span className="label">
                      {chainId === 10200 ? 'XDAI:' : 'ETH:'}
                    </span>
                    <span className="value">
                      {isSmartWalletLoading
                        ? 'Loading...'
                        : `${smartWalletBalance} ${
                            chainId === 10200 ? 'XDAI' : 'ETH'
                          }`}
                    </span>
                  </div>
                  {tokenAddress && (
                    <div className="balance-item">
                      <span className="label">ERC20:</span>
                      <span className="value">
                        {isSmartWalletERC20Loading
                          ? 'Loading...'
                          : `${parseFloat(
                              smartWalletERC20Balance
                                ? formatUnits(
                                    smartWalletERC20Balance,
                                    smartWalletTokenDecimals || 18
                                  )
                                : '0'
                            ).toFixed(6)} TOKEN`}
                      </span>
                    </div>
                  )}
                  <button
                    onClick={() => {
                      refreshSmartWallet();
                      refetchSmartWalletERC20();
                    }}
                    className="refresh-button"
                    title="Refresh balances"
                  >
                    🔄
                  </button>
                  {smartWalletError && (
                    <div className="balance-error">
                      <small style={{ color: '#dc3545' }}>
                        {smartWalletError}
                      </small>
                    </div>
                  )}
                </div>

                {smartWalletInfo && (
                  <div className="smart-wallet-details">
                    <div className="info-item">
                      <span className="label">Deployed:</span>
                      <span className="value">
                        {smartWalletInfo.isDeployed ? 'Yes' : 'No'}
                      </span>
                    </div>
                    <div className="info-item">
                      <span className="label">Owners:</span>
                      <span className="value">
                        {smartWalletInfo.owners.length}
                      </span>
                    </div>
                    <div className="info-item">
                      <span className="label">Threshold:</span>
                      <span className="value">{smartWalletInfo.threshold}</span>
                    </div>
                  </div>
                )}

                <div className="smart-wallet-actions">
                  <button
                    className="action-button"
                    onClick={() => setShowERC20Modal(true)}
                    title="Transfer ERC20 tokens"
                  >
                    Transfer ERC20
                  </button>
                </div>
              </div>
            ) : (
              <div className="no-smart-wallet">
                <p>
                  Smart wallet will be created automatically when you perform
                  your first transaction
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Transaction Hash Display */}
        {lastTxHash && (
          <div className="info-card">
            <h2>Latest Transaction</h2>
            <div className="tx-hash">
              <span className="label">Transaction Hash:</span>
              <div className="hash-container">
                <span className="value">{lastTxHash}</span>
                <button
                  onClick={() => copyToClipboard(lastTxHash)}
                  className="copy-button"
                  title="Copy transaction hash"
                >
                  📋
                </button>
              </div>
            </div>
            <a
              href={
                chainId === 10200
                  ? `https://gnosis-chiado.blockscout.com/tx/${lastTxHash}`
                  : `https://sepolia.etherscan.io/tx/${lastTxHash}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="view-on-etherscan"
            >
              View on {chainId === 10200 ? 'Gnosis' : 'Etherscan'} Explorer ↗
            </a>
            <button
              onClick={clearLastTxHash}
              className="clear-tx-button"
              title="Clear transaction hash"
            >
              Clear
            </button>
          </div>
        )}

        {/* Error Display */}
        {transactionError && (
          <div className="info-card error-card">
            <h2>Transaction Error</h2>
            <div className="error-message">
              <p>{transactionError}</p>
              <button
                onClick={clearError}
                className="clear-error-button"
                title="Clear error"
              >
                Clear Error
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ERC20 Transfer Modal */}
      {showERC20Modal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h2>Transfer ERC20 Tokens</h2>
              <button
                className="close-button"
                onClick={() => setShowERC20Modal(false)}
              >
                ×
              </button>
            </div>
            <div className="modal-content">
              <div className="input-group">
                <label>Token Contract Address</label>
                <div className="token-address-display">
                  <span className="token-address-value">
                    {tokenAddress || 'Not configured'}
                  </span>
                  <small className="token-address-note">
                    Configured via environment variable
                  </small>
                </div>
              </div>
              <div className="input-group">
                <label htmlFor="erc20-recipient">Recipient Address</label>
                <input
                  id="erc20-recipient"
                  type="text"
                  placeholder="0x..."
                  value={erc20Recipient}
                  onChange={(e) => setErc20Recipient(e.target.value)}
                  className="modal-input"
                />
              </div>
              <div className="input-group">
                <label htmlFor="erc20-amount">Amount</label>
                <input
                  id="erc20-amount"
                  type="number"
                  step="0.000001"
                  placeholder="100"
                  value={erc20Amount}
                  onChange={(e) => setErc20Amount(e.target.value)}
                  className="modal-input"
                />
              </div>
              <div className="smart-wallet-info-small">
                <h4>Smart Wallet Info</h4>
                <p>
                  <strong>Smart Wallet Address:</strong>{' '}
                  {formatAddress(smartWallet?.address || '')}
                </p>
                <p>
                  <strong>Native Balance:</strong> {smartWalletBalance}{' '}
                  {chainId === 10200 ? 'XDAI' : 'ETH'}
                </p>
                {tokenAddress && (
                  <p>
                    <strong>ERC20 Balance:</strong>{' '}
                    {isSmartWalletERC20Loading
                      ? 'Loading...'
                      : `${parseFloat(
                          smartWalletERC20Balance
                            ? formatUnits(
                                smartWalletERC20Balance,
                                smartWalletTokenDecimals || 18
                              )
                            : '0'
                        ).toFixed(6)} TOKEN`}
                  </p>
                )}
              </div>
              <div className="gas-info">
                <h4>⚠️ Important Notes</h4>
                <p>
                  <strong>
                    This will execute directly from your smart wallet
                  </strong>{' '}
                  - no backend required!
                </p>
                <p>
                  The smart wallet will handle the ERC20 transfer using its own
                  gas.
                </p>
              </div>
              <div className="modal-actions">
                <button
                  className="cancel-button"
                  onClick={() => setShowERC20Modal(false)}
                >
                  Cancel
                </button>
                <button
                  className="send-button"
                  onClick={handleTransferERC20}
                  disabled={isExecuting || !erc20Recipient || !erc20Amount}
                >
                  {isExecuting ? 'Transferring...' : 'Transfer ERC20'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
