"use client";

import React, { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";

// ─── Types ────────────────────────────────────────────────────────────────────
type TriggerType =
  | "price_cross_above" | "price_cross_below"
  | "rsi_above" | "rsi_below"
  | "ma_crossover" | "funding_rate"
  | "pnl_target" | "time_based"
  | "volume_spike" | "news_sentiment"
  | "signal_score" | "whale_movement" | "liq_cascade";

type ActionType =
  | "open_long" | "open_short"
  | "close_position" | "add_collateral"
  | "reduce_collateral" | "set_tp_sl"
  | "hedge" | "notify";

interface TriggerCard {
  id: string;
  type: TriggerType;
  config: Record<string, string | number | boolean>;
  x: number;
  y: number;
}

interface ActionCard {
  id: string;
  type: ActionType;
  config: Record<string, string | number | boolean>;
  x: number;
  y: number;
}

interface Connection {
  fromId: string;
  toId: string;
}

interface Strategy {
  id: string;
  name: string;
  triggers: TriggerCard[];
  actions: ActionCard[];
  connections: Connection[];
  status: "active" | "paused" | "draft";
  executionCount: number;
  pnl: number;
  createdAt: string;
}

interface ExecutionHistoryItem {
  id: string;
  strategyName: string;
  trigger: string;
  action: string;
  txHash: string;
  pnl: number;
  time: string;
}

interface RiskParams {
  maxPositionSize: number;
  maxDailyLoss: number;
  maxLeverage: number;
  cooldown: number;
  minConfidence: number;
  maxAutoTradeSize: number;
  whitelistOnly: boolean;
}

// ─── Mock Data ────────────────────────────────────────────────────────────────
const MOCK_STRATEGIES: Strategy[] = [
  {
    id: "s1",
    name: "BTC Momentum",
    triggers: [],
    actions: [],
    connections: [],
    status: "active",
    executionCount: 47,
    pnl: 3241.5,
    createdAt: "2024-01-10",
  },
  {
    id: "s2",
    name: "ETH Delta Neutral",
    triggers: [],
    actions: [],
    connections: [],
    status: "paused",
    executionCount: 12,
    pnl: -450.2,
    createdAt: "2024-01-08",
  },
  {
    id: "s3",
    name: "News Alpha Trader",
    triggers: [],
    actions: [],
    connections: [],
    status: "active",
    executionCount: 89,
    pnl: 12800.0,
    createdAt: "2024-01-05",
  },
];

const MOCK_EXECUTION_HISTORY: ExecutionHistoryItem[] = [
  { id: "e1", strategyName: "BTC Momentum", trigger: "RSI > 70", action: "Open Short 0.5 BTC 10x", txHash: "0xabc1...def1", pnl: 312.5, time: "2024-01-15 14:32:11" },
  { id: "e2", strategyName: "News Alpha Trader", trigger: "Signal Score > 8.5", action: "Open Long ETH $2k 5x", txHash: "0xabc2...def2", pnl: 876.3, time: "2024-01-15 12:11:44" },
  { id: "e3", strategyName: "ETH Delta Neutral", trigger: "Funding Rate > 0.1%", action: "Open Short ETH + Long Spot", txHash: "0xabc3...def3", pnl: -120.0, time: "2024-01-14 22:05:33" },
  { id: "e4", strategyName: "BTC Momentum", trigger: "MA Crossover (20/50)", action: "Open Long 0.2 BTC 5x", txHash: "0xabc4...def4", pnl: 445.8, time: "2024-01-14 16:44:20" },
  { id: "e5", strategyName: "News Alpha Trader", trigger: "News Sentiment > 0.8", action: "Open Long SOL $1k 3x", txHash: "0xabc5...def5", pnl: 234.1, time: "2024-01-14 09:23:55" },
];

// ─── Trigger / Action definitions ─────────────────────────────────────────────
const TRIGGER_DEFS: Record<TriggerType, { label: string; icon: string; color: string; fields: { key: string; label: string; type: string; default: string | number }[] }> = {
  price_cross_above: { label: "Price Crosses Above", icon: "↑$", color: "#00FF87", fields: [{ key: "price", label: "Price", type: "number", default: 70000 }, { key: "asset", label: "Asset", type: "text", default: "BTC-PERP" }] },
  price_cross_below: { label: "Price Crosses Below", icon: "↓$", color: "#FF3D57", fields: [{ key: "price", label: "Price", type: "number", default: 60000 }, { key: "asset", label: "Asset", type: "text", default: "BTC-PERP" }] },
  rsi_above: { label: "RSI Above", icon: "RSI↑", color: "#FF9800", fields: [{ key: "level", label: "RSI Level", type: "number", default: 70 }, { key: "period", label: "Period", type: "number", default: 14 }] },
  rsi_below: { label: "RSI Below", icon: "RSI↓", color: "#9E9E9E", fields: [{ key: "level", label: "RSI Level", type: "number", default: 30 }, { key: "period", label: "Period", type: "number", default: 14 }] },
  ma_crossover: { label: "MA Crossover", icon: "MA✕", color: "#2D7EFF", fields: [{ key: "fast", label: "Fast MA", type: "number", default: 20 }, { key: "slow", label: "Slow MA", type: "number", default: 50 }] },
  funding_rate: { label: "Funding Rate", icon: "FR%", color: "#E040FB", fields: [{ key: "threshold", label: "Rate %", type: "number", default: 0.1 }, { key: "direction", label: "Direction", type: "text", default: "above" }] },
  pnl_target: { label: "PnL Target", icon: "PnL", color: "#00FF87", fields: [{ key: "pnl", label: "PnL ($)", type: "number", default: 500 }, { key: "type", label: "Take Profit/Stop Loss", type: "text", default: "TP" }] },
  time_based: { label: "Time-Based", icon: "⏱", color: "#78909C", fields: [{ key: "time", label: "Time (UTC)", type: "text", default: "16:00" }, { key: "days", label: "Days (1=Mon)", type: "text", default: "1,2,3,4,5" }] },
  volume_spike: { label: "Volume Spike", icon: "VOL!", color: "#FFD700", fields: [{ key: "multiplier", label: "× Avg Volume", type: "number", default: 3 }, { key: "period", label: "Period (candles)", type: "number", default: 20 }] },
  news_sentiment: { label: "News Sentiment", icon: "📰", color: "#64B5F6", fields: [{ key: "threshold", label: "Min Score", type: "number", default: 7 }, { key: "asset", label: "Asset", type: "text", default: "BTC" }] },
  signal_score: { label: "Signal Score", icon: "⚡", color: "#FFD700", fields: [{ key: "min_score", label: "Min Score", type: "number", default: 8 }, { key: "signal_type", label: "Type", type: "text", default: "strong_buy" }] },
  whale_movement: { label: "Whale Movement", icon: "🐋", color: "#00BCD4", fields: [{ key: "min_size", label: "Min Size (BTC)", type: "number", default: 100 }, { key: "direction", label: "Direction", type: "text", default: "exchange_inflow" }] },
  liq_cascade: { label: "Liquidation Cascade", icon: "💥", color: "#FF3D57", fields: [{ key: "min_liq", label: "Min Liq ($M)", type: "number", default: 50 }, { key: "asset", label: "Asset", type: "text", default: "BTC-PERP" }] },
};

const ACTION_DEFS: Record<ActionType, { label: string; icon: string; color: string; fields: { key: string; label: string; type: string; default: string | number }[] }> = {
  open_long: { label: "Open Long", icon: "↑", color: "#00FF87", fields: [{ key: "size", label: "Size ($)", type: "number", default: 1000 }, { key: "leverage", label: "Leverage", type: "number", default: 5 }] },
  open_short: { label: "Open Short", icon: "↓", color: "#FF3D57", fields: [{ key: "size", label: "Size ($)", type: "number", default: 1000 }, { key: "leverage", label: "Leverage", type: "number", default: 5 }] },
  close_position: { label: "Close Position", icon: "✕", color: "#9E9E9E", fields: [{ key: "pct", label: "Close %", type: "number", default: 100 }] },
  add_collateral: { label: "Add Collateral", icon: "+$", color: "#00FF87", fields: [{ key: "amount", label: "Amount ($)", type: "number", default: 500 }] },
  reduce_collateral: { label: "Reduce Collateral", icon: "-$", color: "#FF9800", fields: [{ key: "amount", label: "Amount ($)", type: "number", default: 200 }] },
  set_tp_sl: { label: "Set TP/SL", icon: "🎯", color: "#2D7EFF", fields: [{ key: "tp", label: "Take Profit %", type: "number", default: 20 }, { key: "sl", label: "Stop Loss %", type: "number", default: 5 }] },
  hedge: { label: "Hedge Position", icon: "⚖", color: "#E040FB", fields: [{ key: "pct", label: "Hedge %", type: "number", default: 50 }] },
  notify: { label: "Send Notification", icon: "🔔", color: "#78909C", fields: [{ key: "message", label: "Message", type: "text", default: "Strategy triggered" }] },
};

const PRESET_STRATEGIES: Record<string, { triggers: Partial<TriggerCard>[]; actions: Partial<ActionCard>[] }> = {
  "Grid Trading": {
    triggers: [
      { type: "price_cross_above", config: { price: 68000, asset: "BTC-PERP" }, x: 80, y: 80 },
      { type: "price_cross_below", config: { price: 66000, asset: "BTC-PERP" }, x: 80, y: 200 },
    ],
    actions: [
      { type: "open_short", config: { size: 500, leverage: 3 }, x: 350, y: 80 },
      { type: "open_long", config: { size: 500, leverage: 3 }, x: 350, y: 200 },
    ],
  },
  "Momentum Follow": {
    triggers: [
      { type: "ma_crossover", config: { fast: 20, slow: 50 }, x: 80, y: 120 },
      { type: "volume_spike", config: { multiplier: 2, period: 20 }, x: 80, y: 240 },
    ],
    actions: [
      { type: "open_long", config: { size: 2000, leverage: 5 }, x: 360, y: 120 },
      { type: "set_tp_sl", config: { tp: 15, sl: 5 }, x: 360, y: 240 },
    ],
  },
  "Delta Neutral": {
    triggers: [{ type: "funding_rate", config: { threshold: 0.05, direction: "above" }, x: 80, y: 160 }],
    actions: [
      { type: "open_short", config: { size: 1000, leverage: 2 }, x: 360, y: 100 },
      { type: "hedge", config: { pct: 100 }, x: 360, y: 220 },
    ],
  },
  "DCA Accumulator": {
    triggers: [{ type: "time_based", config: { time: "12:00", days: "1,2,3,4,5" }, x: 80, y: 160 }],
    actions: [{ type: "open_long", config: { size: 200, leverage: 1 }, x: 360, y: 160 }],
  },
  "Funding Arb": {
    triggers: [{ type: "funding_rate", config: { threshold: 0.1, direction: "above" }, x: 80, y: 160 }],
    actions: [
      { type: "open_short", config: { size: 5000, leverage: 1 }, x: 360, y: 160 },
      { type: "notify", config: { message: "Funding arb triggered" }, x: 360, y: 260 },
    ],
  },
  "News Alpha": {
    triggers: [
      { type: "signal_score", config: { min_score: 8, signal_type: "strong_buy" }, x: 80, y: 80 },
      { type: "news_sentiment", config: { threshold: 7, asset: "BTC" }, x: 80, y: 200 },
    ],
    actions: [
      { type: "open_long", config: { size: 1000, leverage: 3 }, x: 360, y: 80 },
      { type: "set_tp_sl", config: { tp: 10, sl: 3 }, x: 360, y: 200 },
    ],
  },
};

// ─── Canvas Card Component ────────────────────────────────────────────────────
function CanvasCard({
  id,
  type,
  config,
  x,
  y,
  isAction,
  onMove,
  onConfigChange,
  onDelete,
  selected,
  onSelect,
}: {
  id: string;
  type: TriggerType | ActionType;
  config: Record<string, string | number | boolean>;
  x: number;
  y: number;
  isAction: boolean;
  onMove: (id: string, x: number, y: number) => void;
  onConfigChange: (id: string, key: string, value: string) => void;
  onDelete: (id: string) => void;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const def = isAction ? ACTION_DEFS[type as ActionType] : TRIGGER_DEFS[type as TriggerType];
  const dragStart = useRef<{ mx: number; my: number; ox: number; oy: number } | null>(null);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect(id);
    dragStart.current = { mx: e.clientX, my: e.clientY, ox: x, oy: y };

    const onMove_ = (ev: MouseEvent) => {
      if (!dragStart.current) return;
      const dx = ev.clientX - dragStart.current.mx;
      const dy = ev.clientY - dragStart.current.my;
      onMove(id, dragStart.current.ox + dx, dragStart.current.oy + dy);
    };
    const onUp = () => {
      dragStart.current = null;
      window.removeEventListener("mousemove", onMove_);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove_);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <motion.div
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      style={{ position: "absolute", left: x, top: y, width: 200, zIndex: selected ? 10 : 1 }}
      className={`rounded-xl border bg-[rgba(10,14,26,0.95)] backdrop-blur-sm cursor-move select-none ${
        selected ? "border-[#2D7EFF] shadow-[0_0_15px_rgba(45,126,255,0.3)]" : "border-[rgba(255,255,255,0.1)]"
      }`}
      onMouseDown={handleMouseDown}
    >
      <div
        className="flex items-center justify-between px-3 py-2 rounded-t-xl"
        style={{ backgroundColor: `${def.color}18` }}
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-mono font-bold" style={{ color: def.color }}>{def.icon}</span>
          <span className="text-xs font-semibold text-white">{def.label}</span>
        </div>
        <div className="flex items-center gap-1">
          <span
            className="text-[9px] px-1.5 py-0.5 rounded font-bold"
            style={{ backgroundColor: `${def.color}20`, color: def.color }}
          >
            {isAction ? "ACTION" : "TRIGGER"}
          </span>
          <button
            onMouseDown={(e) => { e.stopPropagation(); onDelete(id); }}
            className="text-gray-600 hover:text-[#FF3D57] transition-colors text-sm w-4 h-4 flex items-center justify-center"
          >
            ×
          </button>
        </div>
      </div>
      <div className="px-3 py-2 space-y-1.5">
        {def.fields.map((field) => (
          <div key={field.key}>
            <label className="text-[9px] text-gray-500 block mb-0.5">{field.label}</label>
            <input
              type={field.type}
              defaultValue={String(config[field.key] ?? field.default)}
              onChange={(e) => onConfigChange(id, field.key, e.target.value)}
              onMouseDown={(e) => e.stopPropagation()}
              className="w-full px-2 py-1 rounded bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.08)] text-white text-[10px] font-mono focus:outline-none focus:border-[rgba(45,126,255,0.5)]"
            />
          </div>
        ))}
      </div>
      {/* Connection point */}
      <div
        className="absolute rounded-full border-2 bg-[#0A0E1A]"
        style={{
          width: 10, height: 10,
          borderColor: def.color,
          ...(isAction ? { left: -5, top: "50%", transform: "translateY(-50%)" } : { right: -5, top: "50%", transform: "translateY(-50%)" }),
        }}
      />
    </motion.div>
  );
}

// ─── Strategy List Item ───────────────────────────────────────────────────────
function StrategyListItem({
  strategy,
  onToggle,
  onDelete,
  onDeploy,
}: {
  strategy: Strategy;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onDeploy: (id: string) => void;
}) {
  return (
    <div className="bg-[rgba(255,255,255,0.03)] border border-[rgba(45,126,255,0.12)] rounded-xl p-3 space-y-2.5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-white font-semibold text-sm">{strategy.name}</p>
          <p className="text-gray-500 text-[10px]">{strategy.createdAt}</p>
        </div>
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
            strategy.status === "active"
              ? "bg-[rgba(0,255,135,0.15)] text-[#00FF87]"
              : strategy.status === "paused"
              ? "bg-[rgba(255,152,0,0.15)] text-[#FF9800]"
              : "bg-[rgba(255,255,255,0.08)] text-gray-400"
          }`}
        >
          {strategy.status.toUpperCase()}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[10px]">
        <div>
          <span className="text-gray-500">Executions</span>
          <p className="text-white font-mono font-semibold">{strategy.executionCount}</p>
        </div>
        <div>
          <span className="text-gray-500">Total PnL</span>
          <p className={`font-mono font-bold ${strategy.pnl >= 0 ? "text-[#00FF87]" : "text-[#FF3D57]"}`}>
            {strategy.pnl >= 0 ? "+" : ""}${strategy.pnl.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="flex gap-1.5">
        <button
          onClick={() => onToggle(strategy.id)}
          className={`flex-1 py-1.5 rounded-lg text-[10px] font-semibold transition-colors border ${
            strategy.status === "active"
              ? "border-[rgba(255,152,0,0.3)] text-[#FF9800] hover:bg-[rgba(255,152,0,0.1)]"
              : "border-[rgba(0,255,135,0.3)] text-[#00FF87] hover:bg-[rgba(0,255,135,0.1)]"
          }`}
        >
          {strategy.status === "active" ? "Pause" : "Resume"}
        </button>
        <button
          onClick={() => onDeploy(strategy.id)}
          className="flex-1 py-1.5 rounded-lg text-[10px] font-semibold border border-[rgba(45,126,255,0.3)] text-[#2D7EFF] hover:bg-[rgba(45,126,255,0.1)] transition-colors"
        >
          Deploy
        </button>
        <button
          onClick={() => onDelete(strategy.id)}
          className="px-2.5 py-1.5 rounded-lg text-[10px] font-semibold border border-[rgba(255,61,87,0.2)] text-[#FF3D57] hover:bg-[rgba(255,61,87,0.1)] transition-colors"
        >
          Del
        </button>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function StrategiesPage() {
  const [triggers, setTriggers] = useState<TriggerCard[]>([]);
  const [actions, setActions] = useState<ActionCard[]>([]);
  const [connections] = useState<Connection[]>([]);
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const [strategies, setStrategies] = useState<Strategy[]>(MOCK_STRATEGIES);
  const [strategyName, setStrategyName] = useState("My Strategy");
  const [rightTab, setRightTab] = useState<"strategies" | "history" | "risk">("strategies");
  const [dragOver, setDragOver] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);

  const [riskParams, setRiskParams] = useState<RiskParams>({
    maxPositionSize: 10000,
    maxDailyLoss: 2000,
    maxLeverage: 20,
    cooldown: 5,
    minConfidence: 70,
    maxAutoTradeSize: 500,
    whitelistOnly: true,
  });

  const genId = () => `card-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const addTrigger = useCallback((type: TriggerType) => {
    const def = TRIGGER_DEFS[type];
    const config: Record<string, string | number | boolean> = {};
    def.fields.forEach((f) => { config[f.key] = f.default; });
    const canvas = canvasRef.current;
    const baseX = canvas ? Math.random() * (canvas.clientWidth - 250) + 20 : 80;
    const baseY = canvas ? Math.random() * (canvas.clientHeight - 200) + 20 : 80;
    setTriggers((prev) => [...prev, { id: genId(), type, config, x: baseX, y: baseY }]);
  }, []);

  const addAction = useCallback((type: ActionType) => {
    const def = ACTION_DEFS[type];
    const config: Record<string, string | number | boolean> = {};
    def.fields.forEach((f) => { config[f.key] = f.default; });
    const canvas = canvasRef.current;
    const baseX = canvas ? Math.random() * (canvas.clientWidth - 250) + 20 : 360;
    const baseY = canvas ? Math.random() * (canvas.clientHeight - 200) + 20 : 120;
    setActions((prev) => [...prev, { id: genId(), type, config, x: baseX, y: baseY }]);
  }, []);

  const loadPreset = (name: string) => {
    const preset = PRESET_STRATEGIES[name];
    if (!preset) return;
    const newTriggers = preset.triggers.map((t, i) => ({
      id: `t-${i}-${Date.now()}`,
      type: t.type!,
      config: { ...TRIGGER_DEFS[t.type!].fields.reduce((a, f) => ({ ...a, [f.key]: f.default }), {}), ...t.config },
      x: t.x || 80,
      y: t.y || 80 + i * 120,
    })) as TriggerCard[];
    const newActions = preset.actions.map((a, i) => ({
      id: `a-${i}-${Date.now()}`,
      type: a.type!,
      config: { ...ACTION_DEFS[a.type!].fields.reduce((acc, f) => ({ ...acc, [f.key]: f.default }), {}), ...a.config },
      x: a.x || 360,
      y: a.y || 80 + i * 120,
    })) as ActionCard[];
    setTriggers(newTriggers);
    setActions(newActions);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const type = e.dataTransfer.getData("cardType") as TriggerType | ActionType;
    const isAction = e.dataTransfer.getData("isAction") === "true";
    const canvas = canvasRef.current;
    if (!canvas || !type) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - 100;
    const y = e.clientY - rect.top - 30;
    if (isAction) {
      const def = ACTION_DEFS[type as ActionType];
      const config: Record<string, string | number | boolean> = {};
      def.fields.forEach((f) => { config[f.key] = f.default; });
      setActions((prev) => [...prev, { id: genId(), type: type as ActionType, config, x, y }]);
    } else {
      const def = TRIGGER_DEFS[type as TriggerType];
      const config: Record<string, string | number | boolean> = {};
      def.fields.forEach((f) => { config[f.key] = f.default; });
      setTriggers((prev) => [...prev, { id: genId(), type: type as TriggerType, config, x, y }]);
    }
  };

  const handleSaveStrategy = () => {
    const newStrategy: Strategy = {
      id: `s-${Date.now()}`,
      name: strategyName,
      triggers,
      actions,
      connections,
      status: "draft",
      executionCount: 0,
      pnl: 0,
      createdAt: new Date().toISOString().split("T")[0],
    };
    setStrategies((prev) => [newStrategy, ...prev]);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const handleToggleStrategy = (id: string) => {
    setStrategies((prev) => prev.map((s) =>
      s.id === id ? { ...s, status: s.status === "active" ? "paused" : "active" } : s
    ));
  };

  const handleDeleteStrategy = (id: string) => {
    setStrategies((prev) => prev.filter((s) => s.id !== id));
  };

  const handleDeployStrategy = (id: string) => {
    alert(`Deploying strategy ${id} to StrategyRegistry contract... (mock)`);
  };

  return (
    <div className="flex h-screen bg-[#0A0E1A] text-white overflow-hidden" style={{ fontFamily: "Inter, sans-serif" }}>
      <style>{`
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(45,126,255,0.3); border-radius: 2px; }
      `}</style>

      {/* ─── Palette ─────────────────────────────────────────────────────── */}
      <div className="w-52 border-r border-[rgba(45,126,255,0.15)] flex flex-col overflow-hidden">
        <div className="px-3 py-3 border-b border-[rgba(45,126,255,0.1)]">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Triggers</p>
          <div className="space-y-1">
            {(Object.entries(TRIGGER_DEFS) as [TriggerType, typeof TRIGGER_DEFS[TriggerType]][]).map(([type, def]) => (
              <div
                key={type}
                draggable
                onDragStart={(e) => { e.dataTransfer.setData("cardType", type); e.dataTransfer.setData("isAction", "false"); }}
                onClick={() => addTrigger(type)}
                className="flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-grab active:cursor-grabbing hover:bg-[rgba(255,255,255,0.05)] transition-colors group"
              >
                <span className="text-xs font-mono w-8 text-center" style={{ color: def.color }}>{def.icon}</span>
                <span className="text-[10px] text-gray-400 group-hover:text-white transition-colors flex-1">{def.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="px-3 py-3 flex-1 overflow-y-auto">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Actions</p>
          <div className="space-y-1">
            {(Object.entries(ACTION_DEFS) as [ActionType, typeof ACTION_DEFS[ActionType]][]).map(([type, def]) => (
              <div
                key={type}
                draggable
                onDragStart={(e) => { e.dataTransfer.setData("cardType", type); e.dataTransfer.setData("isAction", "true"); }}
                onClick={() => addAction(type)}
                className="flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-grab active:cursor-grabbing hover:bg-[rgba(255,255,255,0.05)] transition-colors group"
              >
                <span className="text-xs font-mono w-8 text-center" style={{ color: def.color }}>{def.icon}</span>
                <span className="text-[10px] text-gray-400 group-hover:text-white transition-colors flex-1">{def.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── Canvas ──────────────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Controls */}
        <div className="flex items-center gap-3 px-4 py-2.5 border-b border-[rgba(45,126,255,0.15)] bg-[rgba(10,14,26,0.8)]">
          <input
            type="text"
            value={strategyName}
            onChange={(e) => setStrategyName(e.target.value)}
            className="w-40 px-3 py-1.5 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(45,126,255,0.2)] text-white text-sm focus:outline-none focus:border-[#2D7EFF]"
          />

          <div className="flex gap-1 flex-wrap">
            {Object.keys(PRESET_STRATEGIES).map((name) => (
              <button
                key={name}
                onClick={() => loadPreset(name)}
                className="px-2.5 py-1 rounded-lg text-[10px] font-semibold border border-[rgba(45,126,255,0.2)] text-gray-400 hover:text-[#2D7EFF] hover:border-[rgba(45,126,255,0.5)] transition-colors"
              >
                {name}
              </button>
            ))}
          </div>

          <div className="ml-auto flex gap-2">
            <button
              onClick={() => { setTriggers([]); setActions([]); }}
              className="px-3 py-1.5 rounded-lg text-xs text-gray-500 hover:text-white border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.2)] transition-colors"
            >
              Clear
            </button>
            <button
              onClick={handleSaveStrategy}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                saveSuccess
                  ? "bg-[#00FF87] text-black"
                  : "bg-[#2D7EFF] text-white hover:bg-[#3d8fff]"
              }`}
            >
              {saveSuccess ? "Saved!" : "Save Strategy"}
            </button>
          </div>
        </div>

        {/* Canvas Area */}
        <div
          ref={canvasRef}
          className={`flex-1 relative overflow-hidden cursor-default ${dragOver ? "bg-[rgba(45,126,255,0.05)]" : ""}`}
          onDragOver={handleDragOver}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => setSelectedCard(null)}
          style={{
            backgroundImage: "radial-gradient(rgba(45,126,255,0.07) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        >
          {/* SVG connections */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 0 }}>
            {connections.map((conn) => {
              const from = [...triggers, ...actions].find((c) => c.id === conn.fromId);
              const to = [...triggers, ...actions].find((c) => c.id === conn.toId);
              if (!from || !to) return null;
              const x1 = from.x + 200;
              const y1 = from.y + 40;
              const x2 = to.x;
              const y2 = to.y + 40;
              const mx = (x1 + x2) / 2;
              return (
                <path
                  key={`${conn.fromId}-${conn.toId}`}
                  d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                  stroke="rgba(45,126,255,0.5)"
                  strokeWidth={2}
                  fill="none"
                  strokeDasharray="6 3"
                />
              );
            })}
          </svg>

          {/* Empty state */}
          {triggers.length === 0 && actions.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="text-center">
                <div className="text-4xl mb-3 opacity-20">⚡</div>
                <p className="text-gray-600 text-sm">Drag triggers and actions here,</p>
                <p className="text-gray-600 text-sm">or click a preset above to get started.</p>
              </div>
            </div>
          )}

          {/* Trigger Cards */}
          {triggers.map((card) => (
            <CanvasCard
              key={card.id}
              id={card.id}
              type={card.type}
              config={card.config}
              x={card.x}
              y={card.y}
              isAction={false}
              selected={selectedCard === card.id}
              onSelect={setSelectedCard}
              onMove={(id, x, y) => setTriggers((prev) => prev.map((c) => c.id === id ? { ...c, x, y } : c))}
              onConfigChange={(id, key, value) => setTriggers((prev) => prev.map((c) => c.id === id ? { ...c, config: { ...c.config, [key]: value } } : c))}
              onDelete={(id) => setTriggers((prev) => prev.filter((c) => c.id !== id))}
            />
          ))}

          {/* Action Cards */}
          {actions.map((card) => (
            <CanvasCard
              key={card.id}
              id={card.id}
              type={card.type}
              config={card.config}
              x={card.x}
              y={card.y}
              isAction={true}
              selected={selectedCard === card.id}
              onSelect={setSelectedCard}
              onMove={(id, x, y) => setActions((prev) => prev.map((c) => c.id === id ? { ...c, x, y } : c))}
              onConfigChange={(id, key, value) => setActions((prev) => prev.map((c) => c.id === id ? { ...c, config: { ...c.config, [key]: value } } : c))}
              onDelete={(id) => setActions((prev) => prev.filter((c) => c.id !== id))}
            />
          ))}
        </div>
      </div>

      {/* ─── Right Panel ─────────────────────────────────────────────────── */}
      <div className="w-72 border-l border-[rgba(45,126,255,0.15)] flex flex-col overflow-hidden">
        {/* Tabs */}
        <div className="flex border-b border-[rgba(45,126,255,0.15)]">
          {[
            { id: "strategies" as const, label: "Strategies" },
            { id: "history" as const, label: "History" },
            { id: "risk" as const, label: "Risk" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setRightTab(tab.id)}
              className={`flex-1 py-2.5 text-xs font-semibold transition-colors ${
                rightTab === tab.id ? "text-[#2D7EFF] border-b-2 border-[#2D7EFF]" : "text-gray-500 hover:text-gray-300"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Strategies Tab */}
          {rightTab === "strategies" && (
            <div className="p-3 space-y-3">
              <p className="text-gray-500 text-[10px] font-semibold uppercase tracking-wider">Saved Strategies</p>
              {strategies.map((s) => (
                <StrategyListItem
                  key={s.id}
                  strategy={s}
                  onToggle={handleToggleStrategy}
                  onDelete={handleDeleteStrategy}
                  onDeploy={handleDeployStrategy}
                />
              ))}
            </div>
          )}

          {/* History Tab */}
          {rightTab === "history" && (
            <div className="p-3">
              <p className="text-gray-500 text-[10px] font-semibold uppercase tracking-wider mb-3">Execution History</p>
              <div className="space-y-2">
                {MOCK_EXECUTION_HISTORY.map((item) => (
                  <div key={item.id} className="bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)] rounded-xl p-2.5 space-y-1.5">
                    <div className="flex justify-between items-start">
                      <p className="text-white text-xs font-semibold">{item.strategyName}</p>
                      <span className={`text-xs font-mono font-bold ${item.pnl >= 0 ? "text-[#00FF87]" : "text-[#FF3D57]"}`}>
                        {item.pnl >= 0 ? "+" : ""}${item.pnl.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-gray-400 text-[10px]">
                      <span className="text-gray-500">Trigger:</span> {item.trigger}
                    </p>
                    <p className="text-gray-400 text-[10px]">
                      <span className="text-gray-500">Action:</span> {item.action}
                    </p>
                    <div className="flex justify-between items-center">
                      <span className="text-[#2D7EFF] font-mono text-[10px] hover:underline cursor-pointer">{item.txHash}</span>
                      <span className="text-gray-600 text-[9px]">{item.time}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Risk Tab */}
          {rightTab === "risk" && (
            <div className="p-3 space-y-4">
              <p className="text-gray-500 text-[10px] font-semibold uppercase tracking-wider">Risk Parameters</p>

              {[
                { key: "maxPositionSize" as keyof RiskParams, label: "Max Position Size ($)", prefix: "$" },
                { key: "maxDailyLoss" as keyof RiskParams, label: "Max Daily Loss ($)", prefix: "$" },
                { key: "cooldown" as keyof RiskParams, label: "Cooldown (minutes)", prefix: "" },
                { key: "minConfidence" as keyof RiskParams, label: "Min Confidence (%)", prefix: "" },
                { key: "maxAutoTradeSize" as keyof RiskParams, label: "Max Auto-Trade Size ($)", prefix: "$" },
              ].map(({ key, label, prefix }) => (
                <div key={key}>
                  <label className="text-gray-400 text-xs block mb-1.5">{label}</label>
                  <div className="relative">
                    {prefix && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">{prefix}</span>}
                    <input
                      type="number"
                      value={riskParams[key] as number}
                      onChange={(e) => setRiskParams((prev) => ({ ...prev, [key]: parseFloat(e.target.value) || 0 }))}
                      className={`w-full ${prefix ? "pl-7" : "px-3"} pr-3 py-2 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(45,126,255,0.2)] text-white text-sm font-mono focus:outline-none focus:border-[#2D7EFF]`}
                    />
                  </div>
                </div>
              ))}

              {/* Max Leverage Slider */}
              <div>
                <div className="flex justify-between mb-1.5">
                  <label className="text-gray-400 text-xs">Max Leverage</label>
                  <span className="text-[#2D7EFF] font-mono text-xs">{riskParams.maxLeverage}×</span>
                </div>
                <input
                  type="range" min={1} max={50}
                  value={riskParams.maxLeverage}
                  onChange={(e) => setRiskParams((prev) => ({ ...prev, maxLeverage: parseInt(e.target.value) }))}
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
                  style={{ background: `linear-gradient(to right, #2D7EFF ${(riskParams.maxLeverage / 50) * 100}%, rgba(255,255,255,0.1) 0%)` }}
                />
              </div>

              {/* Whitelist Toggle */}
              <div className="flex items-center justify-between">
                <label className="text-gray-400 text-xs">Whitelist Assets Only</label>
                <button
                  onClick={() => setRiskParams((prev) => ({ ...prev, whitelistOnly: !prev.whitelistOnly }))}
                  className={`relative w-10 h-5 rounded-full transition-colors ${riskParams.whitelistOnly ? "bg-[#2D7EFF]" : "bg-[rgba(255,255,255,0.1)]"}`}
                >
                  <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${riskParams.whitelistOnly ? "translate-x-5" : "translate-x-0.5"}`} />
                </button>
              </div>

              <button className="w-full py-2.5 rounded-xl bg-[rgba(45,126,255,0.15)] border border-[rgba(45,126,255,0.3)] text-[#2D7EFF] font-semibold text-sm hover:bg-[rgba(45,126,255,0.25)] transition-colors">
                Save Risk Settings
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
