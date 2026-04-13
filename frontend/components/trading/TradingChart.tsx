"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";

// ─── Types ───────────────────────────────────────────────────────────────────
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

interface TradingChartProps {
  asset: string;
  timeframe: string;
  positions: Position[];
}

interface CandleData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface PriceData {
  markPrice: number;
  indexPrice: number;
}

// ─── Mock data generators ─────────────────────────────────────────────────────
const BASE_PRICES: Record<string, number> = {
  "BTC-PERP": 67423.5,
  "ETH-PERP": 3521.75,
  "SOL-PERP": 182.34,
  "ARB-PERP": 2.134,
};

function generateCandles(asset: string, timeframe: string, count: number): CandleData[] {
  const base = BASE_PRICES[asset] || 100;
  const tfMs: Record<string, number> = {
    "1m": 60_000, "5m": 300_000, "15m": 900_000,
    "1h": 3_600_000, "4h": 14_400_000, "1D": 86_400_000,
  };
  const intervalMs = tfMs[timeframe] || 3_600_000;
  const now = Date.now();
  const candles: CandleData[] = [];
  let price = base * 0.92;

  for (let i = count; i >= 0; i--) {
    const t = now - i * intervalMs;
    const volatility = base * 0.008;
    const trend = (Math.random() - 0.48) * volatility;
    const open = price;
    const close = open + trend + (Math.random() - 0.5) * volatility;
    const high = Math.max(open, close) + Math.random() * volatility * 0.5;
    const low = Math.min(open, close) - Math.random() * volatility * 0.5;
    const volume = base * (0.5 + Math.random() * 1.5) * 10;
    price = close;
    candles.push({
      time: Math.floor(t / 1000),
      open: parseFloat(open.toFixed(2)),
      high: parseFloat(high.toFixed(2)),
      low: parseFloat(low.toFixed(2)),
      close: parseFloat(close.toFixed(2)),
      volume: parseFloat(volume.toFixed(2)),
    });
  }

  // Ensure last close is near current price
  if (candles.length > 0) {
    const last = candles[candles.length - 1];
    const scaleFactor = base / last.close;
    return candles.map((c) => ({
      ...c,
      open: parseFloat((c.open * scaleFactor).toFixed(2)),
      high: parseFloat((c.high * scaleFactor).toFixed(2)),
      low: parseFloat((c.low * scaleFactor).toFixed(2)),
      close: parseFloat((c.close * scaleFactor).toFixed(2)),
    }));
  }
  return candles;
}

