# EIP-712 Integration with Privy and Backend

This document explains how the Privy frontend now integrates with your backend using EIP-712 signing for proxy wallet creation and ERC20 transfers.

## Overview

The application now uses EIP-712 signing instead of direct blockchain transactions. Users sign structured messages that are then sent to your backend, which executes the actual transactions on their behalf.

## Architecture

```
Frontend (Privy) → EIP-712 Signing → Backend API → Blockchain Transaction
```

## New Features

### 1. Proxy Wallet Creation

- Users can create proxy wallets using EIP-712 signing
- The frontend generates a structured message with owner address and salt
- User signs the message with their Privy wallet
- Backend receives the signature and creates the proxy wallet

### 2. ERC20 Token Transfers

- Users can transfer ERC20 tokens through their proxy wallet
- Frontend requests a transfer hash and nonce from backend
- User signs an EIP-712 message with transfer details
- Backend executes the transfer using the signed message

## Backend Integration

The frontend expects your backend to be running at `http://localhost:3000` (configurable via `REACT_APP_BACKEND_URL`).

### Required Endpoints

1. **POST /proxy/create**

   - Creates a new proxy wallet
   - Expects: `{ owner, signature, message }`
   - Returns: `{ success, proxyAddress, transactionHash, salt, message }`

2. **POST /proxy/get-transfer-hash**

   - Gets transfer hash and nonce for EIP-712 signing
   - Expects: `{ proxyAddress, tokenAddress, to, amount }`
   - Returns: `{ success, data: { hash, nonce }, message }`

3. **POST /proxy/transfer-erc20**

   - Executes ERC20 transfer using signed message
   - Expects: `{ proxyAddress, owner, ownerSignature, tokenAddress, to, amount }`
   - Returns: `{ success, transactionHash, message }`

4. **GET /proxy/info/:address**
   - Gets proxy wallet information
   - Returns: `{ success, data: { address, owner, isDeployed, balance } }`

## EIP-712 Message Structure

### Proxy Creation

```typescript
{
  domain: {
    name: 'SafeProxyFactory',
    version: '1.0.0',
    chainId: 998, // Hyperliquid Testnet
    verifyingContract: '0x...' // SafeProxyFactory address
  },
  types: {
    CreateProxy: [
      { name: 'owner', type: 'address' },
      { name: 'salt', type: 'uint256' }
    ]
  },
  primaryType: 'CreateProxy',
  message: {
    owner: '0x...',
    salt: '123456'
  }
}
```

### ERC20 Transfer

```typescript
{
  domain: {
    name: 'SafeProxy',
    version: '1.0.0',
    chainId: 998, // Hyperliquid Testnet
    verifyingContract: '0x...' // Proxy address
  },
  types: {
    Transfer: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'token', type: 'address' },
      { name: 'nonce', type: 'uint256' }
    ]
  },
  primaryType: 'Transfer',
  message: {
    to: '0x...',
    amount: '1000000000000000000',
    token: '0x...',
    nonce: '1'
  }
}
```

## Setup Instructions

1. **Environment Variables**

   ```bash
   # Copy the example environment file
   cp env.example .env

   # Edit .env with your configuration
   REACT_APP_PRIVY_APP_ID=your-privy-app-id
   REACT_APP_BACKEND_URL=http://localhost:3000
   ```

2. **Start Backend**

   ```bash
   cd /Users/jenishbdao/myfiles/playground/gnosis-safe-proxy/proxy-app-bkp/proxy-be
   npm install
   npm run start:dev
   ```

3. **Start Frontend**
   ```bash
   cd /Users/jenishbdao/myfiles/playground/gnosis-safe-proxy/privy
   npm install
   npm start
   ```

## Usage Flow

1. **Connect Wallet**: User connects their wallet using Privy
2. **Create Proxy**: User clicks "Create Proxy Wallet" and signs the EIP-712 message
3. **Transfer Tokens**: User fills out the ERC20 transfer form and signs the transfer message
4. **Backend Execution**: Backend receives the signed message and executes the transaction

## Security Considerations

- EIP-712 messages are structured and human-readable
- Users can verify what they're signing before approval
- Backend validates signatures before executing transactions
- Nonce system prevents replay attacks

## Testing

1. Make sure your backend is running and accessible
2. Connect a wallet with some test tokens
3. Create a proxy wallet
4. Try transferring ERC20 tokens through the proxy

## Troubleshooting

- **Backend Connection Issues**: Check that `REACT_APP_BACKEND_URL` is correct
- **Signing Failures**: Ensure the wallet is connected and on the correct network
- **Transaction Failures**: Check backend logs for detailed error messages

## Files Modified

- `src/utils/eip712.ts` - EIP-712 message structures
- `src/services/backendApi.ts` - Backend API client
- `src/hooks/useEIP712Signing.ts` - EIP-712 signing hook
- `src/components/Dashboard.tsx` - Updated UI with proxy management
- `src/App.css` - New styles for proxy components
- `env.example` - Added backend URL configuration
