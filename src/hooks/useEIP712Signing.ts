import { useCallback } from 'react';
import { usePrivy, useSignMessage } from '@privy-io/react-auth';
import { backendApi } from '../services/backendApi';

export function useEIP712Signing() {
  const { signTypedData } = usePrivy();
  const { signMessage } = useSignMessage();

  const createProxyWithSignature = useCallback(
    async (owner: string, verifyingContract: string, walletClient: any) => {
      try {
        // Use Privy's signMessage for both embedded and external wallets
        // This is the recommended approach according to Privy documentation
        const signMessageByWalletType = async (
          message: string,
          walletClient: any
        ) => {
          console.log('Signing message with wallet:', walletClient);
          console.log('Wallet type:', walletClient?.walletClientType);
          console.log('Wallet address:', walletClient?.address);

          // Use Privy's signMessage with the specific wallet address
          // This works for both embedded and external wallets
          return await signMessage(
            { message },
            {
              address: walletClient.address, // Specify the wallet to use for signing
            }
          );
        };

        // Generate a random salt for proxy creation
        const salt = Math.floor(Math.random() * 1000000).toString();

        // Create a simple string message for the backend to verify
        const message = `Create proxy wallet for owner: ${owner} with salt: ${salt}`;

        // Sign the message using the appropriate method based on wallet type
        const signature = await signMessageByWalletType(message, walletClient);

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
      verifyingContract: string,
      walletClient: any
    ) => {
      try {
        // Helper function to sign typed data based on wallet type
        // Use Privy's signTypedData for both embedded and external wallets
        // This is the recommended approach according to Privy documentation
        const signTypedDataByWalletType = async (
          typedData: any,
          walletClient: any
        ) => {
          console.log('Signing typed data with wallet:', walletClient);
          console.log('Wallet type:', walletClient?.walletClientType);
          console.log('Wallet address:', walletClient?.address);

          // Use Privy's signTypedData with the specific wallet address
          // This works for both embedded and external wallets
          // Disable UI popup for background signing
          return await signTypedData(typedData, {
            address: walletClient.address,
            uiOptions: {
              showWalletUIs: false,
            },
          });
        };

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

        // Sign the EIP-712 typed data using the appropriate method based on wallet type
        const signature = await signTypedDataByWalletType(
          message,
          walletClient
        );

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

  const batchApproveAndStakeWithSignature = useCallback(
    async (
      proxyAddress: string,
      owner: string,
      tokenAddress: string,
      stakingContractAddress: string | undefined,
      amount: string,
      verifyingContract: string,
      walletClient: any
    ) => {
      try {
        // Helper function to sign typed data based on wallet type
        const signTypedDataByWalletType = async (
          typedData: any,
          walletClient: any
        ) => {
          console.log(
            'Signing batch approve and stake typed data with wallet:',
            walletClient
          );
          console.log('Wallet type:', walletClient?.walletClientType);
          console.log('Wallet address:', walletClient?.address);

          // Use Privy's signTypedData with the specific wallet address
          // This works for both embedded and external wallets
          // Disable UI popup for background signing
          return await signTypedData(typedData, {
            address: walletClient.address,
            uiOptions: {
              showWalletUIs: false,
            },
          });
        };

        // First, get the batch hash and transaction data from backend
        const hashResponse = await backendApi.getApproveAndStakeHash({
          proxyAddress,
          tokenAddress,
          ...(stakingContractAddress && { stakingContractAddress }),
          amount,
        });

        if (!hashResponse.success) {
          throw new Error('Failed to get batch approve and stake hash');
        }

        const { txData } = hashResponse.data;

        // Create EIP-712 typed data for Safe MultiSend transaction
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

        // Sign the EIP-712 typed data using the appropriate method based on wallet type
        const signature = await signTypedDataByWalletType(
          message,
          walletClient
        );

        // Call backend to execute batch approve and stake
        const result = await backendApi.batchApproveAndStake({
          proxyAddress,
          owner,
          ownerSignature:
            typeof signature === 'string' ? signature : signature.signature,
          tokenAddress,
          ...(stakingContractAddress && { stakingContractAddress }),
          amount,
        });

        return result;
      } catch (error) {
        console.error(
          'Failed to batch approve and stake with signature:',
          error
        );
        throw error;
      }
    },
    [signTypedData]
  );

  return {
    createProxyWithSignature,
    transferERC20WithSignature,
    batchApproveAndStakeWithSignature,
  };
}
