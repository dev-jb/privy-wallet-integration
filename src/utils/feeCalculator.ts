import { formatUnits } from 'viem';
import { BridgeQuote } from './backend';
import { ChangellyPaymentMethodOffer } from './backend';

export interface TotalFeeBreakdown {
  onrampFee: {
    amount: string; // Total fee amount in fiat (explicit fee + spread)
    currency: string; // Fiat currency (e.g., "USD")
    percentage: string; // Fee as percentage of input
    explicitFee: string; // Explicit fee from Changelly
    spread: string; // Spread/rate difference
  };
  bridgeFee: {
    amount: string; // Fee amount in USDC
    amountUSD: string; // Fee amount in USD (if available)
    percentage: string; // Fee as percentage of input
  };
  totalFeeUSD: string; // Total fee in USD
  inputAmount: string; // User's input amount
  outputAmount: string; // Final amount received after all fees
}

/**
 * Calculate total fees for the onramp flow (onramp + bridge)
 */
export function calculateTotalOnrampFees(
  changellyOffer: ChangellyPaymentMethodOffer,
  bridgeQuote: BridgeQuote | undefined,
  fiatCurrency: string = 'USD',
  usdcDecimals: number = 6,
  inputAmount: string // Fiat amount user pays (from parent ChangellyOffer)
): TotalFeeBreakdown | null {
  if (!bridgeQuote) {
    return null;
  }

  // Parse Changelly explicit fee (in fiat currency)
  const changellyExplicitFee = parseFloat(changellyOffer.fee) || 0;

  // Calculate actual Changelly total cost (fee + spread)
  // The amountExpectedTo is the USDC received on Base, which we can use to calculate
  // the actual cost by comparing input amount to what we'd get if we converted back
  const inputAmountNum = parseFloat(inputAmount) || 0;
  const usdcReceivedOnBase = parseFloat(changellyOffer.amountExpectedTo) || 0;

  // The actual Changelly cost is the difference between what user pays and what they receive
  // (assuming USDC ≈ USD for calculation purposes)
  // This includes both explicit fee and spread/rate difference
  const changellyTotalCost = inputAmountNum - usdcReceivedOnBase;

  // Calculate the spread (rate difference) separately
  // Spread = Total cost - Explicit fee
  const changellySpread = Math.max(
    0,
    changellyTotalCost - changellyExplicitFee
  );

  // Use the larger of explicit fee or calculated cost to show the most accurate total fee
  // The calculated cost is more accurate as it includes spread
  const onrampFeeAmount =
    changellyTotalCost > changellyExplicitFee
      ? changellyTotalCost
      : changellyExplicitFee;

  // Calculate onramp fee percentage (as percentage of input amount)
  const onrampFeePercentage =
    inputAmountNum > 0
      ? ((onrampFeeAmount / inputAmountNum) * 100).toFixed(4)
      : '0';

  // Calculate bridge fee from amount difference
  const fromAmount = BigInt(bridgeQuote.fromAmount);
  const toAmount = BigInt(bridgeQuote.toAmount);
  const bridgeFeeAmount = fromAmount - toAmount; // Difference is the fee

  // Convert bridge fee to human-readable format
  const bridgeFeeFormatted = formatUnits(bridgeFeeAmount, usdcDecimals);
  let bridgeFeeAmountUSD = parseFloat(bridgeFeeFormatted); // Assuming 1 USDC = 1 USD

  // Calculate bridge fee percentage
  const bridgeFeePercentage =
    fromAmount > BigInt(0)
      ? ((Number(bridgeFeeAmount) / Number(fromAmount)) * 100).toFixed(4)
      : '0';

  // Get fee costs from quote if available (more accurate)
  if (bridgeQuote.feeCosts && bridgeQuote.feeCosts.length > 0) {
    const totalFeeCostsUSD = bridgeQuote.feeCosts.reduce((sum, fee) => {
      return sum + (parseFloat(fee.amountUSD || '0') || 0);
    }, 0);
    if (totalFeeCostsUSD > 0) {
      bridgeFeeAmountUSD = totalFeeCostsUSD;
    }
  }

  // Add gas costs if available
  if (bridgeQuote.gasCosts && bridgeQuote.gasCosts.length > 0) {
    const totalGasUSD = bridgeQuote.gasCosts.reduce((sum, gas) => {
      return sum + (parseFloat(gas.amountUSD || '0') || 0);
    }, 0);
    bridgeFeeAmountUSD += totalGasUSD;
  }

  // Calculate total fee in USD
  const totalFeeUSD = onrampFeeAmount + bridgeFeeAmountUSD;

  return {
    onrampFee: {
      amount: onrampFeeAmount.toFixed(2),
      currency: fiatCurrency,
      percentage: onrampFeePercentage,
      explicitFee: changellyExplicitFee.toFixed(2),
      spread: changellySpread.toFixed(2),
    },
    bridgeFee: {
      amount: bridgeFeeFormatted,
      amountUSD: bridgeFeeAmountUSD.toFixed(2),
      percentage: bridgeFeePercentage,
    },
    totalFeeUSD: totalFeeUSD.toFixed(2),
    inputAmount: inputAmount, // Fiat amount user pays
    outputAmount: formatUnits(toAmount, usdcDecimals), // Final USDC received on HyperEVM
  };
}

