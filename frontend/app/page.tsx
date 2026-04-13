"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import dynamic from "next/dynamic";
import OrderBook from "@/components/trading/OrderBook";
import TradingPanel from "@/components/trading/TradingPanel";

const TradingChart = dynamic(
  () => import("@/components/trading/TradingChart"),
  { ssr: false }
);

// ─── Types ───────────────────────────────────────────────────────────────────
interface Market {
  symbol: string;
  price: number;
  change24h: number;
  volume24h: number;
  fundingRate: number;
}

interface Position {
  id: string;
  asset: string;
  side: "Long" | "Short";
  size: number;
  entryPrice: number;
  markPrice: number;
  unrealizedPnl: number;
  liqPrice: number;
  leverage: number;
  margin: number;
}

interface Order {
  id: string;
  type: string;
  asset: string;
  side: "Buy" | "Sell";
  size: number;
  price: number;
  triggerPrice?: number;
  status: string;
  createdAt: string;
}

interface Trade {
  id: string;
  asset: string;
  side: "Buy" | "Sell";
  size: number;
  price: number;
  realizedPnl: number;
  fee: number;
  time: string;
  txHash: string;
}

interface FundingPayment {
  asset: string;
  rate: number;
  payment: number;
  time: string;
}

interface NewsItem {
  id: string;
  source: string;
  headline: string;
  reasoning: string;
  signal: "strong_buy" | "buy" | "neutral" | "sell" | "strong_sell";
  confidence: number;
  score: number;
  assets: string[];
  time: string;
}

interface RecentTrade {
  price: number;
  size: number;
  side: "buy" | "sell";
  time: string;
}

// ─── Mock Data ────────────────────────────────────────────────────────────────
const MARKETS: Market[] = [
  { symbol: "BTC-PERP", price: 67423.5, change24h: 2.34, volume24h: 4823000000, fundingRate: 0.0102 },
  { symbol: "ETH-PERP", price: 3521.75, change24h: -1.12, volume24h: 2134000000, fundingRate: 0.0087 },
  { symbol: "SOL-PERP", price: 182.34, change24h: 5.67, volume24h: 876000000, fundingRate: 0.0231 },
  { symbol: "ARB-PERP", price: 2.134, change24h: -3.21, volume24h: 234000000, fundingRate: -0.0045 },
];

const MOCK_POSITION: Position = {
  id: "pos-1",
  asset: "BTC-PERP",
  side: "Long",
  size: 0.5,
  entryPrice: 65000,
  markPrice: 67423.5,
  unrealizedPnl: 1211.75,
  liqPrice: 52000,
  leverage: 5,
  margin: 6500,
};

const MOCK_ORDERS: Order[] = [
  { id: "ord-1", type: "Limit", asset: "ETH-PERP", side: "Buy", size: 2, price: 3400, status: "Open", createdAt: "2024-01-15 14:23:11" },
  { id: "ord-2", type: "Stop-Limit", asset: "BTC-PERP", side: "Sell", size: 0.1, price: 66000, triggerPrice: 66500, status: "Open", createdAt: "2024-01-15 12:45:33" },
];

const MOCK_TRADES: Trade[] = [
  { id: "tr-1", asset: "BTC-PERP", side: "Buy", size: 0.5, price: 65000, realizedPnl: 0, fee: 32.5, time: "2024-01-14 09:12:44", txHash: "0xabc...def1" },
  { id: "tr-2", asset: "ETH-PERP", side: "Sell", size: 3, price: 3600, realizedPnl: 287.5, fee: 10.8, time: "2024-01-13 16:55:22", txHash: "0xabc...def2" },
  { id: "tr-3", asset: "SOL-PERP", side: "Buy", size: 50, price: 170, realizedPnl: 0, fee: 8.5, time: "2024-01-12 11:34:01", txHash: "0xabc...def3" },
];

