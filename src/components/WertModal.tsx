import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getChangellyOrderStatus } from '../utils/backend';

interface WertModalProps {
  isOpen: boolean;
  onClose: () => void;
  redirectUrl: string;
  externalOrderId: string;
  orderId: string; // Changelly order ID for polling
  provider: string;
}

export function WertModal({
  isOpen,
  onClose,
  redirectUrl,
  externalOrderId,
  orderId,
  provider,
}: WertModalProps) {
  const navigate = useNavigate();
  const popupRef = useRef<Window | null>(null);
  const [status, setStatus] = useState<
    'opening' | 'waiting' | 'processing' | 'success' | 'error'
  >('opening');
  const [error, setError] = useState<string | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Open popup when modal opens
  useEffect(() => {
    if (!isOpen) return;

    // Open Wert payment page in popup
    const popup = window.open(
      redirectUrl,
      'wert-payment',
      'width=600,height=700,scrollbars=yes,resizable=yes'
    );

    if (!popup) {
      setError(
        'Popup blocked. Please allow popups for this site and try again.'
      );
      setStatus('error');
      return;
    }

    popupRef.current = popup;
    setStatus('waiting');

    // Check if popup was closed manually
    const checkPopupClosed = setInterval(() => {
      if (popup.closed) {
        clearInterval(checkPopupClosed);
        if (pollingIntervalRef.current) {
          clearInterval(pollingIntervalRef.current);
          pollingIntervalRef.current = null;
        }
        if (status !== 'success' && status !== 'error') {
          setStatus('error');
          setError(
            'Payment window was closed. If you completed payment, please wait a moment.'
          );
        }
      }
    }, 1000);

    return () => {
      clearInterval(checkPopupClosed);
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    };
  }, [isOpen, redirectUrl]);

  // Poll order status
  useEffect(() => {
    if (!isOpen || status === 'success' || status === 'error') return;
    if (!orderId) {
      console.warn('[Wert Modal] No orderId provided for polling');
      return;
    }

    const pollOrderStatus = async () => {
      try {
        console.log('[Wert Modal] Polling order status:', orderId);
        const orderStatus = await getChangellyOrderStatus(orderId);
        console.log('[Wert Modal] Order status:', orderStatus);

        // Check if order is completed
        if (
          orderStatus.status === 'finished' ||
          orderStatus.status === 'processing'
        ) {
          console.log(
            '[Wert Modal] Order completed, closing popup and redirecting'
          );
          setStatus('success');

          // Close popup
          if (popupRef.current && !popupRef.current.closed) {
            popupRef.current.close();
          }

          // Stop polling
          if (pollingIntervalRef.current) {
            clearInterval(pollingIntervalRef.current);
            pollingIntervalRef.current = null;
          }

          // Small delay before redirect to show success message
          setTimeout(() => {
            handleTransactionComplete();
          }, 1000);
        } else if (
          orderStatus.status === 'failed' ||
          orderStatus.status === 'cancelled'
        ) {
          setStatus('error');
          setError(
            orderStatus.errorMessage ||
              `Order ${orderStatus.status}. Please try again.`
          );

          // Close popup
          if (popupRef.current && !popupRef.current.closed) {
            popupRef.current.close();
          }

          // Stop polling
          if (pollingIntervalRef.current) {
            clearInterval(pollingIntervalRef.current);
            pollingIntervalRef.current = null;
          }
        } else if (orderStatus.status === 'pending') {
          // Order is pending payment - update status to processing
          setStatus((prevStatus) => {
            if (prevStatus === 'waiting') return 'processing';
            return prevStatus;
          });
        }
      } catch (err: any) {
        console.error('[Wert Modal] Error polling order status:', err);
        // Don't set error immediately - might be temporary
        // Only set error if we've been polling for a while
      }
    };

    // Start polling immediately, then every 3 seconds
    pollOrderStatus();
    pollingIntervalRef.current = setInterval(pollOrderStatus, 3000);

    return () => {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    };
  }, [isOpen, orderId, status]);

  const handleTransactionComplete = () => {
    // Stop polling
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }

    // Close popup if still open
    if (popupRef.current && !popupRef.current.closed) {
      popupRef.current.close();
    }

    // Close modal
    onClose();

    // Navigate to success page with order info
    navigate(
      `/success?provider=${encodeURIComponent(
        provider
      )}&externalOrderId=${encodeURIComponent(externalOrderId)}`
    );
  };

  const handleClose = () => {
    // Stop polling
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }

    // Close popup if still open
    if (popupRef.current && !popupRef.current.closed) {
      popupRef.current.close();
    }

    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        padding: '20px',
      }}
      onClick={(e) => {
        // Close on backdrop click
        if (e.target === e.currentTarget && status !== 'processing') {
          handleClose();
        }
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '600px',
          height: '90vh',
          maxHeight: '800px',
          backgroundColor: '#fff',
          borderRadius: '8px',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.3)',
          display: 'flex',
          flexDirection: 'column',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e0e0e0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 'bold' }}>
            Complete Your Purchase
          </h3>
          <button
            onClick={handleClose}
            disabled={status === 'processing'}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '24px',
              cursor: status === 'processing' ? 'not-allowed' : 'pointer',
              color: status === 'processing' ? '#ccc' : '#666',
              padding: '0',
              width: '30px',
              height: '30px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {/* Status Content */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '40px 20px',
            textAlign: 'center',
          }}
        >
          {status === 'opening' && (
            <>
              <div
                className="loading-spinner"
                style={{ width: '50px', height: '50px', marginBottom: '20px' }}
              ></div>
              <h3 style={{ marginBottom: '12px', color: '#333' }}>
                Opening Payment Window...
              </h3>
              <p style={{ color: '#666', fontSize: '14px' }}>
                Please allow popups if prompted.
              </p>
            </>
          )}

          {status === 'waiting' && (
            <>
              <div
                className="loading-spinner"
                style={{ width: '50px', height: '50px', marginBottom: '20px' }}
              ></div>
              <h3 style={{ marginBottom: '12px', color: '#333' }}>
                Completing Payment...
              </h3>
              <p
                style={{
                  color: '#666',
                  fontSize: '14px',
                  marginBottom: '16px',
                }}
              >
                Please complete your payment in the popup window.
              </p>
              <p style={{ color: '#999', fontSize: '12px' }}>
                We'll automatically detect when your payment is complete.
              </p>
            </>
          )}

          {status === 'processing' && (
            <>
              <div
                className="loading-spinner"
                style={{ width: '50px', height: '50px', marginBottom: '20px' }}
              ></div>
              <h3 style={{ marginBottom: '12px', color: '#333' }}>
                Payment Received!
              </h3>
              <p
                style={{
                  color: '#666',
                  fontSize: '14px',
                  marginBottom: '16px',
                }}
              >
                Processing your payment...
              </p>
              <p style={{ color: '#999', fontSize: '12px' }}>
                This may take a few moments.
              </p>
            </>
          )}

          {status === 'success' && (
            <>
              <div
                style={{
                  fontSize: '64px',
                  marginBottom: '20px',
                  color: '#28a745',
                }}
              >
                ✓
              </div>
              <h3 style={{ marginBottom: '12px', color: '#28a745' }}>
                Payment Successful!
              </h3>
              <p style={{ color: '#666', fontSize: '14px' }}>
                Redirecting you now...
              </p>
            </>
          )}

          {status === 'error' && (
            <>
              <div
                style={{
                  fontSize: '64px',
                  marginBottom: '20px',
                  color: '#dc3545',
                }}
              >
                ✕
              </div>
              <h3 style={{ marginBottom: '12px', color: '#dc3545' }}>
                Payment Failed
              </h3>
              {error && (
                <p
                  style={{
                    color: '#666',
                    fontSize: '14px',
                    marginBottom: '16px',
                  }}
                >
                  {error}
                </p>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid #e0e0e0',
            backgroundColor: '#f8f9fa',
            fontSize: '12px',
            color: '#666',
            textAlign: 'center',
          }}
        >
          {status === 'waiting' || status === 'processing' ? (
            <div>
              <p style={{ marginBottom: '8px' }}>
                Don't close this window. Complete your payment in the popup.
              </p>
              <button
                onClick={() => {
                  if (popupRef.current && !popupRef.current.closed) {
                    popupRef.current.focus();
                  } else {
                    // Reopen popup if it was closed
                    const popup = window.open(
                      redirectUrl,
                      'wert-payment',
                      'width=600,height=700,scrollbars=yes,resizable=yes'
                    );
                    if (popup) {
                      popupRef.current = popup;
                    }
                  }
                }}
                style={{
                  background: '#007bff',
                  color: '#fff',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                }}
              >
                {popupRef.current && !popupRef.current.closed
                  ? 'Focus Payment Window'
                  : 'Open Payment Window'}
              </button>
            </div>
          ) : status === 'error' ? (
            <div>
              <button
                onClick={handleClose}
                style={{
                  background: '#6c757d',
                  color: '#fff',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                }}
              >
                Close
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
