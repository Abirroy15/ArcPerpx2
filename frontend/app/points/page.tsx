'use client';
import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { GlassCard } from '../../components/ui/GlassCard';
import { COLORS, TIER_THRESHOLDS } from '../../lib/constants';
import {
  generateLeaderboard, generatePointEvents, ALL_BADGES,
} from '../../lib/mockData';
import { LeaderboardEntry, PointEvent, Tier, Badge } from '../../types';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';
import { useAccount } from 'wagmi';

// ── Tier badge component ──────────────────────────────────────

const TIER_CONFIG: Record<Tier, { color: string; glow: string; gradient: string; icon: string }> = {
  Bronze: {
    color: '#CD7F32',
    glow: 'rgba(205,127,50,0.4)',
    gradient: 'linear-gradient(135deg, #CD7F32, #8B4513)',
    icon: '🥉',
  },
  Silver: {
    color: '#C0C0C0',
    glow: 'rgba(192,192,192,0.4)',
    gradient: 'linear-gradient(135deg, #C0C0C0, #808080)',
    icon: '🥈',
  },
  Gold: {
    color: '#FFD700',
    glow: 'rgba(255,215,0,0.4)',
    gradient: 'linear-gradient(135deg, #FFD700, #B8860B)',
    icon: '🥇',
  },
  Diamond: {
    color: '#B9F2FF',
    glow: 'rgba(185,242,255,0.4)',
    gradient: 'linear-gradient(135deg, #B9F2FF, #2D7EFF, #FF3D57, #00FF87)',
    icon: '💎',
  },
};

function TierBadge({ tier, size = 'md' }: { tier: Tier; size?: 'sm' | 'md' | 'lg' }) {
  const cfg = TIER_CONFIG[tier];
  const sz = size === 'lg' ? 'px-4 py-2 text-sm' : size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-xs';
  return (
    <motion.span
      animate={{ boxShadow: [`0 0 10px ${cfg.glow}`, `0 0 20px ${cfg.glow}`, `0 0 10px ${cfg.glow}`] }}
      transition={{ repeat: Infinity, duration: 2 }}
      className={`inline-flex items-center gap-1 rounded-full font-bold ${sz}`}
      style={{ background: cfg.gradient, color: tier === 'Diamond' ? '#0A0E1A' : 'white' }}
    >
      {cfg.icon} {tier}
    </motion.span>
  );
}

// ── Countdown timer ───────────────────────────────────────────

