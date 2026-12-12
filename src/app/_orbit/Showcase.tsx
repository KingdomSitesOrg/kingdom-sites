'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type TouchEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, List, X } from '@phosphor-icons/react'
import SiteSearch from '@/components/search/SiteSearch'
import LatinPartner from '@/components/cinematic/LatinPartner'
import { INQUIRE_PATH, INQUIRE_CTA } from '@/lib/contact'
import { REQUEST_CTA, REQUEST_PATH } from '@/lib/request'
import { Phone, previews, type App } from './Previews'
import { Sky } from './Sky'
import s from './orbit.module.css'

const projects = [
  {
    app: 'legio',
    platform: 'iPhone + Android',
    description:
      'Students lead a legion from Rōma to Gallia. Each of the thirteen stops teaches a new piece of Latin grammar.',
    href: '/latin-game',
    link: 'Explore the game',
  },
  {
    app: 'classes',
    platform: 'Online classroom',
    description: 'Teachers organize Latin lessons and quizzes. Students practice vocabulary and verb endings.',
    href: INQUIRE_PATH,
    link: 'Discuss a classroom app',
  },
  {
    app: 'map',
    platform: 'Interactive map',
    description:
      'Kansas City churches can find local communities by language or neighborhood, then filter the map for places to meet.',
    href: '/portfolio/kcupg',
    link: 'See the map project',
  },
  {
    app: 'tick',
    platform: 'iPhone',
    description: 'Log a purchase in one tap, check spending by category and share a budget with another person.',
    href: '/tap-to-tick',
    link: 'Explore Tap to Tick',
  },
  {
    app: 'sign',
    platform: 'Web',
    description: 'Send a PDF agreement and collect a signature online.',
    href: '/sign/pricing',
    link: 'See Sign plans',
  },
] as const

function Brand() {
  return (
    <a className={s.brand} href="#top">
      <svg width="36" height="32" viewBox="0 0 36 32" fill="currentColor" aria-hidden="true">
        <path d="M2 7l9 8 7-13 7 13 9-8-4 16H6zm5 19h22l-1 3H8z" />
      </svg>
      Kingdom Sites
    </a>
  )
}

function Header() {
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  return (
    <header
      className={s.header}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setOpen(false)
          toggle.current?.focus()
        }
      }}
    >
      <Brand />
      <div className={s.tools}>
        <SiteSearch onOpen={() => setOpen(false)} />
        <Link className={s.contact} href={INQUIRE_PATH}>
          Let’s talk <ArrowUpRight />
        </Link>
        <button
          ref={toggle}
          className={s.toggle}
          type="button"
          aria-controls="site-links"
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <List />}
        </button>
      </div>
      <nav id="site-links" data-open={open} onClick={() => setOpen(false)} aria-label="Main">
        <a href="#work">Work</a>
        <Link href="/about">About</Link>
        <Link href="/mission">Mission</Link>
        <Link href="/media">Media</Link>
      </nav>
    </header>
  )
}

function Carousel() {
  const [index, setIndex] = useState(0)
  const start = useRef({ x: 0, y: 0 })
  const app = projects[index].app
  const change = (direction: number) =>
    setIndex((current) => (current + direction + projects.length) % projects.length)
  function swipe(event: TouchEvent) {
    const touch = event.changedTouches[0]
    const distance = touch.clientX - start.current.x
    const vertical = touch.clientY - start.current.y
    if (Math.abs(distance) > Math.max(55, Math.abs(vertical))) change(distance > 0 ? -1 : 1)
  }

  return (
    <div
      className={s.carousel}
      role="group"
      aria-label="App previews"
      onTouchStart={(event) => {
        start.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }
      }}
      onTouchEnd={swipe}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') change(1)
        if (event.key === 'ArrowLeft') change(-1)
      }}
    >
      <div className={s.floating}>
        <div key={app} className={s.arrival}>
          <Phone app={app} />
        </div>
      </div>
      <div className={s.controls}>
        <button type="button" aria-label="Previous app" onClick={() => change(-1)}>
          <ArrowLeft />
        </button>
        <a href={`#${app}`} aria-live="polite">
          {previews[app].name}
          <span aria-hidden="true">
            {projects.map((project) => (
              <i key={project.app} data-active={project.app === app} />
            ))}
          </span>
        </a>
        <button type="button" aria-label="Next app" onClick={() => change(1)}>
          <ArrowRight />
        </button>
      </div>
    </div>
  )
}

