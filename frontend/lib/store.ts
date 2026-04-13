'use client';
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import {
  Asset, MarketData, OrderbookData, Position, Order, Trade,
  NewsSignal, PanicAlert, Strategy, UserStats, Timeframe
} from '../types';
import { generateMarketData } from './mockData';

// ── Market Store ──────────────────────────────────────────────

interface MarketStore {
  selectedAsset: Asset;
  setSelectedAsset: (a: Asset) => void;
  markets: MarketData[];
  setMarket: (data: MarketData) => void;
  orderbooks: Record<Asset, OrderbookData | null>;
  setOrderbook: (asset: Asset, ob: OrderbookData) => void;
  timeframe: Timeframe;
  setTimeframe: (t: Timeframe) => void;
  isConnected: boolean;
  setConnected: (v: boolean) => void;
}

export const useMarketStore = create<MarketStore>()(
  subscribeWithSelector((set) => ({
    selectedAsset: 'BTC',
    setSelectedAsset: (selectedAsset) => set({ selectedAsset }),
    markets: generateMarketData(),
    setMarket: (data) =>
      set((state) => ({
        markets: state.markets.map((m) => (m.asset === data.asset ? data : m)),
      })),
    orderbooks: { BTC: null, ETH: null, SOL: null, ARB: null },
    setOrderbook: (asset, ob) =>
      set((state) => ({ orderbooks: { ...state.orderbooks, [asset]: ob } })),
    timeframe: '1h',
    setTimeframe: (timeframe) => set({ timeframe }),
    isConnected: false,
    setConnected: (isConnected) => set({ isConnected }),
  }))
);

// ── Positions & Orders Store ──────────────────────────────────

interface TradingStore {
  positions: Position[];
  setPositions: (p: Position[]) => void;
  orders: Order[];
  setOrders: (o: Order[]) => void;
  tradeHistory: Trade[];
  addTrade: (t: Trade) => void;
  isSubmitting: boolean;
  setSubmitting: (v: boolean) => void;
  showConfirmModal: boolean;
  setShowConfirmModal: (v: boolean) => void;
  pendingOrder: Partial<{
    asset: Asset;
    side: 'Long' | 'Short';
    size: number;
    leverage: number;
    collateral: number;
    orderType: string;
    limitPrice: number;
  }> | null;
  setPendingOrder: (o: TradingStore['pendingOrder']) => void;
}

export const useTradingStore = create<TradingStore>((set) => ({
  positions: [],
  setPositions: (positions) => set({ positions }),
  orders: [],
  setOrders: (orders) => set({ orders }),
  tradeHistory: [],
  addTrade: (t) => set((state) => ({ tradeHistory: [t, ...state.tradeHistory].slice(0, 200) })),
  isSubmitting: false,
  setSubmitting: (isSubmitting) => set({ isSubmitting }),
  showConfirmModal: false,
  setShowConfirmModal: (showConfirmModal) => set({ showConfirmModal }),
  pendingOrder: null,
  setPendingOrder: (pendingOrder) => set({ pendingOrder }),
}));

// ── News Store ────────────────────────────────────────────────

interface NewsStore {
  signals: NewsSignal[];
  addSignal: (s: NewsSignal) => void;
  panicAlert: PanicAlert | null;
  setPanicAlert: (a: PanicAlert | null) => void;
  isNewsDrawerOpen: boolean;
  toggleNewsDrawer: () => void;
  sentimentScores: Record<string, number>;
  updateSentiment: (asset: string, score: number) => void;
  filterSentiment: 'all' | 'bullish' | 'bearish' | 'neutral';
  setFilterSentiment: (f: NewsStore['filterSentiment']) => void;
  filterAsset: Asset | 'all';
  setFilterAsset: (a: Asset | 'all') => void;
}

