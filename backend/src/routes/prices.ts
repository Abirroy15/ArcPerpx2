import { Router, Request, Response } from 'express';
import {
  getCurrentPrice,
  getAllPrices,
  getOrderbook,
  getAllOrderbooks,
} from '../services/priceService';
import { getCachedPrice, getCachedOrderbook } from '../redis';

const router = Router();

// GET /api/prices — all assets
router.get('/', (_req: Request, res: Response): void => {
  const prices = getAllPrices();
  res.json({
    success: true,
    data: prices,
    count: prices.length,
    timestamp: Date.now(),
  });
});

// GET /api/prices/:asset — single asset
router.get('/:asset', async (req: Request, res: Response): Promise<void> => {
  const asset = req.params.asset.toUpperCase();
  const SUPPORTED = ['BTC', 'ETH', 'SOL', 'ARB'];

  if (!SUPPORTED.includes(asset)) {
    res.status(400).json({
      success: false,
      error: `Unsupported asset "${asset}". Supported: ${SUPPORTED.join(', ')}`,
    });
    return;
  }

  // Try Redis first (freshest)
  let data = await getCachedPrice(asset);

  // Fall back to in-memory
  if (!data) {
    data = getCurrentPrice(asset);
  }

  if (!data) {
    res.status(404).json({
      success: false,
      error: `Price data for ${asset} not yet available`,
    });
    return;
  }

  res.json({
    success: true,
    data,
    timestamp: Date.now(),
  });
});

// GET /api/orderbook/:asset — order book for asset
router.get('/orderbook/:asset', async (req: Request, res: Response): Promise<void> => {
  const asset = req.params.asset.toUpperCase();
  const SUPPORTED = ['BTC', 'ETH', 'SOL', 'ARB'];

  if (!SUPPORTED.includes(asset)) {
    res.status(400).json({
      success: false,
      error: `Unsupported asset "${asset}". Supported: ${SUPPORTED.join(', ')}`,
    });
    return;
  }

  // Try Redis first
  let data = await getCachedOrderbook(asset);

  // Fall back to in-memory
  if (!data) {
    data = getOrderbook(asset);
  }

  if (!data) {
    res.status(404).json({
      success: false,
      error: `Orderbook for ${asset} not yet available`,
    });
    return;
  }

  res.json({
    success: true,
    data,
    timestamp: Date.now(),
  });
});

// GET /api/prices/orderbooks/all — all orderbooks
router.get('/orderbooks/all', (_req: Request, res: Response): void => {
  const orderbooks = getAllOrderbooks();
  res.json({
    success: true,
    data: orderbooks,
    count: orderbooks.length,
    timestamp: Date.now(),
  });
});

export default router;
