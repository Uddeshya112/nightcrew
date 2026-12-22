import '@fontsource-variable/anek-latin/standard.css';
import '@fontsource-variable/anek-devanagari/wght.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/parts.css';
import './styles/desk.css';
import './styles/pages.css';
import './styles/landing.css';
import './styles/studio.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.PUBLIC_URL ?? process.env.RENDER_EXTERNAL_URL ?? 'http://localhost:3000'),
  title: { default: 'Nightcrew: a YouTube crew that works while you sleep', template: '%s | Nightcrew' },
  description:
    'Six AI specialists read your YouTube analytics, study your niche, and have your next script ready by morning. Nothing moves without your yes.',
};
export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#1f2022' },
    { media: '(prefers-color-scheme: light)', color: '#e1e3e6' },
  ],
};

// Applied before the first paint. Editing software is dark, so that is the default for everyone who has not chosen.
const theme = `try{document.documentElement.dataset.theme=localStorage.getItem('nightcrew-theme')||'dark'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed string, nothing from outside goes in */}
        <script dangerouslySetInnerHTML={{ __html: theme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
