import React from 'react';
import { PrivyProvider } from '@privy-io/react-auth';
import { WagmiProvider } from '@privy-io/wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createConfig, http } from 'wagmi';
import { defineChain } from 'viem';
import { AuthApp } from './components/AuthApp';
import './App.css';

// Create a client for React Query
const queryClient = new QueryClient();

// Define Hyperliquid chains
const hyperliquidMainnetTest = defineChain({
  id: 999,
  name: 'Hyperliquid',
  network: 'hyperliquid',
  nativeCurrency: {
    decimals: 18,
    name: 'HYPE',
    symbol: 'HYPE',
  },
  rpcUrls: {
    default: {
      http: ['https://api.hyperliquid.xyz'],
    },
    public: {
      http: ['https://api.hyperliquid.xyz'],
    },
  },
  blockExplorers: {
    default: {
      name: 'Hyperliquid Explorer',
      url: 'https://explorer.hyperliquid.xyz',
    },
  },
  testnet: false,
});

const hyperliquidMainnet = defineChain({
  id: 999,
  name: 'Hyperliquid Mainnet',
  network: 'hyperliquid-mainnet',
  nativeCurrency: {
    decimals: 18,
    name: 'HYPE',
    symbol: 'HYPE',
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
      name: 'Hyperliquid Testnet Explorer',
      url: 'https://explorer.hyperliquid.xyz',
    },
  },
  testnet: true,
});

const config = createConfig({
  chains: [hyperliquidMainnet], // Mainnet first as default
  transports: {
    [hyperliquidMainnet.id]: http(),
  },
  // Force the default chain to be Hyperliquid mainnet
  ssr: false,
});

function App() {
  return (
    <PrivyProvider
      appId={process.env.REACT_APP_PRIVY_APP_ID || 'your-app-id'}
      config={{
        // Customize the appearance of your login modal
        appearance: {
          theme: 'light',
          accentColor: '#676FFF',
          logo: 'https://your-logo-url.com/logo.png',
        },
        // Configure embedded wallets
        embeddedWallets: {
          createOnLogin: 'users-without-wallets',
        },
        // Configure login methods
        loginMethods: ['email', 'wallet'],
        // Configure wallet connections
        externalWallets: {
          coinbaseWallet: {
            connectionOptions: 'all',
          },
        },
        // Set default chain to Hyperliquid Mainnet
        defaultChain: hyperliquidMainnet,
        // Configure supported chains
        supportedChains: [hyperliquidMainnet],
      }}
    >
      <QueryClientProvider client={queryClient}>
        <WagmiProvider config={config}>
          <div className="App">
            <AuthApp />
          </div>
        </WagmiProvider>
      </QueryClientProvider>
    </PrivyProvider>
  );
}

export default App;
