import { ReactNode } from 'react';
import { clsx } from 'clsx';

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  glow?: 'blue' | 'green' | 'red' | 'gold' | 'none';
  hover?: boolean;
  padding?: 'sm' | 'md' | 'lg' | 'none';
}

const glowStyles: Record<string, string> = {
  blue: 'shadow-[0_0_20px_rgba(45,126,255,0.2)] border-[rgba(45,126,255,0.3)]',
  green: 'shadow-[0_0_20px_rgba(0,255,135,0.2)] border-[rgba(0,255,135,0.3)]',
  red: 'shadow-[0_0_20px_rgba(255,61,87,0.2)] border-[rgba(255,61,87,0.3)]',
  gold: 'shadow-[0_0_20px_rgba(255,215,0,0.2)] border-[rgba(255,215,0,0.3)]',
  none: 'border-[rgba(255,255,255,0.08)]',
};

const paddingStyles: Record<string, string> = {
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
  none: '',
};

export function GlassCard({ children, className, glow = 'none', hover = false, padding = 'md' }: GlassCardProps) {
  return (
    <div
      className={clsx(
        'bg-[rgba(255,255,255,0.03)] backdrop-blur-[12px] border rounded-xl',
        glowStyles[glow],
        paddingStyles[padding],
        hover && 'transition-all duration-200 hover:bg-[rgba(255,255,255,0.06)] hover:scale-[1.01] cursor-pointer',
        className
      )}
    >
      {children}
    </div>
  );
}
