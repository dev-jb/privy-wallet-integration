import React from 'react';

interface TransactionStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLoading: boolean;
  isSuccess: boolean;
  isError: boolean;
  error: string | null;
  txHash: string | null;
  chainId: number;
}

export function TransactionStatusModal({
  isOpen,
  onClose,
  isLoading,
  isSuccess,
  isError,
  error,
  txHash,
  chainId,
}: TransactionStatusModalProps) {
  if (!isOpen) return null;

  const getExplorerUrl = (txHash: string, chainId: number) => {
    switch (chainId) {
      case 11155111: // Sepolia
        return `https://sepolia.etherscan.io/tx/${txHash}`;
      case 84532: // Base Sepolia
        return `https://sepolia.basescan.org/tx/${txHash}`;
      case 10200: // Gnosis Testnet
        return `https://gnosis-chiado.blockscout.com/tx/${txHash}`;
      case 100: // Gnosis Mainnet
        return `https://gnosisscan.io/tx/${txHash}`;
      default:
        return `#`;
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Transaction Status</h3>
          <button className="close-button" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="modal-body">
          {isLoading && (
            <div className="status-loading">
              <div className="spinner"></div>
              <p>Processing transaction...</p>
              <p className="status-subtitle">This may take up to 60 seconds</p>
            </div>
          )}

          {isSuccess && txHash && (
            <div className="status-success">
              <div className="success-icon">✅</div>
              <p>Transaction successful!</p>
              <div className="tx-hash">
                <p>Transaction Hash:</p>
                <code>
                  {txHash.slice(0, 10)}...{txHash.slice(-8)}
                </code>
              </div>
              <a
                href={getExplorerUrl(txHash, chainId)}
                target="_blank"
                rel="noopener noreferrer"
                className="explorer-link"
              >
                View on Explorer →
              </a>
            </div>
          )}

          {isError && (
            <div className="status-error">
              <div className="error-icon">❌</div>
              <p>Transaction failed</p>
              <div className="error-message">
                <p>{error}</p>
              </div>
              <button className="retry-button" onClick={onClose}>
                Try Again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

