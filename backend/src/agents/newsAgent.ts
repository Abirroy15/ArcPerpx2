import Anthropic from '@anthropic-ai/sdk';
import axios from 'axios';
import * as xml2js from 'xml2js';
import * as crypto from 'crypto';
import { Server } from 'socket.io';
import { pool } from '../db';
import {
  hashExists,
  setHash,
  cacheNewsAnalysis,
  getNewsAnalysis,
} from '../redis';
import dotenv from 'dotenv';

dotenv.config();

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || '',
});

// ── Types ────────────────────────────────────────────────────────────────────

interface RawArticle {
  title: string;
  source: string;
  pubDate: string;
  link?: string;
}

interface NewsAnalysis {
  sentiment: 'bullish' | 'bearish' | 'neutral';
  intensity: number;
  affectedAssets: string[];
  signal: 'strong_buy' | 'buy' | 'hold' | 'sell' | 'strong_sell' | 'neutral';
  confidence: number;
  reasoning: string;
  timeHorizon: 'immediate' | 'short_term' | 'medium_term';
  riskLevel: 'low' | 'medium' | 'high';
  keyEntities: string[];
}

interface RecentBearishSignal {
  score: number;
  timestamp: number;
}

// ── State ────────────────────────────────────────────────────────────────────

const recentBearishSignals: RecentBearishSignal[] = [];

// ── Feed Definitions ─────────────────────────────────────────────────────────

const RSS_FEEDS = [
  { url: 'https://cointelegraph.com/rss', source: 'CoinTelegraph' },
  { url: 'https://www.theblock.co/rss.xml', source: 'TheBlock' },
  { url: 'https://decrypt.co/feed', source: 'Decrypt' },
  { url: 'https://feeds.reuters.com/reuters/businessNews', source: 'Reuters' },
  { url: 'https://defillama.com/blog/rss.xml', source: 'DefiLlama' },
];

const CRYPTOPANIC_URL =
  'https://cryptopanic.com/api/v1/posts/?auth_token=&public=true&kind=news';

// ── RSS Parsing ───────────────────────────────────────────────────────────────

async function fetchRSS(feedUrl: string, sourceName: string): Promise<RawArticle[]> {
  try {
    const response = await axios.get<string>(feedUrl, {
      timeout: 8000,
      headers: { 'User-Agent': 'ArcPerpX-NewsBot/1.0' },
      responseType: 'text',
    });

    const parsed = await xml2js.parseStringPromise(response.data, {
      explicitArray: false,
      ignoreAttrs: false,
    });

    const channel =
      parsed?.rss?.channel ||
      parsed?.feed ||
      parsed?.['rdf:RDF']?.channel;

    if (!channel) return [];

    const items: Record<string, unknown>[] = Array.isArray(channel.item)
      ? (channel.item as Record<string, unknown>[])
      : channel.item
      ? [channel.item as Record<string, unknown>]
      : Array.isArray(channel.entry)
      ? (channel.entry as Record<string, unknown>[])
      : channel.entry
      ? [channel.entry as Record<string, unknown>]
      : [];

    return items.slice(0, 10).map((item) => ({
      title: String(item.title ?? '').replace(/<[^>]+>/g, '').trim(),
      source: sourceName,
      pubDate: String(item.pubDate ?? item.published ?? item.updated ?? new Date().toISOString()),
      link: String(item.link ?? item.guid ?? ''),
    }));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[NewsAgent] RSS fetch failed for ${sourceName}: ${msg}`);
    return [];
  }
}

// ── CryptoPanic ───────────────────────────────────────────────────────────────

interface CryptoPanicPost {
  title?: string;
  published_at?: string;
  url?: string;
}

interface CryptoPanicResponse {
  results?: CryptoPanicPost[];
}

async function fetchCryptoPanic(): Promise<RawArticle[]> {
  try {
    const response = await axios.get<CryptoPanicResponse>(CRYPTOPANIC_URL, {
      timeout: 8000,
      headers: { 'User-Agent': 'ArcPerpX-NewsBot/1.0' },
    });

    const results = response.data?.results ?? [];
    return results.slice(0, 10).map((post) => ({
      title: post.title ?? '',
      source: 'CryptoPanic',
      pubDate: post.published_at ?? new Date().toISOString(),
      link: post.url ?? '',
    }));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[NewsAgent] CryptoPanic fetch failed: ${msg}`);
    return [];
  }
}

// ── Hash ──────────────────────────────────────────────────────────────────────

function buildHash(article: RawArticle): string {
  const raw = `${article.title}::${article.source}::${article.pubDate}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

// ── Claude Analysis ───────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are a professional crypto trading analyst. Analyze the following news articles and return ONLY a valid JSON array where each element is:
{
  "sentiment": "bullish" | "bearish" | "neutral",
  "intensity": number (1-10),
  "affectedAssets": string[],
  "signal": "strong_buy" | "buy" | "hold" | "sell" | "strong_sell" | "neutral",
  "confidence": number (0-100),
  "reasoning": string (max 2 sentences),
  "timeHorizon": "immediate" | "short_term" | "medium_term",
  "riskLevel": "low" | "medium" | "high",
  "keyEntities": string[]
}`;

async function analyseWithClaude(articles: RawArticle[]): Promise<NewsAnalysis[]> {
  const userContent = articles
    .map((a, i) => `Article ${i + 1} [${a.source}]: "${a.title}"`)
    .join('\n');

  try {
    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-5',
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userContent }],
    });

    const rawText = message.content
      .filter((block) => block.type === 'text')
      .map((block) => (block as { type: 'text'; text: string }).text)
      .join('');

    const jsonMatch = rawText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      console.warn('[NewsAgent] Claude response did not contain JSON array');
      return [];
    }

    const parsed: unknown = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(parsed)) return [];

    return (parsed as NewsAnalysis[]).slice(0, articles.length);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[NewsAgent] Claude API error: ${msg}`);
    return [];
  }
}

// ── Persistence ───────────────────────────────────────────────────────────────

async function persistSignal(
  article: RawArticle,
  analysis: NewsAnalysis,
  hash: string
): Promise<number | null> {
  const score = (analysis.intensity * analysis.confidence) / 100;
  try {
    const result = await pool.query<{ id: number }>(
      `INSERT INTO news_signals
         (headline, source, sentiment, intensity, affected_assets, signal,
          confidence, reasoning, score, time_horizon, risk_level, key_entities,
          created_at, hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW(),$13)
       ON CONFLICT (hash) DO NOTHING
       RETURNING id`,
      [
        article.title,
        article.source,
        analysis.sentiment,
        analysis.intensity,
        analysis.affectedAssets,
        analysis.signal,
        analysis.confidence,
        analysis.reasoning,
        score,
        analysis.timeHorizon,
        analysis.riskLevel,
        analysis.keyEntities,
        hash,
      ]
    );
    return result.rows[0]?.id ?? null;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[NewsAgent] DB persist error: ${msg}`);
    return null;
  }
}

