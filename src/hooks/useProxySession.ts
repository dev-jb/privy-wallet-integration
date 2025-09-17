import { useState, useEffect, useCallback } from 'react';
import { usePrivy, useWallets } from '@privy-io/react-auth';
import { useEIP712Signing } from './useEIP712Signing';

const PROXY_WALLET_KEY = 'privy_proxy_wallet';

export function useProxySession() {
  const { authenticated, ready } = usePrivy();
  const { wallets } = useWallets();
  const { createProxyWithSignature } = useEIP712Signing();
  const [proxyAddress, setProxyAddress] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check if wallet is ready and available
  const isWalletReady = ready && authenticated && wallets.length > 0;
  const primaryWallet = wallets[0];

  // Debug logging
  useEffect(() => {
    console.log('useProxySession debug:', {
      ready,
      authenticated,
      walletsLength: wallets.length,
      isWalletReady,
      primaryWallet: primaryWallet?.address,
      proxyAddress,
    });
  }, [
    ready,
    authenticated,
    wallets.length,
    isWalletReady,
    primaryWallet?.address,
    proxyAddress,
  ]);

  // Load proxy wallet from session storage on mount
  useEffect(() => {
    if (isWalletReady && primaryWallet?.address) {
      const storageKey = `${PROXY_WALLET_KEY}_${primaryWallet.address}`;
      const storedProxy = sessionStorage.getItem(storageKey);
      console.log('Loading proxy from session storage:', {
        storageKey,
        storedProxy,
        walletAddress: primaryWallet.address,
      });
      if (storedProxy) {
        setProxyAddress(storedProxy);
        console.log('✅ Proxy wallet loaded from session:', storedProxy);
      } else {
        console.log('❌ No proxy wallet found in session storage');
      }
    }
  }, [isWalletReady, primaryWallet?.address]);

  // Save proxy wallet to session storage
  const saveProxyToSession = useCallback(
    (address: string) => {
      if (primaryWallet?.address) {
        const storageKey = `${PROXY_WALLET_KEY}_${primaryWallet.address}`;
        sessionStorage.setItem(storageKey, address);
        setProxyAddress(address);
        console.log('💾 Proxy wallet saved to session storage:', {
          storageKey,
          address,
          walletAddress: primaryWallet.address,
        });
      }
    },
    [primaryWallet?.address]
  );

  // Clear proxy wallet from session storage
  const clearProxyFromSession = useCallback(() => {
    if (primaryWallet?.address) {
      sessionStorage.removeItem(`${PROXY_WALLET_KEY}_${primaryWallet.address}`);
      setProxyAddress(null);
    }
  }, [primaryWallet?.address]);

  // Check if proxy wallet exists in session storage
  const checkExistingProxy = useCallback(() => {
    if (!primaryWallet?.address) return null;

    const storageKey = `${PROXY_WALLET_KEY}_${primaryWallet.address}`;
    const existingProxy = sessionStorage.getItem(storageKey);
    console.log('Checking existing proxy:', {
      storageKey,
      existingProxy,
      currentProxyAddress: proxyAddress,
    });
    return existingProxy;
  }, [primaryWallet?.address, proxyAddress]);

  // Create proxy wallet if none exists
  const createProxyIfNeeded = useCallback(async () => {
    if (!isWalletReady || !primaryWallet?.address) {
      console.log('❌ Cannot create proxy: wallet not ready or no address');
      return proxyAddress;
    }

    // Check if we already have a proxy address
    if (proxyAddress) {
      console.log('✅ Proxy wallet already exists in state:', proxyAddress);
      return proxyAddress;
    }

    // Check if there's an existing proxy in session storage
    const existingProxy = checkExistingProxy();
    if (existingProxy) {
      console.log('✅ Found existing proxy in session storage:', existingProxy);
      setProxyAddress(existingProxy);
      return existingProxy;
    }

    console.log('🚀 Creating new proxy wallet...');
    setIsLoading(true);
    setError(null);

    try {
      console.log('Creating proxy wallet with:', {
        address: primaryWallet.address,
        walletType: primaryWallet.walletClientType,
      });

      const result = await createProxyWithSignature(
        primaryWallet.address,
        '0x0000000000000000000000000000000000000000', // verifyingContract placeholder
        primaryWallet
      );

      if (result.success) {
        console.log(
          '✅ Proxy wallet created successfully:',
          result.proxyAddress
        );
        saveProxyToSession(result.proxyAddress);
        return result.proxyAddress;
      } else {
        throw new Error('Failed to create proxy wallet');
      }
    } catch (err) {
      console.error('❌ Error creating proxy wallet:', err);
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      setError(`Failed to create proxy wallet: ${errorMessage}`);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [
    isWalletReady,
    primaryWallet,
    proxyAddress,
    createProxyWithSignature,
    saveProxyToSession,
    checkExistingProxy,
  ]);

  // Auto-create proxy on login if none exists
  useEffect(() => {
    console.log('Auto-create check:', {
      isWalletReady,
      proxyAddress,
      isLoading,
      primaryWalletAddress: primaryWallet?.address,
    });

    if (
      isWalletReady &&
      !proxyAddress &&
      !isLoading &&
      primaryWallet?.address
    ) {
      console.log('🚀 Auto-creating proxy wallet...');
      createProxyIfNeeded();
    } else if (proxyAddress) {
      console.log('✅ Proxy wallet already exists:', proxyAddress);
    }
  }, [
    isWalletReady,
    proxyAddress,
    isLoading,
    createProxyIfNeeded,
    primaryWallet?.address,
  ]);

  // Clear proxy when user logs out
  useEffect(() => {
    if (!authenticated) {
      clearProxyFromSession();
    }
  }, [authenticated, clearProxyFromSession]);

  // Function to manually refresh proxy wallet status
  const refreshProxyStatus = useCallback(() => {
    console.log('🔄 Refreshing proxy wallet status...');
    const existingProxy = checkExistingProxy();
    if (existingProxy && existingProxy !== proxyAddress) {
      console.log('🔄 Found different proxy in storage, updating state');
      setProxyAddress(existingProxy);
    } else if (!existingProxy && proxyAddress) {
      console.log('🔄 No proxy in storage but state has one, clearing state');
      setProxyAddress(null);
    }
  }, [checkExistingProxy, proxyAddress]);

  return {
    proxyAddress,
    isLoading,
    error,
    createProxyIfNeeded,
    clearProxyFromSession,
    refreshProxyStatus,
  };
}
