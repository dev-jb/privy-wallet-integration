import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { usePrivy } from '@privy-io/react-auth';
import { useSmartWallet } from '../hooks/useSmartWallet';
import { useSmartWallets } from '@privy-io/react-auth/smart-wallets';
import { useReadContract } from 'wagmi';
import {
  formatUnits,
  encodeFunctionData,
  maxUint256,
  createPublicClient,
  http,
  defineChain,
} from 'viem';
import { fetchBridgeTransactions } from '../utils/backend';
import {
  decodeERC4337Error,
  isApprovalError,
  isPaymasterError,
  isRetryableBridgeError,
} from '../utils/errorHandler';

export function OnrampSuccess() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { authenticated } = usePrivy();

  // All hooks must be called before any conditional returns
  const { smartWallet } = useSmartWallet();
  const { getClientForChain } = useSmartWallets();

  const [status, setStatus] = useState<
    'checking' | 'bridging' | 'success' | 'error'
  >('checking');
  const [error, setError] = useState<string | null>(null);
  const [bridgeTxHash, setBridgeTxHash] = useState<string | null>(null);
  const [usdcBalance, setUsdcBalance] = useState<string>('0');

  // Get order parameters from URL
  // According to Changelly docs:
  // - MoonPay: appends transactionId and status as query params
  // - Transak: appends additional order info as query params
  // - Banxa/Wert: don't append params (we include provider/externalOrderId in URL)
  // - Wert: Now uses modal, so params come from modal redirect
  const orderId =
    searchParams.get('transactionId') ||
    searchParams.get('orderId') ||
    searchParams.get('id') ||
    searchParams.get('externalOrderId');
  const provider = searchParams.get('provider') || 'changelly';

  // Chain IDs
  const baseChainId = 8453; // Base mainnet
  const hyperevmChainId = 999; // HyperEVM mainnet

  // Token addresses from environment
  const usdcBaseToken = (process.env.REACT_APP_USDC_BASE_TOKEN_ADDRESS ||
    '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913') as `0x${string}`;
  const usdcHyperevmToken = (process.env
    .REACT_APP_USDC_HYPEREVM_TOKEN_ADDRESS || '') as `0x${string}`;

  // Read USDC balance on Base
  const { data: usdcBaseBalance, refetch: refetchUsdcBaseBalance } =
    useReadContract({
      address: usdcBaseToken,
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
      args: smartWallet?.address
        ? [smartWallet.address as `0x${string}`]
        : undefined,
      chainId: baseChainId,
      query: {
        enabled: !!smartWallet?.address && !!usdcBaseToken,
        refetchInterval: 3000, // Poll every 3 seconds while checking
      },
    });

  // Read USDC decimals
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
    chainId: baseChainId,
    query: {
      enabled: !!usdcBaseToken,
    },
  });

  // Auto-bridge function
  const executeAutoBridge = useCallback(async () => {
    if (!smartWallet?.address) {
      setError('No smart wallet connected');
      setStatus('error');
      return;
    }

    if (
      !usdcBaseToken ||
      usdcBaseToken === '0x0000000000000000000000000000000000000000'
    ) {
      setError('USDC Base token address not configured');
      setStatus('error');
      return;
    }

    if (
      !usdcHyperevmToken ||
      usdcHyperevmToken === '0x0000000000000000000000000000000000000000'
    ) {
      setError('USDC HyperEVM token address not configured');
      setStatus('error');
      return;
    }

    // Wait a bit for balance to update after on-ramp
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Refetch balance
    const balanceResult = await refetchUsdcBaseBalance();
    const currentBalance = balanceResult.data as bigint | undefined;

    if (!currentBalance || currentBalance === BigInt(0)) {
      setError(
        'No USDC balance found on Base. The on-ramp transaction may still be processing.'
      );
      setStatus('error');
      return;
    }

    const balanceFormatted = formatUnits(currentBalance, usdcBaseDecimals || 6);
    setUsdcBalance(balanceFormatted);

    // Use the full balance for bridging
    const amountWei = String(currentBalance);

    const backendUrl = process.env.REACT_APP_BACKEND_URL;
    if (!backendUrl) {
      setError('Backend URL not configured');
      setStatus('error');
      return;
    }

    setStatus('bridging');

    try {
      // Get bridge route
      const backendResponse = await fetchBridgeTransactions({
        fromChainId: baseChainId,
        toChainId: hyperevmChainId,
        fromToken: usdcBaseToken,
        toToken: usdcHyperevmToken,
        amountWei,
        fromAddress: smartWallet.address,
        slippage: Number(process.env.REACT_APP_LIFI_SLIPPAGE || '0.005'),
      });

      // Process steps sequentially (similar to Dashboard bridge logic)
      const steps = (backendResponse as any).steps || [];

      if (steps.length === 0) {
        // Fallback to flat transactions array
        const sourceChainTransactions = backendResponse.transactions.filter(
          (t: any) => !t.chainId || t.chainId === baseChainId
        );

        if (sourceChainTransactions.length === 0) {
          throw new Error('No bridge transactions found');
        }

        // Get Base chain client
        const baseChainClient = await getClientForChain({ id: baseChainId });
        if (!baseChainClient) {
          throw new Error('Failed to get Base chain client');
        }

        // Check allowance and add approval if needed
        const hasApprovalTx = sourceChainTransactions.some(
          (t: any) =>
            t.data?.startsWith('0x095ea7b3') || t.data?.startsWith('0x7af4e1e9')
        );

        console.log('[Auto Bridge] Has approval transaction:', hasApprovalTx);

        if (!hasApprovalTx) {
          try {
            console.log(
              '[Auto Bridge] No approval transaction found, checking allowance...'
            );
            const bridgeTx =
              sourceChainTransactions.find(
                (t: any) =>
                  !t.data?.startsWith('0x095ea7b3') &&
                  !t.data?.startsWith('0x7af4e1e9')
              ) || sourceChainTransactions[sourceChainTransactions.length - 1];

            const bridgeContract = bridgeTx.to as `0x${string}`;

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

            const allowance = currentAllowance || BigInt(0);
            const requiredAmount = BigInt(amountWei);

            console.log('[Auto Bridge] Allowance check:', {
              bridgeContract,
              currentAllowance: allowance.toString(),
              requiredAmount: requiredAmount.toString(),
              sufficient: allowance >= requiredAmount,
            });

            if (allowance < requiredAmount) {
              console.log(
                '[Auto Bridge] Insufficient allowance, adding approval transaction'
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
                value: '0x0',
                chainId: baseChainId,
              });

              console.log(
                '[Auto Bridge] Approval transaction added for bridge contract:',
                bridgeContract
              );
            } else {
              console.log('[Auto Bridge] Sufficient allowance already exists');
            }
          } catch (error: any) {
            console.warn('[Auto Bridge] Failed to check allowance:', error);
            // Continue anyway - the transaction will fail with a clear error if approval is needed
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

        const txHash = await baseChainClient.sendTransaction(
          { calls },
          {
            uiOptions: {
              showWalletUIs: false,
            },
          }
        );

        setBridgeTxHash(txHash);
        setStatus('success');
      } else {
        // Execute steps sequentially
        for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
          const step = steps[stepIndex];
          const stepTransactions = step.transactions || [];
          const stepChainId = step.fromChainId;

          console.log(
            `[Auto Bridge] Executing Step ${stepIndex + 1}/${steps.length}:`,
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
            `[Auto Bridge] Step ${stepIndex + 1} has approval transaction:`,
            stepHasApprovalTx
          );

          // Check allowance and add approval if needed
          if (!stepHasApprovalTx) {
            console.log(
              `[Auto Bridge] Step ${
                stepIndex + 1
              } - No approval transaction found, checking allowance...`
            );
            try {
              const contractTx =
                stepTransactions.find(
                  (t: any) =>
                    !t.data?.startsWith('0x095ea7b3') &&
                    !t.data?.startsWith('0x7af4e1e9')
                ) || stepTransactions[stepTransactions.length - 1];

              const spenderContract = contractTx.to as `0x${string}`;
              console.log(
                `[Auto Bridge] Step ${stepIndex + 1} spender contract:`,
                spenderContract
              );

              // Determine which token needs approval based on the step
              let tokenAddress: string;
              if (stepIndex === 0 && stepChainId === baseChainId) {
                // Step 1: Bridge on Base - approve USDC Base token
                tokenAddress = usdcBaseToken;
                console.log(
                  `[Auto Bridge] Step ${
                    stepIndex + 1
                  } - Checking approval for USDC Base token`
                );
              } else {
                // For other steps, use fromToken from step
                tokenAddress = step.fromToken || '';
                console.log(
                  `[Auto Bridge] Step ${
                    stepIndex + 1
                  } - Checking approval for token:`,
                  tokenAddress
                );
              }

              if (
                tokenAddress &&
                tokenAddress !== '0x0000000000000000000000000000000000000000'
              ) {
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
                const requiredAmount = BigInt(amountWei);

                console.log(
                  `[Auto Bridge] Step ${stepIndex + 1} allowance check:`,
                  {
                    tokenAddress,
                    spenderContract,
                    currentAllowance: allowance.toString(),
                    requiredAmount: requiredAmount.toString(),
                    sufficient: allowance >= requiredAmount,
                  }
                );

                if (allowance < requiredAmount) {
                  console.log(
                    `[Auto Bridge] Step ${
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
                    `[Auto Bridge] Step ${
                      stepIndex + 1
                    } - Approval transaction added for token ${tokenAddress}`
                  );
                } else {
                  console.log(
                    `[Auto Bridge] Step ${stepIndex + 1} - Sufficient allowance`
                  );
                }
              }
            } catch (error: any) {
              console.warn(
                `[Auto Bridge] Step ${
                  stepIndex + 1
                } - Failed to check allowance:`,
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

          // Wait for first step if multiple steps
          if (stepIndex === 0 && steps.length > 1) {
            await new Promise((resolve) => setTimeout(resolve, 60000));
          }
        }

        setStatus('success');
      }
    } catch (err: any) {
      console.error('[Auto Bridge Error]', err);
      const decodedError = decodeERC4337Error(err);
      console.log('[Auto Bridge] Decoded error:', decodedError);

      let errorMessage = decodedError.userFriendlyMessage;

      // Add context for specific error types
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
  }, [
    smartWallet?.address,
    usdcBaseToken,
    usdcHyperevmToken,
    usdcBaseDecimals,
    baseChainId,
    hyperevmChainId,
    getClientForChain,
    refetchUsdcBaseBalance,
  ]);

  // Auto-execute bridge when component mounts and balance is available
  useEffect(() => {
    if (status === 'checking' && smartWallet?.address && usdcBaseBalance) {
      const balance = usdcBaseBalance as bigint;
      if (balance > BigInt(0)) {
        // Small delay to ensure balance is stable
        const timer = setTimeout(() => {
          executeAutoBridge();
        }, 1000);
        return () => clearTimeout(timer);
      } else {
        // Keep checking for balance (polling is enabled)
        const timer = setTimeout(() => {
          refetchUsdcBaseBalance();
        }, 5000);
        return () => clearTimeout(timer);
      }
    }
  }, [
    status,
    smartWallet?.address,
    usdcBaseBalance,
    executeAutoBridge,
    refetchUsdcBaseBalance,
  ]);

  // Redirect to login if not authenticated (after all hooks)
  if (!authenticated) {
    return (
      <div
        style={{ padding: '40px 20px', maxWidth: '600px', margin: '0 auto' }}
      >
        <div className="info-card">
          <h2>Please Sign In</h2>
          <p>You need to be signed in to complete the bridge.</p>
          <button
            onClick={() => navigate('/')}
            className="action-button"
            style={{ marginTop: '16px' }}
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }

  // Check if this is a Wert order
  const isWertProvider = provider.toLowerCase() === 'wert';

  return (
    <div style={{ padding: '40px 20px', maxWidth: '600px', margin: '0 auto' }}>
      <div className="info-card">
        <h2>On-Ramp Successful!</h2>

        {orderId && (
          <div
            style={{ marginBottom: '16px', fontSize: '14px', color: '#666' }}
          >
            Order ID: {orderId}
          </div>
        )}

        {status === 'checking' && (
          <div>
            <div style={{ marginBottom: '16px' }}>
              <p>Checking USDC balance on Base...</p>
              {usdcBaseBalance && (
                <div
                  style={{ marginTop: '8px', fontSize: '14px', color: '#666' }}
                >
                  Current Balance:{' '}
                  {formatUnits(
                    usdcBaseBalance as bigint,
                    usdcBaseDecimals || 6
                  )}{' '}
                  USDC
                </div>
              )}
            </div>
            <div
              className="loading-spinner"
              style={{ margin: '20px auto' }}
            ></div>
          </div>
        )}

        {status === 'bridging' && (
          <div>
            <div style={{ marginBottom: '16px' }}>
              <p>Bridging {usdcBalance} USDC from Base to HyperEVM...</p>
              <p style={{ fontSize: '14px', color: '#666', marginTop: '8px' }}>
                This may take a few minutes. Please wait...
              </p>
            </div>
            <div
              className="loading-spinner"
              style={{ margin: '20px auto' }}
            ></div>
          </div>
        )}

        {status === 'success' && (
          <div>
            <div style={{ marginBottom: '16px', color: '#28a745' }}>
              <h3>✓ Bridge Successful!</h3>
              <p>Your USDC has been bridged from Base to HyperEVM.</p>
            </div>
            {bridgeTxHash && (
              <div style={{ marginBottom: '16px' }}>
                <div style={{ fontSize: '14px', marginBottom: '8px' }}>
                  Bridge Transaction:
                </div>
                <a
                  href={`https://basescan.org/tx/${bridgeTxHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#007bff', wordBreak: 'break-all' }}
                >
                  {bridgeTxHash}
                </a>
              </div>
            )}
            <button
              onClick={() => navigate('/')}
              className="action-button"
              style={{ marginTop: '16px' }}
            >
              Return to Dashboard
            </button>
          </div>
        )}

        {status === 'error' && (
          <div>
            <div
              style={{
                marginBottom: '16px',
                padding: '12px',
                backgroundColor: '#f8d7da',
                borderRadius: '4px',
                border: '1px solid #f5c6cb',
                color: '#721c24',
              }}
            >
              <strong>Error:</strong> {error}
            </div>
            <button
              onClick={() => navigate('/')}
              className="action-button"
              style={{ marginTop: '16px' }}
            >
              Return to Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