export interface TotalOfframpFeeBreakdown {
  bridgeFee: {
    amount: string; // Fee amount in tokens
    amountUSD: string; // Fee amount in USD (if available)
    percentage: string; // Fee as percentage of input
  };
  offrampFee: {
    amount: string; // Total fee amount in fiat (explicit fee + spread)
    currency: string; // Fiat currency (e.g., "USD")
    percentage: string; // Fee as percentage of input
    explicitFee: string; // Explicit fee from Changelly
    spread: string; // Spread/rate difference
  };
  totalFeeUSD: string; // Total fee in USD
  inputAmount: string; // Token amount user starts with (on HyperEVM)
  outputAmount: string; // Final fiat amount received after all fees
}

/**
 * Calculate total fees for the offramp flow (bridge + offramp)
 * Flow: Token HyperEVM → Token Base → Fiat
 */
export function calculateTotalOfframpFees(
  bridgeQuote: BridgeQuote | undefined,
  changellyOffer: ChangellyPaymentMethodOffer | undefined,
  inputTokenAmount: string, // Token amount on HyperEVM
  tokenDecimals: number = 6,
  fiatCurrency: string = 'USD'
): TotalOfframpFeeBreakdown | null {
  if (!bridgeQuote || !changellyOffer) {
    return null;
  }

  // Calculate bridge fee from amount difference (HyperEVM → Base)
  const fromAmount = BigInt(bridgeQuote.fromAmount);
  const toAmount = BigInt(bridgeQuote.toAmount);
  const bridgeFeeAmount = fromAmount - toAmount; // Difference is the fee

  // Convert bridge fee to human-readable format
  const bridgeFeeFormatted = formatUnits(bridgeFeeAmount, tokenDecimals);
  let bridgeFeeAmountUSD = parseFloat(bridgeFeeFormatted); // Assuming 1 token = 1 USD

  // Calculate bridge fee percentage
  const bridgeFeePercentage =
    fromAmount > BigInt(0)
      ? ((Number(bridgeFeeAmount) / Number(fromAmount)) * 100).toFixed(4)
      : '0';

  // Get fee costs from bridge quote if available (more accurate)
  if (bridgeQuote.feeCosts && bridgeQuote.feeCosts.length > 0) {
    const totalFeeCostsUSD = bridgeQuote.feeCosts.reduce((sum, fee) => {
      return sum + (parseFloat(fee.amountUSD || '0') || 0);
    }, 0);
    if (totalFeeCostsUSD > 0) {
      bridgeFeeAmountUSD = totalFeeCostsUSD;
    }
  }

  // Add gas costs if available
  if (bridgeQuote.gasCosts && bridgeQuote.gasCosts.length > 0) {
    const totalGasUSD = bridgeQuote.gasCosts.reduce((sum, gas) => {
      return sum + (parseFloat(gas.amountUSD || '0') || 0);
    }, 0);
    bridgeFeeAmountUSD += totalGasUSD;
  }

  // Calculate offramp fee (Base → Fiat via Changelly)
  // The amountExpectedTo is the fiat amount received
  const tokenAmountOnBase = formatUnits(toAmount, tokenDecimals);
  const tokenAmountOnBaseNum = parseFloat(tokenAmountOnBase);
  const fiatReceived = parseFloat(changellyOffer.amountExpectedTo) || 0;
  const changellyExplicitFee = parseFloat(changellyOffer.fee) || 0;

  // Calculate actual Changelly total cost (fee + spread)
  // The cost is the difference between what user sends (token amount on Base) and what they receive (fiat)
  const changellyTotalCost = tokenAmountOnBaseNum - fiatReceived;

  // Calculate the spread (rate difference) separately
  const changellySpread = Math.max(
    0,
    changellyTotalCost - changellyExplicitFee
  );

  // Use the larger of explicit fee or calculated cost
  const offrampFeeAmount =
    changellyTotalCost > changellyExplicitFee
      ? changellyTotalCost
      : changellyExplicitFee;

  // Calculate offramp fee percentage (as percentage of token amount on Base)
  const offrampFeePercentage =
    tokenAmountOnBaseNum > 0
      ? ((offrampFeeAmount / tokenAmountOnBaseNum) * 100).toFixed(4)
      : '0';

  // Calculate total fee in USD
  const totalFeeUSD = bridgeFeeAmountUSD + offrampFeeAmount;

  return {
    bridgeFee: {
      amount: bridgeFeeFormatted,
      amountUSD: bridgeFeeAmountUSD.toFixed(2),
      percentage: bridgeFeePercentage,
    },
    offrampFee: {
      amount: offrampFeeAmount.toFixed(2),
      currency: fiatCurrency,
      percentage: offrampFeePercentage,
      explicitFee: changellyExplicitFee.toFixed(2),
      spread: changellySpread.toFixed(2),
    },
    totalFeeUSD: totalFeeUSD.toFixed(2),
    inputAmount: inputTokenAmount, // Token amount user starts with (on HyperEVM)
    outputAmount: fiatReceived.toFixed(2), // Final fiat amount received
  };
}
