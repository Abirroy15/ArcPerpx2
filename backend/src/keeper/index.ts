/**
 * ArcPerpX Keeper Bot Entry Point
 * Starts strategy and news agents standalone (no HTTP server).
 */
import { Server } from 'socket.io';
import { createServer } from 'http';
import dotenv from 'dotenv';
import { startNewsAgent } from '../agents/newsAgent';
import { startStrategyAgent } from '../agents/strategyAgent';
import { pool, initDB } from '../db';
import { redisClient } from '../redis';

dotenv.config({ path: '../../../.env' });

// Minimal socket.io server for internal event passing between agents
const httpServer = createServer();
const io = new Server(httpServer, { cors: { origin: '*' } });

async function main() {
  console.log('[Keeper] Starting ArcPerpX keeper bot...');

  try {
    await initDB();
    console.log('[Keeper] DB connected');
  } catch (err) {
    console.error('[Keeper] DB init failed (mock mode):', err);
  }

  try {
    await redisClient.ping();
    console.log('[Keeper] Redis connected');
  } catch (err) {
    console.error('[Keeper] Redis failed (no cache):', err);
  }

  startNewsAgent(io);
  console.log('[Keeper] NewsAgent started — polling every 60s');

  startStrategyAgent(io);
  console.log('[Keeper] StrategyAgent started — polling every 15s');

  // Internal ws for inter-agent communication
  httpServer.listen(3002, () => {
    console.log('[Keeper] Internal WS on port 3002');
  });

  process.on('SIGTERM', () => {
    console.log('[Keeper] Shutting down...');
    pool.end();
    redisClient.disconnect();
    process.exit(0);
  });
}

main().catch(console.error);
