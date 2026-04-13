"use client";

import React, { useState, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";

// ─── Types ────────────────────────────────────────────────────────────────────
interface TradingPanelProps {
  asset: string;
  markPrice: number;
}

type OrderType = "Market" | "Limit" | "Stop-Limit" | "TWAP";
type Side = "Long" | "Short";
type SlippagePct = "0.1" | "0.5" | "1.0" | "custom";

interface PositionSummary {
  marginRequired: number;
  fee: number;
  liqPrice: number;
  notional: number;
  maxLoss: number;
}

const ARC_TESTNET_CHAIN = {
  id: 7777777,
  name: "ARC Testnet",
  rpcUrl: "https://rpc.arc-testnet.example.com",
};

// ─── Leverage Slider ──────────────────────────────────────────────────────────
function LeverageSlider({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  const MARKS = [1, 2, 5, 10, 20, 25, 50];

  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <span className="text-gray-400 text-xs">Leverage</span>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={1}
            max={50}
            value={value}
            onChange={(e) => onChange(Math.min(50, Math.max(1, parseInt(e.target.value) || 1)))}
            className="w-14 px-2 py-1 rounded bg-[rgba(45,126,255,0.1)] border border-[rgba(45,126,255,0.3)] text-white text-xs font-mono text-center focus:outline-none focus:border-[#2D7EFF]"
          />
          <span className="text-[#2D7EFF] font-bold text-xs">×</span>
        </div>
      </div>

      <div className="relative">
        <input
          type="range"
          min={1}
          max={50}
          step={1}
          value={value}
          onChange={(e) => onChange(parseInt(e.target.value))}
          className="w-full appearance-none h-1.5 rounded-full bg-[rgba(255,255,255,0.1)] cursor-pointer"
          style={{
            background: `linear-gradient(to right, #2D7EFF ${((value - 1) / 49) * 100}%, rgba(255,255,255,0.1) ${((value - 1) / 49) * 100}%)`,
          }}
        />
        {/* Thumb glow indicator */}
        <div
          className="absolute top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ left: `calc(${((value - 1) / 49) * 100}% - 8px)` }}
        >
          <motion.div
            className="w-4 h-4 rounded-full border-2 border-[#2D7EFF] bg-[#0A0E1A]"
            style={{ boxShadow: "0 0 8px rgba(45,126,255,0.6)" }}
          />
        </div>
      </div>

      {/* Preset marks */}
      <div className="flex justify-between">
        {MARKS.map((m) => (
          <button
            key={m}
            onClick={() => onChange(m)}
            className={`text-[10px] font-semibold transition-colors ${
              value === m ? "text-[#2D7EFF]" : "text-gray-600 hover:text-gray-400"
            }`}
          >
            {m}×
          </button>
        ))}
      </div>

      {/* Leverage warning */}
      {value >= 20 && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          className="bg-[rgba(255,61,87,0.08)] border border-[rgba(255,61,87,0.2)] rounded-lg px-3 py-2 text-[10px] text-[#FF3D57]"
        >
          High leverage increases liquidation risk. Trade carefully.
        </motion.div>
      )}
    </div>
  );
}

