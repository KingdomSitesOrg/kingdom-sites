import type { CSSProperties } from 'react'
import type { Metadata, Viewport } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import LatinPartner from '@/components/cinematic/LatinPartner'
import { INQUIRE_CTA, INQUIRE_PATH } from '@/lib/contact'
import { APP_OFFER, PROCESS, QUOTE_LINE } from '@/lib/partnership'
import { PROJECTS, SHOTS, type Shot } from '@/lib/work'
import { MURAL_FONTS } from '../mural/_lib/fonts'
import TileName from './_components/TileName'
import TileWall from './_components/TileWall'
import { WALLS, type AppKey } from './_lib/walls'
import './inlay.css'

/*
 * The Inlay concept: the mural, by day.
 *
 * It keeps what makes the mural the studio's own (square tiles, the four-tile
 * mark, the wide blocky lettering, one orange and one blue) and turns the
 * wall to the work: the first screen is a tiled wall in daylight with three
 * real app screens set into it, a plain sentence about what Thomas builds and
 * one button. The name in tiles is still there, small, as the wall's signature.
 * It lives only at /concepts/inlay and is kept out of search.
 */

export const metadata: Metadata = {
  title: { absolute: 'Inlay concept | Kingdom Sites' },
  description: 'A concept for the Kingdom Sites home page: the mural by day, with the apps set into the tiled wall.',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: '/concepts/inlay' },
}

export const viewport: Viewport = {
  themeColor: '#0A0C12',
  viewportFit: 'cover',
}

function project(slug: string) {
  const found = PROJECTS.find((candidate) => candidate.slug === slug)
  if (!found) throw new Error(`No project called ${slug} in src/lib/work.ts`)
  return found
}

/* The three screens set into the wall. Where each one sits is in _lib/walls.ts. */
const INLAYS: { key: AppKey; name: string; kind: string; href: string; shot: Shot }[] = [
  { key: 'tap', name: project('tap-to-tick').name, kind: 'Expense app for iPhone', href: '/tap-to-tick', shot: SHOTS.tapOverview },
  { key: 'jam', name: project('latin-game').name, kind: 'Latin learning game', href: '/latin-game', shot: SHOTS.latinHome },
  { key: 'ruta', name: project('ruta').name, kind: 'Landscaping crew app', href: '/ruta', shot: SHOTS.rutaQueue },
]

/** Tells the stylesheet where a screen sits on each of the three walls. */
function wallSpots(key: AppKey): CSSProperties {
  return {
    '--narrow-column': WALLS.narrow.screens[key].column,
    '--narrow-row': WALLS.narrow.screens[key].row,
    '--middle-column': WALLS.middle.screens[key].column,
    '--middle-row': WALLS.middle.screens[key].row,
    '--wide-column': WALLS.wide.screens[key].column,
    '--wide-row': WALLS.wide.screens[key].row,
  } as CSSProperties
}

type IndexRow = {
  name: string
  href: string
  chips: string[]
  /** The last chip gets the blinking tile that says it is live. */
  live: boolean
  line: string
  partner?: boolean
  linkLabel: string
  phones?: Shot[]
  window?: Shot
}

const TAP_HISTORY: Shot = { src: '/tap-to-tick/history.jpg', alt: 'Tap to Tick, the history of purchases', w: 644, h: 1400 }

function chips(slug: string): string[] {
  const found = project(slug)
  return [found.kind, found.platforms, found.status]
}

/* The index: the four pieces the live home page shows, each in the site's own words. */
const INDEX: IndexRow[] = [
  {
    name: project('latin-game').name,
    href: '/latin-game',
    chips: chips('latin-game'),
    live: true,
    line: 'A Latin learning game for iPhone and Android: curriculum, play, and a reason for students to come back every day.',
    partner: true,
    linkLabel: 'See JAM Legio',
    phones: [SHOTS.latinMap, SHOTS.latinCase, SHOTS.latinBoard],
  },
  {
    name: project('ruta').name,
    href: '/ruta',
    chips: chips('ruta'),
    live: true,
    line: 'The crew app for landscaping businesses. I helped build it on Ruta’s team.',
    linkLabel: 'See Ruta',
    phones: [SHOTS.rutaVisit, SHOTS.rutaQueue, SHOTS.rutaTime],
  },
  {
    name: project('tap-to-tick').name,
    href: '/tap-to-tick',
    chips: chips('tap-to-tick'),
    live: true,
    line: project('tap-to-tick').line,
    linkLabel: 'See Tap to Tick',
    phones: [SHOTS.tapLog, SHOTS.tapOverview, TAP_HISTORY],
  },
  {
    name: project('farzana').name,
    href: '/portfolio/farzana-classroom',
    chips: chips('farzana'),
    live: false,
    line: 'Someone asked me to build them custom classroom software. Now it’s coming to life.',
    linkLabel: 'See Farzana Classroom',
    window: SHOTS.appClass,
  },
]

