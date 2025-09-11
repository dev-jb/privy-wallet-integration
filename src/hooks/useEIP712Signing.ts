import { useCallback } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { backendApi } from '../services/backendApi';

export function useEIP712Signing() {
  const { signMessage, signTypedData } = usePrivy();

  const createProxyWithSignature = useCallback(
    async (owner: string, verifyingContract: string) => {
      try {
        // Generate a random salt for proxy creation
        const salt = Math.floor(Math.random() * 1000000).toString();

        // Create a simple string message for the backend to verify
        const message = `Create proxy wallet for owner: ${owner} with salt: ${salt}`;

        // Sign the message using signMessage
        const signature = await signMessage({ message });

        // Call backend to create proxy
        const result = await backendApi.createProxy({
          owner,
          signature:
            typeof signature === 'string' ? signature : signature.signature,
          message: message,
        });

        return result;
      } catch (error) {
        console.error('Failed to create proxy with signature:', error);
        throw error;
      }
    },
    [signMessage]
  );

  const transferERC20WithSignature = useCallback(
    async (
      proxyAddress: string,
      owner: string,
      tokenAddress: string,
      to: string,
      amount: string,
      verifyingContract: string
    ) => {
      try {
        // First, get the transfer hash and transaction data from backend
        const hashResponse = await backendApi.getTransferHash({
          proxyAddress,
          tokenAddress,
          to,
          amount,
        });

        if (!hashResponse.success) {
          throw new Error('Failed to get transfer hash');
        }

        const { txData } = hashResponse.data;

        // Create EIP-712 typed data for Safe transaction
        const domain = {
          chainId: 998, // Hyperliquid Testnet
          verifyingContract: proxyAddress,
        };

        const types = {
          SafeTx: [
            { name: 'to', type: 'address' },
            { name: 'value', type: 'uint256' },
            { name: 'data', type: 'bytes' },
            { name: 'operation', type: 'uint8' },
            { name: 'safeTxGas', type: 'uint256' },
            { name: 'baseGas', type: 'uint256' },
            { name: 'gasPrice', type: 'uint256' },
            { name: 'gasToken', type: 'address' },
            { name: 'refundReceiver', type: 'address' },
            { name: 'nonce', type: 'uint256' },
          ],
        };

        const value = {
          to: txData.to,
          value: txData.value,
          data: txData.data,
          operation: txData.operation,
          safeTxGas: txData.safeTxGas,
          baseGas: txData.baseGas,
          gasPrice: txData.gasPrice,
          gasToken: txData.gasToken,
          refundReceiver: txData.refundReceiver,
          nonce: txData.nonce,
        };

        const message = {
          domain,
          types,
          primaryType: 'SafeTx',
          message: value,
        };

        // Sign the EIP-712 typed data
        const signature = await signTypedData(message);

        // Call backend to execute transfer
        const result = await backendApi.transferERC20({
          proxyAddress,
          owner,
          ownerSignature:
            typeof signature === 'string' ? signature : signature.signature,
          tokenAddress,
          to,
          amount,
        });

        return result;
      } catch (error) {
        console.error('Failed to transfer ERC20 with signature:', error);
        throw error;
      }
    },
    [signTypedData]
  );

  return {
    createProxyWithSignature,
    transferERC20WithSignature,
  };
}
