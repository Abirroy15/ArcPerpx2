import { Pool, PoolClient } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://localhost:5432/arcperpx',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('error', (err: Error) => {
  console.error('[DB] Unexpected error on idle client:', err);
});

export async function getClient(): Promise<PoolClient> {
  return pool.connect();
}

export async function initDB(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS trades (
        id               BIGSERIAL PRIMARY KEY,
        user_address     VARCHAR(42) NOT NULL,
        asset            VARCHAR(20) NOT NULL,
        side             VARCHAR(5)  NOT NULL CHECK (side IN ('long', 'short')),
        size             NUMERIC(36, 18) NOT NULL,
        entry_price      NUMERIC(36, 18) NOT NULL,
        exit_price       NUMERIC(36, 18),
        leverage         SMALLINT NOT NULL DEFAULT 1,
        pnl              NUMERIC(36, 18),
        fees             NUMERIC(36, 18) NOT NULL DEFAULT 0,
        tx_hash          VARCHAR(66),
        created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_at        TIMESTAMPTZ,
        is_news_trade    BOOLEAN NOT NULL DEFAULT FALSE
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_trades_user_address ON trades (user_address);
      CREATE INDEX IF NOT EXISTS idx_trades_asset        ON trades (asset);
      CREATE INDEX IF NOT EXISTS idx_trades_created_at   ON trades (created_at DESC);
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS strategies (
        id               BIGSERIAL PRIMARY KEY,
        user_address     VARCHAR(42) NOT NULL,
        name             VARCHAR(100) NOT NULL,
        trigger_type     VARCHAR(30) NOT NULL,
        trigger_value    NUMERIC(36, 18),
        action_type      VARCHAR(30) NOT NULL,
        action_params    JSONB NOT NULL DEFAULT '{}',
        risk_params      JSONB NOT NULL DEFAULT '{}',
        is_active        BOOLEAN NOT NULL DEFAULT TRUE,
        created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_executed    TIMESTAMPTZ,
        execution_count  INTEGER NOT NULL DEFAULT 0
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_strategies_user_address ON strategies (user_address);
      CREATE INDEX IF NOT EXISTS idx_strategies_is_active    ON strategies (is_active) WHERE is_active = TRUE;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS news_signals (
        id               BIGSERIAL PRIMARY KEY,
        headline         TEXT NOT NULL,
        source           VARCHAR(100) NOT NULL,
        sentiment        VARCHAR(10) NOT NULL CHECK (sentiment IN ('bullish', 'bearish', 'neutral')),
        intensity        SMALLINT NOT NULL CHECK (intensity BETWEEN 1 AND 10),
        affected_assets  TEXT[] NOT NULL DEFAULT '{}',
        signal           VARCHAR(15) NOT NULL,
        confidence       SMALLINT NOT NULL CHECK (confidence BETWEEN 0 AND 100),
        reasoning        TEXT NOT NULL,
        score            NUMERIC(6, 3) NOT NULL,
        time_horizon     VARCHAR(15) NOT NULL,
        risk_level       VARCHAR(10) NOT NULL,
        key_entities     TEXT[] NOT NULL DEFAULT '{}',
        created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        hash             VARCHAR(64) NOT NULL UNIQUE
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_news_signals_created_at      ON news_signals (created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_news_signals_sentiment        ON news_signals (sentiment);
      CREATE INDEX IF NOT EXISTS idx_news_signals_affected_assets  ON news_signals USING GIN (affected_assets);
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS news_outcomes (
        id             BIGSERIAL PRIMARY KEY,
        signal_id      BIGINT NOT NULL REFERENCES news_signals (id) ON DELETE CASCADE,
        asset          VARCHAR(20) NOT NULL,
        entry_price    NUMERIC(36, 18) NOT NULL,
        price_1h       NUMERIC(36, 18),
        price_4h       NUMERIC(36, 18),
        price_24h      NUMERIC(36, 18),
        pnl_1h         REAL,
        pnl_4h         REAL,
        pnl_24h        REAL,
        was_profitable BOOLEAN,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_news_outcomes_signal_id ON news_outcomes (signal_id);
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS leaderboard (
        address        VARCHAR(42) PRIMARY KEY,
        total_points   BIGINT NOT NULL DEFAULT 0,
        total_volume   NUMERIC(36, 18) NOT NULL DEFAULT 0,
        rank           INTEGER,
        tier           VARCHAR(20) NOT NULL DEFAULT 'bronze',
        weekly_points  BIGINT NOT NULL DEFAULT 0,
        season_id      INTEGER NOT NULL DEFAULT 1,
        updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_leaderboard_total_points  ON leaderboard (total_points DESC);
      CREATE INDEX IF NOT EXISTS idx_leaderboard_weekly_points ON leaderboard (weekly_points DESC);
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS point_events (
        id           BIGSERIAL PRIMARY KEY,
        address      VARCHAR(42) NOT NULL,
        points       BIGINT NOT NULL,
        event_type   VARCHAR(50) NOT NULL,
        description  TEXT NOT NULL DEFAULT '',
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_point_events_address    ON point_events (address);
      CREATE INDEX IF NOT EXISTS idx_point_events_created_at ON point_events (created_at DESC);
    `);

    await client.query('COMMIT');
    console.log('[DB] Schema initialised successfully');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[DB] Schema initialisation failed:', err);
    throw err;
  } finally {
    client.release();
  }
}

export async function query<T = Record<string, unknown>>(
  text: string,
  params?: (string | number | boolean | null | undefined)[]
): Promise<T[]> {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  if (duration > 500) {
    console.warn(`[DB] Slow query (${duration}ms): ${text.slice(0, 120)}`);
  }
  return res.rows as T[];
}

export default pool;
