import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/hanken-grotesk';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/mukta/400.css';
import '@fontsource/mukta/600.css';
import './styles/base.css';
import './styles/desk.css';
import './styles/landing.css';
import './styles/studio.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: { default: 'Nightcrew: a YouTube crew that works while you sleep', template: '%s | Nightcrew' },
  description: 'Six AI specialists read your YouTube analytics, study your niche, and have your next script ready by morning. Nothing moves without your yes.',
};
export const viewport: Viewport = { themeColor: '#05060b' };

// The Studio starts on paper, the desk at night. Each remembers its own choice.
const theme = `(function(){var s=location.pathname.indexOf('/studio')===0,t;try{t=localStorage.getItem(s?'studio-theme':'theme')}catch(e){}document.documentElement.dataset.theme=t||(s?'day':'night')})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="night" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: theme }} /></head>
      <body>{children}</body>
    </html>
  );
}
