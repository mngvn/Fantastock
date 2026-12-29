import type { MetadataRoute } from 'next';

/** Lets people add Fantastock to their Home Screen, which iPhones need for notifications. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Fantastock',
    short_name: 'Fantastock',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#1f3fd6',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
