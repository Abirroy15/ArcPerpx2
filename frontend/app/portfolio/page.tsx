'use client';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { GlassCard } from '../../components/ui/GlassCard';
import { COLORS, ASSETS } from '../../lib/constants';
import { generateMockTrades, generateMockPosition, generateMockNewsSignals } from '../../lib/mockData';
import { Trade, Position } from '../../types';
import {
  LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts';
import { format } from 'date-fns';

// Generate portfolio equity curve
function generateEquityCurve() {
  const points = [];
  let equity = 10000;
  const now = Date.now();
  for (let i = 30; i >= 0; i--) {
    equity *= 1 + (Math.random() - 0.42) * 0.04;
    points.push({
      date: format(new Date(now - i * 86400000), 'MMM d'),
      equity: Math.round(equity),
      pnl: Math.round(equity - 10000),
    });
  }
  return points;
}

function StatCard({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <GlassCard>
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <p className="text-2xl font-bold font-mono" style={{ color: color ?? 'white' }}>{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
    </GlassCard>
  );
}

export default function PortfolioPage() {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [equityCurve] = useState(generateEquityCurve);
  const [activeTab, setActiveTab] = useState<'overview' | 'history' | 'analytics'>('overview');

  useEffect(() => {
    setTrades(generateMockTrades(30));
    setPositions([generateMockPosition('BTC'), generateMockPosition('ETH')]);
  }, []);

  const totalPnl = trades.reduce((acc, t) => acc + (t.pnl ?? 0), 0);
  const winRate = trades.filter((t) => (t.pnl ?? 0) > 0).length / Math.max(trades.length, 1);
  const totalFees = trades.reduce((acc, t) => acc + t.fees, 0);
  const totalVolume = trades.reduce((acc, t) => acc + t.size * (t.entryPrice ?? 0), 0);

  const assetBreakdown = ASSETS.map((asset) => ({
    name: asset,
    value: trades.filter((t) => t.asset === asset).reduce((acc, t) => acc + Math.abs(t.pnl ?? 0), 0),
  }));

  const PIE_COLORS = [COLORS.electric, COLORS.profit, '#FFD700', COLORS.loss];

  return (
    <div className="min-h-screen" style={{ background: COLORS.navy, color: 'white' }}>
      <TopBar />

      <div className="p-6 max-w-[1400px] mx-auto">
        <h1 className="text-xl font-bold mb-6">Portfolio Analytics</h1>

        {/* Stats Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <StatCard label="Total PnL" value={`${totalPnl >= 0 ? '+' : ''}$${totalPnl.toFixed(2)}`} color={totalPnl >= 0 ? COLORS.profit : COLORS.loss} sub="All time" />
          <StatCard label="Win Rate" value={`${(winRate * 100).toFixed(1)}%`} color={winRate > 0.5 ? COLORS.profit : COLORS.loss} sub={`${trades.filter((t) => (t.pnl ?? 0) > 0).length}/${trades.length} trades`} />
          <StatCard label="Total Volume" value={`$${(totalVolume / 1000).toFixed(1)}K`} sub="30 days" />
          <StatCard label="Fees Paid" value={`$${totalFees.toFixed(2)}`} color={COLORS.loss} sub="All time" />
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-4">
          {(['overview', 'history', 'analytics'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-lg text-sm transition-colors ${activeTab === tab ? 'text-white' : 'text-gray-400 hover:text-white'}`}
              style={activeTab === tab ? { background: 'rgba(45,126,255,0.2)', border: '1px solid rgba(45,126,255,0.3)' } : {}}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Equity Curve */}
            <GlassCard className="lg:col-span-2" padding="none">
              <div className="p-4 border-b border-[rgba(255,255,255,0.06)]">
                <p className="text-sm font-bold">Equity Curve</p>
              </div>
              <div className="p-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={equityCurve}>
                    <defs>
                      <linearGradient id="equityGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={COLORS.electric} stopOpacity={0.3} />
                        <stop offset="95%" stopColor={COLORS.electric} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                    <XAxis dataKey="date" tick={{ fill: '#6B7280', fontSize: 10 }} />
                    <YAxis tick={{ fill: '#6B7280', fontSize: 10 }} tickFormatter={(v) => `$${v.toLocaleString()}`} />
                    <Tooltip
                      contentStyle={{ background: '#1a1f2e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
                      labelStyle={{ color: '#9CA3AF' }}
                      itemStyle={{ color: COLORS.electric }}
                      formatter={(v: number) => [`$${v.toLocaleString()}`, 'Equity']}
                    />
                    <Area type="monotone" dataKey="equity" stroke={COLORS.electric} fill="url(#equityGrad)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>

            {/* Asset Breakdown */}
            <GlassCard padding="none">
              <div className="p-4 border-b border-[rgba(255,255,255,0.06)]">
                <p className="text-sm font-bold">Asset Breakdown</p>
              </div>
              <div className="p-4 h-64 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={assetBreakdown} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" label={({ name }) => name}>
                      {assetBreakdown.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => [`$${v.toFixed(2)}`, 'Volume']} contentStyle={{ background: '#1a1f2e', border: '1px solid rgba(255,255,255,0.1)' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>

            {/* Open Positions */}
            <GlassCard className="lg:col-span-3" padding="none">
              <div className="p-4 border-b border-[rgba(255,255,255,0.06)]">
                <p className="text-sm font-bold">Open Positions</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-gray-500 border-b border-[rgba(255,255,255,0.06)]">
                      {['Asset', 'Side', 'Size', 'Entry', 'Mark', 'Unrealized PnL', 'Liq Price', 'Leverage'].map(h => (
                        <th key={h} className="text-left p-3 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {positions.map((p) => (
                      <tr key={p.id} className="border-b border-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.02)]">
                        <td className="p-3 font-bold">{p.asset}-PERP</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold" style={{ background: p.side === 'Long' ? 'rgba(0,255,135,0.15)' : 'rgba(255,61,87,0.15)', color: p.side === 'Long' ? COLORS.profit : COLORS.loss }}>
                            {p.side.toUpperCase()}
                          </span>
                        </td>
                        <td className="p-3 font-mono">{p.size}</td>
                        <td className="p-3 font-mono">${p.entryPrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                        <td className="p-3 font-mono">${p.markPrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                        <td className="p-3 font-mono font-bold" style={{ color: p.unrealizedPnl >= 0 ? COLORS.profit : COLORS.loss }}>
                          {p.unrealizedPnl >= 0 ? '+' : ''}${p.unrealizedPnl.toFixed(2)} ({p.unrealizedPnlPct.toFixed(2)}%)
                        </td>
                        <td className="p-3 font-mono text-[#FF3D57]">${p.liquidationPrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                        <td className="p-3 font-mono">{p.leverage}x</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassCard>
          </div>
        )}

        {activeTab === 'history' && (
          <GlassCard padding="none">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-500 border-b border-[rgba(255,255,255,0.06)]">
                    {['Asset', 'Side', 'Size', 'Entry', 'Exit', 'PnL', 'Fees', 'Type', 'Time', 'Tx'].map(h => (
                      <th key={h} className="text-left p-3 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {trades.map((t) => (
                    <tr key={t.id} className="border-b border-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.02)]">
                      <td className="p-3 font-bold">{t.asset}</td>
                      <td className="p-3">
                        <span style={{ color: t.side === 'Long' ? COLORS.profit : COLORS.loss }}>{t.side}</span>
                      </td>
                      <td className="p-3 font-mono">{t.size.toFixed(4)}</td>
                      <td className="p-3 font-mono">${t.entryPrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                      <td className="p-3 font-mono">${(t.exitPrice ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                      <td className="p-3 font-mono font-bold" style={{ color: (t.pnl ?? 0) >= 0 ? COLORS.profit : COLORS.loss }}>
                        {(t.pnl ?? 0) >= 0 ? '+' : ''}${(t.pnl ?? 0).toFixed(2)}
                      </td>
                      <td className="p-3 font-mono text-gray-500">${t.fees.toFixed(2)}</td>
                      <td className="p-3">
                        {t.isNewsTrade ? <span className="text-[10px] px-1.5 py-0.5 rounded bg-[rgba(45,126,255,0.15)] text-[#2D7EFF]">NEWS</span> : <span className="text-gray-600">Manual</span>}
                      </td>
                      <td className="p-3 text-gray-500">{format(new Date(t.createdAt), 'MMM d HH:mm')}</td>
                      <td className="p-3">
                        <a href="#" className="text-[#2D7EFF] hover:underline font-mono text-[10px]">
                          {t.txHash.slice(0, 8)}...
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>
        )}

        {activeTab === 'analytics' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <GlassCard>
              <h3 className="text-sm font-bold mb-4">Performance by Asset</h3>
              {ASSETS.map((asset) => {
                const assetTrades = trades.filter((t) => t.asset === asset);
                const pnl = assetTrades.reduce((acc, t) => acc + (t.pnl ?? 0), 0);
                return (
                  <div key={asset} className="flex items-center gap-3 mb-3">
                    <span className="text-sm font-bold w-12">{asset}</span>
                    <div className="flex-1 h-2 rounded-full bg-[rgba(255,255,255,0.05)] overflow-hidden">
                      <div
                        className="h-2 rounded-full"
                        style={{
                          width: `${Math.min(Math.abs(pnl) / 500 * 100, 100)}%`,
                          background: pnl >= 0 ? COLORS.profit : COLORS.loss,
                        }}
                      />
                    </div>
                    <span className="text-xs font-mono w-20 text-right" style={{ color: pnl >= 0 ? COLORS.profit : COLORS.loss }}>
                      {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                    </span>
                  </div>
                );
              })}
            </GlassCard>

            <GlassCard>
              <h3 className="text-sm font-bold mb-4">Trade Stats</h3>
              <div className="space-y-3">
                {[
                  { label: 'Total Trades', value: trades.length.toString() },
                  { label: 'Winning Trades', value: trades.filter((t) => (t.pnl ?? 0) > 0).length.toString() },
                  { label: 'Win Rate', value: `${(winRate * 100).toFixed(1)}%` },
                  { label: 'Avg Win', value: `$${(trades.filter((t) => (t.pnl ?? 0) > 0).reduce((a, t) => a + (t.pnl ?? 0), 0) / Math.max(1, trades.filter((t) => (t.pnl ?? 0) > 0).length)).toFixed(2)}` },
                  { label: 'Avg Loss', value: `$${Math.abs(trades.filter((t) => (t.pnl ?? 0) < 0).reduce((a, t) => a + (t.pnl ?? 0), 0) / Math.max(1, trades.filter((t) => (t.pnl ?? 0) < 0).length)).toFixed(2)}` },
                  { label: 'News Trades', value: trades.filter((t) => t.isNewsTrade).length.toString() },
                ].map(({ label, value }) => (
                  <div key={label} className="flex items-center justify-between py-2 border-b border-[rgba(255,255,255,0.04)]">
                    <span className="text-xs text-gray-400">{label}</span>
                    <span className="text-xs font-mono text-white">{value}</span>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>
        )}
      </div>
    </div>
  );
}
