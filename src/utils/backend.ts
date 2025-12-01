export interface BackendSwapRequest {
  fromToken: string; // 0x address
  toToken: string; // 0x address
  amountWei: string; // stringified wei
  chainId: number;
  fromAddress: string; // smart wallet address
}

export interface BackendSwapTransaction {
  to: `0x${string}`;
  data: `0x${string}`;
  value?: string;
}

export interface BackendSwapResponse {
  transactions: BackendSwapTransaction[];
  quote?: unknown;
  routeId?: string;
}

const BASE_URL = process.env.REACT_APP_BACKEND_URL || '';

export async function fetchSwapTransactions(
  payload: BackendSwapRequest
): Promise<BackendSwapResponse> {
  if (!BASE_URL) throw new Error('Missing REACT_APP_BACKEND_URL');
  const res = await fetch(`${BASE_URL}/api/swap/route`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Backend swap error: ${res.status} ${text}`);
  }
  const json = (await res.json()) as BackendSwapResponse;
  if (!json.transactions || json.transactions.length === 0) {
    throw new Error('Backend returned no transactions');
  }
  return json;
}

export interface BackendBridgeRequest {
  fromChainId: number; // HypeEVM (999)
  toChainId: number; // Arbitrum (42161)
  fromToken: string; // USDT0 on HypeEVM
  toToken: string; // USDT on Arbitrum
  amountWei: string; // stringified wei
  fromAddress: string; // smart wallet address
  slippage?: number; // Optional slippage tolerance (e.g., 0.02 for 2%)
}

export interface BackendBridgeTransaction {
  to: `0x${string}`;
  data: `0x${string}`;
  value?: string;
  chainId?: number; // Chain ID where this transaction should be executed
}

export interface BridgeQuote {
  fromAmount: string; // Input amount in wei
  toAmount: string; // Output amount in wei
  gasCosts?: Array<{
    type: string;
    amount: string;
    amountUSD?: string;
    token: {
      address: string;
      symbol: string;
      decimals: number;
    };
  }>;
  feeCosts?: Array<{
    name: string;
    description: string;
    percentage?: string;
    amount: string;
    amountUSD?: string;
    token: {
      address: string;
      symbol: string;
      decimals: number;
    };
  }>;
  estimatedGas?: string;
  estimatedGasUSD?: string;
}

export interface BackendBridgeResponse {
  transactions: BackendBridgeTransaction[];
  quote?: BridgeQuote;
  routeId?: string;
  estimatedTime?: number; // Estimated bridge time in seconds
}

export async function fetchBridgeTransactions(
  payload: BackendBridgeRequest
): Promise<BackendBridgeResponse> {
  if (!BASE_URL) throw new Error('Missing REACT_APP_BACKEND_URL');
  const res = await fetch(`${BASE_URL}/api/bridge/route`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Backend bridge error: ${res.status} ${text}`);
  }
  const json = (await res.json()) as BackendBridgeResponse;
  if (!json.transactions || json.transactions.length === 0) {
    throw new Error('Backend returned no transactions');
  }
  return json;
}

// Changelly On-Ramp API Types
export interface ChangellyPaymentMethodOffer {
  offerId: string;
  amountExpectedTo: string;
  method: string;
  methodName: string;
  rate: string;
  invertedRate: string;
  fee: string;
}

export interface ChangellyOffer {
  providerCode: string;
  offerId: string;
  rate: string;
  invertedRate: string;
  fee: string;
  amountFrom: string;
  amountExpectedTo: string;
  paymentMethodOffer: ChangellyPaymentMethodOffer[];
  additionalData?: Record<string, unknown>;
  errorType?: string;
  errorMessage?: string;
  errorDetails?: unknown;
}

export interface ChangellyOffersRequest {
  currencyFrom: string; // e.g., "USD", "EUR"
  currencyTo: string; // e.g., "USDCBASE", "USDC"
  amountFrom: string; // e.g., "100"
  country: string; // e.g., "PH", "US", "FR"
  state?: string; // Required for US: two-letter USPS code (e.g., "CA", "NY", "TX")
}

export interface ChangellyCreateOrderRequest {
  externalOrderId: string;
  externalUserId: string;
  providerCode: string;
  currencyFrom: string;
  currencyTo: string;
  amountFrom: string;
  country: string;
  state?: string;
  walletAddress: string;
  paymentMethod: string;
  returnSuccessUrl: string;
  returnFailedUrl: string;
  callbackUrl?: string; // Webhook callback URL for status updates
}

export interface ChangellyCreateOrderResponse {
  redirectUrl: string;
  returnFailedUrl: string;
  returnSuccessUrl: string;
  orderId: string;
  externalUserId: string;
  externalOrderId: string;
  providerCode: string;
  type: string;
  currencyFrom: string;
  currencyTo: string;
  amountFrom: string;
  country: string;
  state?: string;
  ip?: string | null;
  walletAddress: string;
  walletExtraId?: string | null;
  refundAddress?: string | null;
  paymentMethod: string;
  userAgent?: string | null;
  metadata?: unknown;
  createdAt: string;
}

