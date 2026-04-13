import { defineChain } from 'viem';
import { Asset, MarketSymbol } from '../types';

// ── ARC Testnet Chain Definition ─────────────────────────────

export const arcTestnet = defineChain({
  id: 5042002,
  name: 'ARC Testnet',
  nativeCurrency: {
    decimals: 6,
    name: 'USDC',
    symbol: 'USDC',
  },
  rpcUrls: {
    default: {
      http: [process.env.NEXT_PUBLIC_ARC_TESTNET_RPC || 'https://rpc.testnet.arc.network'],
      webSocket: [],
    },
  },
  blockExplorers: {
    default: {
      name: 'ARC Explorer',
      url: process.env.NEXT_PUBLIC_ARC_EXPLORER || 'https://explorer.testnet.arc.network',
    },
  },
  testnet: true,
});

// ── Contract Addresses ────────────────────────────────────────

export const CONTRACT_ADDRESSES = {
  PERP_ENGINE: (process.env.NEXT_PUBLIC_PERP_ENGINE_ADDRESS || '0x0000000000000000000000000000000000000000') as `0x${string}`,
  VAULT_MANAGER: (process.env.NEXT_PUBLIC_VAULT_MANAGER_ADDRESS || '0x0000000000000000000000000000000000000000') as `0x${string}`,
  STRATEGY_REGISTRY: (process.env.NEXT_PUBLIC_STRATEGY_REGISTRY_ADDRESS || '0x0000000000000000000000000000000000000000') as `0x${string}`,
  POINTS_SYSTEM: (process.env.NEXT_PUBLIC_POINTS_SYSTEM_ADDRESS || '0x0000000000000000000000000000000000000000') as `0x${string}`,
  MOCK_USDC: (process.env.NEXT_PUBLIC_MOCK_USDC_ADDRESS || '0x0000000000000000000000000000000000000000') as `0x${string}`,
};

// ── Market Config ─────────────────────────────────────────────

export const MARKETS: Record<Asset, { symbol: MarketSymbol; label: string; decimals: number }> = {
  BTC: { symbol: 'BTC-PERP', label: 'Bitcoin', decimals: 2 },
  ETH: { symbol: 'ETH-PERP', label: 'Ethereum', decimals: 2 },
  SOL: { symbol: 'SOL-PERP', label: 'Solana', decimals: 3 },
  ARB: { symbol: 'ARB-PERP', label: 'Arbitrum', decimals: 4 },
};

export const ASSETS: Asset[] = ['BTC', 'ETH', 'SOL', 'ARB'];

// ── Initial Mock Prices ───────────────────────────────────────

export const MOCK_BASE_PRICES: Record<Asset, number> = {
  BTC: 67240,
  ETH: 3521,
  SOL: 182.4,
  ARB: 2.14,
};

// ── Trading Config ────────────────────────────────────────────

export const MAX_LEVERAGE = 50;
export const MIN_LEVERAGE = 1;
export const MAINTENANCE_MARGIN_RATIO = 0.05; // 5%
export const TAKER_FEE = 0.001; // 0.1%
export const MAKER_FEE = 0.0002; // 0.02%
export const INSURANCE_FUND_RATIO = 0.02; // 2% of fees

// ── Points Config ─────────────────────────────────────────────

export const POINTS_PER_10_VOLUME = 1;
export const NEWS_TRADE_BONUS = 50;
export const NEWS_ALPHA_BONUS = 200;
export const EARLY_USER_MULTIPLIER = 2;
export const HIGH_VOLUME_MULTIPLIER = 1.5;
export const REFERRAL_MULTIPLIER = 1.2;
export const HIGH_VOLUME_THRESHOLD = 100_000; // $100k

export const TIER_THRESHOLDS = {
  Bronze: 0,
  Silver: 1_000,
  Gold: 10_000,
  Diamond: 50_000,
};

// ── News Config ───────────────────────────────────────────────

