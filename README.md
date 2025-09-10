# Privy Authentication Demo

A modern React application demonstrating wallet authentication using Privy with MetaMask and email login support.

## Features

- 🔐 **MetaMask Integration** - Connect with MetaMask wallet
- 📧 **Email Authentication** - Sign in with email (creates embedded wallet)
- 🚀 **Hyperliquid Support** - Native HYPE token transfers on Hyperliquid network
- 🎨 **Modern UI** - Beautiful, responsive design
- ⚡ **TypeScript** - Full type safety
- 🔗 **Wallet Management** - View connected wallets and addresses

## Quick Start

### 1. Get Privy App ID

1. Visit [Privy Dashboard](https://dashboard.privy.io/)
2. Create a new app or use an existing one
3. Copy your App ID

### 2. Environment Setup

```bash
# Copy the example environment file
cp env.example .env

# Edit .env and add your Privy App ID
REACT_APP_PRIVY_APP_ID=your-privy-app-id-here
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Start Development Server

```bash
npm start
```

The app will open at `http://localhost:3000`

## Configuration

### Privy App Settings

In your Privy dashboard, make sure to configure:

1. **Login Methods**: Enable "Email" and "Wallet"
2. **Wallet Connections**: Enable "MetaMask"
3. **Embedded Wallets**: Enable for users without wallets
4. **Appearance**: Customize theme and branding

### Supported Networks

The app is configured to work with:

- **Hyperliquid Testnet (Chain ID: 998)** - Default for development
- Hyperliquid Mainnet (Chain ID: 999)

### Getting Testnet Tokens

For testing, you can get free HYPE testnet tokens from the Hyperliquid testnet faucet.

## Project Structure

```
src/
├── components/
│   ├── AuthApp.tsx          # Main auth wrapper
│   ├── LoginComponent.tsx   # Login UI with MetaMask & email
│   └── Dashboard.tsx        # User dashboard
├── App.tsx                  # App with PrivyProvider setup
└── App.css                  # Modern styling
```

## Key Components

### PrivyProvider

Wraps the entire app with Privy authentication context and Wagmi configuration.

### LoginComponent

- MetaMask wallet connection
- Email authentication with embedded wallet creation
- Modern, responsive UI

### Dashboard

- User information display
- Connected wallet management
- Quick action buttons

## Customization

### Styling

Edit `src/App.css` to customize the appearance. The design uses:

- CSS Grid for layouts
- CSS Custom Properties for theming
- Smooth animations and transitions

### Privy Configuration

Modify the `PrivyProvider` config in `src/App.tsx`:

- Appearance settings
- Login methods
- Wallet connections
- Embedded wallet behavior

## Troubleshooting

### Common Issues

1. **"App ID not found" error**

   - Make sure your `.env` file has the correct `REACT_APP_PRIVY_APP_ID`
   - Verify the App ID in your Privy dashboard

2. **MetaMask not connecting**

   - Ensure MetaMask is installed and unlocked
   - Check that the correct network is selected

3. **Email login not working**
   - Verify email login is enabled in your Privy dashboard
   - Check browser console for error messages

### Development Tips

- Use browser dev tools to inspect Privy's authentication state
- Check the Network tab for API calls to Privy
- Enable debug mode in Privy dashboard for detailed logs

## Learn More

- [Privy Documentation](https://docs.privy.io/)
- [Privy React SDK](https://docs.privy.io/guide/react)
- [Wagmi Documentation](https://wagmi.sh/)

## License

MIT