const MOCK_FUNDING: FundingPayment[] = [
  { asset: "BTC-PERP", rate: 0.0102, payment: -6.63, time: "2024-01-15 16:00:00" },
  { asset: "BTC-PERP", rate: 0.0089, payment: -5.79, time: "2024-01-15 08:00:00" },
  { asset: "ETH-PERP", rate: 0.0087, payment: 3.14, time: "2024-01-15 16:00:00" },
];

const MOCK_NEWS: NewsItem[] = [
  { id: "n1", source: "CoinDesk", headline: "BlackRock files for spot Ethereum ETF amid growing institutional demand", reasoning: "Major institutional adoption signal. BlackRock's track record with BTC ETF suggests high approval probability. Bullish for ETH ecosystem.", signal: "strong_buy", confidence: 87, score: 8.7, assets: ["ETH-PERP"], time: "2 min ago" },
  { id: "n2", source: "Reuters", headline: "Fed signals potential rate cuts in Q2, dollar weakens", reasoning: "Risk-on environment. Historically correlated with crypto bull runs. Macro tailwind for all risk assets.", signal: "buy", confidence: 72, score: 6.8, assets: ["BTC-PERP", "ETH-PERP"], time: "15 min ago" },
  { id: "n3", source: "The Block", headline: "Large whale moves 12,500 BTC to exchange — potential sell pressure", reasoning: "Exchange inflows at this scale historically precede short-term price corrections. Watch support levels at $65k.", signal: "sell", confidence: 65, score: -5.2, assets: ["BTC-PERP"], time: "28 min ago" },
  { id: "n4", source: "Decrypt", headline: "Solana DeFi TVL hits all-time high of $8.2B", reasoning: "Strong on-chain fundamentals. Network activity driving sustained demand for SOL. Ecosystem momentum intact.", signal: "strong_buy", confidence: 91, score: 9.1, assets: ["SOL-PERP"], time: "45 min ago" },
  { id: "n5", source: "Bloomberg", headline: "SEC charges major crypto exchange in securities violation", reasoning: "Regulatory uncertainty. Could trigger short-term sell-off and broader market fear. Monitor for contagion.", signal: "strong_sell", confidence: 78, score: -7.8, assets: ["BTC-PERP", "ETH-PERP", "ARB-PERP"], time: "1h ago" },
];

const MOCK_RECENT_TRADES: RecentTrade[] = Array.from({ length: 30 }, (_, i) => ({
  price: 67423.5 + (Math.random() - 0.5) * 200,
  size: parseFloat((Math.random() * 2 + 0.01).toFixed(4)),
  side: Math.random() > 0.5 ? "buy" : "sell",
  time: new Date(Date.now() - i * 15000).toLocaleTimeString(),
}));

const SENTIMENT_HEATMAP = [
  { asset: "BTC", score: 6.2, color: "#00c853" },
  { asset: "ETH", score: 7.8, color: "#00e676" },
  { asset: "SOL", score: 8.9, color: "#00ff87" },
  { asset: "ARB", score: -3.4, color: "#ff5252" },
  { asset: "DeFi", score: 4.1, color: "#69f0ae" },
  { asset: "Macro", score: 2.3, color: "#b9f6ca" },
];

const SIGNAL_COLORS: Record<string, string> = {
  strong_buy: "#00FF87",
  buy: "#69f0ae",
  neutral: "#9e9e9e",
  sell: "#ff7043",
  strong_sell: "#FF3D57",
};

