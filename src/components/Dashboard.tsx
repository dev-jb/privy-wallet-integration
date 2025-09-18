import React, { useState, useEffect, useCallback } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useWallets } from '@privy-io/react-auth';
import { useSendTransaction } from '@privy-io/react-auth';
import { useCreateWallet } from '@privy-io/react-auth';
import { useSwitchChain, useChainId, useAccount, useBalance } from 'wagmi';
import { useEIP712Signing } from '../hooks/useEIP712Signing';
import { useProxySession } from '../hooks/useProxySession';
import { useProxyBalance } from '../hooks/useProxyBalance';
import { backendApi } from '../services/backendApi';

export function Dashboard() {
  const { user, logout, ready } = usePrivy();
  const { wallets } = useWallets();
  const { sendTransaction } = useSendTransaction();
  const { createWallet } = useCreateWallet();
  const { switchChain } = useSwitchChain();
  const chainId = useChainId();
  const { connector } = useAccount();
  const {
    createProxyWithSignature,
    transferERC20WithSignature,
    batchApproveAndStakeWithSignature,
  } = useEIP712Signing();
  const { proxyAddress, refreshProxyStatus, clearProxyFromSession } =
    useProxySession();
  const {
    balance: tokenBalance,
    nativeBalance,
    isLoading: isBalanceLoading,
    error: balanceError,
    refetch: refetchBalance,
  } = useProxyBalance(proxyAddress);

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

  // State for proxy wallet management
  const [isCreatingProxy, setIsCreatingProxy] = useState(false);
  const [isLoadingProxyInfo, setIsLoadingProxyInfo] = useState(false);
  const [proxyCreationError, setProxyCreationError] = useState('');
  const [proxyInfo, setProxyInfo] = useState<any>(null);

  // State for ERC20 transfer modal
  const [showERC20Modal, setShowERC20Modal] = useState(false);
  const [erc20Recipient, setErc20Recipient] = useState('');
  const [erc20Amount, setErc20Amount] = useState('');
  const [isTransferringERC20, setIsTransferringERC20] = useState(false);
  const [erc20TxHash, setErc20TxHash] = useState('');

  // State for batch approve and stake modal
  const [showBatchStakeModal, setShowBatchStakeModal] = useState(false);
  const [stakingContractAddress, setStakingContractAddress] = useState('');
  const [stakeAmount, setStakeAmount] = useState('');
  const [isBatchStaking, setIsBatchStaking] = useState(false);
  const [batchStakeTxHash, setBatchStakeTxHash] = useState('');

  // Get token address from environment
  const tokenAddress = process.env.REACT_APP_ERC20_TOKEN_ADDRESS || '';

  // Get the selected wallet from Privy's wallet system
  const selectedWallet = wallets[selectedWalletIndex];

  // Function to refresh proxy info
  const refreshProxyInfo = async (address: string) => {
    try {
      const info = await backendApi.getProxyInfo(address);
      if (info.success && info.data) {
        setProxyInfo({
          address: info.data.address,
          owner: info.data.owners?.[0] || '',
          isDeployed: info.data.deployed || false,
          balance: info.data.balance || '0',
        });
      }
    } catch (error) {
      console.error('Failed to refresh proxy info:', error);
    }
  };

  // Auto-refresh proxy info when proxy wallet is loaded
  useEffect(() => {
    if (proxyAddress) {
      console.log(
        '🔄 Auto-refreshing proxy info for loaded proxy wallet:',
        proxyAddress
      );
      refreshProxyInfo(proxyAddress);
    }
  }, [proxyAddress]);

  const formatAddress = (address: string | undefined) => {
    if (!address) return 'N/A';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    // You could add a toast notification here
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

  const handleSendToken = async () => {
    if (!recipientAddress || !amount || !selectedWallet) return;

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

  // Function to create a proxy wallet using EIP-712 signing
  const handleCreateProxyWallet = async () => {
    if (!selectedWallet) {
      alert('Please select a wallet first');
      return;
    }

    setIsCreatingProxy(true);
    setProxyCreationError('');

    try {
      console.log('Creating proxy wallet for:', selectedWallet.address);
      console.log('Selected wallet object:', selectedWallet);

      // Check if wallet is properly connected
      if (!selectedWallet || !selectedWallet.address) {
        throw new Error(
          'No wallet selected. Please select a wallet and try again.'
        );
      }

      // For external wallets, we trust Privy's wallet state
      // Privy manages the wallet connections, so if the wallet is in the wallets array,
      // it should be properly connected
      if (selectedWallet.walletClientType !== 'privy') {
        console.log('Using external wallet:', selectedWallet.walletClientType);
        // The wallet connection validation will be handled in the signing function
      }

      // For now, we'll use a placeholder verifying contract address
      // In a real implementation, this would be the actual SafeProxyFactory address
      const verifyingContract = '0x0000000000000000000000000000000000000000';

      const result = await createProxyWithSignature(
        selectedWallet.address,
        verifyingContract,
        selectedWallet
      );

      if (result.success) {
        alert(
          `Proxy wallet created successfully! Address: ${result.proxyAddress}`
        );

        // Show loader while fetching proxy info
        setIsLoadingProxyInfo(true);

        // Fetch proxy info
        try {
          const info = await backendApi.getProxyInfo(result.proxyAddress);
          if (info.success && info.data) {
            // Map backend response to frontend structure
            setProxyInfo({
              address: info.data.address,
              owner: info.data.owners?.[0] || selectedWallet.address,
              isDeployed: info.data.deployed || false,
              balance: info.data.balance || '0',
            });
          } else {
            console.warn('Proxy info response was not successful:', info);
            // Set a default proxy info structure
            setProxyInfo({
              address: result.proxyAddress,
              owner: selectedWallet.address,
              isDeployed: false,
              balance: '0',
            });
          }
        } catch (error) {
          console.error('Failed to fetch proxy info:', error);
          // Set a default proxy info structure even if the API call fails
          setProxyInfo({
            address: result.proxyAddress,
            owner: selectedWallet.address,
            isDeployed: false,
            balance: '0',
          });
        } finally {
          setIsLoadingProxyInfo(false);
        }
      } else {
        throw new Error(result.message || 'Failed to create proxy wallet');
      }
    } catch (error) {
      console.error('Failed to create proxy wallet:', error);
      setProxyCreationError((error as Error).message);
      alert('Failed to create proxy wallet: ' + (error as Error).message);
    } finally {
      setIsCreatingProxy(false);
    }
  };

  // Function to transfer ERC20 tokens using EIP-712 signing
  const handleTransferERC20 = async () => {
    console.log('Transfer ERC20 button clicked');
    console.log('proxyAddress:', proxyAddress);
    console.log('tokenAddress:', tokenAddress);
    console.log('erc20Recipient:', erc20Recipient);
    console.log('erc20Amount:', erc20Amount);
    console.log('proxyInfo:', proxyInfo);

    if (!proxyAddress || !erc20Recipient || !erc20Amount) {
      alert('Please fill in all fields');
      return;
    }

    if (!tokenAddress) {
      alert(
        'Token address not configured. Please set REACT_APP_ERC20_TOKEN_ADDRESS environment variable.'
      );
      return;
    }

    if (!selectedWallet) {
      alert('Please select a wallet first');
      return;
    }

    setIsTransferringERC20(true);

    try {
      console.log('Transferring ERC20 tokens...');

      // For now, we'll use a placeholder verifying contract address
      // In a real implementation, this would be the actual proxy address
      const verifyingContract = proxyAddress;

      const result = await transferERC20WithSignature(
        proxyAddress,
        selectedWallet.address,
        tokenAddress,
        erc20Recipient,
        erc20Amount,
        verifyingContract,
        selectedWallet
      );

      if (result.success) {
        setErc20TxHash(result.transactionHash);
        alert(
          `ERC20 transfer successful! Transaction: ${result.transactionHash}`
        );
        setShowERC20Modal(false);
        // Reset form
        setErc20Recipient('');
        setErc20Amount('');
      } else {
        throw new Error(result.message || 'Failed to transfer ERC20 tokens');
      }
    } catch (error) {
      console.error('Failed to transfer ERC20:', error);
      alert('Failed to transfer ERC20: ' + (error as Error).message);
    } finally {
      setIsTransferringERC20(false);
    }
  };

  // Function to batch approve and stake using EIP-712 signing
  const handleBatchApproveAndStake = async () => {
    console.log('Batch Approve and Stake button clicked');
    console.log('proxyAddress:', proxyAddress);
    console.log('tokenAddress:', tokenAddress);
    console.log('stakingContractAddress:', stakingContractAddress);
    console.log('stakeAmount:', stakeAmount);

    if (!proxyAddress || !stakeAmount) {
      alert('Please fill in all required fields');
      return;
    }

    if (!tokenAddress) {
      alert(
        'Token address not configured. Please set REACT_APP_ERC20_TOKEN_ADDRESS environment variable.'
      );
      return;
    }

    if (!selectedWallet) {
      alert('Please select a wallet first');
      return;
    }

    setIsBatchStaking(true);

    try {
      console.log('Executing batch approve and stake...');

      // For now, we'll use a placeholder verifying contract address
      // In a real implementation, this would be the actual proxy address
      const verifyingContract = proxyAddress;

      const result = await batchApproveAndStakeWithSignature(
        proxyAddress,
        selectedWallet.address,
        tokenAddress,
        stakingContractAddress,
        stakeAmount,
        verifyingContract,
        selectedWallet
      );

      if (result.success) {
        setBatchStakeTxHash(result.transactionHash);
        alert(
          `Batch approve and stake successful! Transaction: ${result.transactionHash}`
        );
        setShowBatchStakeModal(false);
        // Reset form
        setStakingContractAddress('');
        setStakeAmount('');
      } else {
        throw new Error(
          result.message || 'Failed to execute batch approve and stake'
        );
      }
    } catch (error) {
      console.error('Failed to batch approve and stake:', error);
      alert('Failed to batch approve and stake: ' + (error as Error).message);
    } finally {
      setIsBatchStaking(false);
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

        {/* Proxy Wallet Management */}
        <div className="info-card">
          <h2>Proxy Wallet Management</h2>
          <div className="proxy-wallet-section">
            {proxyAddress ? (
              <div className="proxy-info">
                <h3>Current Proxy Wallet</h3>
                <div className="proxy-address">
                  <span className="label">Address:</span>
                  <div className="address-container">
                    <span className="value">
                      {formatAddress(proxyAddress || '')}
                    </span>
                    <button
                      onClick={() => copyToClipboard(proxyAddress || '')}
                      className="copy-button"
                      title="Copy proxy address"
                    >
                      📋
                    </button>
                  </div>
                </div>
                {/* Balance Information */}
                <div className="proxy-balance">
                  <h4>Balances</h4>
                  <div className="balance-item">
                    <span className="label">Native Token:</span>
                    <span className="value">
                      {isBalanceLoading ? 'Loading...' : `${nativeBalance} ETH`}
                    </span>
                  </div>
                  <div className="balance-item">
                    <span className="label">ERC20 Token:</span>
                    <span className="value">
                      {isBalanceLoading
                        ? 'Loading...'
                        : `${tokenBalance} TOKENS`}
                    </span>
                    <button
                      onClick={() => refetchBalance()}
                      className="refresh-button"
                      title="Refresh balance"
                    >
                      🔄
                    </button>
                  </div>
                  {balanceError && (
                    <div className="balance-error">
                      <small style={{ color: '#dc3545' }}>{balanceError}</small>
                    </div>
                  )}
                </div>

                {isLoadingProxyInfo ? (
                  <div className="proxy-details">
                    <div className="loading-indicator">
                      <div className="spinner"></div>
                      <span>Loading proxy details...</span>
                    </div>
                  </div>
                ) : (
                  proxyInfo && (
                    <div className="proxy-details">
                      <div className="info-item">
                        <span className="label">Owner:</span>
                        <span className="value">
                          {formatAddress(proxyInfo.owner)}
                        </span>
                      </div>
                      <div className="info-item">
                        <span className="label">Deployed:</span>
                        <span className="value">
                          {proxyInfo.isDeployed ? 'Yes' : 'No'}
                        </span>
                      </div>
                    </div>
                  )
                )}
                <div className="proxy-actions">
                  {/* <button
                    className="action-button"
                    onClick={() => {
                      console.log('🔍 Debug proxy wallet status:');
                      console.log('Current proxy address:', proxyAddress);
                      console.log('Selected wallet:', selectedWallet?.address);
                      console.log(
                        'Session storage keys:',
                        Object.keys(sessionStorage).filter((key) =>
                          key.includes('privy_proxy_wallet')
                        )
                      );
                      console.log(
                        'All session storage:',
                        Object.keys(sessionStorage)
                      );
                      refreshProxyStatus();
                    }}
                    title="Debug proxy wallet linking"
                    style={{ backgroundColor: '#6c757d', marginRight: '10px' }}
                  >
                    🔍 Debug
                  </button> */}
                  {/* <button
                    className="action-button"
                    onClick={() => {
                      console.log('🗑️ Clearing proxy wallet from session...');
                      clearProxyFromSession();
                      console.log(
                        'Proxy wallet cleared. Refresh the page to test auto-creation.'
                      );
                    }}
                    title="Clear proxy wallet from session (for testing)"
                    style={{ backgroundColor: '#dc3545', marginRight: '10px' }}
                  >
                    🗑️ Clear
                  </button> */}
                  <button
                    className="action-button"
                    onClick={() => {
                      console.log(
                        'Transfer ERC20 button clicked, proxyInfo:',
                        proxyInfo
                      );
                      setShowERC20Modal(true);
                    }}
                    disabled={!proxyInfo?.isDeployed}
                    title={
                      !proxyInfo?.isDeployed
                        ? 'Proxy not deployed yet'
                        : 'Transfer ERC20 tokens'
                    }
                  >
                    Transfer ERC20
                  </button>
                  <button
                    className="action-button"
                    onClick={() => {
                      console.log(
                        'Batch Approve and Stake button clicked, proxyInfo:',
                        proxyInfo
                      );
                      setShowBatchStakeModal(true);
                    }}
                    disabled={!proxyInfo?.isDeployed}
                    title={
                      !proxyInfo?.isDeployed
                        ? 'Proxy not deployed yet'
                        : 'Batch approve and stake tokens'
                    }
                    style={{ backgroundColor: '#28a745', marginLeft: '10px' }}
                  >
                    Batch Approve & Stake
                  </button>
                </div>
              </div>
            ) : (
              <div className="no-proxy">
                <p>No proxy wallet created yet</p>
                <button
                  onClick={handleCreateProxyWallet}
                  disabled={isCreatingProxy || wallets.length === 0}
                  className="create-proxy-button"
                >
                  {isCreatingProxy
                    ? 'Creating Proxy...'
                    : 'Create Proxy Wallet'}
                </button>
                {proxyCreationError && (
                  <div className="error-message">
                    Error: {proxyCreationError}
                  </div>
                )}
              </div>
            )}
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
                        : wallet.walletClientType}
                      )
                    </option>
                  ))}
                </select>
                <div className="wallet-info-small">
                  Selected: {selectedWallet?.address || 'No wallet selected'}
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
              <div className="proxy-info-small">
                <h4>Proxy Wallet Info</h4>
                <p>
                  <strong>Proxy Address:</strong>{' '}
                  {formatAddress(proxyAddress || '')}
                </p>
                <p>
                  <strong>Owner:</strong>{' '}
                  {formatAddress(selectedWallet?.address || '')}
                </p>
              </div>
              <div className="gas-info">
                <h4>⚠️ Important Notes</h4>
                <p>
                  <strong>This will use EIP-712 signing</strong> - you'll sign a
                  message instead of sending a transaction directly.
                </p>
                <p>
                  The backend will execute the transfer on your behalf using the
                  signed message.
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
                  disabled={
                    isTransferringERC20 || !erc20Recipient || !erc20Amount
                  }
                >
                  {isTransferringERC20 ? 'Transferring...' : 'Transfer ERC20'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Batch Approve and Stake Modal */}
      {showBatchStakeModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h2>Batch Approve & Stake</h2>
              <button
                className="close-button"
                onClick={() => setShowBatchStakeModal(false)}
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
                <label htmlFor="staking-contract">
                  Staking Contract Address (Optional)
                </label>
                <input
                  id="staking-contract"
                  type="text"
                  placeholder="0x... (leave empty to use default from backend)"
                  value={stakingContractAddress}
                  onChange={(e) => setStakingContractAddress(e.target.value)}
                  className="modal-input"
                />
                <small className="input-note">
                  If not provided, the backend will use the default staking
                  contract address
                </small>
              </div>
              <div className="input-group">
                <label htmlFor="stake-amount">Amount to Stake</label>
                <input
                  id="stake-amount"
                  type="number"
                  step="0.000001"
                  placeholder="100"
                  value={stakeAmount}
                  onChange={(e) => setStakeAmount(e.target.value)}
                  className="modal-input"
                />
              </div>
              <div className="proxy-info-small">
                <h4>Proxy Wallet Info</h4>
                <p>
                  <strong>Proxy Address:</strong>{' '}
                  {formatAddress(proxyAddress || '')}
                </p>
                <p>
                  <strong>Owner:</strong>{' '}
                  {formatAddress(selectedWallet?.address || '')}
                </p>
              </div>
              <div className="gas-info">
                <h4>⚠️ Important Notes</h4>
                <p>
                  <strong>
                    This will batch approve and stake in one transaction
                  </strong>{' '}
                  - you'll sign a message for both operations.
                </p>
                <p>
                  The backend will execute both the approval and staking on your
                  behalf using the signed message.
                </p>
              </div>
              <div className="modal-actions">
                <button
                  className="cancel-button"
                  onClick={() => setShowBatchStakeModal(false)}
                >
                  Cancel
                </button>
                <button
                  className="send-button"
                  onClick={handleBatchApproveAndStake}
                  disabled={isBatchStaking || !stakeAmount}
                  style={{ backgroundColor: '#28a745' }}
                >
                  {isBatchStaking ? 'Staking...' : 'Approve & Stake'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ERC20 Transaction Hash Display */}
      {erc20TxHash && (
        <div className="info-card">
          <h2>Latest ERC20 Transfer</h2>
          <div className="tx-hash">
            <span className="label">Transaction Hash:</span>
            <div className="hash-container">
              <span className="value">{erc20TxHash}</span>
              <button
                onClick={() => copyToClipboard(erc20TxHash)}
                className="copy-button"
                title="Copy transaction hash"
              >
                📋
              </button>
            </div>
          </div>
          <a
            href={`https://explorer.hyperliquid.xyz/tx/${erc20TxHash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="view-on-etherscan"
          >
            View on Hyperliquid Explorer ↗
          </a>
        </div>
      )}

      {/* Batch Stake Transaction Hash Display */}
      {batchStakeTxHash && (
        <div className="info-card">
          <h2>Latest Batch Approve & Stake</h2>
          <div className="tx-hash">
            <span className="label">Transaction Hash:</span>
            <div className="hash-container">
              <span className="value">{batchStakeTxHash}</span>
              <button
                onClick={() => copyToClipboard(batchStakeTxHash)}
                className="copy-button"
                title="Copy transaction hash"
              >
                📋
              </button>
            </div>
          </div>
          <a
            href={`https://explorer.hyperliquid.xyz/tx/${batchStakeTxHash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="view-on-etherscan"
          >
            View on Hyperliquid Explorer ↗
          </a>
        </div>
      )}
    </div>
  );
}
