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

export interface BackendBridgeResponse {
  transactions: BackendBridgeTransaction[];
  quote?: unknown;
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