export const useNewsStore = create<NewsStore>((set) => ({
  signals: [],
  addSignal: (s) => set((state) => ({ signals: [s, ...state.signals].slice(0, 200) })),
  panicAlert: null,
  setPanicAlert: (panicAlert) => set({ panicAlert }),
  isNewsDrawerOpen: false,
  toggleNewsDrawer: () => set((state) => ({ isNewsDrawerOpen: !state.isNewsDrawerOpen })),
  sentimentScores: { BTC: 0, ETH: 0, SOL: 0, ARB: 0, DeFi: 0, Macro: 0 },
  updateSentiment: (asset, score) =>
    set((state) => ({ sentimentScores: { ...state.sentimentScores, [asset]: score } })),
  filterSentiment: 'all',
  setFilterSentiment: (filterSentiment) => set({ filterSentiment }),
  filterAsset: 'all',
  setFilterAsset: (filterAsset) => set({ filterAsset }),
}));

// ── Strategies Store ──────────────────────────────────────────

interface StrategyStore {
  strategies: Strategy[];
  setStrategies: (s: Strategy[]) => void;
  addStrategy: (s: Strategy) => void;
  updateStrategy: (id: string, update: Partial<Strategy>) => void;
  removeStrategy: (id: string) => void;
  editingStrategy: Strategy | null;
  setEditingStrategy: (s: Strategy | null) => void;
}

export const useStrategyStore = create<StrategyStore>((set) => ({
  strategies: [],
  setStrategies: (strategies) => set({ strategies }),
  addStrategy: (s) => set((state) => ({ strategies: [s, ...state.strategies] })),
  updateStrategy: (id, update) =>
    set((state) => ({
      strategies: state.strategies.map((s) => (s.id === id ? { ...s, ...update } : s)),
    })),
  removeStrategy: (id) =>
    set((state) => ({ strategies: state.strategies.filter((s) => s.id !== id) })),
  editingStrategy: null,
  setEditingStrategy: (editingStrategy) => set({ editingStrategy }),
}));

// ── Points Store ──────────────────────────────────────────────

interface PointsStore {
  userStats: UserStats | null;
  setUserStats: (s: UserStats) => void;
  floatingPoints: { id: string; value: number; x: number; y: number }[];
  addFloatingPoints: (value: number, x?: number, y?: number) => void;
  removeFloatingPoints: (id: string) => void;
}

export const usePointsStore = create<PointsStore>((set) => ({
  userStats: null,
  setUserStats: (userStats) => set({ userStats }),
  floatingPoints: [],
  addFloatingPoints: (value, x = Math.random() * 200 + 100, y = Math.random() * 100 + 200) => {
    const id = `fp-${Date.now()}-${Math.random()}`;
    set((state) => ({
      floatingPoints: [...state.floatingPoints, { id, value, x, y }],
    }));
    setTimeout(() => {
      set((state) => ({
        floatingPoints: state.floatingPoints.filter((p) => p.id !== id),
      }));
    }, 2000);
  },
  removeFloatingPoints: (id) =>
    set((state) => ({
      floatingPoints: state.floatingPoints.filter((p) => p.id !== id),
    })),
}));

// ── UI Store ──────────────────────────────────────────────────

interface UIStore {
  isGuestMode: boolean;
  setGuestMode: (v: boolean) => void;
  showOnboarding: boolean;
  setShowOnboarding: (v: boolean) => void;
  onboardingStep: number;
  setOnboardingStep: (n: number) => void;
  activePositionsTab: 'positions' | 'orders' | 'trades' | 'funding';
  setActivePositionsTab: (t: UIStore['activePositionsTab']) => void;
  showNetworkBanner: boolean;
  setShowNetworkBanner: (v: boolean) => void;
}

export const useUIStore = create<UIStore>((set) => ({
  isGuestMode: true,
  setGuestMode: (isGuestMode) => set({ isGuestMode }),
  showOnboarding: false,
  setShowOnboarding: (showOnboarding) => set({ showOnboarding }),
  onboardingStep: 0,
  setOnboardingStep: (onboardingStep) => set({ onboardingStep }),
  activePositionsTab: 'positions',
  setActivePositionsTab: (activePositionsTab) => set({ activePositionsTab }),
  showNetworkBanner: false,
  setShowNetworkBanner: (showNetworkBanner) => set({ showNetworkBanner }),
}));
