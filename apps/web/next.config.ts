import type { NextConfig } from 'next';

const csp = [
  "default-src 'self'",
  "img-src 'self' data: blob: https://i.ytimg.com https://yt3.ggpht.com https://yt3.googleusercontent.com",
  "style-src 'self' 'unsafe-inline'",
  // Next.js inlines small bootstrapping scripts.
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "font-src 'self'",
  // The Studio talks to Gemini straight from the browser with the visitor's own key.
  "connect-src 'self' https://generativelanguage.googleapis.com",
  "media-src 'self'",
  "frame-ancestors 'none'",
  "form-action 'self' https://accounts.google.com",
  "base-uri 'self'",
].join('; ');

export default {
  poweredByHeader: false,
  transpilePackages: ['@nightcrew/core'],
  serverExternalPackages: ['postgres'],
  experimental: { serverActions: { bodySizeLimit: '1mb' } },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
} satisfies NextConfig;
