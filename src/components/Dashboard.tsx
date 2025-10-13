import React, { useState, useEffect, useCallback } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useWallets } from '@privy-io/react-auth';
import { useCreateWallet } from '@privy-io/react-auth';
import { useSwitchChain, useChainId, useAccount, useBalance } from 'wagmi';
import { useSmartWallet } from '../hooks/useSmartWallet';
import { useSmartWalletTransactions } from '../hooks/useSmartWalletTransactions';
import { useTransactionStatus } from '../hooks/useTransactionStatus';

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
  const {
    executeTransaction,
    executeBatchTransactions,
    executeERC20Transfer,
    isExecuting,
    lastTxHash,
    error: transactionError,
    clearError,
    clearLastTxHash,
  } = useSmartWalletTransactions();

  const txStatus = useTransactionStatus();

  // State for send token modal
  const [showSendModal, setShowSendModal] = useState(false);
  const [recipientAddress, setRecipientAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [isSwitchingNetwork, setIsSwitchingNetwork] = useState(false);

  // State for smart wallet creation
  const [isCreatingWallet, setIsCreatingWallet] = useState(false);
  const [walletCreationError, setWalletCreationError] = useState('');

  // State for ERC20 transfer modal
  const [showERC20Modal, setShowERC20Modal] = useState(false);
  const [erc20Recipient, setErc20Recipient] = useState('');
  const [erc20Amount, setErc20Amount] = useState('');

  // State for batch transaction modal
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchTransactions, setBatchTransactions] = useState<
    Array<{
      to: string;
      value: string;
      data: string;
      description: string;
    }>
  >([{ to: '', value: '', data: '', description: '' }]);

  // Get token address from environment
  const tokenAddress = process.env.REACT_APP_ERC20_TOKEN_ADDRESS || '';

  // Auto-refresh smart wallet info when wallet changes
  useEffect(() => {
    if (smartWallet?.address) {
      console.log('🔄 Smart wallet detected:', smartWallet.address);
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
          console.log(
            '🔄 Attempting to switch to Base Sepolia after adding network...'
          );
          await switchChain({ chainId: 84532 });
          console.log(
            '✅ Successfully switched to Base Sepolia after adding network'
          );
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
          console.log('Auto-switching to HyperEVM...');
          console.log('Current chainId:', chainId);
          console.log('Target chainId: 999');
          await switchChain({ chainId: 999 });
        } catch (error) {
          console.error('Failed to auto-switch to HyperEVM:', error);
        } finally {
          setIsSwitchingNetwork(false);
        }
      } else if (chainId === 999) {
        console.log('✅ Already on HyperEVM (Chain ID: 999)');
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
      console.log(
        `Current chain ID: ${chainId} is unsupported, switching to HyperEVM...`
      );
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

  // Show loading state if no wallets are available
  if (wallets.length === 0) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>No wallet available. Please connect a wallet.</p>
      </div>
    );
  }

  // Component to display wallet balance
  const WalletBalance = ({ address }: { address: string }) => {
    console.log('WalletBalance - Current chainId:', chainId);
    console.log('WalletBalance - Address:', address);
    console.log(
      'WalletBalance - Will fetch balance:',
      chainId === 11155111 || chainId === 84532 || chainId === 10200
    );

    const {
      data: balance,
      isLoading,
      refetch,
    } = useBalance({
      address:
        chainId === 11155111 || chainId === 84532 || chainId === 10200
          ? (address as `0x${string}`)
          : undefined,
      chainId:
        chainId === 11155111
          ? 11155111
          : chainId === 84532
          ? 84532
          : chainId === 10200
          ? 10200
          : undefined,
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

    const getTokenSymbol = () => {
      if (chainId === 11155111) return 'ETH';
      if (chainId === 84532) return 'ETH';
      if (chainId === 10200) return 'XDAI';
      return 'ETH';
    };

    return (
      <div className="wallet-balance">
        <span className="balance-label">Balance:</span>
        <span className="balance-value">
          {chainId !== 999 && chainId !== 11155111 && chainId !== 10200 ? (
            <span className="network-warning">
              Switch to HyperEVM, Sepolia, or Gnosis Testnet
            </span>
          ) : isLoading ? (
            <span className="loading">Loading...</span>
          ) : (
            `${formatBalance(balance?.value, balance?.decimals || 18)} ${
              balance?.symbol || getTokenSymbol()
            }`
          )}
        </span>
        <button
          onClick={() => refetch()}
          className="refresh-balance-button"
          title="Refresh balance"
          disabled={isLoading || (chainId !== 11155111 && chainId !== 10200)}
        >
          🔄
        </button>
      </div>
    );
  };

  const handleSendToken = async () => {
    if (!recipientAddress || !amount || !smartWallet) return;

    try {
      // Ensure we're on a supported testnet before sending
      if (chainId !== 11155111 && chainId !== 10200) {
        console.log('Switching to Sepolia testnet before transaction...');
        await switchChain({ chainId: 11155111 });
        // Wait a moment for the network switch to complete
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      console.log(`Sending from smart wallet: ${smartWallet.address}`);

      const tokenName = chainId === 10200 ? 'XDAI' : 'ETH';

      await executeTransaction(
        {
          to: recipientAddress,
          value: amount,
          data: '0x',
          description: `Send ${amount} ${tokenName} to ${recipientAddress}`,
        },
        (txHash) => {
          console.log('Transaction successful:', txHash);
          setRecipientAddress('');
          setAmount('');
          setShowSendModal(false);
        },
        (error) => {
          console.error('Transaction failed:', error);
          alert('Transaction failed: ' + error);
        }
      );
    } catch (error) {
      console.error('Send transaction failed:', error);
      alert('Transaction failed: ' + (error as Error).message);
    }
  };

  // Function to create a smart wallet
  const handleCreateSmartWallet = async () => {
    setIsCreatingWallet(true);
    setWalletCreationError('');

    try {
      console.log('Creating smart wallet...');

      // Create a new smart wallet (will be Ethereum-based but can work on any EVM chain)
      const newWallet = await createWallet({
        createAdditional: true, // Create additional wallet
      });

      console.log('Smart wallet created:', newWallet);
      console.log('Wallet chainType:', newWallet.chainType); // This will be "ethereum"

      // Force switch to HyperEVM after wallet creation
      console.log('Switching to HyperEVM...');
      await switchToHyperEVM();

      // Wait a moment for the network switch to complete
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Verify we're on the correct network
      const currentChainId = chainId;
      console.log('Current chain ID after switch:', currentChainId);

      if (currentChainId === 11155111) {
        alert(
          'Smart wallet created and successfully switched to Sepolia Testnet!'
        );
      } else if (currentChainId === 10200) {
        alert(
          'Smart wallet created and successfully switched to Gnosis Testnet!'
        );
      } else {
        alert(
          `Smart wallet created! Note: Network is currently on Chain ID ${currentChainId}. You may need to manually switch to a supported testnet.`
        );
      }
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
      console.log('Transferring ERC20 tokens...');

      await executeERC20Transfer(
        tokenAddress,
        erc20Recipient,
        erc20Amount,
        (txHash) => {
          console.log('ERC20 transfer successful:', txHash);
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

  // Function to handle batch transactions
  const handleBatchTransactions = async () => {
    if (!smartWallet) {
      alert('No smart wallet available');
      return;
    }

    const validTransactions = batchTransactions.filter(
      (tx) => tx.to && (tx.value || tx.data !== '0x')
    );

    if (validTransactions.length === 0) {
      alert('Please add at least one valid transaction');
      return;
    }

    try {
      console.log('Executing batch transactions...');

      await executeBatchTransactions(
        {
          transactions: validTransactions,
          description: `Batch of ${validTransactions.length} transactions`,
        },
        (txHash) => {
          console.log('Batch transactions successful:', txHash);
          setBatchTransactions([
            { to: '', value: '', data: '', description: '' },
          ]);
          setShowBatchModal(false);
        },
        (error) => {
          console.error('Batch transactions failed:', error);
          alert('Batch transactions failed: ' + error);
        }
      );
    } catch (error) {
      console.error('Failed to execute batch transactions:', error);
      alert(
        'Failed to execute batch transactions: ' + (error as Error).message
      );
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
                  <h4>Balance</h4>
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
                    <button
                      onClick={() => refreshSmartWallet()}
                      className="refresh-button"
                      title="Refresh balance"
                    >
                      🔄
                    </button>
                  </div>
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
                    onClick={() => setShowSendModal(true)}
                    title={chainId === 10200 ? 'Send XDAI' : 'Send ETH'}
                  >
                    {chainId === 10200 ? 'Send XDAI' : 'Send ETH'}
                  </button>
                  <button
                    className="action-button"
                    onClick={() => setShowERC20Modal(true)}
                    title="Transfer ERC20 tokens"
                  >
                    Transfer ERC20
                  </button>
                  <button
                    className="action-button"
                    onClick={() => setShowBatchModal(true)}
                    title="Execute batch transactions"
                  >
                    Batch Transactions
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

      {/* Send Token Modal */}
      {showSendModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h2>Send {chainId === 10200 ? 'XDAI' : 'ETH'}</h2>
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
                  Amount ({chainId === 10200 ? 'XDAI' : 'ETH'})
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
              <div className="smart-wallet-info-small">
                <h4>Smart Wallet Info</h4>
                <p>
                  <strong>From:</strong>{' '}
                  {formatAddress(smartWallet?.address || '')}
                </p>
                <p>
                  <strong>Balance:</strong> {smartWalletBalance}{' '}
                  {chainId === 10200 ? 'XDAI' : 'ETH'}
                </p>
              </div>
              <div className="gas-info">
                <h4>⚠️ Gas Requirements</h4>
                <p>
                  <strong>
                    You need {chainId === 10200 ? 'XDAI' : 'ETH'} tokens for gas
                    fees
                  </strong>{' '}
                  on {chainId === 10200 ? 'Gnosis' : 'Sepolia'}!
                </p>
                <p>
                  Get testnet tokens from:{' '}
                  {chainId === 10200 ? (
                    <a
                      href="https://gnosis-faucet.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="faucet-link"
                    >
                      Gnosis Testnet Faucet ↗
                    </a>
                  ) : (
                    <a
                      href="https://sepoliafaucet.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="faucet-link"
                    >
                      Sepolia Faucet ↗
                    </a>
                  )}
                </p>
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
                  disabled={isExecuting || !recipientAddress || !amount}
                >
                  {isExecuting
                    ? 'Sending...'
                    : `Send ${chainId === 10200 ? 'XDAI' : 'ETH'}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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
                  <strong>Balance:</strong> {smartWalletBalance} XDAI
                </p>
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

      {/* Batch Transaction Modal */}
      {showBatchModal && (
        <div className="modal-overlay">
          <div className="modal large-modal">
            <div className="modal-header">
              <h2>Batch Transactions</h2>
              <button
                className="close-button"
                onClick={() => setShowBatchModal(false)}
              >
                ×
              </button>
            </div>
            <div className="modal-content">
              <div className="batch-info">
                <p>
                  Execute multiple transactions in a single batch from your
                  smart wallet.
                </p>
              </div>

              {batchTransactions.map((tx, index) => (
                <div key={index} className="batch-transaction">
                  <h4>Transaction {index + 1}</h4>
                  <div className="input-group">
                    <label>To Address</label>
                    <input
                      type="text"
                      placeholder="0x..."
                      value={tx.to}
                      onChange={(e) => {
                        const newTxs = [...batchTransactions];
                        newTxs[index].to = e.target.value;
                        setBatchTransactions(newTxs);
                      }}
                      className="modal-input"
                    />
                  </div>
                  <div className="input-group">
                    <label>Value (XDAI)</label>
                    <input
                      type="number"
                      step="0.000001"
                      placeholder="0"
                      value={tx.value}
                      onChange={(e) => {
                        const newTxs = [...batchTransactions];
                        newTxs[index].value = e.target.value;
                        setBatchTransactions(newTxs);
                      }}
                      className="modal-input"
                    />
                  </div>
                  <div className="input-group">
                    <label>Data (hex)</label>
                    <input
                      type="text"
                      placeholder="0x"
                      value={tx.data}
                      onChange={(e) => {
                        const newTxs = [...batchTransactions];
                        newTxs[index].data = e.target.value;
                        setBatchTransactions(newTxs);
                      }}
                      className="modal-input"
                    />
                  </div>
                  <div className="input-group">
                    <label>Description</label>
                    <input
                      type="text"
                      placeholder="Optional description"
                      value={tx.description}
                      onChange={(e) => {
                        const newTxs = [...batchTransactions];
                        newTxs[index].description = e.target.value;
                        setBatchTransactions(newTxs);
                      }}
                      className="modal-input"
                    />
                  </div>
                  {batchTransactions.length > 1 && (
                    <button
                      className="remove-tx-button"
                      onClick={() => {
                        const newTxs = batchTransactions.filter(
                          (_, i) => i !== index
                        );
                        setBatchTransactions(newTxs);
                      }}
                    >
                      Remove Transaction
                    </button>
                  )}
                </div>
              ))}

              <button
                className="add-tx-button"
                onClick={() => {
                  setBatchTransactions([
                    ...batchTransactions,
                    { to: '', value: '', data: '', description: '' },
                  ]);
                }}
              >
                Add Transaction
              </button>

              <div className="smart-wallet-info-small">
                <h4>Smart Wallet Info</h4>
                <p>
                  <strong>Smart Wallet Address:</strong>{' '}
                  {formatAddress(smartWallet?.address || '')}
                </p>
                <p>
                  <strong>Balance:</strong> {smartWalletBalance} XDAI
                </p>
              </div>

              <div className="modal-actions">
                <button
                  className="cancel-button"
                  onClick={() => setShowBatchModal(false)}
                >
                  Cancel
                </button>
                <button
                  className="send-button"
                  onClick={handleBatchTransactions}
                  disabled={isExecuting}
                >
                  {isExecuting ? 'Executing...' : 'Execute Batch'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
