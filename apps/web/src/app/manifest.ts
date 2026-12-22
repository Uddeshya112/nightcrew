import type { MetadataRoute } from 'next';

/** Lets the desk be added to a phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Nightcrew',
    short_name: 'Nightcrew',
    start_url: '/desk',
    display: 'standalone',
    background_color: '#1f2022',
    theme_color: '#1f2022',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
