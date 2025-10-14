import React, { useState, useEffect, useCallback } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useWallets } from '@privy-io/react-auth';
import { useCreateWallet } from '@privy-io/react-auth';
import {
  useSwitchChain,
  useChainId,
  useAccount,
  useBalance,
  useReadContract,
} from 'wagmi';
import { formatUnits } from 'viem';
import { useSmartWallet } from '../hooks/useSmartWallet';
import { useSmartWalletTransactions } from '../hooks/useSmartWalletTransactions';

export function Dashboard() {
  const { user, logout, ready } = usePrivy();
  const { wallets } = useWallets();
  const { createWallet } = useCreateWallet();
  const { switchChain } = useSwitchChain();
  const chainId = useChainId();
  const { connector } = useAccount();
  const {
    smartWallet,
    smartWalletInfo,
    isLoading: isSmartWalletLoading,
    error: smartWalletError,
    balance: smartWalletBalance,
    refresh: refreshSmartWallet,
  } = useSmartWallet();

  // Get token address from environment
  const tokenAddress = process.env.REACT_APP_ERC20_TOKEN_ADDRESS || '';

  // Get ERC20 balance for smart wallet
  const {
    data: smartWalletERC20Balance,
    isLoading: isSmartWalletERC20Loading,
    refetch: refetchSmartWalletERC20,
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
    args:
      smartWallet?.address &&
      (chainId === 11155111 ||
        chainId === 84532 ||
        chainId === 10200 ||
        chainId === 999)
        ? [smartWallet.address as `0x${string}`]
        : undefined,
    query: {
      enabled:
        !!tokenAddress &&
        !!smartWallet?.address &&
        (chainId === 11155111 ||
          chainId === 84532 ||
          chainId === 10200 ||
          chainId === 999),
    },
  });

  // Get token decimals for smart wallet ERC20 balance
  const { data: smartWalletTokenDecimals } = useReadContract({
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
      enabled: !!tokenAddress,
    },
  });
  const {
    executeERC20Transfer,
    isExecuting,
    lastTxHash,
    error: transactionError,
    clearError,
    clearLastTxHash,
  } = useSmartWalletTransactions();

  const [isSwitchingNetwork, setIsSwitchingNetwork] = useState(false);

  // State for smart wallet creation
  const [isCreatingWallet, setIsCreatingWallet] = useState(false);
  const [walletCreationError, setWalletCreationError] = useState('');

  // State for ERC20 transfer modal
  const [showERC20Modal, setShowERC20Modal] = useState(false);
  const [erc20Recipient, setErc20Recipient] = useState('');
  const [erc20Amount, setErc20Amount] = useState('');

  // Auto-refresh smart wallet info when wallet changes
  useEffect(() => {
    if (smartWallet?.address) {
      refreshSmartWallet();
    }
  }, [smartWallet?.address, refreshSmartWallet]);

  const formatAddress = (address: string | undefined) => {
    if (!address) return 'N/A';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    // You could add a toast notification here
  };

  const switchToSepolia = useCallback(async () => {
    setIsSwitchingNetwork(true);
    try {
      // First try to switch to Sepolia testnet
      await switchChain({ chainId: 11155111 }); // Sepolia testnet
    } catch (error) {
      console.error('Failed to switch to Sepolia:', error);

      // If switching fails, try to add the network first
      try {
        if (connector && 'addChain' in connector) {
          await (connector as any).addChain({
            chainId: 11155111,
            name: 'Sepolia',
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
                name: 'Etherscan',
                url: 'https://sepolia.etherscan.io',
              },
            },
          });

          // Then try to switch again
          await switchChain({ chainId: 11155111 });
        }
      } catch (addError) {
        console.error('Failed to add Sepolia network:', addError);
      }
    } finally {
      setIsSwitchingNetwork(false);
    }
  }, [switchChain, connector]);

  const switchToBaseSepolia = useCallback(async () => {
    setIsSwitchingNetwork(true);
    try {
      // First try to switch to Base Sepolia
      await switchChain({ chainId: 84532 }); // Base Sepolia
    } catch (error) {
      console.error('Failed to switch to Base Sepolia:', error);

      // If switching fails, try to add the network first
      try {
        if (connector && 'addChain' in connector) {
          await (connector as any).addChain({
            chainId: 84532,
            name: 'Base Sepolia',
            nativeCurrency: {
              name: 'Ethereum',
              symbol: 'ETH',
              decimals: 18,
            },
            rpcUrls: {
              default: {
                http: [
                  'https://base-sepolia.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8',
                ],
              },
            },
            blockExplorers: {
              default: {
                name: 'BaseScan',
                url: 'https://sepolia.basescan.org',
              },
            },
          });

          // Then try to switch again
          await switchChain({ chainId: 84532 });
        }
      } catch (addError) {
        console.error('❌ Failed to add Base Sepolia network:', addError);
      }
    } finally {
      setIsSwitchingNetwork(false);
    }
  }, [switchChain, connector]);

  const switchToGnosis = useCallback(async () => {
    setIsSwitchingNetwork(true);
    try {
      // First try to switch to Gnosis testnet
      await switchChain({ chainId: 10200 }); // Gnosis testnet
    } catch (error) {
      console.error('Failed to switch to Gnosis:', error);

      // If switching fails, try to add the network first
      try {
        if (connector && 'addChain' in connector) {
          await (connector as any).addChain({
            chainId: 10200,
            name: 'Gnosis Testnet',
            nativeCurrency: {
              name: 'XDAI',
              symbol: 'XDAI',
              decimals: 18,
            },
            rpcUrls: {
              default: { http: ['https://rpc.chiado.gnosis.gateway.fm'] },
            },
            blockExplorers: {
              default: {
                name: 'Gnosis Testnet Explorer',
                url: 'https://gnosis-chiado.blockscout.com',
              },
            },
          });

          // Then try to switch again
          await switchChain({ chainId: 10200 });
        }
      } catch (addError) {
        console.error('Failed to add Gnosis network:', addError);
      }
    } finally {
      setIsSwitchingNetwork(false);
    }
  }, [switchChain, connector]);

  const switchToHyperEVM = useCallback(async () => {
    setIsSwitchingNetwork(true);
    try {
      // First try to switch to HyperEVM mainnet
      await switchChain({ chainId: 999 }); // HyperEVM mainnet
    } catch (error) {
      console.error('Failed to switch to HyperEVM:', error);

      // If switching fails, try to add the network first
      try {
        if (connector && 'addChain' in connector) {
          await (connector as any).addChain({
            chainId: 999,
            name: 'HyperEVM Mainnet',
            nativeCurrency: {
              name: 'Ethereum',
              symbol: 'ETH',
              decimals: 18,
            },
            rpcUrls: {
              default: { http: ['http://52.220.52.92:9090'] },
            },
            blockExplorers: {
              default: {
                name: 'HyperEVM Explorer',
                url: 'https://explorer.hyperevm.com',
              },
            },
          });

          // Then try to switch again
          await switchChain({ chainId: 999 });
        }
      } catch (addError) {
        console.error('Failed to add HyperEVM network:', addError);
      }
    } finally {
      setIsSwitchingNetwork(false);
    }
  }, [switchChain, connector]);

  const getNetworkName = (chainId: number) => {
    switch (chainId) {
      case 1:
        return 'Ethereum';
      case 999:
        return 'HyperEVM Mainnet';
      case 11155111:
        return 'Sepolia Testnet';
      case 84532:
        return 'Base Sepolia';
      case 100:
        return 'Gnosis';
      case 10200:
        return 'Gnosis Testnet';
      default:
        return `Chain ${chainId}`;
    }
  };

  // Automatically switch to HyperEVM when component mounts
  useEffect(() => {
    const autoSwitchToHyperEVM = async () => {
      if (chainId && chainId !== 999) {
        setIsSwitchingNetwork(true);
        try {
          await switchChain({ chainId: 999 });
        } catch (error) {
          console.error('Failed to auto-switch to HyperEVM:', error);
        } finally {
          setIsSwitchingNetwork(false);
        }
      }
    };

    // Try multiple times with increasing delays to ensure the switch happens
    const timers = [
      setTimeout(autoSwitchToHyperEVM, 500),
      setTimeout(autoSwitchToHyperEVM, 1500),
      setTimeout(autoSwitchToHyperEVM, 3000),
    ];

    return () => {
      timers.forEach((timer) => clearTimeout(timer));
    };
  }, [chainId, switchChain]);

  // Additional effect to force network switch for unsupported networks only
  useEffect(() => {
    if (
      chainId &&
      chainId !== 999 &&
      chainId !== 11155111 &&
      chainId !== 84532 &&
      chainId !== 10200
    ) {
      switchToHyperEVM();
    }
  }, [chainId, switchToHyperEVM]);

  // Show loading state while wallet is not ready
  if (!ready) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>Loading wallet...</p>
      </div>
    );
  }

  // Auto-create wallet for authenticated users who don't have a wallet
  useEffect(() => {
    const autoCreateWallet = async () => {
      if (ready && user && wallets.length === 0 && !isCreatingWallet) {
        console.log('🔄 Auto-creating wallet for authenticated user...');
        setIsCreatingWallet(true);
        try {
          await createWallet();
          console.log('✅ Wallet created successfully!');
        } catch (error) {
          console.error('❌ Failed to auto-create wallet:', error);
        } finally {
          setIsCreatingWallet(false);
        }
      }
    };

    autoCreateWallet();
  }, [ready, user, wallets.length, createWallet, isCreatingWallet]);

  // Show loading state if no wallets are available and we're creating one
  if (wallets.length === 0) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>
          {isCreatingWallet
            ? 'Creating your wallet...'
            : 'No wallet available. Please connect a wallet.'}
        </p>
      </div>
    );
  }

  // Component to display wallet balance
  const WalletBalance = ({ address }: { address: string }) => {
    const {
      data: balance,
      isLoading,
      refetch,
    } = useBalance({
      address:
        chainId === 11155111 ||
        chainId === 84532 ||
        chainId === 10200 ||
        chainId === 999
          ? (address as `0x${string}`)
          : undefined,
      chainId:
        chainId === 11155111
          ? 11155111
          : chainId === 84532
          ? 84532
          : chainId === 10200
          ? 10200
          : chainId === 999
          ? 999
          : undefined,
    });

    // Get ERC20 token balance
    const {
      data: erc20Balance,
      isLoading: isERC20Loading,
      refetch: refetchERC20,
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
      args:
        tokenAddress &&
        (chainId === 11155111 ||
          chainId === 84532 ||
          chainId === 10200 ||
          chainId === 999)
          ? [address as `0x${string}`]
          : undefined,
      query: {
        enabled:
          !!tokenAddress &&
          (chainId === 11155111 ||
            chainId === 84532 ||
            chainId === 10200 ||
            chainId === 999),
      },
    });

    // Get token decimals
    const { data: tokenDecimals } = useReadContract({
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
        enabled: !!tokenAddress,
      },
    });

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

    const getTokenSymbol = () => {
      if (chainId === 11155111) return 'ETH';
      if (chainId === 84532) return 'ETH';
      if (chainId === 10200) return 'XDAI';
      if (chainId === 999) return 'ETH';
      return 'ETH';
    };

    // Format ERC20 balance
    const formattedERC20Balance = erc20Balance
      ? formatUnits(erc20Balance, tokenDecimals || 18)
      : '0';

    const isAnyLoading = isLoading || isERC20Loading;

    return (
      <div className="wallet-balance">
        <span className="balance-label">Balances:</span>
        <div className="balance-values">
          <div className="balance-item">
            <span className="balance-label-small">Native:</span>
            <span className="balance-value">
              {chainId !== 999 && chainId !== 11155111 && chainId !== 10200 ? (
                <span className="network-warning">
                  Switch to HyperEVM, Sepolia, or Gnosis Testnet
                </span>
              ) : isAnyLoading ? (
                <span className="loading">Loading...</span>
              ) : (
                `${formatBalance(balance?.value, balance?.decimals || 18)} ${
                  balance?.symbol || getTokenSymbol()
                }`
              )}
            </span>
          </div>
          {tokenAddress && (
            <div className="balance-item">
              <span className="balance-label-small">ERC20:</span>
              <span className="balance-value">
                {isAnyLoading ? (
                  <span className="loading">Loading...</span>
                ) : (
                  `${parseFloat(formattedERC20Balance).toFixed(6)} TOKEN`
                )}
              </span>
            </div>
          )}
        </div>
        <button
          onClick={() => {
            refetch();
            refetchERC20();
          }}
          className="refresh-balance-button"
          title="Refresh balances"
          disabled={
            isAnyLoading ||
            (chainId !== 999 && chainId !== 11155111 && chainId !== 10200)
          }
        >
          🔄
        </button>
      </div>
    );
  };

  // Function to create a smart wallet
  const handleCreateSmartWallet = async () => {
    setIsCreatingWallet(true);
    setWalletCreationError('');

    try {
      // Create a new smart wallet (will be Ethereum-based but can work on any EVM chain)
      const newWallet = await createWallet({
        createAdditional: true, // Create additional wallet
      });

      // Force switch to HyperEVM after wallet creation
      await switchToHyperEVM();

      // Wait a moment for the network switch to complete
      await new Promise((resolve) => setTimeout(resolve, 2000));

      alert('Smart wallet created successfully!');
    } catch (error) {
      console.error('Failed to create smart wallet:', error);
      setWalletCreationError((error as Error).message);
      alert('Failed to create smart wallet: ' + (error as Error).message);
    } finally {
      setIsCreatingWallet(false);
    }
  };

  // Function to handle ERC20 transfer
  const handleTransferERC20 = async () => {
    if (!erc20Recipient || !erc20Amount || !smartWallet) {
      alert('Please fill in all fields');
      return;
    }

    if (!tokenAddress) {
      alert(
        'Token address not configured. Please set REACT_APP_ERC20_TOKEN_ADDRESS environment variable.'
      );
      return;
    }

    try {
      await executeERC20Transfer(
        tokenAddress,
        erc20Recipient,
        erc20Amount,
        (txHash) => {
          setErc20Recipient('');
          setErc20Amount('');
          setShowERC20Modal(false);
        },
        (error) => {
          console.error('ERC20 transfer failed:', error);
          alert('ERC20 transfer failed: ' + error);
        }
      );
    } catch (error) {
      console.error('Failed to transfer ERC20:', error);
      alert('Failed to transfer ERC20: ' + (error as Error).message);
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
                chainId === 11155111
                  ? 'sepolia'
                  : chainId === 10200
                  ? 'gnosis'
                  : 'other'
              }`}
            >
              {getNetworkName(chainId)} (ID: {chainId})
            </span>
            <div className="network-switch-buttons">
              <button
                onClick={switchToHyperEVM}
                className={`switch-network-button ${
                  chainId === 999 ? 'active' : ''
                }`}
                title="Switch to HyperEVM Mainnet"
                disabled={isSwitchingNetwork}
              >
                {isSwitchingNetwork ? 'Switching...' : 'Switch to HyperEVM'}
              </button>
              <button
                onClick={switchToSepolia}
                className={`switch-network-button ${
                  chainId === 11155111 ? 'active' : ''
                }`}
                title="Switch to Sepolia Testnet"
                disabled={isSwitchingNetwork}
              >
                {isSwitchingNetwork ? 'Switching...' : 'Switch to Sepolia'}
              </button>
              <button
                onClick={switchToBaseSepolia}
                className={`switch-network-button ${
                  chainId === 84532 ? 'active' : ''
                }`}
                title="Switch to Base Sepolia"
                disabled={isSwitchingNetwork}
              >
                {isSwitchingNetwork ? 'Switching...' : 'Switch to Base Sepolia'}
              </button>
              <button
                onClick={switchToGnosis}
                className={`switch-network-button ${
                  chainId === 10200 ? 'active' : ''
                }`}
                title="Switch to Gnosis Testnet"
                disabled={isSwitchingNetwork}
              >
                {isSwitchingNetwork ? 'Switching...' : 'Switch to Gnosis'}
              </button>
            </div>
            {isSwitchingNetwork &&
              (chainId === 11155111 ||
                chainId === 84532 ||
                chainId === 10200) && (
                <span className="switching-indicator">
                  Switching network...
                </span>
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
                        ? 'Privy Wallet'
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

        {/* Smart Wallet Management */}
        <div className="info-card">
          <h2>Smart Wallet Management</h2>
          <div className="smart-wallet-section">
            {smartWallet ? (
              <div className="smart-wallet-info">
                <h3>Current Smart Wallet</h3>
                <div className="smart-wallet-address">
                  <span className="label">Address:</span>
                  <div className="address-container">
                    <span className="value">
                      {formatAddress(smartWallet.address)}
                    </span>
                    <button
                      onClick={() => copyToClipboard(smartWallet.address)}
                      className="copy-button"
                      title="Copy smart wallet address"
                    >
                      📋
                    </button>
                  </div>
                </div>

                {/* Balance Information */}
                <div className="smart-wallet-balance">
                  <h4>Balances</h4>
                  <div className="balance-item">
                    <span className="label">
                      {chainId === 10200 ? 'XDAI:' : 'ETH:'}
                    </span>
                    <span className="value">
                      {isSmartWalletLoading
                        ? 'Loading...'
                        : `${smartWalletBalance} ${
                            chainId === 10200 ? 'XDAI' : 'ETH'
                          }`}
                    </span>
                  </div>
                  {tokenAddress && (
                    <div className="balance-item">
                      <span className="label">ERC20:</span>
                      <span className="value">
                        {isSmartWalletERC20Loading
                          ? 'Loading...'
                          : `${parseFloat(
                              smartWalletERC20Balance
                                ? formatUnits(
                                    smartWalletERC20Balance,
                                    smartWalletTokenDecimals || 18
                                  )
                                : '0'
                            ).toFixed(6)} TOKEN`}
                      </span>
                    </div>
                  )}
                  <button
                    onClick={() => {
                      refreshSmartWallet();
                      refetchSmartWalletERC20();
                    }}
                    className="refresh-button"
                    title="Refresh balances"
                  >
                    🔄
                  </button>
                  {smartWalletError && (
                    <div className="balance-error">
                      <small style={{ color: '#dc3545' }}>
                        {smartWalletError}
                      </small>
                    </div>
                  )}
                </div>

                {smartWalletInfo && (
                  <div className="smart-wallet-details">
                    <div className="info-item">
                      <span className="label">Deployed:</span>
                      <span className="value">
                        {smartWalletInfo.isDeployed ? 'Yes' : 'No'}
                      </span>
                    </div>
                    <div className="info-item">
                      <span className="label">Owners:</span>
                      <span className="value">
                        {smartWalletInfo.owners.length}
                      </span>
                    </div>
                    <div className="info-item">
                      <span className="label">Threshold:</span>
                      <span className="value">{smartWalletInfo.threshold}</span>
                    </div>
                  </div>
                )}

                <div className="smart-wallet-actions">
                  <button
                    className="action-button"
                    onClick={() => setShowERC20Modal(true)}
                    title="Transfer ERC20 tokens"
                  >
                    Transfer ERC20
                  </button>
                </div>
              </div>
            ) : (
              <div className="no-smart-wallet">
                <p>No smart wallet available</p>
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
            )}
          </div>
        </div>

        {/* Transaction Hash Display */}
        {lastTxHash && (
          <div className="info-card">
            <h2>Latest Transaction</h2>
            <div className="tx-hash">
              <span className="label">Transaction Hash:</span>
              <div className="hash-container">
                <span className="value">{lastTxHash}</span>
                <button
                  onClick={() => copyToClipboard(lastTxHash)}
                  className="copy-button"
                  title="Copy transaction hash"
                >
                  📋
                </button>
              </div>
            </div>
            <a
              href={
                chainId === 10200
                  ? `https://gnosis-chiado.blockscout.com/tx/${lastTxHash}`
                  : `https://sepolia.etherscan.io/tx/${lastTxHash}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="view-on-etherscan"
            >
              View on {chainId === 10200 ? 'Gnosis' : 'Etherscan'} Explorer ↗
            </a>
            <button
              onClick={clearLastTxHash}
              className="clear-tx-button"
              title="Clear transaction hash"
            >
              Clear
            </button>
          </div>
        )}

        {/* Error Display */}
        {transactionError && (
          <div className="info-card error-card">
            <h2>Transaction Error</h2>
            <div className="error-message">
              <p>{transactionError}</p>
              <button
                onClick={clearError}
                className="clear-error-button"
                title="Clear error"
              >
                Clear Error
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ERC20 Transfer Modal */}
      {showERC20Modal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h2>Transfer ERC20 Tokens</h2>
              <button
                className="close-button"
                onClick={() => setShowERC20Modal(false)}
              >
                ×
              </button>
            </div>
            <div className="modal-content">
              <div className="input-group">
                <label>Token Contract Address</label>
                <div className="token-address-display">
                  <span className="token-address-value">
                    {tokenAddress || 'Not configured'}
                  </span>
                  <small className="token-address-note">
                    Configured via environment variable
                  </small>
                </div>
              </div>
              <div className="input-group">
                <label htmlFor="erc20-recipient">Recipient Address</label>
                <input
                  id="erc20-recipient"
                  type="text"
                  placeholder="0x..."
                  value={erc20Recipient}
                  onChange={(e) => setErc20Recipient(e.target.value)}
                  className="modal-input"
                />
              </div>
              <div className="input-group">
                <label htmlFor="erc20-amount">Amount</label>
                <input
                  id="erc20-amount"
                  type="number"
                  step="0.000001"
                  placeholder="100"
                  value={erc20Amount}
                  onChange={(e) => setErc20Amount(e.target.value)}
                  className="modal-input"
                />
              </div>
              <div className="smart-wallet-info-small">
                <h4>Smart Wallet Info</h4>
                <p>
                  <strong>Smart Wallet Address:</strong>{' '}
                  {formatAddress(smartWallet?.address || '')}
                </p>
                <p>
                  <strong>Native Balance:</strong> {smartWalletBalance}{' '}
                  {chainId === 10200 ? 'XDAI' : 'ETH'}
                </p>
                {tokenAddress && (
                  <p>
                    <strong>ERC20 Balance:</strong>{' '}
                    {isSmartWalletERC20Loading
                      ? 'Loading...'
                      : `${parseFloat(
                          smartWalletERC20Balance
                            ? formatUnits(
                                smartWalletERC20Balance,
                                smartWalletTokenDecimals || 18
                              )
                            : '0'
                        ).toFixed(6)} TOKEN`}
                  </p>
                )}
              </div>
              <div className="gas-info">
                <h4>⚠️ Important Notes</h4>
                <p>
                  <strong>
                    This will execute directly from your smart wallet
                  </strong>{' '}
                  - no backend required!
                </p>
                <p>
                  The smart wallet will handle the ERC20 transfer using its own
                  gas.
                </p>
              </div>
              <div className="modal-actions">
                <button
                  className="cancel-button"
                  onClick={() => setShowERC20Modal(false)}
                >
                  Cancel
                </button>
                <button
                  className="send-button"
                  onClick={handleTransferERC20}
                  disabled={isExecuting || !erc20Recipient || !erc20Amount}
                >
                  {isExecuting ? 'Transferring...' : 'Transfer ERC20'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
