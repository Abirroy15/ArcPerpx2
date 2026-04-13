import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Toaster } from 'react-hot-toast';
import { Providers } from './providers';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['100', '200', '300', '400', '500', '600', '700', '800'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ArcPerpX | Agentic Perpetual DEX',
  description:
    'The next-generation perpetual DEX powered by AI agents. Trade anything, automate everything on ARC Testnet. Create strategies, set triggers, and let your agents execute.',
  keywords: [
    'perpetual DEX',
    'crypto trading',
    'automated strategies',
    'ARC testnet',
    'DeFi',
    'perpetuals',
    'on-chain trading',
    'agentic DEX',
  ],
  authors: [{ name: 'ArcPerpX Team' }],
  creator: 'ArcPerpX',
  publisher: 'ArcPerpX',
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://arcperpx.io',
    siteName: 'ArcPerpX',
    title: 'ArcPerpX | Agentic Perpetual DEX',
    description:
      'Trade anything. Automate everything. The first AI-native perpetual DEX on ARC Testnet.',
    images: [
      {
        url: 'https://arcperpx.io/og-image.png',
        width: 1200,
        height: 630,
        alt: 'ArcPerpX — Agentic Perpetual DEX',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@arcperpx',
    creator: '@arcperpx',
    title: 'ArcPerpX | Agentic Perpetual DEX',
    description:
      'Trade anything. Automate everything. The first AI-native perpetual DEX on ARC Testnet.',
    images: ['https://arcperpx.io/og-image.png'],
  },
  icons: {
    icon: '/favicon.ico',
    shortcut: '/favicon-16x16.png',
    apple: '/apple-touch-icon.png',
  },
  manifest: '/site.webmanifest',
  themeColor: '#0A0E1A',
  colorScheme: 'dark',
  viewport: {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 5,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
      </head>
      <body
        className={`${inter.className} bg-navy text-white antialiased overflow-x-hidden`}
        suppressHydrationWarning
      >
        <Providers>
          {children}
          <Toaster
            position="bottom-right"
            gutter={8}
            containerStyle={{ bottom: 24, right: 24 }}
            toastOptions={{
              duration: 4000,
              style: {
                background: 'rgba(17, 24, 39, 0.95)',
                color: '#FFFFFF',
                border: '1px solid rgba(255,255,255,0.08)',
                backdropFilter: 'blur(12px)',
                borderRadius: '10px',
                fontSize: '14px',
                fontFamily: 'Inter, sans-serif',
                padding: '12px 16px',
                boxShadow:
                  '0 8px 32px rgba(0,0,0,0.4), 0 0 0 1px rgba(255,255,255,0.04) inset',
              },
              success: {
                iconTheme: {
                  primary: '#00FF87',
                  secondary: 'rgba(0,0,0,0.8)',
                },
                style: {
                  background: 'rgba(0, 255, 135, 0.08)',
                  border: '1px solid rgba(0, 255, 135, 0.2)',
                },
              },
              error: {
                iconTheme: {
                  primary: '#FF3D57',
                  secondary: 'rgba(0,0,0,0.8)',
                },
                style: {
                  background: 'rgba(255, 61, 87, 0.08)',
                  border: '1px solid rgba(255, 61, 87, 0.2)',
                },
              },
              loading: {
                iconTheme: {
                  primary: '#2D7EFF',
                  secondary: 'rgba(0,0,0,0.8)',
                },
                style: {
                  background: 'rgba(45, 126, 255, 0.08)',
                  border: '1px solid rgba(45, 126, 255, 0.2)',
                },
              },
            }}
          />
        </Providers>
      </body>
    </html>
  );
}
