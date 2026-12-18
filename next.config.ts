import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Detecta queda de conexão e reexecuta automaticamente navegações e
    // Server Actions quando a rede volta (hook useOffline + banner global).
    useOffline: true
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self';",
          },
        ],
      },
      {
        // Service worker: nunca cacheado (o browser precisa sempre da versão
        // mais recente). Sem CSP aqui de propósito: chaves duplicadas são
        // vencidas pela entry global acima, em qualquer ordem — a CSP global
        // (baseada em 'self') já vale para o SW.
        source: '/sw.js',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/javascript; charset=utf-8'
          },
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate'
          },
          {
            key: 'Service-Worker-Allowed',
            value: '/'
          }
        ]
      },
    ]
  },
};

export default nextConfig;