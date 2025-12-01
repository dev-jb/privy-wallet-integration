import React, { useState, useCallback } from 'react';
import {
  formatUnits,
  encodeFunctionData,
  maxUint256,
  createPublicClient,
  http,
  defineChain,
} from 'viem';
import { useReadContract } from 'wagmi';
import { useSmartWallet } from '../hooks/useSmartWallet';
import { useSmartWallets } from '@privy-io/react-auth/smart-wallets';
import {
  fetchBridgeTransactions,
  fetchChangellyOfframpOffers,
  createChangellyOfframpOrder,
  ChangellyOffer,
  ChangellyPaymentMethodOffer,
} from '../utils/backend';
import {
  decodeERC4337Error,
  isApprovalError,
  isPaymasterError,
  isRetryableBridgeError,
} from '../utils/errorHandler';
import { WertModal } from './WertModal';
import { ChangellyOfframp } from './ChangellyOfframp';

export function OfframpPage() {
  const { smartWallet, refresh: refreshSmartWallet } = useSmartWallet();
  const { getClientForChain } = useSmartWallets();

  // Token addresses and chain IDs
  const usdcBaseToken = (process.env.REACT_APP_USDC_BASE_TOKEN_ADDRESS ||
    '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913') as `0x${string}`;
  const usdcHyperevmToken = (process.env
    .REACT_APP_USDC_HYPEREVM_TOKEN_ADDRESS || '') as `0x${string}`;
  const baseChainId = 8453; // Base mainnet
  const hyperevmChainId = 999; // HyperEVM mainnet

  // Single-step offramp state
  const [amount, setAmount] = useState<string>('');
  const [country, setCountry] = useState<string>('US');
  const [state, setState] = useState<string>('');
  const [status, setStatus] = useState<
    | 'idle'
    | 'bridging'
    | 'fetching-offers'
    | 'selecting-offer'
    | 'creating-order'
    | 'success'
    | 'error'
  >('idle');
  const [error, setError] = useState<string | null>(null);
  const [bridgeTxHash, setBridgeTxHash] = useState<string | null>(null);
  const [offers, setOffers] = useState<ChangellyOffer[]>([]);
  const [selectedOffer, setSelectedOffer] = useState<{
    offer: ChangellyOffer;
    paymentMethod: ChangellyPaymentMethodOffer;
  } | null>(null);

  // Wert modal state
  const [wertModalOpen, setWertModalOpen] = useState(false);
  const [wertRedirectUrl, setWertRedirectUrl] = useState<string>('');
  const [wertExternalOrderId, setWertExternalOrderId] = useState<string>('');
  const [wertChangellyOrderId, setWertChangellyOrderId] = useState<string>('');

  // Get USDC token balance on Base
  const {
    data: usdcBaseBalance,
    isLoading: isUsdcBaseBalanceLoading,
    refetch: refetchUsdcBaseBalance,
  } = useReadContract({
    address: usdcBaseToken,
    chainId: baseChainId,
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

  // Get USDC decimals on Base
  const { data: usdcBaseDecimals } = useReadContract({
    address: usdcBaseToken,
    chainId: baseChainId,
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
      enabled: !!usdcBaseToken,
    },
  });

  // Get USDC token balance on HyperEVM
  const {
    data: usdcHyperevmBalance,
    isLoading: isUsdcHyperevmBalanceLoading,
    refetch: refetchUsdcHyperevmBalance,
  } = useReadContract({
    address: usdcHyperevmToken,
    chainId: hyperevmChainId,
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
      smartWallet?.address && usdcHyperevmToken
        ? [smartWallet.address as `0x${string}`]
        : undefined,
    query: {
      enabled: !!usdcHyperevmToken && !!smartWallet?.address,
    },
  });

  // Get USDC decimals on HyperEVM
  const { data: usdcHyperevmDecimals } = useReadContract({
    address: usdcHyperevmToken,
    chainId: hyperevmChainId,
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
      enabled: !!usdcHyperevmToken,
    },
  });

  // Bridge function (simplified version)
  const executeBridge = useCallback(
    async (bridgeAmount: string): Promise<void> => {
      if (!smartWallet?.address) {
        throw new Error('No smart wallet connected');
      }

      if (
        !usdcHyperevmToken ||
        usdcHyperevmToken === '0x0000000000000000000000000000000000000000'
      ) {
        throw new Error('USDC HyperEVM token address not configured');
      }

      if (
        !usdcBaseToken ||
        usdcBaseToken === '0x0000000000000000000000000000000000000000'
      ) {
        throw new Error('USDC Base token address not configured');
      }

      const bridgeAmountNum = parseFloat(bridgeAmount);
      if (isNaN(bridgeAmountNum) || bridgeAmountNum <= 0) {
        throw new Error('Invalid bridge amount');
      }

      const usdcDecimalsValue = usdcHyperevmDecimals || 6;
      const inputAmountWei = BigInt(
        Math.floor(bridgeAmountNum * 10 ** usdcDecimalsValue)
      );

      if (
        usdcHyperevmBalance !== undefined &&
        inputAmountWei > usdcHyperevmBalance
      ) {
        throw new Error('Insufficient balance');
      }

      const backendUrl = process.env.REACT_APP_BACKEND_URL;
      if (!backendUrl) {
        throw new Error('Backend URL not configured');
      }

      const amountWei = String(inputAmountWei);

      // Get bridge route
      const backendResponse = await fetchBridgeTransactions({
        fromChainId: hyperevmChainId,
        toChainId: baseChainId,
        fromToken: usdcHyperevmToken,
        toToken: usdcBaseToken,
        amountWei,
        fromAddress: smartWallet.address,
        slippage: Number(process.env.REACT_APP_LIFI_SLIPPAGE || '0.005'),
      });

      const steps = (backendResponse as any).steps || [];

      if (steps.length === 0) {
        // Flat transactions array
        const sourceChainTransactions = backendResponse.transactions.filter(
          (t: any) => !t.chainId || t.chainId === hyperevmChainId
        );

        if (sourceChainTransactions.length === 0) {
          throw new Error('No bridge transactions found');
        }

        const hyperevmChainClient = await getClientForChain({
          id: hyperevmChainId,
        });
        if (!hyperevmChainClient) {
          throw new Error('Failed to get HyperEVM chain client');
        }

        // Check allowance and add approval if needed
        const hasApprovalTx = sourceChainTransactions.some(
          (t: any) =>
            t.data?.startsWith('0x095ea7b3') || t.data?.startsWith('0x7af4e1e9')
        );

        if (!hasApprovalTx) {
          try {
            const bridgeTx =
              sourceChainTransactions.find(
                (t: any) =>
                  !t.data?.startsWith('0x095ea7b3') &&
                  !t.data?.startsWith('0x7af4e1e9')
              ) || sourceChainTransactions[sourceChainTransactions.length - 1];

            const bridgeContract = bridgeTx.to as `0x${string}`;

            const hyperevmChain = defineChain({
              id: hyperevmChainId,
              name: 'HyperEVM',
              network: 'unknown',
              nativeCurrency: {
                decimals: 18,
                name: 'Ethereum',
                symbol: 'ETH',
              },
              rpcUrls: {
                default: {
                  http: ['https://rpc.hyperliquid.xyz/evm'],
                },
                public: {
                  http: ['https://rpc.hyperliquid.xyz/evm'],
                },
              },
            });

            const hyperevmPublicClient = createPublicClient({
              chain: hyperevmChain,
              transport: http(),
            });

            const currentAllowance = await hyperevmPublicClient.readContract({
              address: usdcHyperevmToken as `0x${string}`,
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

            const allowance = currentAllowance || BigInt(0);

            if (allowance < inputAmountWei) {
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
                to: usdcHyperevmToken,
                data: approvalData,
                value: '0x0',
                chainId: hyperevmChainId,
              });
            }
          } catch (error: any) {
            console.warn('[Bridge] Failed to check allowance:', error);
          }
        }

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

        const txHash = await hyperevmChainClient.sendTransaction(
          { calls },
          {
            uiOptions: {
              showWalletUIs: false,
            },
          }
        );

        setBridgeTxHash(txHash);

        // Wait for bridge to complete (poll balance)
        await new Promise((resolve) => setTimeout(resolve, 2000));
        let attempts = 0;
        const maxAttempts = 30; // 30 attempts * 3 seconds = 90 seconds max wait

        while (attempts < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 3000));
          await refetchUsdcBaseBalance();
          const balanceResult = await refetchUsdcBaseBalance();
          const currentBalance = balanceResult.data as bigint | undefined;

          if (currentBalance && currentBalance > BigInt(0)) {
            // Bridge completed
            break;
          }
          attempts++;
        }
      } else {
        // Multi-step bridge - execute all steps with proper approval handling
        for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
          const step = steps[stepIndex];
          const stepTransactions = step.transactions || [];
          const stepChainId = step.fromChainId;

          console.log(
            `[Bridge] Executing Step ${stepIndex + 1}/${steps.length}:`,
            {
              stepId: step.stepId,
              tool: step.tool,
              fromChainId: step.fromChainId,
              toChainId: step.toChainId,
              transactionCount: stepTransactions.length,
            }
          );

          const stepChainClient = await getClientForChain({ id: stepChainId });
          if (!stepChainClient) {
            throw new Error(
              `Failed to get chain client for step ${stepIndex + 1}`
            );
          }

          // Check if approval is needed for this step
          const stepHasApprovalTx = stepTransactions.some(
            (t: any) =>
              t.data?.startsWith('0x095ea7b3') || // approve() selector
              t.data?.startsWith('0x7af4e1e9') // permit() selector
          );

          console.log(
            `[Bridge] Step ${stepIndex + 1} has approval transaction:`,
            stepHasApprovalTx
          );

          // Check allowance and add approval if needed
          if (!stepHasApprovalTx) {
            console.log(
              `[Bridge] Step ${
                stepIndex + 1
              } - No approval transaction found, checking allowance...`
            );
            try {
              // Find the contract address that needs approval
              const contractTx =
                stepTransactions.find(
                  (t: any) =>
                    !t.data?.startsWith('0x095ea7b3') &&
                    !t.data?.startsWith('0x7af4e1e9')
                ) || stepTransactions[stepTransactions.length - 1];

              const spenderContract = contractTx.to as `0x${string}`;
              console.log(
                `[Bridge] Step ${stepIndex + 1} spender contract:`,
                spenderContract
              );

              // Determine which token needs approval based on the step
              let tokenAddress: string;
              if (stepIndex === 0 && stepChainId === hyperevmChainId) {
                // Step 1: Bridge on HyperEVM - approve USDC HyperEVM token
                tokenAddress = usdcHyperevmToken;
                console.log(
                  `[Bridge] Step ${
                    stepIndex + 1
                  } - Checking approval for USDC HyperEVM token`
                );
              } else {
                // For other steps, use fromToken from step
                tokenAddress = step.fromToken || '';
                console.log(
                  `[Bridge] Step ${
                    stepIndex + 1
                  } - Checking approval for token:`,
                  tokenAddress
                );
              }

              if (
                tokenAddress &&
                tokenAddress !== '0x0000000000000000000000000000000000000000'
              ) {
                // Create a public client for this step's chain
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

                // Check current allowance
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
                const requiredAmount = inputAmountWei;

                console.log(`[Bridge] Step ${stepIndex + 1} allowance check:`, {
                  tokenAddress,
                  spenderContract,
                  currentAllowance: allowance.toString(),
                  requiredAmount: requiredAmount.toString(),
                  sufficient: allowance >= requiredAmount,
                });

                if (allowance < requiredAmount) {
                  console.log(
                    `[Bridge] Step ${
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
                    `[Bridge] Step ${
                      stepIndex + 1
                    } - Approval transaction added for token ${tokenAddress}`
                  );
                } else {
                  console.log(
                    `[Bridge] Step ${stepIndex + 1} - Sufficient allowance`
                  );
                }
              }
            } catch (error: any) {
              console.warn(
                `[Bridge] Step ${stepIndex + 1} - Failed to check allowance:`,
                error
              );
              // Continue anyway - the transaction will fail with a clear error if approval is needed
            }
          }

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

          const stepTxHash = await stepChainClient.sendTransaction(
            { calls: stepCalls },
            {
              uiOptions: {
                showWalletUIs: false,
              },
            }
          );

          if (stepIndex === 0) {
            setBridgeTxHash(stepTxHash);
          }

          // Wait between steps if multiple steps
          if (stepIndex === 0 && steps.length > 1) {
            await new Promise((resolve) => setTimeout(resolve, 60000));
          }
        }

        // Wait for bridge to complete (poll balance)
        await new Promise((resolve) => setTimeout(resolve, 2000));
        let attempts = 0;
        const maxAttempts = 30; // 30 attempts * 3 seconds = 90 seconds max wait

        while (attempts < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 3000));
          await refetchUsdcBaseBalance();
          const balanceResult = await refetchUsdcBaseBalance();
          const currentBalance = balanceResult.data as bigint | undefined;

          if (currentBalance && currentBalance > BigInt(0)) {
            // Bridge completed
            break;
          }
          attempts++;
        }
      }
    },
    [
      smartWallet?.address,
      usdcHyperevmToken,
      usdcBaseToken,
      usdcHyperevmBalance,
      usdcHyperevmDecimals,
      hyperevmChainId,
      baseChainId,
      getClientForChain,
      refetchUsdcBaseBalance,
    ]
  );

  // Main execute function - bridges then triggers offramp
  const executeOfframp = useCallback(async () => {
    if (!smartWallet?.address) {
      const err = 'Please connect your smart wallet first';
      setError(err);
      setStatus('error');
      return;
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      const err = 'Please enter a valid amount greater than 0';
      setError(err);
      setStatus('error');
      return;
    }

    if (country.length !== 2 || (country === 'US' && state.length !== 2)) {
      const err =
        'Please enter a valid country code' +
        (country === 'US' ? ' and state code' : '');
      setError(err);
      setStatus('error');
      return;
    }

    setError(null);
    setStatus('bridging');

    try {
      // Step 1: Bridge HyperEVM → Base
      await executeBridge(amount);

      // Step 2: Fetch offramp offers
      setStatus('fetching-offers');
      const fetchedOffers = await fetchChangellyOfframpOffers({
        currencyFrom: 'USDCBASE',
        currencyTo: 'USD',
        amountFrom: amount,
        country,
        ...(country === 'US' && state ? { state } : {}),
      });

      const validOffers = fetchedOffers.filter(
        (offer) => !offer.errorType && offer.paymentMethodOffer?.length > 0
      );

      if (validOffers.length === 0) {
        throw new Error('No offers available for this amount and country');
      }

      setOffers(validOffers);
      setStatus('selecting-offer');

      // Auto-select first offer's first payment method
      if (
        validOffers.length > 0 &&
        validOffers[0].paymentMethodOffer.length > 0
      ) {
        setSelectedOffer({
          offer: validOffers[0],
          paymentMethod: validOffers[0].paymentMethodOffer[0],
        });

        // Automatically proceed to create order
        await createOfframpOrder({
          offer: validOffers[0],
          paymentMethod: validOffers[0].paymentMethodOffer[0],
        });
      }
    } catch (err: any) {
      console.error('[Offramp Error]', err);
      const decodedError = decodeERC4337Error(err);
      let errorMessage =
        decodedError.userFriendlyMessage ||
        err?.message ||
        'Failed to process offramp';

      if (isApprovalError(err)) {
        errorMessage +=
          '\n\n💡 Tip: Ensure token approval completes before bridging.';
      } else if (isPaymasterError(err)) {
        errorMessage +=
          '\n\n💡 Tip: Gas sponsorship failed. This may be temporary - try again.';
      } else if (isRetryableBridgeError(err)) {
        errorMessage +=
          '\n\n💡 Tip: This error may be temporary. Please try again in a few moments.';
      }

      setError(errorMessage);
      setStatus('error');
    }
  }, [smartWallet?.address, amount, country, state, executeBridge]);

  // Create offramp order
  const createOfframpOrder = useCallback(
    async (offerData: {
      offer: ChangellyOffer;
      paymentMethod: ChangellyPaymentMethodOffer;
    }) => {
      if (!smartWallet?.address) {
        return;
      }

      setStatus('creating-order');
      setError(null);

      try {
        const externalOrderId = `order_${Date.now()}_${Math.random()
          .toString(36)
          .substring(7)}`;
        const externalUserId = smartWallet.address;

        let baseUrl = process.env.REACT_APP_FRONTEND_URL;
        if (!baseUrl) {
          baseUrl = `${window.location.protocol}//${window.location.host}`;
        }
        baseUrl = baseUrl.replace(/\/+$/, '');
        if (!baseUrl.match(/^https?:\/\//)) {
          baseUrl = `${window.location.protocol}//${baseUrl.replace(
            /^\/\//,
            ''
          )}`;
        }

        const returnSuccessUrl = `${baseUrl}/offramp-success?provider=${encodeURIComponent(
          offerData.offer.providerCode
        )}&externalOrderId=${encodeURIComponent(externalOrderId)}`;
        const returnFailedUrl = `${baseUrl}/offramp-failed?provider=${encodeURIComponent(
          offerData.offer.providerCode
        )}&externalOrderId=${encodeURIComponent(externalOrderId)}`;

        const backendUrl = process.env.REACT_APP_BACKEND_URL;
        const callbackUrl = backendUrl
          ? `${backendUrl}/api/changelly/offramp/webhook`
          : undefined;

        const order = await createChangellyOfframpOrder({
          externalOrderId,
          externalUserId,
          providerCode: offerData.offer.providerCode,
          currencyFrom: 'USDCBASE',
          currencyTo: 'USD',
          amountFrom: amount,
          country,
          ...(country === 'US' && state ? { state } : {}),
          walletAddress: smartWallet.address,
          refundAddress: smartWallet.address, // Refund to same wallet address
          paymentMethod: offerData.paymentMethod.method,
          returnSuccessUrl,
          returnFailedUrl,
          ...(callbackUrl ? { callbackUrl } : {}),
        });

        // For Wert: Open in popup modal
        if (offerData.offer.providerCode.toLowerCase() === 'wert') {
          setWertRedirectUrl(order.redirectUrl);
          setWertExternalOrderId(externalOrderId);
          setWertChangellyOrderId(order.orderId);
          setWertModalOpen(true);
          setStatus('success');
          return;
        }

        // For other providers: Redirect
        window.location.href = order.redirectUrl;
        setStatus('success');
      } catch (err: any) {
        let errorMessage = err?.message || 'Failed to create order';
        setError(errorMessage);
        setStatus('error');
      }
    },
    [smartWallet?.address, amount, country, state]
  );

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      {/* USDC Balances Header - Top Right */}
      <div
        style={{
          position: 'absolute',
          top: '20px',
          right: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          padding: '16px',
          backgroundColor: '#f8f9fa',
          borderRadius: '8px',
          border: '1px solid #dee2e6',
          boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
          minWidth: '200px',
          zIndex: 1000,
        }}
      >
        <div
          style={{
            fontSize: '14px',
            fontWeight: 'bold',
            marginBottom: '4px',
            color: '#495057',
          }}
        >
          USDC Balances
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={{ fontSize: '12px', color: '#6c757d' }}>Base:</span>
            <span
              style={{ fontSize: '14px', fontWeight: '600', color: '#212529' }}
            >
              {isUsdcBaseBalanceLoading
                ? '...'
                : usdcBaseBalance !== undefined
                ? `${formatUnits(usdcBaseBalance, usdcBaseDecimals || 6)}`
                : '0.00'}
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={{ fontSize: '12px', color: '#6c757d' }}>
              HyperEVM:
            </span>
            <span
              style={{ fontSize: '14px', fontWeight: '600', color: '#212529' }}
            >
              {isUsdcHyperevmBalanceLoading
                ? '...'
                : usdcHyperevmBalance !== undefined
                ? `${formatUnits(
                    usdcHyperevmBalance,
                    usdcHyperevmDecimals || 6
                  )}`
                : '0.00'}
            </span>
          </div>
        </div>
      </div>

      <div className="dashboard-container">
        <div className="info-card">
          <h2>Sell USDC (HyperEVM) for Fiat</h2>
          <div
            style={{
              fontSize: '12px',
              color: '#666',
              marginBottom: '16px',
              padding: '12px',
              backgroundColor: '#e7f3ff',
              borderRadius: '4px',
            }}
          >
            <strong>Single-Step Flow:</strong> This will automatically bridge
            your USDC from HyperEVM to Base, then sell it for fiat via
            Changelly.
          </div>

          {(!usdcHyperevmToken ||
            usdcHyperevmToken ===
              '0x0000000000000000000000000000000000000000' ||
            !usdcBaseToken ||
            usdcBaseToken === '0x0000000000000000000000000000000000000000') && (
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
              Please set USDC token addresses in your .env file
            </div>
          )}

          <div style={{ marginBottom: '16px' }}>
            <label
              htmlFor="offramp-amount"
              style={{
                display: 'block',
                marginBottom: '8px',
                fontWeight: 'bold',
              }}
            >
              Amount (USDC):
            </label>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <input
                id="offramp-amount"
                type="number"
                step="0.01"
                min="0"
                max={
                  usdcHyperevmBalance
                    ? formatUnits(
                        usdcHyperevmBalance,
                        usdcHyperevmDecimals || 6
                      )
                    : undefined
                }
                placeholder="100"
                value={amount}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value === '' || /^\d*\.?\d*$/.test(value)) {
                    setAmount(value);
                    setError(null);
                  }
                }}
                disabled={
                  status !== 'idle' &&
                  status !== 'error' &&
                  status !== 'selecting-offer'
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
                    setAmount(
                      formatUnits(
                        usdcHyperevmBalance,
                        usdcHyperevmDecimals || 6
                      )
                    );
                  }
                }}
                disabled={
                  status !== 'idle' &&
                  status !== 'error' &&
                  status !== 'selecting-offer'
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
              <div
                style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}
              >
                Available:{' '}
                {formatUnits(usdcHyperevmBalance, usdcHyperevmDecimals || 6)}{' '}
                USDC
              </div>
            )}
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label
              htmlFor="offramp-country"
              style={{
                display: 'block',
                marginBottom: '8px',
                fontWeight: 'bold',
              }}
            >
              Country Code:
            </label>
            <input
              id="offramp-country"
              type="text"
              maxLength={2}
              placeholder="US"
              value={country}
              onChange={(e) => {
                const value = e.target.value.toUpperCase();
                if (/^[A-Z]{0,2}$/.test(value)) {
                  setCountry(value);
                  if (value !== 'US') {
                    setState('');
                  }
                  setError(null);
                }
              }}
              disabled={
                status !== 'idle' &&
                status !== 'error' &&
                status !== 'selecting-offer'
              }
              style={{
                width: '100%',
                padding: '10px',
                fontSize: '16px',
                border: '1px solid #ddd',
                borderRadius: '4px',
              }}
            />
            <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
              Examples: US, PH, FR, GB, DE
            </div>
          </div>

          {country === 'US' && (
            <div style={{ marginBottom: '16px' }}>
              <label
                htmlFor="offramp-state"
                style={{
                  display: 'block',
                  marginBottom: '8px',
                  fontWeight: 'bold',
                }}
              >
                State (USPS Code) <span style={{ color: '#dc3545' }}>*</span>:
              </label>
              <input
                id="offramp-state"
                type="text"
                maxLength={2}
                placeholder="CA"
                value={state}
                onChange={(e) => {
                  const value = e.target.value.toUpperCase();
                  if (/^[A-Z]{0,2}$/.test(value)) {
                    setState(value);
                    setError(null);
                  }
                }}
                disabled={
                  status !== 'idle' &&
                  status !== 'error' &&
                  status !== 'selecting-offer'
                }
                style={{
                  width: '100%',
                  padding: '10px',
                  fontSize: '16px',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                }}
              />
            </div>
          )}

          {status === 'idle' && (
            <div className="actions-row">
              <button
                className="action-button"
                onClick={executeOfframp}
                disabled={
                  !smartWallet?.address ||
                  !amount ||
                  parseFloat(amount) <= 0 ||
                  country.length !== 2 ||
                  (country === 'US' && state.length !== 2) ||
                  !usdcHyperevmBalance ||
                  usdcHyperevmBalance === BigInt(0)
                }
              >
                Sell USDC for Fiat
              </button>
            </div>
          )}

          {status === 'bridging' && (
            <div style={{ marginTop: '16px', textAlign: 'center' }}>
              <div
                className="loading-spinner"
                style={{ margin: '20px auto' }}
              ></div>
              <p>Bridging USDC from HyperEVM to Base...</p>
              {bridgeTxHash && (
                <div style={{ marginTop: '8px', fontSize: '12px' }}>
                  Bridge Tx:{' '}
                  <a
                    href={`https://explorer.hyperevm.com/tx/${bridgeTxHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {bridgeTxHash.substring(0, 10)}...
                  </a>
                </div>
              )}
            </div>
          )}

          {status === 'fetching-offers' && (
            <div style={{ marginTop: '16px', textAlign: 'center' }}>
              <div
                className="loading-spinner"
                style={{ margin: '20px auto' }}
              ></div>
              <p>Fetching offramp offers...</p>
            </div>
          )}

          {status === 'creating-order' && (
            <div style={{ marginTop: '16px', textAlign: 'center' }}>
              <div
                className="loading-spinner"
                style={{ margin: '20px auto' }}
              ></div>
              <p>Creating offramp order...</p>
            </div>
          )}

          {status === 'selecting-offer' && offers.length > 0 && (
            <div style={{ marginTop: '16px' }}>
              <p>Selected offer: {offers[0]?.providerCode}</p>
              <p>Processing...</p>
            </div>
          )}

          {error && (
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
              <strong>Error:</strong> {error}
            </div>
          )}

          {status === 'success' && !wertModalOpen && (
            <div
              style={{
                marginTop: '16px',
                padding: '12px',
                backgroundColor: '#d4edda',
                borderRadius: '4px',
                border: '1px solid #c3e6cb',
                color: '#155724',
              }}
            >
              <strong>Success!</strong> Redirecting to payment provider...
            </div>
          )}
        </div>

        {/* Direct Offramp from Base Balance (Fallback) */}
        <div className="info-card" style={{ marginTop: '24px' }}>
          <h2>Direct Offramp from Base Balance</h2>
          <div
            style={{
              fontSize: '12px',
              color: '#666',
              marginBottom: '16px',
              padding: '12px',
              backgroundColor: '#fff3cd',
              borderRadius: '4px',
            }}
          >
            <strong>Fallback Option:</strong> If the single-step flow fails or
            you already have USDC on Base, use this option to directly sell your
            Base USDC balance for fiat without bridging.
          </div>
          <div
            className="smart-wallet-balance"
            style={{ marginBottom: '16px' }}
          >
            <div className="balance-item">
              <span className="label">USDC Balance (Base):</span>
              <span className="value">
                {isUsdcBaseBalanceLoading
                  ? 'Loading...'
                  : usdcBaseBalance !== undefined
                  ? `${formatUnits(
                      usdcBaseBalance,
                      usdcBaseDecimals || 6
                    )} USDC`
                  : '0 USDC'}
              </span>
            </div>
          </div>
          {usdcBaseBalance && usdcBaseBalance > BigInt(0) ? (
            <ChangellyOfframp
              currencyFrom="USDCBASE"
              currencyTo="USD"
              onSuccess={() => {
                refreshSmartWallet();
                refetchUsdcBaseBalance();
              }}
              onError={(error) => {
                console.error('[Direct Offramp Error]', error);
              }}
            />
          ) : (
            <div
              style={{
                padding: '12px',
                backgroundColor: '#f8d7da',
                borderRadius: '4px',
                border: '1px solid #f5c6cb',
                color: '#721c24',
              }}
            >
              No USDC balance on Base. Use the single-step flow above to bridge
              from HyperEVM first.
            </div>
          )}
        </div>
      </div>

      {/* Wert Modal */}
      {wertModalOpen && (
        <WertModal
          isOpen={wertModalOpen}
          onClose={() => {
            setWertModalOpen(false);
            setWertRedirectUrl('');
            setWertExternalOrderId('');
            setWertChangellyOrderId('');
            setStatus('idle');
          }}
          redirectUrl={wertRedirectUrl}
          externalOrderId={wertExternalOrderId}
          orderId={wertChangellyOrderId}
          provider={selectedOffer?.offer.providerCode || 'wert'}
        />
      )}
    </div>
  );
}
