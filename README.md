# Gnosis Safe Proxy with Privy Integration

A React application that demonstrates how to create and manage Gnosis Safe proxy wallets using Privy for authentication and EIP-712 signing for secure transactions.

## Overview

This application allows users to:

- Authenticate using Privy (social login, email, or wallet connection)
- Create Gnosis Safe proxy wallets on Hyperliquid Testnet
- Transfer ERC20 tokens through the proxy wallets using EIP-712 signatures
- Manage wallet connections and view balances

## Architecture

### Frontend (React + TypeScript)

- **Privy**: Authentication and wallet management
- **Wagmi**: Ethereum chain interactions
- **EIP-712**: Structured data signing for Safe transactions
- **Backend API**: NestJS service for blockchain operations

### Backend (NestJS)

- **Ethers.js**: Blockchain interactions and signature verification
- **Gnosis Safe**: Smart contract wallet management
- **Relayer Service**: Gasless transactions

## Flow Diagram

```mermaid
graph TD
    A[User Opens App] --> B[Privy Authentication]
    B --> C[Connect Wallet/Login]
    C --> D[Select Wallet]
    D --> E[Create Proxy Wallet]
    E --> F[Backend: Deploy Safe Proxy]
    F --> G[Get Proxy Info]
    G --> H[Transfer ERC20 Modal]
    H --> I[Get Transfer Hash]
    I --> J[Sign EIP-712 Data]
    J --> K[Execute Transfer]
    K --> L[Transaction Complete]
```

## Detailed Flow

### 1. Authentication & Wallet Connection

```typescript
// User authenticates with Privy
const { ready, authenticated, user, login, logout } = usePrivy();

// Connect to Ethereum wallet
const { connectWallet } = useWallets();
```

**What happens:**

- User clicks "Connect Wallet" or uses social login
- Privy handles authentication (Google, Twitter, email, etc.)
- Wallet connection is established
- User's wallet address is available for transactions

### 2. Proxy Wallet Creation

```typescript
const handleCreateProxyWallet = async () => {
  // Generate random salt
  const salt = Math.floor(Math.random() * 1000000).toString();

  // Create simple message for signing
  const message = `Create proxy wallet for owner: ${owner} with salt: ${salt}`;

  // Sign with Privy
  const signature = await signMessage({ message });

  // Call backend to create proxy
  const result = await backendApi.createProxy({
    owner,
    signature,
    salt,
  });
};
```

**Backend Process:**

1. Verifies the signature using `ethers.verifyMessage()`
2. Deploys Gnosis Safe proxy using `SafeProxyFactory`
3. Sets up the proxy with the user as the owner
4. Returns proxy address and transaction hash

### 3. ERC20 Token Transfer

```typescript
const handleTransferERC20 = async () => {
  // Get transaction data from backend
  const hashResponse = await backendApi.getTransferHash({
    proxyAddress,
    tokenAddress,
    to,
    amount,
  });

  // Create EIP-712 typed data for Safe transaction
  const message = {
    domain: {
      chainId: 998,
      verifyingContract: proxyAddress,
    },
    types: {
      SafeTx: [
        { name: 'to', type: 'address' },
        { name: 'value', type: 'uint256' },
        // ... other Safe transaction fields
      ],
    },
    primaryType: 'SafeTx',
    message: txData,
  };

  // Sign the EIP-712 typed data
  const signature = await signTypedData(message);

  // Execute transfer
  const result = await backendApi.transferERC20({
    proxyAddress,
    owner,
    ownerSignature: signature,
    tokenAddress,
    to,
    amount,
  });
};
```

**Backend Process:**

1. Creates Safe transaction data for ERC20 transfer
2. Verifies EIP-712 signature using `ethers.verifyTypedData()`
3. Executes the transaction through the Safe proxy
4. Pays gas fees using relayer wallet
5. Returns transaction hash

## Key Components

### Frontend Components

#### `Dashboard.tsx`

- Main application interface
- Wallet connection management
- Proxy wallet creation
- ERC20 transfer modal
- Balance and status display

#### `useEIP712Signing.ts`

