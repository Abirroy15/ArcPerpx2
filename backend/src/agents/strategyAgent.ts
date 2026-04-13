import { ethers } from 'ethers';
import { Server } from 'socket.io';
import { pool } from '../db';
import { getCachedPrice } from '../redis';
import dotenv from 'dotenv';

dotenv.config();

// ── ABI (minimal) ─────────────────────────────────────────────────────────────

const STRATEGY_REGISTRY_ABI = [
  'function executeStrategy(uint256 strategyId, address user, bytes calldata params) external returns (bool)',
  'function getStrategyStatus(uint256 strategyId) external view returns (bool active, uint256 lastExecution)',
];

// ── Types ─────────────────────────────────────────────────────────────────────

interface Strategy {
  id: number;
  user_address: string;
  name: string;
  trigger_type: string;
  trigger_value: string;
  action_type: string;
  action_params: ActionParams;
  risk_params: RiskParams;
  is_active: boolean;
  created_at: string;
  last_executed: string | null;
  execution_count: number;
}

interface ActionParams {
  asset?: string;
  side?: 'long' | 'short';
  size?: string;
  leverage?: number;
  slippage?: number;
  [key: string]: unknown;
}

interface RiskParams {
  cooldownSeconds?: number;
  maxExecutionsPerDay?: number;
  stopLossPercent?: number;
  takeProfitPercent?: number;
  [key: string]: unknown;
}

interface NewsSignalRow {
  sentiment: string;
  score: number;
  created_at: string;
}

interface PriceHistoryRow {
  price: string;
  created_at: string;
}

// ── State ─────────────────────────────────────────────────────────────────────

let provider: ethers.JsonRpcProvider | null = null;
let agentWallet: ethers.Wallet | null = null;
let strategyContract: ethers.Contract | null = null;

// ── Blockchain Setup ──────────────────────────────────────────────────────────

function initBlockchain(): void {
  const rpcUrl = process.env.ARC_RPC_URL || 'https://testnet.rpc.caldera.xyz/http';
  const privateKey = process.env.AGENT_PRIVATE_KEY;
  const contractAddress = process.env.STRATEGY_REGISTRY_ADDRESS;

  if (!privateKey) {
    console.warn('[StrategyAgent] AGENT_PRIVATE_KEY not set — on-chain execution disabled');
    return;
  }

  try {
    provider = new ethers.JsonRpcProvider(rpcUrl);
    agentWallet = new ethers.Wallet(privateKey, provider);

    if (contractAddress) {
      strategyContract = new ethers.Contract(
        contractAddress,
        STRATEGY_REGISTRY_ABI,
        agentWallet
      );
    }

    console.log(`[StrategyAgent] Agent wallet: ${agentWallet.address}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[StrategyAgent] Blockchain init failed: ${msg}`);
  }
}

// ── Price Helpers ─────────────────────────────────────────────────────────────

async function getCurrentPrice(asset: string): Promise<number | null> {
  const cached = await getCachedPrice(asset.toUpperCase());
  return cached?.price ?? null;
}

// ── RSI Calculation ───────────────────────────────────────────────────────────

