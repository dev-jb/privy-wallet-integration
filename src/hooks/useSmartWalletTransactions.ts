import { useCallback, useState } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useSmartWallet } from './useSmartWallet';

export interface TransactionRequest {
  to: string;
  value?: string;
  data?: string;
  description?: string;
}

export interface BatchTransactionRequest {
  transactions: TransactionRequest[];
  description?: string;
}

export function useSmartWalletTransactions() {
  const { signTypedData } = usePrivy();
  const {
    smartWallet,
    sendNativeToken,
    sendERC20Token,
    sendBatchTransactions,
  } = useSmartWallet();

  const [isExecuting, setIsExecuting] = useState(false);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Execute a single transaction
  const executeTransaction = useCallback(
    async (
      request: TransactionRequest,
      onSuccess?: (txHash: string) => void,
      onError?: (error: string) => void
    ) => {
      if (!smartWallet?.address) {
        const errorMsg = 'No smart wallet available';
        setError(errorMsg);
        onError?.(errorMsg);
        return;
      }

      setIsExecuting(true);
      setError(null);

      try {
        let txHash: string;

        if (request.data && request.data !== '0x') {
          // Custom transaction with data
          txHash = await sendNativeToken(
            request.to,
            request.value || '0',
            (hash) => {
              setLastTxHash(hash);
              onSuccess?.(hash);
            },
            (err) => {
              setError(err);
              onError?.(err);
            }
          );
        } else if (request.value && parseFloat(request.value) > 0) {
          // Native token transfer
          txHash = await sendNativeToken(
            request.to,
            request.value,
            (hash) => {
              setLastTxHash(hash);
              onSuccess?.(hash);
            },
            (err) => {
              setError(err);
              onError?.(err);
            }
          );
        } else {
          throw new Error('Invalid transaction: no value or data provided');
        }

        return txHash;
      } catch (err) {
        const errorMsg =
          err instanceof Error ? err.message : 'Transaction failed';
        setError(errorMsg);
        onError?.(errorMsg);
        throw err;
      } finally {
        setIsExecuting(false);
      }
    },
    [smartWallet?.address, sendNativeToken]
  );

  // Execute batch transactions
  const executeBatchTransactions = useCallback(
    async (
      request: BatchTransactionRequest,
      onSuccess?: (txHash: string) => void,
      onError?: (error: string) => void
    ) => {
      if (!smartWallet?.address) {
        const errorMsg = 'No smart wallet available';
        setError(errorMsg);
        onError?.(errorMsg);
        return;
      }

      if (request.transactions.length === 0) {
        const errorMsg = 'No transactions provided';
        setError(errorMsg);
        onError?.(errorMsg);
        return;
      }

      setIsExecuting(true);
      setError(null);

      try {
        const transactions = request.transactions.map((tx) => ({
          to: tx.to,
          value: tx.value || '0',
          data: tx.data || '0x',
        }));

        const txHash = await sendBatchTransactions(
          transactions,
          (hash) => {
            setLastTxHash(hash);
            onSuccess?.(hash);
          },
          (err) => {
            setError(err);
            onError?.(err);
          }
        );

        return txHash;
      } catch (err) {
        const errorMsg =
          err instanceof Error ? err.message : 'Batch transaction failed';
        setError(errorMsg);
        onError?.(errorMsg);
        throw err;
      } finally {
        setIsExecuting(false);
      }
    },
    [smartWallet?.address, sendBatchTransactions]
  );

  // Execute ERC20 transfer
  const executeERC20Transfer = useCallback(
    async (
      tokenAddress: string,
      to: string,
      amount: string,
      onSuccess?: (txHash: string) => void,
      onError?: (error: string) => void
    ) => {
      if (!smartWallet?.address) {
        const errorMsg = 'No smart wallet available';
        setError(errorMsg);
        onError?.(errorMsg);
        return;
      }

      setIsExecuting(true);
      setError(null);

      try {
        const txHash = await sendERC20Token(
          tokenAddress,
          to,
          amount,
          (hash) => {
            setLastTxHash(hash);
            onSuccess?.(hash);
          },
          (err) => {
            setError(err);
            onError?.(err);
          }
        );

        return txHash;
      } catch (err) {
        const errorMsg =
          err instanceof Error ? err.message : 'ERC20 transfer failed';
        setError(errorMsg);
        onError?.(errorMsg);
        throw err;
      } finally {
        setIsExecuting(false);
      }
    },
    [smartWallet?.address, sendERC20Token]
  );

  // Clear error state
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  // Clear last transaction hash
  const clearLastTxHash = useCallback(() => {
    setLastTxHash(null);
  }, []);

  return {
    executeTransaction,
    executeBatchTransactions,
    executeERC20Transfer,
    isExecuting,
    lastTxHash,
    error,
    clearError,
    clearLastTxHash,
  };
}
