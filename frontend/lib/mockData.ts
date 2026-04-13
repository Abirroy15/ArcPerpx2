import {
  Asset, OHLCV, OrderbookLevel, Position, Trade, Order,
  LeaderboardEntry, PointEvent, NewsSignal, StrategyExecution,
  MarketData, Badge, Tier
} from '../types';
import { MOCK_BASE_PRICES, MARKETS } from './constants';

// ── Price Generation ─────────────────────────────────────────

export function generateMockPrice(base: number, volatility = 0.002): number {
  return base * (1 + (Math.random() - 0.5) * volatility);
}

export function generateOHLCV(asset: Asset, bars = 200, timeframeMs = 60_000): OHLCV[] {
  const base = MOCK_BASE_PRICES[asset];
  const candles: OHLCV[] = [];
  let price = base * 0.85;
  const now = Date.now();

  for (let i = bars; i >= 0; i--) {
    const open = price;
    const change = (Math.random() - 0.48) * price * 0.012;
    const close = open + change;
    const high = Math.max(open, close) * (1 + Math.random() * 0.008);
    const low = Math.min(open, close) * (1 - Math.random() * 0.008);
    const volume = Math.random() * 500 + 100;
    candles.push({ time: Math.floor((now - i * timeframeMs) / 1000), open, high, low, close, volume });
    price = close;
  }
  return candles;
}

// ── Orderbook Generation ──────────────────────────────────────

export function generateOrderbook(asset: Asset, levels = 20): { bids: OrderbookLevel[]; asks: OrderbookLevel[] } {
  const mid = MOCK_BASE_PRICES[asset];
  const spread = mid * 0.0002;
  const bids: OrderbookLevel[] = [];
  const asks: OrderbookLevel[] = [];
  let bidTotal = 0;
  let askTotal = 0;

  for (let i = 0; i < levels; i++) {
    const bidPrice = mid - spread / 2 - i * mid * 0.0001;
    const bidSize = Math.random() * 2 + 0.1;
    bidTotal += bidSize;
    bids.push({ price: bidPrice, size: bidSize, total: bidTotal });

    const askPrice = mid + spread / 2 + i * mid * 0.0001;
    const askSize = Math.random() * 2 + 0.1;
    askTotal += askSize;
    asks.push({ price: askPrice, size: askSize, total: askTotal });
  }

  return { bids, asks };
}

// ── Positions ─────────────────────────────────────────────────

export function generateMockPosition(asset: Asset = 'BTC'): Position {
  const entry = MOCK_BASE_PRICES[asset] * 0.97;
  const mark = MOCK_BASE_PRICES[asset];
  const size = 0.5;
  const leverage = 5;
  const collateral = (entry * size) / leverage;
  const unrealized = (mark - entry) * size;
  return {
    id: '1',
    userAddress: '0xDEAD000000000000000000000000000000000001',
    asset,
    side: 'Long',
    size,
    collateral,
    entryPrice: entry,
    markPrice: mark,
    leverage,
    unrealizedPnl: unrealized,
    unrealizedPnlPct: (unrealized / collateral) * 100,
    liquidationPrice: entry * (1 - 1 / leverage + 0.05),
    margin: collateral,
    fees: collateral * 0.001,
    fundingPayments: -collateral * 0.0008,
  };
}

// ── Trades ────────────────────────────────────────────────────

const RANDOM_ASSETS: Asset[] = ['BTC', 'ETH', 'SOL', 'ARB'];

export function generateMockTrades(count = 20): Trade[] {
  return Array.from({ length: count }, (_, i) => {
    const asset = RANDOM_ASSETS[i % 4];
    const entry = MOCK_BASE_PRICES[asset] * (0.95 + Math.random() * 0.1);
    const exit = entry * (0.98 + Math.random() * 0.06);
    const size = Math.random() * 2 + 0.1;
    const pnl = (exit - entry) * size;
    return {
      id: `trade-${i}`,
      userAddress: '0xDEAD000000000000000000000000000000000001',
      asset,
      side: Math.random() > 0.5 ? 'Long' : 'Short',
      size,
      entryPrice: entry,
      exitPrice: exit,
      leverage: Math.floor(Math.random() * 10) + 1,
      pnl,
      fees: Math.abs(pnl) * 0.001,
      txHash: `0x${Math.random().toString(16).slice(2).padStart(64, '0')}`,
      createdAt: new Date(Date.now() - (count - i) * 3_600_000).toISOString(),
      closedAt: new Date(Date.now() - (count - i) * 3_600_000 + 1_800_000).toISOString(),
      isNewsTrade: Math.random() > 0.7,
    };
  });
}

