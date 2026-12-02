import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";
import { signalBuildEnv, withSignalMaps } from "./scripts/signal/next-maps";

const isDev = process.env.NODE_ENV === 'development'

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://assets.calendly.com https://calendly.com${isDev ? " 'unsafe-eval'" : ''}`,
  // Sentry Session Replay compresses recordings on a background thread that it
  // starts from an in-memory blob: script. Without this it falls back to
  // script-src and gets blocked.
  "worker-src 'self' blob: https://unpkg.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.calendly.com https://unpkg.com https://calendly.com",
  "font-src 'self' https://assets.calendly.com",
  // Sentry and kingdom-signal (our own crash reports, src/lib/signal.ts) report errors.
  `connect-src 'self' https://unpkg.com https://kingdom-signal.tap-to-tick.workers.dev https://*.ingest.us.sentry.io https://*.ingest.sentry.io https://calendly.com https://*.calendly.com`,
  "form-action 'none'",
  // Mission page embeds YouTube; /sign embeds same-origin PDF previews (and blob:).
  `frame-src 'self' blob: https://www.youtube.com https://www.youtube-nocookie.com https://calendly.com https://*.calendly.com`,
  "base-uri 'self'",
  "object-src 'none'",
].join('; ')

// Pocket Thought's 3D model is Draco-compressed; its decoder is WebAssembly, which
// needs 'wasm-unsafe-eval' (T-487). Only that page gets it.
const pocketThoughtCsp = csp.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'")

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
]

/**
 * The Farzana pages, at their clean address on farzana.app and where they
 * live in this project. farzana.localhost is the same, for trying it on this
 * Mac (http://farzana.localhost:3148).
 */
const FARZANA_HOST = { type: 'host' as const, value: '(farzana\\.app|farzana\\.localhost)' }
const FARZANA_PAGES: [clean: string, here: string][] = [
  ['/', '/farzana'],
  ['/about', '/farzana/about'],
  ['/pricing', '/farzana/pricing'],
  ['/book', '/farzana/book'],
]

const withCsp = (policy: string) =>
  securityHeaders.map((h) => (h.key === 'Content-Security-Policy' ? { ...h, value: policy } : h))

