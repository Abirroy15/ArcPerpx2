import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { pool, initDB } from './db';
import { redisClient } from './redis';
import pricesRouter from './routes/prices';
import leaderboardRouter from './routes/leaderboard';
import newsRouter from './routes/news';
import strategiesRouter from './routes/strategies';
import { startNewsAgent } from './agents/newsAgent';
import { startStrategyAgent } from './agents/strategyAgent';
import { startPriceService } from './services/priceService';

dotenv.config({ path: '../../.env' });

const app = express();
const httpServer = createServer(app);

export const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: ['GET', 'POST'],
  },
  transports: ['websocket', 'polling'],
});

const PORT = Number(process.env.BACKEND_PORT) || 3001;

// ── Middleware ────────────────────────────────────────────────
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000' }));
app.use(express.json({ limit: '10mb' }));

// ── Routes ────────────────────────────────────────────────────
app.get('/health', async (_req, res) => {
  const dbOk = await pool.query('SELECT 1').then(() => true).catch(() => false);
  const redisOk = await redisClient.ping().then(() => true).catch(() => false);
  res.json({
    status: 'ok',
    db: dbOk ? 'connected' : 'error',
    redis: redisOk ? 'connected' : 'error',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/prices', pricesRouter);
app.use('/api/leaderboard', leaderboardRouter);
app.use('/api/news', newsRouter);
app.use('/api/strategies', strategiesRouter);

// ── WebSocket ─────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[WS] Client connected: ${socket.id}`);

  socket.on('subscribe:asset', (asset: string) => {
    socket.join(`asset:${asset}`);
  });

  socket.on('unsubscribe:asset', (asset: string) => {
    socket.leave(`asset:${asset}`);
  });

  socket.on('disconnect', () => {
    console.log(`[WS] Client disconnected: ${socket.id}`);
  });
});

// ── Startup ───────────────────────────────────────────────────
async function start() {
  try {
    console.log('[DB] Initializing database...');
    await initDB();
    console.log('[DB] Ready');
  } catch (err) {
    console.error('[DB] Init failed (continuing in mock mode):', err);
  }

  try {
    await redisClient.ping();
    console.log('[Redis] Connected');
  } catch (err) {
    console.error('[Redis] Connection failed (continuing without cache):', err);
  }

  // Start services
  startPriceService(io);
  console.log('[PriceService] Started');

  startNewsAgent(io);
  console.log('[NewsAgent] Started');

  startStrategyAgent(io);
  console.log('[StrategyAgent] Started');

  httpServer.listen(PORT, () => {
    console.log(`[Server] ArcPerpX backend running on http://localhost:${PORT}`);
    console.log(`[Server] WebSocket ready on ws://localhost:${PORT}`);
  });
}

start().catch(console.error);
