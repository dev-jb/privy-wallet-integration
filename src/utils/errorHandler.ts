/**
 * Error handling utilities for ERC-4337 and bridge transactions
 */

// Common ERC-4337 error codes
export const ERC4337_ERROR_CODES = {
  USER_OPERATION_REVERTED: -32521,
  VALIDATION_FAILED: -32502,
  PAYMASTER_REJECTED: -32503,
  SIMULATION_FAILED: -32504,
} as const;

// Common error selectors (first 4 bytes of error)
export const ERROR_SELECTORS = {
  ERROR_STRING: '0x08c379a0', // Error(string) selector
  INSUFFICIENT_ALLOWANCE: '0x7939f424',
  TRANSFER_FAILED: '0x90b8ec18',
  INSUFFICIENT_BALANCE: '0xf4d678b8',
  INVALID_ROUTE: '0x8c379a00',
  EXPIRED_ROUTE: '0x1a05d629',
} as const;

/**
 * Decode ERC-4337 error and provide user-friendly message
 */
export function decodeERC4337Error(error: any): {
  code: number | null;
  message: string;
  reason: string | null;
  decodedReason: string | null;
  userFriendlyMessage: string;
} {
  const errorCode = error?.code || error?.error?.code || null;
  const errorMessage = error?.message || error?.error?.message || String(error);
  const errorReason = extractErrorReason(errorMessage);

  // Try to decode Error(string) messages
  let decodedReason: string | null = null;

  // Check for Error(string) selector (0x08c379a0)
  if (
    errorReason === ERROR_SELECTORS.ERROR_STRING.toLowerCase() ||
    errorMessage.includes('0x08c379a0')
  ) {
    // Extract the full error data from the message - look for the longest hex string
    const errorDataMatches = errorMessage.match(/0x08c379a0[0-9a-fA-F]{64,}/gi);
    if (errorDataMatches && errorDataMatches.length > 0) {
      // Use the longest match (most complete error data)
      const longestMatch = errorDataMatches.reduce((a: string, b: string) =>
        a.length > b.length ? a : b
      );
      decodedReason = decodeErrorString(longestMatch);
    }

    // Also check if the decoded reason contains useful info
    if (!decodedReason && errorMessage.includes('ERC20')) {
      // Try to extract ERC20 error message directly
      const erc20Match = errorMessage.match(/ERC20[^:]*:\s*([^\n]+)/i);
      if (erc20Match) {
        decodedReason = erc20Match[1].trim();
      }
    }
  }

  let userFriendlyMessage = errorMessage;

  // Handle specific error codes
  if (errorCode === ERC4337_ERROR_CODES.USER_OPERATION_REVERTED) {
    userFriendlyMessage = decodeUserOperationRevert(
      errorReason,
      errorMessage,
      decodedReason
    );
  } else if (errorCode === ERC4337_ERROR_CODES.PAYMASTER_REJECTED) {
    userFriendlyMessage =
      'Paymaster rejected the transaction. This could be due to:\n' +
      '1. Paymaster balance depleted\n' +
      '2. Transaction not whitelisted\n' +
      '3. Gas price too high\n\n' +
      'Try again or contact support if the issue persists.';
  } else if (errorCode === ERC4337_ERROR_CODES.VALIDATION_FAILED) {
    userFriendlyMessage =
      'Transaction validation failed. Please check:\n' +
      '1. Smart wallet is properly configured\n' +
      '2. Sufficient balance for the transaction\n' +
      '3. Network connection is stable';
  }

  return {
    code: errorCode,
    message: errorMessage,
    reason: errorReason,
    decodedReason,
    userFriendlyMessage,
  };
}

/**
 * Extract error reason from error message (e.g., 0x7939f424)
 */
function extractErrorReason(errorMessage: string): string | null {
  // Look for hex error selectors (0x followed by 8 hex characters)
  const hexPattern = /0x[0-9a-fA-F]{8}/g;
  const matches = errorMessage.match(hexPattern);
  return matches && matches.length > 0 ? matches[0] : null;
}

/**
 * Decode Error(string) message from hex data
 * Format: 0x08c379a0 + offset (32 bytes) + length (32 bytes) + string data
 */