// ── Panic Alert Logic ─────────────────────────────────────────────────────────

function checkPanicAlert(
  io: Server,
  analysis: NewsAnalysis,
  score: number
): void {
  const now = Date.now();

  if (analysis.sentiment === 'bearish' && score >= 8) {
    recentBearishSignals.push({ score, timestamp: now });
  }

  // Prune signals older than 60 seconds
  const cutoff = now - 60_000;
  while (recentBearishSignals.length > 0 && recentBearishSignals[0].timestamp < cutoff) {
    recentBearishSignals.shift();
  }

  if (recentBearishSignals.length >= 3) {
    const avgScore =
      recentBearishSignals.reduce((sum, s) => sum + s.score, 0) /
      recentBearishSignals.length;

    io.emit('news:panic_alert', {
      message: 'Multiple high-severity bearish signals detected',
      signalCount: recentBearishSignals.length,
      avgScore,
      timestamp: new Date().toISOString(),
    });

    console.warn(
      `[NewsAgent] PANIC ALERT emitted — ${recentBearishSignals.length} bearish signals (avg score ${avgScore.toFixed(2)})`
    );

    recentBearishSignals.length = 0; // reset after alert
  }
}

// ── Batch Processing ──────────────────────────────────────────────────────────

async function processBatch(
  articles: RawArticle[],
  io: Server
): Promise<void> {
  if (articles.length === 0) return;

  const analyses = await analyseWithClaude(articles);

  for (let i = 0; i < articles.length; i++) {
    const article = articles[i];
    const analysis = analyses[i];
    if (!analysis) continue;

    const hash = buildHash(article);
    const score = (analysis.intensity * analysis.confidence) / 100;

    // Cache analysis to avoid re-querying Claude
    await cacheNewsAnalysis(hash, analysis);

    const signalId = await persistSignal(article, analysis, hash);

    if (signalId !== null) {
      const payload = {
        id: signalId,
        headline: article.title,
        source: article.source,
        ...analysis,
        score,
        createdAt: new Date().toISOString(),
      };

      io.emit('news:new_signal', payload);
      io.emit('news:sentiment_update', {
        sentiment: analysis.sentiment,
        asset: analysis.affectedAssets[0] ?? 'BTC',
        score,
        timestamp: new Date().toISOString(),
      });
    }

    checkPanicAlert(io, analysis, score);
  }
}

// ── Main Poll Loop ────────────────────────────────────────────────────────────

async function pollAllFeeds(io: Server): Promise<void> {
  const allArticles: RawArticle[] = [];

  const [cryptoPanicArticles, ...rssResults] = await Promise.allSettled([
    fetchCryptoPanic(),
    ...RSS_FEEDS.map((f) => fetchRSS(f.url, f.source)),
  ]);

  if (cryptoPanicArticles.status === 'fulfilled') {
    allArticles.push(...cryptoPanicArticles.value);
  }

  for (const result of rssResults) {
    if (result.status === 'fulfilled') {
      allArticles.push(...result.value);
    }
  }

  // Deduplicate via Redis
  const newArticles: RawArticle[] = [];
  for (const article of allArticles) {
    if (!article.title) continue;
    const hash = buildHash(article);

    const seen = await hashExists(hash);
    if (seen) continue;

    // Check if analysis is already cached (no need to re-analyse)
    const cached = await getNewsAnalysis(hash);
    if (cached) continue;

    await setHash(hash);
    newArticles.push(article);
  }

  // Process in batches of 5
  const BATCH_SIZE = 5;
  for (let i = 0; i < newArticles.length; i += BATCH_SIZE) {
    const batch = newArticles.slice(i, i + BATCH_SIZE);
    await processBatch(batch, io);
    // Small pause between batches to respect rate limits
    if (i + BATCH_SIZE < newArticles.length) {
      await new Promise<void>((resolve) => setTimeout(resolve, 2000));
    }
  }

  if (newArticles.length > 0) {
    console.log(`[NewsAgent] Processed ${newArticles.length} new articles`);
  }
}

// ── Entry Point ───────────────────────────────────────────────────────────────

export function startNewsAgent(io: Server): void {
  console.log('[NewsAgent] Starting news agent...');

  // Initial poll
  pollAllFeeds(io).catch((err) => console.error('[NewsAgent] Initial poll error:', err));

  // Poll every 60 seconds
  setInterval(() => {
    pollAllFeeds(io).catch((err) => console.error('[NewsAgent] Poll error:', err));
  }, 60_000);
}
