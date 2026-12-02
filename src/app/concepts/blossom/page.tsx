import type { Metadata, Viewport } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { Shippori_Mincho_B1, Zen_Kaku_Gothic_New } from 'next/font/google'
import LatinPartner from '@/components/cinematic/LatinPartner'
import { INQUIRE_CTA, INQUIRE_PATH } from '@/lib/contact'
import { APP_OFFER, PROCESS, QUOTE_LINE } from '@/lib/partnership'
import { PHOTOS, PROJECTS, SHOTS, type Shot } from '@/lib/work'
import BlossomCanopy from './_components/BlossomCanopy'
import DuskPainting from './_components/DuskPainting'
import FallingPetals from './_components/FallingPetals'
import PetalRest from './_components/PetalRest'
import './blossom.css'

/*
 * The Blossom concept: a possible Kingdom Sites home page, set on a street at dusk.
 *
 * The first screen is a painting made by code (see _lib/painting.ts): a teal
 * evening sky, a canopy of blossom and a dark street covered in petals. The
 * three app screens stand on that street. One button: Start a conversation.
 *
 * The flowers move with the page. The canopy sways, and parts as the first
 * screen scrolls away; a few petals fall down the whole page, stirred by
 * scrolling; petals settle on the line above each section as it arrives; and
 * a last bough lowers over the closing section. All of it sits behind the
 * words and the app screens, and all of it stays still for a visitor who has
 * asked for less motion.
 *
 * It lives only at /concepts/blossom and is kept out of search.
 */

export const metadata: Metadata = {
  title: { absolute: 'Blossom concept | Kingdom Sites' },
  description: 'A concept for the Kingdom Sites home page: the apps on a street at dusk, under a canopy of blossom.',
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

/* The three screens standing on the street in the first screen. */
const STREET_APPS = [
  {
    name: project('tap-to-tick').name,
    kind: 'Expense app for iPhone',
    href: '/tap-to-tick',
    shot: SHOTS.tapOverview,
    tall: false,
  },
  {
    name: project('latin-game').name,
    kind: 'Latin learning game for iPhone and Android',
    href: '/latin-game',
    shot: SHOTS.latinHome,
    tall: true,
  },
  {
    name: project('ruta').name,
    kind: 'Crew app for landscaping businesses',
    href: '/ruta',
    shot: SHOTS.rutaQueue,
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
    shots: [SHOTS.latinMap, SHOTS.latinCase, SHOTS.latinBoard],
  },
  {
    name: project('ruta').name,
    href: '/ruta',
    platforms: project('ruta').platforms,
    status: project('ruta').status,
    line: 'Helped build a live service-management platform for landscaping businesses, on Ruta’s team.',
    linkLabel: 'See Ruta',
    shots: [SHOTS.rutaVisit, SHOTS.rutaQueue, SHOTS.rutaTime],
  },
  {
    name: project('tap-to-tick').name,
    href: '/tap-to-tick',
    platforms: project('tap-to-tick').platforms,
    status: project('tap-to-tick').status,
    line: 'A focused iPhone expense app — log a purchase in one tap.',
    linkLabel: 'See Tap to Tick',
    shots: [SHOTS.tapLog, SHOTS.tapOverview, TAP_HISTORY],
  },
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
      {/* Behind everything else on the page: see FallingPetals.tsx. */}
      <FallingPetals />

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
        {/* The painting, in three layers: the sky and street stay still, the two halves of the canopy move. */}
        <DuskPainting part="sky" />
        <BlossomCanopy part="left" />
        <BlossomCanopy part="right" />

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
          {STREET_APPS.map((app) => (
            <li key={app.name} className={`bl-street-app${app.tall ? ' is-tall' : ''}`}>
              <Link href={app.href}>
                <span className="bl-screen" data-dusk-screen>
                  <Image
                    src={app.shot.src}
                    alt={app.shot.alt}
                    width={app.shot.w}
                    height={app.shot.h}
                    sizes="(min-width: 960px) 240px, 34vw"
                    priority
                  />
                </span>
                <span className="bl-street-words" data-dusk-quiet>
                  <span className="bl-street-name">{app.name}</span>
                  <span className="bl-street-kind">{app.kind}</span>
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

        {APP_STORIES.map((app, index) => (
          <article key={app.name} className="bl-app">
            <PetalRest seed={311 + index * 17} />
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
              {app.shots.map((shot, shotIndex) => (
                <span key={shot.src} className={`bl-screen${shotIndex === 1 ? ' is-tall' : ''}`} data-dusk-screen>
                  <Image src={shot.src} alt={shot.alt} width={shot.w} height={shot.h} sizes="(min-width: 960px) 220px, 32vw" />
                </span>
              ))}
            </div>
          </article>
        ))}

        <p className="bl-more">
          <PetalRest seed={401} count={7} />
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
        <BlossomCanopy part="closing" />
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
