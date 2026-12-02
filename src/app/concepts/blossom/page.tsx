import type { CSSProperties } from 'react'
import type { Metadata, Viewport } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { Shippori_Mincho_B1, Zen_Kaku_Gothic_New } from 'next/font/google'
import LatinPartner from '@/components/cinematic/LatinPartner'
import { INQUIRE_CTA, INQUIRE_PATH } from '@/lib/contact'
import { APP_OFFER, PROCESS, QUOTE_LINE } from '@/lib/partnership'
import { PHOTOS, PROJECTS, SHOTS, type Shot } from '@/lib/work'
import DuskPainting from './_components/DuskPainting'
import StringLights from './_components/StringLights'
import './blossom.css'

/*
 * The Blossom concept: a possible Kingdom Sites home page, set on a street at dusk.
 *
 * The first screen is a painting made by code (see _lib/painting.ts): a teal
 * evening sky, a canopy of blossom, a strand of string lights and a dark
 * street. The three app screens stand on that street like lit windows, and
 * the painting puts their light on the ground under them. One button: Start
 * a conversation. It lives only at /concepts/blossom and is kept out of search.
 */

export const metadata: Metadata = {
  title: { absolute: 'Blossom concept | Kingdom Sites' },
  description: 'A concept for the Kingdom Sites home page: the apps as lit windows on a street at dusk.',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: '/concepts/blossom' },
}

export const viewport: Viewport = {
  themeColor: '#27103c',
  viewportFit: 'cover',
}

const serif = Shippori_Mincho_B1({ subsets: ['latin'], weight: ['500', '700', '800'], display: 'swap', variable: '--font-blossom-serif' })
const sans = Zen_Kaku_Gothic_New({ subsets: ['latin'], weight: ['400', '500', '700'], display: 'swap', variable: '--font-blossom-sans' })

function project(slug: string) {
  const found = PROJECTS.find((candidate) => candidate.slug === slug)
  if (!found) throw new Error(`No project called ${slug} in src/lib/work.ts`)
  return found
}

/* The three screens on the street. `glow` is the colour each one throws on the ground. */
const WINDOWS = [
  {
    name: project('tap-to-tick').name,
    kind: 'Expense app for iPhone',
    href: '/tap-to-tick',
    shot: SHOTS.tapOverview,
    glow: '#dbe8ff',
    tall: false,
  },
  {
    name: project('latin-game').name,
    kind: 'Latin learning game for iPhone and Android',
    href: '/latin-game',
    shot: SHOTS.latinHome,
    glow: '#f6e2b4',
    tall: true,
  },
  {
    name: project('ruta').name,
    kind: 'Crew app for landscaping businesses',
    href: '/ruta',
    shot: SHOTS.rutaQueue,
    glow: '#eaf3e6',
    tall: false,
  },
]

type AppStory = {
  name: string
  href: string
  platforms: string
  status: string
  line: string
  linkLabel: string
  partner?: boolean
  /** The colour its screens throw on the street. */
  glow: string
  shots: Shot[]
}

const TAP_HISTORY: Shot = { src: '/tap-to-tick/history.jpg', alt: 'Tap to Tick, the history of purchases', w: 644, h: 1400 }

/* Each app's sentence is the site's own (src/lib/partnership.ts, APP_PROOF). */
const APP_STORIES: AppStory[] = [
  {
    name: project('latin-game').name,
    href: '/latin-game',
    platforms: project('latin-game').platforms,
    status: project('latin-game').status,
    line: 'A Latin learning game for iPhone and Android: curriculum, play, and a reason for students to come back every day.',
    linkLabel: 'See JAM Legio',
    partner: true,
    glow: '#f6e2b4',
    shots: [SHOTS.latinMap, SHOTS.latinCase, SHOTS.latinBoard],
  },
  {
    name: project('ruta').name,
    href: '/ruta',
    platforms: project('ruta').platforms,
    status: project('ruta').status,
    line: 'Helped build a live service-management platform for landscaping businesses, on Ruta’s team.',
    linkLabel: 'See Ruta',
    glow: '#eaf3e6',
    shots: [SHOTS.rutaVisit, SHOTS.rutaQueue, SHOTS.rutaTime],
  },
  {
    name: project('tap-to-tick').name,
    href: '/tap-to-tick',
    platforms: project('tap-to-tick').platforms,
    status: project('tap-to-tick').status,
    line: 'A focused iPhone expense app — log a purchase in one tap.',
    linkLabel: 'See Tap to Tick',
    glow: '#dbe8ff',
    shots: [SHOTS.tapLog, SHOTS.tapOverview, TAP_HISTORY],
  },
]

/* Petals that drift down the first screen. Each one: where it starts across the
   screen, how long it takes to fall, how late it starts, and how big it is. */
const DRIFTING_PETALS = [
  { left: '6%', seconds: 19, wait: -3, size: 9 },
  { left: '17%', seconds: 26, wait: -14, size: 7 },
  { left: '29%', seconds: 22, wait: -8, size: 10 },
  { left: '38%', seconds: 30, wait: -21, size: 6 },
  { left: '47%', seconds: 24, wait: -11, size: 8 },
  { left: '58%', seconds: 28, wait: -5, size: 7 },
  { left: '66%', seconds: 21, wait: -17, size: 10 },
  { left: '77%', seconds: 27, wait: -9, size: 8 },
  { left: '86%', seconds: 23, wait: -19, size: 6 },
  { left: '94%', seconds: 29, wait: -2, size: 9 },
]