function decodeErrorString(errorData: string): string | null {
  if (!errorData || !errorData.toLowerCase().startsWith('0x08c379a0')) {
    return null;
  }

  try {
    // Remove the selector (0x08c379a0 = 10 chars) and convert to lowercase
    const data = errorData.slice(10).toLowerCase();

    if (data.length < 128) {
      return null; // Not enough data
    }

    // Skip offset (first 64 hex chars = 32 bytes)
    // Get length (next 64 hex chars = 32 bytes, padded)
    const lengthHex = data.slice(64, 128);
    const length = parseInt(lengthHex, 16);

    if (length <= 0 || length > 1000) {
      // Sanity check: reasonable string length
      return null;
    }

    // Get string data (after offset + length = 128 hex chars = 64 bytes)
    const stringHex = data.slice(128, 128 + length * 2);

    if (stringHex.length < length * 2) {
      return null; // Not enough data for the string
    }

    // Convert hex to string
    let decodedString = '';
    for (let i = 0; i < stringHex.length; i += 2) {
      const hexByte = stringHex.slice(i, i + 2);
      const charCode = parseInt(hexByte, 16);
      if (charCode > 0 && charCode < 128) {
        // Only ASCII characters
        decodedString += String.fromCharCode(charCode);
      }
    }

    return decodedString.trim() || null;
  } catch (e) {
    console.warn('[Error Handler] Failed to decode Error(string):', e);
    return null;
  }
}

/**
 * Decode UserOperation revert reason
 */
function decodeUserOperationRevert(
  errorReason: string | null,
  originalMessage: string,
  decodedReason: string | null
): string {
  // Check for decoded Error(string) messages first
  if (decodedReason) {
    const lowerReason = decodedReason.toLowerCase();

    if (lowerReason.includes('transfer amount exceeds allowance')) {
      return (
        'Bridge transaction failed: Transfer amount exceeds allowance.\n\n' +
        'The bridge contract is trying to transfer more tokens than you have approved. ' +
        'This usually happens when:\n' +
        '1. The approval amount is less than the bridge amount (including fees)\n' +
        '2. The approval transaction failed or was not included in the batch\n' +
        '3. A previous approval was reset or reduced\n' +
        '4. The bridge route uses a different contract than expected\n' +
        '5. Bridge fees increase the total amount needed\n\n' +
        'Solution:\n' +
        '1. Ensure approval transaction completes successfully before bridging\n' +
        '2. Approve max allowance (not just the bridge amount) to cover fees\n' +
        '3. Try refreshing the bridge route to get updated parameters\n' +
        '4. Check console logs to verify which contract needs approval\n' +
        '5. If the issue persists, manually approve the bridge contract with max allowance\n\n' +
        'Note: The approval is added automatically, but if it fails in the batch, ' +
        'you may need to approve separately first.'
      );
    }

    if (lowerReason.includes('transfer amount exceeds balance')) {
      return (
        'Bridge transaction failed: Transfer amount exceeds balance.\n\n' +
        'You are trying to bridge more tokens than you have available.\n\n' +
        'Please ensure you have sufficient balance to cover:\n' +
        '1. The bridge amount\n' +
        '2. Any bridge fees\n' +
        '3. Gas costs (if not sponsored)'
      );
    }

    if (lowerReason.includes('allowance')) {
      return (
        `Bridge transaction failed: ${decodedReason}\n\n` +
        'The bridge contract needs approval to spend your tokens.\n\n' +
        'Please ensure:\n' +
        '1. Token approval transaction completes successfully\n' +
        '2. Approval amount is sufficient for the bridge amount\n' +
        '3. Try refreshing the bridge route\n' +
        '4. If needed, manually approve the bridge contract'
      );
    }

    // Return the decoded reason as-is if it's informative
    if (decodedReason.length > 0 && decodedReason.length < 200) {
      return (
        `Bridge transaction failed: ${decodedReason}\n\n` +
        'This error occurred during transaction simulation. ' +
        'Please check the error message above and try again with corrected parameters.'
      );
    }
  }

  if (!errorReason) {
    return (
      'Transaction failed during simulation. This could be due to:\n' +
      '1. Insufficient token balance or allowance\n' +
      '2. Invalid bridge route parameters\n' +
      '3. Route expired or invalid\n' +
      '4. Network congestion\n\n' +
      'Please check the console for more details and try again.'
    );
  }

  // Decode specific error selectors
  switch (errorReason.toLowerCase()) {
    case ERROR_SELECTORS.ERROR_STRING.toLowerCase():
      return (
        'Bridge transaction failed with a custom error.\n\n' +
        (decodedReason ? `Error details: ${decodedReason}\n\n` : '') +
        'This could be due to:\n' +
        '1. Insufficient token approval - Ensure approval amount covers bridge amount\n' +
        '2. Insufficient balance - Check you have enough tokens\n' +
        '3. Invalid route parameters - Try refreshing the bridge route\n' +
        '4. Bridge contract restrictions - Check bridge contract status'
      );
    case ERROR_SELECTORS.INSUFFICIENT_ALLOWANCE.toLowerCase():
      return (
        'Bridge transaction failed: Insufficient token approval.\n\n' +
        'The bridge contract needs approval to spend your tokens. ' +
        'An approval transaction will be attempted automatically, but if this error persists:\n' +
        '1. Check that token approval was successful\n' +
        '2. Ensure you have sufficient balance\n' +
        '3. Try refreshing the bridge route\n' +
        '4. If the issue continues, manually approve the bridge contract'
      );

    case ERROR_SELECTORS.TRANSFER_FAILED.toLowerCase():
      return (
        'Token transfer failed. This could be due to:\n' +
        '1. Insufficient balance\n' +
        '2. Token contract paused or restricted\n' +
        '3. Invalid recipient address\n\n' +
        'Please verify your balance and try again.'
      );

    case ERROR_SELECTORS.INSUFFICIENT_BALANCE.toLowerCase():
      return (
        'Insufficient balance for this transaction.\n\n' +
        'Please ensure you have enough tokens to cover:\n' +
        '1. The bridge amount\n' +
        '2. Any bridge fees\n' +
        '3. Gas costs (if not sponsored)'
      );

    case ERROR_SELECTORS.EXPIRED_ROUTE.toLowerCase():
      return (
        'Bridge route has expired.\n\n' +
        'Please get a fresh bridge route by:\n' +
        '1. Refreshing the bridge page\n' +
        '2. Re-entering the bridge amount\n' +
        '3. Trying again with updated rates'
      );

    default:
      return (
        `Transaction failed during simulation (Error: ${errorReason}).\n\n` +
        'This could be due to:\n' +
        '1. Missing token approval - The bridge needs approval to spend your tokens\n' +
        '2. Route expired - Please get a fresh bridge route\n' +
        '3. Invalid parameters - The bridge route may no longer be valid\n' +
        '4. Paymaster issues - Gas sponsorship may have failed\n\n' +
        'Try refreshing the bridge route and ensuring you have sufficient balance and approvals.'
      );
  }
}