async function computeRSI(asset: string, periods = 14): Promise<number | null> {
  try {
    const rows = await pool.query<PriceHistoryRow>(
      `SELECT price, created_at FROM price_history
       WHERE asset = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [asset.toUpperCase(), periods + 1]
    );

    if (rows.rows.length < periods + 1) return null;

    const prices = rows.rows.map((r) => parseFloat(r.price)).reverse();
    let gains = 0;
    let losses = 0;

    for (let i = 1; i < prices.length; i++) {
      const diff = prices[i] - prices[i - 1];
      if (diff >= 0) gains += diff;
      else losses += Math.abs(diff);
    }

    const avgGain = gains / periods;
    const avgLoss = losses / periods;

    if (avgLoss === 0) return 100;

    const rs = avgGain / avgLoss;
    return 100 - 100 / (1 + rs);
  } catch {
    return null;
  }
}

// ── Funding Rate ──────────────────────────────────────────────────────────────

async function getFundingRate(asset: string): Promise<number> {
  if (!provider || !strategyContract) {
    // Return a simulated funding rate based on price momentum
    const price = await getCurrentPrice(asset);
    if (!price) return 0;
    return (Math.random() - 0.5) * 0.002; // ±0.1% range
  }

  try {
    // In production this would call the perp contract's funding rate view
    const rate = await (strategyContract as ethers.Contract & {
      getFundingRate(asset: string): Promise<bigint>;
    }).getFundingRate(asset);
    return Number(ethers.formatUnits(rate, 18));
  } catch {
    return 0;
  }
}

// ── Position PnL ──────────────────────────────────────────────────────────────

async function getPositionPnL(
  userAddress: string,
  asset: string
): Promise<number | null> {
  try {
    const result = await pool.query<{ pnl: string }>(
      `SELECT pnl FROM trades
       WHERE user_address = $1 AND asset = $2 AND closed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`,
      [userAddress, asset.toUpperCase()]
    );
    if (result.rows.length === 0) return null;
    return parseFloat(result.rows[0].pnl);
  } catch {
    return null;
  }
}

// ── Latest News Sentiment Score ───────────────────────────────────────────────

async function getLatestNewsSentimentScore(asset: string): Promise<number> {
  try {
    const result = await pool.query<NewsSignalRow>(
      `SELECT sentiment, score, created_at
       FROM news_signals
       WHERE $1 = ANY(affected_assets)
       ORDER BY created_at DESC
       LIMIT 5`,
      [asset.toUpperCase()]
    );

    if (result.rows.length === 0) return 0;

    let weightedScore = 0;
    let totalWeight = 0;

    result.rows.forEach((row, index) => {
      const weight = 1 / (index + 1); // more recent = higher weight
      const directedScore =
        row.sentiment === 'bullish'
          ? row.score
          : row.sentiment === 'bearish'
          ? -row.score
          : 0;
      weightedScore += directedScore * weight;
      totalWeight += weight;
    });

    return totalWeight > 0 ? weightedScore / totalWeight : 0;
  } catch {
    return 0;
  }
}

// ── Trigger Evaluation ────────────────────────────────────────────────────────

async function evaluateTrigger(strategy: Strategy): Promise<boolean> {
  const asset = (strategy.action_params?.asset as string) ?? 'BTC';
  const triggerValue = parseFloat(strategy.trigger_value ?? '0');
  const now = Date.now();

  // Cooldown check
  const cooldownSeconds = strategy.risk_params?.cooldownSeconds ?? 300;
  if (strategy.last_executed) {
    const lastExecMs = new Date(strategy.last_executed).getTime();
    if (now - lastExecMs < cooldownSeconds * 1000) {
      return false;
    }
  }

  // Max daily executions check
  const maxPerDay = strategy.risk_params?.maxExecutionsPerDay ?? 10;
  const executionsToday = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM point_events
     WHERE address = $1
       AND event_type = 'strategy_execution'
       AND created_at >= NOW() - INTERVAL '24 hours'`,
    [strategy.user_address]
  );
  const todayCount = parseInt(executionsToday.rows[0]?.count ?? '0', 10);
  if (todayCount >= maxPerDay) return false;

  switch (strategy.trigger_type) {
    case 'PriceCross': {
      const price = await getCurrentPrice(asset);
      if (price === null) return false;
      const direction = (strategy.action_params?.side as string) === 'long' ? 1 : -1;
      return direction === 1 ? price >= triggerValue : price <= triggerValue;
    }

    case 'RSI': {
      const rsi = await computeRSI(asset);
      if (rsi === null) return false;
      // Oversold (<30) for buy, overbought (>70) for sell
      return (strategy.action_params?.side as string) === 'long'
        ? rsi < triggerValue
        : rsi > triggerValue;
    }

    case 'FundingRate': {
      const rate = await getFundingRate(asset);
      return Math.abs(rate) > triggerValue;
    }

    case 'PnLTarget': {
      const pnl = await getPositionPnL(strategy.user_address, asset);
      if (pnl === null) return false;
      // triggerValue is the target PnL (positive for take-profit, negative for stop-loss)
      return triggerValue >= 0 ? pnl >= triggerValue : pnl <= triggerValue;
    }

    case 'TimeBased': {
      // triggerValue = interval in seconds
      if (!strategy.last_executed) return true;
      const elapsed = (now - new Date(strategy.last_executed).getTime()) / 1000;
      return elapsed >= triggerValue;
    }

    case 'NewsSentiment': {
      const score = await getLatestNewsSentimentScore(asset);
      // triggerValue = minimum absolute score threshold
      return Math.abs(score) >= triggerValue;
    }

    default:
      console.warn(`[StrategyAgent] Unknown trigger type: ${strategy.trigger_type}`);
      return false;
  }
}

// ── On-chain Execution ────────────────────────────────────────────────────────

async function executeOnChain(strategy: Strategy): Promise<string | null> {
  if (!strategyContract || !agentWallet) {
    console.log(`[StrategyAgent] Dry-run execution for strategy ${strategy.id}`);
    return `0x${'0'.repeat(64)}`; // mock tx hash
  }

  try {
    const encodedParams = ethers.AbiCoder.defaultAbiCoder().encode(
      ['string', 'uint256', 'uint8'],
      [
        strategy.action_params?.asset ?? 'BTC',
        ethers.parseUnits(String(strategy.action_params?.size ?? '0.01'), 18),
        strategy.action_params?.side === 'long' ? 0 : 1,
      ]
    );

    const tx = await (strategyContract as ethers.Contract & {
      executeStrategy(
        id: number,
        user: string,
        params: string
      ): Promise<ethers.ContractTransactionResponse>;
    }).executeStrategy(strategy.id, strategy.user_address, encodedParams);

    const receipt = await tx.wait();
    return receipt?.hash ?? null;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[StrategyAgent] On-chain execution error for strategy ${strategy.id}: ${msg}`);
    return null;
  }
}

// ── Log Execution ─────────────────────────────────────────────────────────────

async function logExecution(
  strategy: Strategy,
  txHash: string | null
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `UPDATE strategies
       SET last_executed = NOW(),
           execution_count = execution_count + 1
       WHERE id = $1`,
      [strategy.id]
    );

    await client.query(
      `INSERT INTO point_events
         (address, points, event_type, description, created_at)
       VALUES ($1, $2, 'strategy_execution', $3, NOW())`,
      [
        strategy.user_address,
        10,
        `Strategy "${strategy.name}" executed${txHash ? ` — tx: ${txHash}` : ' (dry-run)'}`,
      ]
    );

    // Update leaderboard points
    await client.query(
      `INSERT INTO leaderboard (address, total_points, weekly_points, updated_at)
       VALUES ($1, 10, 10, NOW())
       ON CONFLICT (address)
       DO UPDATE SET
         total_points  = leaderboard.total_points + 10,
         weekly_points = leaderboard.weekly_points + 10,
         updated_at    = NOW()`,
      [strategy.user_address]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[StrategyAgent] Log execution DB error:', err);
  } finally {
    client.release();
  }
}

// ── Poll Loop ─────────────────────────────────────────────────────────────────

async function pollStrategies(io: Server): Promise<void> {
  let strategies: Strategy[];

  try {
    const result = await pool.query<Strategy>(
      `SELECT * FROM strategies WHERE is_active = TRUE ORDER BY last_executed ASC NULLS FIRST LIMIT 100`
    );
    strategies = result.rows;
  } catch (err) {
    console.error('[StrategyAgent] DB query error:', err);
    return;
  }

  for (const strategy of strategies) {
    try {
      const shouldExecute = await evaluateTrigger(strategy);
      if (!shouldExecute) continue;

      console.log(
        `[StrategyAgent] Executing strategy ${strategy.id} "${strategy.name}" for ${strategy.user_address}`
      );

      const txHash = await executeOnChain(strategy);
      await logExecution(strategy, txHash);

      io.emit('news:strategy_triggered', {
        strategyId: strategy.id,
        strategyName: strategy.name,
        userAddress: strategy.user_address,
        triggerType: strategy.trigger_type,
        actionType: strategy.action_type,
        actionParams: strategy.action_params,
        txHash,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[StrategyAgent] Error processing strategy ${strategy.id}: ${msg}`);
    }
  }
}

// ── Entry Point ───────────────────────────────────────────────────────────────

export function startStrategyAgent(io: Server): void {
  console.log('[StrategyAgent] Starting strategy agent...');
  initBlockchain();

  // Initial poll
  pollStrategies(io).catch((err) =>
    console.error('[StrategyAgent] Initial poll error:', err)
  );

  // Poll every 15 seconds
  setInterval(() => {
    pollStrategies(io).catch((err) =>
      console.error('[StrategyAgent] Poll error:', err)
    );
  }, 15_000);
}
