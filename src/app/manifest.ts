import type { MetadataRoute } from 'next'

// Manifest do PWA (instalável na tela inicial).
// https://developer.mozilla.org/docs/Web/Manifest
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ABR-FGG',
    short_name: 'ABR-FGG',
    description: 'Gerenciador para o jogo GPRO da ABR',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#171717',
    theme_color: '#171717',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png'
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png'
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable'
      }
    ]
  }
}