'use client';

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  useMemo,
} from 'react';
import Link from 'next/link';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import dynamic from 'next/dynamic';

// Dynamic imports for code splitting
const ParticleGlobe = dynamic(
  () => import('../../components/home/ParticleGlobe'),
  { ssr: false, loading: () => null }
);

// ─── Types ────────────────────────────────────────────────────────────────────
type Phase = 0 | 1 | 2 | 3 | 4 | 5 | 6;

interface StatCard {
  value: string;
  label: string;
  suffix?: string;
}

interface MarketData {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  volume: string;
  icon: string;
}

interface NewsItem {
  id: number;
  headline: string;
  source: string;
  time: string;
  sentiment: 'bullish' | 'bearish' | 'neutral';
  tag: string;
}

interface LeaderEntry {
  rank: number;
  address: string;
  pnl: string;
  winRate: string;
  points: number;
}

// ─── Constants ────────────────────────────────────────────────────────────────
const STAT_CARDS: StatCard[] = [
  { value: '$2.4B', suffix: '+', label: 'Total Volume Traded' },
  { value: '12,400', suffix: '+', label: 'Active Strategies' },
  { value: '98ms', label: 'Avg Execution Speed' },
];

const INITIAL_MARKETS: MarketData[] = [
  { symbol: 'BTC/USD', name: 'Bitcoin', price: 67_420.5, change24h: 2.34, volume: '$1.2B', icon: '₿' },
  { symbol: 'ETH/USD', name: 'Ethereum', price: 3_587.2, change24h: -1.12, volume: '$680M', icon: 'Ξ' },
  { symbol: 'SOL/USD', name: 'Solana', price: 178.45, change24h: 5.67, volume: '$340M', icon: '◎' },
  { symbol: 'ARB/USD', name: 'Arbitrum', price: 1.847, change24h: 3.21, volume: '$95M', icon: '⬡' },
];

const NEWS_ITEMS: NewsItem[] = [
  {
    id: 1,
    headline: 'Bitcoin breaks $68k resistance as institutional flows accelerate',
    source: 'CoinDesk',
    time: '2m ago',
    sentiment: 'bullish',
    tag: 'BTC',
  },
  {
    id: 2,
    headline: 'Ethereum L2 volumes hit record $12B in daily transactions',
    source: 'The Block',
    time: '8m ago',
    sentiment: 'bullish',
    tag: 'ETH',
  },
  {
    id: 3,
    headline: 'SEC delays decision on spot Ethereum ETF until Q3',
    source: 'Bloomberg Crypto',
    time: '15m ago',
    sentiment: 'bearish',
    tag: 'ETH',
  },
  {
    id: 4,
    headline: 'Solana DeFi TVL surpasses $8B amid memecoin season',
    source: 'DeFiLlama',
    time: '22m ago',
    sentiment: 'bullish',
    tag: 'SOL',
  },
];

const LEADERBOARD: LeaderEntry[] = [
  { rank: 1, address: '0x4f2a...3b91', pnl: '+$284,320', winRate: '78%', points: 124_800 },
  { rank: 2, address: '0x8c1d...f447', pnl: '+$197,440', winRate: '72%', points: 98_600 },
  { rank: 3, address: '0x2e9a...7c23', pnl: '+$163,890', winRate: '69%', points: 87_200 },
  { rank: 4, address: '0xb73f...1d08', pnl: '+$142,100', winRate: '65%', points: 76_400 },
  { rank: 5, address: '0x6a5e...9b34', pnl: '+$98,760', winRate: '61%', points: 65_100 },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Create Strategy',
    description:
      'Define your trading logic using our visual builder or natural language. Set position sizes, leverage, and risk parameters.',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
  },
  {
    step: '02',
    title: 'Set Triggers',
    description:
      'Configure price alerts, on-chain events, or AI signals as execution triggers. Chain conditions for complex strategies.',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
  },
  {
    step: '03',
    title: 'Execute & Earn',
    description:
      'Your agent executes trades in sub-100ms. Earn ARC points for every profitable trade and unlock tier rewards.',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="12" cy="12" r="10"/>
        <path d="M12 6v6l4 2" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
  },
];

// ─── Utility ──────────────────────────────────────────────────────────────────
function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);
  return isMobile;
}

