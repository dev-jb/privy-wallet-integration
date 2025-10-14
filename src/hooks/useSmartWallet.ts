import { useCallback, useState, useEffect } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useSmartWallets } from '@privy-io/react-auth/smart-wallets';
import { useAccount, useBalance, useChainId } from 'wagmi';
import { parseEther, formatEther, encodeFunctionData } from 'viem';
import { retryWithBackoff, isRateLimitError } from '../utils/retryHelper';

export interface SmartWalletInfo {
  address: string;
  isDeployed: boolean;
  balance: string;
  owners: string[];
  threshold: number;
  nonce: number;
}

export function useSmartWallet() {
  const { user } = usePrivy();
  const { client: smartWalletClient } = useSmartWallets();
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const [smartWalletInfo, setSmartWalletInfo] =
    useState<SmartWalletInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Get the smart wallet from user's linked accounts
  const smartWallet = user?.linkedAccounts?.find(
    (account) => account.type === 'smart_wallet'
  );

  // Get balance for the smart wallet
  const { data: balance, refetch: refetchBalance } = useBalance({
    address: smartWallet?.address as `0x${string}`,
    chainId: chainId,
  });

  // Load smart wallet information
  const loadSmartWalletInfo = useCallback(async () => {
    if (!smartWallet?.address) {
      setSmartWalletInfo(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const info: SmartWalletInfo = {
        address: smartWallet.address,
        isDeployed: true, // Privy smart wallets are deployed automatically
        balance: balance ? formatEther(balance.value) : '0',
        owners: [smartWallet.address], // Single owner for now
        threshold: 1,
        nonce: 0,
      };

      setSmartWalletInfo(info);
    } catch (err) {
      console.error('Failed to load smart wallet info:', err);
      setError(
        err instanceof Error ? err.message : 'Failed to load smart wallet info'
      );
    } finally {
      setIsLoading(false);
    }
  }, [smartWallet?.address, balance]);

  // Auto-load smart wallet info when wallet changes
  useEffect(() => {
    loadSmartWalletInfo();
  }, [loadSmartWalletInfo]);

  // Send native token (ETH on Sepolia, XDAI on Gnosis)
  const sendNativeToken = useCallback(
    async (
      to: string,
      amount: string,
      onSuccess?: (txHash: string) => void,
      onError?: (error: string) => void
    ) => {
      if (!smartWalletClient) {
        const errorMsg = 'No smart wallet client available';
        onError?.(errorMsg);
        throw new Error(errorMsg);
      }

      try {
        console.log('🚀 Sending native token transaction...');
        const amountInWei = parseEther(amount);

        // Use retry logic with exponential backoff for rate limiting
        const txHash = await retryWithBackoff(
          async () => {
            const timeoutPromise = new Promise((_, reject) => {
              setTimeout(
                () => reject(new Error('Transaction timeout after 60 seconds')),
                60000
              );
            });

            const txPromise = smartWalletClient.sendTransaction(
              {
                to: to as `0x${string}`,
                value: amountInWei,
              },
              {
                uiOptions: {
                  showWalletUIs: false,
                },
              }
            );

            return (await Promise.race([txPromise, timeoutPromise])) as string;
          },
          {
            maxAttempts: 3,
            baseDelay: 2000, // Start with 2 seconds
            maxDelay: 15000, // Max 15 seconds
          }
        );

        console.log('✅ Transaction submitted:', txHash);
        onSuccess?.(txHash);
        return txHash;
      } catch (err) {
        console.error('❌ Transaction failed:', err);
        let errorMsg =
          err instanceof Error ? err.message : 'Transaction failed';

        // Provide user-friendly message for rate limiting
        if (err instanceof Error && isRateLimitError(err)) {
          errorMsg =
            'Rate limit exceeded. Please try again in a few minutes or switch to a different network.';
        }

        onError?.(errorMsg);
        throw err;
      }
    },
    [smartWalletClient]
  );

  // Send ERC20 token
  const sendERC20Token = useCallback(
    async (
      tokenAddress: string,
      to: string,
      amount: string,
      onSuccess?: (txHash: string) => void,
      onError?: (error: string) => void
    ) => {
      if (!smartWalletClient) {
        const errorMsg = 'No smart wallet client available';
        onError?.(errorMsg);
        throw new Error(errorMsg);
      }

      try {
        console.log('🚀 Sending ERC20 token transaction...');

        // Use encodeFunctionData for proper ERC20 transfer encoding
        const data = encodeFunctionData({
          abi: [
            {
              name: 'transfer',
              type: 'function',
              inputs: [
                { name: 'to', type: 'address' },
                { name: 'amount', type: 'uint256' },
              ],
              outputs: [{ name: '', type: 'bool' }],
            },
          ],
          functionName: 'transfer',
          args: [to as `0x${string}`, parseEther(amount)],
        });

        // Use retry logic with exponential backoff for rate limiting
        const txHash = await retryWithBackoff(
          async () => {
            const timeoutPromise = new Promise((_, reject) => {
              setTimeout(
                () => reject(new Error('Transaction timeout after 60 seconds')),
                60000
              );
            });

            const txPromise = smartWalletClient.sendTransaction(
              {
                to: tokenAddress as `0x${string}`,
                data,
              },
              {
                uiOptions: {
                  showWalletUIs: false,
                },
              }
            );

            return (await Promise.race([txPromise, timeoutPromise])) as string;
          },
          {
            maxAttempts: 3,
            baseDelay: 2000,
            maxDelay: 15000,
          }
        );

        console.log('✅ ERC20 transaction submitted:', txHash);
        onSuccess?.(txHash);
        return txHash;
      } catch (err) {
        console.error('❌ ERC20 transaction failed:', err);
        let errorMsg =
          err instanceof Error ? err.message : 'ERC20 transfer failed';

        // Provide user-friendly message for rate limiting
        if (err instanceof Error && isRateLimitError(err)) {
          errorMsg =
            'Rate limit exceeded. Please try again in a few minutes or switch to a different network.';
        }

        onError?.(errorMsg);
        throw err;
      }
    },
    [smartWalletClient]
  );

  // Batch multiple transactions
  const sendBatchTransactions = useCallback(
    async (
      transactions: Array<{
        to: string;
        value?: string;
        data?: string;
      }>,
      onSuccess?: (txHash: string) => void,
      onError?: (error: string) => void
    ) => {
      if (!smartWalletClient) {
        const errorMsg = 'No smart wallet client available';
        onError?.(errorMsg);
        throw new Error(errorMsg);
      }

      try {
        console.log('🚀 Sending batch transactions...');

        // Use Privy's batch transaction support
        const calls = transactions.map((tx) => ({
          to: tx.to as `0x${string}`,
          value: tx.value ? parseEther(tx.value) : BigInt(0),
          data: (tx.data || '0x') as `0x${string}`,
        }));

        // Add timeout handling
        const timeoutPromise = new Promise((_, reject) => {
          setTimeout(
            () =>
              reject(new Error('Batch transaction timeout after 60 seconds')),
            60000
          );
        });

        const txPromise = smartWalletClient.sendTransaction(
          {
            calls: calls,
          },
          {
            uiOptions: {
              showWalletUIs: false,
            },
          }
        );

        const txHash = (await Promise.race([
          txPromise,
          timeoutPromise,
        ])) as string;

        console.log('✅ Batch transaction submitted:', txHash);
        onSuccess?.(txHash);
        return txHash;
      } catch (err) {
        console.error('❌ Batch transaction failed:', err);
        const errorMsg =
          err instanceof Error ? err.message : 'Batch transaction failed';
        onError?.(errorMsg);
        throw err;
      }
    },
    [smartWalletClient]
  );

  // Refresh smart wallet info
  const refresh = useCallback(() => {
    loadSmartWalletInfo();
    refetchBalance();
  }, [loadSmartWalletInfo, refetchBalance]);

  return {
    smartWallet,
    smartWalletClient,
    smartWalletInfo,
    isLoading,
    error,
    sendNativeToken,
    sendERC20Token,
    sendBatchTransactions,
    refresh,
    balance: balance ? formatEther(balance.value) : '0',
    isConnected: isConnected && !!smartWallet,
  };
}
