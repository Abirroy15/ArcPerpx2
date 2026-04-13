'use client';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { GlassCard } from '../../components/ui/GlassCard';
import { COLORS } from '../../lib/constants';

const SECTIONS = [
  {
    id: 'overview', title: 'Overview', icon: '🚀',
    content: `ArcPerpX is an agentic perpetual DEX built on ARC Testnet. It combines on-chain perpetual trading with AI-powered news signals and automated strategy execution.

**Key Features:**
- Trade BTC, ETH, SOL, and ARB perpetuals with up to 50x leverage
- AI news sentiment engine powered by Claude AI
- No-code strategy builder with 12+ trigger conditions
- Points & leaderboard system with ERC-1155 badge rewards
- Cross-margin and isolated-margin modes`
  },
  {
    id: 'contracts', title: 'Smart Contracts', icon: '📄',
    content: `**PerpEngine.sol**
The core perpetual trading contract. Handles position opening/closing, liquidations, funding rates, and PnL calculation.

\`openPosition(asset, isLong, collateral, leverage, minPrice)\`
\`closePosition(positionId, partialPercent)\`
\`liquidatePosition(positionId)\`

**VaultManager.sol**
USDC collateral management with 24h withdrawal cooldown. Supports cross-margin and isolated-margin modes. 2% of fees go to the insurance fund.

**StrategyRegistry.sol**
On-chain strategy storage and execution. Only whitelisted agent wallets can execute strategies. All executions are logged via events.

**PointsSystem.sol**
ERC-1155 non-transferable badge contract with points tracking, leaderboard, and season mechanics.`
  },
  {
    id: 'network', title: 'ARC Testnet', icon: '⛓️',
    content: `**Network Details:**
- Chain ID: 5042002
- RPC: https://rpc.testnet.arc.network
- Explorer: https://explorer.testnet.arc.network
- Gas Token: USDC (not ETH!)

**Adding to MetaMask:**
Click "Connect Wallet" and you'll be prompted to add ARC Testnet automatically.

**Getting Testnet USDC:**
Use the built-in faucet — click the faucet icon in the wallet connect button.
Each address can mint up to 10,000 USDC per call via MockUSDC.mint().`
  },
  {
    id: 'strategies', title: 'Strategy Builder', icon: '🤖',
    content: `The no-code strategy builder lets you define automated trading strategies with drag-and-drop triggers and actions.

**Trigger Conditions:**
Price Cross, RSI, Moving Average, Funding Rate, PnL Target, Time-Based, Volume Spike, News Sentiment, Signal Score, Whale Movement, Liquidation Cascade

**Actions:**
Open Long/Short, Close Position, Add/Reduce Collateral, Set TP/SL, Hedge, Reduce Size, Notify

**Keeper Bot:**
Conditions are evaluated every 15 seconds by the off-chain keeper bot. When triggered, the bot signs and submits transactions via a whitelisted agent wallet.

**Strategy Presets:**
Grid Trading, Momentum Follow, Delta Neutral, DCA Accumulator, Funding Arb, News Alpha`
  },
  {
    id: 'news', title: 'News AI Engine', icon: '📰',
    content: `The news agent polls crypto and macro feeds every 60 seconds and analyzes each article with Claude AI.

**News Sources:**
CoinTelegraph, The Block, Decrypt, CryptoPanic, Reuters, Bloomberg Markets, DeFi Llama

**Signal Scoring:**
Score = (intensity × confidence) / 100
- Score ≥ 7 + bullish → LONG signal
- Score ≥ 7 + bearish → SHORT signal
- Score < 4 → ignored
- 3+ bearish signals (score ≥ 8) in 60s → PANIC ALERT

**Claude AI Prompt:**
Each article is analyzed for: sentiment, intensity (1-10), affected assets, signal type, confidence (0-100), reasoning, time horizon, risk level, and key entities.

**Deduplication:**
Headlines are SHA256-hashed and cached in Redis with 24h TTL.`
  },
  {
    id: 'points', title: 'Points System', icon: '⭐',
    content: `**Earning Points:**
- 1 point per $10 volume traded
- +50 pts for news-triggered trades
- +200 pts for news trades with >5% PnL
- Season badges minted as non-transferable ERC-1155 tokens

**Multipliers:**
- Early user (first 1,000): 2×
- High volume (>$100K): 1.5×
- Referral: 1.2× on all points

**Tiers:**
- Bronze: 0–1,000 pts
- Silver: 1,000–10,000 pts
- Gold: 10,000–50,000 pts
- Diamond: 50,000+ pts

**Season Mechanics:**
Seasons reset weekly. End-of-season snapshots trigger badge mints for top performers.`
  },
  {
    id: 'api', title: 'API Reference', icon: '🔌',
    content: `Backend runs on port 3001.

**GET /health** — Server health check

**GET /api/prices** — All market prices
**GET /api/prices/:asset** — Single asset price
**GET /api/orderbook/:asset** — Live orderbook (20 levels)

**GET /api/leaderboard** — Top 100 traders (weekly)
**GET /api/leaderboard/:address** — Address rank & stats

**GET /api/news** — Paginated news signals
Query params: page, limit, sentiment, asset
**GET /api/news/signals** — Latest 50 signals
**GET /api/news/analytics** — Accuracy stats
**GET /api/news/export-csv** — Download CSV

**GET /api/strategies/:address** — User strategies
**POST /api/strategies** — Create strategy
**PUT /api/strategies/:id** — Update strategy
**DELETE /api/strategies/:id** — Delete strategy`
  },
  {
    id: 'setup', title: 'Setup Guide', icon: '⚙️',
    content: `**Prerequisites:**
- Node.js 18+
- PostgreSQL database (Neon recommended)
- Redis instance (Upstash recommended)
- Anthropic API key

**1. Install dependencies:**
\`\`\`
cd frontend && npm install
cd ../backend && npm install
cd ../contracts && npm install
\`\`\`

**2. Configure environment:**
Copy \`.env.example\` to \`.env\` and fill in your keys.

**3. Deploy contracts:**
\`\`\`
cd contracts
npm run deploy
\`\`\`

**4. Start backend:**
\`\`\`
cd backend
npm run dev
\`\`\`

**5. Start frontend:**
\`\`\`
cd frontend
npm run dev
\`\`\`

**6. Start keeper bot:**
\`\`\`
cd backend
npm run keeper
\`\`\``
  },
];

