'use client';

import React, { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WagmiProvider } from 'wagmi';
import { RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit';
import { createConfig, http } from 'wagmi';
import { defineChain } from 'viem';
import { injected, metaMask, walletConnect } from 'wagmi/connectors';

import '@rainbow-me/rainbowkit/styles.css';

// ─── ARC Testnet Chain Definition ────────────────────────────────────────────
export const arcTestnet = defineChain({
  id: 5042002,
  name: 'ARC Testnet',
  nativeCurrency: {
    decimals: 6,
    name: 'USDC',
    symbol: 'USDC',
  },
  rpcUrls: {
    default: {
      http: ['https://rpc.testnet.arc.network'],
      webSocket: ['wss://rpc.testnet.arc.network/ws'],
    },
    public: {
      http: ['https://rpc.testnet.arc.network'],
      webSocket: ['wss://rpc.testnet.arc.network/ws'],
    },
  },
  blockExplorers: {
    default: {
      name: 'ARC Explorer',
      url: 'https://explorer.testnet.arc.network',
    },
  },
  testnet: true,
});

// ─── Wagmi Config ─────────────────────────────────────────────────────────────
const wagmiConfig = createConfig({
  chains: [arcTestnet],
  connectors: [
    injected(),
    metaMask(),
    walletConnect({
      projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? 'arcperpx-wc-id',
    }),
  ],
  transports: {
    [arcTestnet.id]: http('https://rpc.testnet.arc.network'),
  },
  ssr: true,
});

// ─── RainbowKit Theme ─────────────────────────────────────────────────────────
const arcRainbowTheme = darkTheme({
  accentColor: '#2D7EFF',
  accentColorForeground: 'white',
  borderRadius: 'medium',
  fontStack: 'system',
  overlayBlur: 'small',
});

// Extend the theme with custom overrides
const customTheme = {
  ...arcRainbowTheme,
  colors: {
    ...arcRainbowTheme.colors,
    modalBackground: 'rgba(10, 14, 26, 0.97)',
    modalBorder: 'rgba(255,255,255,0.08)',
    menuItemBackground: 'rgba(255,255,255,0.04)',
    profileForeground: 'rgba(10, 14, 26, 0.97)',
    connectButtonBackground: '#2D7EFF',
    connectButtonBackgroundError: '#FF3D57',
    connectButtonInnerBackground: 'rgba(0,0,0,0.1)',
    connectButtonText: '#FFFFFF',
    actionButtonBorder: 'rgba(255,255,255,0.1)',
    actionButtonBorderMobile: 'rgba(255,255,255,0.1)',
    actionButtonSecondaryBackground: 'rgba(255,255,255,0.04)',
    closeButton: 'rgba(255,255,255,0.5)',
    closeButtonBackground: 'rgba(255,255,255,0.06)',
    downloadBottomCardBackground: 'rgba(15, 20, 35, 0.97)',
    downloadTopCardBackground: 'rgba(10, 14, 26, 0.97)',
    dropdownButtonBackground: 'rgba(255,255,255,0.04)',
    error: '#FF3D57',
    generalBorder: 'rgba(255,255,255,0.08)',
    generalBorderDim: 'rgba(255,255,255,0.04)',
    modalBackdrop: 'rgba(0,0,0,0.7)',
    modalText: '#FFFFFF',
    modalTextDim: '#888888',
    modalTextSecondary: '#AABBCC',
    selectedOptionBorder: 'rgba(45,126,255,0.4)',
    standby: '#FFD700',
  },
  fonts: {
    body: 'Inter, system-ui, sans-serif',
  },
  radii: {
    ...arcRainbowTheme.radii,
    modal: '16px',
    menuButton: '10px',
    connectButton: '10px',
    actionButton: '10px',
  },
};

// ─── Providers Component ──────────────────────────────────────────────────────
interface ProvidersProps {
  children: React.ReactNode;
}

export function Providers({ children }: ProvidersProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60, // 1 minute
            gcTime: 1000 * 60 * 5, // 5 minutes
            retry: 2,
            refetchOnWindowFocus: false,
          },
          mutations: {
            retry: 1,
          },
        },
      })
  );

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider
          theme={customTheme}
          modalSize="compact"
          appInfo={{
            appName: 'ArcPerpX',
            learnMoreUrl: 'https://docs.arcperpx.io',
          }}
        >
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
