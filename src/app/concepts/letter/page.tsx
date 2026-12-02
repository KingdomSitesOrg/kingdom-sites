import type { Metadata, Viewport } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { Newsreader, Reenie_Beanie } from 'next/font/google'
import { GeistMono } from 'geist/font/mono'
import { INQUIRE_CTA, INQUIRE_PATH } from '@/lib/contact'
import { PHOTOS, SHOTS, type Shot } from '@/lib/work'
import './letter.css'

/*
 * The Letter concept: the home page as a short letter from Thomas.
 *
 * A one-person studio's advantage is the person, so this page drops the
 * spectacle and lets him say it plainly: who he is, what he builds, how it
 * starts. The apps are the letter's enclosures, laid beside it like prints
 * with a note in pen under each. One button: Start a conversation.
 * It lives only at /concepts/letter and is kept out of search.
 */

export const metadata: Metadata = {
  title: { absolute: 'Letter concept | Kingdom Sites' },
  description: 'A concept for the Kingdom Sites home page: a short letter from Thomas, with his apps enclosed.',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: '/concepts/letter' },
}

export const viewport: Viewport = {
  themeColor: '#F5F1E8',
  viewportFit: 'cover',
}

const serif = Newsreader({ subsets: ['latin'], style: ['normal', 'italic'], axes: ['opsz'], display: 'swap', variable: '--font-letter-serif' })
const pen = Reenie_Beanie({ subsets: ['latin'], weight: '400', display: 'swap', variable: '--font-letter-pen' })

type Enclosure = {
  name: string
  href: string
  /** The note in pen under the print. */
  note: string
  shot: Shot
}

/* The three apps enclosed with the letter. The notes say only what the site already says about each. */
const ENCLOSURES: Enclosure[] = [
  { name: 'JAM Legio', href: '/latin-game', note: 'on the App Store and Google Play', shot: SHOTS.latinHome },
  { name: 'Ruta', href: '/ruta', note: 'helped build it, on Ruta’s team', shot: SHOTS.rutaQueue },
  { name: 'Tap to Tick', href: '/tap-to-tick', note: 'log a purchase in one tap', shot: SHOTS.tapOverview },
]

function Mark() {
  return (
    <span className="lt-mark" aria-hidden="true">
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

/** A short arrow drawn in pen, pointing up at a print. */
function PenArrow() {
  return (
    <svg className="lt-pen-arrow" viewBox="0 0 28 34" aria-hidden="true">
      <path d="M15 32C11 23 12 14 14 4" />
      <path d="M7 11C10 8 12 6 14 3C17 6 19 8 22 10" />
    </svg>
  )
}

export default function LetterConcept() {
  return (
    <div className={`lt ${serif.variable} ${pen.variable} ${GeistMono.variable}`}>
      {/* The top of the page is the letterhead. */}
      <header className="lt-head">
        <Link href="#top" className="lt-brand">
          <Mark />
          <span className="lt-brand-name">Kingdom Sites</span>
        </Link>
        <nav className="lt-nav" aria-label="Pages">
          <Link href="/portfolio">Portfolio</Link>
          <Link href="/about">About</Link>
          <Link href="/ai-tooling">AI consultation</Link>
        </nav>
        <Link href={INQUIRE_PATH} className="lt-talk is-small">
          {INQUIRE_CTA}
        </Link>
      </header>

      <main className="lt-sheet" id="top">
        <div className="lt-opening">
          <p className="lt-from">
            <span>Thomas Klein</span>
            <span>Rochester, Minnesota</span>
          </p>
          <p className="lt-re">Re: the app you have in mind</p>

          <h1 className="lt-h1">
            Hello. I’m Thomas, and I build <em>custom apps.</em>
          </h1>

          <p className="lt-p">
            iPhone and Android apps, with a web portal that syncs, plus websites and AI consultation, for businesses, churches and anyone
            who needs software.
          </p>
          <p className="lt-p">
            I design, build, ship and maintain everything myself, on purpose, so you always know who you are talking to.
          </p>
        </div>

        <aside className="lt-enclosed" aria-label="Enclosed: three apps I have built">
          <p className="lt-enclosed-label">Enclosed: three apps, live today</p>
          <ul className="lt-prints">
            {ENCLOSURES.map((item) => (
              <li key={item.name} className="lt-print">
                <Link href={item.href}>
                  <span className="lt-print-shot">
                    <Image
                      src={item.shot.src}
                      alt={item.shot.alt}
                      width={item.shot.w}
                      height={item.shot.h}
                      sizes="(min-width: 1240px) 190px, (min-width: 640px) 180px, 30vw"
                      priority
                    />
                  </span>
                  <PenArrow />
                  <span className="lt-print-name">{item.name}</span>
                  <span className="lt-print-note">{item.note}</span>
                </Link>
              </li>
            ))}
          </ul>

          <figure className="lt-snapshot">
            <Image src={PHOTOS.evening.src} alt={PHOTOS.evening.alt} width={PHOTOS.evening.w} height={PHOTOS.evening.h} sizes="220px" />
            <figcaption>Thomas and Monisha</figcaption>
          </figure>
        </aside>

        <div className="lt-rest">
          <p className="lt-p">
            Three of my apps are enclosed. <Link href="/latin-game">JAM Legio</Link> is a Latin learning game for iPhone and Android, made
            in partnership with{' '}
            <a href="https://jamwithlatin.com" target="_blank" rel="noopener noreferrer">
              JAM with Latin
            </a>
            , with graphics by their own designers. <Link href="/ruta">Ruta</Link> is the crew app for landscaping businesses; I helped
            build it on Ruta’s team. <Link href="/tap-to-tick">Tap to Tick</Link> is a focused iPhone expense app.
          </p>
          <p className="lt-p">
            How it starts is simple. Tell me the idea; a few lines is plenty. You and I talk it through, and once I understand the project
            you get a clear plan and a quote. No pressure.
          </p>

          <Link href={INQUIRE_PATH} className="lt-talk">
            {INQUIRE_CTA} <Arrow />
          </Link>

          <p className="lt-signature" aria-label="Signed, Thomas">
            Thomas
          </p>
          <p className="lt-signed-by">Thomas Klein, Kingdom Sites</p>

          <p className="lt-ps">
            <span className="lt-ps-mark">P.S.</span> I also do AI consultation: how to use AI yourself, for developers, admins, and anyone
            exploring the real tooling. <Link href="/ai-tooling">AI consultation</Link>
          </p>
          <p className="lt-ps">
            <span className="lt-ps-mark">P.P.S.</span> There is more on the portfolio page: Farzana Classroom, the Delta Development
            Project and KCUPG. <Link href="/portfolio">See all my work</Link>
          </p>
        </div>
      </main>

      <footer className="lt-foot">
        <span>© 2026 Kingdom Sites · Rochester, Minnesota</span>
        <span className="lt-foot-links">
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
