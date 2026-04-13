import axios from 'axios';
import { Server } from 'socket.io';
import {
  cachePrice,
  cacheOrderbook,
  PriceData,
  OrderbookData,
  OrderbookLevel,
} from '../redis';
import dotenv from 'dotenv';

dotenv.config();

// ── Supported Assets ──────────────────────────────────────────────────────────

const ASSETS = ['BTC', 'ETH', 'SOL', 'ARB'] as const;
type Asset = (typeof ASSETS)[number];

const BINANCE_SYMBOLS: Record<Asset, string> = {
  BTC: 'BTCUSDT',
  ETH: 'ETHUSDT',
  SOL: 'SOLUSDT',
  ARB: 'ARBUSDT',
};

const COINGECKO_IDS: Record<Asset, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  ARB: 'arbitrum',
};

// ── In-memory cache ───────────────────────────────────────────────────────────

const priceCache = new Map<Asset, PriceData>();
const orderbookCache = new Map<Asset, OrderbookData>();

// ── Binance Fetch ─────────────────────────────────────────────────────────────

interface BinanceTicker {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  volume: string;
  highPrice: string;
  lowPrice: string;
}

async function fetchBinancePrices(): Promise<Map<Asset, PriceData> | null> {
  try {
    const symbols = ASSETS.map((a) => BINANCE_SYMBOLS[a]);
    const symbolsParam = JSON.stringify(symbols);

    const response = await axios.get<BinanceTicker[]>(
      `https://api.binance.com/api/v3/ticker/24hr`,
      {
        params: { symbols: symbolsParam },
        timeout: 5000,
        headers: { 'User-Agent': 'ArcPerpX/1.0' },
      }
    );

    const result = new Map<Asset, PriceData>();

    for (const ticker of response.data) {
      const asset = (Object.entries(BINANCE_SYMBOLS).find(
        ([, sym]) => sym === ticker.symbol
      )?.[0] ?? null) as Asset | null;

      if (!asset) continue;

      result.set(asset, {
        asset,
        price: parseFloat(ticker.lastPrice),
        change24h: parseFloat(ticker.priceChangePercent),
        volume24h: parseFloat(ticker.volume),
        high24h: parseFloat(ticker.highPrice),
        low24h: parseFloat(ticker.lowPrice),
        timestamp: Date.now(),
      });
    }

    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[PriceService] Binance fetch failed: ${msg}`);
    return null;
  }
}

// ── CoinGecko Fallback ────────────────────────────────────────────────────────

interface CoinGeckoPrice {
  usd: number;
  usd_24h_change: number;
  usd_24h_vol: number;
  usd_market_cap: number;
}

async function fetchCoinGeckoPrices(): Promise<Map<Asset, PriceData> | null> {
  try {
    const ids = ASSETS.map((a) => COINGECKO_IDS[a]).join(',');

    const response = await axios.get<Record<string, CoinGeckoPrice>>(
      'https://api.coingecko.com/api/v3/simple/price',
      {
        params: {
          ids,
          vs_currencies: 'usd',
          include_24hr_change: true,
          include_24hr_vol: true,
        },
        timeout: 8000,
        headers: { 'User-Agent': 'ArcPerpX/1.0' },
      }
    );

    const result = new Map<Asset, PriceData>();

    for (const asset of ASSETS) {
      const id = COINGECKO_IDS[asset];
      const data = response.data[id];
      if (!data) continue;

      const price = data.usd;
      result.set(asset, {
        asset,
        price,
        change24h: data.usd_24h_change ?? 0,
        volume24h: data.usd_24h_vol ?? 0,
        high24h: price * 1.03,  // CoinGecko simple API doesn't provide high/low
        low24h: price * 0.97,
        timestamp: Date.now(),
      });
    }

    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[PriceService] CoinGecko fetch failed: ${msg}`);
    return null;
  }
}

// ── Mock Price Generation (last resort) ─────────────────────────────────────

const SEED_PRICES: Record<Asset, number> = {
  BTC: 67000,
  ETH: 3500,
  SOL: 185,
  ARB: 1.12,
};

function generateMockPrice(asset: Asset): PriceData {
  const existing = priceCache.get(asset);
  const base = existing?.price ?? SEED_PRICES[asset];

  // Random walk ±0.15%
  const drift = (Math.random() - 0.5) * 0.003;
  const price = base * (1 + drift);

  return {
    asset,
    price,
    change24h: (Math.random() - 0.5) * 10,
    volume24h: Math.random() * 1e9,
    high24h: price * 1.02,
    low24h: price * 0.98,
    timestamp: Date.now(),
  };
}

