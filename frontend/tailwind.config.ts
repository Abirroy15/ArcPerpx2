import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        navy: '#0A0E1A',
        electric: '#2D7EFF',
        profit: '#00FF87',
        loss: '#FF3D57',
        gold: '#FFD700',
        'navy-light': '#111827',
        'navy-border': '#1E2535',
        'text-muted': '#888888',
        'text-dim': '#555566',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Menlo', 'monospace'],
      },
      fontSize: {
        'display': ['72px', { lineHeight: '1.1', letterSpacing: '0.12em' }],
      },
      backgroundImage: {
        'grid-pattern': `
          linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px),
          linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)
        `,
        'glow-radial': 'radial-gradient(ellipse at center, rgba(45,126,255,0.15) 0%, transparent 70%)',
        'hero-gradient': 'radial-gradient(ellipse at 50% 50%, rgba(45,126,255,0.08) 0%, transparent 60%)',
      },
      backgroundSize: {
        'grid': '40px 40px',
      },
      animation: {
        'pulse-glow': 'pulse-glow 2s ease-in-out infinite',
        'price-flash-green': 'price-flash-green 0.4s ease-out',
        'price-flash-red': 'price-flash-red 0.4s ease-out',
        'float': 'float 6s ease-in-out infinite',
        'float-delayed': 'float 6s ease-in-out infinite 2s',
        'ticker-scroll': 'ticker-scroll 30s linear infinite',
        'fade-in': 'fade-in 0.5s ease-out forwards',
        'slide-up': 'slide-up 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'slide-in-right': 'slide-in-right 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'count-up': 'count-up 1s ease-out forwards',
        'terminal-cursor': 'terminal-cursor 1s step-end infinite',
        'bounce-gentle': 'bounce-gentle 2s ease-in-out infinite',
        'spin-slow': 'spin 20s linear infinite',
        'ping-slow': 'ping 2s cubic-bezier(0, 0, 0.2, 1) infinite',
      },
      keyframes: {
        'pulse-glow': {
          '0%, 100%': {
            boxShadow: '0 0 5px rgba(45,126,255,0.5), 0 0 20px rgba(45,126,255,0.2)',
          },
          '50%': {
            boxShadow: '0 0 20px rgba(45,126,255,0.8), 0 0 40px rgba(45,126,255,0.4)',
          },
        },
        'price-flash-green': {
          '0%': { backgroundColor: 'rgba(0,255,135,0.3)' },
          '100%': { backgroundColor: 'transparent' },
        },
        'price-flash-red': {
          '0%': { backgroundColor: 'rgba(255,61,87,0.3)' },
          '100%': { backgroundColor: 'transparent' },
        },
        'float': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        'ticker-scroll': {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(40px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in-right': {
          '0%': { opacity: '0', transform: 'translateX(40px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'count-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'terminal-cursor': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0' },
        },
        'bounce-gentle': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(6px)' },
        },
      },
      backdropBlur: {
        xs: '2px',
      },
      boxShadow: {
        'glow-blue': '0 0 20px rgba(45,126,255,0.4), 0 0 60px rgba(45,126,255,0.1)',
        'glow-green': '0 0 20px rgba(0,255,135,0.4), 0 0 60px rgba(0,255,135,0.1)',
        'glow-red': '0 0 20px rgba(255,61,87,0.4), 0 0 60px rgba(255,61,87,0.1)',
        'glow-gold': '0 0 20px rgba(255,215,0,0.4), 0 0 60px rgba(255,215,0,0.1)',
        'glass': '0 8px 32px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.05)',
        'card-hover': '0 16px 48px rgba(0,0,0,0.6), 0 0 0 1px rgba(45,126,255,0.2)',
      },
      borderColor: {
        'glass': 'rgba(255,255,255,0.08)',
        'glass-hover': 'rgba(255,255,255,0.15)',
      },
      spacing: {
        '18': '4.5rem',
        '88': '22rem',
        '128': '32rem',
      },
      zIndex: {
        '60': '60',
        '70': '70',
        '80': '80',
        '90': '90',
        '100': '100',
      },
      transitionTimingFunction: {
        'spring': 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};

export default config;