function CountUpNumber({ target, duration = 1200 }: { target: string; duration?: number }) {
  const [display, setDisplay] = useState('0');
  const ref = useRef<HTMLSpanElement>(null);
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (hasAnimated.current) return;
    hasAnimated.current = true;

    // Extract numeric part
    const numeric = parseFloat(target.replace(/[^0-9.]/g, ''));
    const prefix = target.match(/^[^0-9]*/)?.[0] ?? '';
    const suffix = target.match(/[^0-9.]+$/)?.[0] ?? '';
    const decimals = (target.split('.')[1]?.replace(/[^0-9]/g, '') ?? '').length;

    const start = performance.now();
    const step = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = numeric * eased;
      const formatted =
        decimals > 0
          ? current.toFixed(decimals)
          : Math.floor(current).toLocaleString();
      setDisplay(`${prefix}${formatted}${suffix}`);
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [target, duration]);

  return <span ref={ref}>{display}</span>;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function BootScreen({ onComplete }: { onComplete: () => void }) {
  const [text, setText] = useState('');
  const [progress, setProgress] = useState(0);
  const [showFlash, setShowFlash] = useState(false);
  const fullText = 'INITIALIZING ARC PERP...';

  useEffect(() => {
    let charIndex = 0;
    const typeInterval = setInterval(() => {
      if (charIndex < fullText.length) {
        setText(fullText.slice(0, charIndex + 1));
        charIndex++;
      } else {
        clearInterval(typeInterval);
      }
    }, 35);

    const progressInterval = setInterval(() => {
      setProgress((p) => {
        if (p >= 100) {
          clearInterval(progressInterval);
          return 100;
        }
        return p + 2;
      });
    }, 12);

    const flashTimer = setTimeout(() => {
      setShowFlash(true);
      setTimeout(() => {
        setShowFlash(false);
        onComplete();
      }, 80);
    }, 700);

    return () => {
      clearInterval(typeInterval);
      clearInterval(progressInterval);
      clearTimeout(flashTimer);
    };
  }, [onComplete]);

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col items-center justify-center">
      {showFlash && (
        <div
          className="absolute inset-0 bg-white z-10"
          style={{ animation: 'white-flash 80ms ease-out forwards' }}
        />
      )}
      <div className="flex flex-col items-center gap-6">
        <p
          className="mono text-[14px] tracking-widest"
          style={{ color: '#00FF87' }}
        >
          {text}
          <span className="terminal-cursor-inline" />
        </p>
        <div
          className="relative overflow-hidden rounded-full"
          style={{
            width: '240px',
            height: '2px',
            background: 'rgba(45,126,255,0.15)',
          }}
        >
          <div
            className="absolute top-0 left-0 h-full rounded-full transition-all"
            style={{
              width: `${progress}%`,
              background: '#2D7EFF',
              boxShadow: '0 0 8px rgba(45,126,255,0.8), 0 0 20px rgba(45,126,255,0.4)',
              transition: 'width 12ms linear',
            }}
          />
        </div>
        <p className="mono text-[11px] text-[#333355] tracking-[0.3em]">
          {progress}%
        </p>
      </div>
    </div>
  );
}

function LogoReveal({ onComplete }: { onComplete: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLHeadingElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const taglineRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      const { gsap } = await import('gsap');
      if (!isMounted) return;

      const tl = gsap.timeline({
        onComplete: () => {
          if (isMounted) onComplete();
        },
      });

      if (logoRef.current) {
        tl.fromTo(
          logoRef.current,
          { opacity: 0, scale: 0.8 },
          {
            opacity: 1,
            scale: 1,
            duration: 0.4,
            ease: 'power3.out',
          }
        );
      }

      if (lineRef.current) {
        tl.fromTo(
          lineRef.current,
          { scaleX: 0 },
          { scaleX: 1, duration: 0.5, ease: 'power2.out' },
          '-=0.1'
        );
      }

      if (taglineRef.current) {
        tl.fromTo(
          taglineRef.current,
          { opacity: 0, y: 10 },
          { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' },
          '-=0.2'
        );
      }

      tl.to({}, { duration: 0.4 });
    })();

    return () => {
      isMounted = false;
    };
  }, [onComplete]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 bg-black z-40 flex flex-col items-center justify-center gap-4"
    >
      <h1
        ref={logoRef}
        className="text-white font-bold tracking-[0.12em] uppercase"
        style={{
          fontSize: 'clamp(40px, 8vw, 72px)',
          opacity: 0,
          fontFamily: 'Inter, sans-serif',
          willChange: 'transform, opacity',
        }}
      >
        ARCPERP
      </h1>
      <div
        ref={lineRef}
        style={{
          width: '100%',
          maxWidth: '400px',
          height: '1px',
          background: '#2D7EFF',
          transformOrigin: 'center',
          transform: 'scaleX(0)',
          boxShadow: '0 0 8px rgba(45,126,255,0.6)',
          willChange: 'transform',
        }}
      />
      <p
        ref={taglineRef}
        className="text-[#888] text-[18px] font-normal text-center"
        style={{ opacity: 0, willChange: 'transform, opacity' }}
      >
        Trade anything. Automate everything.
      </p>
    </div>
  );
}