export default function DocsPage() {
  const [activeSection, setActiveSection] = useState('overview');
  const current = SECTIONS.find((s) => s.id === activeSection)!;

  function renderContent(text: string) {
    return text.split('\n').map((line, i) => {
      if (line.startsWith('**') && line.endsWith('**')) {
        return <p key={i} className="font-bold text-white mt-4 mb-1">{line.slice(2, -2)}</p>;
      }
      if (line.startsWith('`') && line.endsWith('`') && !line.startsWith('```')) {
        return <code key={i} className="block font-mono text-[#00FF87] bg-[rgba(0,255,135,0.05)] border border-[rgba(0,255,135,0.15)] px-3 py-1.5 rounded text-xs my-1">{line.slice(1, -1)}</code>;
      }
      if (line.startsWith('```')) return null;
      if (line.startsWith('- ')) {
        return <li key={i} className="text-gray-300 text-sm ml-4 list-disc">{line.slice(2)}</li>;
      }
      if (!line.trim()) return <br key={i} />;
      return <p key={i} className="text-gray-300 text-sm leading-relaxed">{line}</p>;
    });
  }

  return (
    <div className="min-h-screen" style={{ background: COLORS.navy, color: 'white' }}>
      <TopBar />
      <div className="flex max-w-[1200px] mx-auto p-6 gap-6">
        {/* Sidebar */}
        <nav className="w-56 shrink-0">
          <div className="sticky top-20 space-y-1">
            <p className="text-xs text-gray-500 font-bold mb-3 px-3">DOCUMENTATION</p>
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                onClick={() => setActiveSection(s.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition-all flex items-center gap-2 ${
                  activeSection === s.id
                    ? 'text-white bg-[rgba(45,126,255,0.15)] border border-[rgba(45,126,255,0.25)]'
                    : 'text-gray-400 hover:text-white hover:bg-[rgba(255,255,255,0.04)]'
                }`}
              >
                <span>{s.icon}</span> {s.title}
              </button>
            ))}
          </div>
        </nav>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <div className="mb-6">
                <div className="flex items-center gap-3 mb-2">
                  <span className="text-3xl">{current.icon}</span>
                  <h1 className="text-2xl font-bold">{current.title}</h1>
                </div>
                <div className="h-px bg-gradient-to-r from-[#2D7EFF44] to-transparent" />
              </div>

              <GlassCard>
                <div className="space-y-1">
                  {renderContent(current.content)}
                </div>
              </GlassCard>

              {activeSection === 'network' && (
                <div className="mt-4 p-4 rounded-xl border border-[rgba(0,255,135,0.2)] bg-[rgba(0,255,135,0.04)]">
                  <p className="text-xs font-bold" style={{ color: COLORS.profit }}>ARC Testnet — Quick Add</p>
                  <div className="grid grid-cols-2 gap-2 mt-3 text-xs font-mono">
                    {[
                      ['Network Name', 'ARC Testnet'],
                      ['Chain ID', '5042002'],
                      ['RPC URL', 'https://rpc.testnet.arc.network'],
                      ['Currency Symbol', 'USDC'],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <p className="text-gray-500">{k}</p>
                        <p className="text-white">{v}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
