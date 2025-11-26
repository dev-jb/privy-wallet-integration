import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useChainId } from 'wagmi';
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
import { ChangellyOnramp } from './ChangellyOnramp';
import { fetchBridgeTransactions } from '../utils/backend';
import {
  decodeERC4337Error,
  isApprovalError,
  isPaymasterError,
  isRetryableBridgeError,
} from '../utils/errorHandler';

export function OnrampPage() {
  const navigate = useNavigate();
  const chainId = useChainId();
  const { smartWallet, refresh: refreshSmartWallet } = useSmartWallet();
  const { getClientForChain } = useSmartWallets();

  // Token addresses and chain IDs
  const usdcBaseToken = (process.env.REACT_APP_USDC_BASE_TOKEN_ADDRESS ||
    '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913') as `0x${string}`;
  const usdcHyperevmToken = (process.env
    .REACT_APP_USDC_HYPEREVM_TOKEN_ADDRESS || '') as `0x${string}`;
  const baseChainId = 8453; // Base mainnet
  const hyperevmChainId = 999; // HyperEVM mainnet

  // USDC Bridge state (Base -> HyperEVM)
  const [usdcBridgeLoading, setUsdcBridgeLoading] = useState(false);
  const [usdcBridgeError, setUsdcBridgeError] = useState<string | null>(null);
  const [usdcBridgeTxHash, setUsdcBridgeTxHash] = useState<string | null>(null);
  const [usdcBridgeTxChainId, setUsdcBridgeTxChainId] = useState<number | null>(
    null
  );
  const [usdcBridgeAmount, setUsdcBridgeAmount] = useState<string>('');

  // USDC Bridge state (HyperEVM -> Base)
  const [usdcHyperevmToBaseBridgeLoading, setUsdcHyperevmToBaseBridgeLoading] =
    useState(false);
  const [usdcHyperevmToBaseBridgeError, setUsdcHyperevmToBaseBridgeError] =
    useState<string | null>(null);
  const [usdcHyperevmToBaseBridgeTxHash, setUsdcHyperevmToBaseBridgeTxHash] =
    useState<string | null>(null);
  const [
    usdcHyperevmToBaseBridgeTxChainId,
    setUsdcHyperevmToBaseBridgeTxChainId,
  ] = useState<number | null>(null);
  const [usdcHyperevmToBaseBridgeAmount, setUsdcHyperevmToBaseBridgeAmount] =
    useState<string>('');

  // Reset allowances state (for testing)
  const [resetAllowanceLoading, setResetAllowanceLoading] = useState(false);
  const [resetAllowanceError, setResetAllowanceError] = useState<string | null>(
    null
  );
  const [resetAllowanceTxHash, setResetAllowanceTxHash] = useState<
    string | null
  >(null);
  const [resetAllowanceTxChainId, setResetAllowanceTxChainId] = useState<
    number | null
  >(null);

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

  // Function to bridge USDC from Base to HyperEVM
  const executeUsdcBridge = useCallback(async () => {
    console.log(
      '[USDC Bridge] ========== Starting bridge execution =========='
    );
    console.log('[USDC Bridge] Button clicked - function called');
    console.log('[USDC Bridge] Current state:', {
      smartWalletAddress: smartWallet?.address,
      usdcBaseToken,
      usdcHyperevmToken,
      usdcBaseBalance: usdcBaseBalance?.toString(),
      usdcBridgeAmount,
      usdcBridgeLoading,
    });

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

    if (!usdcBaseBalance || usdcBaseBalance === BigInt(0)) {
      const balanceStr = usdcBaseBalance
        ? formatUnits(usdcBaseBalance, usdcBaseDecimals || 6)
        : '0';
      const error = `No USDC balance to bridge. Balance: ${balanceStr} USDC. Please ensure you have USDC tokens in your smart wallet on Base.`;
      console.error('[USDC Bridge Error]', error);
      setUsdcBridgeError(error);
      return;
    }

    const bridgeAmountNum = parseFloat(usdcBridgeAmount);
    if (!usdcBridgeAmount || isNaN(bridgeAmountNum) || bridgeAmountNum <= 0) {
      const error = 'Please enter a valid bridge amount greater than 0';
      console.error('[USDC Bridge Error]', error);
      setUsdcBridgeError(error);
      return;
    }

    console.log(
      '[USDC Bridge] All validations passed, proceeding with bridge...'
    );

    const usdcDecimalsValue = usdcBaseDecimals || 6;
    const inputAmountWei = BigInt(
      Math.floor(bridgeAmountNum * 10 ** usdcDecimalsValue)
    );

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

      // Get bridge route with slippage retry mechanism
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

          if (
            backendResponse &&
            backendResponse.transactions &&
            backendResponse.transactions.length > 0
          ) {
            break;
          }
        } catch (fetchError: any) {
          lastError = fetchError;
          if (slippageAttempt < slippageSteps.length - 1) {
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

      const steps = (backendResponse as any).steps || [];

      if (steps.length === 0) {
        // Flat transactions array
        const sourceChainTransactions = backendResponse.transactions.filter(
          (t: any) => !t.chainId || t.chainId === baseChainId
        );

        if (sourceChainTransactions.length === 0) {
          throw new Error('No bridge transactions found');
        }

        const baseChainClient = await getClientForChain({ id: baseChainId });
        if (!baseChainClient) {
          throw new Error('Failed to get Base chain client');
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

            console.log('[USDC Bridge] Checking allowance:', {
              bridgeContract,
              currentAllowance: allowance.toString(),
              requiredAmount: inputAmountWei.toString(),
              hasEnoughAllowance: allowance >= inputAmountWei,
            });

            if (allowance < inputAmountWei) {
              console.log(
                '[USDC Bridge] Insufficient allowance, adding approval transaction'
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

              // Add approval as first transaction
              sourceChainTransactions.unshift({
                to: usdcBaseToken,
                data: approvalData,
                value: '0x0',
                chainId: baseChainId,
              });

              console.log(
                '[USDC Bridge] Approval transaction added for bridge contract:',
                bridgeContract
              );
            } else {
              console.log('[USDC Bridge] Sufficient allowance already exists');
            }
          } catch (error: any) {
            console.warn('[USDC Bridge] Failed to check allowance:', error);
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

        setUsdcBridgeTxHash(txHash);
        setUsdcBridgeTxChainId(baseChainId);

        setTimeout(() => {
          refetchUsdcBaseBalance();
        }, 3000);
      } else {
        // Multi-step bridge
        for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
          const step = steps[stepIndex];
          const stepTransactions = step.transactions || [];
          const stepChainId = step.fromChainId;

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

          const stepChainClient = await getClientForChain({ id: stepChainId });
          if (!stepChainClient) {
            throw new Error(
              `Failed to get chain client for step ${stepIndex + 1}`
            );
          }

          // Check if approval is needed for this step (similar to Dashboard USDC bridge)
          const stepHasApprovalTx = stepTransactions.some(
            (t: any) =>
              t.data?.startsWith('0x095ea7b3') || // approve() selector
              t.data?.startsWith('0x7af4e1e9') // permit() selector
          );

          console.log(
            `[USDC Bridge] Step ${stepIndex + 1} has approval transaction:`,
            stepHasApprovalTx
          );

          // Check allowance and add approval if needed
          if (!stepHasApprovalTx) {
            console.log(
              `[USDC Bridge] Step ${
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
                `[USDC Bridge] Step ${stepIndex + 1} spender contract:`,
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
              } else {
                // For other steps, use fromToken from step
                tokenAddress = step.fromToken || '';
                console.log(
                  `[USDC Bridge] Step ${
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

                console.log(
                  `[USDC Bridge] Step ${stepIndex + 1} allowance check:`,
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
              console.warn(
                `[USDC Bridge] Step ${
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
            setUsdcBridgeTxHash(stepTxHash);
            setUsdcBridgeTxChainId(stepChainId);
          }

          if (stepIndex === 0 && steps.length > 1) {
            await new Promise((resolve) => setTimeout(resolve, 60000));
          }
        }
      }

      setUsdcBridgeLoading(false);
    } catch (e: any) {
      console.error('[USDC Bridge] Error:', e);
      const decodedError = decodeERC4337Error(e);
      console.log('[USDC Bridge] Decoded error:', decodedError);

      let errorMessage = decodedError.userFriendlyMessage;

      // Add context for specific error types
      if (isApprovalError(e)) {
        errorMessage +=
          '\n\n💡 Tip: Ensure token approval completes before bridging.';
      } else if (isPaymasterError(e)) {
        errorMessage +=
          '\n\n💡 Tip: Gas sponsorship failed. This may be temporary - try again.';
      } else if (isRetryableBridgeError(e)) {
        errorMessage +=
          '\n\n💡 Tip: This error may be temporary. Please try again in a few moments.';
      }

      setUsdcBridgeError(errorMessage);
      setUsdcBridgeLoading(false);
    }
  }, [
    smartWallet?.address,
    usdcBaseToken,
    usdcHyperevmToken,
    usdcBaseBalance,
    usdcBaseDecimals,
    usdcBridgeAmount,
    baseChainId,
    hyperevmChainId,
    getClientForChain,
    refetchUsdcBaseBalance,
  ]);

  // Function to reset USDC Base token allowances (for testing)
  const resetUsdcBaseAllowances = useCallback(async () => {
    console.log('[Reset USDC Base Allowances] Starting allowance reset...');

    if (!smartWallet?.address) {
      const error = 'No smart wallet connected';
      console.error('[Reset USDC Base Allowances Error]', error);
      setResetAllowanceError(error);
      return;
    }

    if (
      !usdcBaseToken ||
      usdcBaseToken === '0x0000000000000000000000000000000000000000'
    ) {
      const error = 'USDC Base token address not configured';
      console.error('[Reset USDC Base Allowances Error]', error);
      setResetAllowanceError(error);
      return;
    }

    try {
      setResetAllowanceLoading(true);
      setResetAllowanceError(null);
      setResetAllowanceTxHash(null);

      // Common LI.FI bridge contracts that might have allowances
      const bridgeContracts = [
        '0x0a0758d937d1059c356D4714e57F5df0239bce1A', // LI.FI relay contract
        '0x1231DEB6f5749EF6cE6943a275A1D3E7486F4EaE', // Another common bridge contract
      ];

      console.log(
        '[Reset USDC Base Allowances] Checking allowances for contracts:',
        bridgeContracts
      );

      const baseChainClient = await getClientForChain({ id: baseChainId });
      if (!baseChainClient) {
        throw new Error('Failed to get Base chain client');
      }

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

      const resetTransactions: Array<{
        to: `0x${string}`;
        data: `0x${string}`;
        value?: bigint;
      }> = [];

      // Check each contract's allowance and add reset transaction if needed
      for (const contract of bridgeContracts) {
        try {
          const allowance = await basePublicClient.readContract({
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
            args: [
              smartWallet.address as `0x${string}`,
              contract as `0x${string}`,
            ],
          });

          if (allowance > BigInt(0)) {
            console.log(
              `[Reset USDC Base Allowances] Found allowance for ${contract}: ${allowance.toString()}`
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
              args: [contract as `0x${string}`, BigInt(0)],
            });

            resetTransactions.push({
              to: usdcBaseToken,
              data: approvalData,
              value: BigInt(0),
            });
          } else {
            console.log(
              `[Reset USDC Base Allowances] No allowance found for ${contract}`
            );
          }
        } catch (error) {
          console.warn(
            `[Reset USDC Base Allowances] Error checking allowance for ${contract}:`,
            error
          );
        }
      }

      if (resetTransactions.length === 0) {
        console.log('[Reset USDC Base Allowances] No allowances to reset');
        setResetAllowanceError('No active allowances found to reset');
        setResetAllowanceLoading(false);
        return;
      }

      console.log(
        `[Reset USDC Base Allowances] Resetting ${resetTransactions.length} allowance(s)...`
      );

      const calls = resetTransactions.map((t) => ({
        to: t.to,
        data: t.data,
        value: t.value || BigInt(0),
      }));

      const txHash = await baseChainClient.sendTransaction(
        { calls },
        {
          uiOptions: {
            showWalletUIs: false,
          },
        }
      );

      console.log(
        '[Reset USDC Base Allowances] Allowances reset successfully:',
        txHash
      );
      setResetAllowanceTxHash(txHash);
      setResetAllowanceTxChainId(baseChainId);

      setTimeout(() => {
        refetchUsdcBaseBalance();
      }, 3000);
    } catch (e: any) {
      const errorMessage = e?.message || 'Failed to reset allowances';
      console.error('[Reset USDC Base Allowances] Error:', e);
      setResetAllowanceError(errorMessage);
    } finally {
      setResetAllowanceLoading(false);
    }
  }, [
    smartWallet?.address,
    usdcBaseToken,
    baseChainId,
    getClientForChain,
    refetchUsdcBaseBalance,
  ]);

  // Function to bridge USDC from HyperEVM to Base
  const executeUsdcHyperevmToBaseBridge = useCallback(async () => {
    console.log('[USDC HyperEVM to Base Bridge] Starting bridge execution...');

    if (!smartWallet?.address) {
      const error = 'No smart wallet connected';
      console.error('[USDC HyperEVM to Base Bridge Error]', error);
      setUsdcHyperevmToBaseBridgeError(error);
      return;
    }

    if (
      !usdcHyperevmToken ||
      usdcHyperevmToken === '0x0000000000000000000000000000000000000000'
    ) {
      const error = 'USDC HyperEVM token address not configured';
      console.error('[USDC HyperEVM to Base Bridge Error]', error);
      setUsdcHyperevmToBaseBridgeError(error);
      return;
    }

    if (
      !usdcBaseToken ||
      usdcBaseToken === '0x0000000000000000000000000000000000000000'
    ) {
      const error = 'USDC Base token address not configured';
      console.error('[USDC HyperEVM to Base Bridge Error]', error);
      setUsdcHyperevmToBaseBridgeError(error);
      return;
    }

    if (!usdcHyperevmBalance || usdcHyperevmBalance === BigInt(0)) {
      const balanceStr = usdcHyperevmBalance
        ? formatUnits(usdcHyperevmBalance, usdcHyperevmDecimals || 6)
        : '0';
      const error = `No USDC balance to bridge. Balance: ${balanceStr} USDC. Please ensure you have USDC tokens in your smart wallet on HyperEVM.`;
      console.error('[USDC HyperEVM to Base Bridge Error]', error);
      setUsdcHyperevmToBaseBridgeError(error);
      return;
    }

    const bridgeAmountNum = parseFloat(usdcHyperevmToBaseBridgeAmount);
    if (
      !usdcHyperevmToBaseBridgeAmount ||
      isNaN(bridgeAmountNum) ||
      bridgeAmountNum <= 0
    ) {
      const error = 'Please enter a valid bridge amount greater than 0';
      console.error('[USDC HyperEVM to Base Bridge Error]', error);
      setUsdcHyperevmToBaseBridgeError(error);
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
      )} USDC, Requested: ${usdcHyperevmToBaseBridgeAmount} USDC`;
      console.error('[USDC HyperEVM to Base Bridge Error]', error);
      setUsdcHyperevmToBaseBridgeError(error);
      return;
    }

    const backendUrl = process.env.REACT_APP_BACKEND_URL;
    if (!backendUrl) {
      const error =
        'Backend URL not configured. Please set REACT_APP_BACKEND_URL in .env file.';
      console.error('[USDC HyperEVM to Base Bridge Error]', error);
      setUsdcHyperevmToBaseBridgeError(error);
      return;
    }

    try {
      setUsdcHyperevmToBaseBridgeLoading(true);
      setUsdcHyperevmToBaseBridgeError(null);
      setUsdcHyperevmToBaseBridgeTxHash(null);

      const amountWei = String(inputAmountWei);

      // Get bridge route with slippage retry mechanism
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
        try {
          backendResponse = await fetchBridgeTransactions({
            fromChainId: hyperevmChainId,
            toChainId: baseChainId,
            fromToken: usdcHyperevmToken,
            toToken: usdcBaseToken,
            amountWei,
            fromAddress: smartWallet.address,
            slippage: currentSlippage,
          });

          if (
            backendResponse &&
            backendResponse.transactions &&
            backendResponse.transactions.length > 0
          ) {
            break;
          }
        } catch (fetchError: any) {
          lastError = fetchError;
          if (slippageAttempt < slippageSteps.length - 1) {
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
            console.warn(
              '[USDC HyperEVM to Base Bridge] Failed to check allowance:',
              error
            );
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

        setUsdcHyperevmToBaseBridgeTxHash(txHash);
        setUsdcHyperevmToBaseBridgeTxChainId(hyperevmChainId);

        setTimeout(() => {
          refetchUsdcBaseBalance();
          refetchUsdcHyperevmBalance();
        }, 3000);
      } else {
        // Multi-step bridge
        for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
          const step = steps[stepIndex];
          const stepTransactions = step.transactions || [];
          const stepChainId = step.fromChainId;

          console.log(
            `[USDC HyperEVM to Base Bridge] Executing Step ${stepIndex + 1}/${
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

          const stepChainClient = await getClientForChain({ id: stepChainId });
          if (!stepChainClient) {
            throw new Error(
              `Failed to get chain client for step ${stepIndex + 1}`
            );
          }

          // Check if approval is needed for this step (similar to Base → HyperEVM bridge)
          const stepHasApprovalTx = stepTransactions.some(
            (t: any) =>
              t.data?.startsWith('0x095ea7b3') || // approve() selector
              t.data?.startsWith('0x7af4e1e9') // permit() selector
          );

          console.log(
            `[USDC HyperEVM to Base Bridge] Step ${
              stepIndex + 1
            } has approval transaction:`,
            stepHasApprovalTx
          );

          // Check allowance and add approval if needed
          if (!stepHasApprovalTx) {
            console.log(
              `[USDC HyperEVM to Base Bridge] Step ${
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
                `[USDC HyperEVM to Base Bridge] Step ${
                  stepIndex + 1
                } spender contract:`,
                spenderContract
              );

              // Determine which token needs approval based on the step
              let tokenAddress: string;
              if (stepIndex === 0 && stepChainId === hyperevmChainId) {
                // Step 1: Bridge on HyperEVM - approve USDC HyperEVM token
                tokenAddress = usdcHyperevmToken;
                console.log(
                  `[USDC HyperEVM to Base Bridge] Step ${
                    stepIndex + 1
                  } - Checking approval for USDC HyperEVM token`
                );
              } else {
                // For other steps, use fromToken from step
                tokenAddress = step.fromToken || '';
                console.log(
                  `[USDC HyperEVM to Base Bridge] Step ${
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

                console.log(
                  `[USDC HyperEVM to Base Bridge] Step ${
                    stepIndex + 1
                  } allowance check:`,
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
                    `[USDC HyperEVM to Base Bridge] Step ${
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
                    `[USDC HyperEVM to Base Bridge] Step ${
                      stepIndex + 1
                    } - Approval transaction added for token ${tokenAddress}`
                  );
                } else {
                  console.log(
                    `[USDC HyperEVM to Base Bridge] Step ${
                      stepIndex + 1
                    } - Sufficient allowance`
                  );
                }
              }
            } catch (error: any) {
              console.warn(
                `[USDC HyperEVM to Base Bridge] Step ${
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
            setUsdcHyperevmToBaseBridgeTxHash(stepTxHash);
            setUsdcHyperevmToBaseBridgeTxChainId(stepChainId);
          }

          if (stepIndex === 0 && steps.length > 1) {
            await new Promise((resolve) => setTimeout(resolve, 60000));
          }
        }
      }

      setUsdcHyperevmToBaseBridgeLoading(false);
    } catch (e: any) {
      console.error('[USDC HyperEVM to Base Bridge] Error:', e);
      const decodedError = decodeERC4337Error(e);
      console.log(
        '[USDC HyperEVM to Base Bridge] Decoded error:',
        decodedError
      );

      let errorMessage = decodedError.userFriendlyMessage;

      // Add context for specific error types
      if (isApprovalError(e)) {
        errorMessage +=
          '\n\n💡 Tip: Ensure token approval completes before bridging.';
      } else if (isPaymasterError(e)) {
        errorMessage +=
          '\n\n💡 Tip: Gas sponsorship failed. This may be temporary - try again.';
      } else if (isRetryableBridgeError(e)) {
        errorMessage +=
          '\n\n💡 Tip: This error may be temporary. Please try again in a few moments.';
      }

      setUsdcHyperevmToBaseBridgeError(errorMessage);
      setUsdcHyperevmToBaseBridgeLoading(false);
    }
  }, [
    smartWallet?.address,
    usdcHyperevmToken,
    usdcBaseToken,
    usdcHyperevmBalance,
    usdcHyperevmDecimals,
    usdcHyperevmToBaseBridgeAmount,
    hyperevmChainId,
    baseChainId,
    getClientForChain,
    refetchUsdcBaseBalance,
    refetchUsdcHyperevmBalance,
  ]);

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
        {/* Changelly Onramp: Buy USDC on Base */}
        <div className="info-card">
          <h2>Buy USDC (Base) with Fiat</h2>
          <ChangellyOnramp
            currencyFrom="USD"
            currencyTo="USDCBASE"
            onSuccess={() => {
              refreshSmartWallet();
              refetchUsdcBaseBalance();
            }}
            onError={(error) => {
              console.error('[Changelly Onramp Error]', error);
            }}
          />

          {/* Test Button: Simulate On-Ramp Success */}
          <div
            style={{
              marginTop: '20px',
              padding: '16px',
              backgroundColor: '#f8f9fa',
              borderRadius: '8px',
              border: '2px dashed #6c757d',
            }}
          >
            <div
              style={{
                marginBottom: '12px',
                fontSize: '14px',
                fontWeight: 'bold',
                color: '#6c757d',
              }}
            >
              🧪 Testing Mode
            </div>
            <div
              style={{
                marginBottom: '12px',
                fontSize: '12px',
                color: '#666',
              }}
            >
              Use this button to test the on-ramp flow without a real payment.
              It will simulate a successful on-ramp and redirect to the success
              page, which will then check your Base USDC balance and auto-bridge
              to HyperEVM.
            </div>
            <button
              className="action-button"
              onClick={() => {
                // Simulate successful on-ramp redirect
                const testTransactionId = `test_tx_${Date.now()}`;
                navigate(
                  `/success?transactionId=${testTransactionId}&provider=test`
                );
              }}
              disabled={!smartWallet?.address}
              style={{
                backgroundColor: '#6c757d',
                border: '1px solid #5a6268',
              }}
            >
              Test On-Ramp Flow (Simulate Success)
            </button>
            {!smartWallet?.address && (
              <div
                style={{
                  fontSize: '12px',
                  color: '#666',
                  marginTop: '8px',
                }}
              >
                Connect your smart wallet first
              </div>
            )}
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
                  ? `${formatUnits(
                      usdcBaseBalance,
                      usdcBaseDecimals || 6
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
              <div
                style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}
              >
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
                !usdcBaseToken ||
                !usdcHyperevmToken ||
                !usdcBridgeAmount ||
                parseFloat(usdcBridgeAmount) <= 0 ||
                !usdcBaseBalance ||
                usdcBaseBalance === BigInt(0)
              }
              onClick={(e) => {
                console.log('[USDC Bridge] Button clicked!', {
                  disabled:
                    usdcBridgeLoading ||
                    !usdcBaseToken ||
                    !usdcHyperevmToken ||
                    !usdcBridgeAmount ||
                    parseFloat(usdcBridgeAmount) <= 0 ||
                    !usdcBaseBalance ||
                    usdcBaseBalance === BigInt(0),
                  usdcBridgeLoading,
                  usdcBaseToken,
                  usdcHyperevmToken,
                  usdcBridgeAmount,
                  usdcBaseBalance: usdcBaseBalance?.toString(),
                });
                e.preventDefault();
                executeUsdcBridge();
              }}
            >
              {usdcBridgeLoading
                ? 'Bridging...'
                : 'Bridge USDC (Base) → USDC (HyperEVM)'}
            </button>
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
                <a
                  href={`https://explorer.hyperevm.com/tx/${usdcBridgeTxHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ marginLeft: '8px' }}
                >
                  View on HyperEVM Explorer ↗
                </a>
              )}
            </div>
          )}

          {/* Testing: Reset Allowances Button */}
          <div
            style={{
              marginTop: '24px',
              paddingTop: '24px',
              borderTop: '1px solid #e0e0e0',
            }}
          >
            <div style={{ marginBottom: '12px' }}>
              <strong style={{ fontSize: '14px', color: '#666' }}>
                Testing Tools:
              </strong>
            </div>
            <button
              type="button"
              onClick={resetUsdcBaseAllowances}
              disabled={
                resetAllowanceLoading ||
                !usdcBaseToken ||
                usdcBaseToken ===
                  '0x0000000000000000000000000000000000000000' ||
                !smartWallet?.address
              }
              style={{
                padding: '10px 16px',
                fontSize: '14px',
                backgroundColor: resetAllowanceLoading ? '#6c757d' : '#dc3545',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: resetAllowanceLoading ? 'not-allowed' : 'pointer',
                fontWeight: 'bold',
              }}
              title="Reset all USDC Base token allowances to 0 (for testing approval functionality)"
            >
              {resetAllowanceLoading
                ? 'Resetting Allowances...'
                : 'Reset All Allowances (Testing)'}
            </button>
            {resetAllowanceError && (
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
                <strong>Error:</strong> {resetAllowanceError}
              </div>
            )}
            {resetAllowanceTxHash && (
              <div className="tx-hash" style={{ marginTop: '12px' }}>
                <span className="label">Reset Tx:</span>
                <span className="value">{resetAllowanceTxHash}</span>
                {resetAllowanceTxChainId === baseChainId && (
                  <a
                    href={`https://basescan.org/tx/${resetAllowanceTxHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ marginLeft: '8px' }}
                  >
                    View on BaseScan ↗
                  </a>
                )}
              </div>
            )}
            <div
              style={{
                fontSize: '12px',
                color: '#666',
                marginTop: '8px',
                fontStyle: 'italic',
              }}
            >
              This will reset all USDC Base token allowances to 0 for bridge
              contracts. Use this to test the approval flow.
            </div>
          </div>
        </div>

        {/* Bridge: USDC (HyperEVM) → USDC (Base) */}
        <div className="info-card">
          <h2>Bridge USDC (HyperEVM) → USDC (Base)</h2>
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
              Please set USDC token addresses in your .env file:
              <br />• REACT_APP_USDC_HYPEREVM_TOKEN_ADDRESS (currently:{' '}
              {usdcHyperevmToken || 'NOT SET'})
              <br />• REACT_APP_USDC_BASE_TOKEN_ADDRESS (currently:{' '}
              {usdcBaseToken || 'NOT SET'} - defaults to Base mainnet USDC)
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
          <div style={{ marginBottom: '16px' }}>
            <label
              htmlFor="usdc-hyperevm-to-base-bridge-amount"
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
                id="usdc-hyperevm-to-base-bridge-amount"
                type="number"
                step="0.000001"
                min="0"
                max={
                  usdcHyperevmBalance
                    ? formatUnits(
                        usdcHyperevmBalance,
                        usdcHyperevmDecimals || 6
                      )
                    : undefined
                }
                placeholder="0.0"
                value={usdcHyperevmToBaseBridgeAmount}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value === '' || /^\d*\.?\d*$/.test(value)) {
                    setUsdcHyperevmToBaseBridgeAmount(value);
                    setUsdcHyperevmToBaseBridgeError(null);
                  }
                }}
                disabled={
                  usdcHyperevmToBaseBridgeLoading ||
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
                    setUsdcHyperevmToBaseBridgeAmount(
                      formatUnits(
                        usdcHyperevmBalance,
                        usdcHyperevmDecimals || 6
                      )
                    );
                  }
                }}
                disabled={
                  usdcHyperevmToBaseBridgeLoading ||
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
              <div
                style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}
              >
                Available:{' '}
                {formatUnits(usdcHyperevmBalance, usdcHyperevmDecimals || 6)}{' '}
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
              <strong>Bridge Info:</strong> This will bridge USDC from HyperEVM
              to USDC on Base. The bridge may take a few minutes to complete.
              You'll receive USDC on Base after the bridge completes.
            </div>
          </div>

          <div className="actions-row">
            <button
              className="action-button"
              disabled={
                usdcHyperevmToBaseBridgeLoading ||
                !usdcHyperevmToken ||
                !usdcBaseToken ||
                !usdcHyperevmToBaseBridgeAmount ||
                parseFloat(usdcHyperevmToBaseBridgeAmount) <= 0 ||
                !usdcHyperevmBalance ||
                usdcHyperevmBalance === BigInt(0)
              }
              onClick={executeUsdcHyperevmToBaseBridge}
            >
              {usdcHyperevmToBaseBridgeLoading
                ? 'Bridging...'
                : 'Bridge USDC (HyperEVM) → USDC (Base)'}
            </button>
          </div>
          {usdcHyperevmToBaseBridgeError && (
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
              <strong>Error:</strong> {usdcHyperevmToBaseBridgeError}
            </div>
          )}
          {usdcHyperevmToBaseBridgeTxHash && (
            <div className="tx-hash" style={{ marginTop: '12px' }}>
              <span className="label">Bridge Tx:</span>
              <span className="value">{usdcHyperevmToBaseBridgeTxHash}</span>
              {usdcHyperevmToBaseBridgeTxChainId === hyperevmChainId ? (
                <a
                  href={`https://explorer.hyperevm.com/tx/${usdcHyperevmToBaseBridgeTxHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ marginLeft: '8px' }}
                >
                  View on HyperEVM Explorer ↗
                </a>
              ) : (
                <a
                  href={`https://basescan.org/tx/${usdcHyperevmToBaseBridgeTxHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ marginLeft: '8px' }}
                >
                  View on BaseScan ↗
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
