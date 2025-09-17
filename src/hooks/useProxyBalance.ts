import { useState, useEffect } from 'react';
import { useBalance, useReadContract } from 'wagmi';
import { usePrivy } from '@privy-io/react-auth';
import { formatUnits } from 'viem';

export function useProxyBalance(proxyAddress: string | null) {
  const [error, setError] = useState<string | null>(null);
  const { ready } = usePrivy();

  // Get native token balance using wagmi
  const { data: nativeBalance, isLoading: isNativeLoading } = useBalance({
    address: proxyAddress as `0x${string}`,
    query: {
      enabled: ready && !!proxyAddress,
    },
  });

  // Get token address from environment
  const tokenAddress = process.env.REACT_APP_ERC20_TOKEN_ADDRESS;

  // Get ERC20 token balance using direct contract call
  const {
    data: tokenBalanceData,
    isLoading: isTokenLoading,
    error: tokenBalanceError,
    refetch: refetchTokenBalance,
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
    args: proxyAddress ? [proxyAddress as `0x${string}`] : undefined,
    query: {
      enabled: ready && !!proxyAddress && !!tokenAddress,
    },
  });

  // Get token decimals for proper formatting
  const { data: decimals } = useReadContract({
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
      enabled: ready && !!tokenAddress,
    },
  });

  // Format the token balance (fallback to 18 decimals if not available)
  const formattedTokenBalance = tokenBalanceData
    ? formatUnits(tokenBalanceData, decimals || 18)
    : '0';

  // Set error if token address is not configured or contract call fails
  useEffect(() => {
    if (!tokenAddress) {
      setError('ERC20 token address not configured');
    } else if (tokenBalanceError) {
      setError(`Failed to fetch token balance: ${tokenBalanceError.message}`);
    } else {
      setError(null);
    }
  }, [tokenAddress, tokenBalanceError]);

  return {
    balance: formattedTokenBalance,
    nativeBalance: nativeBalance?.formatted || '0',
    isLoading: isNativeLoading || isTokenLoading,
    error,
    refetch: refetchTokenBalance,
  };
}
