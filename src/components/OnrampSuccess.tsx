import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { usePrivy } from '@privy-io/react-auth';
import { useSmartWallet } from '../hooks/useSmartWallet';
import { useSmartWallets } from '@privy-io/react-auth/smart-wallets';
import { useReadContract } from 'wagmi';
import { formatUnits } from 'viem';
import { fetchBridgeTransactions } from '../utils/backend';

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
  const orderId =
    searchParams.get('transactionId') ||
    searchParams.get('orderId') ||
    searchParams.get('id') ||
    searchParams.get('externalOrderId'); // Fallback for providers that don't append params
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

          const stepChainClient = await getClientForChain({ id: stepChainId });
          if (!stepChainClient) {
            throw new Error(
              `Failed to get chain client for step ${stepIndex + 1}`
            );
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
      setError(err?.message || 'Failed to bridge USDC');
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