const nextConfig: NextConfig = {
  // Thomas's phone reaches the dev server on the home network and over Tailscale.
  allowedDevOrigins: ['192.168.1.102', '100.69.115.38', 'localhost'],
  // No dev badge in the corner: it sat on the film's play button during review.
  devIndicators: false,
  // SIGNAL_*: the release and environment our crash reports name
  // (scripts/signal/next-maps.ts). Not secret: a commit id and a word.
  env: signalBuildEnv(),
  // Browser source maps, so crash reports read as our own files and lines.
  // They are never served: cut into lookup rows and deleted once the build has
  // compiled (scripts/signal/next-maps.ts).
  productionBrowserSourceMaps: true,
  experimental: {
    // Server stacks name our own files too: the server keeps its maps, and a
    // report reads them only when it is sent (src/lib/signal.ts).
    serverSourceMaps: true,
  },
  // Intelligence reads what it knows from this file at run time (T-375).
  outputFileTracingIncludes: { '/api/intelligence': ['./content/intelligence.md'] },
  images: {
    formats: ['image/avif', 'image/webp'],
    qualities: [75, 95],
  },
  async headers() {
    return [
      {
        // Not /analytics: that is the private dashboard (its own project), with its own headers.
        source: '/((?!analytics(?:/|$)|pocket-thought(?:/|$)).*)',
        headers: securityHeaders,
      },
      { source: '/pocket-thought', headers: withCsp(pocketThoughtCsp) },
      { source: '/pocket-thought/:path*', headers: withCsp(pocketThoughtCsp) },
      // /farzana is unlisted: shareable by link, kept out of search (the page and the film).
      { source: '/farzana', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/farzana/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      // Preview builds (the share link, preview.kingdom-sites.com) are copies of the site:
      // every response says noindex, so search engines keep them out. Production is unchanged.
      ...(process.env.VERCEL_ENV === 'preview'
        ? [{ source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }]
        : []),
    ]
  },
  // Links people already have in hand, typed or shared without the hyphens.
  // These used to 404; they now land on the right page.
  async redirects() {
    return [
      { source: '/jam-with-latin', destination: '/latin-game', permanent: true },
      { source: '/jamwithlatin', destination: '/latin-game', permanent: true },
      { source: '/latin', destination: '/latin-game', permanent: true },
      { source: '/latingame', destination: '/latin-game', permanent: true },
      { source: '/why-us', destination: '/mission', permanent: true },
      // The local business pitch used to live at /grow; it is the home page now.
      { source: '/grow', destination: '/', permanent: true },
      { source: '/taptotick', destination: '/tap-to-tick', permanent: true },
      { source: '/aitooling', destination: '/ai-tooling', permanent: true },
      { source: '/pricing', destination: '/get-started', permanent: true, missing: [FARZANA_HOST] },
      { source: '/seo', destination: '/', permanent: true },
      { source: '/software', destination: '/', permanent: true },
      { source: '/rochester-mn', destination: '/', permanent: true },
      // The old local SEO page; its own redirect() answered 307 (temporary),
      // which keeps the old address in Google's index.
      { source: '/local-business', destination: '/', permanent: true },
      // The work pages are one Portfolio page now; the Farzana Classroom case
      // study is its first section.
      { source: '/my-work', destination: '/portfolio', permanent: true },
      { source: '/work', destination: '/portfolio', permanent: true },
      { source: '/work/farzana', destination: '/portfolio#farzana', permanent: true },
      // Edu is now Farzana, at farzana.app. The film's end card and links
      // already shared say /edu or /farzana; temporary, since the pages move
      // from this project to the Farzana app itself at launch.
      // Guides were live for one night (#54) and are back under review; anyone
      // holding one of those links lands on the home page. Temporary (307), so
      // the addresses are free when Guides come back.
      { source: '/guides', destination: '/', permanent: false },
      { source: '/guides/:slug*', destination: '/', permanent: false },
      // The old Blog is off the site for now (T-401); the pages stay in the
      // project, but its addresses land on the home page. Temporary (307).
      { source: '/blog', destination: '/', permanent: false },
      { source: '/blog/:slug*', destination: '/', permanent: false },
      { source: '/edu', destination: 'https://farzana.app', permanent: false },
      { source: '/edu/:path*', destination: 'https://farzana.app', permanent: false },
      ...FARZANA_PAGES.flatMap(([clean, here]) => [
        // On farzana.app, the /farzana/... links the pages use go to the clean address.
        { source: here, destination: clean, permanent: false, has: [FARZANA_HOST] },
        // Anywhere else, the pages live at farzana.app now — except on a dev
        // server, where localhost:3148/farzana and the phone's link keep working.
        ...(isDev
          ? []
          : [{ source: here, destination: `https://farzana.app${clean}`, permanent: false, missing: [FARZANA_HOST] }]),
      ]),
      // www.farzana.app is farzana.app.
      {
        source: '/:path*',
        destination: 'https://farzana.app/:path*',
        permanent: true,
        has: [{ type: 'host' as const, value: 'www.farzana.app' }],
      },
    ]
  },
  // farzana.app is served from this project until the Farzana app has its own
  // production: its clean addresses show the Farzana pages, before this site's
  // own pages of the same name (/about, /pricing).
  async rewrites() {
    return {
      beforeFiles: [
        ...FARZANA_PAGES,
        // farzana.app's own robots.txt and sitemap, in place of this site's.
        ['/robots.txt', '/farzana/robots.txt'],
        ['/sitemap.xml', '/farzana/sitemap.xml'],
      ].map(([clean, here]) => ({
        source: clean,
        destination: here,
        has: [FARZANA_HOST],
      })),
      // kingdom-sites.com/analytics is Thomas's private dashboard, a separate Vercel
      // project (kingdom-analytics, basePath /analytics) behind its own sign-in.
      afterFiles: [
        { source: '/analytics', destination: 'https://kingdom-analytics.vercel.app/analytics' },
        { source: '/analytics/:path*', destination: 'https://kingdom-analytics.vercel.app/analytics/:path*' },
      ],
      fallback: [],
    }
  },
}

// Our own crash reports' maps are cut and deleted after Sentry has read them.
export default withSignalMaps(withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  // Sentry uploads the browser maps first; our own step runs after it, reads
  // the same maps, and deletes them all (scripts/signal/next-maps.ts).
  sourcemaps: { deleteSourcemapsAfterUpload: false },
}), 'kingdom-sites')
