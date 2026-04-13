'use client';
import { AnimatePresence, motion } from 'framer-motion';
import { usePointsStore } from '../../lib/store';

export function FloatingPoints() {
  const floatingPoints = usePointsStore((s) => s.floatingPoints);

  return (
    <div className="fixed inset-0 pointer-events-none z-[200]">
      <AnimatePresence>
        {floatingPoints.map((fp) => (
          <motion.div
            key={fp.id}
            initial={{ opacity: 1, y: 0, scale: 1 }}
            animate={{ opacity: 0, y: -80, scale: 1.2 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.8, ease: 'easeOut' }}
            style={{ left: fp.x, top: fp.y }}
            className="absolute font-bold text-sm font-mono"
            style={{ left: fp.x, top: fp.y, color: '#FFD700', textShadow: '0 0 10px rgba(255,215,0,0.8)' }}
          >
            +{fp.value} pts ⭐
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
