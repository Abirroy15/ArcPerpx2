'use client';
import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNewsStore } from '../../lib/store';
import { NewsSignal, Asset, Sentiment } from '../../types';
import { COLORS, ASSETS } from '../../lib/constants';
import { formatDistanceToNow } from 'date-fns';

function SignalBadge({ signal }: { signal: string }) {
  const config: Record<string, { color: string; bg: string; label: string }> = {
    strong_buy: { color: '#00FF87', bg: 'rgba(0,255,135,0.15)', label: 'STRONG BUY' },
    buy: { color: '#00CC66', bg: 'rgba(0,204,102,0.15)', label: 'BUY' },
    hold: { color: '#9CA3AF', bg: 'rgba(156,163,175,0.15)', label: 'HOLD' },
    sell: { color: '#FF7B6B', bg: 'rgba(255,123,107,0.15)', label: 'SELL' },
    strong_sell: { color: '#FF3D57', bg: 'rgba(255,61,87,0.15)', label: 'STRONG SELL' },
    neutral: { color: '#9CA3AF', bg: 'rgba(156,163,175,0.1)', label: 'NEUTRAL' },
  };
  const c = config[signal] ?? config.neutral;
  return (
    <motion.span
      animate={{ opacity: [0.7, 1, 0.7] }}
      transition={{ repeat: Infinity, duration: 2 }}
      className="px-2 py-0.5 rounded text-[10px] font-bold font-mono"
      style={{ color: c.color, background: c.bg }}
    >
      {c.label}
    </motion.span>
  );
}

