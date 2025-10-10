import { useState } from 'react';
import { ConnectedWallet, usePrivy } from '@privy-io/react-auth';
import { backendApi, BatchTransactionItem } from '../services/backendApi';

export const useBatchTransaction = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { signTypedData } = usePrivy();

  const executeBatchTransaction = async (
    proxyAddress: string,
    owner: string,
    transactions: BatchTransactionItem[],
    verifyingContract: string,
    wallet: ConnectedWallet
  ) => {
    setIsLoading(true);
    setError(null);

    try {
      console.log('Starting batch transaction process...');
      console.log('Proxy Address:', proxyAddress);
      console.log('Owner:', owner);
      console.log('Transactions:', transactions);

      // Step 1: Get the transaction hash that needs to be signed
      const hashResponse = await backendApi.getBatchTransactionHash({
        proxyAddress,
        transactions,
      });

      if (!hashResponse.success) {
        throw new Error('Failed to get batch transaction hash');
      }

      const { transactionHash, txData } = hashResponse.data;
      console.log('Transaction hash to sign:', transactionHash);

      // Step 2: Create EIP-712 typed data for signing (matching working transferERC20)
      const domain = {
        chainId: 999, // Hyperliquid Mainnet
        verifyingContract: verifyingContract,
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

      console.log('Frontend EIP-712 Batch Transaction Signing Details:');
      console.log(
        'Domain:',
        JSON.stringify(
          domain,
          (key, value) =>
            typeof value === 'bigint' ? value.toString() : value,
          2
        )
      );
      console.log('Types:', JSON.stringify(types, null, 2));
      console.log(
        'Value:',
        JSON.stringify(
          value,
          (key, value) =>
            typeof value === 'bigint' ? value.toString() : value,
          2
        )
      );
      console.log('Owner address:', owner);

      // Step 3: Sign the typed data using Privy's signTypedData
      const typedData = {
        domain,
        types,
        primaryType: 'SafeTx' as const,
        message: value,
      };

      console.log('Signing typed data:', typedData);

      const signatureResult = await signTypedData(typedData, {
        address: wallet.address,
        uiOptions: {
          showWalletUIs: false,
        },
      });

      const signature =
        typeof signatureResult === 'string'
          ? signatureResult
          : signatureResult.signature;
      console.log('Signature obtained:', signature);

      // Step 4: Execute the batch transaction with the signature
      const executeResponse = await backendApi.executeBatchTransaction({
        proxyAddress,
        owner,
        ownerSignature: signature,
        transactions,
      });

      console.log('Batch transaction executed:', executeResponse);

      return {
        success: true,
        transactionHash: executeResponse.transactionHash,
        gasUsed: executeResponse.gasUsed,
      };
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Unknown error occurred';
      console.error('Batch transaction failed:', errorMessage);
      setError(errorMessage);
      return {
        success: false,
        message: errorMessage,
      };
    } finally {
      setIsLoading(false);
    }
  };

  const executeBatchStake = async (
    proxyAddress: string,
    owner: string,
    stakingContract: string,
    tokenAddress: string,
    amounts: string[],
    recipients: string[] | undefined,
    verifyingContract: string,
    wallet: ConnectedWallet
  ) => {
    setIsLoading(true);
    setError(null);

    try {
      console.log('Starting batch stake process...');
      console.log('Proxy Address:', proxyAddress);
      console.log('Owner:', owner);
      console.log('Staking Contract:', stakingContract);
      console.log('Token Address:', tokenAddress);
      console.log('Amounts:', amounts);
      console.log('Recipients:', recipients);

      // For batch stake, we'll use the dedicated batch stake hash endpoint
      // This ensures the frontend and backend generate exactly the same transaction hash

      console.log('Getting batch stake transaction hash from backend...');

      // Step 1: Get the transaction hash that needs to be signed using the dedicated endpoint
      const hashResponse = await backendApi.getBatchStakeTransactionHash({
        proxyAddress,
        stakingContract,
        tokenAddress,
        amounts,
        recipients,
      });

      if (!hashResponse.success) {
        throw new Error('Failed to get batch stake transaction hash');
      }

      const { transactionHash, txData } = hashResponse.data;
      console.log('Batch stake transaction hash to sign:', transactionHash);

      // Step 2: Create EIP-712 typed data for signing (matching working transferERC20)
      const domain = {
        chainId: 999, // Hyperliquid Mainnet
        verifyingContract: verifyingContract,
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

      console.log('Frontend EIP-712 Batch Stake Signing Details:');
      console.log(
        'Domain:',
        JSON.stringify(
          domain,
          (key, value) =>
            typeof value === 'bigint' ? value.toString() : value,
          2
        )
      );
      console.log('Types:', JSON.stringify(types, null, 2));
      console.log(
        'Value:',
        JSON.stringify(
          value,
          (key, value) =>
            typeof value === 'bigint' ? value.toString() : value,
          2
        )
      );
      console.log('Owner address:', owner);

      // Step 3: Sign the typed data using Privy's signTypedData
      const typedData = {
        domain,
        types,
        primaryType: 'SafeTx' as const,
        message: value,
      };

      console.log('Signing batch stake typed data:', typedData);

      const signatureResult = await signTypedData(typedData, {
        address: wallet.address,
        uiOptions: {
          showWalletUIs: false,
        },
      });

      const signature =
        typeof signatureResult === 'string'
          ? signatureResult
          : signatureResult.signature;
      console.log('Batch stake signature obtained:', signature);

      // Execute the batch stake with the signature
      const executeResponse = await backendApi.executeBatchStake({
        proxyAddress,
        owner,
        ownerSignature: signature,
        stakingContract,
        tokenAddress,
        amounts,
        recipients,
      });

      console.log('Batch stake executed:', executeResponse);

      return {
        success: true,
        transactionHash: executeResponse.transactionHash,
        gasUsed: executeResponse.gasUsed,
      };
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Unknown error occurred';
      console.error('Batch stake failed:', errorMessage);
      setError(errorMessage);
      return {
        success: false,
        message: errorMessage,
      };
    } finally {
      setIsLoading(false);
    }
  };

  return {
    executeBatchTransaction,
    executeBatchStake,
    isLoading,
    error,
  };
};
