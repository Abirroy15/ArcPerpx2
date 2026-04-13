'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { motion, AnimatePresence } from 'framer-motion';
import { useMarketStore, useNewsStore, usePointsStore } from '../../lib/store';
import { usePathname } from 'next/navigation';
import { ASSETS, MARKETS, COLORS } from '../../lib/constants';
import { usePriceFlash } from '../../hooks/usePriceFlash';
import { Asset } from '../../types';

const NAV_LINKS = [
  { href: '/', label: 'Trade' },
  { href: '/strategies', label: 'Strategies' },
  { href: '/points', label: 'Points' },
  { href: '/news', label: 'News' },
  { href: '/portfolio', label: 'Portfolio' },
];

function MarketPrice({ asset }: { asset: Asset }) {
  const market = useMarketStore((s) => s.markets.find((m) => m.asset === asset));
  const flashClass = usePriceFlash(market?.price ?? 0);
  if (!market) return null;
  const isUp = market.change24h >= 0;
  return (
    <span className="flex items-center gap-1 text-xs font-mono">
      <span className="text-gray-500">{asset}</span>
      <span className={`text-white ${flashClass}`}>
        ${market.price.toLocaleString(undefined, { maximumFractionDigits: 2 })}
      </span>
      <span style={{ color: isUp ? COLORS.profit : COLORS.loss }}>
        {isUp ? '+' : ''}{market.change24h.toFixed(2)}%
      </span>
    </span>
  );
}

function PriceTicker() {
  const tickerRef = useRef<HTMLDivElement>(null);
  return (
    <div className="overflow-hidden flex-1 max-w-[480px] relative">
      <div className="absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-[#0A0E1A] to-transparent z-10" />
      <div className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[#0A0E1A] to-transparent z-10" />
      <div ref={tickerRef} className="flex gap-6 animate-[ticker_20s_linear_infinite] whitespace-nowrap px-2">
        {[...ASSETS, ...ASSETS].map((asset, i) => (
          <MarketPrice key={`${asset}-${i}`} asset={asset} />
        ))}
      </div>
    </div>
  );
}

export function TopBar() {
  const pathname = usePathname();
  const { isNewsDrawerOpen, toggleNewsDrawer } = useNewsStore();
  const userStats = usePointsStore((s) => s.userStats);

  return (
    <header className="flex items-center h-12 px-4 border-b border-[rgba(255,255,255,0.06)] bg-[rgba(10,14,26,0.95)] backdrop-blur-xl sticky top-0 z-50">
      {/* Logo */}
      <Link href="/" className="font-bold text-white mr-6 text-sm tracking-wider shrink-0">
        Arc<span style={{ color: COLORS.electric }}>Perp</span>X
      </Link>

      {/* Nav */}
      <nav className="hidden md:flex items-center gap-1 mr-6">
        {NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={`px-3 py-1.5 text-xs rounded-md transition-colors ${
              pathname === link.href
                ? 'text-white bg-[rgba(45,126,255,0.15)]'
                : 'text-gray-400 hover:text-white hover:bg-[rgba(255,255,255,0.05)]'
            }`}
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {/* Price Ticker */}
      <PriceTicker />

      <div className="flex items-center gap-3 ml-auto shrink-0">
        {/* News toggle */}
        <button
          onClick={toggleNewsDrawer}
          className={`text-xs px-2.5 py-1 rounded-md transition-all ${
            isNewsDrawerOpen
              ? 'bg-[rgba(45,126,255,0.2)] text-[#2D7EFF] border border-[#2D7EFF44]'
              : 'text-gray-400 hover:text-white border border-transparent hover:border-[rgba(255,255,255,0.1)]'
          }`}
          title="Toggle News (N)"
        >
          News
        </button>

        {/* Points Badge */}
        {userStats && (
          <Link href="/points">
            <motion.div
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[rgba(255,215,0,0.1)] border border-[rgba(255,215,0,0.3)] text-xs cursor-pointer"
              whileHover={{ scale: 1.05 }}
            >
              <span>⭐</span>
              <span style={{ color: COLORS.gold }} className="font-mono font-bold">
                {userStats.totalPoints.toLocaleString()}
              </span>
            </motion.div>
          </Link>
        )}

        {/* Wallet Connect */}
        <ConnectButton
          showBalance={false}
          chainStatus="icon"
          accountStatus="avatar"
        />
      </div>
    </header>
  );
}
