import React, { useEffect, useRef, useState } from 'react';
import { Transak } from '@transak/transak-sdk';
import { useSmartWallet } from '../hooks/useSmartWallet';

interface OnrampTransakProps {
  onClosed?: () => void;
  onSuccess?: (fiatOrderId: string) => void;
}

export function OnrampTransak({ onClosed, onSuccess }: OnrampTransakProps) {
  const { smartWallet } = useSmartWallet();
  const transakRef = useRef<any>(null);
  const [isOpen, setIsOpen] = useState(false);

  const apiKey = process.env.REACT_APP_TRANSAK_API_KEY || '';

  useEffect(() => {
    if (!apiKey || !smartWallet?.address) {
      return;
    }

    // Use window postMessage listener for Transak events
    const handleMessage = (event: MessageEvent) => {
      if (event.data && typeof event.data === 'object') {
        const { eventId, status } = event.data;
        if (eventId === 'TRANSAK_WIDGET_CLOSE') {
          setIsOpen(false);
          onClosed?.();
        } else if (eventId === 'TRANSAK_ORDER_SUCCESSFUL' && status) {
          onSuccess?.(status.id || status.orderId || '');
        }
      }
    };

    window.addEventListener('message', handleMessage);

    return () => {
      window.removeEventListener('message', handleMessage);
      if (transakRef.current) {
        try {
          transakRef.current.close?.();
        } catch {}
      }
    };
  }, [apiKey, smartWallet?.address, onClosed, onSuccess]);

  const open = () => {
    if (!apiKey || !smartWallet?.address) return;

    const transak = new Transak({
      apiKey,
      environment: (process.env.REACT_APP_TRANSAK_ENV || 'STAGING') as
        | 'STAGING'
        | 'PRODUCTION',
      widgetHeight: '630px',
      widgetWidth: '100%',
      defaultCryptoCurrency: process.env.REACT_APP_HYPE_SYMBOL || 'HYPE',
      walletAddress: smartWallet.address,
      defaultFiatAmount: Number(
        process.env.REACT_APP_TRANSAK_DEFAULT_FIAT_AMOUNT || '50'
      ),
      hideMenu: true,
      isFeeCalculationHidden: false,
      networks: process.env.REACT_APP_TRANSAK_NETWORKS || 'HYPEREVM',
      cryptoCurrencyCode: process.env.REACT_APP_HYPE_TOKEN_ADDRESS || undefined,
    } as any);

    transakRef.current = transak;
    transak.init();
    setIsOpen(true);
  };

  if (!apiKey) {
    return (
      <div className="card warning">
        <div className="card-header">Onramp Unavailable</div>
        <div className="card-body">Missing REACT_APP_TRANSAK_API_KEY</div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">Buy HYPE (HyperEVM) with Fiat</div>
      <div className="card-body">
        <button
          className="primary"
          onClick={open}
          disabled={isOpen || !smartWallet?.address}
        >
          Buy with Transak
        </button>
        {!smartWallet?.address && (
          <div className="muted" style={{ marginTop: 8 }}>
            Connect your Privy smart wallet first.
          </div>
        )}
      </div>
    </div>
  );
}