- Custom hook for EIP-712 signing
- Handles both simple message signing (proxy creation) and typed data signing (transfers)
- Manages backend API calls

#### `backendApi.ts`

- TypeScript interfaces for all API requests/responses
- HTTP client for backend communication
- Error handling and response parsing

### Backend Services

#### `ProxyService`

- **`createProxy()`**: Deploys Gnosis Safe proxy wallets
- **`getProxyInfo()`**: Retrieves proxy wallet information
- **`transferERC20()`**: Executes ERC20 transfers through Safe
- **`getTransferHash()`**: Generates transaction data for signing

## Security Features

### EIP-712 Signing

- **Proxy Creation**: Simple message signing for wallet creation
- **Token Transfers**: Structured EIP-712 signing for Safe transactions
- **Signature Verification**: Backend verifies all signatures before execution

### Safe Integration

- **Multi-sig Support**: Built on Gnosis Safe infrastructure
- **Gasless Transactions**: Relayer pays for gas fees
- **Transaction Batching**: Support for complex transaction operations

## Configuration

### Environment Variables

```bash
# Frontend (.env)
REACT_APP_PRIVY_APP_ID=your_privy_app_id
REACT_APP_BACKEND_URL=http://localhost:3000

# Backend (.env)
RPC_URL=your_hyperliquid_testnet_rpc
PRIVATE_KEY=your_relayer_private_key
SAFE_SINGLETON_ADDRESS=0x...
SAFE_PROXY_FACTORY_ADDRESS=0x...
```

### Network Configuration

- **Chain**: Hyperliquid Testnet (Chain ID: 998)
- **RPC**: Configured in `App.tsx` with custom chain definitions
- **Safe Contracts**: Deployed on Hyperliquid Testnet

## API Endpoints

### Proxy Management

- `POST /api/proxy/create` - Create new proxy wallet
- `GET /api/proxy/info/:address` - Get proxy wallet information
- `GET /api/proxy/relayer` - Get relayer information

### Token Transfers

- `POST /api/proxy/transfer-erc20` - Execute ERC20 transfer
- `POST /api/proxy/transfer-hash` - Get transfer transaction data
- `GET /api/proxy/erc20-balance/:address/:token` - Get token balance

## Error Handling

### Frontend

- Form validation for required fields
- Network error handling with user-friendly messages
- Loading states for all async operations
- Console logging for debugging

### Backend

- Signature verification failures
- Insufficient balance errors
- Network connectivity issues
- Safe transaction execution errors

## Testing the Flow

1. **Start the Backend**:

   ```bash
   cd /path/to/proxy-be
   npm run start:dev
   ```

2. **Start the Frontend**:

   ```bash
   npm start
   ```

3. **Test Flow**:
   - Connect wallet using Privy
   - Create a proxy wallet
   - Wait for deployment confirmation
   - Open Transfer ERC20 modal
   - Enter token address, recipient, and amount
   - Sign the EIP-712 transaction
   - Confirm transfer execution

## Troubleshooting

### Common Issues

1. **Transfer ERC20 Button Disabled**

   - Check if proxy is deployed (`isDeployed: true`)
   - Use the "Refresh" button to update proxy info
   - Verify backend is running and accessible

2. **Signature Verification Failed**

   - Ensure you're using the correct wallet that created the proxy
   - Check that the message format matches backend expectations
   - Verify network connection and RPC endpoint

3. **Transaction Fails**
   - Check relayer balance for gas fees
   - Verify token contract address and recipient address
   - Ensure sufficient token balance in proxy wallet

### Debug Information

- Check browser console for detailed logs
- Backend logs show signature verification and transaction details
- Network tab shows API request/response data

## Dependencies

### Frontend

- `@privy-io/react-auth` - Authentication
- `@privy-io/wagmi-connector` - Wallet connection
- `wagmi` - Ethereum interactions
- `viem` - Ethereum utilities
 - `@transak/transak-sdk` - Transak onramp widget
 - `@lifi/sdk` - LI.FI swap routes

### Backend

- `@nestjs/core` - NestJS framework
- `ethers` - Ethereum interactions
- `@gnosis/safe-core-sdk` - Safe integration

## License

MIT License - See LICENSE file for details
