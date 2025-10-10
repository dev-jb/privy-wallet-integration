import { TypedDataDomain } from 'viem';

// Define the TypedDataField type locally since it's not exported from viem
type TypedDataField = {
  name: string;
  type: string;
};

// Define a more specific domain type for Privy compatibility
type PrivyTypedDataDomain = {
  name?: string;
  version?: string;
  chainId?: number; // Only number, not bigint
  verifyingContract?: string;
};

// EIP-712 domain for proxy creation
export const PROXY_CREATION_DOMAIN: TypedDataDomain = {
  name: 'SafeProxyFactory',
  version: '1.0.0',
  chainId: 999 as const, // Hyperliquid Mainnet
  verifyingContract: '0x0000000000000000000000000000000000000000', // Will be set dynamically
};

// EIP-712 domain for ERC20 transfers
export const TRANSFER_DOMAIN: TypedDataDomain = {
  name: 'SafeProxy',
  version: '1.0.0',
  chainId: 999 as const, // Hyperliquid Mainnet
  verifyingContract: '0x0000000000000000000000000000000000000000', // Will be set dynamically
};

// EIP-712 types for proxy creation
export const PROXY_CREATION_TYPES: Record<string, TypedDataField[]> = {
  CreateProxy: [
    { name: 'owner', type: 'address' },
    { name: 'salt', type: 'uint256' },
  ],
};

// EIP-712 types for ERC20 transfer
export const TRANSFER_TYPES: Record<string, TypedDataField[]> = {
  Transfer: [
    { name: 'to', type: 'address' },
    { name: 'amount', type: 'uint256' },
    { name: 'token', type: 'address' },
    { name: 'nonce', type: 'uint256' },
  ],
};

// Helper function to create EIP-712 message for proxy creation
export function createProxyCreationMessage(
  owner: string,
  salt: string,
  verifyingContract: string
) {
  return {
    domain: {
      ...PROXY_CREATION_DOMAIN,
      verifyingContract,
      chainId: 999, // Ensure it's a number
    } as PrivyTypedDataDomain,
    types: PROXY_CREATION_TYPES,
    primaryType: 'CreateProxy',
    message: {
      owner,
      salt,
    },
  };
}

// Helper function to create EIP-712 message for ERC20 transfer
export function createTransferMessage(
  to: string,
  amount: string,
  token: string,
  nonce: string,
  verifyingContract: string
) {
  return {
    domain: {
      ...TRANSFER_DOMAIN,
      verifyingContract,
      chainId: 999, // Ensure it's a number
    } as PrivyTypedDataDomain,
    types: TRANSFER_TYPES,
    primaryType: 'Transfer',
    message: {
      to,
      amount,
      token,
      nonce,
    },
  };
}
