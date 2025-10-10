const BACKEND_BASE_URL =
  process.env.REACT_APP_BACKEND_URL || 'http://localhost:3000';

export interface CreateProxyRequest {
  owner: string;
  signature: string;
  message: string;
}

export interface CreateProxyResponse {
  success: boolean;
  proxyAddress: string;
  transactionHash: string;
  salt: string;
  message: string;
}

export interface TransferERC20Request {
  proxyAddress: string;
  owner: string;
  ownerSignature: string;
  tokenAddress: string;
  to: string;
  amount: string;
}

export interface GetTransferHashRequest {
  proxyAddress: string;
  tokenAddress: string;
  to: string;
  amount: string;
}

export interface GetTransferHashResponse {
  success: boolean;
  data: {
    transactionHash: string;
    txData: {
      to: string;
      value: string;
      data: string;
      operation: number;
      safeTxGas: string;
      baseGas: string;
      gasPrice: string;
      gasToken: string;
      refundReceiver: string;
      nonce: string;
    };
  };
  message: string;
}

export interface BatchTransactionItem {
  to: string;
  value: string;
  data: string;
  operation?: number;
}

export interface BatchTransactionRequest {
  proxyAddress: string;
  owner: string;
  ownerSignature: string;
  transactions: BatchTransactionItem[];
}

export interface GetBatchTransactionHashRequest {
  proxyAddress: string;
  transactions: BatchTransactionItem[];
}

export interface BatchTransactionResponse {
  success: boolean;
  transactionHash: string;
  from: string;
  transactions: BatchTransactionItem[];
  gasUsed?: string;
}

export interface BatchStakeRequest {
  proxyAddress: string;
  owner: string;
  ownerSignature: string;
  stakingContract: string;
  tokenAddress: string;
  amounts: string[];
  recipients?: string[];
}

export interface TransferERC20Response {
  success: boolean;
  transactionHash: string;
  message: string;
}

export interface ProxyInfo {
  address: string;
  balance: string;
  deployed: boolean;
  owners: string[];
  threshold: string;
  type: string;
}

export interface RelayerInfo {
  address: string;
  balance: string;
  isActive: boolean;
}

class BackendApiService {
  private baseUrl: string;

  constructor(baseUrl: string = BACKEND_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  private async makeRequest<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;

    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        errorData.message || `HTTP error! status: ${response.status}`
      );
    }

    return response.json();
  }

  async createProxy(data: CreateProxyRequest): Promise<CreateProxyResponse> {
    return this.makeRequest<CreateProxyResponse>('/proxy/create', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getProxyInfo(
    address: string
  ): Promise<{ success: boolean; data: ProxyInfo }> {
    return this.makeRequest<{ success: boolean; data: ProxyInfo }>(
      `/proxy/info/${address}`
    );
  }

  async getRelayerInfo(): Promise<{ success: boolean; data: RelayerInfo }> {
    return this.makeRequest<{ success: boolean; data: RelayerInfo }>(
      '/proxy/relayer'
    );
  }

  async getTransferHash(
    data: GetTransferHashRequest
  ): Promise<GetTransferHashResponse> {
    return this.makeRequest<GetTransferHashResponse>(
      '/proxy/get-transfer-hash',
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    );
  }

  async transferERC20(
    data: TransferERC20Request
  ): Promise<TransferERC20Response> {
    return this.makeRequest<TransferERC20Response>('/proxy/transfer-erc20', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getERC20Balance(
    proxyAddress: string,
    tokenAddress: string
  ): Promise<{
    success: boolean;
    data: { balance: string; formatted: string };
  }> {
    return this.makeRequest<{
      success: boolean;
      data: { balance: string; formatted: string };
    }>(`/proxy/balance-erc20/${proxyAddress}/${tokenAddress}`);
  }

  async getBatchTransactionHash(
    data: GetBatchTransactionHashRequest
  ): Promise<GetTransferHashResponse> {
    return this.makeRequest<GetTransferHashResponse>('/proxy/batch/get-hash', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async executeBatchTransaction(
    data: BatchTransactionRequest
  ): Promise<BatchTransactionResponse> {
    return this.makeRequest<BatchTransactionResponse>('/proxy/batch/execute', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async executeBatchStake(
    data: BatchStakeRequest
  ): Promise<BatchTransactionResponse> {
    return this.makeRequest<BatchTransactionResponse>('/proxy/batch/stake', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getBatchStakeTransactionHash(data: {
    proxyAddress: string;
    stakingContract: string;
    tokenAddress: string;
    amounts: string[];
    recipients?: string[];
  }): Promise<GetTransferHashResponse> {
    return this.makeRequest<GetTransferHashResponse>(
      '/proxy/batch/stake/get-hash',
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    );
  }
}

export const backendApi = new BackendApiService();
