import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { PrivyProvider } from '@privy-io/react-auth';
import { SmartWalletsProvider } from '@privy-io/react-auth/smart-wallets';
import { WagmiProvider } from '@privy-io/wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createConfig, http } from 'wagmi';
import { defineChain } from 'viem';
import { AuthApp } from './components/AuthApp';
import './App.css';

// Create a client for React Query
const queryClient = new QueryClient();

// Define supported chains
const sepoliaTestnet = defineChain({
  id: 11155111,
  name: 'Sepolia',
  network: 'sepolia',
  nativeCurrency: {
    decimals: 18,
    name: 'Ethereum',
    symbol: 'ETH',
  },
  rpcUrls: {
    default: {
      http: ['https://eth-sepolia.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8'],
    },
    public: {
      http: ['https://eth-sepolia.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8'],
    },
  },
  blockExplorers: {
    default: {
      name: 'Etherscan',
      url: 'https://sepolia.etherscan.io',
    },
  },
  testnet: true,
});

const gnosisMainnet = defineChain({
  id: 100,
  name: 'Gnosis',
  network: 'gnosis',
  nativeCurrency: {
    decimals: 18,
    name: 'Gnosis',
    symbol: 'XDAI',
  },
  rpcUrls: {
    default: {
      http: ['https://rpc.gnosischain.com'],
    },
    public: {
      http: ['https://rpc.gnosischain.com'],
    },
  },
  blockExplorers: {
    default: {
      name: 'Gnosis Explorer',
      url: 'https://gnosisscan.io',
    },
  },
  testnet: false,
});

const gnosisTestnet = defineChain({
  id: 10200,
  name: 'Gnosis Testnet',
  network: 'gnosis-testnet',
  nativeCurrency: {
    decimals: 18,
    name: 'Gnosis Testnet',
    symbol: 'XDAI',
  },
  rpcUrls: {
    default: {
      http: ['https://rpc.chiado.gnosis.gateway.fm'],
    },
    public: {
      http: ['https://rpc.chiado.gnosis.gateway.fm'],
    },
  },
  blockExplorers: {
    default: {
      name: 'Gnosis Testnet Explorer',
      url: 'https://gnosis-chiado.blockscout.com',
    },
  },
  testnet: true,
});

const baseSepolia = defineChain({
  id: 84532,
  name: 'Base Sepolia',
  network: 'base-sepolia',
  nativeCurrency: {
    decimals: 18,
    name: 'Ethereum',
    symbol: 'ETH',
  },
  rpcUrls: {
    default: {
      http: ['https://base-sepolia.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8'],
    },
    public: {
      http: ['https://base-sepolia.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8'],
    },
  },
  blockExplorers: {
    default: {
      name: 'BaseScan',
      url: 'https://sepolia.basescan.org',
    },
  },
  testnet: true,
});

const baseMainnet = defineChain({
  id: 8453,
  name: 'Base',
  network: 'base',
  nativeCurrency: {
    decimals: 18,
    name: 'Ethereum',
    symbol: 'ETH',
  },
  rpcUrls: {
    default: {
      http: ['https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8'],
    },
    public: {
      http: ['https://base-mainnet.g.alchemy.com/v2/d2WKh7rAvrjUvaAbIP0P8'],
    },
  },
  blockExplorers: {
    default: {
      name: 'BaseScan',
      url: 'https://basescan.org',
    },
  },
  testnet: false,
});

const hyperevmMainnet = defineChain({
  id: 999,
  name: 'HyperEVM Mainnet',
  network: 'hyperevm-mainnet',
  nativeCurrency: {
    decimals: 18,
    name: 'Ethereum',
    symbol: 'ETH',
  },
  rpcUrls: {
    default: {
      http: ['https://rpc.hyperliquid.xyz/evm'],
    },
    public: {
      http: ['https://rpc.hyperliquid.xyz/evm'],
    },
  },
  blockExplorers: {
    default: {
      name: 'HyperEVM Explorer',
      url: 'https://explorer.hyperevm.com',
    },
  },
  testnet: false,
});

const arbitrumOne = defineChain({
  id: 42161,
  name: 'Arbitrum One',
  network: 'arbitrum',
  nativeCurrency: {
    decimals: 18,
    name: 'Ethereum',
    symbol: 'ETH',
  },
  rpcUrls: {
    default: {
      http: ['https://arb1.arbitrum.io/rpc'],
    },
    public: {
      http: ['https://arb1.arbitrum.io/rpc'],
    },
  },
  blockExplorers: {
    default: {
      name: 'Arbiscan',
      url: 'https://arbiscan.io',
    },
  },
  testnet: false,
});

const config = createConfig({
  chains: [
    hyperevmMainnet,
    sepoliaTestnet,
    baseSepolia,
    baseMainnet,
    gnosisTestnet,
    gnosisMainnet,
    arbitrumOne,
  ], // HyperEVM first as default
  transports: {
    [hyperevmMainnet.id]: http(),
    [sepoliaTestnet.id]: http(),
    [baseSepolia.id]: http(),
    [baseMainnet.id]: http(),
    [gnosisTestnet.id]: http(),
    [gnosisMainnet.id]: http(),
    [arbitrumOne.id]: http(),
  },
  // Force the default chain to be HyperEVM mainnet
  ssr: false,
});

function App() {
  return (
    <PrivyProvider
      appId={process.env.REACT_APP_PRIVY_APP_ID || 'your-app-id'}
      config={{
        // Configure login methods
        loginMethods: ['email', 'wallet', 'google'],
        // Configure embedded wallets for Google users
        embeddedWallets: {
          createOnLogin: 'users-without-wallets',
        },
        // Disable Privy's built-in login modal and customize appearance
        appearance: {
          theme: 'light',
          accentColor: '#676FFF',
          logo: 'https://your-logo-url.com/logo.png',
          showWalletLoginFirst: false,
        },
        // Configure wallet connections
        externalWallets: {
          coinbaseWallet: {
            connectionOptions: 'all',
          },
        },
        // Set default chain to HyperEVM Mainnet
        defaultChain: hyperevmMainnet,
        // Configure supported chains
        supportedChains: [
          hyperevmMainnet,
          sepoliaTestnet,
          baseSepolia,
          baseMainnet,
          gnosisTestnet,
          gnosisMainnet,
          arbitrumOne,
        ],
      }}
    >
      <SmartWalletsProvider
        config={{
          paymasterContext: {
            mode: 'SPONSORED',
            calculateGasLimits: true,
            expiryDuration: 600, // Increase timeout to 10 minutes
            sponsorshipInfo: {
              webhookData: {},
              smartAccountInfo: {
                name: 'BICONOMY',
                version: '2.0.0',
              },
            },
          },
        }}
      >
        <QueryClientProvider client={queryClient}>
          <WagmiProvider config={config}>
            <BrowserRouter>
              <div className="App">
                <AuthApp />
              </div>
            </BrowserRouter>
          </WagmiProvider>
        </QueryClientProvider>
      </SmartWalletsProvider>
    </PrivyProvider>
  );
}

export default App;
