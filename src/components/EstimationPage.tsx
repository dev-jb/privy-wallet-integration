import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatUnits } from 'viem';
import { useSmartWallet } from '../hooks/useSmartWallet';
import {
  fetchChangellyOffers,
  fetchBridgeTransactions,
  fetchChangellyOfframpOffers,
  ChangellyOffer,
  ChangellyPaymentMethodOffer,
} from '../utils/backend';
import {
  calculateTotalOnrampFees,
  TotalFeeBreakdown,
  calculateTotalOfframpFees,
  TotalOfframpFeeBreakdown,
} from '../utils/feeCalculator';

type TokenType = 'USDC' | 'USDT';
type FlowType = 'onramp' | 'offramp';

interface TokenConfig {
  sourceToken: string; // Token address on source chain (Base for USDC, Polygon for USDT)
  sourceChainId: number; // Chain ID of source chain
  hyperevmToken: string;
  changellyCurrencyTo: string;
  decimals: number;
}

export function EstimationPage() {
  const navigate = useNavigate();
  const { smartWallet } = useSmartWallet();

  // Chain IDs
  const baseChainId = 8453; // Base mainnet
  const polygonChainId = 137; // Polygon mainnet
  const hyperevmChainId = 999; // HyperEVM mainnet

  // Token configurations
  const tokenConfigs: Record<TokenType, TokenConfig> = {
    USDC: {
      sourceToken:
        process.env.REACT_APP_USDC_BASE_TOKEN_ADDRESS ||
        '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      sourceChainId: baseChainId,
      hyperevmToken: process.env.REACT_APP_USDC_HYPEREVM_TOKEN_ADDRESS || '',
      changellyCurrencyTo: 'USDCBASE',
      decimals: 6,
    },
    USDT: {
      sourceToken:
        process.env.REACT_APP_USDT_POLYGON_TOKEN_ADDRESS ||
        '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', // USDT on Polygon (common address)
      sourceChainId: polygonChainId,
      hyperevmToken: process.env.REACT_APP_USDT0_TOKEN_ADDRESS || '',
      changellyCurrencyTo: 'USDTPOLYGON', // USDT on Polygon
      decimals: 6,
    },
  };

  // State
  const [flowType, setFlowType] = useState<FlowType>('onramp');
  const [tokenType, setTokenType] = useState<TokenType>('USDC');
  const [amount, setAmount] = useState<string>('100');
  const [country, setCountry] = useState<string>('US');
  const [state, setState] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bridge destination for USDT offramp: 'usdc-base' or 'usdt-polygon'
  const [usdtBridgeDestination, setUsdtBridgeDestination] = useState<
    'usdc-base' | 'usdt-polygon'
  >('usdc-base');

  // Estimation results
  const [offers, setOffers] = useState<ChangellyOffer[]>([]);
  const [selectedOffer, setSelectedOffer] = useState<{
    offer: ChangellyOffer;
    paymentMethod: ChangellyPaymentMethodOffer;
  } | null>(null);
  const [feeBreakdown, setFeeBreakdown] = useState<TotalFeeBreakdown | null>(
    null
  );
  const [offrampFeeBreakdown, setOfframpFeeBreakdown] =
    useState<TotalOfframpFeeBreakdown | null>(null);
  const [fetchingBridgeQuote, setFetchingBridgeQuote] = useState(false);
  const [cheapestOfferId, setCheapestOfferId] = useState<string | null>(null);

  // Get current token config
  const currentTokenConfig = tokenConfigs[tokenType];

  // Fetch offers and calculate estimation
  const fetchEstimation = useCallback(async () => {
    if (!smartWallet?.address) {
      setError('Please connect your smart wallet first');
      return;
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setError('Please enter a valid amount greater than 0');
      return;
    }

    if (
      !currentTokenConfig.hyperevmToken ||
      currentTokenConfig.hyperevmToken ===
        '0x0000000000000000000000000000000000000000'
    ) {
      setError(
        `${tokenType} HyperEVM token address not configured. Please check your environment variables.`
      );
      return;
    }

    setLoading(true);
    setError(null);
    setOffers([]);
    setSelectedOffer(null);
    setFeeBreakdown(null);
    setOfframpFeeBreakdown(null);
    setCheapestOfferId(null);

    try {
      if (flowType === 'onramp') {
        // ONRAMP: Fiat → Token Base → Token HyperEVM
        const fetchedOffers = await fetchChangellyOffers({
          currencyFrom: 'USD',
          currencyTo: currentTokenConfig.changellyCurrencyTo,
          amountFrom: amount,
          country,
          ...(country === 'US' && state ? { state } : {}),
        });

        // Filter out offers with errors
        const validOffers = fetchedOffers.filter(
          (offer) => !offer.errorType && offer.paymentMethodOffer?.length > 0
        );

        if (validOffers.length === 0) {
          setError(
            `No offers available for ${tokenType} onramp. Please try a different amount or country.`
          );
          return;
        }

        // Sort offers by amountExpectedTo (highest = cheapest)
        const sortedOffers = [...validOffers].sort((a, b) => {
          const aAmount = parseFloat(a.amountExpectedTo) || 0;
          const bAmount = parseFloat(b.amountExpectedTo) || 0;
          return bAmount - aAmount;
        });

        setOffers(sortedOffers);

        // Find the cheapest offer
        let bestOffer: ChangellyOffer | null = null;
        let bestPaymentMethod: ChangellyPaymentMethodOffer | null = null;
        let bestAmount = 0;

        for (const offer of sortedOffers) {
          for (const pm of offer.paymentMethodOffer) {
            const pmAmount = parseFloat(pm.amountExpectedTo) || 0;
            if (pmAmount > bestAmount) {
              bestAmount = pmAmount;
              bestOffer = offer;
              bestPaymentMethod = pm;
            }
          }
        }

        if (bestOffer && bestPaymentMethod) {
          setCheapestOfferId(bestOffer.offerId);
          setSelectedOffer({
            offer: bestOffer,
            paymentMethod: bestPaymentMethod,
          });
        } else if (
          sortedOffers.length > 0 &&
          sortedOffers[0].paymentMethodOffer.length > 0
        ) {
          const firstOffer = sortedOffers[0];
          const firstPaymentMethod = firstOffer.paymentMethodOffer[0];
          setCheapestOfferId(firstOffer.offerId);
          setSelectedOffer({
            offer: firstOffer,
            paymentMethod: firstPaymentMethod,
          });
        }
      } else {
        // OFFRAMP: Token HyperEVM → Token Base → Fiat
        // First, fetch bridge quote (HyperEVM → Base)
        const inputAmountWei = BigInt(
          Math.floor(amountNum * 10 ** currentTokenConfig.decimals)
        ).toString();

        // Determine bridge destination based on token type and selection
        let bridgeToChainId: number;
        let bridgeToToken: string;
        let changellyCurrencyFrom: string;

        if (tokenType === 'USDC') {
          // USDC HyperEVM → USDC Base
          bridgeToChainId = baseChainId;
          bridgeToToken =
            process.env.REACT_APP_USDC_BASE_TOKEN_ADDRESS ||
            '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
          changellyCurrencyFrom = 'USDCBASE';
        } else {
          // USDT HyperEVM → USDC Base OR USDT Polygon
          if (usdtBridgeDestination === 'usdc-base') {
            // Bridge USDT HyperEVM → USDC Base
            bridgeToChainId = baseChainId;
            bridgeToToken =
              process.env.REACT_APP_USDC_BASE_TOKEN_ADDRESS ||
              '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
            changellyCurrencyFrom = 'USDCBASE';
          } else {
            // Bridge USDT HyperEVM → USDT Polygon
            bridgeToChainId = polygonChainId;
            bridgeToToken =
              process.env.REACT_APP_USDT_POLYGON_TOKEN_ADDRESS ||
              '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';
            changellyCurrencyFrom = 'USDTPOLYGON';
          }
        }

        const bridgeResponse = await fetchBridgeTransactions({
          fromChainId: hyperevmChainId,
          toChainId: bridgeToChainId,
          fromToken: currentTokenConfig.hyperevmToken as `0x${string}`,
          toToken: bridgeToToken as `0x${string}`,
          amountWei: inputAmountWei,
          fromAddress: smartWallet.address,
          slippage: Number(process.env.REACT_APP_LIFI_SLIPPAGE || '0.005'),
        });

        // Get token amount on destination chain after bridge
        const tokenOnDestination = formatUnits(
          BigInt(bridgeResponse.quote?.toAmount || '0'),
          currentTokenConfig.decimals
        );

        // Fetch Changelly offramp offers (USDC Base → Fiat OR USDT Polygon → Fiat)
        const fetchedOffers = await fetchChangellyOfframpOffers({
          currencyFrom: changellyCurrencyFrom,
          currencyTo: 'USD',
          amountFrom: tokenOnDestination,
          country,
          ...(country === 'US' && state ? { state } : {}),
        });

        // Filter out offers with errors
        const validOffers = fetchedOffers.filter(
          (offer) => !offer.errorType && offer.paymentMethodOffer?.length > 0
        );

        if (validOffers.length === 0) {
          setError(
            `No offramp offers available. Please try a different amount or country.`
          );
          return;
        }

        // Sort offers by amountExpectedTo (highest = best value)
        const sortedOffers = [...validOffers].sort((a, b) => {
          const aAmount = parseFloat(a.amountExpectedTo) || 0;
          const bAmount = parseFloat(b.amountExpectedTo) || 0;
          return bAmount - aAmount;
        });

        setOffers(sortedOffers);

        // Find the best offer
        let bestOffer: ChangellyOffer | null = null;
        let bestPaymentMethod: ChangellyPaymentMethodOffer | null = null;
        let bestAmount = 0;

        for (const offer of sortedOffers) {
          for (const pm of offer.paymentMethodOffer) {
            const pmAmount = parseFloat(pm.amountExpectedTo) || 0;
            if (pmAmount > bestAmount) {
              bestAmount = pmAmount;
              bestOffer = offer;
              bestPaymentMethod = pm;
            }
          }
        }

        if (bestOffer && bestPaymentMethod) {
          setCheapestOfferId(bestOffer.offerId);
          setSelectedOffer({
            offer: bestOffer,
            paymentMethod: bestPaymentMethod,
          });

          // Calculate offramp fees
          const breakdown = calculateTotalOfframpFees(
            bridgeResponse.quote,
            bestPaymentMethod,
            amount,
            currentTokenConfig.decimals,
            'USD'
          );
          setOfframpFeeBreakdown(breakdown);
        } else if (
          sortedOffers.length > 0 &&
          sortedOffers[0].paymentMethodOffer.length > 0
        ) {
          const firstOffer = sortedOffers[0];
          const firstPaymentMethod = firstOffer.paymentMethodOffer[0];
          setCheapestOfferId(firstOffer.offerId);
          setSelectedOffer({
            offer: firstOffer,
            paymentMethod: firstPaymentMethod,
          });

          // Calculate offramp fees
          const breakdown = calculateTotalOfframpFees(
            bridgeResponse.quote,
            firstPaymentMethod,
            amount,
            currentTokenConfig.decimals,
            'USD'
          );
          setOfframpFeeBreakdown(breakdown);
        }
      }
    } catch (err: any) {
      const errorMessage =
        err?.message || 'Failed to fetch estimation. Please try again.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, [
    smartWallet?.address,
    amount,
    country,
    state,
    tokenType,
    flowType,
    currentTokenConfig.changellyCurrencyTo,
    currentTokenConfig.hyperevmToken,
    currentTokenConfig.decimals,
    usdtBridgeDestination,
  ]);

  // Fetch bridge quote when offer is selected (for onramp only)
  useEffect(() => {
    const fetchBridgeQuoteForEstimation = async () => {
      if (!selectedOffer || !smartWallet?.address || flowType !== 'onramp') {
        setFeeBreakdown(null);
        return;
      }

      try {
        setFetchingBridgeQuote(true);

        // Get the amount that will be received from Changelly (on source chain: Base for USDC, Polygon for USDT)
        const tokenAmountOnSource =
          selectedOffer.paymentMethod.amountExpectedTo;

        // Convert to wei
        const amountWei = BigInt(
          Math.floor(
            parseFloat(tokenAmountOnSource) * 10 ** currentTokenConfig.decimals
          )
        ).toString();

        // Fetch bridge quote (from source chain to HyperEVM)
        const bridgeResponse = await fetchBridgeTransactions({
          fromChainId: currentTokenConfig.sourceChainId,
          toChainId: hyperevmChainId,
          fromToken: currentTokenConfig.sourceToken as `0x${string}`,
          toToken: currentTokenConfig.hyperevmToken as `0x${string}`,
          amountWei,
          fromAddress: smartWallet.address,
          slippage: Number(process.env.REACT_APP_LIFI_SLIPPAGE || '0.005'),
        });

        // Calculate total fees
        const breakdown = calculateTotalOnrampFees(
          selectedOffer.paymentMethod,
          bridgeResponse.quote,
          'USD',
          currentTokenConfig.decimals,
          selectedOffer.offer.amountFrom
        );

        setFeeBreakdown(breakdown);
      } catch (error) {
        console.error('Failed to fetch bridge quote for estimation:', error);
        setFeeBreakdown(null);
      } finally {
        setFetchingBridgeQuote(false);
      }
    };

    fetchBridgeQuoteForEstimation();
  }, [
    selectedOffer,
    smartWallet?.address,
    flowType,
    currentTokenConfig.sourceToken,
    currentTokenConfig.sourceChainId,
    currentTokenConfig.hyperevmToken,
    currentTokenConfig.decimals,
  ]);

  return (
    <div
      className="estimation-page"
      style={{ padding: '24px', maxWidth: '800px', margin: '0 auto' }}
    >
      <div style={{ marginBottom: '24px' }}>
        <button
          onClick={() => navigate('/')}
          style={{
            padding: '8px 16px',
            marginBottom: '16px',
            backgroundColor: '#f0f0f0',
            border: '1px solid #ddd',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          ← Back to Dashboard
        </button>
        <h1 style={{ marginBottom: '8px' }}>OnRamp/OffRamp Cost Estimation</h1>
      </div>

      {/* Flow Type Selection */}
      <div style={{ marginBottom: '24px' }}>
        <label
          style={{
            display: 'block',
            marginBottom: '8px',
            fontWeight: 'bold',
            fontSize: '14px',
          }}
        >
          Flow Type:
        </label>
        <div style={{ display: 'flex', gap: '12px' }}>
          {(['onramp', 'offramp'] as FlowType[]).map((flow) => (
            <button
              key={flow}
              type="button"
              onClick={() => {
                setFlowType(flow);
                setSelectedOffer(null);
                setFeeBreakdown(null);
                setOfframpFeeBreakdown(null);
                setOffers([]);
              }}
              style={{
                padding: '12px 24px',
                border:
                  flowType === flow ? '2px solid #007bff' : '1px solid #ddd',
                borderRadius: '4px',
                backgroundColor: flowType === flow ? '#e7f3ff' : '#fff',
                cursor: 'pointer',
                fontWeight: flowType === flow ? 'bold' : 'normal',
                textTransform: 'capitalize',
              }}
            >
              {flow === 'onramp' ? 'OnRamp' : 'OffRamp'}
            </button>
          ))}
        </div>
      </div>

      {/* Token Selection */}
      <div style={{ marginBottom: '24px' }}>
        <label
          style={{
            display: 'block',
            marginBottom: '8px',
            fontWeight: 'bold',
            fontSize: '14px',
          }}
        >
          Token Type:
        </label>
        <div style={{ display: 'flex', gap: '12px' }}>
          {(['USDC', 'USDT'] as TokenType[]).map((token) => (
            <button
              key={token}
              type="button"
              onClick={() => {
                setTokenType(token);
                setSelectedOffer(null);
                setFeeBreakdown(null);
                setOfframpFeeBreakdown(null);
                setOffers([]);
              }}
              style={{
                padding: '12px 24px',
                border:
                  tokenType === token ? '2px solid #007bff' : '1px solid #ddd',
                borderRadius: '4px',
                backgroundColor: tokenType === token ? '#e7f3ff' : '#fff',
                cursor: 'pointer',
                fontWeight: tokenType === token ? 'bold' : 'normal',
              }}
            >
              {token}
            </button>
          ))}
        </div>
      </div>

      {/* Bridge Destination Selection (only for USDT offramp) */}
      {flowType === 'offramp' && tokenType === 'USDT' && (
        <div style={{ marginBottom: '24px' }}>
          <label
            style={{
              display: 'block',
              marginBottom: '8px',
              fontWeight: 'bold',
              fontSize: '14px',
            }}
          >
            Bridge Destination:
          </label>
          <div style={{ display: 'flex', gap: '12px' }}>
            {(
              [
                { value: 'usdc-base', label: 'USDC Base' },
                { value: 'usdt-polygon', label: 'USDT Polygon' },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  setUsdtBridgeDestination(option.value);
                  setSelectedOffer(null);
                  setOfframpFeeBreakdown(null);
                  setOffers([]);
                }}
                style={{
                  padding: '12px 24px',
                  border:
                    usdtBridgeDestination === option.value
                      ? '2px solid #007bff'
                      : '1px solid #ddd',
                  borderRadius: '4px',
                  backgroundColor:
                    usdtBridgeDestination === option.value ? '#e7f3ff' : '#fff',
                  cursor: 'pointer',
                  fontWeight:
                    usdtBridgeDestination === option.value ? 'bold' : 'normal',
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input Form */}
      <div
        style={{
          padding: '20px',
          border: '1px solid #e0e0e0',
          borderRadius: '8px',
          marginBottom: '24px',
          backgroundColor: '#f9f9f9',
        }}
      >
        <div style={{ marginBottom: '16px' }}>
          <label
            htmlFor="estimation-amount"
            style={{
              display: 'block',
              marginBottom: '8px',
              fontWeight: 'bold',
              fontSize: '14px',
            }}
          >
            Fiat Amount (USD):
          </label>
          <input
            id="estimation-amount"
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="100"
            min="1"
            step="0.01"
            style={{
              width: '100%',
              padding: '10px',
              border: '1px solid #ddd',
              borderRadius: '4px',
              fontSize: '16px',
            }}
          />
        </div>

        <div style={{ marginBottom: '16px' }}>
          <label
            htmlFor="estimation-country"
            style={{
              display: 'block',
              marginBottom: '8px',
              fontWeight: 'bold',
              fontSize: '14px',
            }}
          >
            Country:
          </label>
          <input
            id="estimation-country"
            type="text"
            value={country}
            onChange={(e) => setCountry(e.target.value.toUpperCase())}
            placeholder="US"
            maxLength={2}
            style={{
              width: '100%',
              padding: '10px',
              border: '1px solid #ddd',
              borderRadius: '4px',
              fontSize: '16px',
            }}
          />
        </div>

        {country === 'US' && (
          <div style={{ marginBottom: '16px' }}>
            <label
              htmlFor="estimation-state"
              style={{
                display: 'block',
                marginBottom: '8px',
                fontWeight: 'bold',
                fontSize: '14px',
              }}
            >
              State (USPS Code):
            </label>
            <input
              id="estimation-state"
              type="text"
              value={state}
              onChange={(e) => setState(e.target.value.toUpperCase())}
              placeholder="CA"
              maxLength={2}
              style={{
                width: '100%',
                padding: '10px',
                border: '1px solid #ddd',
                borderRadius: '4px',
                fontSize: '16px',
              }}
            />
          </div>
        )}

        <button
          onClick={fetchEstimation}
          disabled={loading}
          className="action-button"
          style={{
            width: '100%',
            padding: '12px',
            fontSize: '16px',
            fontWeight: 'bold',
            opacity: loading ? 0.6 : 1,
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          {loading ? 'Fetching Estimation...' : 'Get Estimation'}
        </button>
      </div>

      {/* Error Display */}
      {error && (
        <div
          style={{
            padding: '12px',
            backgroundColor: '#fee',
            border: '1px solid #fcc',
            borderRadius: '4px',
            color: '#c00',
            marginBottom: '24px',
          }}
        >
          {error}
        </div>
      )}

      {/* Estimation Results */}
      {offers.length > 0 && (
        <div style={{ marginBottom: '24px' }}>
          <h2 style={{ marginBottom: '16px', fontSize: '18px' }}>
            Available Offers:
            {cheapestOfferId && (
              <span
                style={{
                  marginLeft: '12px',
                  fontSize: '14px',
                  color: '#28a745',
                  fontWeight: 'normal',
                }}
              >
                💰 Best Value Highlighted
              </span>
            )}
          </h2>
          <div
            style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
          >
            {offers.map((offer) => {
              const isCheapest = cheapestOfferId === offer.offerId;
              return (
                <div
                  key={offer.offerId}
                  style={{
                    padding: '16px',
                    border: isCheapest
                      ? '2px solid #28a745'
                      : '1px solid #e0e0e0',
                    borderRadius: '8px',
                    backgroundColor: isCheapest ? '#f0fff4' : '#fff',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      marginBottom: '12px',
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      {isCheapest && (
                        <div
                          style={{
                            display: 'inline-block',
                            backgroundColor: '#28a745',
                            color: '#fff',
                            padding: '4px 8px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: 'bold',
                            marginBottom: '8px',
                          }}
                        >
                          BEST VALUE
                        </div>
                      )}
                      <div>
                        <strong style={{ textTransform: 'capitalize' }}>
                          {offer.providerCode}
                        </strong>
                        <div style={{ fontSize: '12px', color: '#666' }}>
                          Rate: {offer.rate} | Fee: {offer.fee} USD
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', marginLeft: '16px' }}>
                      <div style={{ fontWeight: 'bold' }}>
                        {offer.amountExpectedTo}{' '}
                        {flowType === 'offramp'
                          ? 'USD'
                          : currentTokenConfig.changellyCurrencyTo}
                      </div>
                      <div style={{ fontSize: '12px', color: '#666' }}>
                        {flowType === 'offramp'
                          ? `from ${offer.amountFrom} ${
                              tokenType === 'USDT' &&
                              usdtBridgeDestination === 'usdt-polygon'
                                ? 'USDTPOLYGON'
                                : 'USDCBASE'
                            }`
                          : `from ${offer.amountFrom} USD`}
                      </div>
                    </div>
                  </div>

                  <div style={{ marginTop: '12px' }}>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 'bold',
                        marginBottom: '8px',
                      }}
                    >
                      Payment Methods:
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      {offer.paymentMethodOffer.map((paymentMethod) => (
                        <button
                          key={paymentMethod.offerId}
                          type="button"
                          onClick={() => {
                            setSelectedOffer({ offer, paymentMethod });
                          }}
                          style={{
                            padding: '12px',
                            border:
                              selectedOffer?.paymentMethod.offerId ===
                              paymentMethod.offerId
                                ? '2px solid #007bff'
                                : '1px solid #ddd',
                            borderRadius: '4px',
                            backgroundColor:
                              selectedOffer?.paymentMethod.offerId ===
                              paymentMethod.offerId
                                ? '#e7f3ff'
                                : '#fff',
                            cursor: 'pointer',
                            textAlign: 'left',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 'bold' }}>
                              {paymentMethod.methodName}
                            </div>
                            <div
                              style={{ fontSize: '12px', color: '#666' }}
                            >{`Rate: ${paymentMethod.rate} | Fee: ${paymentMethod.fee} USD`}</div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontWeight: 'bold' }}>
                              {paymentMethod.amountExpectedTo}{' '}
                              {flowType === 'offramp'
                                ? 'USD'
                                : currentTokenConfig.changellyCurrencyTo}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Fee Breakdown */}
      {selectedOffer && (
        <div style={{ marginTop: '24px' }}>
          {fetchingBridgeQuote && flowType === 'onramp' ? (
            <div
              style={{
                padding: '12px',
                backgroundColor: '#f8f9fa',
                borderRadius: '4px',
                fontSize: '14px',
                textAlign: 'center',
                color: '#666',
              }}
            >
              Calculating bridge fees...
            </div>
          ) : flowType === 'onramp' && feeBreakdown ? (
            <div
              style={{
                padding: '20px',
                backgroundColor: '#f8f9fa',
                borderRadius: '8px',
                border: '1px solid #e0e0e0',
              }}
            >
              <div
                style={{
                  fontWeight: 'bold',
                  marginBottom: '16px',
                  fontSize: '18px',
                }}
              >
                Total Fee Breakdown:
              </div>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '14px',
                    }}
                  >
                    <span style={{ color: '#666' }}>Onramp Fee:</span>
                    <span style={{ fontWeight: '500' }}>
                      {feeBreakdown.onrampFee.amount}{' '}
                      {feeBreakdown.onrampFee.currency} (
                      {feeBreakdown.onrampFee.percentage}%)
                    </span>
                  </div>
                  {parseFloat(feeBreakdown.onrampFee.spread) > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '11px',
                        paddingLeft: '12px',
                        color: '#888',
                      }}
                    >
                      <span>
                        • Explicit Fee: {feeBreakdown.onrampFee.explicitFee}{' '}
                        {feeBreakdown.onrampFee.currency}
                      </span>
                      <span>
                        • Spread: {feeBreakdown.onrampFee.spread}{' '}
                        {feeBreakdown.onrampFee.currency}
                      </span>
                    </div>
                  )}
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '14px',
                  }}
                >
                  <span style={{ color: '#666' }}>Bridge Fee:</span>
                  <span style={{ fontWeight: '500' }}>
                    {feeBreakdown.bridgeFee.amount} {tokenType} (
                    {feeBreakdown.bridgeFee.percentage}%)
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontWeight: 'bold',
                    marginTop: '8px',
                    paddingTop: '8px',
                    borderTop: '2px solid #ddd',
                    fontSize: '16px',
                  }}
                >
                  <span>Total Fee:</span>
                  <span>${feeBreakdown.totalFeeUSD} USD</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginTop: '12px',
                    fontSize: '13px',
                    color: '#666',
                    fontStyle: 'italic',
                    padding: '12px',
                    backgroundColor: '#fff',
                    borderRadius: '4px',
                    border: '1px solid #e0e0e0',
                  }}
                >
                  <span>You'll receive:</span>
                  <span
                    style={{
                      fontWeight: 'bold',
                      color: '#28a745',
                      fontSize: '16px',
                    }}
                  >
                    {feeBreakdown.outputAmount} {tokenType} (HyperEVM)
                  </span>
                </div>
              </div>
            </div>
          ) : flowType === 'offramp' && offrampFeeBreakdown ? (
            <div
              style={{
                padding: '20px',
                backgroundColor: '#f8f9fa',
                borderRadius: '8px',
                border: '1px solid #e0e0e0',
              }}
            >
              <div
                style={{
                  fontWeight: 'bold',
                  marginBottom: '16px',
                  fontSize: '18px',
                }}
              >
                Total Fee Breakdown:
              </div>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '14px',
                  }}
                >
                  <span style={{ color: '#666' }}>Bridge Fee:</span>
                  <span style={{ fontWeight: '500' }}>
                    {offrampFeeBreakdown.bridgeFee.amount} {tokenType} (
                    {offrampFeeBreakdown.bridgeFee.percentage}%)
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '14px',
                    }}
                  >
                    <span style={{ color: '#666' }}>Offramp Fee:</span>
                    <span style={{ fontWeight: '500' }}>
                      {offrampFeeBreakdown.offrampFee.amount}{' '}
                      {offrampFeeBreakdown.offrampFee.currency} (
                      {offrampFeeBreakdown.offrampFee.percentage}%)
                    </span>
                  </div>
                  {parseFloat(offrampFeeBreakdown.offrampFee.spread) > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '11px',
                        paddingLeft: '12px',
                        color: '#888',
                      }}
                    >
                      <span>
                        • Explicit Fee:{' '}
                        {offrampFeeBreakdown.offrampFee.explicitFee}{' '}
                        {offrampFeeBreakdown.offrampFee.currency}
                      </span>
                      <span>
                        • Spread: {offrampFeeBreakdown.offrampFee.spread}{' '}
                        {offrampFeeBreakdown.offrampFee.currency}
                      </span>
                    </div>
                  )}
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontWeight: 'bold',
                    marginTop: '8px',
                    paddingTop: '8px',
                    borderTop: '2px solid #ddd',
                    fontSize: '16px',
                  }}
                >
                  <span>Total Fee:</span>
                  <span>${offrampFeeBreakdown.totalFeeUSD} USD</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginTop: '12px',
                    fontSize: '13px',
                    color: '#666',
                    fontStyle: 'italic',
                    padding: '12px',
                    backgroundColor: '#fff',
                    borderRadius: '4px',
                    border: '1px solid #e0e0e0',
                  }}
                >
                  <span>You'll receive:</span>
                  <span
                    style={{
                      fontWeight: 'bold',
                      color: '#28a745',
                      fontSize: '16px',
                    }}
                  >
                    ${offrampFeeBreakdown.outputAmount} USD
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div
              style={{
                padding: '12px',
                backgroundColor: '#fff3cd',
                borderRadius: '4px',
                fontSize: '14px',
                color: '#856404',
              }}
            >
              Unable to calculate fees. Please check your token configuration.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
