'use client';
import { motion, AnimatePresence } from 'framer-motion';
import { useUIStore } from '../../lib/store';
import { COLORS } from '../../lib/constants';

const STEPS = [
  {
    title: 'Welcome to ArcPerpX',
    description: 'The first agentic perpetual DEX on ARC Testnet. Trade with AI-powered signals and automated strategies.',
    icon: '🚀',
  },
  {
    title: 'Connect Your Wallet',
    description: "Connect MetaMask or WalletConnect, then add ARC Testnet. We'll auto-detect and prompt you.",
    icon: '🔗',
  },
  {
    title: 'Get Testnet USDC',
    description: 'ARC Testnet uses USDC as the gas token. Use our faucet integration to get testnet funds.',
    icon: '💰',
  },
  {
    title: 'Build Your Strategy',
    description: 'Use the no-code Strategy Builder to define AI-powered trading strategies with drag-and-drop triggers.',
    icon: '🤖',
  },
  {
    title: 'Earn Points & Badges',
    description: 'Every trade earns points. News-triggered trades earn 50 bonus pts. Climb the leaderboard!',
    icon: '⭐',
  },
];

export function OnboardingOverlay() {
  const { showOnboarding, setShowOnboarding, onboardingStep, setOnboardingStep } = useUIStore();

  if (!showOnboarding) return null;

  const step = STEPS[onboardingStep];
  const isLast = onboardingStep === STEPS.length - 1;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[300] flex items-center justify-center"
        style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)' }}
      >
        <motion.div
          key={onboardingStep}
          initial={{ opacity: 0, y: 30, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          transition={{ duration: 0.3 }}
          className="bg-[#0F1422] border border-[rgba(45,126,255,0.3)] rounded-2xl p-8 max-w-md w-full mx-4"
          style={{ boxShadow: '0 0 60px rgba(45,126,255,0.15)' }}
        >
          {/* Step indicator */}
          <div className="flex items-center gap-2 mb-6">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className="h-1 rounded-full transition-all duration-300"
                style={{
                  flex: i === onboardingStep ? 2 : 1,
                  background: i <= onboardingStep ? COLORS.electric : 'rgba(255,255,255,0.1)',
                }}
              />
            ))}
          </div>

          {/* Icon */}
          <div className="text-5xl mb-4">{step.icon}</div>

          {/* Content */}
          <h2 className="text-xl font-bold text-white mb-3">{step.title}</h2>
          <p className="text-gray-400 text-sm leading-relaxed mb-8">{step.description}</p>

          {/* Buttons */}
          <div className="flex gap-3">
            {onboardingStep > 0 && (
              <button
                onClick={() => setOnboardingStep(onboardingStep - 1)}
                className="flex-1 py-2.5 rounded-lg border border-[rgba(255,255,255,0.1)] text-gray-400 text-sm hover:text-white transition-colors"
              >
                Back
              </button>
            )}
            <button
              onClick={() => {
                if (isLast) setShowOnboarding(false);
                else setOnboardingStep(onboardingStep + 1);
              }}
              className="flex-1 py-2.5 rounded-lg text-white text-sm font-medium transition-colors"
              style={{ background: COLORS.electric }}
            >
              {isLast ? "Let's Trade!" : 'Next →'}
            </button>
          </div>

          <button
            onClick={() => setShowOnboarding(false)}
            className="w-full mt-3 text-xs text-gray-600 hover:text-gray-400 transition-colors"
          >
            Skip tour
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