function SeasonCountdown() {
  const [timeLeft, setTimeLeft] = useState({ d: 0, h: 0, m: 0, s: 0 });

  useEffect(() => {
    const getNextSunday = () => {
      const now = new Date();
      const day = now.getDay();
      const daysUntilSunday = (7 - day) % 7 || 7;
      const next = new Date(now);
      next.setDate(now.getDate() + daysUntilSunday);
      next.setHours(0, 0, 0, 0);
      return next.getTime();
    };

    const tick = () => {
      const diff = getNextSunday() - Date.now();
      setTimeLeft({
        d: Math.floor(diff / 86400000),
        h: Math.floor((diff % 86400000) / 3600000),
        m: Math.floor((diff % 3600000) / 60000),
        s: Math.floor((diff % 60000) / 1000),
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex items-center gap-2">
      {Object.entries(timeLeft).map(([unit, val]) => (
        <div key={unit} className="text-center">
          <div className="text-2xl font-bold font-mono text-white">{String(val).padStart(2, '0')}</div>
          <div className="text-[9px] text-gray-500 uppercase">{unit}</div>
        </div>
      ))}
    </div>
  );
}

// ── Activity feed item ────────────────────────────────────────

const EVENT_ICONS: Record<string, string> = {
  Volume: '📊', NewsTrade: '📰', NewsAlpha: '🎯',
  Referral: '👥', Strategy: '🤖', Streak: '🔥', Badge: '🏅',
};

function ActivityItem({ event }: { event: PointEvent }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex items-center gap-3 py-2.5 border-b border-[rgba(255,255,255,0.04)]"
    >
      <span className="text-lg">{EVENT_ICONS[event.eventType] ?? '⭐'}</span>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-gray-300 truncate">{event.description}</p>
        <p className="text-[10px] text-gray-600">
          {formatDistanceToNow(new Date(event.createdAt), { addSuffix: true })}
        </p>
      </div>
      <motion.span
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="text-xs font-bold font-mono"
        style={{ color: COLORS.gold }}
      >
        +{event.points}
      </motion.span>
    </motion.div>
  );
}

// ── Main page ─────────────────────────────────────────────────

const MOCK_USER = {
  points: 8420,
  rank: 47,
  tier: 'Silver' as Tier,
  volume: 284_600,
  weeklyPoints: 1240,
  referrals: 3,
  newsTradeCount: 7,
  breakdownData: [
    { name: 'Volume', value: 5400, color: COLORS.electric },
    { name: 'News Trades', value: 1550, color: COLORS.profit },
    { name: 'Strategies', value: 820, color: '#FFD700' },
    { name: 'Referrals', value: 420, color: '#FF7B6B' },
    { name: 'Streak', value: 230, color: '#9B59B6' },
  ],
};

export default function PointsPage() {
  const { address } = useAccount();
  const [leaderboard] = useState(() => generateLeaderboard(100));
  const [events, setEvents] = useState<PointEvent[]>([]);
  const [activityFilter, setActivityFilter] = useState<'own' | 'all' | 'strategies' | 'news'>('all');
  const [lbSearch, setLbSearch] = useState('');
  const referralLink = address
    ? `https://arcperpx.io/ref/${address}`
    : 'Connect wallet to get referral link';

  useEffect(() => {
    setEvents(generatePointEvents(25));
    // Simulate live point events
    const id = setInterval(() => {
      setEvents((prev) => [
        {
          id: `live-${Date.now()}`,
          address: address ?? '0x1234',
          points: Math.floor(Math.random() * 50) + 5,
          eventType: ['Volume', 'NewsTrade', 'Strategy'][Math.floor(Math.random() * 3)] as any,
          description: ['Traded BTC-PERP', 'News trade executed', 'Strategy triggered'][Math.floor(Math.random() * 3)],
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ].slice(0, 50));
    }, 8000);
    return () => clearInterval(id);
  }, [address]);

  const nextTier: Record<Tier, { next: string; threshold: number }> = {
    Bronze: { next: 'Silver', threshold: 1000 },
    Silver: { next: 'Gold', threshold: 10000 },
    Gold: { next: 'Diamond', threshold: 50000 },
    Diamond: { next: 'MAX', threshold: Infinity },
  };
  const tierProgress = MOCK_USER.tier === 'Diamond' ? 100 :
    ((MOCK_USER.points - TIER_THRESHOLDS[MOCK_USER.tier]) /
      (nextTier[MOCK_USER.tier].threshold - TIER_THRESHOLDS[MOCK_USER.tier])) * 100;

  const filteredLb = leaderboard.filter((e) =>
    lbSearch ? e.address.toLowerCase().includes(lbSearch.toLowerCase()) : true
  );

  function copyReferral() {
    navigator.clipboard.writeText(referralLink).then(() => toast.success('Referral link copied!'));
  }

  return (
    <div className="min-h-screen" style={{ background: COLORS.navy, color: 'white' }}>
      <TopBar />
      <div className="p-6 max-w-[1400px] mx-auto">

        {/* ── Hero stats ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          {/* User card */}
          <GlassCard glow="gold" className="lg:col-span-1">
            <div className="flex items-start justify-between mb-4">
              <div>
                <p className="text-xs text-gray-500 mb-1">YOUR POINTS</p>
                <motion.div
                  className="text-5xl font-bold font-mono"
                  style={{ color: COLORS.gold }}
                  animate={{ textShadow: ['0 0 20px rgba(255,215,0,0.3)', '0 0 40px rgba(255,215,0,0.6)', '0 0 20px rgba(255,215,0,0.3)'] }}
                  transition={{ repeat: Infinity, duration: 3 }}
                >
                  {MOCK_USER.points.toLocaleString()}
                </motion.div>
                <p className="text-xs text-gray-500 mt-1">+{MOCK_USER.weeklyPoints.toLocaleString()} this week</p>
              </div>
              <TierBadge tier={MOCK_USER.tier} size="md" />
            </div>

            <div className="flex items-center gap-4 mb-4 text-sm">
              <div>
                <p className="text-gray-500 text-xs">RANK</p>
                <p className="font-bold font-mono">#{MOCK_USER.rank}</p>
              </div>
              <div className="w-px h-8 bg-[rgba(255,255,255,0.1)]" />
              <div>
                <p className="text-gray-500 text-xs">VOLUME</p>
                <p className="font-bold font-mono">${(MOCK_USER.volume / 1000).toFixed(1)}K</p>
              </div>
              <div className="w-px h-8 bg-[rgba(255,255,255,0.1)]" />
              <div>
                <p className="text-gray-500 text-xs">REFERRALS</p>
                <p className="font-bold font-mono">{MOCK_USER.referrals}</p>
              </div>
            </div>

            {/* Tier progress */}
            <div>
              <div className="flex justify-between text-[10px] text-gray-500 mb-1">
                <span>{MOCK_USER.tier}</span>
                <span>{nextTier[MOCK_USER.tier].next}</span>
              </div>
              <div className="h-2 rounded-full bg-[rgba(255,255,255,0.05)] overflow-hidden">
                <motion.div
                  className="h-2 rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${tierProgress}%` }}
                  transition={{ duration: 1.5, ease: 'easeOut' }}
                  style={{ background: TIER_CONFIG[MOCK_USER.tier].gradient }}
                />
              </div>
              <p className="text-[10px] text-gray-600 mt-1">
                {MOCK_USER.tier !== 'Diamond' &&
                  `${(nextTier[MOCK_USER.tier].threshold - MOCK_USER.points).toLocaleString()} pts to ${nextTier[MOCK_USER.tier].next}`}
              </p>
            </div>
          </GlassCard>

          {/* Points breakdown */}
          <GlassCard className="flex flex-col">
            <p className="text-xs text-gray-500 mb-3 font-bold">POINTS BREAKDOWN</p>
            <div className="flex-1 flex items-center gap-4">
              <ResponsiveContainer width={120} height={120}>
                <PieChart>
                  <Pie data={MOCK_USER.breakdownData} cx="50%" cy="50%" innerRadius={30} outerRadius={55} dataKey="value">
                    {MOCK_USER.breakdownData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: '#1a1f2e', border: '1px solid rgba(255,255,255,0.1)', fontSize: 11 }}
                    formatter={(v: number) => [v.toLocaleString(), 'pts']}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-1.5">
                {MOCK_USER.breakdownData.map((d) => (
                  <div key={d.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full" style={{ background: d.color }} />
                      <span className="text-gray-400">{d.name}</span>
                    </div>
                    <span className="font-mono text-white">{d.value.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          </GlassCard>

          {/* Season timer */}
          <GlassCard glow="blue">
            <p className="text-xs text-gray-500 mb-3 font-bold">SEASON ENDS IN</p>
            <SeasonCountdown />
            <div className="mt-4 pt-4 border-t border-[rgba(255,255,255,0.06)]">
              <p className="text-xs text-gray-500 mb-2">Season rewards</p>
              <div className="space-y-1.5 text-xs">
                {[
                  { rank: '#1–10', reward: 'Diamond Badge + 5,000 bonus pts' },
                  { rank: '#11–50', reward: 'Gold Badge + 1,000 bonus pts' },
                  { rank: '#51–100', reward: 'Silver Badge + 500 bonus pts' },
                ].map(({ rank, reward }) => (
                  <div key={rank} className="flex items-center justify-between text-gray-400">
                    <span className="text-white font-mono">{rank}</span>
                    <span>{reward}</span>
                  </div>
                ))}
              </div>
            </div>
          </GlassCard>
        </div>

        {/* ── Badges ── */}
        <GlassCard className="mb-6" padding="none">
          <div className="p-4 border-b border-[rgba(255,255,255,0.06)]">
            <h2 className="text-sm font-bold">Badge Collection</h2>
          </div>
          <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {ALL_BADGES.map((badge) => (
              <motion.div
                key={badge.id}
                whileHover={badge.isOwned ? { scale: 1.05 } : {}}
                className={`p-3 rounded-xl border text-center ${
                  badge.isOwned
                    ? 'border-[rgba(255,215,0,0.3)] bg-[rgba(255,215,0,0.05)]'
                    : 'border-[rgba(255,255,255,0.06)] opacity-40 grayscale'
                }`}
              >
                <div className="text-3xl mb-2">
                  {badge.tier === 'Bronze' ? '🥉' : badge.tier === 'Silver' ? '🥈' : badge.tier === 'Gold' ? '🥇' : badge.tier === 'Diamond' ? '💎' : badge.id === 4 ? '📰' : '🏆'}
                </div>
                <p className="text-[10px] font-bold text-white">{badge.name}</p>
                <p className="text-[9px] text-gray-500 mt-0.5">{badge.description}</p>
                {badge.isOwned && (
                  <p className="text-[9px] mt-1" style={{ color: COLORS.gold }}>Owned ✓</p>
                )}
              </motion.div>
            ))}
          </div>
        </GlassCard>

        {/* ── Main grid: Leaderboard + Activity ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Leaderboard */}
          <GlassCard className="lg:col-span-2" padding="none">
            <div className="p-4 border-b border-[rgba(255,255,255,0.06)] flex items-center justify-between">
              <h2 className="text-sm font-bold">Weekly Leaderboard</h2>
              <input
                placeholder="Search address..."
                value={lbSearch}
                onChange={(e) => setLbSearch(e.target.value)}
                className="text-xs px-3 py-1.5 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-white placeholder-gray-600 outline-none w-44"
              />
            </div>
            <div className="overflow-auto max-h-[500px]">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-[#0F1422]">
                  <tr className="text-gray-500 border-b border-[rgba(255,255,255,0.06)]">
                    <th className="text-left p-3">Rank</th>
                    <th className="text-left p-3">Address</th>
                    <th className="text-right p-3">Volume</th>
                    <th className="text-right p-3">Points</th>
                    <th className="text-right p-3">Tier</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLb.slice(0, 100).map((entry) => {
                    const isTop3 = entry.rank <= 3;
                    const medalColors = ['#FFD700', '#C0C0C0', '#CD7F32'];
                    return (
                      <tr
                        key={entry.address}
                        className="border-b border-[rgba(255,255,255,0.03)] hover:bg-[rgba(255,255,255,0.02)] transition-colors"
                        style={isTop3 ? { background: `rgba(${entry.rank === 1 ? '255,215,0' : entry.rank === 2 ? '192,192,192' : '205,127,50'},0.04)` } : {}}
                      >
                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            {isTop3 ? (
                              <span>{['🥇', '🥈', '🥉'][entry.rank - 1]}</span>
                            ) : (
                              <span className="font-mono text-gray-500">#{entry.rank}</span>
                            )}
                            {entry.rankChange !== 0 && (
                              <span className="text-[9px]" style={{ color: entry.rankChange > 0 ? COLORS.profit : COLORS.loss }}>
                                {entry.rankChange > 0 ? `▲${entry.rankChange}` : `▼${Math.abs(entry.rankChange)}`}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 font-mono text-gray-300">
                          {entry.address.slice(0, 6)}...{entry.address.slice(-4)}
                        </td>
                        <td className="p-3 text-right font-mono text-gray-400">
                          ${(entry.totalVolume / 1000).toFixed(1)}K
                        </td>
                        <td className="p-3 text-right font-mono font-bold" style={{ color: COLORS.gold }}>
                          {entry.totalPoints.toLocaleString()}
                        </td>
                        <td className="p-3 text-right">
                          <TierBadge tier={entry.tier} size="sm" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </GlassCard>

          {/* Right column: Activity + Referral */}
          <div className="space-y-4">
            {/* Referral */}
            <GlassCard glow="green">
              <h3 className="text-sm font-bold mb-3">Referral Program</h3>
              <div className="space-y-3">
                <div className="flex items-center gap-2 p-2 rounded-lg bg-[rgba(0,255,135,0.05)] border border-[rgba(0,255,135,0.15)]">
                  <span className="text-[10px] font-mono text-gray-400 flex-1 truncate">{referralLink}</span>
                  <button
                    onClick={copyReferral}
                    className="text-[10px] px-2 py-1 rounded text-white shrink-0"
                    style={{ background: COLORS.electric }}
                  >
                    Copy
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[
                    { label: 'Referred', value: MOCK_USER.referrals.toString() },
                    { label: 'Multiplier', value: '1.2x' },
                    { label: 'Pts Earned', value: '420' },
                  ].map(({ label, value }) => (
                    <div key={label} className="bg-[rgba(255,255,255,0.04)] rounded-lg p-2">
                      <p className="text-sm font-bold font-mono text-white">{value}</p>
                      <p className="text-[10px] text-gray-500">{label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </GlassCard>

            {/* Activity feed */}
            <GlassCard padding="none" className="flex-1">
              <div className="p-3 border-b border-[rgba(255,255,255,0.06)] flex items-center justify-between">
                <h3 className="text-xs font-bold">Activity Feed</h3>
                <div className="flex gap-1">
                  {(['all', 'news', 'strategies'] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setActivityFilter(f)}
                      className={`text-[10px] px-2 py-0.5 rounded transition-colors ${
                        activityFilter === f
                          ? 'bg-[rgba(45,126,255,0.2)] text-[#2D7EFF]'
                          : 'text-gray-500 hover:text-gray-300'
                      }`}
                    >
                      {f.charAt(0).toUpperCase() + f.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="px-3 max-h-72 overflow-y-auto">
                {events
                  .filter((e) => {
                    if (activityFilter === 'news') return e.eventType === 'NewsTrade' || e.eventType === 'NewsAlpha';
                    if (activityFilter === 'strategies') return e.eventType === 'Strategy';
                    return true;
                  })
                  .map((event) => (
                    <ActivityItem key={event.id} event={event} />
                  ))}
              </div>
            </GlassCard>
          </div>
        </div>

        {/* ── Points earning guide ── */}
        <GlassCard className="mt-6">
          <h2 className="text-sm font-bold mb-4">How to Earn Points</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { icon: '📊', title: '1 pt per $10 volume', desc: 'Every trade counts' },
              { icon: '📰', title: '+50 pts news trade', desc: 'AI-triggered trades' },
              { icon: '🎯', title: '+200 pts alpha', desc: 'News trade with >5% PnL' },
              { icon: '👥', title: '1.2x referral', desc: 'All points multiplied' },
              { icon: '🔥', title: '2x early user', desc: 'First 1,000 users' },
              { icon: '💰', title: '1.5x high volume', desc: '>$100K traded' },
              { icon: '🤖', title: '+pts strategies', desc: 'Per execution event' },
              { icon: '⭐', title: 'Season badges', desc: 'Weekly snapshot mint' },
            ].map(({ icon, title, desc }) => (
              <div key={title} className="p-3 rounded-lg bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)]">
                <span className="text-2xl">{icon}</span>
                <p className="text-xs font-bold text-white mt-2">{title}</p>
                <p className="text-[10px] text-gray-500">{desc}</p>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
