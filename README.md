# ArcPerpX — Agentic Perpetual DEX

> Trade anything. Automate everything. Built on ARC Testnet.

ArcPerpX is a full-stack agentic perpetual DEX combining on-chain trading, AI-powered news signals (Claude AI), automated strategy execution, and a gamified points system — all on ARC Testnet.

---

## Architecture

```
arcperpx/
├── contracts/          # Solidity contracts + Hardhat deploy
│   ├── PerpEngine.sol
│   ├── VaultManager.sol
│   ├── StrategyRegistry.sol
│   ├── PointsSystem.sol
│   └── contracts/MockUSDC.sol
├── backend/            # Node.js API + WebSocket + keeper bot
│   └── src/
│       ├── index.ts           # Express + Socket.IO server
│       ├── db.ts              # PostgreSQL
│       ├── redis.ts           # Redis cache
│       ├── agents/
│       │   ├── newsAgent.ts   # News fetch + Claude AI analysis
│       │   └── strategyAgent.ts # Strategy execution keeper
│       ├── services/
│       │   └── priceService.ts  # Price feeds (Binance/mock)
│       ├── routes/            # REST API routes
│       └── keeper/index.ts    # Standalone keeper bot
└── frontend/           # Next.js 14 App Router
    └── app/
        ├── page.tsx           # Trading terminal
        ├── home/page.tsx      # Cinematic homepage
        ├── strategies/page.tsx # Strategy builder
        ├── points/page.tsx    # Leaderboard & points
        ├── news/page.tsx      # News analytics
        ├── portfolio/page.tsx # Portfolio analytics
        └── docs/page.tsx      # Documentation
```

---

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL (Neon.tech works great)
- Redis (Upstash works great)
- Anthropic API key
- MetaMask with ARC Testnet

### 1. Clone and configure

```bash
cp .env.example .env
# Fill in your API keys and database URLs
```

### 2. Deploy smart contracts

```bash
cd contracts
npm install
npm run compile
npm run deploy
# Contract addresses will be saved to frontend/.env.local
```

### 3. Start backend

```bash
cd backend
npm install
npm run dev
# Server runs on http://localhost:3001
```

### 4. Start frontend

```bash
cd frontend
npm install
npm run dev
# App runs on http://localhost:3000
```

### 5. Start keeper bot (optional, for automated strategies)

```bash
cd backend
npm run keeper
```

---

## ARC Testnet

| Parameter | Value |
|-----------|-------|
| Chain ID | `5042002` |
| RPC URL | `https://rpc.testnet.arc.network` |
| Gas Token | USDC |
| Explorer | `https://explorer.testnet.arc.network` |

**Add to MetaMask**: Click "Connect Wallet" in the app — it will auto-prompt to add the network.

**Get testnet USDC**: The MockUSDC contract lets any address mint up to 10,000 USDC per call.

---

## Contract Addresses (ARC Testnet)

After running `npm run deploy` in the contracts directory, addresses will be logged and written to `frontend/.env.local`.

| Contract | Address |
|----------|---------|
| MockUSDC | TBD after deploy |
| VaultManager | TBD after deploy |
| PerpEngine | TBD after deploy |
| StrategyRegistry | TBD after deploy |
| PointsSystem | TBD after deploy |

---

## Features

### Trading Terminal (`/`)
- Bloomberg-terminal UI with TradingView Lightweight Charts
- BTC-PERP, ETH-PERP, SOL-PERP, ARB-PERP
- Up to 50x leverage, Market/Limit/Stop-Limit/TWAP orders
- Live orderbook (20 levels), recent trades tape
- Real-time PnL and liquidation price calculator
- News drawer (press `N` to toggle)
- PANIC ALERT overlay for coordinated bearish signals

### Homepage (`/home`)
- Cinematic GSAP + Three.js boot sequence (~4.5s)
- Particle globe with mouse interaction
- Scroll-triggered sections with GSAP ScrollTrigger
- Skip animation button, reduced-motion support

### Strategy Builder (`/strategies`)
- No-code drag-and-drop trigger + action builder
- 12 trigger types: price, RSI, MA crossover, funding rate, news sentiment, whale movement, etc.
- 7 strategy presets: Grid, Momentum, Delta Neutral, DCA, Funding Arb, News Alpha, Custom
- Keeper bot executes strategies every 15 seconds
- Full execution history with on-chain tx links

### Points & Leaderboard (`/points`)
- 1 pt per $10 volume + multipliers
- Tier system: Bronze → Silver → Gold → Diamond
- Weekly leaderboard (top 100)
- ERC-1155 non-transferable badge NFTs
- Referral system with 1.2x multiplier
- Season countdown with snapshot mechanism

### News Intelligence (`/news`)
- Claude AI analyzes crypto + macro news every 60 seconds
- Signal scoring: (intensity × confidence) / 100
- Sentiment heatmap for 6 categories
- Signal accuracy tracking (1h/4h/24h outcomes)
- CSV export

---

## Environment Variables

See `.env.example` for all required variables.

Key variables:
- `ANTHROPIC_API_KEY` — Claude AI for news analysis
- `DATABASE_URL` — PostgreSQL connection string
- `REDIS_URL` — Redis connection string
- `DEPLOYER_PRIVATE_KEY` — Wallet for contract deployment
- `AGENT_PRIVATE_KEY` — Keeper bot execution wallet

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Blockchain | Solidity ^0.8.20, Hardhat, OpenZeppelin 5 |
| Frontend | Next.js 14, TypeScript, Tailwind CSS |
| Animations | Framer Motion, GSAP, Three.js |
| Web3 | Wagmi v2, Viem, RainbowKit |
| Charts | TradingView Lightweight Charts, Recharts |
| Backend | Node.js, Express, Socket.IO |
| Database | PostgreSQL (Neon) |
| Cache | Redis (Upstash) |
| AI | Anthropic Claude (claude-sonnet-4-5) |
| State | Zustand |

---

## License

MIT
