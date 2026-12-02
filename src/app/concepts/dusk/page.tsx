import type { Metadata, Viewport } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { GeistSans } from 'geist/font/sans'
import { GeistMono } from 'geist/font/mono'
import { RutaPhoneShot } from '@/components/BuildMocks'
import { INQUIRE_CTA, INQUIRE_PATH } from '@/lib/contact'
import { AI_CONSULT, PROCESS } from '@/lib/partnership'
import './dusk.css'

/*
 * The Dusk concept: a calmer home page for a one-person studio.
 * Night-blue ground, lantern orange, a soft rose and a dusk blue.
 * Real app screens lead, there is one main button, and the mural survives
 * only as the four-tile mark and a thin row of tiles between sections.
 * It lives only at /concepts/dusk and is kept out of search.
 */

export const metadata: Metadata = {
  title: { absolute: 'Dusk concept | Kingdom Sites' },
  description: 'A concept for the Kingdom Sites home page.',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: '/concepts/dusk' },
}

export const viewport: Viewport = {
  themeColor: '#0B1020',
}

const HERO_SHOTS = [
  { src: '/tap-to-tick/overview.jpg', alt: 'Tap to Tick, the overview screen' },
  { src: '/latin-game/map.jpg', alt: 'JAM Legio, the journey map' },
  { src: '/latin-game/home.jpg', alt: 'JAM Legio, the home screen' },
]

type ShowcaseApp = {
  name: string
  href: string
  kind: string
  line: string
  shot?: { src: string; alt: string }
  ruta?: boolean
}

const SHOWCASE: ShowcaseApp[] = [
  {
    name: 'JAM Legio',
    href: '/latin-game',
    kind: 'iPhone and Android',
    line: 'A Latin learning game: curriculum, play, and a reason for students to come back every day.',
    shot: { src: '/latin-game/leaderboard.jpg', alt: 'JAM Legio, the leaderboard' },
  },
  {
    name: 'Tap to Tick',
    href: '/tap-to-tick',
    kind: 'iPhone',
    line: 'A focused expense app. Log a purchase in one tap.',
    shot: { src: '/tap-to-tick/log.jpg', alt: 'Tap to Tick, logging a purchase' },
  },
  {
    name: 'Ruta',
    href: '/ruta',
    kind: 'Mobile and web',
    line: 'Helped build a live service-management platform for landscaping businesses, on Ruta’s team.',
    ruta: true,
  },
]

const MORE_WORK = [
  { name: 'KCUPG', href: 'https://kcupgs.com', line: 'A community dashboard for Kansas City.' },
  {
    name: 'Delta Development Project',
    href: 'https://deltadevelopmentproject.com',
    line: 'A website for communities in Bangladesh.',
  },
]

function Mark() {
  return (
    <span className="dk-mark" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}

/* The one piece of the mural kept on purpose: a thin, quiet row of tiles. */
function TileSeam() {
  return <div className="dk-seam" aria-hidden="true" />
}

export default function DuskHome() {
  return (
    <div className={`dk ${GeistSans.variable} ${GeistMono.variable}`}>
      <header className="dk-nav">
        <Link href="/concepts/dusk" className="dk-brand">
          <Mark />
          <span>
            Kingdom Sites
            <span className="dk-by">by Thomas Klein</span>
          </span>
        </Link>
        <nav className="dk-links" aria-label="Main">
          <Link href="#work">Work</Link>
          <Link href="/about">About</Link>
          <Link href="/ai-tooling">AI consultation</Link>
        </nav>
        <Link href={INQUIRE_PATH} className="dk-btn dk-btn-small">
          {INQUIRE_CTA}
        </Link>
      </header>

      <main>
        <section className="dk-hero">
          <div className="dk-glow dk-glow-rose" aria-hidden="true" />
          <div className="dk-glow dk-glow-lantern" aria-hidden="true" />
          <div className="dk-wrap dk-hero-grid">
            <div className="dk-hero-copy">
              <p className="dk-eyebrow">Custom apps · one developer</p>
              <h1>
                I build the app
                <br />
                <em>you keep describing.</em>
              </h1>
              <p className="dk-lede">
                iPhone and Android apps, the web portal behind them, and websites. Designed, built,
                shipped and looked after by me, Thomas.
              </p>
              <div className="dk-actions">
                <Link href={INQUIRE_PATH} className="dk-btn">
                  {INQUIRE_CTA}
                </Link>
                <Link href="#work" className="dk-textlink">
                  See my work <span aria-hidden="true">↓</span>
                </Link>
              </div>
            </div>

            <div className="dk-phones">
              {HERO_SHOTS.map((shot, i) => (
                <span key={shot.src} className={`dk-phone ${i === 1 ? 'dk-phone-mid' : 'dk-phone-side'}`}>
                  <Image
                    src={shot.src}
                    alt={shot.alt}
                    width={360}
                    height={780}
                    priority={i === 1}
                    sizes="(min-width: 1024px) 220px, 34vw"
                  />
                </span>
              ))}
            </div>
          </div>
        </section>

        <TileSeam />

        <section id="work" className="dk-section">
          <div className="dk-wrap">
            <h2>Apps I have built.</h2>
            <p className="dk-sub">Real products, live today, and still looked after.</p>

            <ul className="dk-cards">
              {SHOWCASE.map((app) => (
                <li key={app.name}>
                  <Link href={app.href} className="dk-card">
                    <span className="dk-card-shot">
                      {app.shot ? (
                        <Image src={app.shot.src} alt={app.shot.alt} width={360} height={780} sizes="200px" />
                      ) : (
                        <RutaPhoneShot scene="portal" fill />
                      )}
                    </span>
                    <span className="dk-card-text">
                      <span className="dk-card-kind">{app.kind}</span>
                      <span className="dk-card-name">{app.name}</span>
                      <span className="dk-card-line">{app.line}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            <ul className="dk-more">
              {MORE_WORK.map((site) => (
                <li key={site.name}>
                  <a href={site.href}>
                    <strong>{site.name}</strong> {site.line}
                  </a>
                </li>
              ))}
              <li>
                <Link href="/portfolio">
                  <strong>All my work</strong> <span aria-hidden="true">→</span>
                </Link>
              </li>
            </ul>
          </div>
        </section>

        <TileSeam />

        <section className="dk-section">
          <div className="dk-wrap">
            <h2>{PROCESS.title}</h2>
            <p className="dk-sub">{PROCESS.sub}</p>
            <ol className="dk-steps">
              {PROCESS.steps.map((step) => (
                <li key={step.title}>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </li>
              ))}
            </ol>
            <div className="dk-center">
              <Link href={INQUIRE_PATH} className="dk-btn">
                {INQUIRE_CTA}
              </Link>
            </div>
          </div>
        </section>

        <section className="dk-band">
          <div className="dk-wrap dk-band-inner">
            <div>
              <h2>{AI_CONSULT.homeTitle}</h2>
              <p className="dk-sub">{AI_CONSULT.homeSub}</p>
            </div>
            <Link href="/ai-tooling" className="dk-btn dk-btn-quiet">
              AI consultation
            </Link>
          </div>
        </section>
      </main>

      <footer className="dk-foot">
        <div className="dk-wrap dk-foot-inner">
          <span>
            <Mark /> © 2026 Kingdom Sites · Rochester, Minnesota
          </span>
          <span className="dk-foot-links">
            <Link href="/prayer">Prayer</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href={INQUIRE_PATH}>{INQUIRE_CTA}</Link>
          </span>
        </div>
      </footer>
    </div>
  )
}
