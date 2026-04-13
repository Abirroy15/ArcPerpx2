"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";

// ─── Types ────────────────────────────────────────────────────────────────────
interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
}

interface RecentTrade {
  price: number;
  size: number;
  side: "buy" | "sell";
  time: string;
}

interface OrderBookProps {
  asset: string;
  depth?: number;
}

// ─── Base prices per asset ────────────────────────────────────────────────────
const BASE_PRICES: Record<string, number> = {
  "BTC-PERP": 67423.5,
  "ETH-PERP": 3521.75,
  "SOL-PERP": 182.34,
  "ARB-PERP": 2.134,
};

const TICK_SIZES: Record<string, number> = {
  "BTC-PERP": 0.5,
  "ETH-PERP": 0.25,
  "SOL-PERP": 0.01,
  "ARB-PERP": 0.0001,
};

// ─── Generate mock orderbook ──────────────────────────────────────────────────
function generateOrderBook(
  midPrice: number,
  tickSize: number,
  depth: number
): { asks: OrderBookLevel[]; bids: OrderBookLevel[] } {
  const asks: OrderBookLevel[] = [];
  const bids: OrderBookLevel[] = [];
  let askTotal = 0;
  let bidTotal = 0;

  for (let i = 1; i <= depth; i++) {
    const askPrice = midPrice + i * tickSize + (Math.random() - 0.5) * tickSize * 0.3;
    const bidPrice = midPrice - i * tickSize + (Math.random() - 0.5) * tickSize * 0.3;
    const askSize = parseFloat((Math.random() * 5 + 0.1).toFixed(4));
    const bidSize = parseFloat((Math.random() * 5 + 0.1).toFixed(4));
    askTotal += askSize;
    bidTotal += bidSize;

    asks.push({ price: parseFloat(askPrice.toFixed(tickSize < 0.01 ? 6 : 2)), size: askSize, total: parseFloat(askTotal.toFixed(4)) });
    bids.push({ price: parseFloat(bidPrice.toFixed(tickSize < 0.01 ? 6 : 2)), size: bidSize, total: parseFloat(bidTotal.toFixed(4)) });
  }

  return { asks: asks.sort((a, b) => a.price - b.price), bids: bids.sort((a, b) => b.price - a.price) };
}

function generateRecentTrades(midPrice: number, count: number): RecentTrade[] {
  return Array.from({ length: count }, (_, i) => ({
    price: parseFloat((midPrice + (Math.random() - 0.5) * midPrice * 0.002).toFixed(2)),
    size: parseFloat((Math.random() * 3 + 0.01).toFixed(4)),
    side: Math.random() > 0.5 ? "buy" : "sell",
    time: new Date(Date.now() - i * 12000).toLocaleTimeString("en-US", { hour12: false }),
  }));
}

