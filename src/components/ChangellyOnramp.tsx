import React, { useState } from 'react';
import { useSmartWallet } from '../hooks/useSmartWallet';
import {
  fetchChangellyOffers,
  createChangellyOrder,
  ChangellyOffer,
  ChangellyPaymentMethodOffer,
} from '../utils/backend';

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
  const [offers, setOffers] = useState<ChangellyOffer[]>([]);
  const [loadingOffers, setLoadingOffers] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState<{
    offer: ChangellyOffer;
    paymentMethod: ChangellyPaymentMethodOffer;
  } | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      const fetchedOffers = await fetchChangellyOffers({
        currencyFrom,
        currencyTo,
        amountFrom: amount,
        country,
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
      // According to Changelly docs: https://fiat-api.changelly.com/docs/endpoints/create-order-on-ramp#usage-of-return-urls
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
      const returnSuccessUrl = `${baseUrl}/success`;
      const returnFailedUrl = `${baseUrl}/failed`;

      // Validate URLs are properly formatted absolute URLs using URL constructor
      // This ensures they're valid according to URL standards
      let successUrlObj: URL;
      let failedUrlObj: URL;

      try {
        successUrlObj = new URL(returnSuccessUrl);
        failedUrlObj = new URL(returnFailedUrl);
      } catch (urlError: any) {
        const errorMsg = `Invalid URL format: ${urlError.message}. Success URL: ${returnSuccessUrl}, Failed URL: ${returnFailedUrl}. Please set REACT_APP_FRONTEND_URL in your .env file with a valid domain (e.g., https://example.com).`;
        console.error('[Changelly] URL validation error:', errorMsg);
        throw new Error(errorMsg);
      }

      // Ensure URLs have valid protocol (http or https)
      if (!['http:', 'https:'].includes(successUrlObj.protocol)) {
        throw new Error(
          `Invalid protocol: ${successUrlObj.protocol}. Only http:// and https:// are supported.`
        );
      }
      if (!['http:', 'https:'].includes(failedUrlObj.protocol)) {
        throw new Error(
          `Invalid protocol: ${failedUrlObj.protocol}. Only http:// and https:// are supported.`
        );
      }

      // Ensure URLs have a valid hostname (not empty)
      if (!successUrlObj.hostname || successUrlObj.hostname === '') {
        throw new Error(
          `Invalid hostname in returnSuccessUrl: ${returnSuccessUrl}`
        );
      }
      if (!failedUrlObj.hostname || failedUrlObj.hostname === '') {
        throw new Error(
          `Invalid hostname in returnFailedUrl: ${returnFailedUrl}`
        );
      }

      // Changelly requires URLs with a top-level domain (TLD) like .com, .org, etc.
      // Examples that work: http://example.com, http://localhost.com
      // Examples that don't work: http://localhost:3001, http://127.0.0.1
      const hasTLD = (hostname: string): boolean => {
        // Check if hostname has a TLD (contains a dot and has something after it)
        // This matches patterns like: example.com, localhost.com, subdomain.example.com
        // But not: localhost, 127.0.0.1, localhost:3001
        const parts = hostname.split('.');
        // Must have at least 2 parts (domain.tld) or more (subdomain.domain.tld)
        // And the last part should be at least 2 characters (like .com, .io, etc.)
        return parts.length >= 2 && parts[parts.length - 1].length >= 2;
      };

      if (!hasTLD(successUrlObj.hostname)) {
        throw new Error(
          `Invalid hostname: ${successUrlObj.hostname}. ` +
            `Changelly requires URLs with a top-level domain (TLD) like .com, .org, etc. ` +
            `Examples that work: http://example.com/success or http://localhost.com/success. ` +
            `Examples that don't work: http://localhost:3001/success or http://127.0.0.1/success. ` +
            `Please set REACT_APP_FRONTEND_URL to a URL with a TLD (e.g., http://localhost.com for development or https://yourdomain.com for production).`
        );
      }

      if (!hasTLD(failedUrlObj.hostname)) {
        throw new Error(
          `Invalid hostname: ${failedUrlObj.hostname}. ` +
            `Changelly requires URLs with a top-level domain (TLD) like .com, .org, etc. ` +
            `Examples that work: http://example.com/failed or http://localhost.com/failed. ` +
            `Examples that don't work: http://localhost:3001/failed or http://127.0.0.1/failed. ` +
            `Please set REACT_APP_FRONTEND_URL to a URL with a TLD (e.g., http://localhost.com for development or https://yourdomain.com for production).`
        );
      }

      // Log URLs for debugging
      console.log('[Changelly] Return URLs:', {
        returnSuccessUrl,
        returnFailedUrl,
        hostname: successUrlObj.hostname,
        protocol: successUrlObj.protocol,
      });

      const order = await createChangellyOrder({
        externalOrderId,
        externalUserId,
        providerCode: selectedOffer.offer.providerCode,
        currencyFrom,
        currencyTo,
        amountFrom: amount,
        country,
        walletAddress: smartWallet.address,
        paymentMethod: selectedOffer.paymentMethod.method,
        returnSuccessUrl,
        returnFailedUrl,
      });

      // Redirect to Changelly payment page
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
          Country Code (ISO 3166-1 alpha-2):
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
            country.length !== 2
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
                  : `Buy ${selectedOffer.paymentMethod.amountExpectedTo} ${currencyTo} with ${selectedOffer.paymentMethod.methodName}`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
