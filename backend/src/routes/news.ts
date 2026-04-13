import { Router, Request, Response } from 'express';
import { pool } from '../db';

const router = Router();

// ── GET /api/news — paginated + filterable ────────────────────────────────────

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10));
  const pageSize = Math.min(50, Math.max(1, parseInt(String(req.query.pageSize ?? '20'), 10)));
  const offset = (page - 1) * pageSize;

  const asset = req.query.asset ? String(req.query.asset).toUpperCase() : null;
  const sentiment = req.query.sentiment ? String(req.query.sentiment).toLowerCase() : null;
  const signal = req.query.signal ? String(req.query.signal).toLowerCase() : null;
  const minScore = req.query.minScore ? parseFloat(String(req.query.minScore)) : null;

  const validSentiments = ['bullish', 'bearish', 'neutral'];
  if (sentiment && !validSentiments.includes(sentiment)) {
    res.status(400).json({ success: false, error: `Invalid sentiment. Use: ${validSentiments.join(', ')}` });
    return;
  }

  try {
    const conditions: string[] = [];
    const params: (string | number)[] = [];
    let paramIdx = 1;

    if (asset) {
      conditions.push(`$${paramIdx} = ANY(affected_assets)`);
      params.push(asset);
      paramIdx++;
    }
    if (sentiment) {
      conditions.push(`sentiment = $${paramIdx}`);
      params.push(sentiment);
      paramIdx++;
    }
    if (signal) {
      conditions.push(`signal = $${paramIdx}`);
      params.push(signal);
      paramIdx++;
    }
    if (minScore !== null && !isNaN(minScore)) {
      conditions.push(`score >= $${paramIdx}`);
      params.push(minScore);
      paramIdx++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await pool.query<{ count: string }>(
      `SELECT COUNT(*) as count FROM news_signals ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0]?.count ?? '0', 10);

    const dataResult = await pool.query<{
      id: string;
      headline: string;
      source: string;
      sentiment: string;
      intensity: number;
      affected_assets: string[];
      signal: string;
      confidence: number;
      reasoning: string;
      score: string;
      time_horizon: string;
      risk_level: string;
      key_entities: string[];
      created_at: string;
    }>(
      `SELECT
         id, headline, source, sentiment, intensity, affected_assets,
         signal, confidence, reasoning, score, time_horizon, risk_level,
         key_entities, created_at
       FROM news_signals
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`,
      [...params, pageSize, offset]
    );

    res.json({
      success: true,
      data: dataResult.rows.map((r) => ({
        id: r.id,
        headline: r.headline,
        source: r.source,
        sentiment: r.sentiment,
        intensity: r.intensity,
        affectedAssets: r.affected_assets,
        signal: r.signal,
        confidence: r.confidence,
        reasoning: r.reasoning,
        score: parseFloat(r.score),
        timeHorizon: r.time_horizon,
        riskLevel: r.risk_level,
        keyEntities: r.key_entities,
        createdAt: r.created_at,
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
        hasNext: page * pageSize < total,
        hasPrev: page > 1,
      },
    });
  } catch (err) {
    console.error('[news] GET / error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// ── GET /api/news/signals — latest N signals ──────────────────────────────────

router.get('/signals', async (req: Request, res: Response): Promise<void> => {
  const limit = Math.min(50, parseInt(String(req.query.limit ?? '10'), 10));
  const asset = req.query.asset ? String(req.query.asset).toUpperCase() : null;

  try {
    const params: (string | number)[] = [limit];
    let assetClause = '';

    if (asset) {
      assetClause = `WHERE $2 = ANY(affected_assets)`;
      params.push(asset);
    }

    const result = await pool.query<{
      id: string;
      headline: string;
      source: string;
      sentiment: string;
      intensity: number;
      affected_assets: string[];
      signal: string;
      confidence: number;
      score: string;
      time_horizon: string;
      risk_level: string;
      created_at: string;
    }>(
      `SELECT id, headline, source, sentiment, intensity, affected_assets,
              signal, confidence, score, time_horizon, risk_level, created_at
       FROM news_signals
       ${assetClause}
       ORDER BY created_at DESC
       LIMIT $1`,
      params
    );

    res.json({
      success: true,
      data: result.rows.map((r) => ({
        id: r.id,
        headline: r.headline,
        source: r.source,
        sentiment: r.sentiment,
        intensity: r.intensity,
        affectedAssets: r.affected_assets,
        signal: r.signal,
        confidence: r.confidence,
        score: parseFloat(r.score),
        timeHorizon: r.time_horizon,
        riskLevel: r.risk_level,
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    console.error('[news] GET /signals error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// ── GET /api/news/analytics — signal accuracy stats ───────────────────────────

router.get('/analytics', async (req: Request, res: Response): Promise<void> => {
  const asset = req.query.asset ? String(req.query.asset).toUpperCase() : null;

  try {
    const assetFilter = asset ? `AND $1 = ANY(ns.affected_assets)` : '';
    const params: string[] = asset ? [asset] : [];

    // Overall accuracy
    const accuracyResult = await pool.query<{
      total_signals: string;
      profitable_signals: string;
      avg_pnl_1h: string | null;
      avg_pnl_4h: string | null;
      avg_pnl_24h: string | null;
    }>(
      `SELECT
         COUNT(no.id)              AS total_signals,
         SUM(CASE WHEN no.was_profitable THEN 1 ELSE 0 END) AS profitable_signals,
         AVG(no.pnl_1h)            AS avg_pnl_1h,
         AVG(no.pnl_4h)            AS avg_pnl_4h,
         AVG(no.pnl_24h)           AS avg_pnl_24h
       FROM news_outcomes no
       JOIN news_signals ns ON ns.id = no.signal_id
       WHERE no.was_profitable IS NOT NULL
       ${assetFilter}`,
      params
    );

    // Accuracy by sentiment
    const sentimentResult = await pool.query<{
      sentiment: string;
      total: string;
      profitable: string;
      avg_score: string;
    }>(
      `SELECT
         ns.sentiment,
         COUNT(no.id)              AS total,
         SUM(CASE WHEN no.was_profitable THEN 1 ELSE 0 END) AS profitable,
         AVG(ns.score)             AS avg_score
       FROM news_signals ns
       LEFT JOIN news_outcomes no ON no.signal_id = ns.id
       WHERE no.was_profitable IS NOT NULL
       ${assetFilter}
       GROUP BY ns.sentiment`,
      params
    );

    // Signal distribution (last 7 days)
    const distributionResult = await pool.query<{
      signal: string;
      count: string;
      avg_confidence: string;
    }>(
      `SELECT
         signal,
         COUNT(*)         AS count,
         AVG(confidence)  AS avg_confidence
       FROM news_signals
       WHERE created_at >= NOW() - INTERVAL '7 days'
       ${asset ? `AND $1 = ANY(affected_assets)` : ''}
       GROUP BY signal
       ORDER BY count DESC`,
      params
    );

    // Top performing assets
    const assetResult = await pool.query<{
      asset: string;
      total: string;
      profitable: string;
      avg_pnl: string;
    }>(
      `SELECT
         no.asset,
         COUNT(no.id)             AS total,
         SUM(CASE WHEN no.was_profitable THEN 1 ELSE 0 END) AS profitable,
         AVG(no.pnl_24h)          AS avg_pnl
       FROM news_outcomes no
       JOIN news_signals ns ON ns.id = no.signal_id
       WHERE no.was_profitable IS NOT NULL
       GROUP BY no.asset
       ORDER BY avg_pnl DESC
       LIMIT 10`
    );

    const acc = accuracyResult.rows[0];
    const totalSignals = parseInt(acc?.total_signals ?? '0', 10);
    const profitableSignals = parseInt(acc?.profitable_signals ?? '0', 10);

    res.json({
      success: true,
      data: {
        overall: {
          totalSignals,
          profitableSignals,
          winRate: totalSignals > 0 ? (profitableSignals / totalSignals) * 100 : 0,
          avgPnl1h: parseFloat(acc?.avg_pnl_1h ?? '0') || 0,
          avgPnl4h: parseFloat(acc?.avg_pnl_4h ?? '0') || 0,
          avgPnl24h: parseFloat(acc?.avg_pnl_24h ?? '0') || 0,
        },
        bySentiment: sentimentResult.rows.map((r) => ({
          sentiment: r.sentiment,
          total: parseInt(r.total, 10),
          profitable: parseInt(r.profitable, 10),
          winRate:
            parseInt(r.total, 10) > 0
              ? (parseInt(r.profitable, 10) / parseInt(r.total, 10)) * 100
              : 0,
          avgScore: parseFloat(r.avg_score),
        })),
        signalDistribution: distributionResult.rows.map((r) => ({
          signal: r.signal,
          count: parseInt(r.count, 10),
          avgConfidence: parseFloat(r.avg_confidence),
        })),
        topAssets: assetResult.rows.map((r) => ({
          asset: r.asset,
          total: parseInt(r.total, 10),
          profitable: parseInt(r.profitable, 10),
          winRate:
            parseInt(r.total, 10) > 0
              ? (parseInt(r.profitable, 10) / parseInt(r.total, 10)) * 100
              : 0,
          avgPnl24h: parseFloat(r.avg_pnl),
        })),
      },
    });
  } catch (err) {
    console.error('[news] GET /analytics error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// ── GET /api/news/export-csv ──────────────────────────────────────────────────

router.get('/export-csv', async (req: Request, res: Response): Promise<void> => {
  const asset = req.query.asset ? String(req.query.asset).toUpperCase() : null;
  const sentiment = req.query.sentiment ? String(req.query.sentiment).toLowerCase() : null;
  const since = req.query.since ? String(req.query.since) : null;

  try {
    const conditions: string[] = [];
    const params: (string | number)[] = [];
    let paramIdx = 1;

    if (asset) {
      conditions.push(`$${paramIdx} = ANY(affected_assets)`);
      params.push(asset);
      paramIdx++;
    }
    if (sentiment) {
      conditions.push(`sentiment = $${paramIdx}`);
      params.push(sentiment);
      paramIdx++;
    }
    if (since) {
      conditions.push(`created_at >= $${paramIdx}::timestamptz`);
      params.push(since);
      paramIdx++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await pool.query<{
      id: string;
      headline: string;
      source: string;
      sentiment: string;
      intensity: number;
      affected_assets: string[];
      signal: string;
      confidence: number;
      reasoning: string;
      score: string;
      time_horizon: string;
      risk_level: string;
      created_at: string;
    }>(
      `SELECT id, headline, source, sentiment, intensity, affected_assets,
              signal, confidence, reasoning, score, time_horizon, risk_level, created_at
       FROM news_signals
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT 10000`,
      params
    );

    const headers = [
      'id',
      'headline',
      'source',
      'sentiment',
      'intensity',
      'affected_assets',
      'signal',
      'confidence',
      'reasoning',
      'score',
      'time_horizon',
      'risk_level',
      'created_at',
    ];

    const csvRows = [
      headers.join(','),
      ...result.rows.map((r) => {
        const escape = (val: string): string =>
          `"${String(val).replace(/"/g, '""')}"`;
        return [
          r.id,
          escape(r.headline),
          escape(r.source),
          r.sentiment,
          r.intensity,
          escape(r.affected_assets.join(';')),
          r.signal,
          r.confidence,
          escape(r.reasoning),
          r.score,
          r.time_horizon,
          r.risk_level,
          r.created_at,
        ].join(',');
      }),
    ];

    const csv = csvRows.join('\n');
    const filename = `news-signals-${new Date().toISOString().slice(0, 10)}.csv`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) {
    console.error('[news] GET /export-csv error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

export default router;
