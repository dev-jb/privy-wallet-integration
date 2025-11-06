import { getRoutes, type RoutesRequest } from '@lifi/sdk';
import { Address } from 'viem';

export interface SwapParams {
  fromChainId: number;
  toChainId: number;
  fromToken: Address; // HYPE
  toToken: Address; // USDT0
  fromAddress: Address; // smart wallet address
  toAddress?: Address; // recipient, defaults to fromAddress
  amount: string; // in wei
}

export interface BridgeParams {
  fromChainId: number; // HypeEVM (999)
  toChainId: number; // Arbitrum (42161)
  fromToken: Address; // USDT0 on HypeEVM
  toToken: Address; // USDT on Arbitrum
  fromAddress: Address; // smart wallet address
  toAddress?: Address; // recipient, defaults to fromAddress
  amount: string; // in wei
}

export interface PreparedSwap {
  transactions: Array<{
    to: Address;
    data: `0x${string}`;
    value?: string;
  }>;
}

export interface PreparedBridge {
  transactions: Array<{
    to: Address;
    data: `0x${string}`;
    value?: string;
  }>;
  routeId?: string;
  estimatedTime?: number; // Estimated bridge time in seconds
}

export async function prepareSwap(params: SwapParams): Promise<PreparedSwap> {
  const request: RoutesRequest = {
    fromChainId: params.fromChainId,
    toChainId: params.toChainId,
    fromTokenAddress: params.fromToken,
    toTokenAddress: params.toToken,
    fromAddress: params.fromAddress,
    toAddress: params.toAddress || params.fromAddress,
    fromAmount: params.amount,
    options: {
      slippage: Number(process.env.REACT_APP_LIFI_SLIPPAGE || '0.01'),
      allowSwitchChain: false,
    },
  };

  const { routes } = await getRoutes(request);
  if (!routes || routes.length === 0) {
    throw new Error('No LI.FI routes found for requested swap');
  }

  const best = routes[0];
  const steps = best.steps || [];
  const transactions: PreparedSwap['transactions'] = [];

  for (const step of steps) {
    if (step.transactionRequest) {
      const tr = step.transactionRequest as any;
      transactions.push({
        to: tr.to,
        data: tr.data,
        value: tr.value ? String(tr.value) : undefined,
      });
    }
  }

  if (transactions.length === 0) {
    throw new Error('No executable transactions in LI.FI route');
  }

  return { transactions };
}
