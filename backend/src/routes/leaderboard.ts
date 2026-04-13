import { Router, Request, Response } from 'express';
import { pool } from '../db';

const router = Router();

// ── Tier calculation ──────────────────────────────────────────────────────────

function getTier(points: number): string {
  if (points >= 100_000) return 'diamond';
  if (points >= 50_000) return 'platinum';
  if (points >= 20_000) return 'gold';
  if (points >= 5_000) return 'silver';
  return 'bronze';
}

// ── GET /api/leaderboard — top 100 ───────────────────────────────────────────

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const season = parseInt(String(req.query.season ?? '1'), 10);
  const type = String(req.query.type ?? 'total'); // 'total' | 'weekly'
  const limit = Math.min(parseInt(String(req.query.limit ?? '100'), 10), 100);

  const orderCol = type === 'weekly' ? 'weekly_points' : 'total_points';

  try {
    const result = await pool.query<{
      address: string;
      total_points: string;
      total_volume: string;
      rank: number | null;
      tier: string;
      weekly_points: string;
      season_id: number;
      updated_at: string;
    }>(
      `SELECT
         address,
         total_points,
         total_volume,
         rank,
         tier,
         weekly_points,
         season_id,
         updated_at,
         ROW_NUMBER() OVER (ORDER BY ${orderCol} DESC) AS position
       FROM leaderboard
       WHERE season_id = $1
       ORDER BY ${orderCol} DESC
       LIMIT $2`,
      [season, limit]
    );

    const rows = result.rows.map((row, idx) => ({
      rank: idx + 1,
      address: row.address,
      totalPoints: parseInt(row.total_points, 10),
      weeklyPoints: parseInt(row.weekly_points, 10),
      totalVolume: parseFloat(row.total_volume),
      tier: getTier(parseInt(row.total_points, 10)),
      seasonId: row.season_id,
      updatedAt: row.updated_at,
    }));

    res.json({ success: true, data: rows, total: rows.length, season, type });
  } catch (err) {
    console.error('[leaderboard] GET / error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// ── GET /api/leaderboard/:address — user rank ─────────────────────────────────

router.get('/:address', async (req: Request, res: Response): Promise<void> => {
  const address = req.params.address.toLowerCase();
  const season = parseInt(String(req.query.season ?? '1'), 10);

  if (!/^0x[a-f0-9]{40}$/i.test(address)) {
    res.status(400).json({ success: false, error: 'Invalid Ethereum address' });
    return;
  }

  try {
    // User's stats
    const userResult = await pool.query<{
      address: string;
      total_points: string;
      total_volume: string;
      tier: string;
      weekly_points: string;
      season_id: number;
      updated_at: string;
    }>(
      `SELECT * FROM leaderboard WHERE address = $1 AND season_id = $2`,
      [address, season]
    );

    if (userResult.rows.length === 0) {
      res.json({
        success: true,
        data: {
          address,
          rank: null,
          totalPoints: 0,
          weeklyPoints: 0,
          totalVolume: 0,
          tier: 'bronze',
          seasonId: season,
          pointsToNextTier: 5000,
          recentEvents: [],
        },
      });
      return;
    }

    const user = userResult.rows[0];
    const totalPoints = parseInt(user.total_points, 10);

    // Calculate rank
    const rankResult = await pool.query<{ rank: string }>(
      `SELECT COUNT(*) + 1 AS rank
       FROM leaderboard
       WHERE season_id = $1 AND total_points > $2`,
      [season, totalPoints]
    );
    const rank = parseInt(rankResult.rows[0]?.rank ?? '1', 10);

    // Points to next tier
    const tierThresholds: Record<string, number> = {
      bronze: 5000,
      silver: 20000,
      gold: 50000,
      platinum: 100000,
      diamond: Infinity,
    };
    const currentTier = getTier(totalPoints);
    const nextThreshold = tierThresholds[currentTier] ?? 0;
    const pointsToNextTier =
      nextThreshold === Infinity ? 0 : nextThreshold - totalPoints;

    // Recent point events (last 10)
    const eventsResult = await pool.query<{
      id: string;
      points: string;
      event_type: string;
      description: string;
      created_at: string;
    }>(
      `SELECT id, points, event_type, description, created_at
       FROM point_events
       WHERE address = $1
       ORDER BY created_at DESC
       LIMIT 10`,
      [address]
    );

    res.json({
      success: true,
      data: {
        address: user.address,
        rank,
        totalPoints,
        weeklyPoints: parseInt(user.weekly_points, 10),
        totalVolume: parseFloat(user.total_volume),
        tier: getTier(totalPoints),
        seasonId: user.season_id,
        pointsToNextTier,
        updatedAt: user.updated_at,
        recentEvents: eventsResult.rows.map((e) => ({
          id: e.id,
          points: parseInt(e.points, 10),
          eventType: e.event_type,
          description: e.description,
          createdAt: e.created_at,
        })),
      },
    });
  } catch (err) {
    console.error('[leaderboard] GET /:address error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// ── POST /api/leaderboard/update-volume ───────────────────────────────────────

interface UpdateVolumeBody {
  address?: string;
  volume?: string | number;
  points?: string | number;
  eventType?: string;
  description?: string;
  seasonId?: string | number;
}

router.post('/update-volume', async (req: Request, res: Response): Promise<void> => {
  const body = req.body as UpdateVolumeBody;
  const { address, volume, points, eventType, description, seasonId } = body;

  if (!address || !/^0x[a-f0-9]{40}$/i.test(address)) {
    res.status(400).json({ success: false, error: 'Invalid or missing address' });
    return;
  }

  const volumeNum = parseFloat(String(volume ?? '0'));
  const pointsNum = parseInt(String(points ?? '0'), 10);
  const season = parseInt(String(seasonId ?? '1'), 10);

  if (isNaN(volumeNum) || volumeNum < 0) {
    res.status(400).json({ success: false, error: 'Invalid volume' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Upsert leaderboard row
    await client.query(
      `INSERT INTO leaderboard
         (address, total_points, total_volume, tier, weekly_points, season_id, updated_at)
       VALUES ($1, $2, $3, $4, $2, $5, NOW())
       ON CONFLICT (address)
       DO UPDATE SET
         total_points  = leaderboard.total_points + $2,
         total_volume  = leaderboard.total_volume + $3,
         weekly_points = leaderboard.weekly_points + $2,
         tier          = $4,
         updated_at    = NOW()`,
      [
        address.toLowerCase(),
        pointsNum,
        volumeNum,
        getTier(pointsNum),
        season,
      ]
    );

    // Record the event if meaningful
    if (pointsNum !== 0 || volumeNum !== 0) {
      await client.query(
        `INSERT INTO point_events
           (address, points, event_type, description, created_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [
          address.toLowerCase(),
          pointsNum,
          eventType ?? 'volume_trade',
          description ?? `Volume update: +$${volumeNum.toFixed(2)}`,
        ]
      );
    }

    await client.query('COMMIT');

    res.json({ success: true, message: 'Leaderboard updated' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[leaderboard] POST /update-volume error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  } finally {
    client.release();
  }
});

export default router;
