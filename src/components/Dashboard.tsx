import React, { useState, useEffect, useCallback } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useWallets } from '@privy-io/react-auth';
import { useSendTransaction } from '@privy-io/react-auth';
import { useCreateWallet } from '@privy-io/react-auth';
import { useSwitchChain, useChainId, useAccount, useBalance } from 'wagmi';
import { useSetActiveWallet } from '@privy-io/wagmi';

export function Dashboard() {
  const { user, logout } = usePrivy();
  const { wallets } = useWallets();
  const { sendTransaction } = useSendTransaction();
  const { createWallet } = useCreateWallet();
  const { switchChain } = useSwitchChain();
  const chainId = useChainId();
  const { connector } = useAccount();
  const { setActiveWallet } = useSetActiveWallet();

  // State for send token modal
  const [showSendModal, setShowSendModal] = useState(false);
  const [recipientAddress, setRecipientAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [selectedWalletIndex, setSelectedWalletIndex] = useState(0);
  const [lastSelectedWalletIndex, setLastSelectedWalletIndex] = useState(0);

  // Debug selectedWalletIndex changes
  useEffect(() => {
    console.log('selectedWalletIndex changed to:', selectedWalletIndex);
    console.log(
      'Available wallets:',
      wallets.map((w, i) => ({ index: i, address: w.address }))
    );
  }, [selectedWalletIndex, wallets]);

  // Ensure selectedWalletIndex is valid when wallets change
  useEffect(() => {
    if (wallets.length > 0 && selectedWalletIndex >= wallets.length) {
      console.log('selectedWalletIndex out of bounds, resetting to 0');
      setSelectedWalletIndex(0);
    }
  }, [wallets, selectedWalletIndex]);

  // Restore last selected wallet when modal opens
  useEffect(() => {
    if (showSendModal && wallets.length > 0) {
      console.log(
        'Modal opened, restoring last selected wallet index:',
        lastSelectedWalletIndex
      );
      if (lastSelectedWalletIndex < wallets.length) {
        setSelectedWalletIndex(lastSelectedWalletIndex);
      }
    }
  }, [showSendModal, wallets, lastSelectedWalletIndex]);
  const [isSending, setIsSending] = useState(false);
  const [txHash, setTxHash] = useState('');
  const [isSwitchingNetwork, setIsSwitchingNetwork] = useState(false);

  // State for smart wallet creation
  const [isCreatingWallet, setIsCreatingWallet] = useState(false);
  const [walletCreationError, setWalletCreationError] = useState('');

  const formatAddress = (address: string) => {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    // You could add a toast notification here
  };

  // Component to display wallet balance
  const WalletBalance = ({ address }: { address: string }) => {
    const supportedChains = [998, 11155111]; // Hyperliquid Testnet, Sepolia
    const isSupportedChain = chainId && supportedChains.includes(chainId);

    console.log('WalletBalance - Current chainId:', chainId);
    console.log('WalletBalance - Address:', address);
    console.log('WalletBalance - Is supported chain:', isSupportedChain);

    const {
      data: balance,
      isLoading,
      refetch,
    } = useBalance({
      address: isSupportedChain ? (address as `0x${string}`) : undefined,
      chainId: chainId || 998, // Use current chain or default to Hyperliquid Testnet
    });

    console.log('WalletBalance - Balance data:', balance);
    console.log('WalletBalance - Is loading:', isLoading);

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

    const networkInfo = getNetworkInfo(chainId || 998);

    return (
      <div className="wallet-balance">
        <span className="balance-label">Balance:</span>
        <span className="balance-value">
          {!isSupportedChain ? (
            <span className="network-warning">Switch to supported testnet</span>
          ) : isLoading ? (
            <span className="loading">Loading...</span>
          ) : (
            `${formatBalance(balance?.value, balance?.decimals || 18)} ${
              balance?.symbol || networkInfo.symbol
            }`
          )}
        </span>
        <button
          onClick={() => refetch()}
          className="refresh-balance-button"
          title="Refresh balance"
          disabled={isLoading || !isSupportedChain}
        >
          🔄
        </button>
      </div>
    );
  };

  const switchToNetwork = useCallback(
    async (targetChainId: number) => {
      setIsSwitchingNetwork(true);
      try {
        console.log(`Switching to chain ID: ${targetChainId}`);
        await switchChain({ chainId: targetChainId });
      } catch (error) {
        console.error(`Failed to switch to chain ${targetChainId}:`, error);

        // If switching fails, try to add the network first
        try {
          if (connector && 'addChain' in connector) {
            const networkConfig = getNetworkConfig(targetChainId);
            await (connector as any).addChain(networkConfig);
            // Then try to switch again
            await switchChain({ chainId: targetChainId });
          }
        } catch (addError) {
          console.error(`Failed to add network ${targetChainId}:`, addError);
        }
      } finally {
        setIsSwitchingNetwork(false);
      }
    },
    [switchChain, connector]
  );

  const getNetworkConfig = (chainId: number) => {
    switch (chainId) {
      case 998:
        return {
          chainId: 998,
          name: 'Hyperliquid Testnet',
          nativeCurrency: {
            name: 'HYPE',
            symbol: 'HYPE',
            decimals: 18,
          },
          rpcUrls: {
            default: { http: ['https://rpc.hyperliquid-testnet.xyz/evm'] },
          },
          blockExplorers: {
            default: {
              name: 'Hyperliquid Testnet Explorer',
              url: 'https://explorer.hyperliquid-testnet.xyz',
            },
          },
        };
      case 11155111:
        return {
          chainId: 11155111,
          name: 'Sepolia Testnet',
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
              name: 'Sepolia Etherscan',
              url: 'https://sepolia.etherscan.io',
            },
          },
        };
      default:
        throw new Error(`Unsupported chain ID: ${chainId}`);
    }
  };

  const getNetworkName = (chainId: number) => {
    switch (chainId) {
      case 999:
        return 'Hyperliquid';
      case 998:
        return 'Hyperliquid Testnet';
      case 11155111:
        return 'Sepolia Testnet';
      case 1:
        return 'Ethereum';
      default:
        return `Chain ${chainId}`;
    }
  };

  const getNetworkInfo = (chainId: number) => {
    switch (chainId) {
      case 998:
        return {
          name: 'Hyperliquid Testnet',
          symbol: 'HYPE',
          color: '#28a745',
          explorer: 'https://explorer.hyperliquid-testnet.xyz',
          faucet: 'https://faucet.hyperliquid-testnet.xyz/',
        };
      case 11155111:
        return {
          name: 'Sepolia Testnet',
          symbol: 'ETH',
          color: '#007bff',
          explorer: 'https://sepolia.etherscan.io',
          faucet: 'https://sepoliafaucet.com/',
        };
      case 999:
        return {
          name: 'Hyperliquid',
          symbol: 'HYPE',
          color: '#28a745',
          explorer: 'https://explorer.hyperliquid.xyz',
          faucet: null,
        };
      case 1:
        return {
          name: 'Ethereum',
          symbol: 'ETH',
          color: '#627eea',
          explorer: 'https://etherscan.io',
          faucet: null,
        };
      default:
        return {
          name: `Chain ${chainId}`,
          symbol: 'ETH',
          color: '#6c757d',
          explorer: null,
          faucet: null,
        };
    }
  };

  // Auto-switch to a supported testnet when component mounts
  useEffect(() => {
    const autoSwitchToTestnet = async () => {
      const supportedTestnets = [998, 11155111]; // Hyperliquid Testnet, Sepolia
      if (chainId && !supportedTestnets.includes(chainId)) {
        setIsSwitchingNetwork(true);
        try {
          console.log('Auto-switching to supported testnet...');
          console.log('Current chainId:', chainId);
          console.log('Target chainId: 998 (Hyperliquid Testnet)');
          await switchChain({ chainId: 998 });
        } catch (error) {
          console.error('Failed to auto-switch to testnet:', error);
        } finally {
          setIsSwitchingNetwork(false);
        }
      } else if (supportedTestnets.includes(chainId)) {
        const networkInfo = getNetworkInfo(chainId);
        console.log(`✅ Already on ${networkInfo.name} (Chain ID: ${chainId})`);
      }
    };

    // Try multiple times with increasing delays to ensure the switch happens
    const timers = [
      setTimeout(autoSwitchToTestnet, 500),
      setTimeout(autoSwitchToTestnet, 1500),
      setTimeout(autoSwitchToTestnet, 3000),
    ];

    return () => {
      timers.forEach((timer) => clearTimeout(timer));
    };
  }, [chainId, switchChain]);

  // Additional effect to force network switch whenever chainId changes
  useEffect(() => {
    const supportedTestnets = [998, 11155111]; // Hyperliquid Testnet, Sepolia
    if (chainId && !supportedTestnets.includes(chainId)) {
      console.log(
        `Current chain ID: ${chainId}, forcing switch to supported testnet...`
      );
      switchToNetwork(998); // Default to Hyperliquid Testnet
    }
  }, [chainId, switchToNetwork]);

  const handleSendToken = async () => {
    if (!recipientAddress || !amount || !wallets[selectedWalletIndex]) return;

    setIsSending(true);
    try {
      const supportedTestnets = [998, 11155111]; // Hyperliquid Testnet, Sepolia

      // Debug wallet selection
      console.log('=== WALLET SELECTION DEBUG ===');
      console.log('Selected wallet index:', selectedWalletIndex);
      console.log('Total wallets available:', wallets.length);
      console.log(
        'All wallets:',
        wallets.map((w, i) => ({
          index: i,
          address: w.address,
          type: w.walletClientType,
        }))
      );

      // Ensure we're on a supported testnet before sending
      if (!chainId || !supportedTestnets.includes(chainId)) {
        console.log('Switching to supported testnet before transaction...');
        await switchChain({ chainId: 998 }); // Default to Hyperliquid Testnet
        // Wait a moment for the network switch to complete
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      // Ensure the selected wallet is on the same network as the current chainId
      const selectedWallet = wallets[selectedWalletIndex];
      console.log('Using wallet for transaction:', {
        index: selectedWalletIndex,
        address: selectedWallet.address,
        type: selectedWallet.walletClientType,
        chainId: selectedWallet.chainId,
      });
      const walletChainId = parseInt(selectedWallet.chainId);
      if (walletChainId !== chainId) {
        console.log(
          `Wallet is on chain ${walletChainId}, but we need chain ${chainId}`
        );
        console.log('Switching wallet to the correct network...');

        // Switch the wallet to the current network
        try {
          await switchChain({ chainId: chainId! });
          // Wait for the switch to complete
          await new Promise((resolve) => setTimeout(resolve, 2000));
          console.log('Wallet network switch completed');
        } catch (switchError) {
          console.error('Failed to switch wallet network:', switchError);
          throw new Error(
            `Failed to switch wallet to network ${chainId}. Please try switching networks manually.`
          );
        }
      }

      // Get current network info for proper token handling
      const currentNetworkInfo = getNetworkInfo(chainId || 998);
      console.log(
        `Sending ${currentNetworkInfo.symbol} on ${currentNetworkInfo.name}`
      );
      console.log('Current chainId before transaction:', chainId);
      console.log('Selected wallet chainId:', walletChainId);

      // Convert amount to wei (both HYPE and ETH have 18 decimals)
      const amountInWei = (parseFloat(amount) * Math.pow(10, 18)).toString();

      console.log(
        `Sending from wallet: ${selectedWallet.address} (${selectedWallet.walletClientType})`
      );

      // Prepare transaction parameters based on network
      const txParams: any = {
        to: recipientAddress,
        value: amountInWei,
        data: '0x', // Empty data for simple token transfer
        chainId: chainId, // Explicitly set the chain ID
      };

      // Add network-specific gas parameters
      if (chainId === 998) {
        // Hyperliquid Testnet - use native token for gas
        txParams.gasPrice = '0';
      }
      // For Sepolia and other networks, let the wallet handle gas estimation

      console.log('Transaction parameters:', txParams);
      console.log('Current chain ID:', chainId);
      console.log('Wallet chain ID:', walletChainId);

      // Check if paymaster is configured for current network
      const paymasterUrl =
        chainId === 11155111
          ? process.env.REACT_APP_SEPOLIA_PAYMASTER_URL
          : process.env.REACT_APP_HYPERLIQUID_PAYMASTER_URL;

      console.log('Paymaster URL for current network:', paymasterUrl);
      console.log('Is paymaster configured:', !!paymasterUrl);

      // Additional debugging for smart wallet and paymaster
      console.log('Selected wallet details:', {
        address: selectedWallet.address,
        walletClientType: selectedWallet.walletClientType,
        chainId: selectedWallet.chainId,
        isSmartWallet: selectedWallet.walletClientType === 'privy',
      });

      // Check if this is a smart wallet (required for paymaster)
      if (selectedWallet.walletClientType !== 'privy') {
        console.warn(
          '⚠️ Paymaster only works with smart wallets (privy type), not external wallets'
        );
        console.warn('Current wallet type:', selectedWallet.walletClientType);
      } else {
        console.log('✅ Using smart wallet - paymaster should be available');
      }

      // Debug paymaster configuration
      console.log('Paymaster configuration check:', {
        paymasterUrl,
        isConfigured: !!paymasterUrl,
        network: chainId === 11155111 ? 'Sepolia' : 'Hyperliquid',
        walletType: selectedWallet.walletClientType,
      });

      // IMPORTANT: Ensure we're using the selected wallet for the transaction
      // Privy's sendTransaction uses the active wallet, so we need to make sure
      // the selected wallet is the active one
      console.log(
        'About to send transaction with wallet:',
        selectedWallet.address
      );
      console.log('Transaction will be sent from:', selectedWallet.address);

      // Switch to the selected wallet before sending the transaction
      try {
        console.log('Switching to selected wallet...');
        await setActiveWallet(selectedWallet);
        console.log('Successfully switched to selected wallet');

        // Wait a moment for the wallet switch to complete
        await new Promise((resolve) => setTimeout(resolve, 500));
      } catch (walletSwitchError) {
        console.error(
          'Failed to switch to selected wallet:',
          walletSwitchError
        );
        // Continue with transaction even if wallet switch fails
        console.log('Continuing with current active wallet...');
      }

      const tx = await sendTransaction(txParams);

      setTxHash(tx.hash);
      setRecipientAddress('');
      setAmount('');
      setShowSendModal(false);
    } catch (error) {
      console.error('Send transaction failed:', error);
      alert('Transaction failed: ' + (error as Error).message);
    } finally {
      setIsSending(false);
    }
  };

  // Function to create a smart wallet
  const handleCreateSmartWallet = async () => {
    setIsCreatingWallet(true);
    setWalletCreationError('');

    try {
      console.log('Creating smart wallet...');

      // Create a new smart wallet
      const newWallet = await createWallet({
        createAdditional: true, // Create additional wallet
      });

      console.log('Smart wallet created:', newWallet);
      console.log('Wallet chainType:', newWallet.chainType);

      // Get current network info
      const currentNetworkInfo = getNetworkInfo(chainId || 998);
      console.log(`Smart wallet created on ${currentNetworkInfo.name}!`);

      alert(
        `Smart wallet created successfully on ${currentNetworkInfo.name}! ` +
          `You can now use it for gasless transactions and enhanced features.`
      );
    } catch (error) {
      console.error('Failed to create smart wallet:', error);
      setWalletCreationError((error as Error).message);
      alert('Failed to create smart wallet: ' + (error as Error).message);
    } finally {
      setIsCreatingWallet(false);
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
                chainId === 998
                  ? 'hyperliquid'
                  : chainId === 11155111
                  ? 'sepolia'
                  : 'other'
              }`}
            >
              {getNetworkName(chainId)} (ID: {chainId})
            </span>
            <div className="network-buttons">
              {chainId !== 998 && (
                <button
                  onClick={() => switchToNetwork(998)}
                  className="switch-network-button hyperliquid"
                  title="Switch to Hyperliquid Testnet"
                  disabled={isSwitchingNetwork}
                >
                  {isSwitchingNetwork ? 'Switching...' : 'HYPE Testnet'}
                </button>
              )}
              {chainId !== 11155111 && (
                <button
                  onClick={() => switchToNetwork(11155111)}
                  className="switch-network-button sepolia"
                  title="Switch to Sepolia Testnet"
                  disabled={isSwitchingNetwork}
                >
                  {isSwitchingNetwork ? 'Switching...' : 'Sepolia Testnet'}
                </button>
              )}
            </div>
            {isSwitchingNetwork && (
              <span className="switching-indicator">Switching network...</span>
            )}
          </div>
          <button onClick={logout} className="logout-button">
            Logout
          </button>
        </div>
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
                        ? 'Embedded Wallet'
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

        {/* Quick Actions */}
        <div className="info-card">
          <h2>Quick Actions</h2>
          <div className="actions-grid">
            <button className="action-button">View Transactions</button>
            <button
              className="action-button"
              onClick={() => {
                console.log(
                  'Opening send modal, current selectedWalletIndex:',
                  selectedWalletIndex
                );
                console.log(
                  'Available wallets:',
                  wallets.map((w, i) => ({ index: i, address: w.address }))
                );
                setShowSendModal(true);
              }}
              disabled={wallets.length === 0}
              title={
                wallets.length > 0
                  ? `Send from ${formatAddress(
                      wallets[selectedWalletIndex]?.address || ''
                    )}`
                  : 'No wallets available'
              }
            >
              Send {getNetworkInfo(chainId || 998).symbol}{' '}
              {wallets.length > 0 &&
                `(${formatAddress(
                  wallets[selectedWalletIndex]?.address || ''
                )})`}
            </button>
            <button className="action-button">Manage Wallets</button>
            <button className="action-button">Settings</button>
          </div>
        </div>

        {/* Smart Wallet Management */}
        <div className="info-card">
          <h2>Smart Wallet Management</h2>
          <div className="smart-wallet-section">
            <p className="smart-wallet-description">
              Create ERC-4337 compatible smart wallets with gas sponsorship
              support. Smart wallets work seamlessly on both Hyperliquid Testnet
              and Sepolia Testnet with enhanced features like gasless
              transactions and batch operations.
            </p>

            {/* Paymaster Status */}
            <div className="paymaster-status">
              <h3>Gas Sponsorship Status</h3>
              <div className="paymaster-info">
                <div className="paymaster-item">
                  <span className="network-name sepolia">Sepolia Testnet</span>
                  <span
                    className={`status ${
                      process.env.REACT_APP_SEPOLIA_PAYMASTER_URL
                        ? 'enabled'
                        : 'disabled'
                    }`}
                  >
                    {process.env.REACT_APP_SEPOLIA_PAYMASTER_URL
                      ? '✅ Enabled'
                      : '❌ Not Configured'}
                  </span>
                </div>
                <div className="paymaster-item">
                  <span className="network-name hyperliquid">
                    Hyperliquid Testnet
                  </span>
                  <span
                    className={`status ${
                      process.env.REACT_APP_HYPERLIQUID_PAYMASTER_URL
                        ? 'enabled'
                        : 'disabled'
                    }`}
                  >
                    {process.env.REACT_APP_HYPERLIQUID_PAYMASTER_URL
                      ? '✅ Enabled'
                      : '❌ Not Configured'}
                  </span>
                </div>
              </div>

              {/* Current Network Paymaster Status */}
              <div className="current-network-paymaster">
                <h4>Current Network: {getNetworkInfo(chainId || 998).name}</h4>
                <div className="paymaster-debug">
                  <p>
                    <strong>Paymaster URL:</strong>{' '}
                    {(() => {
                      const paymasterUrl =
                        chainId === 11155111
                          ? process.env.REACT_APP_SEPOLIA_PAYMASTER_URL
                          : process.env.REACT_APP_HYPERLIQUID_PAYMASTER_URL;
                      return paymasterUrl || 'Not configured';
                    })()}
                  </p>
                  <p>
                    <strong>Status:</strong>{' '}
                    {(() => {
                      const paymasterUrl =
                        chainId === 11155111
                          ? process.env.REACT_APP_SEPOLIA_PAYMASTER_URL
                          : process.env.REACT_APP_HYPERLIQUID_PAYMASTER_URL;
                      return paymasterUrl
                        ? '✅ Ready for gasless transactions'
                        : '❌ Will use native token for gas';
                    })()}
                  </p>
                </div>
              </div>
              {(!process.env.REACT_APP_SEPOLIA_PAYMASTER_URL ||
                !process.env.REACT_APP_HYPERLIQUID_PAYMASTER_URL) && (
                <div className="paymaster-setup">
                  <p>
                    <strong>To enable gas sponsorship:</strong>
                  </p>
                  <ol>
                    <li>
                      <strong>Get Paymaster URLs:</strong>
                      <ul>
                        <li>
                          <strong>Sepolia:</strong>{' '}
                          <a
                            href="https://pimlico.io"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Pimlico
                          </a>
                          ,{' '}
                          <a
                            href="https://biconomy.io"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Biconomy
                          </a>
                          , or{' '}
                          <a
                            href="https://stackup.sh"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Stackup
                          </a>
                        </li>
                        <li>
                          <strong>Hyperliquid:</strong> Check if paymaster
                          services support this network
                        </li>
                      </ul>
                    </li>
                    <li>
                      <strong>Configure in Privy Dashboard:</strong>
                      <ul>
                        <li>
                          Go to{' '}
                          <a
                            href="https://dashboard.privy.io"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            dashboard.privy.io
                          </a>
                        </li>
                        <li>Navigate to Smart Wallets section</li>
                        <li>Add paymaster URLs for each network</li>
                      </ul>
                    </li>
                    <li>
                      <strong>Add to .env file:</strong>
                      <ul>
                        <li>
                          <code>
                            REACT_APP_SEPOLIA_PAYMASTER_URL=your_paymaster_url
                          </code>
                        </li>
                        <li>
                          <code>
                            REACT_APP_HYPERLIQUID_PAYMASTER_URL=your_paymaster_url
                          </code>
                        </li>
                      </ul>
                    </li>
                  </ol>
                </div>
              )}

              {/* Troubleshooting Section */}
              <div className="paymaster-troubleshooting">
                <h4>🔧 Troubleshooting Paymaster Issues</h4>
                <div className="troubleshooting-steps">
                  <p>
                    <strong>If you're still seeing "Add funds" errors:</strong>
                  </p>
                  <ol>
                    <li>
                      <strong>Check Privy Dashboard:</strong> Ensure paymaster
                      URLs are configured in your Privy Dashboard Smart Wallets
                      section
                    </li>
                    <li>
                      <strong>Verify Environment Variables:</strong> Make sure
                      your <code>.env</code> file has the correct paymaster URLs
                    </li>
                    <li>
                      <strong>Restart Development Server:</strong> After adding
                      environment variables, restart your dev server
                    </li>
                    <li>
                      <strong>Check Paymaster Service:</strong> Ensure your
                      paymaster service (Pimlico, Biconomy, etc.) is active and
                      has sufficient funds
                    </li>
                    <li>
                      <strong>Smart Wallet Required:</strong> Paymaster only
                      works with smart wallets, not regular wallets
                    </li>
                    <li>
                      <strong>Network Match:</strong> Ensure the paymaster URL
                      matches the current network (Sepolia vs Hyperliquid)
                    </li>
                  </ol>
                  <div className="debug-info">
                    <p>
                      <strong>Debug Info:</strong>
                    </p>
                    <ul>
                      <li>
                        Current Network: {getNetworkInfo(chainId || 998).name}{' '}
                        (ID: {chainId})
                      </li>
                      <li>
                        Environment Variable:{' '}
                        {chainId === 11155111
                          ? 'REACT_APP_SEPOLIA_PAYMASTER_URL'
                          : 'REACT_APP_HYPERLIQUID_PAYMASTER_URL'}
                      </li>
                      <li>
                        Wallet Type:{' '}
                        {wallets[selectedWalletIndex]?.walletClientType ||
                          'Unknown'}
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
            <div className="smart-wallet-actions">
              <button
                onClick={handleCreateSmartWallet}
                disabled={isCreatingWallet}
                className="create-smart-wallet-button"
              >
                {isCreatingWallet
                  ? 'Creating Smart Wallet...'
                  : 'Create Smart Wallet'}
              </button>
              {walletCreationError && (
                <div className="error-message">
                  Error: {walletCreationError}
                </div>
              )}
            </div>
            <div className="smart-wallet-info">
              <h3>Smart Wallet Benefits:</h3>
              <ul>
                <li>✅ ERC-4337 compatible (works on both testnets)</li>
                <li>✅ Gas sponsorship support</li>
                <li>✅ Batch transaction capabilities</li>
                <li>✅ Enhanced security features</li>
                <li>
                  ✅ Multiple implementation options (Kernel, Safe,
                  LightAccount)
                </li>
              </ul>
            </div>
            <div className="network-support-info">
              <h3>Supported Networks:</h3>
              <div className="network-cards">
                <div className="network-card hyperliquid">
                  <h4>Hyperliquid Testnet</h4>
                  <p>Native HYPE token support</p>
                  <p>Chain ID: 998</p>
                </div>
                <div className="network-card sepolia">
                  <h4>Sepolia Testnet</h4>
                  <p>Ethereum testnet with ETH</p>
                  <p>Chain ID: 11155111</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Transaction Hash Display */}
        {txHash && (
          <div className="info-card">
            <h2>Latest Transaction</h2>
            <div className="tx-hash">
              <span className="label">Transaction Hash:</span>
              <div className="hash-container">
                <span className="value">{txHash}</span>
                <button
                  onClick={() => copyToClipboard(txHash)}
                  className="copy-button"
                  title="Copy transaction hash"
                >
                  📋
                </button>
              </div>
            </div>
            <a
              href={`${getNetworkInfo(chainId || 998).explorer}/tx/${txHash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="view-on-etherscan"
            >
              View on {getNetworkInfo(chainId || 998).name} Explorer ↗
            </a>
          </div>
        )}
      </div>

      {/* Send Token Modal */}
      {showSendModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h2>Send {getNetworkInfo(chainId || 998).symbol}</h2>
              <button
                className="close-button"
                onClick={() => setShowSendModal(false)}
              >
                ×
              </button>
            </div>
            <div className="modal-content">
              <div className="input-group">
                <label htmlFor="recipient">Recipient Address</label>
                <input
                  id="recipient"
                  type="text"
                  placeholder="0x..."
                  value={recipientAddress}
                  onChange={(e) => setRecipientAddress(e.target.value)}
                  className="modal-input"
                />
              </div>
              <div className="input-group">
                <label htmlFor="amount">
                  Amount ({getNetworkInfo(chainId || 998).symbol})
                </label>
                <input
                  id="amount"
                  type="number"
                  step="0.000001"
                  placeholder="0.1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="modal-input"
                />
              </div>
              <div className="input-group">
                <label htmlFor="wallet-select">From Wallet</label>
                <select
                  id="wallet-select"
                  value={selectedWalletIndex}
                  onChange={(e) => {
                    const newIndex = parseInt(e.target.value);
                    console.log('Wallet selection changed:', {
                      oldIndex: selectedWalletIndex,
                      newIndex: newIndex,
                      selectedWallet: wallets[newIndex]?.address,
                      walletType: wallets[newIndex]?.walletClientType,
                    });
                    setSelectedWalletIndex(newIndex);
                    setLastSelectedWalletIndex(newIndex);
                  }}
                  className="modal-input"
                >
                  {wallets.map((wallet, index) => (
                    <option key={index} value={index}>
                      {wallet.walletClientType === 'privy' ? '🔐' : '🦊'}{' '}
                      {formatAddress(wallet.address)} (
                      {wallet.walletClientType === 'privy'
                        ? 'Embedded'
                        : 'MetaMask'}
                      )
                    </option>
                  ))}
                </select>
                <div className="wallet-info-small">
                  <strong>Selected for transaction:</strong>{' '}
                  {wallets[selectedWalletIndex]?.address}
                  <br />
                  <span className="wallet-type-indicator">
                    Type:{' '}
                    {wallets[selectedWalletIndex]?.walletClientType === 'privy'
                      ? '🔐 Smart Wallet'
                      : '🦊 External Wallet'}
                  </span>
                  {selectedWalletIndex !== lastSelectedWalletIndex && (
                    <>
                      <br />
                      <span className="wallet-restore-indicator">
                        🔄 Restored from previous selection
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="gas-info">
                <h4>⚠️ Gas Requirements</h4>
                {(() => {
                  const networkInfo = getNetworkInfo(chainId || 998);
                  const selectedWallet = wallets[selectedWalletIndex];
                  const isSmartWallet =
                    selectedWallet?.walletClientType === 'privy';
                  const paymasterUrl =
                    chainId === 11155111
                      ? process.env.REACT_APP_SEPOLIA_PAYMASTER_URL
                      : process.env.REACT_APP_HYPERLIQUID_PAYMASTER_URL;

                  return (
                    <>
                      {isSmartWallet && paymasterUrl ? (
                        <div className="paymaster-success">
                          <p>
                            ✅ <strong>Gasless Transaction Available!</strong>
                          </p>
                          <p>
                            This smart wallet will use paymaster for gas
                            sponsorship.
                          </p>
                        </div>
                      ) : !isSmartWallet ? (
                        <div className="paymaster-warning">
                          <p>
                            ⚠️ <strong>Paymaster Not Available</strong>
                          </p>
                          <p>
                            Paymaster only works with smart wallets. Current
                            wallet: {selectedWallet?.walletClientType}
                          </p>
                          <p>
                            Create a smart wallet to enable gasless
                            transactions.
                          </p>
                        </div>
                      ) : (
                        <div className="paymaster-error">
                          <p>
                            ❌ <strong>Paymaster Not Configured</strong>
                          </p>
                          <p>
                            You need {networkInfo.symbol} tokens for gas fees.
                          </p>
                        </div>
                      )}

                      {!isSmartWallet && (
                        <p>
                          <strong>
                            You need {networkInfo.symbol} tokens for gas fees
                          </strong>
                          {chainId === 11155111 ? ', not HYPE!' : '!'}
                        </p>
                      )}

                      {networkInfo.faucet && !paymasterUrl && (
                        <p>
                          Get testnet {networkInfo.symbol} from:{' '}
                          <a
                            href={networkInfo.faucet}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="faucet-link"
                          >
                            {networkInfo.name} Faucet ↗
                          </a>
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>
              <div className="modal-actions">
                <button
                  className="cancel-button"
                  onClick={() => setShowSendModal(false)}
                >
                  Cancel
                </button>
                <button
                  className="send-button"
                  onClick={handleSendToken}
                  disabled={isSending || !recipientAddress || !amount}
                >
                  {isSending
                    ? 'Sending...'
                    : `Send ${getNetworkInfo(chainId || 998).symbol}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
