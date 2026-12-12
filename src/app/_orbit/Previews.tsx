'use client'

import { useId, useLayoutEffect, useRef, useState } from 'react'
import {
  Bank,
  BookOpen,
  Check,
  Compass,
  ForkKnife,
  MapPin,
  PenNib,
  ShoppingCart,
  Trophy,
} from '@phosphor-icons/react'
import { Rome } from './Rome'
import s from './previews.module.css'

type ScreenProps = { active: boolean }

function Legio({ active }: ScreenProps) {
  return (
    <div className={s.legio}>
      <Rome />
      <div className={s.word}>
        <span>Word of the day</span>
        <strong>proximē</strong>
        <em aria-hidden="true">{active ? 'nearest' : '•   •   •'}</em>
      </div>
      <div className={s.gold}>{active ? 'Hide translation' : 'Show translation'}</div>
      <div className={s.tabs}>
        <Bank weight="fill" />
        <Compass />
        <Trophy />
      </div>
    </div>
  )
}

function CaseChallenge() {
  const [answer, setAnswer] = useState('')
  const correct = 'portibus'
  return (
    <div className={s.challenge}>
      <Rome />
      <div className={s.quiz}>
        <p>Choose the dative plural of</p>
        <strong>portus</strong>
        <em>harbor, port</em>
        <div className={s.answers}>
          {['portus', 'portū', 'portūs', correct].map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={answer === option}
              data-correct={option === correct}
              onClick={() => setAnswer(option)}
            >
              {option}
            </button>
          ))}
        </div>
        <p aria-live="polite">{answer && (answer === correct ? 'Correct!' : 'Try again')}</p>
      </div>
    </div>
  )
}

function Classes({ active }: ScreenProps) {
  return (
    <div className={s.classes}>
      <div className={s.title}>
        JAM Classes <BookOpen weight="duotone" />
      </div>
      <div className={s.classArt}>
        <Bank size={148} weight="duotone" />
      </div>
      <strong>Latin</strong>
      <div className={s.progress}>
        <span />
      </div>
      {['Vocabulary', 'Verb endings', 'Review', 'Quiz'].map((item, index) => (
        <div key={item} className={s.lesson}>
          <span>{index === 0 || (index === 1 && active) ? <Check weight="bold" /> : index + 1}</span>
          {item}
        </div>
      ))}
      <div className={s.action}>{active ? 'Undo' : 'Complete lesson'}</div>
    </div>
  )
}

function MapScreen() {
  const streets = useId()
  return (
    <div className={s.map}>
      <svg viewBox="0 0 286 600" aria-hidden="true">
        <defs>
          <pattern id={streets} width="39" height="32" patternUnits="userSpaceOnUse">
            <path stroke="white" strokeWidth="2" fill="none" d="M0 0H39V32H0ZM13 0V32M26 0V32M0 16H39" />
          </pattern>
        </defs>
        <path
          fill="#bbe7c7"
          d="M0 0H145L109 119L52 150L83 202L0 265ZM286 600H30L48 462L178 418L211 347L286 305Z"
        />
        <path fill={`url(#${streets})`} d="M0 0H286V600H0Z" />
        <g fill="none" strokeLinecap="round">
          <path
            stroke="#74c4e9"
            strokeWidth="16"
            d="M-8 179C60 170 76 310 121 263S169 200 211 219S275 242 301 196"
          />
          <path
            stroke="#fff"
            strokeWidth="6"
            d="M99 0L97 177L161 283L169 370L143 509V600M0 382L76 362L124 290H286M0 142H210L275 358L196 544H0M0 301L192 325L286 350"
          />
        </g>
        <text x="140" y="299" textAnchor="middle" fontSize="22" fontWeight="600" fill="#283d4a">
          Kansas City
        </text>
      </svg>
      <div className={s.mapTitle}>
        KCUPG <MapPin weight="fill" />
      </div>
      {[
        [43, 202],
        [189, 243],
        [99, 341],
        [226, 307],
        [155, 392],
        [47, 405],
      ].map(([x, y], index) => (
        <MapPin
          key={x}
          weight="fill"
          className={s.pin}
          style={{ left: x, top: y, animationDelay: `${index * 70}ms` }}
        />
      ))}
      <div className={s.filters}>
        <strong>Places</strong>
        <span>
          <ForkKnife /> Restaurants <i />
        </span>
        <span>
          <ShoppingCart /> Grocers <i />
        </span>
      </div>
    </div>
  )
}