// ── Leaderboard ───────────────────────────────────────────────

const TIERS: Tier[] = ['Bronze', 'Silver', 'Gold', 'Diamond'];

function getTier(points: number): Tier {
  if (points >= 50_000) return 'Diamond';
  if (points >= 10_000) return 'Gold';
  if (points >= 1_000) return 'Silver';
  return 'Bronze';
}

export function generateLeaderboard(count = 100): LeaderboardEntry[] {
  return Array.from({ length: count }, (_, i) => {
    const points = Math.floor(Math.random() * 200_000 * Math.pow(0.9, i));
    const volume = points * 10 + Math.random() * 50_000;
    return {
      rank: i + 1,
      address: `0x${Math.random().toString(16).slice(2).padStart(40, '0').toUpperCase()}`,
      totalPoints: points,
      weeklyPoints: Math.floor(points * 0.1 * Math.random()),
      totalVolume: volume,
      tier: getTier(points),
      rankChange: Math.floor((Math.random() - 0.5) * 10),
    };
  });
}

// ── Point Events ──────────────────────────────────────────────

export function generatePointEvents(count = 20): PointEvent[] {
  const types: PointEvent['eventType'][] = ['Volume', 'NewsTrade', 'NewsAlpha', 'Referral', 'Strategy', 'Streak'];
  const descs: Record<string, string> = {
    Volume: 'Traded $10,000 volume on BTC-PERP',
    NewsTrade: 'News-triggered trade on ETH-PERP',
    NewsAlpha: 'News trade closed with >5% PnL',
    Referral: 'Referred a new trader',
    Strategy: 'Strategy executed: Momentum Follow',
    Streak: '7-day trading streak',
  };
  return Array.from({ length: count }, (_, i) => {
    const type = types[i % types.length];
    const pts = type === 'NewsAlpha' ? 200 : type === 'NewsTrade' ? 50 : Math.floor(Math.random() * 100) + 10;
    return {
      id: `event-${i}`,
      address: '0xDEAD000000000000000000000000000000000001',
      points: pts,
      eventType: type,
      description: descs[type],
      createdAt: new Date(Date.now() - i * 600_000).toISOString(),
    };
  });
}

// ── News Signals ──────────────────────────────────────────────

const SAMPLE_HEADLINES = [
  'Bitcoin ETF inflows hit record $1.2B in single day',
  'Federal Reserve signals potential rate cut in Q2',
  'Ethereum upgrade completes successfully, gas fees drop 40%',
  'SEC approves spot ETH ETF applications',
  'Whale alert: 50,000 BTC moved to cold storage',
  'DeFi protocol suffers $120M exploit, funds partially recovered',
  'Solana network experiences brief outage, quickly restored',
  'BlackRock increases Bitcoin holdings by 15%',
  'China eases crypto trading restrictions for institutions',
  'ARB governance votes to reduce token emissions by 30%',
];

const SOURCES = ['CoinTelegraph', 'The Block', 'Decrypt', 'CryptoPanic', 'Reuters', 'Bloomberg'];

