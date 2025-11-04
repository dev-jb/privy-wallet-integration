import React, { useState, useEffect, useCallback } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useWallets } from '@privy-io/react-auth';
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
import { OnrampTransak } from './OnrampTransak';
import { fetchSwapTransactions } from '../utils/backend';

export function Dashboard() {
  const { user, logout, ready } = usePrivy();
  const { wallets } = useWallets();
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
    sendBatchTransactions,
  } = useSmartWallet();

  // Get token address from environment
  const tokenAddress = process.env.REACT_APP_ERC20_TOKEN_ADDRESS || '';
  const hypeToken = (process.env.REACT_APP_HYPE_TOKEN_ADDRESS ||
    '') as `0x${string}`;
  const usdt0Token = (process.env.REACT_APP_USDT0_TOKEN_ADDRESS ||
    '') as `0x${string}`;
  const hyperevmChainId = Number(
    process.env.REACT_APP_HYPEREVM_CHAIN_ID || '999'
  );

  const isHypeNative =
    !hypeToken || hypeToken === '0x0000000000000000000000000000000000000000';

  const {
    data: hypeNativeBalance,
    isLoading: isHypeNativeBalanceLoading,
    refetch: refetchHypeNativeBalance,
  } = useBalance({
    address:
      smartWallet?.address && isHypeNative && chainId === 999
        ? (smartWallet.address as `0x${string}`)
        : undefined,
    chainId: chainId === 999 ? 999 : undefined,
    query: {
      enabled: !!smartWallet?.address && isHypeNative && chainId === 999,
    },
  });

  const {
    data: hypeERC20Balance,
    isLoading: isHypeERC20BalanceLoading,
    refetch: refetchHypeERC20Balance,
  } = useReadContract({
    address:
      !isHypeNative && hypeToken ? (hypeToken as `0x${string}`) : undefined,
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
      smartWallet?.address && !isHypeNative && hypeToken && chainId === 999
        ? [smartWallet.address as `0x${string}`]
        : undefined,
    query: {
      enabled:
        !!hypeToken &&
        !isHypeNative &&
        !!smartWallet?.address &&
        chainId === 999,
    },
  });

  // Use native balance if HYPE is native token, otherwise use ERC20 balance
  const hypeBalance = isHypeNative
    ? hypeNativeBalance?.value
    : hypeERC20Balance;
  const isHypeBalanceLoading = isHypeNative
    ? isHypeNativeBalanceLoading
    : isHypeERC20BalanceLoading;
  const hypeDecimals = isHypeNative ? 18 : 18;
  const refetchHypeBalance = isHypeNative
    ? refetchHypeNativeBalance
    : refetchHypeERC20Balance;

  // Get USDT0 token balance (ERC20 token)
  const {
    data: usdt0Balance,
    isLoading: isUsdt0BalanceLoading,
    refetch: refetchUsdt0Balance,
  } = useReadContract({
    address: usdt0Token,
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
      smartWallet?.address && usdt0Token && chainId === 999
        ? [smartWallet.address as `0x${string}`]
        : undefined,
    query: {
      enabled: !!usdt0Token && !!smartWallet?.address && chainId === 999,
    },
  });

  const { data: usdt0Decimals } = useReadContract({
    address: usdt0Token,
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
      enabled: !!usdt0Token,
    },
  });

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
  const [swapLoading, setSwapLoading] = useState(false);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [swapTxHash, setSwapTxHash] = useState<string | null>(null);
  const [swapAmount, setSwapAmount] = useState<string>('');

  const executeSwap = useCallback(async () => {
    console.log('[Swap] Starting swap execution...');

    if (!smartWallet?.address) {
      const error = 'No smart wallet connected';
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    // Only validate USDT0 token address (must not be zero address)
    if (
      !hypeToken ||
      !usdt0Token ||
      (usdt0Token === '0x0000000000000000000000000000000000000000' &&
        hypeToken === '0x0000000000000000000000000000000000000000')
    ) {
      const error = `Invalid token addresses. HYPE is native token (can use 0x0000...0000), but USDT0 must be a valid ERC20 address. Current: HYPE=${
        hypeToken || 'NOT SET'
      }, USDT0=${usdt0Token || 'NOT SET'}`;
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    // Validate USDT0 is not zero address (since it's an ERC20 token, not native)
    if (usdt0Token === '0x0000000000000000000000000000000000000000') {
      const error =
        'USDT0 token address cannot be zero address. Please set a valid ERC20 token address.';
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    if (!hypeBalance || hypeBalance === BigInt(0)) {
      const error =
        'No HYPE balance to swap. Please ensure you have HYPE tokens in your smart wallet.';
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    // Validate swap amount input
    const swapAmountNum = parseFloat(swapAmount);
    if (!swapAmount || isNaN(swapAmountNum) || swapAmountNum <= 0) {
      const error = 'Please enter a valid swap amount greater than 0';
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    // Convert input amount (ETH) to wei
    const inputAmountWei = BigInt(Math.floor(swapAmountNum * 1e18));
    if (inputAmountWei > hypeBalance) {
      const error = `Insufficient balance. Available: ${formatUnits(
        hypeBalance,
        18
      )} HYPE, Requested: ${swapAmount} HYPE`;
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    const backendUrl = process.env.REACT_APP_BACKEND_URL;
    if (!backendUrl) {
      const error =
        'Backend URL not configured. Please set REACT_APP_BACKEND_URL in .env file.';
      console.error('[Swap Error]', error);
      setSwapError(error);
      return;
    }

    try {
      setSwapLoading(true);
      setSwapError(null);
      setSwapTxHash(null);

      // Use input amount in wei
      const amountWei = String(inputAmountWei);
      console.log('[Swap] Parameters:', {
        fromToken: hypeToken,
        toToken: usdt0Token,
        amountWei,
        chainId: hyperevmChainId,
        fromAddress: smartWallet.address,
        backendUrl,
      });

      // Call backend to get swap route
      console.log('[Swap] Calling backend API...');
      const backendResponse = await fetchSwapTransactions({
        fromToken: hypeToken,
        toToken: usdt0Token,
        amountWei,
        chainId: hyperevmChainId,
        fromAddress: smartWallet.address,
      });

      console.log('[Swap] Backend response:', {
        transactionCount: backendResponse.transactions.length,
        routeId: backendResponse.routeId,
      });

      // Execute transactions via Privy smart wallet (user signs)
      console.log('[Swap] Executing transactions via Privy smart wallet...');
      const txHash = await sendBatchTransactions(
        backendResponse.transactions.map((t) => {
          // Convert hex value to decimal string (ether units) if value exists
          // Backend returns value in hex format (e.g., "0x38d7ea4c68000")
          // parseEther expects decimal string (e.g., "0.001")
          let valueStr: string | undefined;
          if (t.value) {
            // Check if value is hex string
            if (t.value.startsWith('0x')) {
              // Convert hex to BigInt (wei), then to ether string
              const weiValue = BigInt(t.value);
              valueStr = formatUnits(weiValue, 18); // Convert wei to ether string
            } else {
              // Already a decimal string, use as-is
              valueStr = t.value;
            }
          }

          return {
            to: t.to,
            data: t.data,
            value: valueStr,
          };
        }),
        (h: string) => {
          console.log('[Swap] Transaction submitted:', h);
          setSwapTxHash(h);
          // Refresh balances after successful swap
          setTimeout(() => {
            refetchHypeBalance();
            refetchUsdt0Balance();
            refetchSmartWalletERC20();
          }, 3000); // Wait 3 seconds for transaction to be indexed
        },
        (e: string) => {
          console.error('[Swap] Transaction error:', e);
          setSwapError(e);
        }
      );

      if (txHash) {
        console.log('[Swap] Swap completed successfully:', txHash);
        setSwapTxHash(txHash);
      }
    } catch (e: any) {
      const errorMessage = e?.message || 'Swap failed';
      console.error('[Swap] Error:', e);
      setSwapError(errorMessage);
    } finally {
      setSwapLoading(false);
    }
  }, [
    smartWallet?.address,
    hypeToken,
    usdt0Token,
    hyperevmChainId,
    hypeBalance,
    swapAmount,
    sendBatchTransactions,
    refetchHypeBalance,
    refetchUsdt0Balance,
    refetchSmartWalletERC20,
  ]);

  const [isSwitchingNetwork, setIsSwitchingNetwork] = useState(false);

  // State for smart wallet creation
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

  // Note: Wallet creation is handled automatically by Privy's embeddedWallets config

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

  // Note: Smart wallets are created automatically by Privy when needed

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

      {/* Onramp: Transak. Not used for now */}
      <div className="info-card">
        <h2>Buy Crypto</h2>
        <OnrampTransak
          onSuccess={() => {
            refreshSmartWallet();
            refetchSmartWalletERC20();
          }}
        />
      </div>

      {/* Swap: HYPE -> USDT0 */}
      <div className="info-card">
        <h2>Swap HYPE → USDT0</h2>
        {(!hypeToken ||
          !usdt0Token ||
          usdt0Token === '0x0000000000000000000000000000000000000000') && (
          <div
            style={{
              marginBottom: '16px',
              padding: '12px',
              backgroundColor: '#fff3cd',
              borderRadius: '4px',
              border: '1px solid #ffc107',
              color: '#856404',
            }}
          >
            <strong>Configuration Required:</strong>
            <br />
            Please set USDT0 token address in your .env file:
            <br />• REACT_APP_HYPE_TOKEN_ADDRESS (currently:{' '}
            {hypeToken || 'NOT SET'} - can be 0x0000...0000 for native token)
            <br />• REACT_APP_USDT0_TOKEN_ADDRESS (currently:{' '}
            {usdt0Token || 'NOT SET'} - must be valid ERC20 address)
          </div>
        )}
        <div className="smart-wallet-balance">
          {hypeBalance !== undefined && (
            <div className="balance-item">
              <span className="label">HYPE Balance (Native):</span>
              <span className="value">
                {isHypeBalanceLoading
                  ? 'Loading...'
                  : `${formatUnits(hypeBalance, 18)} HYPE`}
              </span>
            </div>
          )}

          {usdt0Balance !== undefined && (
            <div className="balance-item" style={{ marginTop: '8px' }}>
              <span className="label">USDT0 Balance:</span>
              <span className="value">
                {isUsdt0BalanceLoading
                  ? 'Loading...'
                  : `${formatUnits(usdt0Balance, usdt0Decimals || 18)} USDT0`}
              </span>
            </div>
          )}
        </div>
        <div style={{ marginBottom: '16px' }}>
          <label
            htmlFor="swap-amount"
            style={{
              display: 'block',
              marginBottom: '8px',
              fontWeight: 'bold',
            }}
          >
            Swap Amount (HYPE):
          </label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              id="swap-amount"
              type="number"
              step="0.000000000000000001"
              min="0"
              max={hypeBalance ? formatUnits(hypeBalance, 18) : undefined}
              placeholder="0.0"
              value={swapAmount}
              onChange={(e) => {
                const value = e.target.value;
                // Allow empty, numbers, and one decimal point
                if (value === '' || /^\d*\.?\d*$/.test(value)) {
                  setSwapAmount(value);
                  setSwapError(null); // Clear error when user types
                }
              }}
              disabled={
                swapLoading || !hypeBalance || hypeBalance === BigInt(0)
              }
              style={{
                flex: 1,
                padding: '10px',
                fontSize: '16px',
                border: '1px solid #ddd',
                borderRadius: '4px',
              }}
            />
            <button
              type="button"
              onClick={() => {
                if (hypeBalance) {
                  setSwapAmount(formatUnits(hypeBalance, 18));
                }
              }}
              disabled={
                swapLoading || !hypeBalance || hypeBalance === BigInt(0)
              }
              style={{
                padding: '10px 16px',
                fontSize: '14px',
                backgroundColor: '#f0f0f0',
                border: '1px solid #ddd',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Max
            </button>
          </div>
          {hypeBalance && (
            <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
              Available: {formatUnits(hypeBalance, 18)} HYPE
            </div>
          )}
        </div>

        <div className="actions-row">
          <button
            className="action-button"
            disabled={
              swapLoading ||
              !hypeBalance ||
              hypeBalance === BigInt(0) ||
              !hypeToken ||
              !usdt0Token ||
              !process.env.REACT_APP_BACKEND_URL ||
              !swapAmount ||
              parseFloat(swapAmount) <= 0
            }
            onClick={executeSwap}
          >
            {swapLoading ? 'Swapping...' : 'Swap HYPE → USDT0'}
          </button>
        </div>
        {swapError && (
          <div
            className="error-text"
            style={{
              marginTop: '12px',
              color: '#dc3545',
              padding: '12px',
              backgroundColor: '#f8d7da',
              borderRadius: '4px',
              border: '1px solid #f5c6cb',
            }}
          >
            <strong>Error:</strong> {swapError}
          </div>
        )}
        {swapTxHash && (
          <div className="tx-hash" style={{ marginTop: '12px' }}>
            <span className="label">Swap Tx:</span>
            <span className="value">{swapTxHash}</span>
            <a
              href={`https://hyperevmscan.io/tx/${swapTxHash}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ marginLeft: '8px' }}
            >
              View on Explorer ↗
            </a>
          </div>
        )}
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
                <p>
                  Smart wallet will be created automatically when you perform
                  your first transaction
                </p>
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