// ─── Price Level Row ──────────────────────────────────────────────────────────
function PriceLevelRow({
  level,
  side,
  maxTotal,
  priceDecimals,
  sizeDecimals,
  flash,
}: {
  level: OrderBookLevel;
  side: "ask" | "bid";
  maxTotal: number;
  priceDecimals: number;
  sizeDecimals: number;
  flash: boolean;
}) {
  const fillPct = Math.min(100, (level.total / maxTotal) * 100);
  const isAsk = side === "ask";

  return (
    <motion.div
      className="relative flex items-center justify-between px-3 py-[3px] text-[11px] font-mono group cursor-pointer hover:bg-[rgba(255,255,255,0.04)] transition-colors"
      animate={flash ? { backgroundColor: isAsk ? "rgba(255,61,87,0.15)" : "rgba(0,255,135,0.15)" } : {}}
      transition={{ duration: 0.3 }}
    >
      {/* Background fill bar */}
      <div
        className="absolute inset-y-0 right-0 opacity-20"
        style={{
          width: `${fillPct}%`,
          backgroundColor: isAsk ? "#FF3D57" : "#00FF87",
        }}
      />

      <span className={`relative z-10 font-semibold tabular-nums ${isAsk ? "text-[#FF3D57]" : "text-[#00FF87]"}`}>
        {level.price.toFixed(priceDecimals)}
      </span>
      <span className="relative z-10 text-gray-300 tabular-nums">
        {level.size.toFixed(sizeDecimals)}
      </span>
      <span className="relative z-10 text-gray-500 tabular-nums">
        {level.total.toFixed(sizeDecimals)}
      </span>
    </motion.div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function OrderBook({ asset, depth = 20 }: OrderBookProps) {
  const basePrice = BASE_PRICES[asset] || 100;
  const tickSize = TICK_SIZES[asset] || 0.01;
  const priceDecimals = tickSize < 0.01 ? 5 : tickSize < 1 ? 2 : 1;
  const sizeDecimals = basePrice > 1000 ? 3 : 2;

  const [midPrice, setMidPrice] = useState(basePrice);
  const [book, setBook] = useState(() => generateOrderBook(basePrice, tickSize, depth));
  const [trades, setTrades] = useState<RecentTrade[]>(() => generateRecentTrades(basePrice, 30));
  const [flashedRows, setFlashedRows] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<"book" | "trades">("book");
  const [grouping, setGrouping] = useState(1);
  const tradesRef = useRef<HTMLDivElement>(null);

  // Simulate live updates
  useEffect(() => {
    setMidPrice(BASE_PRICES[asset] || 100);
    setBook(generateOrderBook(BASE_PRICES[asset] || 100, tickSize, depth));
    setTrades(generateRecentTrades(BASE_PRICES[asset] || 100, 30));
  }, [asset, tickSize, depth]);

  useEffect(() => {
    const interval = setInterval(() => {
      setMidPrice((prev) => {
        const delta = (Math.random() - 0.5) * tickSize * 3;
        return parseFloat((prev + delta).toFixed(priceDecimals));
      });

      setBook((prev) => {
        const newBook = generateOrderBook(midPrice, tickSize, depth);
        // Flash a random few rows
        const toFlash = new Set<string>();
        const count = Math.floor(Math.random() * 3) + 1;
        for (let i = 0; i < count; i++) {
          const idx = Math.floor(Math.random() * depth);
          const side = Math.random() > 0.5 ? "ask" : "bid";
          toFlash.add(`${side}-${idx}`);
        }
        setFlashedRows(toFlash);
        setTimeout(() => setFlashedRows(new Set()), 400);
        return newBook;
      });

      // Add new trade
      setTrades((prev) => {
        const newTrade: RecentTrade = {
          price: parseFloat((midPrice + (Math.random() - 0.5) * midPrice * 0.001).toFixed(priceDecimals)),
          size: parseFloat((Math.random() * 2 + 0.01).toFixed(sizeDecimals)),
          side: Math.random() > 0.5 ? "buy" : "sell",
          time: new Date().toLocaleTimeString("en-US", { hour12: false }),
        };
        return [newTrade, ...prev.slice(0, 49)];
      });
    }, 800);

    return () => clearInterval(interval);
  }, [midPrice, tickSize, depth, priceDecimals, sizeDecimals]);

  const maxAskTotal = book.asks.length > 0 ? book.asks[book.asks.length - 1].total : 1;
  const maxBidTotal = book.bids.length > 0 ? book.bids[book.bids.length - 1].total : 1;
  const spread = book.asks.length > 0 && book.bids.length > 0
    ? book.asks[0].price - book.bids[0].price
    : 0;
  const spreadPct = (spread / midPrice) * 100;

  return (
    <div className="flex flex-col h-full bg-[rgba(10,14,26,0.8)]">
      {/* Header */}
      <div className="px-3 py-2 border-b border-[rgba(45,126,255,0.15)] flex items-center justify-between">
        <div className="flex gap-1">
          <button
            onClick={() => setActiveTab("book")}
            className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${activeTab === "book" ? "bg-[rgba(45,126,255,0.2)] text-[#2D7EFF]" : "text-gray-500 hover:text-gray-300"}`}
          >
            Order Book
          </button>
          <button
            onClick={() => setActiveTab("trades")}
            className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${activeTab === "trades" ? "bg-[rgba(45,126,255,0.2)] text-[#2D7EFF]" : "text-gray-500 hover:text-gray-300"}`}
          >
            Trades
          </button>
        </div>
        {activeTab === "book" && (
          <div className="flex items-center gap-1 text-[10px]">
            <span className="text-gray-500">Grp:</span>
            {[0.1, 1, 5, 10].map((g) => (
              <button
                key={g}
                onClick={() => setGrouping(g)}
                className={`px-1.5 py-0.5 rounded transition-colors ${grouping === g ? "text-[#2D7EFF]" : "text-gray-600 hover:text-gray-400"}`}
              >
                {g}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === "book" && (
        <div className="flex flex-col flex-1 overflow-hidden">
          {/* Column headers */}
          <div className="flex justify-between px-3 py-1 text-[10px] text-gray-600 font-mono border-b border-[rgba(255,255,255,0.04)]">
            <span>Price</span>
            <span>Size</span>
            <span>Total</span>
          </div>

          {/* Asks (top half — reversed so lowest ask is closest to spread) */}
          <div className="flex-1 overflow-hidden flex flex-col justify-end">
            {book.asks.slice(0, depth).reverse().map((level, i) => (
              <PriceLevelRow
                key={`ask-${i}`}
                level={level}
                side="ask"
                maxTotal={maxAskTotal}
                priceDecimals={priceDecimals}
                sizeDecimals={sizeDecimals}
                flash={flashedRows.has(`ask-${depth - 1 - i}`)}
              />
            ))}
          </div>

          {/* Spread */}
          <div className="flex items-center justify-between px-3 py-1.5 bg-[rgba(45,126,255,0.05)] border-y border-[rgba(45,126,255,0.1)]">
            <span className="text-white font-mono font-bold text-sm">${midPrice.toLocaleString()}</span>
            <div className="flex items-center gap-2 text-[10px]">
              <span className="text-gray-500">Spread</span>
              <span className="text-gray-300 font-mono">{spread.toFixed(priceDecimals)}</span>
              <span className="text-gray-500 font-mono">{spreadPct.toFixed(3)}%</span>
            </div>
          </div>

          {/* Bids (bottom half) */}
          <div className="flex-1 overflow-hidden">
            {book.bids.slice(0, depth).map((level, i) => (
              <PriceLevelRow
                key={`bid-${i}`}
                level={level}
                side="bid"
                maxTotal={maxBidTotal}
                priceDecimals={priceDecimals}
                sizeDecimals={sizeDecimals}
                flash={flashedRows.has(`bid-${i}`)}
              />
            ))}
          </div>
        </div>
      )}

      {activeTab === "trades" && (
        <div className="flex flex-col flex-1 overflow-hidden">
          {/* Column headers */}
          <div className="flex justify-between px-3 py-1 text-[10px] text-gray-600 font-mono border-b border-[rgba(255,255,255,0.04)]">
            <span>Price</span>
            <span>Size</span>
            <span>Time</span>
          </div>

          <div ref={tradesRef} className="flex-1 overflow-y-auto">
            <AnimatePresence initial={false}>
              {trades.map((trade, i) => (
                <motion.div
                  key={`${trade.time}-${i}`}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="flex justify-between items-center px-3 py-[3px] text-[11px] font-mono hover:bg-[rgba(255,255,255,0.03)] transition-colors"
                >
                  <span className={`font-semibold tabular-nums ${trade.side === "buy" ? "text-[#00FF87]" : "text-[#FF3D57]"}`}>
                    {trade.price.toFixed(priceDecimals)}
                  </span>
                  <span className="text-gray-300 tabular-nums">
                    {trade.size.toFixed(sizeDecimals)}
                  </span>
                  <span className="text-gray-500 text-[10px]">{trade.time}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Buy/Sell Depth Visualization */}
      {activeTab === "book" && (
        <div className="px-3 py-2 border-t border-[rgba(45,126,255,0.1)]">
          <div className="flex gap-1 mb-1">
            <span className="text-[9px] text-gray-500 flex-1">BID DEPTH</span>
            <span className="text-[9px] text-gray-500">ASK DEPTH</span>
          </div>
          <div className="flex h-2 rounded-full overflow-hidden gap-0.5">
            {(() => {
              const bidTot = book.bids.reduce((s, b) => s + b.size, 0);
              const askTot = book.asks.reduce((s, a) => s + a.size, 0);
              const total = bidTot + askTot || 1;
              const bidPct = (bidTot / total) * 100;
              return (
                <>
                  <div className="h-full bg-[#00FF87] rounded-l-full opacity-60" style={{ width: `${bidPct}%` }} />
                  <div className="h-full bg-[#FF3D57] flex-1 rounded-r-full opacity-60" />
                </>
              );
            })()}
          </div>
          <div className="flex justify-between mt-1 text-[9px] font-mono">
            <span className="text-[#00FF87]">
              {((book.bids.reduce((s, b) => s + b.size, 0) /
                (book.bids.reduce((s, b) => s + b.size, 0) + book.asks.reduce((s, a) => s + a.size, 0))) * 100).toFixed(1)}% Buy
            </span>
            <span className="text-[#FF3D57]">
              {((book.asks.reduce((s, a) => s + a.size, 0) /
                (book.bids.reduce((s, b) => s + b.size, 0) + book.asks.reduce((s, a) => s + a.size, 0))) * 100).toFixed(1)}% Sell
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