function NavBar({ visible }: { visible: boolean }) {
  const navItems = [
    { label: 'Trade', href: '/trade' },
    { label: 'Strategies', href: '/strategies' },
    { label: 'Points', href: '/points' },
    { label: 'News', href: '/news' },
    { label: 'Docs', href: '/docs' },
  ];

  return (
    <motion.nav
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : -20 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="fixed top-0 left-0 right-0 z-30 px-6 py-4"
      style={{
        background: 'rgba(10,14,26,0.85)',
        backdropFilter: 'blur(20px)',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Logo */}
        <Link href="/home" className="flex items-center gap-2 group">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[13px] font-bold"
            style={{ background: '#2D7EFF', color: 'white' }}
          >
            AX
          </div>
          <span className="font-bold text-[15px] tracking-wide text-white">
            ArcPerpX
          </span>
        </Link>

        {/* Nav Links */}
        <div className="hidden md:flex items-center gap-1">
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="px-4 py-2 text-[14px] text-[#888] hover:text-white rounded-lg transition-all duration-200 hover:bg-white/5"
            >
              {item.label}
            </Link>
          ))}
        </div>

        {/* Connect Wallet */}
        <div className="flex items-center gap-3">
          <div
            className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full text-[12px] font-mono"
            style={{
              background: 'rgba(0,255,135,0.08)',
              border: '1px solid rgba(0,255,135,0.2)',
              color: '#00FF87',
            }}
          >
            <span className="status-dot-green" />
            ARC Testnet
          </div>
          <ConnectButton
            chainStatus="icon"
            showBalance={false}
            accountStatus="avatar"
          />
        </div>
      </div>
    </motion.nav>
  );
}

function MobileGlobeBackground() {
  return (
    <div
      className="absolute inset-0 pointer-events-none"
      style={{
        background:
          'radial-gradient(ellipse 80% 80% at 50% 50%, rgba(45,126,255,0.12) 0%, rgba(45,126,255,0.04) 40%, transparent 70%)',
      }}
    >
      <div
        className="absolute inset-0"
        style={{
          background:
            'conic-gradient(from 0deg at 50% 50%, transparent 0deg, rgba(45,126,255,0.06) 60deg, transparent 120deg, rgba(0,255,135,0.04) 180deg, transparent 240deg, rgba(45,126,255,0.06) 300deg, transparent 360deg)',
          animation: 'spin-slow 20s linear infinite',
        }}
      />
    </div>
  );
}

function StatCardItem({ card, index, visible }: { card: StatCard; index: number; visible: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : 40 }}
      transition={{
        duration: 0.6,
        delay: index * 0.1,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="glass-card p-6 text-center animate-float"
      style={{
        animationDelay: `${index * 2}s`,
        willChange: 'transform',
      }}
    >
      <p
        className="mono font-bold mb-1"
        style={{ fontSize: 'clamp(28px, 4vw, 40px)', color: '#2D7EFF' }}
      >
        {visible ? (
          <CountUpNumber target={card.value + (card.suffix ?? '')} />
        ) : (
          '0'
        )}
      </p>
      <p className="text-[13px] text-[#888] tracking-wide">{card.label}</p>
    </motion.div>
  );
}

function HeroSection({
  phase,
  skipToIdle,
  isMobile,
}: {
  phase: Phase;
  skipToIdle: () => void;
  isMobile: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const showStats = phase >= 4 || prefersReduced;
  const showCTA = phase >= 5 || prefersReduced;

  return (
    <section
      className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden bg-grid"
      style={{ paddingTop: '80px' }}
    >
      {/* Background glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 60% 60% at 50% 50%, rgba(45,126,255,0.07) 0%, transparent 60%)',
        }}
      />

      {/* Globe */}
      {phase >= 3 && !prefersReduced && (
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          style={{ zIndex: 0 }}
        >
          {isMobile ? (
            <MobileGlobeBackground />
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8 }}
              style={{ willChange: 'opacity' }}
            >
              <ParticleGlobe width={700} height={700} interactive={true} />
            </motion.div>
          )}
        </div>
      )}

      {/* Skip Intro */}
      <AnimatePresence>
        {phase < 6 && phase > 0 && !prefersReduced && (
          <motion.button
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ delay: 0.5 }}
            onClick={skipToIdle}
            className="fixed top-6 right-6 z-50 mono text-[12px] text-[#555] hover:text-[#888] transition-colors px-3 py-2 rounded-lg hover:bg-white/5"
          >
            Skip intro →
          </motion.button>
        )}
      </AnimatePresence>

      {/* Hero Content */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-5xl mx-auto">
        {/* Main title */}
        <motion.div
          initial={{ opacity: prefersReduced ? 1 : 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: prefersReduced ? 0 : 0.2 }}
          className="mb-8"
        >
          <h1
            className="font-bold text-white uppercase tracking-[0.12em] leading-[1.1]"
            style={{
              fontSize: 'clamp(40px, 9vw, 96px)',
              fontFamily: 'Inter, sans-serif',
            }}
          >
            <span className="gradient-text-blue">ARC</span>
            <span className="text-white">PERP</span>
            <span style={{ color: '#2D7EFF' }}>X</span>
          </h1>

          <div
            className="mx-auto my-4 rounded-full"
            style={{
              height: '1px',
              maxWidth: '360px',
              background:
                'linear-gradient(90deg, transparent, #2D7EFF, transparent)',
              boxShadow: '0 0 8px rgba(45,126,255,0.4)',
            }}
          />

          <p className="text-[18px] font-normal" style={{ color: '#888' }}>
            Trade anything. Automate everything.
          </p>
        </motion.div>

        {/* Subtitle */}
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          className="text-[15px] text-[#666] max-w-xl mb-12 leading-relaxed"
        >
          The first AI-native perpetual DEX on ARC Testnet. Build intelligent
          trading agents, automate complex strategies, and earn rewards.
        </motion.p>

        {/* Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-2xl mb-10">
          {STAT_CARDS.map((card, i) => (
            <StatCardItem key={card.label} card={card} index={i} visible={showStats} />
          ))}
        </div>

        {/* CTA Buttons */}
        <AnimatePresence>
          {showCTA && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col sm:flex-row items-center gap-4"
            >
              <Link href="/trade" className="btn-primary">
                Launch App
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
              <Link href="/leaderboard" className="btn-secondary">
                View Leaderboard
              </Link>
              <div
                className="flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-mono"
                style={{
                  background: 'rgba(0,255,135,0.06)',
                  border: '1px solid rgba(0,255,135,0.18)',
                  color: '#00FF87',
                }}
              >
                <span className="status-dot-green" />
                Connected to ARC Testnet
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Scroll indicator */}
      {phase >= 6 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 animate-bounce-gentle"
        >
          <span className="text-[11px] text-[#444] tracking-widest mono">SCROLL</span>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#444"
            strokeWidth="1.5"
          >
            <path d="M12 5v14M5 12l7 7 7-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </motion.div>
      )}
    </section>
  );
}

