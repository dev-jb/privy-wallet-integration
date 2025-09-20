import React from 'react';

interface RateLimitWarningProps {
  isVisible: boolean;
  onDismiss: () => void;
  onSwitchNetwork: () => void;
}

export function RateLimitWarning({
  isVisible,
  onDismiss,
  onSwitchNetwork,
}: RateLimitWarningProps) {
  if (!isVisible) return null;

  return (
    <div className="rate-limit-warning">
      <div className="warning-header">
        <span className="warning-icon">⚠️</span>
        <h4>Rate Limit Reached</h4>
        <button className="dismiss-button" onClick={onDismiss}>
          ×
        </button>
      </div>

      <div className="warning-content">
        <p>
          The paymaster service is currently rate limited. This happens when too
          many transactions are processed in a short time.
        </p>

        <div className="warning-solutions">
          <h5>Solutions:</h5>
          <ul>
            <li>Wait 5-10 minutes and try again</li>
            <li>Switch to Base Sepolia (better rate limits)</li>
            <li>Use a different network</li>
          </ul>
        </div>

        <div className="warning-actions">
          <button className="switch-network-btn" onClick={onSwitchNetwork}>
            Switch to Base Sepolia
          </button>
          <button className="dismiss-btn" onClick={onDismiss}>
            I'll wait and try later
          </button>
        </div>
      </div>
    </div>
  );
}

