import React, { useState } from 'react';
import { useSmartWallet } from '../hooks/useSmartWallet';
import {
  fetchChangellyOfframpOffers,
  createChangellyOfframpOrder,
  ChangellyOffer,
  ChangellyPaymentMethodOffer,
} from '../utils/backend';
import { WertModal } from './WertModal';

interface ChangellyOfframpProps {
  currencyFrom?: string; // Default: "USDCBASE" for Base
  currencyTo?: string; // Default: "USD"
  onSuccess?: () => void;
  onError?: (error: string) => void;
}

export function ChangellyOfframp({
  currencyFrom = 'USDCBASE',
  currencyTo = 'USD',
  onSuccess,
  onError,
}: ChangellyOfframpProps) {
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

    try {
      const fetchedOffers = await fetchChangellyOfframpOffers({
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
      const externalOrderId = `order_${Date.now()}_${Math.random()
        .toString(36)
        .substring(7)}`;
      const externalUserId = smartWallet.address;

      // Construct valid absolute URLs
      // Changelly docs: https://fiat-api.changelly.com/docs/endpoints/create-order-off-ramp#usage-of-return-urls
      // URLs must be valid URL addresses (e.g., https://example.com/success)

      // Use environment variable if available, otherwise construct from current location
      let baseUrl = process.env.REACT_APP_FRONTEND_URL;

      if (!baseUrl) {
        // Construct from current location
        baseUrl = `${window.location.protocol}//${window.location.host}`;
      }

      // Ensure baseUrl is a valid URL with protocol
      // Remove any trailing slashes
      baseUrl = baseUrl.replace(/\/+$/, '');

      // Ensure protocol is present
      if (!baseUrl.match(/^https?:\/\//)) {
        // If no protocol, use current protocol
        baseUrl = `${window.location.protocol}//${baseUrl.replace(
          /^\/\//,
          ''
        )}`;
      }

      // Construct full URLs - ensure paths start with /
      // Include provider and orderId in URL for tracking
      // Note: MoonPay and Transak will append additional query params
      // Wert and Banxa don't append params, so we include them here
      const returnSuccessUrl = `${baseUrl}/offramp-success?provider=${encodeURIComponent(
        selectedOffer.offer.providerCode
      )}&externalOrderId=${encodeURIComponent(externalOrderId)}`;
      const returnFailedUrl = `${baseUrl}/offramp-failed?provider=${encodeURIComponent(
        selectedOffer.offer.providerCode
      )}&externalOrderId=${encodeURIComponent(externalOrderId)}`;

      // Construct callback URL for webhooks
      // Backend will receive webhooks from Changelly and store order status
      const backendUrl = process.env.REACT_APP_BACKEND_URL;
      const callbackUrl = backendUrl
        ? `${backendUrl}/api/changelly/offramp/webhook`
        : undefined;

      const order = await createChangellyOfframpOrder({
        externalOrderId,
        externalUserId,
        providerCode: selectedOffer.offer.providerCode,
        currencyFrom,
        currencyTo,
        amountFrom: amount,
        country,
        ...(country === 'US' && state ? { state } : {}), // Include state only for US
        walletAddress: smartWallet.address,
        refundAddress: smartWallet.address, // Refund to same wallet address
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
          'Changelly requires URLs with a top-level domain (TLD) like .com, .org, etc. ' +
          'Examples that work: http://example.com, http://localhost.com ' +
          "Examples that don't work: http://localhost:3001, http://127.0.0.1 " +
          '\n\n' +
          'Please set REACT_APP_FRONTEND_URL in your .env file to a URL with a TLD. ' +
          'For development: REACT_APP_FRONTEND_URL=http://localhost.com ' +
          'For production: REACT_APP_FRONTEND_URL=https://yourdomain.com';
      }

      setError(errorMessage);
      onError?.(errorMessage);
      setCreatingOrder(false);
    }
  };

  return (
    <div className="changelly-offramp">
      <div style={{ marginBottom: '16px' }}>
        <label
          htmlFor="changelly-offramp-amount"
          style={{
            display: 'block',
            marginBottom: '8px',
            fontWeight: 'bold',
          }}
        >
          Amount ({currencyFrom}):
        </label>
        <input
          id="changelly-offramp-amount"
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
          htmlFor="changelly-offramp-country"
          style={{
            display: 'block',
            marginBottom: '8px',
            fontWeight: 'bold',
          }}
        >
          Country Code:
        </label>
        <input
          id="changelly-offramp-country"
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
            htmlFor="changelly-offramp-state"
            style={{
              display: 'block',
              marginBottom: '8px',
              fontWeight: 'bold',
            }}
          >
            State (USPS Code) <span style={{ color: '#dc3545' }}>*</span>:
          </label>
          <input
            id="changelly-offramp-state"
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
                  : `Sell ${selectedOffer.paymentMethod.amountExpectedTo} ${currencyTo} via ${selectedOffer.paymentMethod.methodName}`}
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