function SentimentHeatmap() {
  const scores = useNewsStore((s) => s.sentimentScores);
  const assets = ['BTC', 'ETH', 'SOL', 'ARB', 'DeFi', 'Macro'];

  function scoreToColor(score: number): string {
    const norm = Math.max(-10, Math.min(10, score));
    if (norm > 3) return `rgba(0,255,135,${0.2 + (norm / 10) * 0.6})`;
    if (norm < -3) return `rgba(255,61,87,${0.2 + (-norm / 10) * 0.6})`;
    return 'rgba(156,163,175,0.1)';
  }

  return (
    <div className="p-3 border-b border-[rgba(255,255,255,0.06)]">
      <p className="text-[10px] text-gray-500 mb-2 font-mono">SENTIMENT HEATMAP</p>
      <div className="grid grid-cols-3 gap-1.5">
        {assets.map((a) => {
          const score = scores[a] ?? 0;
          return (
            <div
              key={a}
              className="rounded px-2 py-1.5 text-center"
              style={{ background: scoreToColor(score) }}
            >
              <div className="text-xs font-bold text-white">{a}</div>
              <div className="text-[10px] font-mono" style={{ color: score >= 0 ? COLORS.profit : COLORS.loss }}>
                {score >= 0 ? '+' : ''}{score.toFixed(1)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function NewsCard({ signal, onCreateStrategy }: { signal: NewsSignal; onCreateStrategy: (s: NewsSignal) => void }) {
  const isUrgent = signal.isUrgent;
  return (
    <motion.div
      initial={{ x: 50, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="p-3 border-b border-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.02)] transition-colors"
      style={isUrgent ? { borderLeft: '2px solid #2D7EFF' } : {}}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <span className="text-[10px] text-gray-500">{signal.source}</span>
        <div className="flex items-center gap-1">
          {isUrgent && (
            <span className="text-[9px] px-1 py-0.5 rounded bg-[rgba(45,126,255,0.2)] text-[#2D7EFF] font-mono">URGENT</span>
          )}
          <SignalBadge signal={signal.signal} />
        </div>
      </div>

      <p className="text-xs text-gray-200 leading-relaxed mb-2">{signal.headline}</p>

      {/* Claude reasoning */}
      <p className="text-[10px] text-gray-500 italic mb-2">{signal.reasoning}</p>

      {/* Confidence bar */}
      <div className="flex items-center gap-2 mb-2">
        <span className="text-[10px] text-gray-500 w-16">Confidence</span>
        <div className="flex-1 h-1 rounded-full bg-[rgba(255,255,255,0.1)]">
          <div
            className="h-1 rounded-full"
            style={{
              width: `${signal.confidence}%`,
              background: signal.confidence > 75 ? COLORS.profit : signal.confidence > 50 ? '#FFD700' : COLORS.loss,
            }}
          />
        </div>
        <span className="text-[10px] font-mono text-gray-400">{signal.confidence}%</span>
      </div>

      {/* Score + assets */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">
          {signal.affectedAssets.slice(0, 3).map((a) => (
            <span key={a} className="text-[10px] px-1.5 py-0.5 rounded bg-[rgba(45,126,255,0.1)] text-[#2D7EFF] font-mono">
              {a}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-gray-500">
            Score: <span className="text-white">{signal.score.toFixed(1)}</span>
          </span>
          <span className="text-[10px] text-gray-600">{formatDistanceToNow(new Date(signal.createdAt), { addSuffix: true })}</span>
        </div>
      </div>

      {/* Create strategy CTA */}
      <button
        onClick={() => onCreateStrategy(signal)}
        className="mt-2 w-full text-[10px] py-1 rounded border border-[rgba(45,126,255,0.3)] text-[#2D7EFF] hover:bg-[rgba(45,126,255,0.1)] transition-colors"
      >
        + Create strategy from this signal
      </button>
    </motion.div>
  );
}

export function NewsDrawer() {
  const { isNewsDrawerOpen, signals, filterSentiment, setFilterSentiment, filterAsset, setFilterAsset } = useNewsStore();

  const filtered = signals.filter((s) => {
    if (filterSentiment !== 'all' && s.sentiment !== filterSentiment) return false;
    if (filterAsset !== 'all' && !s.affectedAssets.includes(filterAsset as Asset)) return false;
    return true;
  });

  // Keyboard shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'n' || e.key === 'N') {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        useNewsStore.getState().toggleNewsDrawer();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  function handleCreateStrategy(signal: NewsSignal) {
    // Store signal in sessionStorage and navigate
    sessionStorage.setItem('prefillSignal', JSON.stringify(signal));
    window.location.href = '/strategies';
  }

  return (
    <AnimatePresence>
      {isNewsDrawerOpen && (
        <motion.div
          initial={{ x: 420 }}
          animate={{ x: 0 }}
          exit={{ x: 420 }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="fixed right-0 top-12 bottom-0 w-[420px] bg-[#0D1120] border-l border-[rgba(255,255,255,0.06)] z-40 flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="p-3 border-b border-[rgba(255,255,255,0.06)] flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">News Intelligence</h3>
            <span className="text-[10px] text-gray-500 font-mono">Press N to toggle</span>
          </div>

          {/* Heatmap */}
          <SentimentHeatmap />

          {/* Filters */}
          <div className="p-2 border-b border-[rgba(255,255,255,0.06)] flex gap-1 flex-wrap">
            {(['all', 'bullish', 'bearish', 'neutral'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilterSentiment(f)}
                className={`text-[10px] px-2 py-1 rounded transition-colors ${
                  filterSentiment === f ? 'bg-[rgba(45,126,255,0.2)] text-[#2D7EFF]' : 'text-gray-500 hover:text-gray-300'
                }`}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
            <div className="w-px bg-[rgba(255,255,255,0.1)] mx-1" />
            {(['all', ...ASSETS] as const).map((a) => (
              <button
                key={a}
                onClick={() => setFilterAsset(a)}
                className={`text-[10px] px-2 py-1 rounded transition-colors ${
                  filterAsset === a ? 'bg-[rgba(45,126,255,0.15)] text-[#2D7EFF]' : 'text-gray-500 hover:text-gray-300'
                }`}
              >
                {a === 'all' ? 'All' : a}
              </button>
            ))}
          </div>

          {/* News feed */}
          <div className="flex-1 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="flex items-center justify-center h-32 text-gray-600 text-sm">
                No signals yet...
              </div>
            ) : (
              filtered.map((signal) => (
                <NewsCard key={signal.id} signal={signal} onCreateStrategy={handleCreateStrategy} />
              ))
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