/**
 * Check if error is related to token approval
 */
export function isApprovalError(error: any): boolean {
  const decoded = decodeERC4337Error(error);
  const message = decoded.message.toLowerCase();
  const reason = decoded.reason?.toLowerCase() || '';
  const decodedReason = decoded.decodedReason?.toLowerCase() || '';

  return (
    reason === ERROR_SELECTORS.INSUFFICIENT_ALLOWANCE.toLowerCase() ||
    (reason === ERROR_SELECTORS.ERROR_STRING.toLowerCase() &&
      (decodedReason.includes('allowance') ||
        decodedReason.includes('exceeds allowance'))) ||
    message.includes('allowance') ||
    message.includes('approval') ||
    message.includes('exceeds allowance') ||
    message.includes('0x7939f424') ||
    message.includes('0x08c379a0')
  );
}

/**
 * Check if error is related to paymaster/sponsorship
 */
export function isPaymasterError(error: any): boolean {
  const decoded = decodeERC4337Error(error);
  const code = decoded.code;
  const message = decoded.message.toLowerCase();

  return (
    code === ERC4337_ERROR_CODES.PAYMASTER_REJECTED ||
    message.includes('paymaster') ||
    message.includes('sponsor') ||
    message.includes('biconomy') ||
    message.includes('pimlico')
  );
}

/**
 * Check if error is retryable
 */
export function isRetryableBridgeError(error: any): boolean {
  const decoded = decodeERC4337Error(error);
  const message = decoded.message.toLowerCase();
  const reason = decoded.reason?.toLowerCase() || '';

  // Retryable errors
  const retryablePatterns = [
    'timeout',
    'network',
    'rate limit',
    '429',
    '502',
    '503',
    '504',
    'expired',
    'route',
  ];

  // Non-retryable errors (approval, balance issues)
  const nonRetryablePatterns = [
    'insufficient balance',
    'insufficient allowance',
    'invalid address',
  ];

  // Check for non-retryable first
  if (
    nonRetryablePatterns.some((pattern) => message.includes(pattern)) ||
    reason === ERROR_SELECTORS.INSUFFICIENT_BALANCE.toLowerCase()
  ) {
    return false;
  }

  // Check for retryable patterns
  return retryablePatterns.some((pattern) => message.includes(pattern));
}