function Intro() {
  const hero = useRef<HTMLElement>(null)
  useEffect(() => {
    const element = hero.current!
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    function pointer(event: PointerEvent) {
      if (motion.matches || event.pointerType !== 'mouse') return
      element.style.setProperty('--drift', String(event.clientX / innerWidth - 0.5))
      element.style.setProperty('--lift', String(event.clientY / innerHeight - 0.5))
    }
    element.addEventListener('pointermove', pointer)
    return () => element.removeEventListener('pointermove', pointer)
  }, [])
  return (
    <section id="top" className={s.hero} ref={hero}>
      <Sky />
      <Header />
      <div className={s.intro}>
        <div className={s.copy}>
          <h1>
            Custom
            <br />
            mobile <em>apps.</em>
          </h1>
          <p>
            I’m{' '}
            <Link id="maker" href="/about">
              Thomas Klein
            </Link>
            . I design and build apps for iPhone, Android and the web.
          </p>
          <Link href={INQUIRE_PATH} className={s.primary}>
            Start a project <ArrowUpRight />
          </Link>
        </div>
        <Carousel />
      </div>
      <a className={s.explore} href="#work">
        <ArrowDown /> Explore the work
      </a>
    </section>
  )
}

function ProjectArt({ app }: { app: App }) {
  return (
    <div aria-hidden="true" className={s.art}>
      <svg viewBox="-400 -400 800 800" fill="none" stroke="currentColor">
        {Array.from({ length: 32 }, (_, i) => {
          switch (app) {
            case 'classes':
              return (
                <rect
                  key={i}
                  x="-230"
                  y="-230"
                  width="460"
                  height="460"
                  rx="70"
                  transform={`rotate(${i * 2}) translate(${i * 2} 0)`}
                />
              )
            case 'map':
              return (
                <ellipse
                  key={i}
                  rx={300}
                  ry={Math.round(300 * Math.sin(i / 20))}
                  transform={i % 2 ? 'rotate(90)' : undefined}
                />
              )
            case 'tick':
              return (
                <circle
                  key={i}
                  r={168 + i * 5}
                  strokeDasharray={i % 4 === 0 ? '3 6' : '450 50'}
                  transform={`rotate(${i * 8})`}
                />
              )
            case 'sign':
              return <ellipse key={i} rx={333 - i * 2} ry={96 + i * 3} transform={`rotate(${i * -6})`} />
            case 'legio':
              return (
                <ellipse
                  key={i}
                  rx={335 - i * 3}
                  ry={123 + i * 3}
                  transform={`rotate(${i * 4}) translate(${i * 2} 0)`}
                />
              )
          }
        })}
        <circle r="350" strokeDasharray="1 10" />
        <circle cx="350" r="8" fill="currentColor" />
        <circle cx="-285" cy="203" r="4" fill="currentColor" />
      </svg>
      <div className={s.satellite} />
    </div>
  )
}

function Work() {
  return (
    <section id="work" aria-label="Selected work" className={s.work}>
      {projects.map(({ app, platform, description, href, link }) => (
        <article key={app} id={app} data-app={app} className={s.project}>
          <div className={s.details}>
            <p className={s.platform}>{platform}</p>
            <h2>{previews[app].name}</h2>
            <p className={s.description}>{description}</p>
            <Link href={href} className={s.more}>
              {link} <ArrowUpRight />
            </Link>
            {app === 'legio' && <LatinPartner className={s.credit} />}
          </div>
          <div className={s.demo}>
            <ProjectArt app={app} />
            <div className={s.phone}>
              <Phone app={app} detailed />
            </div>
          </div>
        </article>
      ))}
    </section>
  )
}

function Closing() {
  return (
    <footer id="talk" className={s.footer}>
      <div className={s.close}>
        <h2>
          Tell me about <em>your app.</em>
        </h2>
        <div>
          <Link className={s.primary} href={INQUIRE_PATH}>
            {INQUIRE_CTA} <ArrowUpRight />
          </Link>
          <Link className={s.more} href={REQUEST_PATH}>
            {REQUEST_CTA} <ArrowUpRight />
          </Link>
        </div>
      </div>
      <nav aria-label="More from Kingdom Sites">
        <Brand />
        <div>
          <Link href="/portfolio">Portfolio</Link>
          <Link href="/portfolio/delta">Delta Development Project</Link>
          <Link href="/prayer">Prayer</Link>
          <Link href="/ministry">Ministry</Link>
        </div>
        <div>
          <Link href="/about">About Thomas</Link>
          <Link href="/ai-tooling">AI consultation</Link>
          <Link href="/refer">Refer someone</Link>
        </div>
        <div>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </div>
      </nav>
    </footer>
  )
}

export default function Showcase() {
  return (
    <div className={s.home}>
      <Intro />
      <Work />
      <Closing />
    </div>
  )
}
