# Privy Smart Wallet Implementation for Multi-Chain Support

This project implements Privy smart wallets for multiple EVM-compatible networks (Sepolia Testnet, Gnosis Chain, and Gnosis Testnet) without requiring a backend. The smart wallets are powered by Gnosis Safe and provide advanced features like transaction batching, gas sponsorship, and programmable account abstraction.

## Features

- **Smart Wallet Management**: Create and manage Gnosis Safe smart wallets
- **Multi-Chain Support**: Works on Sepolia Testnet, Gnosis Chain, and Gnosis Testnet
- **Direct Transactions**: Send ETH/XDAI and ERC20 tokens directly from smart wallets
- **Batch Transactions**: Execute multiple transactions in a single batch
- **No Backend Required**: All operations are handled client-side through Privy
- **Network Switching**: Easy switching between supported networks
- **Gas Sponsorship**: Optional gas sponsorship through Privy's paymaster integration

## Setup Instructions

### 1. Privy Dashboard Configuration

Before running the application, you need to configure smart wallets in the Privy Dashboard:

1. Go to [Privy Dashboard](https://dashboard.privy.io/)
2. Navigate to **Embedded Wallets** > **Smart Wallets**
3. Enable smart wallets and select **Safe** as the account provider
4. Configure the following networks:
   - **Sepolia Testnet** (ID: 11155111) - Default
   - **Gnosis Testnet** (ID: 10200)
   - **Gnosis Chain** (ID: 100) - Optional for mainnet
5. Optionally configure a paymaster URL for gas sponsorship

### 2. Environment Configuration

Copy the environment example file and configure your settings:

```bash
cp env.example .env
```

Update the following variables in `.env`:

```env
# Your Privy App ID from the dashboard
REACT_APP_PRIVY_APP_ID=your-privy-app-id-here

# ERC20 token address for testing (optional)
REACT_APP_ERC20_TOKEN_ADDRESS=0x1234567890123456789012345678901234567890
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Run the Application

```bash
npm start
```

## Smart Wallet Features

### Creating Smart Wallets

Smart wallets are automatically created when users log in (if configured in the dashboard). You can also create additional smart wallets using the "Create Smart Wallet" button in the dashboard.

### Sending Native Tokens

1. Click "Send ETH" or "Send XDAI" in the smart wallet section (depending on network)
2. Enter recipient address and amount
3. Confirm the transaction
4. The smart wallet will handle gas fees automatically

### ERC20 Token Transfers

1. Click "Transfer ERC20" in the smart wallet section
2. Enter recipient address and amount
3. The smart wallet will execute the ERC20 transfer
4. Gas fees are paid by the smart wallet

### Batch Transactions

1. Click "Batch Transactions" in the smart wallet section
2. Add multiple transactions with different recipients and amounts
3. Execute all transactions in a single batch
4. This reduces gas costs and improves efficiency

## Technical Implementation

### Smart Wallet Hook (`useSmartWallet.ts`)

The `useSmartWallet` hook provides:

- Smart wallet information and balance
- Native token sending capabilities
- ERC20 token transfer functionality
- Batch transaction execution

### Transaction Hook (`useSmartWalletTransactions.ts`)

The `useSmartWalletTransactions` hook provides:

- Transaction execution with error handling
- Batch transaction management
- Transaction status tracking

### Key Components

- **Dashboard**: Main interface for smart wallet management
- **Smart Wallet Info**: Displays wallet address, balance, and status
- **Transaction Modals**: UI for sending tokens and batch transactions

## Network Configuration

The application supports multiple networks:

- **Sepolia Testnet** (ID: 11155111): Default testnet for development
- **Gnosis Testnet** (ID: 10200): Alternative testnet
- **Gnosis Chain** (ID: 100): Mainnet for production

The application automatically switches to Sepolia Testnet when loaded, but users can easily switch between networks using the network switcher buttons.

## Gas and Faucets

### Testnet Tokens

- **Sepolia ETH**: Get testnet ETH from [Sepolia Faucet](https://sepoliafaucet.com/)
- **Gnosis XDAI**: Get testnet XDAI from [Gnosis Testnet Faucet](https://gnosis-faucet.com/)

### Gas Sponsorship

If configured in the Privy Dashboard, gas fees can be sponsored by your application, allowing users to transact without holding native tokens for gas.

## Troubleshooting

### Smart Wallet Not Created

1. Ensure smart wallets are enabled in the Privy Dashboard
2. Check that supported networks are configured (Sepolia, Gnosis)
3. Verify your Privy App ID is correct

### Transaction Failures

1. Ensure the smart wallet has sufficient ETH/XDAI for gas
2. Check that you're on a supported network (Sepolia or Gnosis Testnet)
3. Verify recipient addresses are valid

### Network Issues

1. The application automatically switches to Sepolia Testnet by default
2. Use the network switcher buttons to change networks
3. Ensure your wallet supports the selected network

## Development

### Adding New Features

1. Extend the `useSmartWallet` hook for new functionality
2. Update the Dashboard component with new UI elements
3. Add new transaction types in `useSmartWalletTransactions`

### Testing

1. Use Sepolia Testnet or Gnosis Testnet for testing
2. Get testnet tokens from the appropriate faucets
3. Test with different ERC20 tokens on both networks

## Security Considerations

- Smart wallets are secured by Privy's infrastructure
- Private keys are managed by Privy's embedded signers
- All transactions are signed client-side
- No backend is required, reducing attack surface

## Support

For issues related to:

- **Privy Integration**: Check [Privy Documentation](https://docs.privy.io/)
- **Gnosis Safe**: Check [Safe Documentation](https://docs.safe.global/)
- **Gnosis Chain**: Check [Gnosis Documentation](https://docs.gnosis.io/)

## License

This project is for educational and development purposes. Please ensure compliance with all applicable licenses and regulations.
