'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Returns a CSS class ('flash-green' | 'flash-red' | '') based on
 * whether the value went up, down, or didn't change.
 */
export function usePriceFlash(value: number): string {
  const prevRef = useRef(value);
  const [flashClass, setFlashClass] = useState('');

  useEffect(() => {
    if (value !== prevRef.current) {
      const cls = value > prevRef.current ? 'flash-green' : 'flash-red';
      setFlashClass(cls);
      prevRef.current = value;
      const t = setTimeout(() => setFlashClass(''), 600);
      return () => clearTimeout(t);
    }
  }, [value]);

  return flashClass;
}

/**
 * Smooth counter hook — animates from prev value to new value.
 */
export function useSmoothCounter(target: number, duration = 400): number {
  const [displayed, setDisplayed] = useState(target);
  const frameRef = useRef<number>();
  const startRef = useRef({ from: target, start: 0 });

  useEffect(() => {
    const from = displayed;
    const startTime = performance.now();
    startRef.current = { from, start: startTime };

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out-cubic
      setDisplayed(from + (target - from) * eased);
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(animate);
      }
    };

    frameRef.current = requestAnimationFrame(animate);
    return () => { if (frameRef.current) cancelAnimationFrame(frameRef.current); };
  }, [target]);

  return displayed;
}