function HowItWorksSection() {
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    (async () => {
      const { gsap } = await import('gsap');
      const { ScrollTrigger } = await import('gsap/ScrollTrigger');
      gsap.registerPlugin(ScrollTrigger);

      if (!sectionRef.current) return;
      const cards = sectionRef.current.querySelectorAll('.how-card');

      const ctx = gsap.context(() => {
        gsap.fromTo(
          cards,
          { opacity: 0, y: 60 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            stagger: 0.15,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top 75%',
              toggleActions: 'play none none reverse',
            },
          }
        );
      }, sectionRef);

      cleanup = () => ctx.revert();
    })();

    return () => cleanup?.();
  }, []);

  return (
    <section
      ref={sectionRef}
      className="py-24 px-6 relative overflow-hidden"
      style={{ background: 'rgba(255,255,255,0.01)' }}
    >
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-16">
          <p className="mono text-[12px] text-[#2D7EFF] tracking-[0.3em] mb-3">
            HOW IT WORKS
          </p>
          <h2 className="text-[36px] md:text-[48px] font-bold text-white tracking-tight">
            Three steps to automated trading
          </h2>
          <p className="text-[16px] text-[#666] mt-4 max-w-xl mx-auto">
            From strategy creation to execution in minutes. No code required.
          </p>
        </div>

        {/* Timeline */}
        <div className="relative">
          {/* Connector line */}
          <div
            className="hidden md:block absolute top-[52px] left-[calc(16.67%+16px)] right-[calc(16.67%+16px)]"
            style={{
              height: '1px',
              background:
                'linear-gradient(90deg, transparent, rgba(45,126,255,0.3), rgba(45,126,255,0.3), transparent)',
            }}
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {HOW_IT_WORKS.map((item, idx) => (
              <div key={item.step} className="how-card opacity-0 flex flex-col items-center text-center">
                {/* Icon circle */}
                <div className="relative mb-6">
                  <div
                    className="w-[88px] h-[88px] rounded-full flex items-center justify-center"
                    style={{
                      background: 'rgba(45,126,255,0.1)',
                      border: '1px solid rgba(45,126,255,0.25)',
                      boxShadow: '0 0 20px rgba(45,126,255,0.1)',
                    }}
                  >
                    <span style={{ color: '#2D7EFF' }}>{item.icon}</span>
                  </div>
                  <div
                    className="absolute -top-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center mono text-[10px] font-bold"
                    style={{
                      background: '#2D7EFF',
                      color: 'white',
                    }}
                  >
                    {idx + 1}
                  </div>
                </div>

                <h3 className="text-[20px] font-semibold text-white mb-3">
                  {item.title}
                </h3>
                <p className="text-[14px] text-[#666] leading-relaxed max-w-[260px]">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function StrategyBuilderPreview() {
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    (async () => {
      const { gsap } = await import('gsap');
      const { ScrollTrigger } = await import('gsap/ScrollTrigger');
      gsap.registerPlugin(ScrollTrigger);
      if (!sectionRef.current) return;

      const ctx = gsap.context(() => {
        gsap.fromTo(
          sectionRef.current,
          { opacity: 0 },
          {
            opacity: 1,
            duration: 0.8,
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top 75%',
              toggleActions: 'play none none reverse',
            },
          }
        );
      }, sectionRef);

      cleanup = () => ctx.revert();
    })();
    return () => cleanup?.();
  }, []);

  const conditions = [
    { label: 'Price crosses above', value: '$68,000', color: '#00FF87' },
    { label: 'RSI(14) >', value: '60', color: '#2D7EFF' },
    { label: 'Volume spike >', value: '2x avg', color: '#FFD700' },
  ];

  return (
    <section ref={sectionRef} className="py-24 px-6 opacity-0">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-16">
          <p className="mono text-[12px] text-[#2D7EFF] tracking-[0.3em] mb-3">
            STRATEGY BUILDER
          </p>
          <h2 className="text-[36px] md:text-[48px] font-bold text-white tracking-tight">
            Visual strategy editor
          </h2>
          <p className="text-[16px] text-[#666] mt-4 max-w-xl mx-auto">
            Build complex multi-condition strategies with our drag-and-drop
            builder or describe them in plain English.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Strategy config panel */}
          <div className="lg:col-span-2 glass-card p-6 space-y-4">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-[15px] font-semibold text-white">
                BTC Long Strategy
              </h3>
              <span
                className="px-2.5 py-1 rounded-full text-[11px] mono"
                style={{
                  background: 'rgba(0,255,135,0.1)',
                  border: '1px solid rgba(0,255,135,0.2)',
                  color: '#00FF87',
                }}
              >
                ACTIVE
              </span>
            </div>

            <div className="space-y-3">
              <p className="text-[11px] text-[#555] tracking-wider mono">
                ENTRY CONDITIONS
              </p>
              {conditions.map((cond) => (
                <div
                  key={cond.label}
                  className="flex items-center justify-between p-3 rounded-lg"
                  style={{
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <span className="text-[13px] text-[#888]">{cond.label}</span>
                  <span
                    className="mono text-[13px] font-semibold"
                    style={{ color: cond.color }}
                  >
                    {cond.value}
                  </span>
                </div>
              ))}
            </div>

            <div
              className="h-px"
              style={{ background: 'rgba(255,255,255,0.06)' }}
            />

            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Position Size', value: '0.5 BTC' },
                { label: 'Leverage', value: '5x' },
                { label: 'Take Profit', value: '+8%' },
                { label: 'Stop Loss', value: '-3%' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3 rounded-lg text-center"
                  style={{
                    background: 'rgba(255,255,255,0.02)',
                    border: '1px solid rgba(255,255,255,0.05)',
                  }}
                >
                  <p className="text-[11px] text-[#555] mb-1">{item.label}</p>
                  <p className="mono text-[14px] font-medium text-white">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Flow diagram / mock */}
          <div className="lg:col-span-3 glass-card p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="flex gap-1.5">
                {['#FF5F56', '#FFBD2E', '#27C93F'].map((c) => (
                  <div
                    key={c}
                    className="w-3 h-3 rounded-full"
                    style={{ background: c }}
                  />
                ))}
              </div>
              <p className="mono text-[12px] text-[#444]">
                strategy-builder.tsx — ArcPerpX
              </p>
            </div>

            {/* Mock code / flow */}
            <div className="space-y-3 mono text-[13px]">
              {[
                { indent: 0, token: 'strategy', color: '#2D7EFF', text: ' BTCLongV2 {' },
                { indent: 1, token: 'trigger', color: '#FFD700', text: ': priceBreakout(68000)' },
                { indent: 1, token: 'confirm', color: '#00FF87', text: ': rsi(14) > 60 && volume > avg * 2' },
                { indent: 1, token: 'enter', color: '#2D7EFF', text: ': long(0.5 BTC, leverage: 5x)' },
                { indent: 1, token: 'takeProfit', color: '#00FF87', text: ': +8%' },
                { indent: 1, token: 'stopLoss', color: '#FF3D57', text: ': -3%' },
                { indent: 1, token: 'notify', color: '#888', text: ': telegram, discord' },
                { indent: 0, token: '}', color: '#888', text: '' },
              ].map((line, i) => (
                <div
                  key={i}
                  className="flex items-baseline"
                  style={{ paddingLeft: `${line.indent * 24}px` }}
                >
                  <span style={{ color: line.color }}>{line.token}</span>
                  <span style={{ color: '#666' }}>{line.text}</span>
                </div>
              ))}
            </div>

            {/* Agent status */}
            <div
              className="mt-6 p-4 rounded-lg flex items-center gap-3"
              style={{
                background: 'rgba(0,255,135,0.05)',
                border: '1px solid rgba(0,255,135,0.15)',
              }}
            >
              <span className="status-dot-green" />
              <div>
                <p className="text-[13px] text-[#00FF87] font-medium">
                  Agent Active
                </p>
                <p className="text-[12px] text-[#666] mono">
                  Monitoring BTC/USD · Last check: 98ms ago
                </p>
              </div>
              <div className="ml-auto mono text-[13px] text-[#888]">
                Executions: 24
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function LiveMarketsSection() {
  const [markets, setMarkets] = useState<MarketData[]>(INITIAL_MARKETS);
  const [flashStates, setFlashStates] = useState<Record<string, 'green' | 'red' | null>>({});
  const sectionRef = useRef<HTMLDivElement>(null);

  // Price update simulation
  useEffect(() => {
    const interval = setInterval(() => {
      setMarkets((prev) =>
        prev.map((m) => {
          const delta = (Math.random() - 0.49) * m.price * 0.003;
          const newPrice = Math.max(0, m.price + delta);
          const direction = delta >= 0 ? 'green' : 'red';

          setFlashStates((fs) => ({ ...fs, [m.symbol]: direction }));
          setTimeout(() => {
            setFlashStates((fs) => ({ ...fs, [m.symbol]: null }));
          }, 400);

          return { ...m, price: newPrice };
        })
      );
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    (async () => {
      const { gsap } = await import('gsap');
      const { ScrollTrigger } = await import('gsap/ScrollTrigger');
      gsap.registerPlugin(ScrollTrigger);
      if (!sectionRef.current) return;

      const cards = sectionRef.current.querySelectorAll('.market-card');
      const ctx = gsap.context(() => {
        gsap.fromTo(
          cards,
          { opacity: 0, y: 40 },
          {
            opacity: 1,
            y: 0,
            duration: 0.6,
            stagger: 0.1,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top 75%',
              toggleActions: 'play none none reverse',
            },
          }
        );
      }, sectionRef);

      cleanup = () => ctx.revert();
    })();
    return () => cleanup?.();
  }, []);

  const formatPrice = (p: number) =>
    p >= 1000
      ? p.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : p.toFixed(3);

  return (
    <section ref={sectionRef} className="py-24 px-6 bg-grid-overlay">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-end justify-between mb-12">
          <div>
            <p className="mono text-[12px] text-[#2D7EFF] tracking-[0.3em] mb-3">
              LIVE MARKETS
            </p>
            <h2 className="text-[36px] md:text-[48px] font-bold text-white tracking-tight">
              Real-time perpetuals
            </h2>
          </div>
          <Link
            href="/trade"
            className="hidden md:flex items-center gap-2 text-[14px] text-[#2D7EFF] hover:text-white transition-colors"
          >
            View all markets
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {markets.map((market) => {
            const flash = flashStates[market.symbol];
            return (
              <div
                key={market.symbol}
                className={`market-card opacity-0 glass-card p-5 cursor-pointer group transition-all duration-200 hover:-translate-y-1 ${
                  flash === 'green' ? 'flash-green' : flash === 'red' ? 'flash-red' : ''
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[20px] w-8 h-8 flex items-center justify-center rounded-lg"
                      style={{ background: 'rgba(45,126,255,0.1)' }}
                    >
                      {market.icon}
                    </span>
                    <div>
                      <p className="text-[13px] font-semibold text-white">
                        {market.symbol}
                      </p>
                      <p className="text-[11px] text-[#555]">{market.name}</p>
                    </div>
                  </div>
                  <span
                    className={market.change24h >= 0 ? 'badge-profit' : 'badge-loss'}
                  >
                    {market.change24h >= 0 ? '+' : ''}
                    {market.change24h.toFixed(2)}%
                  </span>
                </div>

                <p className="mono text-[22px] font-bold text-white mb-1">
                  ${formatPrice(market.price)}
                </p>
                <p className="text-[12px] text-[#555] mono">
                  Vol {market.volume}
                </p>

                <div className="mt-4 pt-3" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                  <Link
                    href={`/trade?market=${market.symbol}`}
                    className="w-full py-2 text-[13px] font-medium rounded-lg flex items-center justify-center gap-1 transition-all"
                    style={{
                      background: 'rgba(45,126,255,0.1)',
                      color: '#2D7EFF',
                      border: '1px solid rgba(45,126,255,0.2)',
                    }}
                  >
                    Trade
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function NewsAgentSection() {
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    (async () => {
      const { gsap } = await import('gsap');
      const { ScrollTrigger } = await import('gsap/ScrollTrigger');
      gsap.registerPlugin(ScrollTrigger);
      if (!sectionRef.current) return;

      const items = sectionRef.current.querySelectorAll('.news-item');
      const ctx = gsap.context(() => {
        gsap.fromTo(
          items,
          { opacity: 0, x: 30 },
          {
            opacity: 1,
            x: 0,
            duration: 0.5,
            stagger: 0.12,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top 75%',
              toggleActions: 'play none none reverse',
            },
          }
        );
      }, sectionRef);

      cleanup = () => ctx.revert();
    })();
    return () => cleanup?.();
  }, []);

  const sentimentColor = {
    bullish: '#00FF87',
    bearish: '#FF3D57',
    neutral: '#888888',
  };

  const sentimentBg = {
    bullish: 'rgba(0,255,135,0.08)',
    bearish: 'rgba(255,61,87,0.08)',
    neutral: 'rgba(255,255,255,0.05)',
  };

  return (
    <section ref={sectionRef} className="py-24 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <p className="mono text-[12px] text-[#2D7EFF] tracking-[0.3em] mb-3">
              NEWS AGENT
            </p>
            <h2 className="text-[36px] md:text-[48px] font-bold text-white tracking-tight mb-6">
              AI-powered market intelligence
            </h2>
            <p className="text-[16px] text-[#666] leading-relaxed mb-8">
              Our news agent continuously monitors thousands of sources,
              analyzes sentiment, and integrates signals directly into your
              trading strategies.
            </p>
            <div className="space-y-4">
              {[
                { icon: '⚡', title: 'Real-time alerts', desc: 'Get notified within seconds of market-moving events' },
                { icon: '🧠', title: 'Sentiment analysis', desc: 'AI scores every article as bullish, bearish, or neutral' },
                { icon: '🔗', title: 'Strategy integration', desc: 'Trigger trades based on news signals automatically' },
              ].map((feature) => (
                <div key={feature.title} className="flex items-start gap-4">
                  <span className="text-[20px] mt-0.5">{feature.icon}</span>
                  <div>
                    <p className="text-[15px] font-semibold text-white">{feature.title}</p>
                    <p className="text-[13px] text-[#666]">{feature.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {NEWS_ITEMS.map((item) => (
              <div
                key={item.id}
                className="news-item opacity-0 glass-card p-4 hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-2 h-2 rounded-full mt-2 flex-shrink-0"
                    style={{
                      background: sentimentColor[item.sentiment],
                      boxShadow: `0 0 6px ${sentimentColor[item.sentiment]}`,
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] text-white font-medium leading-snug mb-2 line-clamp-2">
                      {item.headline}
                    </p>
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-[12px] text-[#555]">{item.source}</span>
                      <span className="text-[12px] text-[#333] mono">{item.time}</span>
                      <span
                        className="px-2 py-0.5 rounded text-[11px] mono font-medium"
                        style={{
                          background: sentimentBg[item.sentiment],
                          color: sentimentColor[item.sentiment],
                          border: `1px solid ${sentimentColor[item.sentiment]}30`,
                        }}
                      >
                        {item.tag}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded text-[11px] mono capitalize"
                        style={{
                          background: sentimentBg[item.sentiment],
                          color: sentimentColor[item.sentiment],
                        }}
                      >
                        {item.sentiment}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function LeaderboardSection() {
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    (async () => {
      const { gsap } = await import('gsap');
      const { ScrollTrigger } = await import('gsap/ScrollTrigger');
      gsap.registerPlugin(ScrollTrigger);
      if (!sectionRef.current) return;

      const rows = sectionRef.current.querySelectorAll('.lb-row');
      const ctx = gsap.context(() => {
        gsap.fromTo(
          rows,
          { opacity: 0, x: -20 },
          {
            opacity: 1,
            x: 0,
            duration: 0.5,
            stagger: 0.08,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top 75%',
              toggleActions: 'play none none reverse',
            },
          }
        );
      }, sectionRef);

      cleanup = () => ctx.revert();
    })();
    return () => cleanup?.();
  }, []);

  const rankColors = ['#FFD700', '#C0C0C0', '#CD7F32', 'transparent', 'transparent'];
  const rankTextColors = ['#0A0E1A', '#0A0E1A', '#0A0E1A', '#888', '#888'];

  return (
    <section ref={sectionRef} className="py-24 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-12">
          <p className="mono text-[12px] text-[#FFD700] tracking-[0.3em] mb-3">
            LEADERBOARD
          </p>
          <h2 className="text-[36px] md:text-[48px] font-bold text-white tracking-tight">
            Top traders this epoch
          </h2>
          <p className="text-[16px] text-[#666] mt-4">
            Earn ARC points for every profitable trade. Top traders unlock
            exclusive benefits.
          </p>
        </div>

        <div className="glass-card overflow-hidden">
          {/* Header */}
          <div
            className="grid grid-cols-5 px-6 py-3 mono text-[11px] tracking-widest"
            style={{
              color: '#444',
              borderBottom: '1px solid rgba(255,255,255,0.05)',
            }}
          >
            <span>RANK</span>
            <span className="col-span-2">ADDRESS</span>
            <span className="text-right">PNL</span>
            <span className="text-right">POINTS</span>
          </div>

          {/* Rows */}
          {LEADERBOARD.map((entry, i) => (
            <div
              key={entry.rank}
              className="lb-row opacity-0 grid grid-cols-5 px-6 py-4 items-center group cursor-pointer transition-all"
              style={{
                borderBottom:
                  i < LEADERBOARD.length - 1
                    ? '1px solid rgba(255,255,255,0.03)'
                    : 'none',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLDivElement).style.background =
                  'rgba(255,255,255,0.02)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLDivElement).style.background = 'transparent';
              }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold mono"
                  style={{
                    background: rankColors[i] || 'transparent',
                    color: rankTextColors[i] || '#888',
                    border: i >= 3 ? '1px solid rgba(255,255,255,0.08)' : 'none',
                  }}
                >
                  {entry.rank}
                </span>
              </div>
              <span className="col-span-2 mono text-[13px] text-[#888]">
                {entry.address}
              </span>
              <span className="mono text-[14px] font-semibold text-right" style={{ color: '#00FF87' }}>
                {entry.pnl}
              </span>
              <div className="flex flex-col items-end">
                <span className="mono text-[14px] font-bold" style={{ color: '#FFD700' }}>
                  {entry.points.toLocaleString()}
                </span>
                <span className="mono text-[10px] text-[#444]">pts</span>
              </div>
            </div>
          ))}

          {/* Footer CTA */}
          <div
            className="px-6 py-4 flex items-center justify-between"
            style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}
          >
            <p className="text-[13px] text-[#555]">
              Showing top 5 of 12,400+ traders
            </p>
            <Link
              href="/leaderboard"
              className="text-[13px] text-[#2D7EFF] hover:text-white transition-colors flex items-center gap-1"
            >
              Full leaderboard
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          </div>
        </div>

        {/* Points promo */}
        <div
          className="mt-8 p-6 rounded-xl flex flex-col sm:flex-row items-center gap-4 justify-between"
          style={{
            background: 'linear-gradient(135deg, rgba(255,215,0,0.06) 0%, rgba(45,126,255,0.06) 100%)',
            border: '1px solid rgba(255,215,0,0.15)',
          }}
        >
          <div>
            <p className="text-[16px] font-semibold text-white mb-1">
              Start earning ARC points today
            </p>
            <p className="text-[13px] text-[#666]">
              2x points multiplier active during testnet phase
            </p>
          </div>
          <Link href="/trade" className="btn-primary whitespace-nowrap" style={{ background: '#FFD700', color: '#0A0E1A' }}>
            Start Trading →
          </Link>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const navLinks = [
    { label: 'Trade', href: '/trade' },
    { label: 'Strategies', href: '/strategies' },
    { label: 'Points', href: '/points' },
    { label: 'News', href: '/news' },
    { label: 'Docs', href: '/docs' },
    { label: 'GitHub', href: 'https://github.com/arcperpx' },
    { label: 'Twitter', href: 'https://twitter.com/arcperpx' },
    { label: 'Discord', href: 'https://discord.gg/arcperpx' },
  ];

  return (
    <footer
      className="py-12 px-6"
      style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}
    >
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row items-center justify-between gap-8 mb-8">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[13px] font-bold"
              style={{ background: '#2D7EFF', color: 'white' }}
            >
              AX
            </div>
            <span className="font-bold text-[16px] text-white tracking-wide">
              ArcPerpX
            </span>
          </div>

          {/* Nav Links */}
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            {navLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="text-[13px] text-[#555] hover:text-[#888] transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        <div
          className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4"
          style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}
        >
          <p className="mono text-[12px] text-[#333]">
            © 2024 ArcPerpX. All rights reserved.
          </p>
          <div className="flex items-center gap-2 mono text-[12px]" style={{ color: '#333' }}>
            <span className="status-dot-green" style={{ width: '6px', height: '6px' }} />
            Built on ARC Testnet
          </div>
        </div>
      </div>
    </footer>
  );
}

// ─── Main Page Component ───────────────────────────────────────────────────────
export default function HomePage() {
  const [phase, setPhase] = useState<Phase>(0);
  const prefersReduced = useReducedMotion();
  const isMobile = useIsMobile();

  const skipToIdle = useCallback(() => {
    setPhase(6);
  }, []);

  // Immediately skip to idle for reduced-motion users
  useEffect(() => {
    if (prefersReduced) {
      setPhase(6);
    }
  }, [prefersReduced]);

  // Phase progression
  const handleBootComplete = useCallback(() => setPhase(2), []);
  const handleLogoComplete = useCallback(() => setPhase(3), []);

  useEffect(() => {
    if (prefersReduced) return;
    if (phase === 3) {
      const t4 = setTimeout(() => setPhase(4), 800);
      return () => clearTimeout(t4);
    }
    if (phase === 4) {
      const t5 = setTimeout(() => setPhase(5), 1200);
      return () => clearTimeout(t5);
    }
    if (phase === 5) {
      const t6 = setTimeout(() => setPhase(6), 1000);
      return () => clearTimeout(t6);
    }
  }, [phase, prefersReduced]);

  const showBoot = phase === 1 && !prefersReduced;
  const showLogo = phase === 2 && !prefersReduced;
  const showNav = phase >= 6 || prefersReduced;

  // Start boot sequence on mount
  useEffect(() => {
    if (!prefersReduced) {
      setPhase(1);
    }
  }, [prefersReduced]);

  return (
    <main className="bg-navy min-h-screen">
      {/* Boot Screen */}
      <AnimatePresence>
        {showBoot && (
          <BootScreen key="boot" onComplete={handleBootComplete} />
        )}
      </AnimatePresence>

      {/* Logo Reveal */}
      <AnimatePresence>
        {showLogo && (
          <LogoReveal key="logo" onComplete={handleLogoComplete} />
        )}
      </AnimatePresence>

      {/* Nav */}
      <NavBar visible={showNav} />

      {/* Hero */}
      <HeroSection phase={phase} skipToIdle={skipToIdle} isMobile={isMobile} />

      {/* Content sections — only rendered after hero is visible */}
      {(phase >= 4 || prefersReduced) && (
        <>
          <HowItWorksSection />
          <StrategyBuilderPreview />
          <LiveMarketsSection />
          <NewsAgentSection />
          <LeaderboardSection />
          <Footer />
        </>
      )}
    </main>
  );
}
