import React, { useState, useEffect } from 'react';
import { useSmartWallet } from '../hooks/useSmartWallet';
import {
  fetchChangellyOffers,
  createChangellyOrder,
  fetchBridgeTransactions,
  ChangellyOffer,
  ChangellyPaymentMethodOffer,
} from '../utils/backend';
import { WertModal } from './WertModal';
import {
  calculateTotalOnrampFees,
  TotalFeeBreakdown,
} from '../utils/feeCalculator';

interface ChangellyOnrampProps {
  currencyFrom?: string; // Default: "USD"
  currencyTo?: string; // Default: "USDCBASE" for Base, or "USDC" for Arbitrum
  onSuccess?: () => void;
  onError?: (error: string) => void;
}

export function ChangellyOnramp({
  currencyFrom = 'USD',
  currencyTo = 'USDCBASE',
  onSuccess,
  onError,
}: ChangellyOnrampProps) {
  const { smartWallet } = useSmartWallet();
  const [amount, setAmount] = useState<string>('100');
  const [country, setCountry] = useState<string>('US');
  const [state, setState] = useState<string>(''); // USPS two-letter state code for US
  const [offers, setOffers] = useState<ChangellyOffer[]>([]);
  const [loadingOffers, setLoadingOffers] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState<{
    offer: ChangellyOffer;
    paymentMethod: ChangellyPaymentMethodOffer;
  } | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Wert modal state
  const [wertModalOpen, setWertModalOpen] = useState(false);
  const [wertRedirectUrl, setWertRedirectUrl] = useState<string>('');
  const [wertExternalOrderId, setWertExternalOrderId] = useState<string>('');
  const [wertChangellyOrderId, setWertChangellyOrderId] = useState<string>('');

  // Fee calculation state
  const [feeBreakdown, setFeeBreakdown] = useState<TotalFeeBreakdown | null>(
    null
  );
  const [fetchingBridgeQuote, setFetchingBridgeQuote] = useState(false);

  const handleFetchOffers = async () => {
    if (!smartWallet?.address) {
      const err = 'Please connect your smart wallet first';
      setError(err);
      onError?.(err);
      return;
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      const err = 'Please enter a valid amount greater than 0';
      setError(err);
      onError?.(err);
      return;
    }

    setLoadingOffers(true);
    setError(null);
    setOffers([]);
    setSelectedOffer(null);
    setFeeBreakdown(null);

    try {
      const fetchedOffers = await fetchChangellyOffers({
        currencyFrom,
        currencyTo,
        amountFrom: amount,
        country,
        ...(country === 'US' && state ? { state } : {}), // Include state only for US
      });

      // Filter out offers with errors
      const validOffers = fetchedOffers.filter(
        (offer) => !offer.errorType && offer.paymentMethodOffer?.length > 0
      );

      if (validOffers.length === 0) {
        const err =
          'No offers available for this amount and country. Please try a different amount or country.';
        setError(err);
        onError?.(err);
        return;
      }

      setOffers(validOffers);
    } catch (err: any) {
      const errorMessage =
        err?.message || 'Failed to fetch offers. Please try again.';
      setError(errorMessage);
      onError?.(errorMessage);
    } finally {
      setLoadingOffers(false);
    }
  };

  const handleCreateOrder = async () => {
    if (!selectedOffer || !smartWallet?.address) {
      return;
    }

    setCreatingOrder(true);
    setError(null);

    try {
      // Custom external order ID for tracking
      const externalOrderId = `order_${Date.now()}_${Math.random()
        .toString(36)
        .substring(7)}`;
      const externalUserId = smartWallet.address;

      // Construct valid absolute URLs
      // Changelly docs: https://fiat-api.changelly.com/docs/endpoints/create-order-on-ramp#usage-of-return-urls
      // URLs must be valid URL addresses (e.g., https://example.com/success)

      // Use environment variable if available, otherwise construct from current location
      let baseUrl = process.env.REACT_APP_FRONTEND_URL;

      if (!baseUrl) {
        // baseUrl = `${window.location.protocol}//${window.location.host}`;
        const err = 'REACT_APP_FRONTEND_URL not present ';
        setError(err);
        onError?.(err);
        return;
      }

      // Ensure baseUrl is a valid URL with protocol
      // Remove any trailing slashes
      baseUrl = baseUrl.replace(/\/+$/, '');

      // Construct full URLs - ensure paths start with /
      // Include provider and orderId in URL for tracking
      // Note: MoonPay and Transak will append additional query params
      // Wert and Banxa don't append params, so we include them here
      const returnSuccessUrl = `${baseUrl}/success?provider=${encodeURIComponent(
        selectedOffer.offer.providerCode
      )}&externalOrderId=${encodeURIComponent(externalOrderId)}`;
      const returnFailedUrl = `${baseUrl}/failed?provider=${encodeURIComponent(
        selectedOffer.offer.providerCode
      )}&externalOrderId=${encodeURIComponent(externalOrderId)}`;

      // Construct callback URL for webhooks
      // Backend will receive webhooks from Changelly and store order status
      const backendUrl = process.env.REACT_APP_BACKEND_URL;
      const callbackUrl = backendUrl
        ? `${backendUrl}/api/changelly/webhook`
        : undefined;

      const order = await createChangellyOrder({
        externalOrderId,
        externalUserId,
        providerCode: selectedOffer.offer.providerCode,
        currencyFrom,
        currencyTo,
        amountFrom: amount,
        country,
        ...(country === 'US' && state ? { state } : {}), // Include state only for US
        walletAddress: smartWallet.address,
        paymentMethod: selectedOffer.paymentMethod.method,
        returnSuccessUrl,
        returnFailedUrl,
        ...(callbackUrl ? { callbackUrl } : {}), // Include callback URL if backend URL is configured
      });

      // For Wert: Open in popup modal with polling
      if (selectedOffer.offer.providerCode.toLowerCase() === 'wert') {
        setWertRedirectUrl(order.redirectUrl);
        setWertExternalOrderId(externalOrderId);
        setWertChangellyOrderId(order.orderId); // Store Changelly orderId for polling
        setWertModalOpen(true);
        setCreatingOrder(false);
        // Don't redirect, let modal handle popup and polling
        return;
      }

      // For other providers: Redirect normally
      window.location.href = order.redirectUrl;
      onSuccess?.();
    } catch (err: any) {
      let errorMessage =
        err?.message || 'Failed to create order. Please try again.';

      // Provide helpful guidance for URL validation errors
      if (
        errorMessage.includes('returnSuccessUrl') ||
        errorMessage.includes('returnFailedUrl') ||
        errorMessage.includes('must be a URL address')
      ) {
        errorMessage +=
          '\n\n' +
          'Invalid return URLs. Please set REACT_APP_FRONTEND_URL in your .env file to a valid URL.';
      }

      setError(errorMessage);
      onError?.(errorMessage);
      setCreatingOrder(false);
    }
  };

  // Fetch bridge quote when offer is selected to calculate total fees
  useEffect(() => {
    const fetchBridgeQuoteForFee = async () => {
      // Only fetch if we're bridging to HyperEVM (USDCBASE -> USDC on HyperEVM)
      if (
        !selectedOffer ||
        !smartWallet?.address ||
        currencyTo !== 'USDCBASE'
      ) {
        setFeeBreakdown(null);
        return;
      }

      try {
        setFetchingBridgeQuote(true);

        // Get the amount that will be received from Changelly (in USDC on Base)
        const usdcAmountOnBase = selectedOffer.paymentMethod.amountExpectedTo;

        // Convert to wei (assuming 6 decimals for USDC)
        const usdcDecimals = 6;
        const amountWei = BigInt(
          Math.floor(parseFloat(usdcAmountOnBase) * 10 ** usdcDecimals)
        ).toString();

        // Fetch bridge quote
        const baseChainId = 8453; // Base
        const hyperevmChainId = 999; // HyperEVM
        const usdcBaseToken = (process.env.REACT_APP_USDC_BASE_TOKEN_ADDRESS ||
          '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913') as `0x${string}`;
        const usdcHyperevmToken = (process.env
          .REACT_APP_USDC_HYPEREVM_TOKEN_ADDRESS || '') as `0x${string}`;

        if (
          !usdcHyperevmToken ||
          usdcHyperevmToken === '0x0000000000000000000000000000000000000000'
        ) {
          console.warn(
            'USDC HyperEVM token address not configured, skipping bridge fee calculation'
          );
          setFeeBreakdown(null);
          return;
        }

        const bridgeResponse = await fetchBridgeTransactions({
          fromChainId: baseChainId,
          toChainId: hyperevmChainId,
          fromToken: usdcBaseToken,
          toToken: usdcHyperevmToken,
          amountWei,
          fromAddress: smartWallet.address,
          slippage: Number(process.env.REACT_APP_LIFI_SLIPPAGE || '0.005'),
        });

        // Calculate total fees
        const breakdown = calculateTotalOnrampFees(
          selectedOffer.paymentMethod,
          bridgeResponse.quote,
          currencyFrom,
          usdcDecimals,
          selectedOffer.offer.amountFrom // Pass the input amount from parent offer
        );

        setFeeBreakdown(breakdown);
      } catch (error) {
        console.error(
          'Failed to fetch bridge quote for fee calculation:',
          error
        );
        setFeeBreakdown(null);
      } finally {
        setFetchingBridgeQuote(false);
      }
    };

    fetchBridgeQuoteForFee();
  }, [selectedOffer, smartWallet?.address, currencyFrom, currencyTo]);

  return (
    <div className="changelly-onramp">
      <div style={{ marginBottom: '16px' }}>
        <label
          htmlFor="changelly-amount"
          style={{
            display: 'block',
            marginBottom: '8px',
            fontWeight: 'bold',
          }}
        >
          Amount ({currencyFrom}):
        </label>
        <input
          id="changelly-amount"
          type="number"
          step="0.01"
          min="0"
          placeholder="100"
          value={amount}
          onChange={(e) => {
            const value = e.target.value;
            if (value === '' || /^\d*\.?\d*$/.test(value)) {
              setAmount(value);
              setError(null);
              setOffers([]);
              setSelectedOffer(null);
            }
          }}
          disabled={loadingOffers || creatingOrder}
          style={{
            width: '100%',
            padding: '10px',
            fontSize: '16px',
            border: '1px solid #ddd',
            borderRadius: '4px',
          }}
        />
      </div>

      <div style={{ marginBottom: '16px' }}>
        <label
          htmlFor="changelly-country"
          style={{
            display: 'block',
            marginBottom: '8px',
            fontWeight: 'bold',
          }}
        >
          Country Code:
        </label>
        <input
          id="changelly-country"
          type="text"
          maxLength={2}
          placeholder="US"
          value={country}
          onChange={(e) => {
            const value = e.target.value.toUpperCase();
            if (/^[A-Z]{0,2}$/.test(value)) {
              setCountry(value);
              // Reset state when country changes (state only needed for US)
              if (value !== 'US') {
                setState('');
              }
              setError(null);
              setOffers([]);
              setSelectedOffer(null);
            }
          }}
          disabled={loadingOffers || creatingOrder}
          style={{
            width: '100%',
            padding: '10px',
            fontSize: '16px',
            border: '1px solid #ddd',
            borderRadius: '4px',
          }}
        />
        <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
          Examples: US, PH, FR, GB, DE
        </div>
      </div>

      {/* State field - only show for US */}
      {country === 'US' && (
        <div style={{ marginBottom: '16px' }}>
          <label
            htmlFor="changelly-state"
            style={{
              display: 'block',
              marginBottom: '8px',
              fontWeight: 'bold',
            }}
          >
            State (USPS Code) <span style={{ color: '#dc3545' }}>*</span>:
          </label>
          <input
            id="changelly-state"
            type="text"
            maxLength={2}
            placeholder="CA"
            value={state}
            onChange={(e) => {
              const value = e.target.value.toUpperCase();
              if (/^[A-Z]{0,2}$/.test(value)) {
                setState(value);
                setError(null);
                setOffers([]);
                setSelectedOffer(null);
              }
            }}
            disabled={loadingOffers || creatingOrder}
            style={{
              width: '100%',
              padding: '10px',
              fontSize: '16px',
              border: '1px solid #ddd',
              borderRadius: '4px',
            }}
          />
          <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
            Required for US. Examples: CA (California), NY (New York), TX
            (Texas), FL (Florida)
          </div>
        </div>
      )}

      <div style={{ marginBottom: '16px' }}>
        <button
          className="action-button"
          onClick={handleFetchOffers}
          disabled={
            loadingOffers ||
            creatingOrder ||
            !smartWallet?.address ||
            !amount ||
            parseFloat(amount) <= 0 ||
            country.length !== 2 ||
            (country === 'US' && state.length !== 2) // Require state for US
          }
        >
          {loadingOffers ? 'Loading Offers...' : 'Get Offers'}
        </button>
        {!smartWallet?.address && (
          <div style={{ fontSize: '12px', color: '#666', marginTop: '8px' }}>
            Connect your smart wallet first
          </div>
        )}
      </div>

      {error && (
        <div
          className="error-text"
          style={{
            marginTop: '12px',
            marginBottom: '12px',
            color: '#dc3545',
            padding: '12px',
            backgroundColor: '#f8d7da',
            borderRadius: '4px',
            border: '1px solid #f5c6cb',
          }}
        >
          <strong>Error:</strong> {error}
        </div>
      )}

      {offers.length > 0 && (
        <div style={{ marginTop: '16px' }}>
          <h3 style={{ marginBottom: '12px', fontSize: '18px' }}>
            Available Offers
          </h3>
          {offers.map((offer) => (
            <div
              key={offer.offerId}
              style={{
                marginBottom: '16px',
                padding: '16px',
                border: '1px solid #ddd',
                borderRadius: '8px',
                backgroundColor: '#f9f9f9',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '12px',
                }}
              >
                <div>
                  <strong style={{ textTransform: 'capitalize' }}>
                    {offer.providerCode}
                  </strong>
                  <div style={{ fontSize: '12px', color: '#666' }}>
                    Rate: {offer.rate} | Fee: {offer.fee} {currencyFrom}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 'bold' }}>
                    {offer.amountExpectedTo} {currencyTo}
                  </div>
                  <div style={{ fontSize: '12px', color: '#666' }}>
                    from {offer.amountFrom} {currencyFrom}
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
                        setError(null);
                      }}
                      disabled={creatingOrder}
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
                        >{`Rate: ${paymentMethod.rate} | Fee: ${paymentMethod.fee} ${currencyFrom}`}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 'bold' }}>
                          {paymentMethod.amountExpectedTo} {currencyTo}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}

          {selectedOffer && (
            <div style={{ marginTop: '16px' }}>
              {/* Fee Breakdown Display */}
              {currencyTo === 'USDCBASE' && (
                <div style={{ marginBottom: '16px' }}>
                  {fetchingBridgeQuote ? (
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
                      Calculating total fees...
                    </div>
                  ) : feeBreakdown ? (
                    <div
                      style={{
                        padding: '12px',
                        backgroundColor: '#f8f9fa',
                        borderRadius: '4px',
                        fontSize: '14px',
                        border: '1px solid #e0e0e0',
                      }}
                    >
                      <div
                        style={{
                          fontWeight: 'bold',
                          marginBottom: '8px',
                          fontSize: '15px',
                        }}
                      >
                        Total Fee Breakdown:
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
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
                              fontSize: '13px',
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
                                • Explicit Fee:{' '}
                                {feeBreakdown.onrampFee.explicitFee}{' '}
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
                            fontSize: '13px',
                          }}
                        >
                          <span style={{ color: '#666' }}>Bridge Fee:</span>
                          <span style={{ fontWeight: '500' }}>
                            {feeBreakdown.bridgeFee.amount} USDC (
                            {feeBreakdown.bridgeFee.percentage}%)
                          </span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontWeight: 'bold',
                            marginTop: '6px',
                            paddingTop: '6px',
                            borderTop: '1px solid #ddd',
                            fontSize: '14px',
                          }}
                        >
                          <span>Total Fee:</span>
                          <span>${feeBreakdown.totalFeeUSD} USD</span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            marginTop: '8px',
                            fontSize: '12px',
                            color: '#666',
                            fontStyle: 'italic',
                          }}
                        >
                          <span>You'll receive:</span>
                          <span style={{ fontWeight: '500', color: '#28a745' }}>
                            {feeBreakdown.outputAmount} USDC (HyperEVM)
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}

              <button
                className="action-button"
                onClick={handleCreateOrder}
                disabled={creatingOrder}
                style={{
                  width: '100%',
                  padding: '12px',
                  fontSize: '16px',
                  fontWeight: 'bold',
                }}
              >
                {creatingOrder
                  ? 'Creating Order...'
                  : `Buy ${selectedOffer.paymentMethod.amountExpectedTo} ${currencyTo} with ${selectedOffer.paymentMethod.methodName}`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Wert Modal */}
      {wertModalOpen && (
        <WertModal
          isOpen={wertModalOpen}
          onClose={() => {
            setWertModalOpen(false);
            setWertRedirectUrl('');
            setWertExternalOrderId('');
            setWertChangellyOrderId('');
          }}
          redirectUrl={wertRedirectUrl}
          externalOrderId={wertExternalOrderId}
          orderId={wertChangellyOrderId}
          provider={selectedOffer?.offer.providerCode || 'wert'}
        />
      )}
    </div>
  );
}