// ── Orderbook Generation ──────────────────────────────────────────────────────

function generateOrderbook(asset: Asset, midPrice: number): OrderbookData {
  const LEVELS = 20;
  const MAX_SPREAD_PCT = 0.02; // 2%
  const tickSize = midPrice * 0.0001;

  const bids: OrderbookLevel[] = [];
  const asks: OrderbookLevel[] = [];
  let bidTotal = 0;
  let askTotal = 0;

  for (let i = 0; i < LEVELS; i++) {
    const spreadFactor = ((i + 1) / LEVELS) * MAX_SPREAD_PCT;
    const bidPrice = midPrice * (1 - spreadFactor * (0.5 + Math.random() * 0.5));
    const askPrice = midPrice * (1 + spreadFactor * (0.5 + Math.random() * 0.5));

    // Size larger near the mid, smaller at extremes
    const sizeBase = (LEVELS - i) * 0.1;
    const bidSize = parseFloat((sizeBase * (0.5 + Math.random())).toFixed(4));
    const askSize = parseFloat((sizeBase * (0.5 + Math.random())).toFixed(4));

    bidTotal += bidSize;
    askTotal += askSize;

    bids.push({
      price: parseFloat((Math.round(bidPrice / tickSize) * tickSize).toFixed(2)),
      size: bidSize,
      total: parseFloat(bidTotal.toFixed(4)),
    });

    asks.push({
      price: parseFloat((Math.round(askPrice / tickSize) * tickSize).toFixed(2)),
      size: askSize,
      total: parseFloat(askTotal.toFixed(4)),
    });
  }

  // Bids descending, asks ascending
  bids.sort((a, b) => b.price - a.price);
  asks.sort((a, b) => a.price - b.price);

  const bestBid = bids[0]?.price ?? midPrice * 0.999;
  const bestAsk = asks[0]?.price ?? midPrice * 1.001;
  const spread = bestAsk - bestBid;
  const spreadPct = (spread / midPrice) * 100;

  return {
    asset,
    bids,
    asks,
    spread: parseFloat(spread.toFixed(4)),
    spreadPct: parseFloat(spreadPct.toFixed(4)),
    timestamp: Date.now(),
  };
}

// ── Update Loop ───────────────────────────────────────────────────────────────

async function updatePrices(io: Server): Promise<void> {
  let priceMaps = await fetchBinancePrices();

  if (!priceMaps || priceMaps.size < ASSETS.length) {
    const fallback = await fetchCoinGeckoPrices();
    if (fallback) {
      for (const asset of ASSETS) {
        if (!priceMaps?.has(asset) && fallback.has(asset)) {
          if (!priceMaps) priceMaps = new Map();
          priceMaps.set(asset, fallback.get(asset)!);
        }
      }
    }
  }

  for (const asset of ASSETS) {
    let priceData = priceMaps?.get(asset) ?? generateMockPrice(asset);

    // Always update timestamp
    priceData = { ...priceData, timestamp: Date.now() };

    priceCache.set(asset, priceData);
    await cachePrice(asset, priceData);

    const orderbook = generateOrderbook(asset, priceData.price);
    orderbookCache.set(asset, orderbook);
    await cacheOrderbook(asset, orderbook);

    io.emit('price:update', priceData);
    io.emit('orderbook:update', { asset, ...orderbook });
  }
}

// ── Public Accessors ──────────────────────────────────────────────────────────

export function getCurrentPrice(asset: string): PriceData | null {
  return priceCache.get(asset.toUpperCase() as Asset) ?? null;
}

export function getAllPrices(): PriceData[] {
  return Array.from(priceCache.values());
}

export function getOrderbook(asset: string): OrderbookData | null {
  return orderbookCache.get(asset.toUpperCase() as Asset) ?? null;
}

export function getAllOrderbooks(): OrderbookData[] {
  return Array.from(orderbookCache.values());
}

// ── Entry Point ───────────────────────────────────────────────────────────────

export function startPriceService(io: Server): void {
  console.log('[PriceService] Starting price service...');

  // Initial fetch
  updatePrices(io).catch((err) =>
    console.error('[PriceService] Initial update error:', err)
  );

  // Update every 2 seconds
  setInterval(() => {
    updatePrices(io).catch((err) =>
      console.error('[PriceService] Update error:', err)
    );
  }, 2000);
}