export const PANIC_THRESHOLD_SCORE = 8;
export const PANIC_THRESHOLD_COUNT = 3;
export const PANIC_WINDOW_SECONDS = 60;
export const SIGNAL_MIN_SCORE = 4;
export const MIN_CONFIDENCE_DEFAULT = 75;

// ── Design Tokens ─────────────────────────────────────────────

export const COLORS = {
  navy: '#0A0E1A',
  electric: '#2D7EFF',
  profit: '#00FF87',
  loss: '#FF3D57',
  gold: '#FFD700',
  gray: {
    900: '#111827',
    800: '#1F2937',
    700: '#374151',
    600: '#4B5563',
    500: '#6B7280',
    400: '#9CA3AF',
    300: '#D1D5DB',
  },
};

// ── ABI snippets ──────────────────────────────────────────────

export const PERP_ENGINE_ABI = [
  {
    name: 'openPosition',
    type: 'function',
    inputs: [
      { name: 'asset', type: 'bytes32' },
      { name: 'isLong', type: 'bool' },
      { name: 'collateral', type: 'uint256' },
      { name: 'leverage', type: 'uint256' },
      { name: 'minPrice', type: 'uint256' },
    ],
    outputs: [{ name: 'positionId', type: 'uint256' }],
    stateMutability: 'nonpayable',
  },
  {
    name: 'closePosition',
    type: 'function',
    inputs: [
      { name: 'positionId', type: 'uint256' },
      { name: 'partialPercent', type: 'uint256' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    name: 'getPosition',
    type: 'function',
    inputs: [{ name: 'positionId', type: 'uint256' }],
    outputs: [
      {
        name: 'pos',
        type: 'tuple',
        components: [
          { name: 'owner', type: 'address' },
          { name: 'asset', type: 'bytes32' },
          { name: 'isLong', type: 'bool' },
          { name: 'size', type: 'uint256' },
          { name: 'collateral', type: 'uint256' },
          { name: 'entryPrice', type: 'uint256' },
          { name: 'leverage', type: 'uint256' },
          { name: 'openedAt', type: 'uint256' },
          { name: 'isOpen', type: 'bool' },
        ],
      },
    ],
    stateMutability: 'view',
  },
] as const;

export const VAULT_MANAGER_ABI = [
  {
    name: 'deposit',
    type: 'function',
    inputs: [{ name: 'amount', type: 'uint256' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    name: 'withdraw',
    type: 'function',
    inputs: [{ name: 'amount', type: 'uint256' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    name: 'getBalance',
    type: 'function',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
  },
] as const;

export const STRATEGY_REGISTRY_ABI = [
  {
    name: 'createStrategy',
    type: 'function',
    inputs: [
      { name: 'name', type: 'string' },
      { name: 'triggerType', type: 'uint8' },
      { name: 'triggerValue', type: 'uint256' },
      { name: 'actionType', type: 'uint8' },
      { name: 'actionParams', type: 'bytes' },
      { name: 'maxPositionSize', type: 'uint256' },
      { name: 'maxDailyLoss', type: 'uint256' },
      { name: 'maxLeverage', type: 'uint256' },
      { name: 'cooldownSeconds', type: 'uint256' },
      { name: 'minConfidence', type: 'uint256' },
    ],
    outputs: [{ name: 'strategyId', type: 'uint256' }],
    stateMutability: 'nonpayable',
  },
  {
    name: 'pauseStrategy',
    type: 'function',
    inputs: [{ name: 'strategyId', type: 'uint256' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    name: 'resumeStrategy',
    type: 'function',
    inputs: [{ name: 'strategyId', type: 'uint256' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
] as const;

export const ERC20_ABI = [
  {
    name: 'approve',
    type: 'function',
    inputs: [{ name: 'spender', type: 'address' }, { name: 'amount', type: 'uint256' }],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'nonpayable',
  },
  {
    name: 'balanceOf',
    type: 'function',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    name: 'allowance',
    type: 'function',
    inputs: [{ name: 'owner', type: 'address' }, { name: 'spender', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    name: 'mint',
    type: 'function',
    inputs: [{ name: 'amount', type: 'uint256' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
] as const;