const SIGNAL_LABELS: Record<string, string> = {
  strong_buy: "STRONG BUY",
  buy: "BUY",
  neutral: "NEUTRAL",
  sell: "SELL",
  strong_sell: "STRONG SELL",
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function TopBar({
  selectedMarket,
  setSelectedMarket,
  newsDrawerOpen,
  setNewsDrawerOpen,
  panicActive,
}: {
  selectedMarket: string;
  setSelectedMarket: (m: string) => void;
  newsDrawerOpen: boolean;
  setNewsDrawerOpen: (v: boolean) => void;
  panicActive: boolean;
}) {
  const [marketDropdownOpen, setMarketDropdownOpen] = useState(false);
  const currentMarket = MARKETS.find((m) => m.symbol === selectedMarket) || MARKETS[0];

  return (
    <div className="h-14 border-b border-[rgba(45,126,255,0.2)] bg-[rgba(10,14,26,0.95)] backdrop-blur-md flex items-center px-4 gap-4 relative z-50">
      {/* Logo */}
      <div className="flex items-center gap-2 mr-2">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#2D7EFF] to-[#0050cc] flex items-center justify-center">
          <span className="text-white font-black text-xs">A</span>
        </div>
        <span className="font-bold text-white text-lg tracking-tight" style={{ fontFamily: "Inter, sans-serif" }}>
          ArcPerp<span className="text-[#2D7EFF]">X</span>
        </span>
      </div>

      {/* Market Selector */}
      <div className="relative">
        <button
          className="flex items-center gap-3 px-3 py-1.5 rounded-lg border border-[rgba(45,126,255,0.3)] bg-[rgba(45,126,255,0.08)] hover:bg-[rgba(45,126,255,0.15)] transition-colors"
          onClick={() => setMarketDropdownOpen(!marketDropdownOpen)}
        >
          <span className="font-bold text-white text-sm">{currentMarket.symbol}</span>
          <span className="text-white font-mono text-sm">${currentMarket.price.toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
          <span className={`text-xs font-semibold ${currentMarket.change24h >= 0 ? "text-[#00FF87]" : "text-[#FF3D57]"}`}>
            {currentMarket.change24h >= 0 ? "+" : ""}{currentMarket.change24h.toFixed(2)}%
          </span>
          <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        <AnimatePresence>
          {marketDropdownOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="absolute top-full mt-1 left-0 w-72 rounded-xl border border-[rgba(45,126,255,0.25)] bg-[rgba(10,14,26,0.97)] backdrop-blur-xl shadow-2xl z-50"
            >
              {MARKETS.map((m) => (
                <button
                  key={m.symbol}
                  className="w-full flex items-center justify-between px-4 py-3 hover:bg-[rgba(45,126,255,0.1)] transition-colors first:rounded-t-xl last:rounded-b-xl"
                  onClick={() => { setSelectedMarket(m.symbol); setMarketDropdownOpen(false); }}
                >
                  <span className="font-semibold text-white text-sm">{m.symbol}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-white text-sm">${m.price.toLocaleString()}</span>
                    <span className={`text-xs font-bold ${m.change24h >= 0 ? "text-[#00FF87]" : "text-[#FF3D57]"}`}>
                      {m.change24h >= 0 ? "+" : ""}{m.change24h.toFixed(2)}%
                    </span>
                  </div>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Global Ticker */}
      <div className="flex-1 overflow-hidden relative">
        <div className="flex gap-8 animate-marquee whitespace-nowrap">
          {[...MARKETS, ...MARKETS].map((m, i) => (
            <span key={i} className="inline-flex items-center gap-2 text-xs">
              <span className="text-gray-400">{m.symbol}</span>
              <span className="text-white font-mono">${m.price.toLocaleString()}</span>
              <span className={m.change24h >= 0 ? "text-[#00FF87]" : "text-[#FF3D57]"}>
                {m.change24h >= 0 ? "+" : ""}{m.change24h.toFixed(2)}%
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* News Toggle */}
      <button
        onClick={() => setNewsDrawerOpen(!newsDrawerOpen)}
        className={`relative px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
          newsDrawerOpen
            ? "border-[#2D7EFF] bg-[rgba(45,126,255,0.2)] text-[#2D7EFF]"
            : "border-[rgba(45,126,255,0.3)] bg-[rgba(45,126,255,0.05)] text-gray-400 hover:text-white"
        } ${panicActive ? "border-[#FF3D57] animate-pulse" : ""}`}
      >
        NEWS [N]
        {panicActive && (
          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#FF3D57] rounded-full animate-ping" />
        )}
      </button>

      {/* Points Badge */}
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[rgba(255,215,0,0.3)] bg-[rgba(255,215,0,0.08)]">
        <span className="text-[#FFD700] text-xs">★</span>
        <span className="text-[#FFD700] font-bold text-xs font-mono">24,891 PTS</span>
        <span className="text-gray-500 text-xs">Gold</span>
      </div>

      {/* Wallet Connect Placeholder */}
      <button className="px-4 py-1.5 rounded-lg bg-[#2D7EFF] hover:bg-[#3d8fff] transition-colors text-white text-sm font-semibold">
        Connect Wallet
      </button>
    </div>
  );
}

function PositionsTable({ positions }: { positions: Position[] }) {
  const [activeTab, setActiveTab] = useState<"positions" | "orders" | "trades" | "funding">("positions");

  const tabs = [
    { id: "positions", label: "Positions", count: positions.length },
    { id: "orders", label: "Orders", count: MOCK_ORDERS.length },
    { id: "trades", label: "Trades", count: MOCK_TRADES.length },
    { id: "funding", label: "Funding", count: MOCK_FUNDING.length },
  ] as const;

  return (
    <div className="border-t border-[rgba(45,126,255,0.15)] bg-[rgba(10,14,26,0.8)]">
      {/* Tabs */}
      <div className="flex border-b border-[rgba(45,126,255,0.15)]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-xs font-semibold transition-colors flex items-center gap-2 ${
              activeTab === tab.id
                ? "text-[#2D7EFF] border-b-2 border-[#2D7EFF]"
                : "text-gray-500 hover:text-gray-300"
            }`}
          >
            {tab.label}
            {tab.count > 0 && (
              <span className={`px-1.5 py-0.5 rounded text-[10px] ${activeTab === tab.id ? "bg-[rgba(45,126,255,0.2)] text-[#2D7EFF]" : "bg-[rgba(255,255,255,0.05)] text-gray-500"}`}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="overflow-auto max-h-52">
        {activeTab === "positions" && (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-gray-500 border-b border-[rgba(255,255,255,0.05)]">
                {["Asset", "Side", "Size", "Entry Price", "Mark Price", "Unrealized PnL", "Liq Price", "Leverage", "Action"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {positions.map((pos) => (
                <tr key={pos.id} className="border-b border-[rgba(255,255,255,0.03)] hover:bg-[rgba(45,126,255,0.05)] transition-colors">
                  <td className="px-3 py-2.5 font-semibold text-white">{pos.asset}</td>
                  <td className="px-3 py-2.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${pos.side === "Long" ? "bg-[rgba(0,255,135,0.15)] text-[#00FF87]" : "bg-[rgba(255,61,87,0.15)] text-[#FF3D57]"}`}>
                      {pos.side}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-white">{pos.size} BTC</td>
                  <td className="px-3 py-2.5 font-mono text-gray-300">${pos.entryPrice.toLocaleString()}</td>
                  <td className="px-3 py-2.5 font-mono text-white">${pos.markPrice.toLocaleString()}</td>
                  <td className={`px-3 py-2.5 font-mono font-semibold ${pos.unrealizedPnl >= 0 ? "text-[#00FF87]" : "text-[#FF3D57]"}`}>
                    {pos.unrealizedPnl >= 0 ? "+" : ""}${pos.unrealizedPnl.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[#FF3D57]">${pos.liqPrice.toLocaleString()}</td>
                  <td className="px-3 py-2.5 font-mono text-gray-300">{pos.leverage}x</td>
                  <td className="px-3 py-2.5">
                    <button className="px-2.5 py-1 rounded bg-[rgba(255,61,87,0.15)] border border-[rgba(255,61,87,0.3)] text-[#FF3D57] text-[10px] font-semibold hover:bg-[rgba(255,61,87,0.25)] transition-colors">
                      Close
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === "orders" && (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-gray-500 border-b border-[rgba(255,255,255,0.05)]">
                {["Type", "Asset", "Side", "Size", "Price", "Trigger", "Status", "Action"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MOCK_ORDERS.map((order) => (
                <tr key={order.id} className="border-b border-[rgba(255,255,255,0.03)] hover:bg-[rgba(45,126,255,0.05)]">
                  <td className="px-3 py-2.5 text-gray-300">{order.type}</td>
                  <td className="px-3 py-2.5 font-semibold text-white">{order.asset}</td>
                  <td className="px-3 py-2.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${order.side === "Buy" ? "bg-[rgba(0,255,135,0.15)] text-[#00FF87]" : "bg-[rgba(255,61,87,0.15)] text-[#FF3D57]"}`}>
                      {order.side}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-white">{order.size}</td>
                  <td className="px-3 py-2.5 font-mono text-gray-300">${order.price.toLocaleString()}</td>
                  <td className="px-3 py-2.5 font-mono text-gray-500">{order.triggerPrice ? `$${order.triggerPrice.toLocaleString()}` : "—"}</td>
                  <td className="px-3 py-2.5">
                    <span className="px-2 py-0.5 rounded bg-[rgba(45,126,255,0.15)] text-[#2D7EFF] text-[10px] font-semibold">{order.status}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <button className="px-2.5 py-1 rounded bg-[rgba(255,61,87,0.15)] border border-[rgba(255,61,87,0.3)] text-[#FF3D57] text-[10px] font-semibold hover:bg-[rgba(255,61,87,0.25)] transition-colors">
                      Cancel
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === "trades" && (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-gray-500 border-b border-[rgba(255,255,255,0.05)]">
                {["Asset", "Side", "Size", "Fill Price", "Realized PnL", "Fee", "Time", "Tx Hash"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MOCK_TRADES.map((trade) => (
                <tr key={trade.id} className="border-b border-[rgba(255,255,255,0.03)] hover:bg-[rgba(45,126,255,0.05)]">
                  <td className="px-3 py-2.5 font-semibold text-white">{trade.asset}</td>
                  <td className="px-3 py-2.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${trade.side === "Buy" ? "bg-[rgba(0,255,135,0.15)] text-[#00FF87]" : "bg-[rgba(255,61,87,0.15)] text-[#FF3D57]"}`}>
                      {trade.side}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-white">{trade.size}</td>
                  <td className="px-3 py-2.5 font-mono text-gray-300">${trade.price.toLocaleString()}</td>
                  <td className={`px-3 py-2.5 font-mono font-semibold ${trade.realizedPnl >= 0 ? "text-[#00FF87]" : "text-[#FF3D57]"}`}>
                    {trade.realizedPnl >= 0 ? "+" : ""}${trade.realizedPnl.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-gray-400">-${trade.fee.toFixed(2)}</td>
                  <td className="px-3 py-2.5 text-gray-400">{trade.time}</td>
                  <td className="px-3 py-2.5 font-mono text-[#2D7EFF] hover:underline cursor-pointer">{trade.txHash}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === "funding" && (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-gray-500 border-b border-[rgba(255,255,255,0.05)]">
                {["Asset", "Rate", "Payment", "Time"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MOCK_FUNDING.map((f, i) => (
                <tr key={i} className="border-b border-[rgba(255,255,255,0.03)] hover:bg-[rgba(45,126,255,0.05)]">
                  <td className="px-3 py-2.5 font-semibold text-white">{f.asset}</td>
                  <td className="px-3 py-2.5 font-mono text-gray-300">{(f.rate * 100).toFixed(4)}%</td>
                  <td className={`px-3 py-2.5 font-mono font-semibold ${f.payment >= 0 ? "text-[#00FF87]" : "text-[#FF3D57]"}`}>
                    {f.payment >= 0 ? "+" : ""}${Math.abs(f.payment).toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-gray-400">{f.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function NewsDrawer({
  open,
  onClose,
  panicActive,
  setPanicActive,
}: {
  open: boolean;
  onClose: () => void;
  panicActive: boolean;
  setPanicActive: (v: boolean) => void;
}) {
  const [filter, setFilter] = useState("All");
  const filters = ["All", "Bullish", "Bearish", "Macro", "On-chain", "Regulatory"];

  const filteredNews = MOCK_NEWS.filter((n) => {
    if (filter === "All") return true;
    if (filter === "Bullish") return n.signal === "buy" || n.signal === "strong_buy";
    if (filter === "Bearish") return n.signal === "sell" || n.signal === "strong_sell";
    return true;
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ type: "spring", damping: 30, stiffness: 300 }}
          className={`fixed right-0 top-14 bottom-0 w-[420px] z-40 flex flex-col border-l ${
            panicActive ? "border-[#FF3D57] shadow-[0_0_30px_rgba(255,61,87,0.3)]" : "border-[rgba(45,126,255,0.2)]"
          } bg-[rgba(10,14,26,0.97)] backdrop-blur-xl`}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[rgba(45,126,255,0.15)]">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white">News Intelligence</span>
              {panicActive && (
                <span className="px-2 py-0.5 rounded bg-[rgba(255,61,87,0.2)] text-[#FF3D57] text-xs font-bold animate-pulse">
                  PANIC ALERT
                </span>
              )}
            </div>
            <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Sentiment Heatmap */}
          <div className="px-4 py-3 border-b border-[rgba(45,126,255,0.1)]">
            <p className="text-gray-500 text-xs mb-2 font-medium">SENTIMENT HEATMAP</p>
            <div className="grid grid-cols-3 gap-2">
              {SENTIMENT_HEATMAP.map((item) => (
                <div
                  key={item.asset}
                  className="rounded-lg p-2 text-center"
                  style={{ backgroundColor: `${item.color}18`, borderColor: `${item.color}40`, border: "1px solid" }}
                >
                  <div className="text-xs font-bold text-white">{item.asset}</div>
                  <div className="text-sm font-black font-mono" style={{ color: item.color }}>
                    {item.score > 0 ? "+" : ""}{item.score}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex gap-1.5 px-4 py-2.5 border-b border-[rgba(45,126,255,0.1)] overflow-x-auto">
            {filters.map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-2.5 py-1 rounded text-xs font-semibold whitespace-nowrap transition-colors ${
                  filter === f
                    ? "bg-[rgba(45,126,255,0.2)] text-[#2D7EFF] border border-[rgba(45,126,255,0.4)]"
                    : "text-gray-500 hover:text-gray-300 border border-transparent"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {/* News Cards */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
            {filteredNews.map((news) => (
              <motion.div
                key={news.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500 text-[10px] font-semibold uppercase">{news.source}</span>
                    <span className="text-gray-600 text-[10px]">{news.time}</span>
                  </div>
                  <span
                    className="px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap"
                    style={{ backgroundColor: `${SIGNAL_COLORS[news.signal]}18`, color: SIGNAL_COLORS[news.signal], border: `1px solid ${SIGNAL_COLORS[news.signal]}40` }}
                  >
                    {SIGNAL_LABELS[news.signal]}
                  </span>
                </div>

                <p className="text-white text-xs font-medium leading-relaxed">{news.headline}</p>

                <p className="text-gray-400 text-[11px] leading-relaxed italic">{news.reasoning}</p>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500 text-[10px]">Confidence</span>
                    <div className="w-20 h-1.5 bg-[rgba(255,255,255,0.1)] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${news.confidence}%`, backgroundColor: SIGNAL_COLORS[news.signal] }}
                      />
                    </div>
                    <span className="text-[10px] font-mono" style={{ color: SIGNAL_COLORS[news.signal] }}>{news.confidence}%</span>
                  </div>
                  <div className="flex gap-1">
                    {news.assets.map((a) => (
                      <span key={a} className="px-1.5 py-0.5 rounded bg-[rgba(45,126,255,0.15)] text-[#2D7EFF] text-[10px] font-mono">{a.replace("-PERP", "")}</span>
                    ))}
                  </div>
                </div>

                <button className="w-full py-1.5 rounded-lg border border-[rgba(45,126,255,0.3)] text-[#2D7EFF] text-[11px] font-semibold hover:bg-[rgba(45,126,255,0.1)] transition-colors">
                  Create Strategy from Signal
                </button>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function PanicOverlay({ onHedge, onDismiss }: { onHedge: () => void; onDismiss: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center"
      style={{ backgroundColor: "rgba(255, 61, 87, 0.08)" }}
    >
      {/* Pulsing edge borders */}
      <div className="absolute inset-0 border-4 border-[#FF3D57] animate-pulse rounded-none pointer-events-none" />

      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="bg-[rgba(10,14,26,0.98)] border-2 border-[#FF3D57] rounded-2xl p-8 max-w-lg w-full mx-4 shadow-[0_0_60px_rgba(255,61,87,0.4)]"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-[rgba(255,61,87,0.2)] flex items-center justify-center animate-pulse">
            <span className="text-[#FF3D57] text-xl">!</span>
          </div>
          <div>
            <h2 className="text-[#FF3D57] font-black text-xl">PANIC ALERT TRIGGERED</h2>
            <p className="text-gray-400 text-sm">Extreme market conditions detected</p>
          </div>
        </div>
        <div className="bg-[rgba(255,61,87,0.08)] rounded-xl p-4 mb-6 border border-[rgba(255,61,87,0.2)]">
          <p className="text-gray-300 text-sm mb-2">
            <span className="text-[#FF3D57] font-bold">Reason:</span> Major regulatory action detected — SEC charges filed against top-5 exchange. High contagion risk.
          </p>
          <p className="text-gray-300 text-sm">
            <span className="text-[#FF3D57] font-bold">Affected:</span>{" "}
            <span className="font-mono text-white">BTC-PERP, ETH-PERP, ARB-PERP</span>
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={onHedge}
            className="flex-1 py-3 rounded-xl bg-[#2D7EFF] hover:bg-[#3d8fff] text-white font-bold transition-colors"
          >
            Hedge Now
          </button>
          <button
            onClick={onDismiss}
            className="flex-1 py-3 rounded-xl border border-[rgba(255,255,255,0.2)] text-gray-300 hover:text-white font-bold transition-colors"
          >
            Dismiss
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function TradingTerminal() {
  const [selectedMarket, setSelectedMarket] = useState("BTC-PERP");
  const [timeframe, setTimeframe] = useState("1h");
  const [newsDrawerOpen, setNewsDrawerOpen] = useState(false);
  const [panicActive, setPanicActive] = useState(false);
  const [showPanicOverlay, setShowPanicOverlay] = useState(false);
  const [positions] = useState<Position[]>([MOCK_POSITION]);

  // Keyboard shortcut for news drawer
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "n" || e.key === "N") {
        if (document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
          setNewsDrawerOpen((v) => !v);
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Simulate panic alert after 5 seconds (demo)
  useEffect(() => {
    const t = setTimeout(() => {
      setPanicActive(true);
      setShowPanicOverlay(true);
    }, 8000);
    return () => clearTimeout(t);
  }, []);

  const currentMarket = MARKETS.find((m) => m.symbol === selectedMarket) || MARKETS[0];

  return (
    <div className="flex flex-col h-screen bg-[#0A0E1A] text-white overflow-hidden" style={{ fontFamily: "Inter, sans-serif" }}>
      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .animate-marquee {
          animation: marquee 30s linear infinite;
        }
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 4px; height: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(45,126,255,0.3); border-radius: 2px; }
      `}</style>

      {/* Top Bar */}
      <TopBar
        selectedMarket={selectedMarket}
        setSelectedMarket={setSelectedMarket}
        newsDrawerOpen={newsDrawerOpen}
        setNewsDrawerOpen={setNewsDrawerOpen}
        panicActive={panicActive}
      />

      {/* Main Layout */}
      <div className="flex flex-1 overflow-hidden" style={{ paddingRight: newsDrawerOpen ? 0 : 0 }}>
        {/* Left Column — OrderBook */}
        <div className="w-[280px] border-r border-[rgba(45,126,255,0.15)] flex flex-col overflow-hidden">
          <OrderBook asset={selectedMarket} />
        </div>

        {/* Center Column — Chart + Positions */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Chart Controls */}
          <div className="flex items-center gap-2 px-4 py-2 border-b border-[rgba(45,126,255,0.15)] bg-[rgba(10,14,26,0.6)]">
            {/* Market info */}
            <div className="flex items-center gap-3 mr-4">
              <span className="font-bold text-white">{currentMarket.symbol}</span>
              <span className="font-mono text-xl font-black text-white">${currentMarket.price.toLocaleString()}</span>
              <span className={`text-sm font-semibold ${currentMarket.change24h >= 0 ? "text-[#00FF87]" : "text-[#FF3D57]"}`}>
                {currentMarket.change24h >= 0 ? "+" : ""}{currentMarket.change24h.toFixed(2)}%
              </span>
              <span className="text-gray-500 text-xs">Vol: ${(currentMarket.volume24h / 1e9).toFixed(2)}B</span>
              <span className="text-gray-500 text-xs">FR: <span className={currentMarket.fundingRate >= 0 ? "text-[#00FF87]" : "text-[#FF3D57]"}>{(currentMarket.fundingRate * 100).toFixed(4)}%</span></span>
            </div>

            {/* Timeframe */}
            <div className="flex gap-1 ml-auto">
              {["1m", "5m", "15m", "1h", "4h", "1D"].map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                    timeframe === tf
                      ? "bg-[rgba(45,126,255,0.2)] text-[#2D7EFF] border border-[rgba(45,126,255,0.4)]"
                      : "text-gray-500 hover:text-gray-300"
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            {/* Indicators */}
            <div className="flex gap-1 ml-2">
              {["SMA", "EMA", "RSI", "MACD", "BB"].map((ind) => (
                <button
                  key={ind}
                  className="px-2 py-1 rounded text-[10px] font-semibold text-gray-500 hover:text-gray-300 hover:bg-[rgba(255,255,255,0.05)] transition-colors"
                >
                  {ind}
                </button>
              ))}
            </div>
          </div>

          {/* Chart */}
          <div className="flex-1 overflow-hidden">
            <TradingChart
              asset={selectedMarket}
              timeframe={timeframe}
              positions={positions}
            />
          </div>

          {/* Positions Table */}
          <div className="h-56 overflow-hidden">
            <PositionsTable positions={positions} />
          </div>
        </div>

        {/* Right Column — Trading Panel */}
        <div className="w-[320px] border-l border-[rgba(45,126,255,0.15)] overflow-hidden">
          <TradingPanel
            asset={selectedMarket}
            markPrice={currentMarket.price}
          />
        </div>
      </div>

      {/* News Drawer */}
      <NewsDrawer
        open={newsDrawerOpen}
        onClose={() => setNewsDrawerOpen(false)}
        panicActive={panicActive}
        setPanicActive={setPanicActive}
      />

      {/* Panic Overlay */}
      <AnimatePresence>
        {showPanicOverlay && (
          <PanicOverlay
            onHedge={() => { setShowPanicOverlay(false); setNewsDrawerOpen(true); }}
            onDismiss={() => { setShowPanicOverlay(false); setPanicActive(false); }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
