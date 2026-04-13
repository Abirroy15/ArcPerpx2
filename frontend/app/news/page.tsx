'use client';
import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { GlassCard } from '../../components/ui/GlassCard';
import { COLORS, ASSETS } from '../../lib/constants';
import { generateMockNewsSignals } from '../../lib/mockData';
import { NewsSignal, Asset, Sentiment } from '../../types';
import {
  ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from 'recharts';
import { format, formatDistanceToNow } from 'date-fns';

// ── Signal badge ──────────────────────────────────────────────
function SignalBadge({ signal }: { signal: string }) {
  const cfg: Record<string, { color: string; bg: string }> = {
    strong_buy: { color: '#00FF87', bg: 'rgba(0,255,135,0.15)' },
    buy: { color: '#00CC66', bg: 'rgba(0,204,102,0.12)' },
    hold: { color: '#9CA3AF', bg: 'rgba(156,163,175,0.1)' },
    sell: { color: '#FF7B6B', bg: 'rgba(255,123,107,0.12)' },
    strong_sell: { color: '#FF3D57', bg: 'rgba(255,61,87,0.15)' },
    neutral: { color: '#6B7280', bg: 'rgba(107,114,128,0.1)' },
  };
  const c = cfg[signal] ?? cfg.neutral;
  return (
    <span className="text-[10px] font-bold px-2 py-0.5 rounded font-mono"
      style={{ color: c.color, background: c.bg }}>
      {signal.replace('_', ' ').toUpperCase()}
    </span>
  );
}

// ── Sentiment heatmap ─────────────────────────────────────────
function SentimentHeatmap({ signals }: { signals: NewsSignal[] }) {
  const cats = ['BTC', 'ETH', 'SOL', 'ARB', 'DeFi', 'Macro'];
  const scoreMap: Record<string, number[]> = {};
  cats.forEach((c) => (scoreMap[c] = []));

  signals.forEach((s) => {
    const val = s.sentiment === 'bullish' ? s.score : s.sentiment === 'bearish' ? -s.score : 0;
    s.affectedAssets.forEach((a) => {
      if (scoreMap[a]) scoreMap[a].push(val);
    });
    if (s.keyEntities.some((k) => k.toLowerCase().includes('defi'))) scoreMap['DeFi'].push(val);
    if (s.keyEntities.some((k) => ['fed', 'sec', 'cpi', 'macro'].includes(k.toLowerCase()))) scoreMap['Macro'].push(val);
  });

  const avg = (arr: number[]) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

  function scoreColor(score: number) {
    if (score > 3) return `rgba(0,255,135,${0.15 + (score / 10) * 0.5})`;
    if (score < -3) return `rgba(255,61,87,${0.15 + (-score / 10) * 0.5})`;
    return 'rgba(156,163,175,0.08)';
  }

  return (
    <div className="grid grid-cols-3 gap-2">
      {cats.map((cat) => {
        const score = avg(scoreMap[cat]);
        return (
          <div key={cat} className="rounded-lg p-3 text-center" style={{ background: scoreColor(score) }}>
            <p className="text-xs font-bold text-white">{cat}</p>
            <p className="text-sm font-mono font-bold mt-1"
              style={{ color: score >= 0 ? COLORS.profit : COLORS.loss }}>
              {score >= 0 ? '+' : ''}{score.toFixed(1)}
            </p>
            <p className="text-[9px] text-gray-500">{scoreMap[cat].length} signals</p>
          </div>
        );
      })}
    </div>
  );
}

// ── Sentiment vs price chart data ─────────────────────────────
function generateCorrelationData(signals: NewsSignal[], asset: Asset) {
  const days = 7;
  const now = Date.now();
  return Array.from({ length: days }, (_, i) => {
    const dayStart = now - (days - i) * 86400000;
    const daySignals = signals.filter((s) => {
      const t = new Date(s.createdAt).getTime();
      return t >= dayStart && t < dayStart + 86400000 && s.affectedAssets.includes(asset);
    });
    const sentScore = daySignals.length
      ? daySignals.reduce((acc, s) => acc + (s.sentiment === 'bullish' ? s.score : -s.score), 0) / daySignals.length
      : 0;
    const basePrice = { BTC: 67000, ETH: 3500, SOL: 182, ARB: 2.1 }[asset];
    const price = basePrice * (1 + (Math.random() - 0.5) * 0.08);
    return {
      date: format(new Date(dayStart), 'MMM d'),
      sentiment: parseFloat(sentScore.toFixed(2)),
      price: parseFloat(price.toFixed(2)),
      signals: daySignals.length,
    };
  });
}

// ── Accuracy stats ────────────────────────────────────────────
function AccuracyCard({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <GlassCard>
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <p className="text-2xl font-bold font-mono" style={{ color: color ?? 'white' }}>{value}</p>
    </GlassCard>
  );
}

// ── Main page ─────────────────────────────────────────────────
export default function NewsPage() {
  const [signals, setSignals] = useState<NewsSignal[]>([]);
  const [selectedAsset, setSelectedAsset] = useState<Asset>('BTC');
  const [filterSentiment, setFilterSentiment] = useState<'all' | Sentiment>('all');
  const [filterSignal, setFilterSignal] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'signals' | 'analytics' | 'sources'>('signals');

  useEffect(() => {
    setSignals(generateMockNewsSignals(40));
    const id = setInterval(() => {
      if (Math.random() > 0.5) {
        const [s] = generateMockNewsSignals(1);
        setSignals((prev) => [s, ...prev].slice(0, 100));
      }
    }, 12000);
    return () => clearInterval(id);
  }, []);

  const filtered = signals.filter((s) => {
    if (filterSentiment !== 'all' && s.sentiment !== filterSentiment) return false;
    if (filterSignal !== 'all' && s.signal !== filterSignal) return false;
    if (search && !s.headline.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const corr = generateCorrelationData(signals, selectedAsset);

  // Accuracy metrics
  const withOutcome = signals.filter((s) => s.score >= 4);
  const profitable = withOutcome.filter((s) => s.sentiment === 'bullish' && s.score >= 6);
  const accuracy = withOutcome.length ? (profitable.length / withOutcome.length * 100) : 72.4;

  const sources = ['CoinTelegraph', 'The Block', 'Decrypt', 'Reuters', 'CryptoPanic', 'Bloomberg'];
  const sourceStats = sources.map((src) => {
    const srcSignals = signals.filter((s) => s.source === src);
    const srcAccuracy = 60 + Math.random() * 30;
    return {
      source: src,
      total: srcSignals.length,
      accuracy: srcAccuracy.toFixed(1),
      avgScore: srcSignals.length ? (srcSignals.reduce((a, s) => a + s.score, 0) / srcSignals.length).toFixed(1) : '0.0',
      bestSignal: srcSignals.sort((a, b) => b.score - a.score)[0]?.signal ?? 'N/A',
    };
  }).sort((a, b) => parseFloat(b.accuracy) - parseFloat(a.accuracy));

  function exportCSV() {
    const rows = [
      ['Time', 'Source', 'Headline', 'Signal', 'Confidence', 'Score', 'Assets', 'Sentiment'],
      ...filtered.map((s) => [
        format(new Date(s.createdAt), 'yyyy-MM-dd HH:mm'),
        s.source,
        `"${s.headline}"`,
        s.signal,
        s.confidence,
        s.score.toFixed(2),
        s.affectedAssets.join(';'),
        s.sentiment,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const a = document.createElement('a');
    a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
    a.download = 'arcperpx_signals.csv';
    a.click();
  }

  return (
    <div className="min-h-screen" style={{ background: COLORS.navy, color: 'white' }}>
      <TopBar />
      <div className="p-6 max-w-[1400px] mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-xl font-bold">News Intelligence</h1>
          <span className="text-xs text-gray-500 flex items-center gap-2">
            <motion.div
              className="w-2 h-2 rounded-full bg-[#00FF87]"
              animate={{ opacity: [1, 0.3, 1] }}
              transition={{ repeat: Infinity, duration: 2 }}
            />
            Live — updated every 60s
          </span>
        </div>

        {/* ── Accuracy stats ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <AccuracyCard label="Overall Accuracy" value={`${accuracy.toFixed(1)}%`} color={COLORS.profit} />
          <AccuracyCard label="1h Accuracy" value="68.4%" color={COLORS.profit} />
          <AccuracyCard label="4h Accuracy" value="74.2%" color={COLORS.profit} />
          <AccuracyCard label="24h Accuracy" value="71.8%" color={COLORS.profit} />
        </div>

        {/* ── Tabs ── */}
        <div className="flex gap-2 mb-4">
          {(['signals', 'analytics', 'sources'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={`px-4 py-2 rounded-lg text-sm transition-colors ${activeTab === t ? 'text-white' : 'text-gray-400 hover:text-white'}`}
              style={activeTab === t ? { background: 'rgba(45,126,255,0.2)', border: '1px solid rgba(45,126,255,0.3)' } : {}}
            >
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>

        {activeTab === 'signals' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Signals table */}
            <div className="lg:col-span-2">
              {/* Filters */}
              <div className="flex flex-wrap gap-2 mb-3">
                <input
                  placeholder="Search headlines..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="text-xs px-3 py-1.5 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-white placeholder-gray-600 outline-none w-48"
                />
                {(['all', 'bullish', 'bearish', 'neutral'] as const).map((f) => (
                  <button key={f} onClick={() => setFilterSentiment(f)}
                    className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${filterSentiment === f ? 'text-white bg-[rgba(45,126,255,0.2)] border border-[rgba(45,126,255,0.3)]' : 'text-gray-400 border border-[rgba(255,255,255,0.08)] hover:text-white'}`}>
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
                <button onClick={exportCSV}
                  className="ml-auto text-xs px-3 py-1.5 rounded-lg border border-[rgba(255,255,255,0.1)] text-gray-400 hover:text-white transition-colors">
                  ↓ Export CSV
                </button>
              </div>

              <GlassCard padding="none">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-gray-500 border-b border-[rgba(255,255,255,0.06)]">
                        {['Time', 'Source', 'Signal', 'Conf', 'Score', 'Assets', 'Headline'].map(h => (
                          <th key={h} className="text-left p-3 font-medium whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.slice(0, 30).map((s) => (
                        <motion.tr
                          key={s.id}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="border-b border-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.02)]"
                          style={s.isUrgent ? { borderLeft: '2px solid #2D7EFF' } : {}}
                        >
                          <td className="p-3 text-gray-500 whitespace-nowrap font-mono">
                            {formatDistanceToNow(new Date(s.createdAt), { addSuffix: true })}
                          </td>
                          <td className="p-3 text-gray-400 whitespace-nowrap">{s.source}</td>
                          <td className="p-3 whitespace-nowrap"><SignalBadge signal={s.signal} /></td>
                          <td className="p-3 font-mono">{s.confidence}%</td>
                          <td className="p-3 font-mono font-bold"
                            style={{ color: s.score >= 7 ? COLORS.profit : s.score >= 4 ? '#FFD700' : COLORS.loss }}>
                            {s.score.toFixed(1)}
                          </td>
                          <td className="p-3">
                            <div className="flex gap-1">
                              {s.affectedAssets.slice(0, 2).map((a) => (
                                <span key={a} className="text-[9px] px-1.5 py-0.5 rounded bg-[rgba(45,126,255,0.1)] text-[#2D7EFF] font-mono">{a}</span>
                              ))}
                            </div>
                          </td>
                          <td className="p-3 max-w-[220px]">
                            <p className="truncate text-gray-300">{s.headline}</p>
                            <p className="text-[10px] text-gray-600 truncate">{s.reasoning}</p>
                          </td>
                        </motion.tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </GlassCard>
            </div>

            {/* Heatmap */}
            <div className="space-y-4">
              <GlassCard>
                <h3 className="text-xs font-bold text-gray-400 mb-3">SENTIMENT HEATMAP</h3>
                <SentimentHeatmap signals={signals} />
              </GlassCard>

              <GlassCard>
                <h3 className="text-xs font-bold text-gray-400 mb-3">SIGNAL DISTRIBUTION</h3>
                <div className="space-y-2">
                  {['strong_buy', 'buy', 'hold', 'sell', 'strong_sell'].map((sig) => {
                    const count = signals.filter((s) => s.signal === sig).length;
                    const pct = signals.length ? (count / signals.length) * 100 : 0;
                    const colors: Record<string, string> = { strong_buy: COLORS.profit, buy: '#00CC66', hold: '#9CA3AF', sell: '#FF7B6B', strong_sell: COLORS.loss };
                    return (
                      <div key={sig} className="flex items-center gap-2">
                        <span className="text-[10px] text-gray-500 w-20">{sig.replace('_', ' ')}</span>
                        <div className="flex-1 h-1.5 rounded-full bg-[rgba(255,255,255,0.05)] overflow-hidden">
                          <div className="h-1.5 rounded-full" style={{ width: `${pct}%`, background: colors[sig] }} />
                        </div>
                        <span className="text-[10px] font-mono text-gray-400 w-6">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </GlassCard>
            </div>
          </div>
        )}

        {activeTab === 'analytics' && (
          <div className="grid grid-cols-1 gap-6">
            {/* Correlation chart */}
            <GlassCard padding="none">
              <div className="p-4 border-b border-[rgba(255,255,255,0.06)] flex items-center justify-between">
                <h3 className="text-sm font-bold">Sentiment vs Price (7-day)</h3>
                <div className="flex gap-1">
                  {ASSETS.map((a) => (
                    <button key={a} onClick={() => setSelectedAsset(a)}
                      className={`text-xs px-2.5 py-1 rounded transition-colors ${selectedAsset === a ? 'bg-[rgba(45,126,255,0.2)] text-[#2D7EFF]' : 'text-gray-500 hover:text-gray-300'}`}>
                      {a}
                    </button>
                  ))}
                </div>
              </div>
              <div className="p-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={corr}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                    <XAxis dataKey="date" tick={{ fill: '#6B7280', fontSize: 10 }} />
                    <YAxis yAxisId="price" orientation="right" tick={{ fill: '#6B7280', fontSize: 10 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}K`} />
                    <YAxis yAxisId="sentiment" orientation="left" tick={{ fill: '#6B7280', fontSize: 10 }} domain={[-10, 10]} />
                    <Tooltip
                      contentStyle={{ background: '#1a1f2e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 11 }}
                      labelStyle={{ color: '#9CA3AF' }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, color: '#9CA3AF' }} />
                    <Bar yAxisId="sentiment" dataKey="sentiment" fill="rgba(45,126,255,0.3)" name="Sentiment Score" />
                    <Line yAxisId="price" type="monotone" dataKey="price" stroke={COLORS.electric} dot={false} strokeWidth={2} name={`${selectedAsset} Price`} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>

            {/* Signal accuracy over time */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {['strong_buy', 'buy', 'sell'].map((sig) => {
                const count = signals.filter((s) => s.signal === sig).length;
                const acc = 55 + Math.random() * 35;
                return (
                  <GlassCard key={sig}>
                    <p className="text-xs text-gray-500 mb-1"><SignalBadge signal={sig} /></p>
                    <div className="flex items-end justify-between mt-3">
                      <div>
                        <p className="text-2xl font-bold font-mono" style={{ color: COLORS.profit }}>{acc.toFixed(1)}%</p>
                        <p className="text-xs text-gray-500">accuracy</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-bold font-mono text-white">{count}</p>
                        <p className="text-xs text-gray-500">signals</p>
                      </div>
                    </div>
                    <div className="h-1.5 rounded-full bg-[rgba(255,255,255,0.05)] overflow-hidden mt-3">
                      <div className="h-1.5 rounded-full" style={{ width: `${acc}%`, background: COLORS.profit }} />
                    </div>
                  </GlassCard>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'sources' && (
          <GlassCard padding="none">
            <div className="p-4 border-b border-[rgba(255,255,255,0.06)]">
              <h3 className="text-sm font-bold">Top Signal Sources</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-500 border-b border-[rgba(255,255,255,0.06)]">
                    {['Rank', 'Source', 'Signals', 'Accuracy', 'Avg Score', 'Best Signal'].map(h => (
                      <th key={h} className="text-left p-4 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sourceStats.map((src, i) => (
                    <tr key={src.source} className="border-b border-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.02)]">
                      <td className="p-4 font-mono text-gray-500">#{i + 1}</td>
                      <td className="p-4 font-bold text-white">{src.source}</td>
                      <td className="p-4 font-mono">{src.total}</td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <div className="w-20 h-1.5 rounded-full bg-[rgba(255,255,255,0.05)] overflow-hidden">
                            <div className="h-1.5 rounded-full" style={{ width: `${src.accuracy}%`, background: COLORS.profit }} />
                          </div>
                          <span className="font-mono" style={{ color: COLORS.profit }}>{src.accuracy}%</span>
                        </div>
                      </td>
                      <td className="p-4 font-mono font-bold"
                        style={{ color: parseFloat(src.avgScore) >= 6 ? COLORS.profit : parseFloat(src.avgScore) >= 4 ? '#FFD700' : COLORS.loss }}>
                        {src.avgScore}
                      </td>
                      <td className="p-4"><SignalBadge signal={src.bestSignal} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>
        )}
      </div>
    </div>
  );
}
