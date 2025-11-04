export interface BackendSwapRequest {
  fromToken: string; // 0x address
  toToken: string;   // 0x address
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


