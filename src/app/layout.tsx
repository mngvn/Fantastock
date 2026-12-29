import '@fontsource-variable/sofia-sans';
import '@fontsource-variable/sofia-sans-extra-condensed';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: { default: 'Fantastock', template: '%s · Fantastock' },
  description:
    'Fantasy leagues for the stock market. Draft stocks with friends, set your lineup and win the week. Pretend money only.',
};
export const viewport: Viewport = { themeColor: '#1f3fd6', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