function Mark() {
  return (
    <span className="in-mark" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}

function Arrow() {
  return <span aria-hidden="true">→</span>
}

export default function InlayConcept() {
  return (
    <div className={`in ${MURAL_FONTS}`}>
      <header className="in-header">
        <Link href="#top" className="in-brand">
          <Mark />
          <span className="in-brand-name">
            Kingdom Sites
            <span className="in-brand-by">by Thomas Klein</span>
          </span>
        </Link>
        <nav className="in-nav" aria-label="Pages">
          <Link href="#work">Portfolio</Link>
          <Link href="/about">About</Link>
          <Link href="/ai-tooling">AI consultation</Link>
        </nav>
        {/* On a phone the button uses the live site's short words, "Talk to me". */}
        <Link href={INQUIRE_PATH} className="in-header-talk">
          <span className="in-wide-only">{INQUIRE_CTA}</span>
          <span className="in-narrow-only">Talk to me</span>
        </Link>
      </header>

      <section className="in-wall" id="top" aria-labelledby="in-title">
        <div className="in-wall-inner">
          <div className="in-copy">
            <h1 id="in-title" className="in-h1">
              Custom{' '}
              <span className="in-nowrap">
                apps
                <span className="in-stop" aria-hidden="true" />
                <span className="in-sr">.</span>
              </span>
            </h1>
            <p className="in-lede">
              I’m Thomas. I design and build iPhone and Android apps, the web portal behind them, and websites.
            </p>
            <Link href={INQUIRE_PATH} className="in-talk">
              {INQUIRE_CTA} <Arrow />
            </Link>
            <p className="in-quote-line">{QUOTE_LINE}</p>
          </div>

          <div className="in-board">
            <TileWall wall={WALLS.narrow} />
            <TileWall wall={WALLS.middle} />
            <TileWall wall={WALLS.wide} />

            <div className="in-grid">
              <p className="in-grid-label">{APP_OFFER.title}</p>

              {INLAYS.map((app) => (
                <Link key={app.key} href={app.href} className="in-inlay" style={wallSpots(app.key)}>
                  <span className="in-screen">
                    <Image src={app.shot.src} alt={app.shot.alt} fill sizes="(min-width: 1100px) 16vw, (min-width: 640px) 23vw, 36vw" priority />
                  </span>
                  <span className="in-plate">
                    <span className="in-plate-name">{app.name}</span>
                    <span className="in-plate-kind">{app.kind}</span>
                  </span>
                </Link>
              ))}

              {/* The wall's signature: the name in tiles, on one line where there is room and stacked where there is not. */}
              <TileName lines="one" className="in-signature is-one-line" tileColor="#8E929A" stopColor="#F2581C" />
              <TileName lines="two" className="in-signature is-two-lines" tileColor="#8E929A" stopColor="#F2581C" />
            </div>
          </div>
        </div>
      </section>

      <section className="in-index" id="work" aria-labelledby="in-index-title">
        <div className="in-index-head">
          <h2 id="in-index-title" className="in-h2">
            Portfolio
          </h2>
          <p className="in-index-sub">{APP_OFFER.sub}</p>
        </div>

        <ol className="in-rows">
          {INDEX.map((row, index) => (
            <li key={row.name} className="in-row">
              <span className="in-row-number" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>

              <div className="in-row-words">
                <h3 className="in-row-name">{row.name}</h3>
                <ul className="in-chips">
                  {row.chips.map((chip, chipIndex) => (
                    <li key={chip} className={`in-chip${row.live && chipIndex === row.chips.length - 1 ? ' is-live' : ''}`}>
                      {chip}
                    </li>
                  ))}
                </ul>
                <p className="in-row-line">{row.line}</p>
                {row.partner ? <LatinPartner className="in-partner" /> : null}
                <Link href={row.href} className="in-link">
                  {row.linkLabel} <Arrow />
                </Link>
              </div>

              {row.phones ? (
                <div className="in-row-phones">
                  {row.phones.map((shot) => (
                    <span key={shot.src} className="in-row-phone">
                      <Image src={shot.src} alt={shot.alt} width={shot.w} height={shot.h} sizes="(min-width: 960px) 150px, 28vw" />
                    </span>
                  ))}
                </div>
              ) : null}

              {row.window ? (
                <div className="in-row-window">
                  <span className="in-window-bar" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <span>{row.name}</span>
                  </span>
                  <Image
                    src={row.window.src}
                    alt={row.window.alt}
                    width={row.window.w}
                    height={row.window.h}
                    sizes="(min-width: 960px) 500px, 92vw"
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ol>

        <p className="in-index-more">
          <Link href="/portfolio" className="in-link">
            See all my work <Arrow />
          </Link>
        </p>
      </section>

      <section className="in-close" aria-labelledby="in-close-title">
        <div className="in-close-ask">
          <h2 id="in-close-title" className="in-close-title">
            Yours could be next<span className="in-stop" aria-hidden="true" />
            <span className="in-sr">.</span>
          </h2>
          <p className="in-close-line">A custom app, a matching web app or website, or AI put to work: tell me what you have in mind.</p>
          <Link href={INQUIRE_PATH} className="in-talk is-on-ink">
            {INQUIRE_CTA} <Arrow />
          </Link>
        </div>

        <div className="in-close-how">
          <h3 className="in-how-title">{PROCESS.title}</h3>
          <ol className="in-steps">
            {PROCESS.steps.map((step) => (
              <li key={step.title}>
                <strong>{step.title}</strong>
                <span>{step.body}</span>
              </li>
            ))}
          </ol>
          <p className="in-maker">
            I design, build, ship and maintain everything myself, on purpose, so you always know who you are talking to.{' '}
            <Link href="/about">About</Link>
          </p>
        </div>
      </section>

      <footer className="in-foot">
        <TileName lines="one" className="in-foot-name" tileColor="#1C202C" stopColor="#F2581C" />
        <div className="in-foot-row">
          <span>© 2026 Kingdom Sites · Rochester, Minnesota</span>
          <span className="in-foot-links">
            <Link href="/ai-tooling">AI consultation</Link>
            <Link href="/prayer">Prayer</Link>
            <Link href={INQUIRE_PATH}>{INQUIRE_CTA}</Link>
          </span>
          <span>
            A concept page. <Link href="/">The live site</Link>
          </span>
        </div>
      </footer>
    </div>
  )
}
