'use client';
import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useMarketStore, useNewsStore, useTradingStore, usePointsStore } from '../lib/store';
import { MarketData, OrderbookData, NewsSignal, PanicAlert, WSPriceUpdate } from '../types';
import { generateMarketData, generateOrderbook } from '../lib/mockData';
import { ASSETS, MOCK_BASE_PRICES } from '../lib/constants';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:3001';

let socket: Socket | null = null;

export function useWebSocket() {
  const hasConnected = useRef(false);
  const mockIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const { setMarket, setOrderbook, setConnected } = useMarketStore();
  const { addSignal, setPanicAlert, updateSentiment } = useNewsStore();
  const { addTrade } = useTradingStore();
  const { addFloatingPoints } = usePointsStore();

  useEffect(() => {
    if (hasConnected.current) return;
    hasConnected.current = true;

    // Try real WebSocket first
    try {
      socket = io(WS_URL, {
        transports: ['websocket', 'polling'],
        timeout: 5000,
        reconnectionAttempts: 3,
      });

      socket.on('connect', () => {
        setConnected(true);
        console.log('[WS] Connected to backend');
      });

      socket.on('disconnect', () => {
        setConnected(false);
        startMockMode();
      });

      socket.on('connect_error', () => {
        setConnected(false);
        startMockMode();
      });

      socket.on('price:update', (data: WSPriceUpdate) => {
        const market = useMarketStore.getState().markets.find((m) => m.asset === data.asset);
        if (market) {
          setMarket({ ...market, price: data.price, markPrice: data.markPrice, indexPrice: data.indexPrice });
        }
      });

      socket.on('orderbook:update', (data: OrderbookData) => {
        setOrderbook(data.asset, data);
      });

      socket.on('news:new_signal', (data: { signal: NewsSignal }) => {
        addSignal(data.signal);
        const color = data.signal.sentiment === 'bullish' ? '#00FF87' : '#FF3D57';
        toast.custom(
          () => (
            <div className="bg-[#1a1f2e] border border-[#2D7EFF33] rounded-lg p-3 text-sm text-white max-w-sm">
              <div className="font-bold" style={{ color }}>
                {data.signal.signal.replace('_', ' ').toUpperCase()} — {data.signal.affectedAssets.join(', ')}
              </div>
              <div className="text-gray-400 mt-1 text-xs truncate">{data.signal.headline}</div>
            </div>
          ),
          { duration: 5000 }
        );
      });

      socket.on('news:panic_alert', (data: PanicAlert) => {
        setPanicAlert(data);
        toast.error('PANIC ALERT: Multiple bearish signals detected!', { duration: 10000 });
      });

      socket.on('news:sentiment_update', (data: { asset: string; newScore: number }) => {
        updateSentiment(data.asset, data.newScore);
      });

      socket.on('points:earned', (data: { points: number; description: string }) => {
        addFloatingPoints(data.points);
        toast.success(`+${data.points} pts — ${data.description}`, { duration: 3000, icon: '⭐' });
      });

      // Timeout fallback to mock mode
      setTimeout(() => {
        if (!socket?.connected) startMockMode();
      }, 6000);
    } catch {
      startMockMode();
    }

    return () => {
      if (mockIntervalRef.current) clearInterval(mockIntervalRef.current);
      socket?.disconnect();
    };
  }, []);

  function startMockMode() {
    if (mockIntervalRef.current) return;
    console.log('[WS] Falling back to mock price data');

    // Initialize orderbooks
    ASSETS.forEach((asset) => {
      const { bids, asks } = generateOrderbook(asset);
      const spread = asks[0].price - bids[0].price;
      setOrderbook(asset, {
        asset,
        bids,
        asks,
        spread,
        spreadPct: (spread / bids[0].price) * 100,
        timestamp: Date.now(),
      });
    });

    // Live mock price updates every 2s
    mockIntervalRef.current = setInterval(() => {
      const markets = useMarketStore.getState().markets;
      markets.forEach((m) => {
        const volatility = 0.0015;
        const delta = (Math.random() - 0.5) * m.price * volatility;
        const newPrice = m.price + delta;
        setMarket({ ...m, price: newPrice, markPrice: newPrice * 1.0001, indexPrice: newPrice * 0.9999 });

        // Update orderbook
        const { bids, asks } = generateOrderbook(m.asset);
        const spread = asks[0].price - bids[0].price;
        setOrderbook(m.asset, { asset: m.asset, bids, asks, spread, spreadPct: (spread / bids[0].price) * 100, timestamp: Date.now() });
      });
    }, 2000);

    // Inject mock news signals occasionally
    const newsInterval = setInterval(() => {
      if (Math.random() > 0.7) {
        const { generateMockNewsSignals } = require('../lib/mockData');
        const [signal] = generateMockNewsSignals(1);
        addSignal(signal);
      }
    }, 15000);

    return () => {
      clearInterval(mockIntervalRef.current!);
      clearInterval(newsInterval);
    };
  }

  return { socket };
}

export function getSocket() {
  return socket;
}
