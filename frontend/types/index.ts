// ============================================================
// ArcPerpX — Shared TypeScript Types
// ============================================================

// ── Markets ──────────────────────────────────────────────────

export type Asset = 'BTC' | 'ETH' | 'SOL' | 'ARB';
export type MarketSymbol = 'BTC-PERP' | 'ETH-PERP' | 'SOL-PERP' | 'ARB-PERP';

export interface MarketData {
  symbol: MarketSymbol;
  asset: Asset;
  price: number;
  markPrice: number;
  indexPrice: number;
  change24h: number;
  volume24h: number;
  openInterest: number;
  fundingRate: number;
  nextFundingTime: number;
}

// ── Prices ───────────────────────────────────────────────────

export interface PriceData {
  asset: Asset;
  price: number;
  markPrice: number;
  indexPrice: number;
  change24h: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  timestamp: number;
}

export interface OHLCV {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// ── Orderbook ────────────────────────────────────────────────

export interface OrderbookLevel {
  price: number;
  size: number;
  total: number;
}

export interface OrderbookData {
  asset: Asset;
  bids: OrderbookLevel[];
  asks: OrderbookLevel[];
  spread: number;
  spreadPct: number;
  timestamp: number;
}

// ── Trades ───────────────────────────────────────────────────

export type TradeSide = 'Long' | 'Short';
export type OrderType = 'Market' | 'Limit' | 'StopLimit' | 'TWAP';
export type OrderStatus = 'Open' | 'Filled' | 'Cancelled' | 'Partial';

export interface Trade {
  id: string;
  userAddress: string;
  asset: Asset;
  side: TradeSide;
  size: number;
  entryPrice: number;
  exitPrice?: number;
  leverage: number;
  pnl?: number;
  fees: number;
  txHash: string;
  createdAt: string;
  closedAt?: string;
  isNewsTrade: boolean;
}

export interface Position {
  id: string;
  userAddress: string;
  asset: Asset;
  side: TradeSide;
  size: number;
  collateral: number;
  entryPrice: number;
  markPrice: number;
  leverage: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  liquidationPrice: number;
  margin: number;
  fees: number;
  fundingPayments: number;
}

export interface Order {
  id: string;
  userAddress: string;
  asset: Asset;
  side: TradeSide;
  orderType: OrderType;
  size: number;
  triggerPrice?: number;
  limitPrice?: number;
  status: OrderStatus;
  filledPrice?: number;
  createdAt: string;
  txHash: string;
}

// ── Strategies ───────────────────────────────────────────────

export type TriggerType =
  | 'PriceCross'
  | 'RSI'
  | 'MovingAverage'
  | 'FundingRate'
  | 'PnLTarget'
  | 'TimeBased'
  | 'VolumeSpike'
  | 'NewsSentiment'
  | 'SignalScore'
  | 'MacroEvent'
  | 'WhaleMovement'
  | 'LiquidationCascade';

export type ActionType =
  | 'OpenLong'
  | 'OpenShort'
  | 'ClosePosition'
  | 'AddCollateral'
  | 'ReduceCollateral'
  | 'SetTPSL'
  | 'Hedge'
  | 'ReduceSize'
  | 'Notify';

export type StrategyPreset =
  | 'GridTrading'
  | 'MomentumFollow'
  | 'DeltaNeutral'
  | 'DCAAccumulator'
  | 'FundingArb'
  | 'NewsAlpha'
  | 'Custom';

export interface TriggerCondition {
  id: string;
  type: TriggerType;
  asset?: Asset;
  operator?: 'above' | 'below' | 'crosses_above' | 'crosses_below';
  value?: number;
  value2?: number; // for ranges
  period?: number; // for indicators
  sentiment?: 'bullish' | 'bearish' | 'neutral';
  confidence?: number;
  description: string;
}

export interface StrategyAction {
  id: string;
  type: ActionType;
  asset?: Asset;
  size?: number;
  leverage?: number;
  tpPercent?: number;
  slPercent?: number;
  partialPercent?: number;
  description: string;
}

export interface RiskParams {
  maxPositionSize: number;
  maxDailyLoss: number;
  maxLeverage: number;
  cooldownSeconds: number;
  minConfidence: number;
  maxAutoTradeSize: number;
  whitelistOnly: boolean;
  allowedAssets: Asset[];
}

export interface Strategy {
  id: string;
  userAddress: string;
  name: string;
  preset: StrategyPreset;
  triggers: TriggerCondition[];
  actions: StrategyAction[];
  riskParams: RiskParams;
  isActive: boolean;
  createdAt: string;
  lastExecuted?: string;
  executionCount: number;
  onChainId?: number;
}

export interface StrategyExecution {
  id: string;
  strategyId: string;
  strategyName: string;
  triggerFired: string;
  actionTaken: string;
  txHash: string;
  pnl?: number;
  executedAt: string;
  success: boolean;
}

// ── Points & Leaderboard ─────────────────────────────────────

export type Tier = 'Bronze' | 'Silver' | 'Gold' | 'Diamond';

export interface UserStats {
  address: string;
  totalPoints: number;
  weeklyPoints: number;
  rank: number;
  tier: Tier;
  totalVolume: number;
  tradeCount: number;
  newsTradeCount: number;
  referralCount: number;
  seasonId: number;
  updatedAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  address: string;
  totalPoints: number;
  weeklyPoints: number;
  totalVolume: number;
  tier: Tier;
  rankChange: number; // +/- since last update
}

export interface PointEvent {
  id: string;
  address: string;
  points: number;
  eventType: 'Volume' | 'NewsTrade' | 'NewsAlpha' | 'Referral' | 'Strategy' | 'Streak' | 'Badge';
  description: string;
  createdAt: string;
}

export interface Badge {
  id: number;
  name: string;
  description: string;
  tier: Tier | 'Special';
  isOwned: boolean;
  mintedAt?: string;
  txHash?: string;
}

// ── News & Signals ───────────────────────────────────────────

export type Sentiment = 'bullish' | 'bearish' | 'neutral';
export type Signal = 'strong_buy' | 'buy' | 'hold' | 'sell' | 'strong_sell' | 'neutral';
export type TimeHorizon = 'immediate' | 'short_term' | 'medium_term';
export type RiskLevel = 'low' | 'medium' | 'high';

export interface NewsSignal {
  id: string;
  headline: string;
  source: string;
  url?: string;
  sentiment: Sentiment;
  intensity: number; // 1-10
  affectedAssets: Asset[];
  signal: Signal;
  confidence: number; // 0-100
  reasoning: string;
  score: number; // (intensity * confidence) / 100
  timeHorizon: TimeHorizon;
  riskLevel: RiskLevel;
  keyEntities: string[];
  createdAt: string;
  isUrgent: boolean; // timeHorizon === 'immediate'
}

export interface NewsOutcome {
  signalId: string;
  asset: Asset;
  entryPrice: number;
  price1h?: number;
  price4h?: number;
  price24h?: number;
  pnl1h?: number;
  pnl4h?: number;
  pnl24h?: number;
  wasProfitable?: boolean;
}

export interface SentimentHeatmap {
  asset: Asset | 'DeFi' | 'Macro';
  score: number; // -10 to +10
  signalCount: number;
  dominantSentiment: Sentiment;
  updatedAt: string;
}

export interface PanicAlert {
  reason: string;
  affectedAssets: Asset[];
  bearishSignalCount: number;
  avgScore: number;
  recommendedAction: string;
  triggeredAt: string;
}

// ── WebSocket Events ─────────────────────────────────────────

export interface WSPriceUpdate {
  asset: Asset;
  price: number;
  markPrice: number;
  indexPrice: number;
  change24h: number;
  timestamp: number;
}

export interface WSOrderbookUpdate {
  asset: Asset;
  bids: OrderbookLevel[];
  asks: OrderbookLevel[];
  timestamp: number;
}

export interface WSNewsSignal {
  signal: NewsSignal;
  asset: Asset;
  score: number;
  confidence: number;
  headline: string;
}

export interface WSStrategyTriggered {
  strategyId: string;
  triggerReason: string;
  txHash: string;
  asset: Asset;
  action: ActionType;
}

export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1D';
export type Indicator = 'SMA' | 'EMA' | 'RSI' | 'MACD' | 'BB';
