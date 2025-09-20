import { useState, useCallback } from 'react';

export interface TransactionStatus {
  isLoading: boolean;
  isSuccess: boolean;
  isError: boolean;
  error: string | null;
  txHash: string | null;
}

export function useTransactionStatus() {
  const [status, setStatus] = useState<TransactionStatus>({
    isLoading: false,
    isSuccess: false,
    isError: false,
    error: null,
    txHash: null,
  });

  const reset = useCallback(() => {
    setStatus({
      isLoading: false,
      isSuccess: false,
      isError: false,
      error: null,
      txHash: null,
    });
  }, []);

  const setLoading = useCallback(() => {
    setStatus((prev) => ({
      ...prev,
      isLoading: true,
      isSuccess: false,
      isError: false,
      error: null,
    }));
  }, []);

  const setSuccess = useCallback((txHash: string) => {
    setStatus({
      isLoading: false,
      isSuccess: true,
      isError: false,
      error: null,
      txHash,
    });
  }, []);

  const setError = useCallback((error: string) => {
    setStatus({
      isLoading: false,
      isSuccess: false,
      isError: true,
      error,
      txHash: null,
    });
  }, []);

  const executeTransaction = useCallback(
    async (transactionFn: () => Promise<string>) => {
      try {
        setLoading();
        const txHash = await transactionFn();
        setSuccess(txHash);
        return txHash;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Transaction failed';
        setError(errorMessage);
        throw err;
      }
    },
    [setLoading, setSuccess, setError]
  );

  return {
    ...status,
    reset,
    setLoading,
    setSuccess,
    setError,
    executeTransaction,
  };
}

