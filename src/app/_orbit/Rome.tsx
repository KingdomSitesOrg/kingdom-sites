import { useId } from 'react'

function Colosseum() {
  return (
    <g transform="translate(31 189)">
      <path fill="#ffd387" d="M0 111V36Q106 -5 223 33V123Z" />
      <path fill="#693245" d="M0 110V40Q101 2 219 36V99Z" />
      <path
        fill="#feac66"
        d="M0 112V38L9 31V28L35 19V14L56 10V7L65 6V2Q107 -4 149 3V7L167 10V15L181 18V23L200 28V33L224 42V118Z"
      />
      <path fill="#b44e44" d="M0 112V39Q114 1 224 43V118Z" />
      <path fill="#7a3641" d="M142 3V115H224V42L200 33V28L181 23V18L167 15V10Z" />
      {Array.from({ length: 12 }, (_, i) => {
        const x = (i - 5.5) / 6
        const offset = 112 + 131 * Math.sin(x * 1.14)
        return (
          <g key={i} transform={`translate(${offset} ${24 * x * x}) scale(${1.15 - 0.6 * x * x} 1)`}>
            <path fill="#68313a" d="M-3 9h6v7h-6z" />
            {[26, 56, 87].map((y) => (
              <g key={y} transform={`translate(0 ${y})`}>
                <path fill="#40243b" d="M-7 23V8Q-6 -3 1 0Q7 1 7 8V23Z" />
                <path fill={i < 7 ? '#ffb965' : '#ce6444'} d="M-9 24V-2H9V24H6V8C6 -2 -6 -2 -6 8V24Z" />
                <path fill="#ffdf98" d="M-10 -3H10V-1H-10ZM-9 0H-7V23H-9Z" />
              </g>
            ))}
          </g>
        )
      })}
    </g>
  )
}

function Laurel() {
  return (
    <g fill="#ffda89" transform="translate(143 78)">
      {[-1, 1].map((direction) => (
        <g key={direction} transform={`scale(${direction} 1)`}>
          <path d="M-3 12Q27 11 22 -13Q29 10 -3 14Z" />
          {Array.from({ length: 8 }, (_, i) => (
            <g key={i} transform={`translate(0 -8) rotate(${-14 * i}) translate(5 20)`}>
              <path d="M0 0Q3 -6 7 -6Q5 -1 0 0M0 1Q5 0 8 4Q3 5 0 1" />
            </g>
          ))}
        </g>
      ))}
      <path d="M-10 -6L-5 -2L0 -10L5 -2L10 -6L8 3H-8ZM-8 5H8V7H-8Z" />
    </g>
  )
}

export function Rome() {
  const id = useId()
  return (
    <svg viewBox="0 0 286 380" width="286" height="380" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="#15112d" />
          <stop offset=".3" stopColor="#49345b" />
          <stop offset=".5" stopColor="#da6560" />
          <stop offset=".66" stopColor="#ffc66c" />
        </linearGradient>
        <linearGradient id={id + 'road'} x2="0" y2="1">
          <stop stopColor="#ffbb72" />
          <stop offset="1" stopColor="#17132b" />
        </linearGradient>
        <path id={id + 'pine'} d="M-2 0L-1 -25Q-11 -31 -6 -52Q-8 -60 0 -85Q6 -62 5 -54Q10 -28 1 -25L2 0Z" />
      </defs>
      <path fill={`url(#${id})`} d="M0 0H286V370H0Z" />
      <g className="ks-sun">
        <circle cx="198" cy="202" r="52" fill="#ffeb94" opacity=".18" />
        <circle cx="198" cy="202" r="37" fill="#fff6bf" />
      </g>
      <path
        fill="#ffb17b"
        d="M0 150l16 3 10 6 23 1 8 4 19 2H0ZM286 141l-32 8 -9 6 -36 5h77ZM0 196l41 -10 32 6 37 4ZM286 175l-22 4 -19 1 -30 5h71Z"
      />
      <path fill="#b55759" d="M0 210L12 204L78 230L159 229L253 217L286 195V320H0Z" />
      <path fill="#763454" d="M0 217L50 246L158 264L244 229L263 227L286 212V312H0Z" />
      <Colosseum />
      <path fill="#542539" d="M0 260L25 257L61 276L73 273L109 285L159 283L221 265L286 259V341H0Z" />
      <path fill="#361d35" d="M0 274L47 288L85 282L111 291H165L241 272L286 278V346H0Z" />
      <g fill="#22162f">
        {[6, 23, 43, 64, 222, 235, 252, 275].map((x) => (
          <use
            key={x}
            href={`#${id}pine`}
            transform={`translate(${x} 300) scale(${0.53 + Math.abs(x - 143) / 180 + (x % 3) * 0.24})`}
          />
        ))}
      </g>
      <path fill="#17132b" d="M0 268L15 271L63 301L83 295L125 303L179 298L206 306L269 273L286 268V380H0Z" />
      <path
        fill={`url(#${id}road)`}
        d="M125 291H154Q174 304 145 311Q115 320 224 349H59Q65 330 123 315Q172 300 125 291Z"
      />
      <g fill="#fff4bd">
        {Array.from({ length: 25 }, (_, i) => (
          <circle key={i} cx={(i * 73) % 286} cy={45 + ((i * 59) % 114)} r={i % 3 === 0 ? 1.3 : 0.6} />
        ))}
      </g>
      <Laurel />
      <g textAnchor="middle" fill="#ffe4a5" fontFamily="Georgia, serif">
        <text x="146" y="117" fontSize="18" letterSpacing="6">
          JAM
        </text>
        <text x="144" y="163" fontSize="51" letterSpacing="2">
          LEGIO
        </text>
      </g>
    </svg>
  )
}
