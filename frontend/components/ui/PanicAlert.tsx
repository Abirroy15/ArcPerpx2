'use client';
import { motion, AnimatePresence } from 'framer-motion';
import { useNewsStore } from '../../lib/store';
import { COLORS } from '../../lib/constants';
import { useRouter } from 'next/navigation';

export function PanicAlert() {
  const { panicAlert, setPanicAlert } = useNewsStore();
  const router = useRouter();

  return (
    <AnimatePresence>
      {panicAlert && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[500] flex items-center justify-center"
          style={{ background: 'rgba(255,61,87,0.08)', backdropFilter: 'blur(4px)' }}
        >
          {/* Screen edge pulse */}
          <motion.div
            className="absolute inset-0 rounded-none border-4 border-[#FF3D57]"
            animate={{ opacity: [0.3, 0.8, 0.3] }}
            transition={{ repeat: Infinity, duration: 1 }}
          />

          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            className="bg-[#0F0810] border-2 border-[#FF3D57] rounded-2xl p-8 max-w-lg w-full mx-4 relative z-10"
            style={{ boxShadow: '0 0 80px rgba(255,61,87,0.4)' }}
          >
            {/* Alert header */}
            <div className="flex items-center gap-3 mb-4">
              <motion.div
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ repeat: Infinity, duration: 0.8 }}
                className="text-3xl"
              >
                🚨
              </motion.div>
              <div>
                <h2 className="text-xl font-bold" style={{ color: COLORS.loss }}>
                  MARKET PANIC ALERT
                </h2>
                <p className="text-xs text-gray-500 font-mono">
                  {panicAlert.bearishSignalCount} bearish signals · avg score {panicAlert.avgScore.toFixed(1)}
                </p>
              </div>
            </div>

            {/* Reason */}
            <div className="bg-[rgba(255,61,87,0.1)] border border-[rgba(255,61,87,0.2)] rounded-lg p-4 mb-4">
              <p className="text-sm text-gray-300">{panicAlert.reason}</p>
            </div>

            {/* Affected assets */}
            <div className="mb-4">
              <p className="text-xs text-gray-500 mb-2">AFFECTED ASSETS</p>
              <div className="flex gap-2">
                {panicAlert.affectedAssets.map((a) => (
                  <span
                    key={a}
                    className="px-3 py-1 rounded-full text-xs font-mono font-bold border"
                    style={{ borderColor: COLORS.loss, color: COLORS.loss, background: 'rgba(255,61,87,0.1)' }}
                  >
                    {a}
                  </span>
                ))}
              </div>
            </div>

            {/* Recommendation */}
            <p className="text-xs text-gray-400 mb-6">
              Recommendation: {panicAlert.recommendedAction}
            </p>

            {/* Buttons */}
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setPanicAlert(null);
                  router.push('/strategies');
                }}
                className="flex-1 py-3 rounded-lg font-bold text-sm transition-all hover:scale-[1.02]"
                style={{ background: COLORS.loss, color: 'white' }}
              >
                🛡 Hedge Now
              </button>
              <button
                onClick={() => setPanicAlert(null)}
                className="flex-1 py-3 rounded-lg font-bold text-sm border border-[rgba(255,255,255,0.2)] text-gray-300 hover:bg-[rgba(255,255,255,0.05)] transition-all"
              >
                Dismiss
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