function Mark() {
  return (
    <span className="bl-mark" aria-hidden="true">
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

function TalkButton() {
  return (
    <Link href={INQUIRE_PATH} className="bl-talk">
      {INQUIRE_CTA} <Arrow />
    </Link>
  )
}

export default function BlossomConcept() {
  return (
    <div className={`bl ${serif.variable} ${sans.variable}`}>
      <header className="bl-header">
        <Link href="#top" className="bl-brand">
          <Mark />
          <span className="bl-brand-name">
            Kingdom Sites
            <span className="bl-brand-by">by Thomas Klein</span>
          </span>
        </Link>
        <nav className="bl-nav" aria-label="Pages">
          <Link href="#work">Portfolio</Link>
          <Link href="/about">About</Link>
          <Link href="/ai-tooling">AI consultation</Link>
        </nav>
        <Link href={INQUIRE_PATH} className="bl-header-talk">
          {INQUIRE_CTA}
        </Link>
      </header>

      <section className="bl-hero" id="top">
        <DuskPainting />

        <div className="bl-drift" aria-hidden="true">
          {DRIFTING_PETALS.map((petal) => (
            <i
              key={petal.left}
              style={
                {
                  '--left': petal.left,
                  '--seconds': `${petal.seconds}s`,
                  '--wait': `${petal.wait}s`,
                  '--size': `${petal.size}px`,
                } as CSSProperties
              }
            />
          ))}
        </div>

        <div className="bl-hero-copy">
          <h1 className="bl-h1">
            I build <span className="bl-nowrap">custom apps.</span>
          </h1>
          <p className="bl-lede" data-dusk-quiet>
            iPhone and Android apps, with a web portal that syncs, plus websites and AI consultation. Designed, built and looked after by
            one person: Thomas Klein.
          </p>
          <TalkButton />
          <p className="bl-quote-line" data-dusk-quiet>
            {QUOTE_LINE}
          </p>
        </div>

        <ul className="bl-street" aria-label="Apps I have built">
          {WINDOWS.map((lit) => (
            <li key={lit.name} className={`bl-window${lit.tall ? ' is-tall' : ''}`}>
              <Link href={lit.href}>
                <span className="bl-screen" data-dusk-window={lit.glow}>
                  <Image
                    src={lit.shot.src}
                    alt={lit.shot.alt}
                    width={lit.shot.w}
                    height={lit.shot.h}
                    sizes="(min-width: 960px) 240px, 34vw"
                    priority
                  />
                </span>
                <span className="bl-window-words" data-dusk-quiet>
                  <span className="bl-window-name">{lit.name}</span>
                  <span className="bl-window-kind">{lit.kind}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="bl-work" id="work" aria-labelledby="bl-work-title">
        <div className="bl-head">
          <h2 id="bl-work-title" className="bl-h2">
            {APP_OFFER.title}
          </h2>
          <p className="bl-head-sub">{APP_OFFER.sub}</p>
        </div>

        {APP_STORIES.map((app) => (
          <article key={app.name} className="bl-app">
            <div className="bl-app-words">
              <p className="bl-app-facts">
                <span>{app.platforms}</span>
                <span className="bl-app-status">{app.status}</span>
              </p>
              <h3 className="bl-app-name">{app.name}</h3>
              <p className="bl-app-line">{app.line}</p>
              {app.partner ? <LatinPartner className="bl-partner" /> : null}
              <Link href={app.href} className="bl-link">
                {app.linkLabel} <Arrow />
              </Link>
            </div>
            <div className="bl-app-shots">
              <DuskPainting part="street" />
              {app.shots.map((shot, index) => (
                <span key={shot.src} className={`bl-screen${index === 1 ? ' is-tall' : ''}`} data-dusk-window={app.glow}>
                  <Image src={shot.src} alt={shot.alt} width={shot.w} height={shot.h} sizes="(min-width: 960px) 220px, 32vw" />
                </span>
              ))}
            </div>
          </article>
        ))}

        <p className="bl-more">
          Websites and platforms too: Farzana Classroom, the Delta Development Project and KCUPG.{' '}
          <Link href="/portfolio" className="bl-link">
            See all my work <Arrow />
          </Link>
        </p>
      </section>

      <section className="bl-start" aria-labelledby="bl-start-title">
        <figure className="bl-photo">
          <Image
            src={PHOTOS.evening.src}
            alt={PHOTOS.evening.alt}
            width={PHOTOS.evening.w}
            height={PHOTOS.evening.h}
            sizes="(min-width: 960px) 420px, 88vw"
          />
          <figcaption>Thomas and Monisha</figcaption>
        </figure>

        <div className="bl-start-words">
          <h2 id="bl-start-title" className="bl-h2">
            {PROCESS.title}
          </h2>
          <p className="bl-head-sub">{PROCESS.sub}</p>

          <ol className="bl-steps">
            {PROCESS.steps.map((step) => (
              <li key={step.title}>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>

          <p className="bl-maker">
            I design, build, ship and maintain everything myself, on purpose, so you always know who you are talking to. I am married to my
            wife Monisha, and love serving others.{' '}
            <Link href="/about" className="bl-link">
              About <Arrow />
            </Link>
          </p>
        </div>
      </section>

      <section className="bl-close" aria-labelledby="bl-close-title">
        <DuskPainting part="street" />
        <StringLights />
        <h2 id="bl-close-title" className="bl-close-title">
          Yours could be next.
        </h2>
        <p className="bl-close-line">A custom app, a matching web app or website, or AI put to work: tell me what you have in mind.</p>
        <TalkButton />
      </section>

      <footer className="bl-foot">
        <span>© 2026 Kingdom Sites · Rochester, Minnesota</span>
        <span className="bl-foot-links">
          <Link href="/ai-tooling">AI consultation</Link>
          <Link href="/prayer">Prayer</Link>
          <Link href={INQUIRE_PATH}>{INQUIRE_CTA}</Link>
        </span>
        <span>
          A concept page. <Link href="/">The live site</Link>
        </span>
      </footer>
    </div>
  )
}
