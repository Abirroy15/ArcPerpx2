import { Router, Request, Response } from 'express';
import { pool } from '../db';

const router = Router();

// ── Validation helpers ────────────────────────────────────────────────────────

const VALID_TRIGGER_TYPES = [
  'PriceCross',
  'RSI',
  'FundingRate',
  'PnLTarget',
  'TimeBased',
  'NewsSentiment',
];

const VALID_ACTION_TYPES = [
  'OpenLong',
  'OpenShort',
  'ClosePosition',
  'ReducePosition',
  'FlipSide',
];

function isValidAddress(addr: string): boolean {
  return /^0x[a-f0-9]{40}$/i.test(addr);
}

interface StrategyBody {
  name?: string;
  triggerType?: string;
  triggerValue?: string | number;
  actionType?: string;
  actionParams?: Record<string, unknown>;
  riskParams?: Record<string, unknown>;
  isActive?: boolean;
}

// ── GET /api/strategies/:address — list strategies for user ───────────────────

router.get('/:address', async (req: Request, res: Response): Promise<void> => {
  const address = req.params.address.toLowerCase();

  if (!isValidAddress(address)) {
    res.status(400).json({ success: false, error: 'Invalid Ethereum address' });
    return;
  }

  const includeInactive = req.query.includeInactive === 'true';

  try {
    const result = await pool.query<{
      id: string;
      user_address: string;
      name: string;
      trigger_type: string;
      trigger_value: string;
      action_type: string;
      action_params: Record<string, unknown>;
      risk_params: Record<string, unknown>;
      is_active: boolean;
      created_at: string;
      last_executed: string | null;
      execution_count: number;
    }>(
      `SELECT * FROM strategies
       WHERE user_address = $1
       ${includeInactive ? '' : 'AND is_active = TRUE'}
       ORDER BY created_at DESC`,
      [address]
    );

    res.json({
      success: true,
      data: result.rows.map((r) => ({
        id: r.id,
        userAddress: r.user_address,
        name: r.name,
        triggerType: r.trigger_type,
        triggerValue: parseFloat(r.trigger_value),
        actionType: r.action_type,
        actionParams: r.action_params,
        riskParams: r.risk_params,
        isActive: r.is_active,
        createdAt: r.created_at,
        lastExecuted: r.last_executed,
        executionCount: r.execution_count,
      })),
      count: result.rows.length,
    });
  } catch (err) {
    console.error('[strategies] GET /:address error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// ── POST /api/strategies — create new strategy ────────────────────────────────

router.post('/', async (req: Request, res: Response): Promise<void> => {
  const body = req.body as StrategyBody & { userAddress?: string };
  const {
    userAddress,
    name,
    triggerType,
    triggerValue,
    actionType,
    actionParams = {},
    riskParams = {},
  } = body;

  if (!userAddress || !isValidAddress(userAddress)) {
    res.status(400).json({ success: false, error: 'Invalid or missing userAddress' });
    return;
  }

  if (!name || String(name).trim().length === 0) {
    res.status(400).json({ success: false, error: 'Strategy name is required' });
    return;
  }

  if (!triggerType || !VALID_TRIGGER_TYPES.includes(triggerType)) {
    res.status(400).json({
      success: false,
      error: `Invalid triggerType. Use one of: ${VALID_TRIGGER_TYPES.join(', ')}`,
    });
    return;
  }

  if (!actionType || !VALID_ACTION_TYPES.includes(actionType)) {
    res.status(400).json({
      success: false,
      error: `Invalid actionType. Use one of: ${VALID_ACTION_TYPES.join(', ')}`,
    });
    return;
  }

  const triggerValueNum = parseFloat(String(triggerValue ?? '0'));
  if (isNaN(triggerValueNum)) {
    res.status(400).json({ success: false, error: 'triggerValue must be a number' });
    return;
  }

  // Enforce per-user strategy limit
  const countResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) AS count FROM strategies WHERE user_address = $1 AND is_active = TRUE`,
    [userAddress.toLowerCase()]
  );
  const activeCount = parseInt(countResult.rows[0]?.count ?? '0', 10);
  if (activeCount >= 20) {
    res.status(429).json({
      success: false,
      error: 'Maximum 20 active strategies per address',
    });
    return;
  }

  try {
    const result = await pool.query<{ id: string; created_at: string }>(
      `INSERT INTO strategies
         (user_address, name, trigger_type, trigger_value, action_type,
          action_params, risk_params, is_active, created_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, TRUE, NOW())
       RETURNING id, created_at`,
      [
        userAddress.toLowerCase(),
        String(name).trim().slice(0, 100),
        triggerType,
        triggerValueNum,
        actionType,
        JSON.stringify(actionParams),
        JSON.stringify(riskParams),
      ]
    );

    res.status(201).json({
      success: true,
      data: {
        id: result.rows[0].id,
        userAddress: userAddress.toLowerCase(),
        name: String(name).trim(),
        triggerType,
        triggerValue: triggerValueNum,
        actionType,
        actionParams,
        riskParams,
        isActive: true,
        createdAt: result.rows[0].created_at,
        lastExecuted: null,
        executionCount: 0,
      },
    });
  } catch (err) {
    console.error('[strategies] POST / error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// ── PUT /api/strategies/:id — update strategy ─────────────────────────────────

router.put('/:id', async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ success: false, error: 'Invalid strategy ID' });
    return;
  }

  const body = req.body as StrategyBody & { userAddress?: string };
  const {
    userAddress,
    name,
    triggerType,
    triggerValue,
    actionType,
    actionParams,
    riskParams,
    isActive,
  } = body;

  if (!userAddress || !isValidAddress(userAddress)) {
    res.status(400).json({ success: false, error: 'Invalid or missing userAddress' });
    return;
  }

  // Verify ownership
  const ownerResult = await pool.query<{ user_address: string }>(
    `SELECT user_address FROM strategies WHERE id = $1`,
    [id]
  );
  if (ownerResult.rows.length === 0) {
    res.status(404).json({ success: false, error: 'Strategy not found' });
    return;
  }
  if (ownerResult.rows[0].user_address !== userAddress.toLowerCase()) {
    res.status(403).json({ success: false, error: 'Not authorized to modify this strategy' });
    return;
  }

  // Build dynamic update
  const updates: string[] = [];
  const values: (string | number | boolean)[] = [];
  let idx = 1;

  if (name !== undefined) {
    updates.push(`name = $${idx}`);
    values.push(String(name).trim().slice(0, 100));
    idx++;
  }

  if (triggerType !== undefined) {
    if (!VALID_TRIGGER_TYPES.includes(triggerType)) {
      res.status(400).json({ success: false, error: 'Invalid triggerType' });
      return;
    }
    updates.push(`trigger_type = $${idx}`);
    values.push(triggerType);
    idx++;
  }

  if (triggerValue !== undefined) {
    const v = parseFloat(String(triggerValue));
    if (isNaN(v)) {
      res.status(400).json({ success: false, error: 'Invalid triggerValue' });
      return;
    }
    updates.push(`trigger_value = $${idx}`);
    values.push(v);
    idx++;
  }

  if (actionType !== undefined) {
    if (!VALID_ACTION_TYPES.includes(actionType)) {
      res.status(400).json({ success: false, error: 'Invalid actionType' });
      return;
    }
    updates.push(`action_type = $${idx}`);
    values.push(actionType);
    idx++;
  }

  if (actionParams !== undefined) {
    updates.push(`action_params = $${idx}::jsonb`);
    values.push(JSON.stringify(actionParams));
    idx++;
  }

  if (riskParams !== undefined) {
    updates.push(`risk_params = $${idx}::jsonb`);
    values.push(JSON.stringify(riskParams));
    idx++;
  }

  if (isActive !== undefined) {
    updates.push(`is_active = $${idx}`);
    values.push(Boolean(isActive));
    idx++;
  }

  if (updates.length === 0) {
    res.status(400).json({ success: false, error: 'No fields to update' });
    return;
  }

  try {
    const result = await pool.query<{
      id: string;
      user_address: string;
      name: string;
      trigger_type: string;
      trigger_value: string;
      action_type: string;
      action_params: Record<string, unknown>;
      risk_params: Record<string, unknown>;
      is_active: boolean;
      created_at: string;
      last_executed: string | null;
      execution_count: number;
    }>(
      `UPDATE strategies SET ${updates.join(', ')} WHERE id = $${idx} RETURNING *`,
      [...values, id]
    );

    const r = result.rows[0];
    res.json({
      success: true,
      data: {
        id: r.id,
        userAddress: r.user_address,
        name: r.name,
        triggerType: r.trigger_type,
        triggerValue: parseFloat(r.trigger_value),
        actionType: r.action_type,
        actionParams: r.action_params,
        riskParams: r.risk_params,
        isActive: r.is_active,
        createdAt: r.created_at,
        lastExecuted: r.last_executed,
        executionCount: r.execution_count,
      },
    });
  } catch (err) {
    console.error('[strategies] PUT /:id error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// ── DELETE /api/strategies/:id — deactivate (soft delete) ────────────────────

router.delete('/:id', async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ success: false, error: 'Invalid strategy ID' });
    return;
  }

  const userAddress = String(req.query.userAddress ?? '').toLowerCase();
  if (!isValidAddress(userAddress)) {
    res.status(400).json({ success: false, error: 'Invalid or missing userAddress query param' });
    return;
  }

  try {
    const ownerResult = await pool.query<{ user_address: string }>(
      `SELECT user_address FROM strategies WHERE id = $1`,
      [id]
    );
    if (ownerResult.rows.length === 0) {
      res.status(404).json({ success: false, error: 'Strategy not found' });
      return;
    }
    if (ownerResult.rows[0].user_address !== userAddress) {
      res.status(403).json({ success: false, error: 'Not authorized to delete this strategy' });
      return;
    }

    await pool.query(
      `UPDATE strategies SET is_active = FALSE WHERE id = $1`,
      [id]
    );

    res.json({ success: true, message: `Strategy ${id} deactivated` });
  } catch (err) {
    console.error('[strategies] DELETE /:id error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// ── GET /api/strategies/:id/history — execution history ──────────────────────

router.get('/:id/history', async (req: Request, res: Response): Promise<void> => {
  // Note: :id/history must be declared after /:address to avoid conflicts
  // In index.ts, mount this router carefully or use /by-id/:id/history
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ success: false, error: 'Invalid strategy ID' });
    return;
  }

  const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10));
  const pageSize = Math.min(50, parseInt(String(req.query.pageSize ?? '20'), 10));
  const offset = (page - 1) * pageSize;

  try {
    // Verify strategy exists
    const stratResult = await pool.query<{
      id: string;
      name: string;
      user_address: string;
      execution_count: number;
    }>(
      `SELECT id, name, user_address, execution_count FROM strategies WHERE id = $1`,
      [id]
    );
    if (stratResult.rows.length === 0) {
      res.status(404).json({ success: false, error: 'Strategy not found' });
      return;
    }

    const strat = stratResult.rows[0];

    // Point events are our execution log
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
         AND event_type = 'strategy_execution'
         AND description ILIKE $2
       ORDER BY created_at DESC
       LIMIT $3 OFFSET $4`,
      [
        strat.user_address,
        `%"${strat.name}"%`,
        pageSize,
        offset,
      ]
    );

    const countResult = await pool.query<{ count: string }>(
      `SELECT COUNT(*) AS count
       FROM point_events
       WHERE address = $1
         AND event_type = 'strategy_execution'
         AND description ILIKE $2`,
      [strat.user_address, `%"${strat.name}"%`]
    );

    const total = parseInt(countResult.rows[0]?.count ?? '0', 10);

    res.json({
      success: true,
      data: {
        strategyId: strat.id,
        strategyName: strat.name,
        totalExecutions: strat.execution_count,
        history: eventsResult.rows.map((e) => ({
          id: e.id,
          points: parseInt(e.points, 10),
          description: e.description,
          createdAt: e.created_at,
        })),
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
          hasNext: page * pageSize < total,
          hasPrev: page > 1,
        },
      },
    });
  } catch (err) {
    console.error('[strategies] GET /:id/history error:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

export default router;
