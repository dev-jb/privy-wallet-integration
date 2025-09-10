import React, { useState, useEffect, useCallback } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useWallets } from '@privy-io/react-auth';
import { useSendTransaction } from '@privy-io/react-auth';
import { useCreateWallet } from '@privy-io/react-auth';
import { useSwitchChain, useChainId, useAccount, useBalance } from 'wagmi';

export function Dashboard() {
  const { user, logout } = usePrivy();
  const { wallets } = useWallets();
  const { sendTransaction } = useSendTransaction();
  const { createWallet } = useCreateWallet();
  const { switchChain } = useSwitchChain();
  const chainId = useChainId();
  const { connector } = useAccount();

  // State for send token modal
  const [showSendModal, setShowSendModal] = useState(false);
  const [recipientAddress, setRecipientAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [selectedWalletIndex, setSelectedWalletIndex] = useState(0);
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
    console.log('WalletBalance - Current chainId:', chainId);
    console.log('WalletBalance - Address:', address);
    console.log('WalletBalance - Will fetch balance:', chainId === 998);

    const {
      data: balance,
      isLoading,
      refetch,
    } = useBalance({
      address: chainId === 998 ? (address as `0x${string}`) : undefined,
      chainId: 998, // Force Hyperliquid Testnet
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

    return (
      <div className="wallet-balance">
        <span className="balance-label">Balance:</span>
        <span className="balance-value">
          {chainId !== 998 ? (
            <span className="network-warning">
              Switch to Hyperliquid Testnet
            </span>
          ) : isLoading ? (
            <span className="loading">Loading...</span>
          ) : (
            `${formatBalance(balance?.value, balance?.decimals || 18)} ${
              balance?.symbol || 'HYPE'
            }`
          )}
        </span>
        <button
          onClick={() => refetch()}
          className="refresh-balance-button"
          title="Refresh balance"
          disabled={isLoading || chainId !== 998}
        >
          🔄
        </button>
      </div>
    );
  };

  const switchToHyperliquid = useCallback(async () => {
    setIsSwitchingNetwork(true);
    try {
      // First try to switch to the existing chain
      await switchChain({ chainId: 998 }); // Hyperliquid testnet
    } catch (error) {
      console.error('Failed to switch to Hyperliquid:', error);

      // If switching fails, try to add the network first
      try {
        if (connector && 'addChain' in connector) {
          await (connector as any).addChain({
            chainId: 998,
            name: 'Hyperliquid Testnet',
            nativeCurrency: {
              name: 'HYPE',
              symbol: 'HYPE',
              decimals: 18,
            },
            rpcUrls: {
              default: { http: ['https://rpc.hyperliquid-testnet.xyz'] },
            },
            blockExplorers: {
              default: {
                name: 'Hyperliquid Explorer',
                url: 'https://explorer.hyperliquid.xyz',
              },
            },
          });

          // Then try to switch again
          await switchChain({ chainId: 998 });
        }
      } catch (addError) {
        console.error('Failed to add Hyperliquid network:', addError);
      }
    } finally {
      setIsSwitchingNetwork(false);
    }
  }, [switchChain, connector]);

  const getNetworkName = (chainId: number) => {
    switch (chainId) {
      case 999:
        return 'Hyperliquid';
      case 998:
        return 'Hyperliquid Testnet';
      case 1:
        return 'Ethereum';
      default:
        return `Chain ${chainId}`;
    }
  };

  // Automatically switch to Hyperliquid testnet when component mounts
  useEffect(() => {
    const autoSwitchToTestnet = async () => {
      if (chainId && chainId !== 998) {
        setIsSwitchingNetwork(true);
        try {
          console.log('Auto-switching to Hyperliquid testnet...');
          console.log('Current chainId:', chainId);
          console.log('Target chainId: 998');
          await switchChain({ chainId: 998 });
        } catch (error) {
          console.error('Failed to auto-switch to Hyperliquid testnet:', error);
        } finally {
          setIsSwitchingNetwork(false);
        }
      } else if (chainId === 998) {
        console.log('✅ Already on Hyperliquid Testnet (Chain ID: 998)');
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
    if (chainId && chainId !== 998) {
      console.log(`Current chain ID: ${chainId}, forcing switch to 998...`);
      switchToHyperliquid();
    }
  }, [chainId, switchToHyperliquid]);

  const handleSendToken = async () => {
    if (!recipientAddress || !amount || !wallets[selectedWalletIndex]) return;

    setIsSending(true);
    try {
      // Ensure we're on Hyperliquid testnet before sending
      if (chainId !== 998) {
        console.log('Switching to Hyperliquid testnet before transaction...');
        await switchChain({ chainId: 998 });
        // Wait a moment for the network switch to complete
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      // Convert amount to wei (HYPE has 18 decimals like ETH)
      const amountInWei = (parseFloat(amount) * Math.pow(10, 18)).toString();

      const selectedWallet = wallets[selectedWalletIndex];
      console.log(
        `Sending from wallet: ${selectedWallet.address} (${selectedWallet.walletClientType})`
      );

      const tx = await sendTransaction({
        to: recipientAddress,
        value: amountInWei,
        data: '0x', // Empty data for simple HYPE transfer
        gasPrice: '0', // Use HYPE for gas instead of ETH
      });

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

  // Function to create a smart wallet optimized for Hyperliquid
  const handleCreateHyperliquidWallet = async () => {
    setIsCreatingWallet(true);
    setWalletCreationError('');

    try {
      console.log('Creating smart wallet for Hyperliquid...');

      // Create a new smart wallet (will be Ethereum-based but can work on any EVM chain)
      const newWallet = await createWallet({
        createAdditional: true, // Create additional wallet
      });

      console.log('Smart wallet created:', newWallet);
      console.log('Wallet chainType:', newWallet.chainType); // This will be "ethereum"

      // Force switch to Hyperliquid testnet after wallet creation
      console.log('Switching to Hyperliquid testnet...');
      await switchToHyperliquid();

      // Wait a moment for the network switch to complete
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Verify we're on the correct network
      const currentChainId = chainId;
      console.log('Current chain ID after switch:', currentChainId);

      if (currentChainId === 998) {
        alert(
          'Smart wallet created and successfully switched to Hyperliquid Testnet!'
        );
      } else {
        alert(
          `Smart wallet created! Note: Network is currently on Chain ID ${currentChainId}. You may need to manually switch to Hyperliquid Testnet.`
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

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h1>Dashboard</h1>
        <div className="header-actions">
          <div className="network-indicator">
            <span className="network-label">Network:</span>
            <span
              className={`network-name ${
                chainId === 998 ? 'hyperliquid' : 'other'
              }`}
            >
              {getNetworkName(chainId)} (ID: {chainId})
            </span>
            {chainId !== 998 && (
              <button
                onClick={switchToHyperliquid}
                className="switch-network-button"
                title="Switch to Hyperliquid Testnet"
                disabled={isSwitchingNetwork}
              >
                {isSwitchingNetwork
                  ? 'Switching...'
                  : 'Switch to Hyperliquid Testnet'}
              </button>
            )}
            {isSwitchingNetwork && chainId === 998 && (
              <span className="switching-indicator">
                Switching to Hyperliquid Testnet...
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

        {/* Quick Actions */}
        <div className="info-card">
          <h2>Quick Actions</h2>
          <div className="actions-grid">
            <button className="action-button">View Transactions</button>
            <button
              className="action-button"
              onClick={() => setShowSendModal(true)}
              disabled={wallets.length === 0}
              title={
                wallets.length > 0
                  ? `Send from ${formatAddress(
                      wallets[selectedWalletIndex]?.address || ''
                    )}`
                  : 'No wallets available'
              }
            >
              Send HYPE{' '}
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
              Create an additional smart wallet for better Hyperliquid
              transaction support. While the wallet is Ethereum-based, it can
              seamlessly work on Hyperliquid and other EVM-compatible chains
              with enhanced features.
            </p>
            <div className="smart-wallet-actions">
              <button
                onClick={handleCreateHyperliquidWallet}
                disabled={isCreatingWallet}
                className="create-smart-wallet-button"
              >
                {isCreatingWallet
                  ? 'Creating Smart Wallet...'
                  : 'Create Hyperliquid Smart Wallet'}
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
                <li>✅ EVM-compatible (works on Hyperliquid)</li>
                <li>✅ Enhanced transaction capabilities</li>
                <li>✅ Better network switching support</li>
                <li>✅ Additional wallet for testing</li>
              </ul>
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
              href={`https://explorer.hyperliquid.xyz/tx/${txHash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="view-on-etherscan"
            >
              View on Hyperliquid Explorer ↗
            </a>
          </div>
        )}
      </div>

      {/* Send Token Modal */}
      {showSendModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h2>Send HYPE</h2>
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
                <label htmlFor="amount">Amount (HYPE)</label>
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
                  onChange={(e) =>
                    setSelectedWalletIndex(parseInt(e.target.value))
                  }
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
                  Selected: {wallets[selectedWalletIndex]?.address}
                </div>
              </div>
              <div className="gas-info">
                <h4>⚠️ Gas Requirements</h4>
                <p>
                  <strong>You need HYPE tokens for gas fees</strong>, not ETH!
                </p>
                <p>
                  Get testnet HYPE from:{' '}
                  <a
                    href="https://faucet.hyperliquid-testnet.xyz/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="faucet-link"
                  >
                    Hyperliquid Testnet Faucet ↗
                  </a>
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
                  disabled={isSending || !recipientAddress || !amount}
                >
                  {isSending ? 'Sending...' : 'Send HYPE'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