// ─── Confirmation Modal ───────────────────────────────────────────────────────
function ConfirmModal({
  open,
  onConfirm,
  onCancel,
  side,
  asset,
  orderType,
  collateral,
  leverage,
  summary,
  limitPrice,
}: {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  side: Side;
  asset: string;
  orderType: OrderType;
  collateral: number;
  leverage: number;
  summary: PositionSummary;
  limitPrice: number;
}) {
  const isLong = side === "Long";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[rgba(0,0,0,0.7)] backdrop-blur-sm"
          onClick={onCancel}
        >
          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 20 }}
            className="bg-[#0d1122] border border-[rgba(45,126,255,0.25)] rounded-2xl p-6 max-w-sm w-full mx-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-5">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isLong ? "bg-[rgba(0,255,135,0.15)]" : "bg-[rgba(255,61,87,0.15)]"}`}>
                <span className={`text-lg ${isLong ? "text-[#00FF87]" : "text-[#FF3D57]"}`}>{isLong ? "↑" : "↓"}</span>
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Confirm {side} Order</h3>
                <p className="text-gray-400 text-xs">{orderType} · {asset}</p>
              </div>
            </div>

            <div className="space-y-2.5 mb-5">
              {[
                ["Side", <span className={`font-bold ${isLong ? "text-[#00FF87]" : "text-[#FF3D57]"}`}>{side}</span>],
                ["Order Type", <span className="text-white">{orderType}</span>],
                ["Leverage", <span className="text-white font-mono">{leverage}×</span>],
                ["Collateral", <span className="text-white font-mono">${collateral.toLocaleString()}</span>],
                ["Notional Size", <span className="text-white font-mono">${summary.notional.toLocaleString()}</span>],
                ["Margin Required", <span className="text-white font-mono">${summary.marginRequired.toFixed(2)}</span>],
                ["Est. Fee", <span className="text-gray-300 font-mono">-${summary.fee.toFixed(2)}</span>],
                ["Liq. Price", <span className="text-[#FF3D57] font-mono">${summary.liqPrice.toFixed(2)}</span>],
                ...(orderType !== "Market" ? [["Limit Price", <span className="text-white font-mono">${limitPrice.toLocaleString()}</span>]] : []),
              ].map(([label, value], i) => (
                <div key={i} className="flex justify-between items-center py-1.5 border-b border-[rgba(255,255,255,0.04)] last:border-0">
                  <span className="text-gray-400 text-xs">{label as string}</span>
                  <span className="text-xs">{value as React.ReactNode}</span>
                </div>
              ))}
            </div>

            <div className="bg-[rgba(255,61,87,0.07)] border border-[rgba(255,61,87,0.15)] rounded-xl p-3 mb-5">
              <p className="text-[10px] text-gray-400">
                Max Loss: <span className="text-[#FF3D57] font-semibold">${summary.maxLoss.toFixed(2)}</span> ·
                Your position will be liquidated if the price reaches{" "}
                <span className="text-[#FF3D57] font-semibold">${summary.liqPrice.toFixed(2)}</span>.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={onCancel}
                className="flex-1 py-3 rounded-xl border border-[rgba(255,255,255,0.15)] text-gray-300 font-semibold hover:bg-[rgba(255,255,255,0.05)] transition-colors text-sm"
              >
                Cancel
              </button>
              <button
                onClick={onConfirm}
                className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${
                  isLong
                    ? "bg-[#00FF87] text-black hover:bg-[#00e87b]"
                    : "bg-[#FF3D57] text-white hover:bg-[#ff2244]"
                }`}
              >
                Confirm {side}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function TradingPanel({ asset, markPrice }: TradingPanelProps) {
  const [side, setSide] = useState<Side>("Long");
  const [orderType, setOrderType] = useState<OrderType>("Market");
  const [leverage, setLeverage] = useState(5);
  const [collateral, setCollateral] = useState("1000");
  const [limitPrice, setLimitPrice] = useState(markPrice.toString());
  const [stopPrice, setStopPrice] = useState(markPrice.toString());
  const [twapDuration, setTwapDuration] = useState("60");
  const [slippage, setSlippage] = useState<SlippagePct>("0.5");
  const [customSlippage, setCustomSlippage] = useState("2.0");
  const [showConfirm, setShowConfirm] = useState(false);
  const [orderStatus, setOrderStatus] = useState<"idle" | "pending" | "success" | "error">("idle");
  const [isWrongNetwork, setIsWrongNetwork] = useState(false);

  const collateralNum = parseFloat(collateral) || 0;
  const limitPriceNum = parseFloat(limitPrice) || markPrice;
  const execPrice = orderType === "Market" ? markPrice : limitPriceNum;

  const summary: PositionSummary = useMemo(() => {
    const notional = collateralNum * leverage;
    const fee = notional * 0.0005; // 0.05% taker fee
    const marginRequired = notional / leverage;
    const liqPrice = side === "Long"
      ? execPrice * (1 - 1 / leverage) * 0.97
      : execPrice * (1 + 1 / leverage) * 1.03;
    const maxLoss = marginRequired + fee;

    return {
      notional,
      fee,
      marginRequired,
      liqPrice: parseFloat(liqPrice.toFixed(2)),
      maxLoss,
    };
  }, [collateralNum, leverage, execPrice, side]);

  const handleMaxCollateral = () => setCollateral("10000");

  const handlePlaceOrder = useCallback(async () => {
    if (isWrongNetwork) {
      // Prompt network switch
      alert(`Please switch to ${ARC_TESTNET_CHAIN.name} (Chain ID: ${ARC_TESTNET_CHAIN.id})`);
      return;
    }
    setShowConfirm(false);
    setOrderStatus("pending");

    // Simulate transaction
    await new Promise((r) => setTimeout(r, 2000));
    setOrderStatus("success");
    setTimeout(() => setOrderStatus("idle"), 3000);
  }, [isWrongNetwork]);

  const isLong = side === "Long";

  return (
    <div className="flex flex-col h-full bg-[rgba(10,14,26,0.9)] overflow-y-auto">
      <style>{`
        input[type=range]::-webkit-slider-thumb {
          -webkit-appearance: none;
          width: 16px; height: 16px;
          border-radius: 50%;
          background: #2D7EFF;
          cursor: pointer;
          border: 2px solid #0A0E1A;
          box-shadow: 0 0 8px rgba(45,126,255,0.5);
        }
        input[type=range] { -webkit-appearance: none; outline: none; }
      `}</style>

      {/* Header */}
      <div className="px-4 py-3 border-b border-[rgba(45,126,255,0.15)]">
        <p className="text-gray-400 text-xs mb-3 font-semibold uppercase tracking-wider">Place Order</p>

        {/* Long / Short Toggle */}
        <div className="flex rounded-xl overflow-hidden border border-[rgba(255,255,255,0.1)] h-10">
          <button
            onClick={() => setSide("Long")}
            className={`flex-1 text-sm font-bold transition-all ${
              isLong ? "bg-[#00FF87] text-black" : "text-gray-500 hover:text-gray-300 hover:bg-[rgba(0,255,135,0.05)]"
            }`}
          >
            Long ↑
          </button>
          <button
            onClick={() => setSide("Short")}
            className={`flex-1 text-sm font-bold transition-all ${
              !isLong ? "bg-[#FF3D57] text-white" : "text-gray-500 hover:text-gray-300 hover:bg-[rgba(255,61,87,0.05)]"
            }`}
          >
            Short ↓
          </button>
        </div>
      </div>

      <div className="flex-1 px-4 py-4 space-y-4 overflow-y-auto">
        {/* Order Type */}
        <div>
          <p className="text-gray-400 text-xs mb-2 font-medium">Order Type</p>
          <div className="grid grid-cols-2 gap-1.5">
            {(["Market", "Limit", "Stop-Limit", "TWAP"] as OrderType[]).map((t) => (
              <button
                key={t}
                onClick={() => setOrderType(t)}
                className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                  orderType === t
                    ? "bg-[rgba(45,126,255,0.2)] text-[#2D7EFF] border border-[rgba(45,126,255,0.4)]"
                    : "bg-[rgba(255,255,255,0.04)] text-gray-500 hover:text-gray-300 border border-[rgba(255,255,255,0.06)]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Limit Price (if not Market) */}
        <AnimatePresence>
          {(orderType === "Limit" || orderType === "Stop-Limit") && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
            >
              <label className="text-gray-400 text-xs block mb-1.5">Limit Price</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">$</span>
                <input
                  type="number"
                  value={limitPrice}
                  onChange={(e) => setLimitPrice(e.target.value)}
                  className="w-full pl-7 pr-3 py-2.5 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(45,126,255,0.2)] text-white text-sm font-mono focus:outline-none focus:border-[#2D7EFF] transition-colors"
                  placeholder={markPrice.toString()}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {orderType === "Stop-Limit" && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
            >
              <label className="text-gray-400 text-xs block mb-1.5">Stop Trigger Price</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">$</span>
                <input
                  type="number"
                  value={stopPrice}
                  onChange={(e) => setStopPrice(e.target.value)}
                  className="w-full pl-7 pr-3 py-2.5 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(45,126,255,0.2)] text-white text-sm font-mono focus:outline-none focus:border-[#2D7EFF] transition-colors"
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {orderType === "TWAP" && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
            >
              <label className="text-gray-400 text-xs block mb-1.5">TWAP Duration (minutes)</label>
              <input
                type="number"
                value={twapDuration}
                onChange={(e) => setTwapDuration(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(45,126,255,0.2)] text-white text-sm font-mono focus:outline-none focus:border-[#2D7EFF] transition-colors"
                min={5}
                max={1440}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Collateral Input */}
        <div>
          <label className="text-gray-400 text-xs block mb-1.5">Collateral (USDC)</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">$</span>
            <input
              type="number"
              value={collateral}
              onChange={(e) => setCollateral(e.target.value)}
              className="w-full pl-7 pr-14 py-2.5 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(45,126,255,0.2)] text-white text-sm font-mono focus:outline-none focus:border-[#2D7EFF] transition-colors"
              placeholder="0.00"
            />
            <button
              onClick={handleMaxCollateral}
              className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded text-[10px] font-bold text-[#2D7EFF] bg-[rgba(45,126,255,0.15)] hover:bg-[rgba(45,126,255,0.25)] transition-colors"
            >
              MAX
            </button>
          </div>
          <p className="text-gray-600 text-[10px] mt-1 font-mono">Balance: $24,500.00 USDC</p>
        </div>

        {/* Leverage Slider */}
        <LeverageSlider value={leverage} onChange={setLeverage} />

        {/* Slippage Tolerance */}
        <div>
          <p className="text-gray-400 text-xs mb-2 font-medium">Slippage Tolerance</p>
          <div className="flex gap-1.5">
            {(["0.1", "0.5", "1.0"] as SlippagePct[]).map((s) => (
              <button
                key={s}
                onClick={() => setSlippage(s)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  slippage === s
                    ? "bg-[rgba(45,126,255,0.2)] text-[#2D7EFF] border border-[rgba(45,126,255,0.4)]"
                    : "bg-[rgba(255,255,255,0.04)] text-gray-500 hover:text-gray-300 border border-transparent"
                }`}
              >
                {s}%
              </button>
            ))}
            <div className={`flex-1 rounded-lg overflow-hidden border ${slippage === "custom" ? "border-[rgba(45,126,255,0.4)]" : "border-[rgba(255,255,255,0.06)]"}`}>
              <input
                type="number"
                value={customSlippage}
                onChange={(e) => { setCustomSlippage(e.target.value); setSlippage("custom"); }}
                onFocus={() => setSlippage("custom")}
                placeholder="Custom"
                className="w-full px-2 py-1.5 bg-[rgba(255,255,255,0.04)] text-xs text-white font-mono focus:outline-none text-center"
              />
            </div>
          </div>
        </div>

        {/* Position Summary */}
        <div className="bg-[rgba(45,126,255,0.05)] rounded-xl border border-[rgba(45,126,255,0.15)] p-3 space-y-2">
          <p className="text-gray-500 text-[10px] font-semibold uppercase tracking-wider mb-2">Position Summary</p>
          {[
            ["Notional Size", `$${summary.notional.toLocaleString()}`],
            ["Margin Required", `$${summary.marginRequired.toFixed(2)}`],
            ["Est. Fee (0.05%)", `-$${summary.fee.toFixed(2)}`],
            ["Entry Price", orderType === "Market" ? `~$${markPrice.toLocaleString()}` : `$${limitPriceNum.toLocaleString()}`],
            ["Liq. Price", `$${summary.liqPrice.toFixed(2)}`],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between items-center text-xs">
              <span className="text-gray-400">{label}</span>
              <span className={`font-mono font-semibold ${label === "Liq. Price" ? "text-[#FF3D57]" : "text-white"}`}>
                {value}
              </span>
            </div>
          ))}
        </div>

        {/* Liquidation Price Visual */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-[10px] text-gray-500">
            <span>Entry ${execPrice.toFixed(2)}</span>
            <span className="text-[#FF3D57]">Liq ${summary.liqPrice.toFixed(2)}</span>
          </div>
          <div className="h-2 rounded-full bg-[rgba(255,255,255,0.08)] overflow-hidden">
            {isLong ? (
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.max(5, ((execPrice - summary.liqPrice) / execPrice) * 100 * 3)}%`,
                  background: "linear-gradient(to right, #FF3D57, #00FF87)",
                }}
              />
            ) : (
              <div
                className="h-full rounded-full ml-auto"
                style={{
                  width: `${Math.max(5, ((summary.liqPrice - execPrice) / execPrice) * 100 * 3)}%`,
                  background: "linear-gradient(to left, #FF3D57, #00FF87)",
                }}
              />
            )}
          </div>
          <p className="text-[10px] text-gray-600 text-center">
            {isLong
              ? `${(((execPrice - summary.liqPrice) / execPrice) * 100).toFixed(1)}% below entry`
              : `${(((summary.liqPrice - execPrice) / execPrice) * 100).toFixed(1)}% above entry`}
          </p>
        </div>

        {/* Place Order Button */}
        <motion.button
          onClick={() => collateralNum > 0 ? setShowConfirm(true) : null}
          whileHover={{ scale: collateralNum > 0 ? 1.02 : 1 }}
          whileTap={{ scale: collateralNum > 0 ? 0.98 : 1 }}
          disabled={collateralNum <= 0 || orderStatus === "pending"}
          className={`w-full py-3.5 rounded-xl font-bold text-sm transition-all shadow-lg ${
            collateralNum <= 0
              ? "bg-[rgba(255,255,255,0.05)] text-gray-500 cursor-not-allowed"
              : orderStatus === "pending"
              ? "bg-gray-600 text-gray-400 cursor-wait animate-pulse"
              : orderStatus === "success"
              ? "bg-[#00FF87] text-black"
              : isLong
              ? "bg-gradient-to-r from-[#00FF87] to-[#00c853] text-black shadow-[0_0_20px_rgba(0,255,135,0.3)]"
              : "bg-gradient-to-r from-[#FF3D57] to-[#cc0022] text-white shadow-[0_0_20px_rgba(255,61,87,0.3)]"
          }`}
        >
          {orderStatus === "pending"
            ? "Submitting..."
            : orderStatus === "success"
            ? "Order Placed!"
            : `Place ${side} ${orderType}`}
        </motion.button>

        {isWrongNetwork && (
          <p className="text-center text-[11px] text-[#FF3D57]">
            Wrong network. Switch to ARC Testnet.
          </p>
        )}
      </div>

      {/* Confirmation Modal */}
      <ConfirmModal
        open={showConfirm}
        onConfirm={handlePlaceOrder}
        onCancel={() => setShowConfirm(false)}
        side={side}
        asset={asset}
        orderType={orderType}
        collateral={collateralNum}
        leverage={leverage}
        summary={summary}
        limitPrice={limitPriceNum}
      />
    </div>
  );
}