// ─── SVG-based lightweight chart renderer ────────────────────────────────────
// We implement a simple canvas-based renderer since lightweight-charts requires browser APIs
function CanvasChart({
  candles,
  markPrice,
  indexPrice,
  liqPrice,
  asset,
}: {
  candles: CandleData[];
  markPrice: number;
  indexPrice: number;
  liqPrice: number | null;
  asset: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const animFrameRef = useRef<number>(0);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || candles.length === 0) return;

    const dpr = window.devicePixelRatio || 1;
    const width = container.clientWidth;
    const height = container.clientHeight;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = "#0A0E1A";
    ctx.fillRect(0, 0, width, height);

    const padding = { top: 20, right: 80, bottom: 60, left: 10 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    const visibleCandles = candles.slice(-120);
    const prices = visibleCandles.flatMap((c) => [c.high, c.low]);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const priceRange = maxPrice - minPrice || 1;
    const paddedMin = minPrice - priceRange * 0.05;
    const paddedMax = maxPrice + priceRange * 0.05;
    const paddedRange = paddedMax - paddedMin;

    const toY = (price: number) => padding.top + ((paddedMax - price) / paddedRange) * chartH;
    const candleW = Math.max(1, (chartW / visibleCandles.length) * 0.7);

    // Grid lines
    ctx.strokeStyle = "rgba(45,126,255,0.08)";
    ctx.lineWidth = 1;
    const gridLevels = 6;
    for (let i = 0; i <= gridLevels; i++) {
      const price = paddedMin + (paddedRange * i) / gridLevels;
      const y = toY(price);
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();

      // Price labels
      ctx.fillStyle = "rgba(156,163,175,0.7)";
      ctx.font = `10px JetBrains Mono, monospace`;
      ctx.textAlign = "left";
      const label = price >= 1000 ? `$${(price / 1000).toFixed(1)}k` : `$${price.toFixed(3)}`;
      ctx.fillText(label, width - padding.right + 6, y + 3);
    }

    // Volume bars
    const maxVol = Math.max(...visibleCandles.map((c) => c.volume));
    visibleCandles.forEach((c, i) => {
      const x = padding.left + (i / visibleCandles.length) * chartW;
      const volH = (c.volume / maxVol) * 40;
      ctx.fillStyle = c.close >= c.open ? "rgba(0,255,135,0.15)" : "rgba(255,61,87,0.15)";
      ctx.fillRect(x - candleW / 2, height - padding.bottom - volH, candleW, volH);
    });

    // Candlesticks
    visibleCandles.forEach((c, i) => {
      const x = padding.left + ((i + 0.5) / visibleCandles.length) * chartW;
      const isGreen = c.close >= c.open;
      const color = isGreen ? "#00FF87" : "#FF3D57";

      // Wick
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, toY(c.high));
      ctx.lineTo(x, toY(c.low));
      ctx.stroke();

      // Body
      const bodyTop = toY(Math.max(c.open, c.close));
      const bodyBot = toY(Math.min(c.open, c.close));
      const bodyH = Math.max(1, bodyBot - bodyTop);

      ctx.fillStyle = isGreen ? "rgba(0,255,135,0.85)" : "rgba(255,61,87,0.85)";
      ctx.fillRect(x - candleW / 2, bodyTop, candleW, bodyH);
    });

    // Price line helper
    const drawPriceLine = (price: number, color: string, label: string, dashed: boolean = false) => {
      const y = toY(price);
      if (y < padding.top || y > height - padding.bottom) return;

      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      if (dashed) {
        ctx.setLineDash([6, 4]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Label background
      ctx.fillStyle = color;
      ctx.fillRect(width - padding.right + 2, y - 9, padding.right - 4, 18);
      ctx.fillStyle = "#0A0E1A";
      ctx.font = `bold 9px JetBrains Mono, monospace`;
      ctx.textAlign = "left";
      const priceStr = price >= 1000 ? price.toFixed(0) : price.toFixed(4);
      ctx.fillText(priceStr, width - padding.right + 4, y + 3);

      // Label text on chart
      ctx.fillStyle = color;
      ctx.font = `9px Inter, sans-serif`;
      ctx.fillText(label, padding.left + 4, y - 4);
    };

    // Draw price lines
    drawPriceLine(markPrice, "#FF9800", "Mark");
    drawPriceLine(indexPrice, "#2D7EFF", "Index");
    if (liqPrice) {
      drawPriceLine(liqPrice, "#FF3D57", "Liq", true);
    }

    // Current price indicator (right edge)
    const lastClose = visibleCandles[visibleCandles.length - 1]?.close || markPrice;
    const priceY = toY(lastClose);
    ctx.fillStyle = lastClose >= (visibleCandles[visibleCandles.length - 2]?.close || lastClose) ? "#00FF87" : "#FF3D57";
    ctx.font = `bold 10px JetBrains Mono, monospace`;
    ctx.textAlign = "left";
    ctx.fillText(`$${lastClose.toLocaleString()}`, padding.left + 4, priceY - 6);

    // Time axis
    ctx.fillStyle = "rgba(156,163,175,0.5)";
    ctx.font = `9px JetBrains Mono, monospace`;
    ctx.textAlign = "center";
    const timeStep = Math.max(1, Math.floor(visibleCandles.length / 8));
    visibleCandles.forEach((c, i) => {
      if (i % timeStep !== 0) return;
      const x = padding.left + ((i + 0.5) / visibleCandles.length) * chartW;
      const d = new Date(c.time * 1000);
      const label = `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;
      ctx.fillText(label, x, height - padding.bottom + 14);
    });

    // Watermark
    ctx.fillStyle = "rgba(45,126,255,0.04)";
    ctx.font = `bold 48px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(asset.replace("-PERP", ""), width / 2, height / 2 + 16);

  }, [candles, markPrice, indexPrice, liqPrice, asset]);

  useEffect(() => {
    draw();
    const observer = new ResizeObserver(() => draw());
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [draw]);

  // Live price ticks
  useEffect(() => {
    const interval = setInterval(() => {
      animFrameRef.current = requestAnimationFrame(draw);
    }, 2000);
    return () => {
      clearInterval(interval);
      cancelAnimationFrame(animFrameRef.current);
    };
  }, [draw]);

  return (
    <div ref={containerRef} className="w-full h-full relative">
      <canvas ref={canvasRef} className="w-full h-full" />
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function TradingChart({ asset, timeframe, positions }: TradingChartProps) {
  const [candles, setCandles] = useState<CandleData[]>([]);
  const [priceData, setPriceData] = useState<PriceData>({
    markPrice: BASE_PRICES[asset] || 100,
    indexPrice: (BASE_PRICES[asset] || 100) * 0.9997,
  });
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const liqPrice = positions.find((p) => p.asset === asset)?.liqPrice || null;

  // Generate initial candles
  useEffect(() => {
    setCandles(generateCandles(asset, timeframe, 200));
    setPriceData({
      markPrice: BASE_PRICES[asset] || 100,
      indexPrice: (BASE_PRICES[asset] || 100) * 0.9997,
    });
  }, [asset, timeframe]);

  // WebSocket connection attempt
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout>;

    const connect = () => {
      try {
        ws = new WebSocket("ws://localhost:3001");
        wsRef.current = ws;

        ws.onopen = () => {
          setConnected(true);
          ws?.send(JSON.stringify({ type: "subscribe", channel: `candles:${asset}:${timeframe}` }));
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === "candle") {
              setCandles((prev) => {
                const updated = [...prev];
                const idx = updated.findIndex((c) => c.time === data.candle.time);
                if (idx >= 0) { updated[idx] = data.candle; } else { updated.push(data.candle); }
                return updated.slice(-500);
              });
            }
            if (data.type === "price") {
              setPriceData({ markPrice: data.markPrice, indexPrice: data.indexPrice });
            }
          } catch { /* ignore */ }
        };

        ws.onclose = () => {
          setConnected(false);
          reconnectTimeout = setTimeout(connect, 5000);
        };

        ws.onerror = () => {
          setConnected(false);
          ws?.close();
        };
      } catch {
        setConnected(false);
      }
    };

    connect();
    return () => {
      clearTimeout(reconnectTimeout);
      ws?.close();
    };
  }, [asset, timeframe]);

  // Simulate live price updates when not connected
  useEffect(() => {
    if (connected) return;
    const interval = setInterval(() => {
      setPriceData((prev) => {
        const drift = (Math.random() - 0.5) * prev.markPrice * 0.0008;
        const newMark = prev.markPrice + drift;
        return {
          markPrice: parseFloat(newMark.toFixed(2)),
          indexPrice: parseFloat((newMark * 0.9997).toFixed(2)),
        };
      });

      // Extend last candle
      setCandles((prev) => {
        if (prev.length === 0) return prev;
        const updated = [...prev];
        const last = { ...updated[updated.length - 1] };
        const drift = (Math.random() - 0.5) * last.close * 0.002;
        const newClose = last.close + drift;
        last.close = parseFloat(newClose.toFixed(2));
        last.high = Math.max(last.high, last.close);
        last.low = Math.min(last.low, last.close);
        updated[updated.length - 1] = last;
        return updated;
      });
    }, 2500);
    return () => clearInterval(interval);
  }, [connected]);

  return (
    <div className="w-full h-full flex flex-col bg-[#0A0E1A] relative">
      {/* Connection status */}
      <div className="absolute top-2 left-3 z-10 flex items-center gap-1.5">
        <div className={`w-1.5 h-1.5 rounded-full ${connected ? "bg-[#00FF87] animate-pulse" : "bg-gray-600"}`} />
        <span className="text-[9px] text-gray-600 font-mono">
          {connected ? "LIVE" : "MOCK"}
        </span>
      </div>

      {/* Price info overlay */}
      <div className="absolute top-2 right-4 z-10 flex items-center gap-4 text-[10px] font-mono">
        <span>
          <span className="text-gray-500">Mark </span>
          <span className="text-[#FF9800] font-semibold">${priceData.markPrice.toLocaleString()}</span>
        </span>
        <span>
          <span className="text-gray-500">Index </span>
          <span className="text-[#2D7EFF] font-semibold">${priceData.indexPrice.toLocaleString()}</span>
        </span>
        {liqPrice && (
          <span>
            <span className="text-gray-500">Liq </span>
            <span className="text-[#FF3D57] font-semibold">${liqPrice.toLocaleString()}</span>
          </span>
        )}
      </div>

      {/* Chart */}
      <div className="flex-1 overflow-hidden">
        <CanvasChart
          candles={candles}
          markPrice={priceData.markPrice}
          indexPrice={priceData.indexPrice}
          liqPrice={liqPrice}
          asset={asset}
        />
      </div>
    </div>
  );
}