export function generateMockNewsSignals(count = 20): NewsSignal[] {
  return Array.from({ length: count }, (_, i) => {
    const bullish = Math.random() > 0.4;
    const intensity = Math.floor(Math.random() * 7) + 3;
    const confidence = Math.floor(Math.random() * 40) + 60;
    const score = (intensity * confidence) / 100;
    const assets: Asset[] = ['BTC', 'ETH', 'SOL', 'ARB'].filter(() => Math.random() > 0.5) as Asset[];
    return {
      id: `signal-${i}`,
      headline: SAMPLE_HEADLINES[i % SAMPLE_HEADLINES.length],
      source: SOURCES[i % SOURCES.length],
      sentiment: bullish ? 'bullish' : intensity > 7 ? 'bearish' : 'neutral',
      intensity,
      affectedAssets: assets.length ? assets : ['BTC'],
      signal: bullish
        ? score > 7 ? 'strong_buy' : 'buy'
        : score > 7 ? 'strong_sell' : 'sell',
      confidence,
      reasoning: bullish
        ? 'Strong institutional demand and positive macro backdrop support continued upward momentum.'
        : 'Selling pressure from macro uncertainty and regulatory headwinds may weigh on prices.',
      score,
      timeHorizon: score > 8 ? 'immediate' : score > 5 ? 'short_term' : 'medium_term',
      riskLevel: score > 8 ? 'high' : score > 5 ? 'medium' : 'low',
      keyEntities: ['Bitcoin', 'SEC', 'Federal Reserve', 'BlackRock'].slice(0, Math.floor(Math.random() * 3) + 1),
      createdAt: new Date(Date.now() - i * 180_000).toISOString(),
      isUrgent: score > 8,
    };
  });
}

// ── Market Data ───────────────────────────────────────────────

export function generateMarketData(): MarketData[] {
  return (['BTC', 'ETH', 'SOL', 'ARB'] as Asset[]).map(asset => {
    const base = MOCK_BASE_PRICES[asset];
    const price = generateMockPrice(base, 0.001);
    const change24h = (Math.random() - 0.4) * 8;
    return {
      symbol: MARKETS[asset].symbol,
      asset,
      price,
      markPrice: price * 1.0001,
      indexPrice: price * 0.9999,
      change24h,
      volume24h: Math.random() * 2_000_000_000,
      openInterest: Math.random() * 500_000_000,
      fundingRate: (Math.random() - 0.5) * 0.002,
      nextFundingTime: Date.now() + (8 - (new Date().getHours() % 8)) * 3_600_000,
    };
  });
}

// ── Badges ────────────────────────────────────────────────────

export const ALL_BADGES: Badge[] = [
  { id: 0, name: 'Bronze Trader', description: 'Earn 1,000 points', tier: 'Bronze', isOwned: true, mintedAt: new Date().toISOString() },
  { id: 1, name: 'Silver Trader', description: 'Earn 10,000 points', tier: 'Silver', isOwned: false },
  { id: 2, name: 'Gold Trader', description: 'Earn 50,000 points', tier: 'Gold', isOwned: false },
  { id: 3, name: 'Diamond Trader', description: 'Earn 100,000 points', tier: 'Diamond', isOwned: false },
  { id: 4, name: 'News Trader', description: '10+ news-triggered trades', tier: 'Special', isOwned: false },
  { id: 5, name: 'Best Alpha Caller', description: 'Highest signal accuracy in a week', tier: 'Special', isOwned: false },
];

// ── Strategy Executions ───────────────────────────────────────

export function generateStrategyExecutions(count = 15): StrategyExecution[] {
  const names = ['Momentum Follow', 'Funding Arb', 'News Alpha', 'DCA Accumulator', 'Grid Trading'];
  const triggers = ['Price crossed above SMA', 'Funding rate exceeded 0.1%', 'Bullish signal score > 7', 'ETH dipped 2%', 'BTC at grid low'];
  const actions = ['Opened Long BTC 5x', 'Shorted ETH 3x', 'Opened Long ETH 2x', 'Added $500 collateral', 'Bought $200 BTC'];
  return Array.from({ length: count }, (_, i) => ({
    id: `exec-${i}`,
    strategyId: `strat-${i % 3}`,
    strategyName: names[i % names.length],
    triggerFired: triggers[i % triggers.length],
    actionTaken: actions[i % actions.length],
    txHash: `0x${Math.random().toString(16).slice(2).padStart(64, '0')}`,
    pnl: (Math.random() - 0.4) * 500,
    executedAt: new Date(Date.now() - i * 7_200_000).toISOString(),
    success: Math.random() > 0.1,
  }));
}
