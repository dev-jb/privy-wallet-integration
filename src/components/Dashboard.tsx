import React, { useState, useEffect, useCallback, useRef } from 'react';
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
import {
  formatUnits,
  encodeFunctionData,
  maxUint256,
  createPublicClient,
  http,
  defineChain,
} from 'viem';
import { useSmartWallet } from '../hooks/useSmartWallet';
import { useSmartWalletTransactions } from '../hooks/useSmartWalletTransactions';
import { useSmartWallets } from '@privy-io/react-auth/smart-wallets';
import { OnrampTransak } from './OnrampTransak';
import { ChangellyOnramp } from './ChangellyOnramp';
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

  // Get getClientForChain from useSmartWallets for chain-specific transactions
  const { getClientForChain } = useSmartWallets();

  // Get token address from environment
  const tokenAddress = process.env.REACT_APP_ERC20_TOKEN_ADDRESS || '';
  const hypeToken = (process.env.REACT_APP_HYPE_TOKEN_ADDRESS ||
    '') as `0x${string}`;
  const usdt0Token = (process.env.REACT_APP_USDT0_TOKEN_ADDRESS ||
    '') as `0x${string}`;
  const arbitrumUsdtToken = (process.env
    .REACT_APP_ARBITRUM_USDT_TOKEN_ADDRESS ||
    '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9') as `0x${string}`;
  const usdcBaseToken = (process.env.REACT_APP_USDC_BASE_TOKEN_ADDRESS ||
    '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913') as `0x${string}`; // USDC on Base mainnet
  const usdcArbitrumToken = (process.env
    .REACT_APP_USDC_ARBITRUM_TOKEN_ADDRESS ||
    '0xaf88d065e77c8cC2239327C5EDb3A432268e5831') as `0x${string}`; // USDC on Arbitrum One
  const usdcHyperevmToken = (process.env
    .REACT_APP_USDC_HYPEREVM_TOKEN_ADDRESS || '') as `0x${string}`;
  const hyperevmChainId = Number(
    process.env.REACT_APP_HYPEREVM_CHAIN_ID || '999'
  );
  const arbitrumChainId = 42161;
  const baseChainId = 8453; // Base mainnet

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

  // Get Base ETH balance (for transfer functionality)
  const {
    data: baseEthBalance,
    isLoading: isBaseEthBalanceLoading,
    refetch: refetchBaseEthBalance,
  } = useBalance({
    address: smartWallet?.address as `0x${string}`,
    chainId: baseChainId,
    query: {
      enabled: !!smartWallet?.address,
    },
  });

  // Get USDC token balance on Base
  // Note: We query Base balance even if current chainId is not Base
  // This allows us to check balance without switching chains
  const {
    data: usdcBaseBalance,
    isLoading: isUsdcBaseBalanceLoading,
    refetch: refetchUsdcBaseBalance,
  } = useReadContract({
    address: usdcBaseToken,
    chainId: baseChainId, // Explicitly specify Base chainId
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
      smartWallet?.address && usdcBaseToken
        ? [smartWallet.address as `0x${string}`]
        : undefined,
    query: {
      enabled: !!usdcBaseToken && !!smartWallet?.address,
    },
  });

  // Get USDC token balance on Arbitrum
  // Note: We query Arbitrum balance even if current chainId is not Arbitrum
  // This allows us to check balance without switching chains
  const {
    data: usdcArbitrumBalance,
    isLoading: isUsdcArbitrumBalanceLoading,
    refetch: refetchUsdcArbitrumBalance,
  } = useReadContract({
    address: usdcArbitrumToken,
    chainId: arbitrumChainId, // Explicitly specify Arbitrum chainId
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
      smartWallet?.address && usdcArbitrumToken
        ? [smartWallet.address as `0x${string}`]
        : undefined,
    query: {
      enabled: !!usdcArbitrumToken && !!smartWallet?.address,
    },
  });

  // Get USDC decimals on Arbitrum
  const { data: usdcArbitrumDecimals } = useReadContract({
    address: usdcArbitrumToken,
    chainId: arbitrumChainId,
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
      enabled: !!usdcArbitrumToken,
    },
  });

  const { data: usdcBaseDecimals } = useReadContract({
    address: usdcBaseToken,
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
      enabled: !!usdcBaseToken && chainId === baseChainId,
    },
  });

  // Get USDC token balance on HyperEVM
  const {
    data: usdcHyperevmBalance,
    isLoading: isUsdcHyperevmBalanceLoading,
    refetch: refetchUsdcHyperevmBalance,
  } = useReadContract({
    address: usdcHyperevmToken,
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
      smartWallet?.address && usdcHyperevmToken && chainId === hyperevmChainId
        ? [smartWallet.address as `0x${string}`]
        : undefined,
    query: {
      enabled:
        !!usdcHyperevmToken &&
        !!smartWallet?.address &&
        chainId === hyperevmChainId,
    },
  });

  const { data: usdcHyperevmDecimals } = useReadContract({
    address: usdcHyperevmToken,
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
      enabled: !!usdcHyperevmToken && chainId === hyperevmChainId,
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

  // USDC Bridge state (Base -> HyperEVM)
  const [usdcBridgeLoading, setUsdcBridgeLoading] = useState(false);
  const [usdcBridgeError, setUsdcBridgeError] = useState<string | null>(null);
  const [usdcBridgeTxHash, setUsdcBridgeTxHash] = useState<string | null>(null);
  const [usdcBridgeTxChainId, setUsdcBridgeTxChainId] = useState<number | null>(
    null
  );
  const [usdcBridgeAmount, setUsdcBridgeAmount] = useState<string>('');
  const [showUsdcBridgeModal, setShowUsdcBridgeModal] = useState(false);

  // USDC Bridge state (Arbitrum -> HyperEVM)
  const [usdcArbBridgeLoading, setUsdcArbBridgeLoading] = useState(false);
  const [usdcArbBridgeError, setUsdcArbBridgeError] = useState<string | null>(
    null
  );
  const [usdcArbBridgeTxHash, setUsdcArbBridgeTxHash] = useState<string | null>(
    null
  );
  const [usdcArbBridgeTxChainId, setUsdcArbBridgeTxChainId] = useState<
    number | null
  >(null);
  const [usdcArbBridgeAmount, setUsdcArbBridgeAmount] = useState<string>('');
  const [showUsdcArbBridgeModal, setShowUsdcArbBridgeModal] = useState(false);

  // USDC Bridge state (HyperEVM -> Arbitrum)
  const [usdcHyperevmBridgeLoading, setUsdcHyperevmBridgeLoading] =
    useState(false);
  const [usdcHyperevmBridgeError, setUsdcHyperevmBridgeError] = useState<
    string | null
  >(null);
  const [usdcHyperevmBridgeTxHash, setUsdcHyperevmBridgeTxHash] = useState<
    string | null
  >(null);
  const [usdcHyperevmBridgeTxChainId, setUsdcHyperevmBridgeTxChainId] =
    useState<number | null>(null);
  const [usdcHyperevmBridgeAmount, setUsdcHyperevmBridgeAmount] =
    useState<string>('');
  const [showUsdcHyperevmBridgeModal, setShowUsdcHyperevmBridgeModal] =
    useState(false);

  // Base ETH Transfer state
  const [baseEthTransferAmount, setBaseEthTransferAmount] =
    useState<string>('');
  const [baseEthTransferRecipient, setBaseEthTransferRecipient] =
    useState<string>('');
  const [baseEthTransferLoading, setBaseEthTransferLoading] = useState(false);
  const [baseEthTransferError, setBaseEthTransferError] = useState<
    string | null
  >(null);
  const [baseEthTransferTxHash, setBaseEthTransferTxHash] = useState<
    string | null
  >(null);
  const [showBaseEthTransferModal, setShowBaseEthTransferModal] =
    useState(false);

  // Ref to track chainId for async operations
  const chainIdRef = useRef<number>(chainId);

  // Update chainIdRef when chainId changes
  useEffect(() => {
    chainIdRef.current = chainId;
  }, [chainId]);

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

  const switchToBase = useCallback(async () => {
    setIsSwitchingNetwork(true);
    try {
      // First try to switch to Base mainnet
      await switchChain({ chainId: 8453 }); // Base mainnet
    } catch (error) {
      console.error('Failed to switch to Base:', error);

      // If switching fails, try to add the network first
      try {
        if (connector && 'addChain' in connector) {
          await (connector as any).addChain({
            chainId: 8453,
            name: 'Base',
            nativeCurrency: {
              name: 'Ethereum',
              symbol: 'ETH',
              decimals: 18,
            },
            rpcUrls: {
              default: {
                http: [
                  'https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
                ],
              },
            },
            blockExplorers: {
              default: {
                name: 'BaseScan',
                url: 'https://basescan.org',
              },
            },
          });

          // Then try to switch again
          await switchChain({ chainId: 8453 });
        }
      } catch (addError) {
        console.error('Failed to add Base network:', addError);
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
              default: { http: ['https://rpc.hyperliquid.xyz/evm'] },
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

  // Function to bridge USDC from Base to HyperEVM
  const executeUsdcBridge = useCallback(async () => {
    console.log('[USDC Bridge] Starting bridge execution...');
    console.log('[USDC Bridge] Initial chainId (hook):', chainId);
    console.log('[USDC Bridge] Initial chainId (ref):', chainIdRef.current);
    console.log('[USDC Bridge] Target baseChainId:', baseChainId);

    // No need to switch chains - we'll use getClientForChain to get a Base chain client
    // This is the recommended approach for Privy smart wallets
    console.log(
      '[USDC Bridge] Using getClientForChain - no chain switching needed'
    );

    if (!smartWallet?.address) {
      const error = 'No smart wallet connected';
      console.error('[USDC Bridge Error]', error);
      setUsdcBridgeError(error);
      return;
    }

    if (
      !usdcBaseToken ||
      usdcBaseToken === '0x0000000000000000000000000000000000000000'
    ) {
      const error = 'USDC Base token address not configured';
      console.error('[USDC Bridge Error]', error);
      setUsdcBridgeError(error);
      return;
    }

    if (
      !usdcHyperevmToken ||
      usdcHyperevmToken === '0x0000000000000000000000000000000000000000'
    ) {
      const error = 'USDC HyperEVM token address not configured';
      console.error('[USDC Bridge Error]', error);
      setUsdcBridgeError(error);
      return;
    }

    // Check balance - log details for debugging
    console.log('[USDC Bridge] Balance check details:');
    console.log('[USDC Bridge] Smart wallet address:', smartWallet.address);
    console.log('[USDC Bridge] Current chainId (hook):', chainId);
    console.log('[USDC Bridge] Base chainId:', baseChainId);
    console.log('[USDC Bridge] USDC Base token address:', usdcBaseToken);
    console.log('[USDC Bridge] USDC Base balance (raw):', usdcBaseBalance);
    console.log(
      '[USDC Bridge] USDC Base balance (formatted):',
      usdcBaseBalance
        ? formatUnits(usdcBaseBalance, usdcBaseDecimals || 6)
        : 'undefined/null'
    );
    console.log('[USDC Bridge] USDC Base decimals:', usdcBaseDecimals);

    if (!usdcBaseBalance || usdcBaseBalance === BigInt(0)) {
      const balanceStr = usdcBaseBalance
        ? formatUnits(usdcBaseBalance, usdcBaseDecimals || 6)
        : '0';
      const error = `No USDC balance to bridge. Smart wallet: ${smartWallet.address}, Balance: ${balanceStr} USDC, ChainId: ${chainId} (need ${baseChainId}). Please ensure you have USDC tokens in your smart wallet on Base.`;
      console.error('[USDC Bridge Error]', error);
      setUsdcBridgeError(error);
      return;
    }

    // Validate bridge amount input
    const bridgeAmountNum = parseFloat(usdcBridgeAmount);
    if (!usdcBridgeAmount || isNaN(bridgeAmountNum) || bridgeAmountNum <= 0) {
      const error = 'Please enter a valid bridge amount greater than 0';
      console.error('[USDC Bridge Error]', error);
      setUsdcBridgeError(error);
      return;
    }

    // Convert input amount to wei (USDC has 6 decimals)
    const usdcDecimalsValue = usdcBaseDecimals || 6;
    const inputAmountWei = BigInt(
      Math.floor(bridgeAmountNum * 10 ** usdcDecimalsValue)
    );
    // Check balance
    if (usdcBaseBalance !== undefined && inputAmountWei > usdcBaseBalance) {
      const error = `Insufficient balance. Available: ${formatUnits(
        usdcBaseBalance,
        usdcDecimalsValue
      )} USDC, Requested: ${usdcBridgeAmount} USDC`;
      console.error('[USDC Bridge Error]', error);
      setUsdcBridgeError(error);
      return;
    }

    const backendUrl = process.env.REACT_APP_BACKEND_URL;
    if (!backendUrl) {
      const error =
        'Backend URL not configured. Please set REACT_APP_BACKEND_URL in .env file.';
      console.error('[USDC Bridge Error]', error);
      setUsdcBridgeError(error);
      return;
    }

    try {
      setUsdcBridgeLoading(true);
      setUsdcBridgeError(null);
      setUsdcBridgeTxHash(null);

      const amountWei = String(inputAmountWei);
      console.log('[USDC Bridge] Parameters:', {
        fromChainId: baseChainId,
        toChainId: hyperevmChainId,
        fromToken: usdcBaseToken,
        toToken: usdcHyperevmToken,
        amountWei,
        fromAddress: smartWallet.address,
        backendUrl,
      });

      // Call backend to get bridge route with auto-slippage retry mechanism
      // Start with configured slippage and increase if transaction fails
      const baseSlippage = Number(
        process.env.REACT_APP_LIFI_SLIPPAGE || '0.005'
      );
      const slippageSteps = [
        baseSlippage,
        baseSlippage * 2,
        baseSlippage * 4,
        0.05,
      ]; // 0.5%, 1%, 2%, 5%
      let backendResponse: any = null;
      let lastError: any = null;

      // Try with increasing slippage until we succeed or run out of attempts
      for (
        let slippageAttempt = 0;
        slippageAttempt < slippageSteps.length;
        slippageAttempt++
      ) {
        const currentSlippage = slippageSteps[slippageAttempt];
        console.log(
          `[USDC Bridge] Attempt ${slippageAttempt + 1}/${
            slippageSteps.length
          } with slippage:`,
          {
            slippage: currentSlippage,
            slippagePercent: currentSlippage * 100,
          }
        );

        try {
          backendResponse = await fetchBridgeTransactions({
            fromChainId: baseChainId,
            toChainId: hyperevmChainId,
            fromToken: usdcBaseToken,
            toToken: usdcHyperevmToken,
            amountWei,
            fromAddress: smartWallet.address,
            slippage: currentSlippage,
          });

          // If we got a response, break out of the loop
          if (
            backendResponse &&
            backendResponse.transactions &&
            backendResponse.transactions.length > 0
          ) {
            console.log(
              `[USDC Bridge] Successfully fetched route with ${
                currentSlippage * 100
              }% slippage`
            );
            break;
          }
        } catch (fetchError: any) {
          console.warn(
            `[USDC Bridge] Failed to fetch route with ${
              currentSlippage * 100
            }% slippage:`,
            fetchError
          );
          lastError = fetchError;

          // If this is not the last attempt, continue to next slippage level
          if (slippageAttempt < slippageSteps.length - 1) {
            console.log(`[USDC Bridge] Retrying with higher slippage...`);
            continue;
          } else {
            // Last attempt failed, throw the error
            throw fetchError;
          }
        }
      }

      if (!backendResponse) {
        throw (
          lastError ||
          new Error('Failed to fetch bridge route with any slippage tolerance')
        );
      }

      console.log('[USDC Bridge] Backend response:', {
        transactionCount: backendResponse.transactions.length,
        stepsCount: (backendResponse as any).steps?.length || 0,
        routeId: backendResponse.routeId,
        estimatedTime: backendResponse.estimatedTime,
      });

      // Process steps sequentially according to li.fi documentation
      // Each step should be completed before moving to the next one
      const steps = (backendResponse as any).steps || [];

      if (steps.length === 0) {
        // Fallback to flat transactions array if steps are not available
        console.warn(
          '[USDC Bridge] No steps found, falling back to flat transactions array'
        );
        const sourceChainTransactions = backendResponse.transactions.filter(
          (t: any) => !t.chainId || t.chainId === baseChainId
        );
        if (sourceChainTransactions.length === 0) {
          throw new Error(
            'No transactions found for the source chain. Please ensure you are on Base network.'
          );
        }
        // Continue with existing logic for flat transactions
      } else {
        console.log(
          `[USDC Bridge] Found ${steps.length} step(s) to execute sequentially`
        );

        // Execute each step sequentially
        for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
          const step = steps[stepIndex];
          const stepTransactions = step.transactions || [];

          console.log(
            `[USDC Bridge] Executing Step ${stepIndex + 1}/${steps.length}:`,
            {
              stepId: step.stepId,
              tool: step.tool,
              fromChainId: step.fromChainId,
              toChainId: step.toChainId,
              transactionCount: stepTransactions.length,
            }
          );

          if (stepTransactions.length === 0) {
            console.warn(
              `[USDC Bridge] Step ${
                stepIndex + 1
              } has no transactions, skipping`
            );
            continue;
          }

          // Get the chain client for this step's chain
          const stepChainId = step.fromChainId;
          console.log(
            `[USDC Bridge] Step ${stepIndex + 1} requires chain ${stepChainId}`
          );

          let stepChainClient;
          try {
            stepChainClient = await getClientForChain({ id: stepChainId });
            console.log(
              `[USDC Bridge] Step ${
                stepIndex + 1
              } chain client obtained successfully`
            );
          } catch (clientError: any) {
            const error = `Failed to get chain client for step ${
              stepIndex + 1
            } (chain ${stepChainId}): ${
              clientError?.message || 'Unknown error'
            }`;
            console.error('[USDC Bridge Error]', error, clientError);
            setUsdcBridgeError(error);
            setUsdcBridgeLoading(false);
            return;
          }

          if (!stepChainClient) {
            const error = `Failed to get chain client for step ${
              stepIndex + 1
            }`;
            console.error('[USDC Bridge Error]', error);
            setUsdcBridgeError(error);
            setUsdcBridgeLoading(false);
            return;
          }

          // Check if approval is needed for this step
          const stepHasApprovalTx = stepTransactions.some(
            (t: any) =>
              t.data?.startsWith('0x095ea7b3') || // approve() selector
              t.data?.startsWith('0x7af4e1e9') // permit() selector
          );

          console.log(
            `[USDC Bridge] Step ${stepIndex + 1} has approval transaction:`,
            stepHasApprovalTx
          );

          // Check ETH balance for this step's chain
          try {
            const stepChain = defineChain({
              id: stepChainId,
              name:
                stepChainId === baseChainId
                  ? 'Base'
                  : stepChainId === hyperevmChainId
                  ? 'HyperEVM'
                  : `Chain ${stepChainId}`,
              network: stepChainId === baseChainId ? 'base' : 'unknown',
              nativeCurrency: {
                decimals: 18,
                name: 'Ethereum',
                symbol: 'ETH',
              },
              rpcUrls: {
                default: {
                  http:
                    stepChainId === baseChainId
                      ? [
                          'https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
                        ]
                      : stepChainId === hyperevmChainId
                      ? ['https://rpc.hyperliquid.xyz/evm']
                      : [],
                },
                public: {
                  http:
                    stepChainId === baseChainId
                      ? [
                          'https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
                        ]
                      : stepChainId === hyperevmChainId
                      ? ['https://rpc.hyperliquid.xyz/evm']
                      : [],
                },
              },
            });

            const stepPublicClient = createPublicClient({
              chain: stepChain,
              transport: http(),
            });

            const stepEthBalance = await stepPublicClient.getBalance({
              address: smartWallet.address as `0x${string}`,
            });

            console.log(
              `[USDC Bridge] Step ${
                stepIndex + 1
              } ETH balance on chain ${stepChainId}:`,
              {
                raw: stepEthBalance.toString(),
                formatted: formatUnits(stepEthBalance, 18),
              }
            );

            // Calculate total ETH value needed from step transactions
            const stepTotalValueNeeded = stepTransactions.reduce(
              (sum: bigint, t: any) => {
                if (
                  t.value &&
                  typeof t.value === 'string' &&
                  t.value.startsWith('0x')
                ) {
                  const hexValue = t.value.toLowerCase();
                  if (hexValue !== '0x0' && hexValue !== '0x') {
                    return sum + BigInt(hexValue);
                  }
                }
                return sum;
              },
              BigInt(0)
            );

            console.log(
              `[USDC Bridge] Step ${stepIndex + 1} total ETH value needed:`,
              {
                raw: stepTotalValueNeeded.toString(),
                formatted: formatUnits(stepTotalValueNeeded, 18),
              }
            );

            if (stepEthBalance < stepTotalValueNeeded) {
              const error = `Insufficient ETH balance on chain ${stepChainId} for Step ${
                stepIndex + 1
              }. Required: ${formatUnits(
                stepTotalValueNeeded,
                18
              )} ETH, Available: ${formatUnits(
                stepEthBalance,
                18
              )} ETH. Please add ETH to your wallet.`;
              console.error('[USDC Bridge Error]', error);
              setUsdcBridgeError(error);
              setUsdcBridgeLoading(false);
              return;
            }
          } catch (balanceError: any) {
            console.warn(
              `[USDC Bridge] Failed to check ETH balance for Step ${
                stepIndex + 1
              }:`,
              balanceError
            );
            // Continue anyway - the transaction will fail with a clear error if balance is insufficient
          }

          // Check allowance and add approval if needed
          // Step 1: Bridge on Base - needs approval for USDC Base token
          // Step 2: Swap on HyperEVM - needs approval for the token received from bridge
          if (!stepHasApprovalTx) {
            console.log(
              `[USDC Bridge] Step ${
                stepIndex + 1
              } - No approval transaction found, checking allowance on Base chain...`
            );
            try {
              // Find the contract address that needs approval (the transaction that's not an approval)
              const contractTx =
                stepTransactions.find(
                  (t: any) =>
                    !t.data?.startsWith('0x095ea7b3') &&
                    !t.data?.startsWith('0x7af4e1e9')
                ) || stepTransactions[stepTransactions.length - 1];

              const spenderContract = contractTx.to as `0x${string}`;
              console.log(
                `[USDC Bridge] Step ${stepIndex + 1} spender contract address:`,
                spenderContract
              );

              // Determine which token needs approval based on the step
              let tokenAddress: string;

              if (stepIndex === 0 && stepChainId === baseChainId) {
                // Step 1: Bridge on Base - approve USDC Base token
                tokenAddress = usdcBaseToken;
                console.log(
                  `[USDC Bridge] Step ${
                    stepIndex + 1
                  } - Checking approval for USDC Base token`
                );
              } else if (stepIndex === 1 && stepChainId === hyperevmChainId) {
                // Step 2: Swap on HyperEVM - approve the token received from bridge (fromToken)
                tokenAddress = step.fromToken || usdcHyperevmToken;
                console.log(
                  `[USDC Bridge] Step ${
                    stepIndex + 1
                  } - Checking approval for token:`,
                  tokenAddress
                );
              } else {
                // For other steps, try to infer from step data
                tokenAddress = step.fromToken || '';
                console.log(
                  `[USDC Bridge] Step ${
                    stepIndex + 1
                  } - Checking approval for token:`,
                  tokenAddress
                );
              }

              if (
                !tokenAddress ||
                tokenAddress === '0x0000000000000000000000000000000000000000'
              ) {
                console.warn(
                  `[USDC Bridge] Step ${
                    stepIndex + 1
                  } - Cannot determine token address for approval check`
                );
              } else {
                // Create a public client for this step's chain
                const stepChainConfig = defineChain({
                  id: stepChainId,
                  name:
                    stepChainId === baseChainId
                      ? 'Base'
                      : stepChainId === hyperevmChainId
                      ? 'HyperEVM'
                      : `Chain ${stepChainId}`,
                  network: stepChainId === baseChainId ? 'base' : 'unknown',
                  nativeCurrency: {
                    decimals: 18,
                    name: 'Ethereum',
                    symbol: 'ETH',
                  },
                  rpcUrls: {
                    default: {
                      http:
                        stepChainId === baseChainId
                          ? [
                              'https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
                            ]
                          : stepChainId === hyperevmChainId
                          ? ['https://rpc.hyperliquid.xyz/evm']
                          : [],
                    },
                    public: {
                      http:
                        stepChainId === baseChainId
                          ? [
                              'https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
                            ]
                          : stepChainId === hyperevmChainId
                          ? ['https://rpc.hyperliquid.xyz/evm']
                          : [],
                    },
                  },
                });

                const stepPublicClient = createPublicClient({
                  chain: stepChainConfig,
                  transport: http(),
                });

                // Get token balance to determine required amount
                let requiredAmount = inputAmountWei;
                try {
                  const tokenBalance = await stepPublicClient.readContract({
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
                    args: [smartWallet.address as `0x${string}`],
                  });

                  // Use the full balance for approval (or a large amount)
                  requiredAmount = tokenBalance || maxUint256;
                  console.log(
                    `[USDC Bridge] Step ${stepIndex + 1} token balance:`,
                    tokenBalance?.toString()
                  );
                } catch (balanceError) {
                  console.warn(
                    `[USDC Bridge] Step ${
                      stepIndex + 1
                    } - Could not get token balance, using maxUint256 for approval`
                  );
                  requiredAmount = maxUint256;
                }

                const currentAllowance = await stepPublicClient.readContract({
                  address: tokenAddress as `0x${string}`,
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
                  args: [smartWallet.address as `0x${string}`, spenderContract],
                });

                const allowance = currentAllowance || BigInt(0);

                console.log(
                  `[USDC Bridge] Step ${stepIndex + 1} current allowance:`,
                  allowance.toString()
                );
                console.log(
                  `[USDC Bridge] Step ${stepIndex + 1} required amount:`,
                  requiredAmount.toString()
                );

                if (allowance < requiredAmount) {
                  console.log(
                    `[USDC Bridge] Step ${
                      stepIndex + 1
                    } - Insufficient allowance, adding approval transaction...`
                  );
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
                    args: [spenderContract, maxUint256],
                  });

                  stepTransactions.unshift({
                    to: tokenAddress,
                    data: approvalData,
                    value: '0x0',
                    chainId: stepChainId,
                  });
                  console.log(
                    `[USDC Bridge] Step ${
                      stepIndex + 1
                    } - Approval transaction added for token ${tokenAddress}`
                  );
                } else {
                  console.log(
                    `[USDC Bridge] Step ${stepIndex + 1} - Sufficient allowance`
                  );
                }
              }
            } catch (error: any) {
              console.error(
                `[USDC Bridge] Step ${
                  stepIndex + 1
                } - Failed to check allowance:`,
                error
              );
              console.warn(
                `[USDC Bridge] Step ${
                  stepIndex + 1
                } - Proceeding without allowance check - transaction may fail if approval is needed`
              );
            }
          }

          // Prepare transactions for this step
          const stepCalls = stepTransactions.map((t: any, txIndex: number) => {
            let valueBigInt: bigint = BigInt(0);

            if (t.value) {
              if (typeof t.value === 'string' && t.value.startsWith('0x')) {
                const hexValue = t.value.toLowerCase();
                if (hexValue !== '0x0' && hexValue !== '0x') {
                  valueBigInt = BigInt(hexValue);
                }
              }
            }

            console.log(
              `[USDC Bridge] Step ${stepIndex + 1}, Transaction ${
                txIndex + 1
              }:`,
              {
                to: t.to,
                value: valueBigInt.toString(),
                valueHex: `0x${valueBigInt.toString(16)}`,
                chainId: t.chainId || stepChainId,
              }
            );

            return {
              to: t.to as `0x${string}`,
              data: (t.data || '0x') as `0x${string}`,
              value: valueBigInt,
            };
          });

          // Execute transactions for this step
          console.log(
            `[USDC Bridge] Executing Step ${stepIndex + 1} transactions...`
          );
          let stepTxHash: string;
          try {
            stepTxHash = await stepChainClient.sendTransaction(
              { calls: stepCalls },
              {
                uiOptions: {
                  showWalletUIs: false,
                },
              }
            );
            console.log(
              `[USDC Bridge] Step ${stepIndex + 1} transaction submitted:`,
              stepTxHash
            );

            // Store the transaction hash (for the first step, this is the bridge tx)
            if (stepIndex === 0) {
              setUsdcBridgeTxHash(stepTxHash);
              setUsdcBridgeTxChainId(stepChainId);
            }

            // For the first step (bridge), wait for it to complete and verify success before proceeding
            if (stepIndex === 0 && steps.length > 1) {
              console.log(
                `[USDC Bridge] Waiting for Step ${
                  stepIndex + 1
                } (bridge) to complete before executing Step ${
                  stepIndex + 2
                }...`
              );

              // Wait for transaction to be mined and check receipt
              try {
                const stepChainConfig = defineChain({
                  id: stepChainId,
                  name:
                    stepChainId === baseChainId
                      ? 'Base'
                      : stepChainId === hyperevmChainId
                      ? 'HyperEVM'
                      : `Chain ${stepChainId}`,
                  network: stepChainId === baseChainId ? 'base' : 'unknown',
                  nativeCurrency: {
                    decimals: 18,
                    name: 'Ethereum',
                    symbol: 'ETH',
                  },
                  rpcUrls: {
                    default: {
                      http:
                        stepChainId === baseChainId
                          ? [
                              'https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
                            ]
                          : stepChainId === hyperevmChainId
                          ? ['https://rpc.hyperliquid.xyz/evm']
                          : [],
                    },
                    public: {
                      http:
                        stepChainId === baseChainId
                          ? [
                              'https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
                            ]
                          : stepChainId === hyperevmChainId
                          ? ['https://rpc.hyperliquid.xyz/evm']
                          : [],
                    },
                  },
                });

                const stepPublicClient = createPublicClient({
                  chain: stepChainConfig,
                  transport: http(),
                });

                // Wait for transaction receipt
                console.log(`[USDC Bridge] Waiting for transaction receipt...`);
                const receipt =
                  await stepPublicClient.waitForTransactionReceipt({
                    hash: stepTxHash as `0x${string}`,
                    timeout: 120000, // 2 minutes timeout
                  });

                console.log(
                  `[USDC Bridge] Step ${stepIndex + 1} transaction receipt:`,
                  {
                    status: receipt.status,
                    blockNumber: receipt.blockNumber,
                    gasUsed: receipt.gasUsed.toString(),
                  }
                );

                // Check if transaction succeeded
                if (receipt.status === 'success') {
                  console.log(
                    `[USDC Bridge] Step ${
                      stepIndex + 1
                    } transaction confirmed successfully`
                  );

                  // For cross-chain bridges, we need to wait for the bridge to complete on the destination chain
                  // This can take time, so we'll wait a bit longer
                  console.log(
                    `[USDC Bridge] Waiting for bridge to complete on destination chain...`
                  );
                  await new Promise((resolve) => setTimeout(resolve, 60000)); // Wait 60 seconds for bridge completion
                  console.log(`[USDC Bridge] Proceeding to next step...`);
                } else {
                  // Transaction reverted - funds were returned
                  const error =
                    `Step ${
                      stepIndex + 1
                    } transaction reverted. The bridge transaction failed and your funds were returned (minus gas fees). This usually happens when:\n` +
                    `1. The bridge route expired or exchange rate changed\n` +
                    `2. Slippage tolerance was exceeded\n` +
                    `3. Insufficient liquidity\n\n` +
                    `Please try again with a fresh bridge route.`;
                  console.error(`[USDC Bridge]`, error);
                  throw new Error(error);
                }
              } catch (receiptError: any) {
                console.error(
                  `[USDC Bridge] Error waiting for Step ${
                    stepIndex + 1
                  } transaction:`,
                  receiptError
                );
                // If we can't verify the receipt, still proceed but log a warning
                console.warn(
                  `[USDC Bridge] Could not verify transaction receipt, proceeding anyway...`
                );
                await new Promise((resolve) => setTimeout(resolve, 60000)); // Wait 60 seconds
              }
            }
          } catch (stepError: any) {
            console.error(
              `[USDC Bridge] Step ${stepIndex + 1} execution error:`,
              stepError
            );

            let userFriendlyError =
              stepError?.message || `Step ${stepIndex + 1} execution failed`;

            // Check for specific error types
            const errorMessage = stepError?.message || '';
            const errorDetails = stepError?.details || '';
            const errorString = `${errorMessage} ${errorDetails}`.toLowerCase();

            if (
              errorString.includes('return amount') ||
              errorString.includes('not enough') ||
              errorString.includes('52657475726e') || // "Return" in hex
              errorString.includes('slippage') ||
              errorString.includes('expired') ||
              errorString.includes('route')
            ) {
              const currentSlippage =
                Number(process.env.REACT_APP_LIFI_SLIPPAGE || '0.005') * 100;
              userFriendlyError =
                `Bridge route may have expired or exchange rate changed.\n` +
                `The expected return amount is no longer sufficient.\n\n` +
                `Current slippage tolerance: ${currentSlippage}%\n` +
                `Possible solutions:\n` +
                `1. Try again to get a fresh bridge route with updated rates\n` +
                `2. Increase slippage tolerance by setting REACT_APP_LIFI_SLIPPAGE to a higher value (e.g., 0.05 for 5%)\n` +
                `3. Execute the transaction immediately after getting the route to minimize delay`;
            } else if (
              errorString.includes('allowance') ||
              errorString.includes('transfer_from_failed') ||
              errorString.includes('transfer from failed')
            ) {
              userFriendlyError =
                `Token approval issue. The contract needs approval to spend your tokens.\n` +
                `An approval transaction was attempted but may have failed.\n` +
                `Please try again or manually approve the contract.`;
            } else if (
              errorString.includes('balance') ||
              errorString.includes('insufficient')
            ) {
              userFriendlyError = `Insufficient balance. Please ensure you have enough tokens and ETH for gas.`;
            }

            console.error(
              `[USDC Bridge] Step ${stepIndex + 1} error details:`,
              {
                message: stepError?.message,
                details: stepError?.details,
                cause: stepError?.cause,
                code: stepError?.code,
              }
            );

            setUsdcBridgeError(userFriendlyError);
            setUsdcBridgeLoading(false);
            return;
          }
        }

        // All steps completed successfully
        console.log('[USDC Bridge] All steps executed successfully');
        setUsdcBridgeLoading(false);
        return;
      }

      // Legacy code path for flat transactions array (if steps are not available)
      const sourceChainTransactions = backendResponse.transactions.filter(
        (t: any) => !t.chainId || t.chainId === baseChainId
      );

      if (sourceChainTransactions.length === 0) {
        throw new Error(
          'No transactions found for the source chain. Please ensure you are on Base network.'
        );
      }

      console.log(
        `[USDC Bridge] Executing ${sourceChainTransactions.length} transaction(s) on source chain (Base)...`
      );

      // Check if approval is needed
      const hasApprovalTx = sourceChainTransactions.some(
        (t: any) =>
          t.data?.startsWith('0x095ea7b3') || // approve() selector
          t.data?.startsWith('0x7af4e1e9') // permit() selector
      );

      console.log(
        '[USDC Bridge] Has approval transaction in batch:',
        hasApprovalTx
      );

      // Use Privy's getClientForChain to get a Base chain client
      // This is the recommended way to switch chains for smart wallets
      // See: https://docs.privy.io/wallets/using-wallets/evm-smart-wallets/usage#switch-chains
      console.log(
        '[USDC Bridge] Getting Base chain client using getClientForChain...'
      );
      let baseChainClient;
      try {
        baseChainClient = await getClientForChain({ id: baseChainId });
        console.log('[USDC Bridge] Base chain client obtained successfully');
      } catch (clientError: any) {
        const error = `Failed to get Base chain client: ${
          clientError?.message || 'Unknown error'
        }`;
        console.error('[USDC Bridge Error]', error, clientError);
        setUsdcBridgeError(error);
        setUsdcBridgeLoading(false);
        return;
      }

      if (!baseChainClient) {
        const error = 'Failed to get Base chain client';
        console.error('[USDC Bridge Error]', error);
        setUsdcBridgeError(error);
        setUsdcBridgeLoading(false);
        return;
      }

      // Check ETH balance on Base (needed for gas + transaction value)
      try {
        const baseChain = defineChain({
          id: baseChainId,
          name: 'Base',
          network: 'base',
          nativeCurrency: {
            decimals: 18,
            name: 'Ethereum',
            symbol: 'ETH',
          },
          rpcUrls: {
            default: {
              http: [
                'https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
              ],
            },
            public: {
              http: [
                'https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
              ],
            },
          },
          blockExplorers: {
            default: {
              name: 'BaseScan',
              url: 'https://basescan.org',
            },
          },
        });

        const basePublicClient = createPublicClient({
          chain: baseChain,
          transport: http(),
        });

        const ethBalance = await basePublicClient.getBalance({
          address: smartWallet.address as `0x${string}`,
        });

        console.log('[USDC Bridge] ETH balance on Base:', {
          raw: ethBalance.toString(),
          formatted: formatUnits(ethBalance, 18),
        });

        // Calculate total ETH value needed from transactions
        const totalValueNeeded = sourceChainTransactions.reduce(
          (sum: bigint, t: any) => {
            if (
              t.value &&
              typeof t.value === 'string' &&
              t.value.startsWith('0x')
            ) {
              const hexValue = t.value.toLowerCase();
              if (hexValue !== '0x0' && hexValue !== '0x') {
                return sum + BigInt(hexValue);
              }
            }
            return sum;
          },
          BigInt(0)
        );

        console.log('[USDC Bridge] Total ETH value needed from transactions:', {
          raw: totalValueNeeded.toString(),
          formatted: formatUnits(totalValueNeeded, 18),
        });

        if (ethBalance < totalValueNeeded) {
          const error = `Insufficient ETH balance on Base. Required: ${formatUnits(
            totalValueNeeded,
            18
          )} ETH, Available: ${formatUnits(
            ethBalance,
            18
          )} ETH. Please add ETH to your wallet.`;
          console.error('[USDC Bridge Error]', error);
          setUsdcBridgeError(error);
          setUsdcBridgeLoading(false);
          return;
        }
      } catch (balanceError: any) {
        console.warn(
          '[USDC Bridge] Failed to check ETH balance:',
          balanceError
        );
        // Continue anyway - the transaction will fail with a clear error if balance is insufficient
      }

      // Check allowance using Base chain and add approval if needed
      if (!hasApprovalTx) {
        console.log(
          '[USDC Bridge] No approval transaction found, checking allowance on Base chain...'
        );
        try {
          // Find the bridge contract address (the transaction that's not an approval)
          const bridgeTx =
            sourceChainTransactions.find(
              (t: any) =>
                !t.data?.startsWith('0x095ea7b3') &&
                !t.data?.startsWith('0x7af4e1e9')
            ) || sourceChainTransactions[sourceChainTransactions.length - 1];

          const bridgeContract = bridgeTx.to as `0x${string}`;
          console.log('[USDC Bridge] Bridge contract address:', bridgeContract);
          console.log(
            '[USDC Bridge] Smart wallet address:',
            smartWallet.address
          );
          console.log('[USDC Bridge] USDC token address:', usdcBaseToken);
          console.log(
            '[USDC Bridge] Required amount:',
            inputAmountWei.toString()
          );

          // Create a Base chain public client to check allowance
          const baseChain = defineChain({
            id: baseChainId,
            name: 'Base',
            network: 'base',
            nativeCurrency: {
              decimals: 18,
              name: 'Ethereum',
              symbol: 'ETH',
            },
            rpcUrls: {
              default: {
                http: [
                  'https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
                ],
              },
              public: {
                http: [
                  'https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
                ],
              },
            },
            blockExplorers: {
              default: {
                name: 'BaseScan',
                url: 'https://basescan.org',
              },
            },
          });

          const basePublicClient = createPublicClient({
            chain: baseChain,
            transport: http(),
          });

          const currentAllowance = await basePublicClient.readContract({
            address: usdcBaseToken as `0x${string}`,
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

          console.log('[USDC Bridge] Current allowance:', allowance.toString());
          console.log(
            '[USDC Bridge] Required amount:',
            requiredAmount.toString()
          );
          console.log(
            '[USDC Bridge] Allowance formatted:',
            formatUnits(allowance, usdcBaseDecimals || 6)
          );
          console.log(
            '[USDC Bridge] Required formatted:',
            formatUnits(requiredAmount, usdcBaseDecimals || 6)
          );

          if (allowance < requiredAmount) {
            console.log(
              '[USDC Bridge] Insufficient allowance, adding approval transaction...'
            );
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
              args: [bridgeContract, maxUint256],
            });

            sourceChainTransactions.unshift({
              to: usdcBaseToken,
              data: approvalData,
              value: '0x0', // No ETH value for ERC20 approval
              chainId: baseChainId,
            });
            console.log('[USDC Bridge] Approval transaction details:', {
              to: usdcBaseToken,
              data: approvalData.substring(0, 74), // First 4 bytes (selector) + address
              spender: bridgeContract,
              amount: maxUint256.toString(),
            });
            console.log('[USDC Bridge] Approval transaction added to batch');
            console.log(
              '[USDC Bridge] Updated transaction count:',
              sourceChainTransactions.length
            );
          } else {
            console.log(
              '[USDC Bridge] Sufficient allowance, no approval needed'
            );
          }
        } catch (error: any) {
          console.error('[USDC Bridge] Failed to check allowance:', error);
          console.warn(
            '[USDC Bridge] Proceeding without allowance check - transaction may fail if approval is needed'
          );
          // Continue - the transaction will fail with a clear error if approval is needed
        }
      } else {
        console.log(
          '[USDC Bridge] Approval transaction already in batch, skipping allowance check'
        );
      }

      // Prepare batch transaction calls for Base chain
      console.log('[USDC Bridge] Preparing batch transaction calls...');
      console.log(
        '[USDC Bridge] Source transactions count:',
        sourceChainTransactions.length
      );

      // Log all source transactions first
      sourceChainTransactions.forEach((t: any, index: number) => {
        console.log(`[USDC Bridge] Source transaction ${index + 1}:`, {
          to: t.to,
          value: t.value,
          valueType: typeof t.value,
          chainId: t.chainId,
          dataLength: t.data?.length || 0,
          dataPrefix: t.data?.substring(0, 10),
        });
      });

      const calls = sourceChainTransactions.map((t: any, index: number) => {
        let valueBigInt: bigint = BigInt(0);

        // Handle value conversion - the API returns hex strings like "0x6bd2774c220"
        if (t.value) {
          if (typeof t.value === 'string') {
            if (t.value.startsWith('0x')) {
              // Hex string value (e.g., "0x6bd2774c220" or "0x0")
              const hexValue = t.value.toLowerCase();
              if (hexValue !== '0x0' && hexValue !== '0x') {
                valueBigInt = BigInt(hexValue);
              }
            } else {
              // Decimal string value - convert to wei (assuming ETH, 18 decimals)
              const numValue = parseFloat(t.value);
              if (!isNaN(numValue) && numValue > 0) {
                valueBigInt = BigInt(Math.floor(numValue * 1e18));
              }
            }
          } else if (
            typeof t.value === 'number' ||
            typeof t.value === 'bigint'
          ) {
            valueBigInt = BigInt(t.value);
          }
        }

        const callData = (t.data || '0x') as `0x${string}`;
        const callTo = t.to as `0x${string}`;

        // Log each transaction for debugging
        console.log(
          `[USDC Bridge] Prepared call ${index + 1}/${
            sourceChainTransactions.length
          }:`,
          {
            to: callTo,
            value: valueBigInt.toString(),
            valueHex: `0x${valueBigInt.toString(16)}`,
            valueETH: formatUnits(valueBigInt, 18),
            dataLength: callData.length,
            dataPrefix: callData.substring(0, 10), // First 4 bytes (function selector)
            isApproval: callData.startsWith('0x095ea7b3'),
          }
        );

        return {
          to: callTo,
          data: callData,
          value: valueBigInt,
        };
      });

      console.log('[USDC Bridge] Prepared calls:', calls.length);
      console.log(
        '[USDC Bridge] Calls summary:',
        calls.map((c: any, i: number) => ({
          index: i,
          to: c.to,
          value: c.value.toString(),
          hasData: c.data && c.data !== '0x',
        }))
      );

      // Execute transactions via Privy smart wallet on Base chain
      console.log(
        '[USDC Bridge] Executing batch transactions on Base chain...'
      );
      let txHash: string;
      try {
        console.log(
          '[USDC Bridge] Sending transaction with calls:',
          JSON.stringify(calls, (key, value) =>
            typeof value === 'bigint' ? value.toString() : value
          )
        );

        txHash = await baseChainClient.sendTransaction(
          { calls },
          {
            uiOptions: {
              showWalletUIs: false,
            },
          }
        );
        console.log('[USDC Bridge] Bridge transaction submitted:', txHash);
        setUsdcBridgeTxHash(txHash);
        setUsdcBridgeTxChainId(baseChainId); // Store Base chainId since transaction was executed on Base

        // Refresh balances after a delay
        setTimeout(() => {
          refetchUsdcBaseBalance();
          refetchSmartWalletERC20();
        }, 3000);
      } catch (txError: any) {
        console.error('[USDC Bridge] Bridge transaction error:', txError);
        console.error('[USDC Bridge] Error details:', {
          message: txError?.message,
          code: txError?.code,
          name: txError?.name,
          cause: txError?.cause,
          stack: txError?.stack,
        });

        let userFriendlyError = txError?.message || 'Bridge transaction failed';

        // Check for specific error types
        if (
          userFriendlyError.includes('0x7939f424') ||
          userFriendlyError.includes('7939f424') ||
          userFriendlyError.includes('allowance') ||
          userFriendlyError.includes('exceeds allowance')
        ) {
          userFriendlyError =
            'Bridge transaction failed due to insufficient token approval.\n' +
            'The bridge contract needs approval to spend your USDC. ' +
            'An approval transaction was attempted but may have failed. ' +
            'Please try again or manually approve the bridge contract.';
        } else if (
          userFriendlyError.includes('reverted') ||
          userFriendlyError.includes('simulation') ||
          userFriendlyError.includes('UserOperation reverted')
        ) {
          userFriendlyError =
            'Bridge transaction failed during simulation. This could be due to:\n' +
            '1. Insufficient balance or allowance\n' +
            '2. Invalid transaction parameters\n' +
            '3. Bridge route expired or invalid\n' +
            '4. Network congestion\n\n' +
            'Please check the console logs for more details and try again.';
        }

        setUsdcBridgeError(userFriendlyError);
        setUsdcBridgeLoading(false);
        return;
      }

      console.log('[USDC Bridge] Bridge initiated successfully:', txHash);
      if (backendResponse.estimatedTime) {
        console.log(
          `[USDC Bridge] Estimated bridge time: ${Math.round(
            backendResponse.estimatedTime
          )} seconds`
        );
      }
    } catch (e: any) {
      const errorMessage = e?.message || 'USDC Bridge failed';
      console.error('[USDC Bridge] Error:', e);
      setUsdcBridgeError(errorMessage);
    } finally {
      setUsdcBridgeLoading(false);
    }
  }, [
    chainId,
    baseChainId,
    hyperevmChainId,
    wallets,
    switchChain,
    smartWallet?.address,
    usdcBaseToken,
    usdcHyperevmToken,
    usdcBaseBalance,
    usdcBaseDecimals,
    usdcBridgeAmount,
    sendBatchTransactions,
    refetchUsdcBaseBalance,
    refetchSmartWalletERC20,
    publicClient,
    chainIdRef,
    getClientForChain,
  ]);

  // Function to transfer Base ETH
  const executeBaseEthTransfer = useCallback(async () => {
    console.log('[Base ETH Transfer] Starting transfer...');

    if (!smartWallet?.address) {
      const error = 'No smart wallet connected';
      console.error('[Base ETH Transfer Error]', error);
      setBaseEthTransferError(error);
      return;
    }

    if (
      !baseEthTransferRecipient ||
      !baseEthTransferRecipient.startsWith('0x')
    ) {
      const error = 'Please enter a valid recipient address';
      console.error('[Base ETH Transfer Error]', error);
      setBaseEthTransferError(error);
      return;
    }

    const transferAmountNum = parseFloat(baseEthTransferAmount);
    if (
      !baseEthTransferAmount ||
      isNaN(transferAmountNum) ||
      transferAmountNum <= 0
    ) {
      const error = 'Please enter a valid transfer amount greater than 0';
      console.error('[Base ETH Transfer Error]', error);
      setBaseEthTransferError(error);
      return;
    }

    // Check balance
    if (!baseEthBalance || baseEthBalance.value === BigInt(0)) {
      const error = 'No ETH balance on Base. Please add ETH to your wallet.';
      console.error('[Base ETH Transfer Error]', error);
      setBaseEthTransferError(error);
      setBaseEthTransferLoading(false);
      return;
    }

    const amountWei = BigInt(Math.floor(transferAmountNum * 10 ** 18));
    if (amountWei > baseEthBalance.value) {
      const error = `Insufficient balance. Available: ${formatUnits(
        baseEthBalance.value,
        18
      )} ETH, Requested: ${baseEthTransferAmount} ETH`;
      console.error('[Base ETH Transfer Error]', error);
      setBaseEthTransferError(error);
      setBaseEthTransferLoading(false);
      return;
    }

    try {
      setBaseEthTransferLoading(true);
      setBaseEthTransferError(null);
      setBaseEthTransferTxHash(null);

      // Get Base chain client using getClientForChain
      console.log('[Base ETH Transfer] Getting Base chain client...');
      let baseChainClient;
      try {
        baseChainClient = await getClientForChain({ id: baseChainId });
        console.log(
          '[Base ETH Transfer] Base chain client obtained successfully'
        );
      } catch (clientError: any) {
        const error = `Failed to get Base chain client: ${
          clientError?.message || 'Unknown error'
        }`;
        console.error('[Base ETH Transfer Error]', error, clientError);
        setBaseEthTransferError(error);
        setBaseEthTransferLoading(false);
        return;
      }

      if (!baseChainClient) {
        const error = 'Failed to get Base chain client';
        console.error('[Base ETH Transfer Error]', error);
        setBaseEthTransferError(error);
        setBaseEthTransferLoading(false);
        return;
      }

      // Send ETH transfer
      console.log('[Base ETH Transfer] Sending transaction...', {
        to: baseEthTransferRecipient,
        amount: amountWei.toString(),
        amountETH: baseEthTransferAmount,
      });

      const txHash = await baseChainClient.sendTransaction(
        {
          to: baseEthTransferRecipient as `0x${string}`,
          value: amountWei,
        },
        {
          uiOptions: {
            showWalletUIs: false,
          },
        }
      );

      console.log('[Base ETH Transfer] Transfer submitted:', txHash);
      setBaseEthTransferTxHash(txHash);

      // Refresh balance after a delay
      setTimeout(() => {
        refetchBaseEthBalance();
      }, 3000);
    } catch (e: any) {
      const errorMessage = e?.message || 'Base ETH transfer failed';
      console.error('[Base ETH Transfer] Error:', e);
      setBaseEthTransferError(errorMessage);
    } finally {
      setBaseEthTransferLoading(false);
    }
  }, [
    smartWallet?.address,
    baseEthTransferRecipient,
    baseEthTransferAmount,
    baseEthBalance,
    baseChainId,
    getClientForChain,
    refetchBaseEthBalance,
  ]);

  // Function to bridge USDC from Arbitrum to HyperEVM
  const executeUsdcArbBridge = useCallback(async () => {
    console.log('[USDC Arb Bridge] Starting bridge execution...');
    console.log('[USDC Arb Bridge] Target arbitrumChainId:', arbitrumChainId);

    if (!smartWallet?.address) {
      const error = 'No smart wallet connected';
      console.error('[USDC Arb Bridge Error]', error);
      setUsdcArbBridgeError(error);
      return;
    }

    if (
      !usdcArbitrumToken ||
      usdcArbitrumToken === '0x0000000000000000000000000000000000000000'
    ) {
      const error = 'USDC Arbitrum token address not configured';
      console.error('[USDC Arb Bridge Error]', error);
      setUsdcArbBridgeError(error);
      return;
    }

    if (
      !usdcHyperevmToken ||
      usdcHyperevmToken === '0x0000000000000000000000000000000000000000'
    ) {
      const error = 'USDC HyperEVM token address not configured';
      console.error('[USDC Arb Bridge Error]', error);
      setUsdcArbBridgeError(error);
      return;
    }

    if (!usdcArbitrumBalance || usdcArbitrumBalance === BigInt(0)) {
      const balanceStr = usdcArbitrumBalance
        ? formatUnits(usdcArbitrumBalance, usdcArbitrumDecimals || 6)
        : '0';
      const error = `No USDC balance to bridge. Smart wallet: ${smartWallet.address}, Balance: ${balanceStr} USDC. Please ensure you have USDC tokens in your smart wallet on Arbitrum.`;
      console.error('[USDC Arb Bridge Error]', error);
      setUsdcArbBridgeError(error);
      setUsdcArbBridgeLoading(false);
      return;
    }

    const bridgeAmountNum = parseFloat(usdcArbBridgeAmount);
    if (
      !usdcArbBridgeAmount ||
      isNaN(bridgeAmountNum) ||
      bridgeAmountNum <= 0
    ) {
      const error = 'Please enter a valid bridge amount greater than 0';
      console.error('[USDC Arb Bridge Error]', error);
      setUsdcArbBridgeError(error);
      setUsdcArbBridgeLoading(false);
      return;
    }

    const usdcDecimalsValue = usdcArbitrumDecimals || 6;
    const inputAmountWei = BigInt(
      Math.floor(bridgeAmountNum * 10 ** usdcDecimalsValue)
    );
    if (
      usdcArbitrumBalance !== undefined &&
      inputAmountWei > usdcArbitrumBalance
    ) {
      const error = `Insufficient balance. Available: ${formatUnits(
        usdcArbitrumBalance,
        usdcDecimalsValue
      )} USDC, Requested: ${usdcArbBridgeAmount} USDC`;
      console.error('[USDC Arb Bridge Error]', error);
      setUsdcArbBridgeError(error);
      setUsdcArbBridgeLoading(false);
      return;
    }

    const backendUrl = process.env.REACT_APP_BACKEND_URL;
    if (!backendUrl) {
      const error =
        'Backend URL not configured. Please set REACT_APP_BACKEND_URL in .env file.';
      console.error('[USDC Arb Bridge Error]', error);
      setUsdcArbBridgeError(error);
      setUsdcArbBridgeLoading(false);
      return;
    }

    try {
      setUsdcArbBridgeLoading(true);
      setUsdcArbBridgeError(null);
      setUsdcArbBridgeTxHash(null);

      const amountWei = String(inputAmountWei);
      console.log('[USDC Arb Bridge] Parameters:', {
        fromChainId: arbitrumChainId,
        toChainId: hyperevmChainId,
        fromToken: usdcArbitrumToken,
        toToken: usdcHyperevmToken,
        amountWei,
        fromAddress: smartWallet.address,
        backendUrl,
      });

      // Call backend to get bridge route with auto-slippage retry mechanism
      const baseSlippage = Number(
        process.env.REACT_APP_LIFI_SLIPPAGE || '0.005'
      );
      const slippageSteps = [
        baseSlippage,
        baseSlippage * 2,
        baseSlippage * 4,
        0.05,
      ];
      let backendResponse: any = null;
      let lastError: any = null;

      for (
        let slippageAttempt = 0;
        slippageAttempt < slippageSteps.length;
        slippageAttempt++
      ) {
        const currentSlippage = slippageSteps[slippageAttempt];
        console.log(
          `[USDC Arb Bridge] Attempt ${slippageAttempt + 1}/${
            slippageSteps.length
          } with slippage:`,
          {
            slippage: currentSlippage,
            slippagePercent: currentSlippage * 100,
          }
        );

        try {
          backendResponse = await fetchBridgeTransactions({
            fromChainId: arbitrumChainId,
            toChainId: hyperevmChainId,
            fromToken: usdcArbitrumToken,
            toToken: usdcHyperevmToken,
            amountWei,
            fromAddress: smartWallet.address,
            slippage: currentSlippage,
          });

          if (
            backendResponse &&
            backendResponse.transactions &&
            backendResponse.transactions.length > 0
          ) {
            console.log(
              `[USDC Arb Bridge] Successfully fetched route with ${
                currentSlippage * 100
              }% slippage`
            );
            break;
          }
        } catch (fetchError: any) {
          console.warn(
            `[USDC Arb Bridge] Failed to fetch route with ${
              currentSlippage * 100
            }% slippage:`,
            fetchError
          );
          lastError = fetchError;

          if (slippageAttempt < slippageSteps.length - 1) {
            console.log(`[USDC Arb Bridge] Retrying with higher slippage...`);
            continue;
          } else {
            throw fetchError;
          }
        }
      }

      if (!backendResponse) {
        throw (
          lastError ||
          new Error('Failed to fetch bridge route with any slippage tolerance')
        );
      }

      console.log('[USDC Arb Bridge] Backend response:', {
        transactionCount: backendResponse.transactions.length,
        stepsCount: (backendResponse as any).steps?.length || 0,
        routeId: backendResponse.routeId,
        estimatedTime: backendResponse.estimatedTime,
      });

      // Process steps sequentially
      const steps = (backendResponse as any).steps || [];

      if (steps.length === 0) {
        console.warn(
          '[USDC Arb Bridge] No steps found, falling back to flat transactions array'
        );
        const sourceChainTransactions = backendResponse.transactions.filter(
          (t: any) => !t.chainId || t.chainId === arbitrumChainId
        );
        if (sourceChainTransactions.length === 0) {
          throw new Error(
            'No transactions found for the source chain. Please ensure you are on Arbitrum network.'
          );
        }
      } else {
        console.log(
          `[USDC Arb Bridge] Found ${steps.length} step(s) to execute sequentially`
        );

        // Execute each step sequentially (similar to Base bridge logic)
        for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
          const step = steps[stepIndex];
          const stepTransactions = step.transactions || [];

          console.log(
            `[USDC Arb Bridge] Executing Step ${stepIndex + 1}/${
              steps.length
            }:`,
            {
              stepId: step.stepId,
              tool: step.tool,
              fromChainId: step.fromChainId,
              toChainId: step.toChainId,
              transactionCount: stepTransactions.length,
            }
          );

          if (stepTransactions.length === 0) {
            console.warn(
              `[USDC Arb Bridge] Step ${
                stepIndex + 1
              } has no transactions, skipping`
            );
            continue;
          }

          const stepChainId = step.fromChainId;
          console.log(
            `[USDC Arb Bridge] Step ${
              stepIndex + 1
            } requires chain ${stepChainId}`
          );

          let stepChainClient;
          try {
            stepChainClient = await getClientForChain({ id: stepChainId });
            console.log(
              `[USDC Arb Bridge] Step ${
                stepIndex + 1
              } chain client obtained successfully`
            );
          } catch (clientError: any) {
            const errorMessage = clientError?.message || 'Unknown error';
            let userFriendlyError = `Failed to get chain client for step ${
              stepIndex + 1
            } (chain ${stepChainId}): ${errorMessage}`;

            // Provide helpful guidance if chain is not configured
            if (
              errorMessage.includes('must be configured') ||
              errorMessage.includes('not configured') ||
              errorMessage.includes('dashboard')
            ) {
              const chainName =
                stepChainId === arbitrumChainId
                  ? 'Arbitrum One'
                  : `Chain ${stepChainId}`;
              userFriendlyError =
                `Chain ${chainName} (${stepChainId}) is not configured in Privy Dashboard.\n\n` +
                `To fix this:\n` +
                `1. Go to https://dashboard.privy.io/\n` +
                `2. Navigate to your app settings\n` +
                `3. Go to Smart Wallets configuration\n` +
                `4. Enable ${chainName} (Chain ID: ${stepChainId})\n` +
                `5. Save the configuration\n\n` +
                `Note: Arbitrum One must be enabled in the Privy Dashboard for smart wallet operations.`;
            }

            console.error(
              '[USDC Arb Bridge Error]',
              userFriendlyError,
              clientError
            );
            setUsdcArbBridgeError(userFriendlyError);
            setUsdcArbBridgeLoading(false);
            return;
          }

          if (!stepChainClient) {
            const error = `Failed to get chain client for step ${
              stepIndex + 1
            }`;
            console.error('[USDC Arb Bridge Error]', error);
            setUsdcArbBridgeError(error);
            setUsdcArbBridgeLoading(false);
            return;
          }

          // Check ETH balance for this step's chain
          try {
            const stepChain = defineChain({
              id: stepChainId,
              name:
                stepChainId === arbitrumChainId
                  ? 'Arbitrum'
                  : stepChainId === hyperevmChainId
                  ? 'HyperEVM'
                  : `Chain ${stepChainId}`,
              network: stepChainId === arbitrumChainId ? 'arbitrum' : 'unknown',
              nativeCurrency: {
                decimals: 18,
                name: 'Ethereum',
                symbol: 'ETH',
              },
              rpcUrls: {
                default: {
                  http:
                    stepChainId === arbitrumChainId
                      ? ['https://arb1.arbitrum.io/rpc']
                      : stepChainId === hyperevmChainId
                      ? ['https://rpc.hyperliquid.xyz/evm']
                      : [],
                },
                public: {
                  http:
                    stepChainId === arbitrumChainId
                      ? ['https://arb1.arbitrum.io/rpc']
                      : stepChainId === hyperevmChainId
                      ? ['https://rpc.hyperliquid.xyz/evm']
                      : [],
                },
              },
            });

            const stepPublicClient = createPublicClient({
              chain: stepChain,
              transport: http(),
            });

            const stepEthBalance = await stepPublicClient.getBalance({
              address: smartWallet.address as `0x${string}`,
            });

            const stepTotalValueNeeded = stepTransactions.reduce(
              (sum: bigint, t: any) => {
                if (
                  t.value &&
                  typeof t.value === 'string' &&
                  t.value.startsWith('0x')
                ) {
                  const hexValue = t.value.toLowerCase();
                  if (hexValue !== '0x0' && hexValue !== '0x') {
                    return sum + BigInt(hexValue);
                  }
                }
                return sum;
              },
              BigInt(0)
            );

            if (stepEthBalance < stepTotalValueNeeded) {
              const error = `Insufficient ETH balance on chain ${stepChainId} for Step ${
                stepIndex + 1
              }. Required: ${formatUnits(
                stepTotalValueNeeded,
                18
              )} ETH, Available: ${formatUnits(
                stepEthBalance,
                18
              )} ETH. Please add ETH to your wallet.`;
              console.error('[USDC Arb Bridge Error]', error);
              setUsdcArbBridgeError(error);
              setUsdcArbBridgeLoading(false);
              return;
            }
          } catch (balanceError: any) {
            console.warn(
              `[USDC Arb Bridge] Failed to check ETH balance for Step ${
                stepIndex + 1
              }:`,
              balanceError
            );
          }

          // Check allowance and add approval if needed
          const stepHasApprovalTx = stepTransactions.some(
            (t: any) =>
              t.data?.startsWith('0x095ea7b3') ||
              t.data?.startsWith('0x7af4e1e9')
          );

          if (!stepHasApprovalTx) {
            try {
              const contractTx =
                stepTransactions.find(
                  (t: any) =>
                    !t.data?.startsWith('0x095ea7b3') &&
                    !t.data?.startsWith('0x7af4e1e9')
                ) || stepTransactions[stepTransactions.length - 1];

              const spenderContract = contractTx.to as `0x${string}`;
              let tokenAddress: string;

              if (stepIndex === 0 && stepChainId === arbitrumChainId) {
                tokenAddress = usdcArbitrumToken;
              } else if (stepIndex === 1 && stepChainId === hyperevmChainId) {
                tokenAddress = step.fromToken || usdcHyperevmToken;
              } else {
                tokenAddress = step.fromToken || '';
              }

              if (
                tokenAddress &&
                tokenAddress !== '0x0000000000000000000000000000000000000000'
              ) {
                const stepChainConfig = defineChain({
                  id: stepChainId,
                  name:
                    stepChainId === arbitrumChainId
                      ? 'Arbitrum'
                      : stepChainId === hyperevmChainId
                      ? 'HyperEVM'
                      : `Chain ${stepChainId}`,
                  network:
                    stepChainId === arbitrumChainId ? 'arbitrum' : 'unknown',
                  nativeCurrency: {
                    decimals: 18,
                    name: 'Ethereum',
                    symbol: 'ETH',
                  },
                  rpcUrls: {
                    default: {
                      http:
                        stepChainId === arbitrumChainId
                          ? ['https://arb1.arbitrum.io/rpc']
                          : stepChainId === hyperevmChainId
                          ? ['https://rpc.hyperliquid.xyz/evm']
                          : [],
                    },
                    public: {
                      http:
                        stepChainId === arbitrumChainId
                          ? ['https://arb1.arbitrum.io/rpc']
                          : stepChainId === hyperevmChainId
                          ? ['https://rpc.hyperliquid.xyz/evm']
                          : [],
                    },
                  },
                });

                const stepPublicClient = createPublicClient({
                  chain: stepChainConfig,
                  transport: http(),
                });

                let requiredAmount = inputAmountWei;
                try {
                  const tokenBalance = await stepPublicClient.readContract({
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
                    args: [smartWallet.address as `0x${string}`],
                  });
                  requiredAmount = tokenBalance || maxUint256;
                } catch (balanceError) {
                  requiredAmount = maxUint256;
                }

                const currentAllowance = await stepPublicClient.readContract({
                  address: tokenAddress as `0x${string}`,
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
                  args: [smartWallet.address as `0x${string}`, spenderContract],
                });

                const allowance = currentAllowance || BigInt(0);

                if (allowance < requiredAmount) {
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
                    args: [spenderContract, maxUint256],
                  });

                  stepTransactions.unshift({
                    to: tokenAddress,
                    data: approvalData,
                    value: '0x0',
                    chainId: stepChainId,
                  });
                }
              }
            } catch (error: any) {
              console.warn(
                `[USDC Arb Bridge] Step ${
                  stepIndex + 1
                } - Failed to check allowance:`,
                error
              );
            }
          }

          // Prepare transactions for this step
          const stepCalls = stepTransactions.map((t: any) => {
            let valueBigInt: bigint = BigInt(0);

            if (
              t.value &&
              typeof t.value === 'string' &&
              t.value.startsWith('0x')
            ) {
              const hexValue = t.value.toLowerCase();
              if (hexValue !== '0x0' && hexValue !== '0x') {
                valueBigInt = BigInt(hexValue);
              }
            }

            return {
              to: t.to as `0x${string}`,
              data: (t.data || '0x') as `0x${string}`,
              value: valueBigInt,
            };
          });

          // Execute transactions for this step
          let stepTxHash: string;
          try {
            stepTxHash = await stepChainClient.sendTransaction(
              { calls: stepCalls },
              {
                uiOptions: {
                  showWalletUIs: false,
                },
              }
            );

            if (stepIndex === 0) {
              setUsdcArbBridgeTxHash(stepTxHash);
              setUsdcArbBridgeTxChainId(stepChainId);
            }

            // Wait for first step to complete if there are multiple steps
            if (stepIndex === 0 && steps.length > 1) {
              try {
                const stepChainConfig = defineChain({
                  id: stepChainId,
                  name:
                    stepChainId === arbitrumChainId
                      ? 'Arbitrum'
                      : stepChainId === hyperevmChainId
                      ? 'HyperEVM'
                      : `Chain ${stepChainId}`,
                  network:
                    stepChainId === arbitrumChainId ? 'arbitrum' : 'unknown',
                  nativeCurrency: {
                    decimals: 18,
                    name: 'Ethereum',
                    symbol: 'ETH',
                  },
                  rpcUrls: {
                    default: {
                      http:
                        stepChainId === arbitrumChainId
                          ? ['https://arb1.arbitrum.io/rpc']
                          : stepChainId === hyperevmChainId
                          ? ['https://rpc.hyperliquid.xyz/evm']
                          : [],
                    },
                    public: {
                      http:
                        stepChainId === arbitrumChainId
                          ? ['https://arb1.arbitrum.io/rpc']
                          : stepChainId === hyperevmChainId
                          ? ['https://rpc.hyperliquid.xyz/evm']
                          : [],
                    },
                  },
                });

                const stepPublicClient = createPublicClient({
                  chain: stepChainConfig,
                  transport: http(),
                });

                const receipt =
                  await stepPublicClient.waitForTransactionReceipt({
                    hash: stepTxHash as `0x${string}`,
                    timeout: 120000,
                  });

                if (receipt.status === 'success') {
                  console.log(
                    `[USDC Arb Bridge] Step ${
                      stepIndex + 1
                    } transaction confirmed successfully`
                  );
                  await new Promise((resolve) => setTimeout(resolve, 60000));
                } else {
                  const error = `Step ${
                    stepIndex + 1
                  } transaction reverted. The bridge transaction failed and your funds were returned (minus gas fees).`;
                  throw new Error(error);
                }
              } catch (receiptError: any) {
                console.warn(
                  `[USDC Arb Bridge] Could not verify transaction receipt, proceeding anyway...`
                );
                await new Promise((resolve) => setTimeout(resolve, 60000));
              }
            }
          } catch (stepError: any) {
            console.error(
              `[USDC Arb Bridge] Step ${stepIndex + 1} execution error:`,
              stepError
            );

            let userFriendlyError =
              stepError?.message || `Step ${stepIndex + 1} execution failed`;

            const errorString = `${stepError?.message || ''} ${
              stepError?.details || ''
            }`.toLowerCase();

            if (
              errorString.includes('return amount') ||
              errorString.includes('slippage') ||
              errorString.includes('expired')
            ) {
              userFriendlyError =
                `Bridge route may have expired or exchange rate changed.\n` +
                `Please try again to get a fresh bridge route.`;
            } else if (
              errorString.includes('allowance') ||
              errorString.includes('transfer_from_failed')
            ) {
              userFriendlyError = `Token approval issue. Please try again or manually approve the contract.`;
            } else if (
              errorString.includes('balance') ||
              errorString.includes('insufficient')
            ) {
              userFriendlyError = `Insufficient balance. Please ensure you have enough tokens and ETH.`;
            }

            setUsdcArbBridgeError(userFriendlyError);
            setUsdcArbBridgeLoading(false);
            return;
          }
        }

        console.log('[USDC Arb Bridge] All steps executed successfully');
        setUsdcArbBridgeLoading(false);
        return;
      }

      // Legacy code path for flat transactions array
      const sourceChainTransactions = backendResponse.transactions.filter(
        (t: any) => !t.chainId || t.chainId === arbitrumChainId
      );

      if (sourceChainTransactions.length === 0) {
        throw new Error(
          'No transactions found for the source chain. Please ensure you are on Arbitrum network.'
        );
      }

      // Get Arbitrum chain client
      // Use Privy's getClientForChain to get an Arbitrum chain client
      // This is the recommended way to switch chains for smart wallets
      // See: https://docs.privy.io/wallets/using-wallets/evm-smart-wallets/usage#switch-chains
      console.log(
        '[USDC Arb Bridge] Getting Arbitrum chain client using getClientForChain...'
      );
      let arbChainClient;
      try {
        arbChainClient = await getClientForChain({ id: arbitrumChainId });
        console.log(
          '[USDC Arb Bridge] Arbitrum chain client obtained successfully'
        );
      } catch (clientError: any) {
        const errorMessage = clientError?.message || 'Unknown error';
        let userFriendlyError = `Failed to get Arbitrum chain client: ${errorMessage}`;

        // Provide helpful guidance if chain is not configured
        if (
          errorMessage.includes('must be configured') ||
          errorMessage.includes('not configured') ||
          errorMessage.includes('dashboard')
        ) {
          userFriendlyError =
            `Arbitrum One (Chain ID: ${arbitrumChainId}) is not configured in Privy Dashboard.\n\n` +
            `To fix this:\n` +
            `1. Go to https://dashboard.privy.io/\n` +
            `2. Navigate to your app settings\n` +
            `3. Go to Smart Wallets configuration\n` +
            `4. Enable Arbitrum One (Chain ID: ${arbitrumChainId})\n` +
            `5. Save the configuration\n\n` +
            `Note: Arbitrum One must be enabled in the Privy Dashboard for smart wallet operations.`;
        }

        console.error(
          '[USDC Arb Bridge Error]',
          userFriendlyError,
          clientError
        );
        setUsdcArbBridgeError(userFriendlyError);
        setUsdcArbBridgeLoading(false);
        return;
      }

      if (!arbChainClient) {
        const error = 'Failed to get Arbitrum chain client';
        console.error('[USDC Arb Bridge Error]', error);
        setUsdcArbBridgeError(error);
        setUsdcArbBridgeLoading(false);
        return;
      }

      // Prepare and execute transactions
      const calls = sourceChainTransactions.map((t: any) => {
        let valueBigInt: bigint = BigInt(0);
        if (
          t.value &&
          typeof t.value === 'string' &&
          t.value.startsWith('0x')
        ) {
          const hexValue = t.value.toLowerCase();
          if (hexValue !== '0x0' && hexValue !== '0x') {
            valueBigInt = BigInt(hexValue);
          }
        }
        return {
          to: t.to as `0x${string}`,
          data: (t.data || '0x') as `0x${string}`,
          value: valueBigInt,
        };
      });

      try {
        const txHash = await arbChainClient.sendTransaction(
          { calls },
          {
            uiOptions: {
              showWalletUIs: false,
            },
          }
        );
        console.log('[USDC Arb Bridge] Bridge transaction submitted:', txHash);
        setUsdcArbBridgeTxHash(txHash);
        setUsdcArbBridgeTxChainId(arbitrumChainId);

        setTimeout(() => {
          refetchUsdcArbitrumBalance();
          refetchSmartWalletERC20();
        }, 3000);
      } catch (txError: any) {
        console.error('[USDC Arb Bridge] Bridge transaction error:', txError);
        let userFriendlyError = txError?.message || 'Bridge transaction failed';
        setUsdcArbBridgeError(userFriendlyError);
        setUsdcArbBridgeLoading(false);
        return;
      }

      console.log('[USDC Arb Bridge] Bridge initiated successfully');
    } catch (e: any) {
      const errorMessage = e?.message || 'USDC Arb Bridge failed';
      console.error('[USDC Arb Bridge] Error:', e);
      setUsdcArbBridgeError(errorMessage);
    } finally {
      setUsdcArbBridgeLoading(false);
    }
  }, [
    smartWallet?.address,
    usdcArbitrumToken,
    usdcHyperevmToken,
    usdcArbitrumBalance,
    usdcArbitrumDecimals,
    usdcArbBridgeAmount,
    arbitrumChainId,
    hyperevmChainId,
    getClientForChain,
    refetchUsdcArbitrumBalance,
    refetchSmartWalletERC20,
  ]);

  // Function to bridge USDC from HyperEVM to Arbitrum
  const executeUsdcHyperevmBridge = useCallback(async () => {
    console.log('[USDC HyperEVM Bridge] Starting bridge execution...');
    console.log(
      '[USDC HyperEVM Bridge] Target hyperevmChainId:',
      hyperevmChainId
    );

    if (!smartWallet?.address) {
      const error = 'No smart wallet connected';
      console.error('[USDC HyperEVM Bridge Error]', error);
      setUsdcHyperevmBridgeError(error);
      return;
    }

    if (
      !usdcHyperevmToken ||
      usdcHyperevmToken === '0x0000000000000000000000000000000000000000'
    ) {
      const error = 'USDC HyperEVM token address not configured';
      console.error('[USDC HyperEVM Bridge Error]', error);
      setUsdcHyperevmBridgeError(error);
      return;
    }

    if (
      !usdcArbitrumToken ||
      usdcArbitrumToken === '0x0000000000000000000000000000000000000000'
    ) {
      const error = 'USDC Arbitrum token address not configured';
      console.error('[USDC HyperEVM Bridge Error]', error);
      setUsdcHyperevmBridgeError(error);
      return;
    }

    if (!usdcHyperevmBalance || usdcHyperevmBalance === BigInt(0)) {
      const balanceStr = usdcHyperevmBalance
        ? formatUnits(usdcHyperevmBalance, usdcHyperevmDecimals || 6)
        : '0';
      const error = `No USDC balance to bridge. Smart wallet: ${smartWallet.address}, Balance: ${balanceStr} USDC. Please ensure you have USDC tokens in your smart wallet on HyperEVM.`;
      console.error('[USDC HyperEVM Bridge Error]', error);
      setUsdcHyperevmBridgeError(error);
      setUsdcHyperevmBridgeLoading(false);
      return;
    }

    const bridgeAmountNum = parseFloat(usdcHyperevmBridgeAmount);
    if (
      !usdcHyperevmBridgeAmount ||
      isNaN(bridgeAmountNum) ||
      bridgeAmountNum <= 0
    ) {
      const error = 'Please enter a valid bridge amount greater than 0';
      console.error('[USDC HyperEVM Bridge Error]', error);
      setUsdcHyperevmBridgeError(error);
      setUsdcHyperevmBridgeLoading(false);
      return;
    }

    const usdcDecimalsValue = usdcHyperevmDecimals || 6;
    const inputAmountWei = BigInt(
      Math.floor(bridgeAmountNum * 10 ** usdcDecimalsValue)
    );
    if (
      usdcHyperevmBalance !== undefined &&
      inputAmountWei > usdcHyperevmBalance
    ) {
      const error = `Insufficient balance. Available: ${formatUnits(
        usdcHyperevmBalance,
        usdcDecimalsValue
      )} USDC, Requested: ${usdcHyperevmBridgeAmount} USDC`;
      console.error('[USDC HyperEVM Bridge Error]', error);
      setUsdcHyperevmBridgeError(error);
      setUsdcHyperevmBridgeLoading(false);
      return;
    }

    const backendUrl = process.env.REACT_APP_BACKEND_URL;
    if (!backendUrl) {
      const error =
        'Backend URL not configured. Please set REACT_APP_BACKEND_URL in .env file.';
      console.error('[USDC HyperEVM Bridge Error]', error);
      setUsdcHyperevmBridgeError(error);
      setUsdcHyperevmBridgeLoading(false);
      return;
    }

    try {
      setUsdcHyperevmBridgeLoading(true);
      setUsdcHyperevmBridgeError(null);
      setUsdcHyperevmBridgeTxHash(null);

      const amountWei = String(inputAmountWei);
      console.log('[USDC HyperEVM Bridge] Parameters:', {
        fromChainId: hyperevmChainId,
        toChainId: arbitrumChainId,
        fromToken: usdcHyperevmToken,
        toToken: usdcArbitrumToken,
        amountWei,
        fromAddress: smartWallet.address,
        backendUrl,
      });

      // Call backend to get bridge route with auto-slippage retry mechanism
      const baseSlippage = Number(
        process.env.REACT_APP_LIFI_SLIPPAGE || '0.005'
      );
      const slippageSteps = [
        baseSlippage,
        baseSlippage * 2,
        baseSlippage * 4,
        0.05,
      ];
      let backendResponse: any = null;
      let lastError: any = null;

      for (
        let slippageAttempt = 0;
        slippageAttempt < slippageSteps.length;
        slippageAttempt++
      ) {
        const currentSlippage = slippageSteps[slippageAttempt];
        console.log(
          `[USDC HyperEVM Bridge] Attempt ${slippageAttempt + 1}/${
            slippageSteps.length
          } with slippage:`,
          {
            slippage: currentSlippage,
            slippagePercent: currentSlippage * 100,
          }
        );

        try {
          backendResponse = await fetchBridgeTransactions({
            fromChainId: hyperevmChainId,
            toChainId: arbitrumChainId,
            fromToken: usdcHyperevmToken,
            toToken: usdcArbitrumToken,
            amountWei,
            fromAddress: smartWallet.address,
            slippage: currentSlippage,
          });

          if (
            backendResponse &&
            backendResponse.transactions &&
            backendResponse.transactions.length > 0
          ) {
            console.log(
              `[USDC HyperEVM Bridge] Successfully fetched route with ${
                currentSlippage * 100
              }% slippage`
            );
            break;
          }
        } catch (fetchError: any) {
          console.warn(
            `[USDC HyperEVM Bridge] Failed to fetch route with ${
              currentSlippage * 100
            }% slippage:`,
            fetchError
          );
          lastError = fetchError;

          if (slippageAttempt < slippageSteps.length - 1) {
            console.log(
              `[USDC HyperEVM Bridge] Retrying with higher slippage...`
            );
            continue;
          } else {
            throw fetchError;
          }
        }
      }

      if (!backendResponse) {
        throw (
          lastError ||
          new Error('Failed to fetch bridge route with any slippage tolerance')
        );
      }

      console.log('[USDC HyperEVM Bridge] Backend response:', {
        transactionCount: backendResponse.transactions.length,
        stepsCount: (backendResponse as any).steps?.length || 0,
        routeId: backendResponse.routeId,
        estimatedTime: backendResponse.estimatedTime,
      });

      // Process steps sequentially
      const steps = (backendResponse as any).steps || [];

      if (steps.length === 0) {
        console.warn(
          '[USDC HyperEVM Bridge] No steps found, falling back to flat transactions array'
        );
        const sourceChainTransactions = backendResponse.transactions.filter(
          (t: any) => !t.chainId || t.chainId === hyperevmChainId
        );
        if (sourceChainTransactions.length === 0) {
          throw new Error(
            'No transactions found for the source chain. Please ensure you are on HyperEVM network.'
          );
        }
      } else {
        console.log(
          `[USDC HyperEVM Bridge] Found ${steps.length} step(s) to execute sequentially`
        );

        // Execute each step sequentially
        for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
          const step = steps[stepIndex];
          const stepTransactions = step.transactions || [];

          console.log(
            `[USDC HyperEVM Bridge] Executing Step ${stepIndex + 1}/${
              steps.length
            }:`,
            {
              stepId: step.stepId,
              tool: step.tool,
              fromChainId: step.fromChainId,
              toChainId: step.toChainId,
              transactionCount: stepTransactions.length,
            }
          );

          if (stepTransactions.length === 0) {
            console.warn(
              `[USDC HyperEVM Bridge] Step ${
                stepIndex + 1
              } has no transactions, skipping`
            );
            continue;
          }

          const stepChainId = step.fromChainId;
          console.log(
            `[USDC HyperEVM Bridge] Step ${
              stepIndex + 1
            } requires chain ${stepChainId}`
          );

          let stepChainClient;
          try {
            stepChainClient = await getClientForChain({ id: stepChainId });
            console.log(
              `[USDC HyperEVM Bridge] Step ${
                stepIndex + 1
              } chain client obtained successfully`
            );
          } catch (clientError: any) {
            const errorMessage = clientError?.message || 'Unknown error';
            let userFriendlyError = `Failed to get chain client for step ${
              stepIndex + 1
            } (chain ${stepChainId}): ${errorMessage}`;

            // Provide helpful guidance if chain is not configured
            if (
              errorMessage.includes('must be configured') ||
              errorMessage.includes('not configured') ||
              errorMessage.includes('dashboard')
            ) {
              const chainName =
                stepChainId === hyperevmChainId
                  ? 'HyperEVM'
                  : stepChainId === arbitrumChainId
                  ? 'Arbitrum One'
                  : `Chain ${stepChainId}`;
              userFriendlyError =
                `Chain ${chainName} (${stepChainId}) is not configured in Privy Dashboard.\n\n` +
                `To fix this:\n` +
                `1. Go to https://dashboard.privy.io/\n` +
                `2. Navigate to your app settings\n` +
                `3. Go to Smart Wallets configuration\n` +
                `4. Enable ${chainName} (Chain ID: ${stepChainId})\n` +
                `5. Save the configuration\n\n` +
                `Note: ${chainName} must be enabled in the Privy Dashboard for smart wallet operations.`;
            }

            console.error(
              '[USDC HyperEVM Bridge Error]',
              userFriendlyError,
              clientError
            );
            setUsdcHyperevmBridgeError(userFriendlyError);
            setUsdcHyperevmBridgeLoading(false);
            return;
          }

          if (!stepChainClient) {
            const error = `Failed to get chain client for step ${
              stepIndex + 1
            }`;
            console.error('[USDC HyperEVM Bridge Error]', error);
            setUsdcHyperevmBridgeError(error);
            setUsdcHyperevmBridgeLoading(false);
            return;
          }

          // Check ETH balance for this step's chain
          try {
            const stepChain = defineChain({
              id: stepChainId,
              name:
                stepChainId === hyperevmChainId
                  ? 'HyperEVM'
                  : stepChainId === arbitrumChainId
                  ? 'Arbitrum'
                  : `Chain ${stepChainId}`,
              network: stepChainId === hyperevmChainId ? 'unknown' : 'arbitrum',
              nativeCurrency: {
                decimals: 18,
                name: 'Ethereum',
                symbol: 'ETH',
              },
              rpcUrls: {
                default: {
                  http:
                    stepChainId === hyperevmChainId
                      ? ['https://rpc.hyperliquid.xyz/evm']
                      : stepChainId === arbitrumChainId
                      ? ['https://arb1.arbitrum.io/rpc']
                      : [],
                },
                public: {
                  http:
                    stepChainId === hyperevmChainId
                      ? ['https://rpc.hyperliquid.xyz/evm']
                      : stepChainId === arbitrumChainId
                      ? ['https://arb1.arbitrum.io/rpc']
                      : [],
                },
              },
            });

            const stepPublicClient = createPublicClient({
              chain: stepChain,
              transport: http(),
            });

            const stepEthBalance = await stepPublicClient.getBalance({
              address: smartWallet.address as `0x${string}`,
            });

            const stepTotalValueNeeded = stepTransactions.reduce(
              (sum: bigint, t: any) => {
                if (
                  t.value &&
                  typeof t.value === 'string' &&
                  t.value.startsWith('0x')
                ) {
                  const hexValue = t.value.toLowerCase();
                  if (hexValue !== '0x0' && hexValue !== '0x') {
                    return sum + BigInt(hexValue);
                  }
                }
                return sum;
              },
              BigInt(0)
            );

            if (stepEthBalance < stepTotalValueNeeded) {
              const error = `Insufficient ETH balance on chain ${stepChainId} for Step ${
                stepIndex + 1
              }. Required: ${formatUnits(
                stepTotalValueNeeded,
                18
              )} ETH, Available: ${formatUnits(
                stepEthBalance,
                18
              )} ETH. Please add ETH to your wallet.`;
              console.error('[USDC HyperEVM Bridge Error]', error);
              setUsdcHyperevmBridgeError(error);
              setUsdcHyperevmBridgeLoading(false);
              return;
            }
          } catch (balanceError: any) {
            console.warn(
              `[USDC HyperEVM Bridge] Failed to check ETH balance for Step ${
                stepIndex + 1
              }:`,
              balanceError
            );
          }

          // Check allowance and add approval if needed
          const stepHasApprovalTx = stepTransactions.some(
            (t: any) =>
              t.data?.startsWith('0x095ea7b3') ||
              t.data?.startsWith('0x7af4e1e9')
          );

          if (!stepHasApprovalTx) {
            try {
              const contractTx =
                stepTransactions.find(
                  (t: any) =>
                    !t.data?.startsWith('0x095ea7b3') &&
                    !t.data?.startsWith('0x7af4e1e9')
                ) || stepTransactions[stepTransactions.length - 1];

              const spenderContract = contractTx.to as `0x${string}`;
              let tokenAddress: string;

              if (stepIndex === 0 && stepChainId === hyperevmChainId) {
                tokenAddress = usdcHyperevmToken;
              } else if (stepIndex === 1 && stepChainId === arbitrumChainId) {
                tokenAddress = step.fromToken || usdcArbitrumToken;
              } else {
                tokenAddress = step.fromToken || '';
              }

              if (
                tokenAddress &&
                tokenAddress !== '0x0000000000000000000000000000000000000000'
              ) {
                const stepChainConfig = defineChain({
                  id: stepChainId,
                  name:
                    stepChainId === hyperevmChainId
                      ? 'HyperEVM'
                      : stepChainId === arbitrumChainId
                      ? 'Arbitrum'
                      : `Chain ${stepChainId}`,
                  network:
                    stepChainId === hyperevmChainId ? 'unknown' : 'arbitrum',
                  nativeCurrency: {
                    decimals: 18,
                    name: 'Ethereum',
                    symbol: 'ETH',
                  },
                  rpcUrls: {
                    default: {
                      http:
                        stepChainId === hyperevmChainId
                          ? ['https://rpc.hyperliquid.xyz/evm']
                          : stepChainId === arbitrumChainId
                          ? ['https://arb1.arbitrum.io/rpc']
                          : [],
                    },
                    public: {
                      http:
                        stepChainId === hyperevmChainId
                          ? ['https://rpc.hyperliquid.xyz/evm']
                          : stepChainId === arbitrumChainId
                          ? ['https://arb1.arbitrum.io/rpc']
                          : [],
                    },
                  },
                });

                const stepPublicClient = createPublicClient({
                  chain: stepChainConfig,
                  transport: http(),
                });

                let requiredAmount = inputAmountWei;
                try {
                  const tokenBalance = await stepPublicClient.readContract({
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
                    args: [smartWallet.address as `0x${string}`],
                  });
                  requiredAmount = tokenBalance || maxUint256;
                } catch (balanceError) {
                  requiredAmount = maxUint256;
                }

                const currentAllowance = await stepPublicClient.readContract({
                  address: tokenAddress as `0x${string}`,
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
                  args: [smartWallet.address as `0x${string}`, spenderContract],
                });

                const allowance = currentAllowance || BigInt(0);

                if (allowance < requiredAmount) {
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
                    args: [spenderContract, maxUint256],
                  });

                  stepTransactions.unshift({
                    to: tokenAddress,
                    data: approvalData,
                    value: '0x0',
                    chainId: stepChainId,
                  });
                }
              }
            } catch (error: any) {
              console.warn(
                `[USDC HyperEVM Bridge] Step ${
                  stepIndex + 1
                } - Failed to check allowance:`,
                error
              );
            }
          }

          // Prepare transactions for this step
          const stepCalls = stepTransactions.map((t: any) => {
            let valueBigInt: bigint = BigInt(0);

            if (
              t.value &&
              typeof t.value === 'string' &&
              t.value.startsWith('0x')
            ) {
              const hexValue = t.value.toLowerCase();
              if (hexValue !== '0x0' && hexValue !== '0x') {
                valueBigInt = BigInt(hexValue);
              }
            }

            return {
              to: t.to as `0x${string}`,
              data: (t.data || '0x') as `0x${string}`,
              value: valueBigInt,
            };
          });

          // Execute transactions for this step
          let stepTxHash: string;
          try {
            stepTxHash = await stepChainClient.sendTransaction(
              { calls: stepCalls },
              {
                uiOptions: {
                  showWalletUIs: false,
                },
              }
            );

            if (stepIndex === 0) {
              setUsdcHyperevmBridgeTxHash(stepTxHash);
              setUsdcHyperevmBridgeTxChainId(stepChainId);
            }

            // Wait for first step to complete if there are multiple steps
            if (stepIndex === 0 && steps.length > 1) {
              try {
                const stepChainConfig = defineChain({
                  id: stepChainId,
                  name:
                    stepChainId === hyperevmChainId
                      ? 'HyperEVM'
                      : stepChainId === arbitrumChainId
                      ? 'Arbitrum'
                      : `Chain ${stepChainId}`,
                  network:
                    stepChainId === hyperevmChainId ? 'unknown' : 'arbitrum',
                  nativeCurrency: {
                    decimals: 18,
                    name: 'Ethereum',
                    symbol: 'ETH',
                  },
                  rpcUrls: {
                    default: {
                      http:
                        stepChainId === hyperevmChainId
                          ? ['https://rpc.hyperliquid.xyz/evm']
                          : stepChainId === arbitrumChainId
                          ? ['https://arb1.arbitrum.io/rpc']
                          : [],
                    },
                    public: {
                      http:
                        stepChainId === hyperevmChainId
                          ? ['https://rpc.hyperliquid.xyz/evm']
                          : stepChainId === arbitrumChainId
                          ? ['https://arb1.arbitrum.io/rpc']
                          : [],
                    },
                  },
                });

                const stepPublicClient = createPublicClient({
                  chain: stepChainConfig,
                  transport: http(),
                });

                const receipt =
                  await stepPublicClient.waitForTransactionReceipt({
                    hash: stepTxHash as `0x${string}`,
                    timeout: 120000,
                  });

                if (receipt.status === 'success') {
                  console.log(
                    `[USDC HyperEVM Bridge] Step ${
                      stepIndex + 1
                    } transaction confirmed successfully`
                  );
                  await new Promise((resolve) => setTimeout(resolve, 60000));
                } else {
                  const error = `Step ${
                    stepIndex + 1
                  } transaction reverted. The bridge transaction failed and your funds were returned (minus gas fees).`;
                  throw new Error(error);
                }
              } catch (receiptError: any) {
                console.warn(
                  `[USDC HyperEVM Bridge] Could not verify transaction receipt, proceeding anyway...`
                );
                await new Promise((resolve) => setTimeout(resolve, 60000));
              }
            }
          } catch (stepError: any) {
            console.error(
              `[USDC HyperEVM Bridge] Step ${stepIndex + 1} execution error:`,
              stepError
            );

            let userFriendlyError =
              stepError?.message || `Step ${stepIndex + 1} execution failed`;

            const errorString = `${stepError?.message || ''} ${
              stepError?.details || ''
            }`.toLowerCase();

            if (
              errorString.includes('return amount') ||
              errorString.includes('slippage') ||
              errorString.includes('expired')
            ) {
              userFriendlyError =
                `Bridge route may have expired or exchange rate changed.\n` +
                `Please try again to get a fresh bridge route.`;
            } else if (
              errorString.includes('allowance') ||
              errorString.includes('transfer_from_failed')
            ) {
              userFriendlyError = `Token approval issue. Please try again or manually approve the contract.`;
            } else if (
              errorString.includes('balance') ||
              errorString.includes('insufficient')
            ) {
              userFriendlyError = `Insufficient balance. Please ensure you have enough tokens and ETH.`;
            }

            setUsdcHyperevmBridgeError(userFriendlyError);
            setUsdcHyperevmBridgeLoading(false);
            return;
          }
        }

        console.log('[USDC HyperEVM Bridge] All steps executed successfully');
        setUsdcHyperevmBridgeLoading(false);
        return;
      }

      // Legacy code path for flat transactions array
      const sourceChainTransactions = backendResponse.transactions.filter(
        (t: any) => !t.chainId || t.chainId === hyperevmChainId
      );

      if (sourceChainTransactions.length === 0) {
        throw new Error(
          'No transactions found for the source chain. Please ensure you are on HyperEVM network.'
        );
      }

      // Get HyperEVM chain client
      console.log(
        '[USDC HyperEVM Bridge] Getting HyperEVM chain client using getClientForChain...'
      );
      let hyperevmChainClient;
      try {
        hyperevmChainClient = await getClientForChain({ id: hyperevmChainId });
        console.log(
          '[USDC HyperEVM Bridge] HyperEVM chain client obtained successfully'
        );
      } catch (clientError: any) {
        const errorMessage = clientError?.message || 'Unknown error';
        let userFriendlyError = `Failed to get HyperEVM chain client: ${errorMessage}`;

        // Provide helpful guidance if chain is not configured
        if (
          errorMessage.includes('must be configured') ||
          errorMessage.includes('not configured') ||
          errorMessage.includes('dashboard')
        ) {
          userFriendlyError =
            `HyperEVM (Chain ID: ${hyperevmChainId}) is not configured in Privy Dashboard.\n\n` +
            `To fix this:\n` +
            `1. Go to https://dashboard.privy.io/\n` +
            `2. Navigate to your app settings\n` +
            `3. Go to Smart Wallets configuration\n` +
            `4. Enable HyperEVM (Chain ID: ${hyperevmChainId})\n` +
            `5. Save the configuration\n\n` +
            `Note: HyperEVM must be enabled in the Privy Dashboard for smart wallet operations.`;
        }

        console.error(
          '[USDC HyperEVM Bridge Error]',
          userFriendlyError,
          clientError
        );
        setUsdcHyperevmBridgeError(userFriendlyError);
        setUsdcHyperevmBridgeLoading(false);
        return;
      }

      if (!hyperevmChainClient) {
        const error = 'Failed to get HyperEVM chain client';
        console.error('[USDC HyperEVM Bridge Error]', error);
        setUsdcHyperevmBridgeError(error);
        setUsdcHyperevmBridgeLoading(false);
        return;
      }

      // Prepare and execute transactions
      const calls = sourceChainTransactions.map((t: any) => {
        let valueBigInt: bigint = BigInt(0);
        if (
          t.value &&
          typeof t.value === 'string' &&
          t.value.startsWith('0x')
        ) {
          const hexValue = t.value.toLowerCase();
          if (hexValue !== '0x0' && hexValue !== '0x') {
            valueBigInt = BigInt(hexValue);
          }
        }
        return {
          to: t.to as `0x${string}`,
          data: (t.data || '0x') as `0x${string}`,
          value: valueBigInt,
        };
      });

      try {
        const txHash = await hyperevmChainClient.sendTransaction(
          { calls },
          {
            uiOptions: {
              showWalletUIs: false,
            },
          }
        );
        console.log(
          '[USDC HyperEVM Bridge] Bridge transaction submitted:',
          txHash
        );
        setUsdcHyperevmBridgeTxHash(txHash);
        setUsdcHyperevmBridgeTxChainId(hyperevmChainId);

        setTimeout(() => {
          refetchUsdcHyperevmBalance();
          refetchSmartWalletERC20();
        }, 3000);
      } catch (txError: any) {
        console.error(
          '[USDC HyperEVM Bridge] Bridge transaction error:',
          txError
        );
        let userFriendlyError = txError?.message || 'Bridge transaction failed';
        setUsdcHyperevmBridgeError(userFriendlyError);
        setUsdcHyperevmBridgeLoading(false);
        return;
      }

      console.log('[USDC HyperEVM Bridge] Bridge initiated successfully');
    } catch (e: any) {
      const errorMessage = e?.message || 'USDC HyperEVM Bridge failed';
      console.error('[USDC HyperEVM Bridge] Error:', e);
      setUsdcHyperevmBridgeError(errorMessage);
    } finally {
      setUsdcHyperevmBridgeLoading(false);
    }
  }, [
    smartWallet?.address,
    usdcHyperevmToken,
    usdcArbitrumToken,
    usdcHyperevmBalance,
    usdcHyperevmDecimals,
    usdcHyperevmBridgeAmount,
    hyperevmChainId,
    arbitrumChainId,
    getClientForChain,
    refetchUsdcHyperevmBalance,
    refetchSmartWalletERC20,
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

      {/* Changelly Onramp: Buy USDC on Base */}
      <div className="info-card">
        <h2>Buy USDC (Base) with Fiat</h2>
        <ChangellyOnramp
          currencyFrom="USD"
          currencyTo="USDCBASE"
          onSuccess={() => {
            refreshSmartWallet();
            refetchUsdcBaseBalance();
            refetchSmartWalletERC20();
          }}
          onError={(error) => {
            console.error('[Changelly Onramp Error]', error);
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

      {/* Bridge: USDC (Base) → USDC (HyperEVM) */}
      <div className="info-card">
        <h2>Bridge USDC (Base) → USDC (HyperEVM)</h2>
        {(!usdcBaseToken ||
          usdcBaseToken === '0x0000000000000000000000000000000000000000' ||
          !usdcHyperevmToken ||
          usdcHyperevmToken ===
            '0x0000000000000000000000000000000000000000') && (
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
            Please set USDC token addresses in your .env file:
            <br />• REACT_APP_USDC_BASE_TOKEN_ADDRESS (currently:{' '}
            {usdcBaseToken || 'NOT SET'} - defaults to Base mainnet USDC)
            <br />• REACT_APP_USDC_HYPEREVM_TOKEN_ADDRESS (currently:{' '}
            {usdcHyperevmToken || 'NOT SET'})
          </div>
        )}
        <div className="smart-wallet-balance">
          <div className="balance-item">
            <span className="label">USDC Balance (Base):</span>
            <span className="value">
              {isUsdcBaseBalanceLoading
                ? 'Loading...'
                : usdcBaseBalance !== undefined
                ? `${formatUnits(usdcBaseBalance, usdcBaseDecimals || 6)} USDC`
                : '0 USDC'}
            </span>
          </div>
          <div className="balance-item" style={{ marginTop: '8px' }}>
            <span className="label">USDC Balance (HyperEVM):</span>
            <span className="value">
              {isUsdcHyperevmBalanceLoading
                ? 'Loading...'
                : usdcHyperevmBalance !== undefined
                ? `${formatUnits(
                    usdcHyperevmBalance,
                    usdcHyperevmDecimals || 6
                  )} USDC`
                : '0 USDC'}
            </span>
          </div>
        </div>
        <div style={{ marginBottom: '16px' }}>
          <label
            htmlFor="usdc-bridge-amount"
            style={{
              display: 'block',
              marginBottom: '8px',
              fontWeight: 'bold',
            }}
          >
            Bridge Amount (USDC):
          </label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              id="usdc-bridge-amount"
              type="number"
              step="0.000001"
              min="0"
              max={
                usdcBaseBalance
                  ? formatUnits(usdcBaseBalance, usdcBaseDecimals || 6)
                  : undefined
              }
              placeholder="0.0"
              value={usdcBridgeAmount}
              onChange={(e) => {
                const value = e.target.value;
                if (value === '' || /^\d*\.?\d*$/.test(value)) {
                  setUsdcBridgeAmount(value);
                  setUsdcBridgeError(null);
                }
              }}
              disabled={
                usdcBridgeLoading ||
                !usdcBaseBalance ||
                usdcBaseBalance === BigInt(0)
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
                if (usdcBaseBalance) {
                  setUsdcBridgeAmount(
                    formatUnits(usdcBaseBalance, usdcBaseDecimals || 6)
                  );
                }
              }}
              disabled={
                usdcBridgeLoading ||
                !usdcBaseBalance ||
                usdcBaseBalance === BigInt(0)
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
          {usdcBaseBalance && (
            <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
              Available: {formatUnits(usdcBaseBalance, usdcBaseDecimals || 6)}{' '}
              USDC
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
            <strong>Bridge Info:</strong> This will bridge USDC from Base to
            USDC on HyperEVM. The bridge may take a few minutes to complete.
            You'll receive USDC on HyperEVM after the bridge completes.
          </div>
        </div>

        <div className="actions-row">
          <button
            className="action-button"
            disabled={
              usdcBridgeLoading ||
              isSwitchingNetwork ||
              !usdcBaseToken ||
              !usdcHyperevmToken ||
              !usdcBridgeAmount ||
              parseFloat(usdcBridgeAmount) <= 0 ||
              (chainId === baseChainId &&
                (!usdcBaseBalance || usdcBaseBalance === BigInt(0)))
            }
            onClick={executeUsdcBridge}
          >
            {usdcBridgeLoading
              ? 'Bridging...'
              : isSwitchingNetwork
              ? 'Switching Network...'
              : chainId !== baseChainId
              ? 'Switch to Base & Bridge'
              : 'Bridge USDC (Base) → USDC (HyperEVM)'}
          </button>
        </div>
        {chainId !== baseChainId && !isSwitchingNetwork && (
          <div
            style={{
              marginTop: '12px',
              padding: '12px',
              backgroundColor: '#e7f3ff',
              borderRadius: '4px',
              border: '1px solid #b3d9ff',
              color: '#004085',
            }}
          >
            <strong>Info:</strong> Click the bridge button to automatically
            switch to Base network (Chain ID: {baseChainId}) and bridge your
            USDC.
          </div>
        )}
        {usdcBridgeError && (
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
            <strong>Error:</strong> {usdcBridgeError}
          </div>
        )}
        {usdcBridgeTxHash && (
          <div className="tx-hash" style={{ marginTop: '12px' }}>
            <span className="label">Bridge Tx:</span>
            <span className="value">{usdcBridgeTxHash}</span>
            {usdcBridgeTxChainId === baseChainId ? (
              <a
                href={`https://basescan.org/tx/${usdcBridgeTxHash}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ marginLeft: '8px' }}
              >
                View on BaseScan ↗
              </a>
            ) : (
              <>
                <a
                  href={`https://explorer.hyperevm.com/tx/${usdcBridgeTxHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ marginLeft: '8px' }}
                >
                  View on HyperEVM Explorer ↗
                </a>
                <div
                  style={{
                    marginTop: '8px',
                    padding: '8px',
                    backgroundColor: '#fff3cd',
                    borderRadius: '4px',
                    border: '1px solid #ffc107',
                    color: '#856404',
                    fontSize: '12px',
                  }}
                >
                  ⚠️ Transaction executed on HyperEVM (Chain ID:{' '}
                  {usdcBridgeTxChainId}) instead of Base (Chain ID:{' '}
                  {baseChainId}). The network switch may not have completed in
                  time.
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Bridge: USDC (Arbitrum) → USDC (HyperEVM) */}
      <div className="info-card">
        <h2>Bridge USDC (Arbitrum) → USDC (HyperEVM)</h2>
        {(!usdcArbitrumToken ||
          usdcArbitrumToken === '0x0000000000000000000000000000000000000000' ||
          !usdcHyperevmToken ||
          usdcHyperevmToken ===
            '0x0000000000000000000000000000000000000000') && (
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
            Please set USDC token addresses in your .env file:
            <br />• REACT_APP_USDC_ARBITRUM_TOKEN_ADDRESS (currently:{' '}
            {usdcArbitrumToken || 'NOT SET'} - defaults to Arbitrum One USDC)
            <br />• REACT_APP_USDC_HYPEREVM_TOKEN_ADDRESS (currently:{' '}
            {usdcHyperevmToken || 'NOT SET'})
          </div>
        )}
        <div className="smart-wallet-balance">
          <div className="balance-item">
            <span className="label">USDC Balance (Arbitrum):</span>
            <span className="value">
              {isUsdcArbitrumBalanceLoading
                ? 'Loading...'
                : usdcArbitrumBalance !== undefined
                ? `${formatUnits(
                    usdcArbitrumBalance,
                    usdcArbitrumDecimals || 6
                  )} USDC`
                : '0 USDC'}
            </span>
          </div>
          <div className="balance-item" style={{ marginTop: '8px' }}>
            <span className="label">USDC Balance (HyperEVM):</span>
            <span className="value">
              {isUsdcHyperevmBalanceLoading
                ? 'Loading...'
                : usdcHyperevmBalance !== undefined
                ? `${formatUnits(
                    usdcHyperevmBalance,
                    usdcHyperevmDecimals || 6
                  )} USDC`
                : '0 USDC'}
            </span>
          </div>
        </div>
        <div style={{ marginBottom: '16px' }}>
          <label
            htmlFor="usdc-arb-bridge-amount"
            style={{
              display: 'block',
              marginBottom: '8px',
              fontWeight: 'bold',
            }}
          >
            Bridge Amount (USDC):
          </label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              id="usdc-arb-bridge-amount"
              type="number"
              step="0.000001"
              min="0"
              max={
                usdcArbitrumBalance
                  ? formatUnits(usdcArbitrumBalance, usdcArbitrumDecimals || 6)
                  : undefined
              }
              placeholder="0.0"
              value={usdcArbBridgeAmount}
              onChange={(e) => {
                const value = e.target.value;
                if (value === '' || /^\d*\.?\d*$/.test(value)) {
                  setUsdcArbBridgeAmount(value);
                  setUsdcArbBridgeError(null);
                }
              }}
              disabled={
                usdcArbBridgeLoading ||
                !usdcArbitrumBalance ||
                usdcArbitrumBalance === BigInt(0)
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
                if (usdcArbitrumBalance) {
                  setUsdcArbBridgeAmount(
                    formatUnits(usdcArbitrumBalance, usdcArbitrumDecimals || 6)
                  );
                }
              }}
              disabled={
                usdcArbBridgeLoading ||
                !usdcArbitrumBalance ||
                usdcArbitrumBalance === BigInt(0)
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
          {usdcArbitrumBalance && (
            <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
              Available:{' '}
              {formatUnits(usdcArbitrumBalance, usdcArbitrumDecimals || 6)} USDC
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
            <strong>Bridge Info:</strong> This will bridge USDC from Arbitrum to
            USDC on HyperEVM. The bridge may take a few minutes to complete.
            You'll receive USDC on HyperEVM after the bridge completes.
          </div>
        </div>

        <div className="actions-row">
          <button
            className="action-button"
            disabled={
              usdcArbBridgeLoading ||
              !usdcArbitrumToken ||
              !usdcHyperevmToken ||
              !usdcArbBridgeAmount ||
              parseFloat(usdcArbBridgeAmount) <= 0 ||
              !usdcArbitrumBalance ||
              usdcArbitrumBalance === BigInt(0)
            }
            onClick={executeUsdcArbBridge}
          >
            {usdcArbBridgeLoading
              ? 'Bridging...'
              : 'Bridge USDC (Arbitrum) → USDC (HyperEVM)'}
          </button>
        </div>
        {usdcArbBridgeError && (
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
            <strong>Error:</strong> {usdcArbBridgeError}
          </div>
        )}
        {usdcArbBridgeTxHash && (
          <div className="tx-hash" style={{ marginTop: '12px' }}>
            <span className="label">Bridge Tx:</span>
            <span className="value">{usdcArbBridgeTxHash}</span>
            {usdcArbBridgeTxChainId === arbitrumChainId ? (
              <a
                href={`https://arbiscan.io/tx/${usdcArbBridgeTxHash}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ marginLeft: '8px' }}
              >
                View on Arbiscan ↗
              </a>
            ) : (
              <a
                href={`https://explorer.hyperevm.com/tx/${usdcArbBridgeTxHash}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ marginLeft: '8px' }}
              >
                View on HyperEVM Explorer ↗
              </a>
            )}
          </div>
        )}
      </div>

      {/* Bridge: USDC (HyperEVM) → USDC (Arbitrum) */}
      <div className="info-card">
        <h2>Bridge USDC (HyperEVM) → USDC (Arbitrum)</h2>
        {(!usdcHyperevmToken ||
          usdcHyperevmToken === '0x0000000000000000000000000000000000000000' ||
          !usdcArbitrumToken ||
          usdcArbitrumToken ===
            '0x0000000000000000000000000000000000000000') && (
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
            Please set USDC token addresses in your .env file:
            <br />• REACT_APP_USDC_HYPEREVM_TOKEN_ADDRESS (currently:{' '}
            {usdcHyperevmToken || 'NOT SET'})
            <br />• REACT_APP_USDC_ARBITRUM_TOKEN_ADDRESS (currently:{' '}
            {usdcArbitrumToken || 'NOT SET'} - defaults to Arbitrum One USDC)
          </div>
        )}
        <div className="smart-wallet-balance">
          <div className="balance-item">
            <span className="label">USDC Balance (HyperEVM):</span>
            <span className="value">
              {isUsdcHyperevmBalanceLoading
                ? 'Loading...'
                : usdcHyperevmBalance !== undefined
                ? `${formatUnits(
                    usdcHyperevmBalance,
                    usdcHyperevmDecimals || 6
                  )} USDC`
                : '0 USDC'}
            </span>
          </div>
          <div className="balance-item" style={{ marginTop: '8px' }}>
            <span className="label">USDC Balance (Arbitrum):</span>
            <span className="value">
              {isUsdcArbitrumBalanceLoading
                ? 'Loading...'
                : usdcArbitrumBalance !== undefined
                ? `${formatUnits(
                    usdcArbitrumBalance,
                    usdcArbitrumDecimals || 6
                  )} USDC`
                : '0 USDC'}
            </span>
          </div>
        </div>
        <div style={{ marginBottom: '16px' }}>
          <label
            htmlFor="usdc-hyperevm-bridge-amount"
            style={{
              display: 'block',
              marginBottom: '8px',
              fontWeight: 'bold',
            }}
          >
            Bridge Amount (USDC):
          </label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              id="usdc-hyperevm-bridge-amount"
              type="number"
              step="0.000001"
              min="0"
              max={
                usdcHyperevmBalance
                  ? formatUnits(usdcHyperevmBalance, usdcHyperevmDecimals || 6)
                  : undefined
              }
              placeholder="0.0"
              value={usdcHyperevmBridgeAmount}
              onChange={(e) => {
                const value = e.target.value;
                if (value === '' || /^\d*\.?\d*$/.test(value)) {
                  setUsdcHyperevmBridgeAmount(value);
                  setUsdcHyperevmBridgeError(null);
                }
              }}
              disabled={
                usdcHyperevmBridgeLoading ||
                !usdcHyperevmBalance ||
                usdcHyperevmBalance === BigInt(0)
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
                if (usdcHyperevmBalance) {
                  setUsdcHyperevmBridgeAmount(
                    formatUnits(usdcHyperevmBalance, usdcHyperevmDecimals || 6)
                  );
                }
              }}
              disabled={
                usdcHyperevmBridgeLoading ||
                !usdcHyperevmBalance ||
                usdcHyperevmBalance === BigInt(0)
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
          {usdcHyperevmBalance && (
            <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
              Available:{' '}
              {formatUnits(usdcHyperevmBalance, usdcHyperevmDecimals || 6)} USDC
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
            <strong>Bridge Info:</strong> This will bridge USDC from HyperEVM to
            USDC on Arbitrum. The bridge may take a few minutes to complete.
            You'll receive USDC on Arbitrum after the bridge completes.
          </div>
        </div>

        <div className="actions-row">
          <button
            className="action-button"
            disabled={
              usdcHyperevmBridgeLoading ||
              !usdcHyperevmToken ||
              !usdcArbitrumToken ||
              !usdcHyperevmBridgeAmount ||
              parseFloat(usdcHyperevmBridgeAmount) <= 0 ||
              !usdcHyperevmBalance ||
              usdcHyperevmBalance === BigInt(0)
            }
            onClick={executeUsdcHyperevmBridge}
          >
            {usdcHyperevmBridgeLoading
              ? 'Bridging...'
              : 'Bridge USDC (HyperEVM) → USDC (Arbitrum)'}
          </button>
        </div>
        {usdcHyperevmBridgeError && (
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
            <strong>Error:</strong> {usdcHyperevmBridgeError}
          </div>
        )}
        {usdcHyperevmBridgeTxHash && (
          <div className="tx-hash" style={{ marginTop: '12px' }}>
            <span className="label">Bridge Tx:</span>
            <span className="value">{usdcHyperevmBridgeTxHash}</span>
            {usdcHyperevmBridgeTxChainId === hyperevmChainId ? (
              <a
                href={`https://explorer.hyperevm.com/tx/${usdcHyperevmBridgeTxHash}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ marginLeft: '8px' }}
              >
                View on HyperEVM Explorer ↗
              </a>
            ) : (
              <a
                href={`https://arbiscan.io/tx/${usdcHyperevmBridgeTxHash}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ marginLeft: '8px' }}
              >
                View on Arbiscan ↗
              </a>
            )}
          </div>
        )}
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
                  <button
                    className="action-button"
                    onClick={() => setShowUsdcBridgeModal(true)}
                    title="Bridge USDC from Base to HyperEVM"
                    style={{ marginLeft: '8px' }}
                  >
                    Bridge USDC (Base)
                  </button>
                  <button
                    className="action-button"
                    onClick={() => setShowUsdcArbBridgeModal(true)}
                    title="Bridge USDC from Arbitrum to HyperEVM"
                    style={{ marginLeft: '8px' }}
                  >
                    Bridge USDC (Arb)
                  </button>
                  <button
                    className="action-button"
                    onClick={() => setShowBaseEthTransferModal(true)}
                    title="Transfer Base ETH"
                    style={{ marginLeft: '8px' }}
                  >
                    Transfer Base ETH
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

      {/* USDC Bridge Modal */}
      {showUsdcBridgeModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h2>Bridge USDC: Base → HyperEVM</h2>
              <button
                className="close-button"
                onClick={() => setShowUsdcBridgeModal(false)}
              >
                ×
              </button>
            </div>
            <div className="modal-content">
              {(!usdcBaseToken ||
                usdcBaseToken ===
                  '0x0000000000000000000000000000000000000000' ||
                !usdcHyperevmToken ||
                usdcHyperevmToken ===
                  '0x0000000000000000000000000000000000000000') && (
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
                  Please set USDC token addresses in your .env file:
                  <br />• REACT_APP_USDC_BASE_TOKEN_ADDRESS (currently:{' '}
                  {usdcBaseToken || 'NOT SET'} - defaults to Base mainnet USDC)
                  <br />• REACT_APP_USDC_HYPEREVM_TOKEN_ADDRESS (currently:{' '}
                  {usdcHyperevmToken || 'NOT SET'})
                </div>
              )}

              <div className="smart-wallet-info-small">
                <h4>Smart Wallet Info</h4>
                <p>
                  <strong>Smart Wallet Address:</strong>{' '}
                  {formatAddress(smartWallet?.address || '')}
                </p>
                <div style={{ marginTop: '12px' }}>
                  <h5 style={{ marginBottom: '8px' }}>USDC Balances:</h5>
                  <p>
                    <strong>USDC Balance (Base):</strong>{' '}
                    {chainId === baseChainId && isUsdcBaseBalanceLoading
                      ? 'Loading...'
                      : usdcBaseBalance !== undefined
                      ? `${formatUnits(
                          usdcBaseBalance,
                          usdcBaseDecimals || 6
                        )} USDC`
                      : chainId === baseChainId
                      ? '0 USDC'
                      : 'Switch to Base to view'}
                  </p>
                  <p>
                    <strong>USDC Balance (HyperEVM):</strong>{' '}
                    {chainId === hyperevmChainId && isUsdcHyperevmBalanceLoading
                      ? 'Loading...'
                      : usdcHyperevmBalance !== undefined
                      ? `${formatUnits(
                          usdcHyperevmBalance,
                          usdcHyperevmDecimals || 6
                        )} USDC`
                      : chainId === hyperevmChainId
                      ? '0 USDC'
                      : 'Switch to HyperEVM to view'}
                  </p>
                </div>
              </div>

              {chainId !== baseChainId && (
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
                  <strong>Warning:</strong> Please switch to Base network (Chain
                  ID: {baseChainId}) to bridge USDC tokens.
                </div>
              )}

              <div className="input-group">
                <label htmlFor="usdc-bridge-amount">Bridge Amount (USDC)</label>
                <div
                  style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
                >
                  <input
                    id="usdc-bridge-amount"
                    type="number"
                    step="0.000001"
                    min="0"
                    max={
                      usdcBaseBalance && chainId === baseChainId
                        ? formatUnits(usdcBaseBalance, usdcBaseDecimals || 6)
                        : undefined
                    }
                    placeholder="0.0"
                    value={usdcBridgeAmount}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === '' || /^\d*\.?\d*$/.test(value)) {
                        setUsdcBridgeAmount(value);
                        setUsdcBridgeError(null);
                      }
                    }}
                    disabled={
                      usdcBridgeLoading ||
                      !usdcBaseBalance ||
                      usdcBaseBalance === BigInt(0) ||
                      chainId !== baseChainId
                    }
                    className="modal-input"
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (usdcBaseBalance && chainId === baseChainId) {
                        setUsdcBridgeAmount(
                          formatUnits(usdcBaseBalance, usdcBaseDecimals || 6)
                        );
                      }
                    }}
                    disabled={
                      usdcBridgeLoading ||
                      !usdcBaseBalance ||
                      usdcBaseBalance === BigInt(0) ||
                      chainId !== baseChainId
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
                {usdcBaseBalance && chainId === baseChainId && (
                  <div
                    style={{
                      fontSize: '12px',
                      color: '#666',
                      marginTop: '4px',
                    }}
                  >
                    Available:{' '}
                    {formatUnits(usdcBaseBalance, usdcBaseDecimals || 6)} USDC
                  </div>
                )}
              </div>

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
                <strong>Bridge Info:</strong> This will bridge USDC from Base to
                HyperEVM. The bridge may take a few minutes to complete. You'll
                receive USDC on HyperEVM after the bridge completes.
              </div>

              {usdcBridgeError && (
                <div
                  className="error-text"
                  style={{
                    marginTop: '12px',
                    color: '#dc3545',
                    padding: '12px',
                    backgroundColor: '#f8d7da',
                    borderRadius: '4px',
                    border: '1px solid #f5c6cb',
                    whiteSpace: 'pre-line',
                  }}
                >
                  <strong>Error:</strong> {usdcBridgeError}
                </div>
              )}

              {usdcBridgeTxHash && (
                <div className="tx-hash" style={{ marginTop: '12px' }}>
                  <span className="label">Bridge Tx:</span>
                  <span className="value">{usdcBridgeTxHash}</span>
                  {usdcBridgeTxChainId === baseChainId ? (
                    <a
                      href={`https://basescan.org/tx/${usdcBridgeTxHash}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ marginLeft: '8px' }}
                    >
                      View on BaseScan ↗
                    </a>
                  ) : (
                    <>
                      <a
                        href={`https://explorer.hyperevm.com/tx/${usdcBridgeTxHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ marginLeft: '8px' }}
                      >
                        View on HyperEVM Explorer ↗
                      </a>
                      <div
                        style={{
                          marginTop: '8px',
                          padding: '8px',
                          backgroundColor: '#fff3cd',
                          borderRadius: '4px',
                          border: '1px solid #ffc107',
                          color: '#856404',
                          fontSize: '12px',
                        }}
                      >
                        ⚠️ Transaction executed on HyperEVM (Chain ID:{' '}
                        {usdcBridgeTxChainId}) instead of Base (Chain ID:{' '}
                        {baseChainId}). The network switch may not have
                        completed in time.
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="modal-actions">
                <button
                  className="cancel-button"
                  onClick={() => {
                    setShowUsdcBridgeModal(false);
                    setUsdcBridgeError(null);
                    setUsdcBridgeAmount('');
                  }}
                >
                  Cancel
                </button>
                <button
                  className="send-button"
                  disabled={
                    usdcBridgeLoading ||
                    !usdcBaseBalance ||
                    usdcBaseBalance === BigInt(0) ||
                    !usdcBaseToken ||
                    !usdcHyperevmToken ||
                    !usdcBridgeAmount ||
                    parseFloat(usdcBridgeAmount) <= 0 ||
                    chainId !== baseChainId
                  }
                  onClick={executeUsdcBridge}
                >
                  {usdcBridgeLoading ? 'Bridging...' : 'Bridge USDC → HyperEVM'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* USDC Arbitrum Bridge Modal */}
      {showUsdcArbBridgeModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h2>Bridge USDC: Arbitrum → HyperEVM</h2>
              <button
                className="close-button"
                onClick={() => {
                  setShowUsdcArbBridgeModal(false);
                  setUsdcArbBridgeError(null);
                  setUsdcArbBridgeAmount('');
                }}
              >
                ×
              </button>
            </div>
            <div className="modal-content">
              {(!usdcArbitrumToken ||
                usdcArbitrumToken ===
                  '0x0000000000000000000000000000000000000000' ||
                !usdcHyperevmToken ||
                usdcHyperevmToken ===
                  '0x0000000000000000000000000000000000000000') && (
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
                  Please set USDC token addresses in your .env file:
                  <br />• REACT_APP_USDC_ARBITRUM_TOKEN_ADDRESS (currently:{' '}
                  {usdcArbitrumToken || 'NOT SET'} - defaults to Arbitrum One
                  USDC)
                  <br />• REACT_APP_USDC_HYPEREVM_TOKEN_ADDRESS (currently:{' '}
                  {usdcHyperevmToken || 'NOT SET'})
                </div>
              )}

              <div className="smart-wallet-info-small">
                <h4>Smart Wallet Info</h4>
                <p>
                  <strong>Smart Wallet Address:</strong>{' '}
                  {formatAddress(smartWallet?.address || '')}
                </p>
                <div style={{ marginTop: '12px' }}>
                  <h5 style={{ marginBottom: '8px' }}>USDC Balances:</h5>
                  <p>
                    <strong>USDC Balance (Arbitrum):</strong>{' '}
                    {isUsdcArbitrumBalanceLoading
                      ? 'Loading...'
                      : usdcArbitrumBalance !== undefined
                      ? `${formatUnits(
                          usdcArbitrumBalance,
                          usdcArbitrumDecimals || 6
                        )} USDC`
                      : '0 USDC'}
                  </p>
                  <p>
                    <strong>USDC Balance (HyperEVM):</strong>{' '}
                    {chainId === hyperevmChainId && isUsdcHyperevmBalanceLoading
                      ? 'Loading...'
                      : usdcHyperevmBalance !== undefined
                      ? `${formatUnits(
                          usdcHyperevmBalance,
                          usdcHyperevmDecimals || 6
                        )} USDC`
                      : chainId === hyperevmChainId
                      ? '0 USDC'
                      : 'Switch to HyperEVM to view'}
                  </p>
                </div>
              </div>

              <div className="input-group">
                <label htmlFor="usdc-arb-bridge-amount">
                  Bridge Amount (USDC)
                </label>
                <div
                  style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
                >
                  <input
                    id="usdc-arb-bridge-amount"
                    type="number"
                    step="0.000001"
                    min="0"
                    max={
                      usdcArbitrumBalance
                        ? formatUnits(
                            usdcArbitrumBalance,
                            usdcArbitrumDecimals || 6
                          )
                        : undefined
                    }
                    placeholder="0.0"
                    value={usdcArbBridgeAmount}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === '' || /^\d*\.?\d*$/.test(value)) {
                        setUsdcArbBridgeAmount(value);
                        setUsdcArbBridgeError(null);
                      }
                    }}
                    disabled={
                      usdcArbBridgeLoading ||
                      !usdcArbitrumBalance ||
                      usdcArbitrumBalance === BigInt(0)
                    }
                    className="modal-input"
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (usdcArbitrumBalance) {
                        setUsdcArbBridgeAmount(
                          formatUnits(
                            usdcArbitrumBalance,
                            usdcArbitrumDecimals || 6
                          )
                        );
                      }
                    }}
                    disabled={
                      usdcArbBridgeLoading ||
                      !usdcArbitrumBalance ||
                      usdcArbitrumBalance === BigInt(0)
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
                {usdcArbitrumBalance && (
                  <div
                    style={{
                      fontSize: '12px',
                      color: '#666',
                      marginTop: '4px',
                    }}
                  >
                    Available:{' '}
                    {formatUnits(
                      usdcArbitrumBalance,
                      usdcArbitrumDecimals || 6
                    )}{' '}
                    USDC
                  </div>
                )}
              </div>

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
                <strong>Bridge Info:</strong> This will bridge USDC from
                Arbitrum to HyperEVM. The bridge may take a few minutes to
                complete. You'll receive USDC on HyperEVM after the bridge
                completes.
              </div>

              {usdcArbBridgeError && (
                <div
                  className="error-text"
                  style={{
                    marginTop: '12px',
                    color: '#dc3545',
                    padding: '12px',
                    backgroundColor: '#f8d7da',
                    borderRadius: '4px',
                    border: '1px solid #f5c6cb',
                    whiteSpace: 'pre-line',
                  }}
                >
                  <strong>Error:</strong> {usdcArbBridgeError}
                </div>
              )}

              {usdcArbBridgeTxHash && (
                <div className="tx-hash" style={{ marginTop: '12px' }}>
                  <span className="label">Bridge Tx:</span>
                  <span className="value">{usdcArbBridgeTxHash}</span>
                  {usdcArbBridgeTxChainId === arbitrumChainId ? (
                    <a
                      href={`https://arbiscan.io/tx/${usdcArbBridgeTxHash}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ marginLeft: '8px' }}
                    >
                      View on Arbiscan ↗
                    </a>
                  ) : (
                    <>
                      <a
                        href={`https://explorer.hyperevm.com/tx/${usdcArbBridgeTxHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ marginLeft: '8px' }}
                      >
                        View on HyperEVM Explorer ↗
                      </a>
                      <div
                        style={{
                          marginTop: '8px',
                          padding: '8px',
                          backgroundColor: '#fff3cd',
                          borderRadius: '4px',
                          border: '1px solid #ffc107',
                          color: '#856404',
                          fontSize: '12px',
                        }}
                      >
                        ⚠️ Transaction executed on HyperEVM (Chain ID:{' '}
                        {usdcArbBridgeTxChainId}) instead of Arbitrum (Chain ID:{' '}
                        {arbitrumChainId}). The network switch may not have
                        completed in time.
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="modal-actions">
                <button
                  className="cancel-button"
                  onClick={() => {
                    setShowUsdcArbBridgeModal(false);
                    setUsdcArbBridgeError(null);
                    setUsdcArbBridgeAmount('');
                  }}
                >
                  Cancel
                </button>
                <button
                  className="send-button"
                  disabled={
                    usdcArbBridgeLoading ||
                    !usdcArbitrumBalance ||
                    usdcArbitrumBalance === BigInt(0) ||
                    !usdcArbitrumToken ||
                    !usdcHyperevmToken ||
                    !usdcArbBridgeAmount ||
                    parseFloat(usdcArbBridgeAmount) <= 0
                  }
                  onClick={executeUsdcArbBridge}
                >
                  {usdcArbBridgeLoading
                    ? 'Bridging...'
                    : 'Bridge USDC → HyperEVM'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Base ETH Transfer Modal */}
      {showBaseEthTransferModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h2>Transfer Base ETH</h2>
              <button
                className="close-button"
                onClick={() => {
                  setShowBaseEthTransferModal(false);
                  setBaseEthTransferError(null);
                  setBaseEthTransferAmount('');
                  setBaseEthTransferRecipient('');
                }}
              >
                ×
              </button>
            </div>
            <div className="modal-content">
              <div className="smart-wallet-info-small">
                <h4>Smart Wallet Info</h4>
                <p>
                  <strong>Smart Wallet Address:</strong>{' '}
                  {formatAddress(smartWallet?.address || '')}
                </p>
                <div style={{ marginTop: '12px' }}>
                  <h5 style={{ marginBottom: '8px' }}>Base ETH Balance:</h5>
                  <p>
                    <strong>ETH Balance (Base):</strong>{' '}
                    {isBaseEthBalanceLoading
                      ? 'Loading...'
                      : baseEthBalance
                      ? `${formatUnits(baseEthBalance.value, 18)} ETH`
                      : '0 ETH'}
                  </p>
                  <p
                    style={{
                      fontSize: '12px',
                      color: '#666',
                      marginTop: '8px',
                    }}
                  >
                    Note: Gas fees are sponsored by paymaster, but transaction
                    value must come from wallet balance.
                  </p>
                </div>
              </div>

              <div className="input-group">
                <label htmlFor="base-eth-recipient">Recipient Address</label>
                <input
                  id="base-eth-recipient"
                  type="text"
                  placeholder="0x..."
                  value={baseEthTransferRecipient}
                  onChange={(e) => {
                    setBaseEthTransferRecipient(e.target.value);
                    setBaseEthTransferError(null);
                  }}
                  className="modal-input"
                />
              </div>

              <div className="input-group">
                <label htmlFor="base-eth-amount">Amount (ETH)</label>
                <div
                  style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
                >
                  <input
                    id="base-eth-amount"
                    type="number"
                    step="0.000001"
                    min="0"
                    max={
                      baseEthBalance
                        ? formatUnits(baseEthBalance.value, 18)
                        : undefined
                    }
                    placeholder="0.0"
                    value={baseEthTransferAmount}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === '' || /^\d*\.?\d*$/.test(value)) {
                        setBaseEthTransferAmount(value);
                        setBaseEthTransferError(null);
                      }
                    }}
                    disabled={
                      baseEthTransferLoading ||
                      !baseEthBalance ||
                      baseEthBalance.value === BigInt(0)
                    }
                    className="modal-input"
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (baseEthBalance) {
                        setBaseEthTransferAmount(
                          formatUnits(baseEthBalance.value, 18)
                        );
                      }
                    }}
                    disabled={
                      baseEthTransferLoading ||
                      !baseEthBalance ||
                      baseEthBalance.value === BigInt(0)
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
                {baseEthBalance && (
                  <div
                    style={{
                      fontSize: '12px',
                      color: '#666',
                      marginTop: '4px',
                    }}
                  >
                    Available: {formatUnits(baseEthBalance.value, 18)} ETH
                  </div>
                )}
              </div>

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
                <strong>Transfer Info:</strong> This will transfer ETH from your
                smart wallet on Base to the recipient address. Gas fees are
                sponsored by paymaster.
              </div>

              {baseEthTransferError && (
                <div
                  className="error-text"
                  style={{
                    marginTop: '12px',
                    color: '#dc3545',
                    padding: '12px',
                    backgroundColor: '#f8d7da',
                    borderRadius: '4px',
                    border: '1px solid #f5c6cb',
                    whiteSpace: 'pre-line',
                  }}
                >
                  <strong>Error:</strong> {baseEthTransferError}
                </div>
              )}

              {baseEthTransferTxHash && (
                <div className="tx-hash" style={{ marginTop: '12px' }}>
                  <span className="label">Transfer Tx:</span>
                  <span className="value">{baseEthTransferTxHash}</span>
                  <a
                    href={`https://basescan.org/tx/${baseEthTransferTxHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ marginLeft: '8px' }}
                  >
                    View on BaseScan ↗
                  </a>
                </div>
              )}

              <div className="modal-actions">
                <button
                  className="cancel-button"
                  onClick={() => {
                    setShowBaseEthTransferModal(false);
                    setBaseEthTransferError(null);
                    setBaseEthTransferAmount('');
                    setBaseEthTransferRecipient('');
                  }}
                >
                  Cancel
                </button>
                <button
                  className="send-button"
                  disabled={
                    baseEthTransferLoading ||
                    !baseEthBalance ||
                    baseEthBalance.value === BigInt(0) ||
                    !baseEthTransferAmount ||
                    parseFloat(baseEthTransferAmount) <= 0 ||
                    !baseEthTransferRecipient ||
                    !baseEthTransferRecipient.startsWith('0x')
                  }
                  onClick={executeBaseEthTransfer}
                >
                  {baseEthTransferLoading ? 'Transferring...' : 'Transfer ETH'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// BridgeComponent using Privy's wallet.switchChain() method
// This component demonstrates chain switching before bridge transaction
export default function BridgeComponent() {
  const { wallets } = useWallets();

  // Get the currently connected wallet (embedded or external)
  const wallet = wallets[0];

  // Chain IDs
  const baseChainId = 8453; // Base mainnet
  const hyperEVMChainId = 999; // HyperEVM mainnet

  const handleBridge = async () => {
    if (!wallet) {
      console.error('[Bridge] No wallet connected');
      return;
    }

    try {
      // --- STEP 1: Switch to Base ---
      // If the wallet is embedded, this happens silently.
      // If external (MetaMask), it prompts the user.
      console.log('[Bridge] Switching to Base network...');
      await wallet.switchChain(baseChainId);
      console.log('[Bridge] Switched to Base');

      // Wait a bit for the chain switch to complete
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // --- STEP 2: Execute Bridge Transaction ---
      // This is where you call your bridge contract or send USDC
      // Example: await sendTransaction({ ... })
      console.log('[Bridge] Bridging USDC from Base to HyperEVM...');

      // Note: In a real implementation, you would call your bridge transaction here
      // This could be the executeUsdcBridge function or a similar bridge transaction handler
      // For now, this is a placeholder that demonstrates the chain switching flow

      // --- STEP 3: Switch back to HyperEVM ---
      // Once the transaction is submitted/confirmed
      console.log('[Bridge] Switching back to HyperEVM...');
      await wallet.switchChain(hyperEVMChainId);
      console.log('[Bridge] Switched back to HyperEVM');
    } catch (error) {
      console.error('[Bridge] Failed to switch network or bridge:', error);
      throw error;
    }
  };

  return (
    <div>
      <button onClick={handleBridge} disabled={!wallet}>
        Bridge USDC (Base → HyperEVM)
      </button>
    </div>
  );
}