export async function fetchChangellyOffers(
  params: ChangellyOffersRequest
): Promise<ChangellyOffer[]> {
  if (!BASE_URL) throw new Error('Missing REACT_APP_BACKEND_URL');
  const queryParams = new URLSearchParams({
    currencyFrom: params.currencyFrom,
    currencyTo: params.currencyTo,
    amountFrom: params.amountFrom,
    country: params.country,
  });
  // Add state if provided (required for US)
  if (params.state) {
    queryParams.append('state', params.state);
  }
  const res = await fetch(
    `${BASE_URL}/api/changelly/onramp/offers?${queryParams.toString()}`,
    {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Changelly offers error: ${res.status} ${text}`);
  }
  const json = (await res.json()) as ChangellyOffer[];
  return json;
}

export async function createChangellyOrder(
  payload: ChangellyCreateOrderRequest
): Promise<ChangellyCreateOrderResponse> {
  if (!BASE_URL) throw new Error('Missing REACT_APP_BACKEND_URL');
  const res = await fetch(`${BASE_URL}/api/changelly/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Changelly order error: ${res.status} ${text}`);
  }
  const json = (await res.json()) as ChangellyCreateOrderResponse;
  return json;
}

export interface ChangellyOrderStatus {
  orderId: string;
  externalOrderId: string;
  status:
    | 'created'
    | 'pending'
    | 'hold'
    | 'refunded'
    | 'expired'
    | 'failed'
    | 'complete'; // Changelly uses 'complete' not 'finished'
  providerCode: string;
  currencyFrom: string;
  currencyTo: string;
  amountFrom: string;
  amountTo?: string;
  walletAddress: string;
  createdAt: string;
  updatedAt?: string;
  errorMessage?: string;
}

export async function getChangellyOrderStatus(
  orderId: string
): Promise<ChangellyOrderStatus> {
  if (!BASE_URL) throw new Error('Missing REACT_APP_BACKEND_URL');
  const res = await fetch(
    `${BASE_URL}/api/changelly/orders/${orderId}/status`,
    {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Changelly order status error: ${res.status} ${text}`);
  }
  const json = (await res.json()) as ChangellyOrderStatus;
  return json;
}

// Test endpoint to simulate webhook (for development/testing only)
// This allows testing the webhook flow without real payments
export async function simulateChangellyWebhook(
  orderId: string,
  status: 'pending' | 'complete' | 'failed' | 'hold' = 'complete'
): Promise<void> {
  if (!BASE_URL) throw new Error('Missing REACT_APP_BACKEND_URL');
  const res = await fetch(`${BASE_URL}/api/changelly/webhook/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderId,
      status,
      // Include other required fields for testing
      externalOrderId: `test_${orderId}`,
      providerCode: 'wert',
      currencyFrom: 'USD',
      currencyTo: 'USDCBASE',
      amountFrom: '100',
      walletAddress: '0x0000000000000000000000000000000000000000',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Simulate webhook error: ${res.status} ${text}`);
  }
}

// Changelly Off-Ramp API Types
export interface ChangellyOfframpOffersRequest {
  currencyFrom: string; // e.g., "USDCBASE", "USDC"
  currencyTo: string; // e.g., "USD", "EUR"
  amountFrom: string; // e.g., "100"
  country: string; // e.g., "PH", "US", "FR"
  state?: string; // Required for US: two-letter USPS code (e.g., "CA", "NY", "TX")
}

export interface ChangellyCreateOfframpOrderRequest {
  externalOrderId: string;
  externalUserId: string;
  providerCode: string;
  currencyFrom: string;
  currencyTo: string;
  amountFrom: string;
  country: string;
  state?: string;
  walletAddress: string;
  refundAddress: string; // Address to refund to if order fails
  paymentMethod: string;
  returnSuccessUrl: string;
  returnFailedUrl: string;
  callbackUrl?: string; // Webhook callback URL for status updates
}

export async function fetchChangellyOfframpOffers(
  params: ChangellyOfframpOffersRequest
): Promise<ChangellyOffer[]> {
  if (!BASE_URL) throw new Error('Missing REACT_APP_BACKEND_URL');
  const queryParams = new URLSearchParams({
    currencyFrom: params.currencyFrom,
    currencyTo: params.currencyTo,
    amountFrom: params.amountFrom,
    country: params.country,
  });
  // Add state if provided (required for US)
  if (params.state) {
    queryParams.append('state', params.state);
  }
  const res = await fetch(
    `${BASE_URL}/api/changelly/offramp/offers?${queryParams.toString()}`,
    {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Changelly offramp offers error: ${res.status} ${text}`);
  }
  const json = (await res.json()) as ChangellyOffer[];
  return json;
}

export async function createChangellyOfframpOrder(
  payload: ChangellyCreateOfframpOrderRequest
): Promise<ChangellyCreateOrderResponse> {
  if (!BASE_URL) throw new Error('Missing REACT_APP_BACKEND_URL');
  const res = await fetch(`${BASE_URL}/api/changelly/offramp/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Changelly offramp order error: ${res.status} ${text}`);
  }
  const json = (await res.json()) as ChangellyCreateOrderResponse;
  return json;
}