function Tick({ active }: ScreenProps) {
  return (
    <div className={s.tick}>
      <div className={s.title}>
        Tap to Tick <Check weight="bold" />
      </div>
      <p>July 2026</p>
      <div className={s.donut}>
        <b>{active ? '$11,619.35' : '$2,380.65'}</b>
      </div>
      <strong>{active ? 'Accounts' : 'Spending by category'}</strong>
      {active ? (
        <>
          <div className={s.balance}>
            Checking <b>$2,624.60</b>
          </div>
          <div className={s.balance}>
            Savings <b>$8,900.00</b>
          </div>
          <div className={s.balance}>
            Wallet cash <b>$94.75</b>
          </div>
        </>
      ) : (
        ['Bills', 'Groceries', 'Dining'].map((item) => (
          <div key={item} className={s.category}>
            {item}
            <i />
          </div>
        ))
      )}
      <div className={s.action}>{active ? 'View spending' : 'View accounts'}</div>
    </div>
  )
}

function Sign({ active }: ScreenProps) {
  return (
    <div className={s.sign}>
      <div className={s.title}>
        Sign <PenNib weight="duotone" />
      </div>
      <div className={s.paper}>
        <strong>Agreement</strong>
        <div />
        <div />
        <div />
        <svg viewBox="0 0 175 70" aria-hidden="true">
          <path
            pathLength="1"
            d="M10 52Q84 -38 51 26T35 46Q58 60 83 21Q90 11 73 51L100 27Q86 53 112 39T133 37L161 29M18 65L144 49"
            fill="none"
            stroke="#4434aa"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
        Signature
      </div>
      <div className={s.action}>{active ? 'Clear signature' : 'Sign here'}</div>
    </div>
  )
}

export const previews = {
  legio: { name: 'JAM Legio', Screen: Legio, result: 'Nearest', action: 'Translate proximē' },
  classes: {
    name: 'JAM Classes',
    Screen: Classes,
    result: 'Verb endings complete',
    action: 'Toggle lesson completion',
  },
  map: {
    name: 'KCUPG',
    Screen: MapScreen,
    result: 'Showing grocers',
    action: 'Switch between restaurants and grocers',
  },
  tick: {
    name: 'Tap to Tick',
    Screen: Tick,
    result: 'Checking, savings and wallet cash',
    action: 'Switch between spending and accounts',
  },
  sign: {
    name: 'Sign',
    Screen: Sign,
    result: 'Sample signature drawn',
    action: 'Draw or clear a sample signature',
  },
}

export type App = keyof typeof previews

export function Phone({ app, detailed = false }: { app: App; detailed?: boolean }) {
  const quiz = detailed && app === 'legio'

  const [active, setActive] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = frame.current!
    const resize = () => element.style.setProperty('--scale', String(element.offsetWidth / 310))
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const { Screen, action, name } = previews[app]
  return (
    <div ref={frame} className={s.device}>
      <div className={s.phone} data-active={active}>
        <div className={s.glass} aria-hidden={!quiz}>
          <div className={s.status} aria-hidden="true">
            9:41
            <svg width="55" height="14" viewBox="0 0 55 14" fill="currentColor">
              <path d="M0 9h3v4H0zm4 -2h3v6H4zm4 -3h3v9H8zm4 -3h3v12h-3zM19 5q7 -7 14 0l-7 8zM38 3h15v9H38zm16 3h1v4h-1z" />
            </svg>
          </div>
          {quiz ? <CaseChallenge /> : <Screen active={active} />}
        </div>
        {!quiz && (
          <button
            className={s.hit}
            type="button"
            aria-label={`${name} preview. ${action}`}
            aria-pressed={active}
            onClick={() => setActive(!active)}
          />
        )}
        {!quiz && (
          <span className="sr-only" role="status">
            {active ? previews[app].result : ''}
          </span>
        )}
      </div>
    </div>
  )
}
