import { graphite, type Look } from './people'

export function Portrait({ appearance }: { appearance: Look }) {
  const { paint, light, shell, crown, eyes, side, glasses, accent, grade, outfit } = appearance
  return (
    <svg className="portrait" viewBox="0 0 48 48" aria-hidden="true" strokeLinecap="round">
      <circle cx="24" cy="25" r="22" fill={paint} opacity=".22" />
      <path d="M9 41 Q11 32 24 32 Q37 32 39 41 Q24 53 9 41" fill={paint} />
      <path d="M16 37 L21 46 H27 L32 37" fill={shell} />
      <circle cx="24" cy="41" r={grade === 'lead' || grade === 'senior' ? 3 : 2.4} fill={accent} />
      {outfit === 'lead' && <path d="M21 37 H27 L25 45 H23Z" fill={accent} />}
      {crown === 'audio' && (
        <path d="M7 24 Q5 5 24 5 T41 24" stroke={paint} strokeWidth="3" fill="none" />
      )}
      {crown === 'leaf' && (
        <path d="M24 13Q23 3 14 3 Q12 11 24 13 Q27 1 35 3 Q35 10 24 13" fill={paint} />
      )}
      {crown === 'crest' && <rect x="19" y="4" width="10" height="9" rx="3" fill={paint} />}
      {[-1, 1].map((sign) => (
        <g key={sign} transform={`translate(24 0) scale(${sign} 1)`}>
          {crown === 'fin' && <path d="M7 13 L15 3 Q18 4 15 19" fill={paint} />}
          {(crown === 'twin' || (crown === 'aerial' && sign === side)) && (
            <>
              <path d="M8 12 L12 5" stroke={graphite} strokeWidth="2.5" />
              <circle cx="12" cy="5" r="3.3" fill={paint} />
              <circle cx="11" cy="4" r="1.1" fill={shell} />
            </>
          )}
          <rect x="14" y="18" width="7" height="12" rx="3" fill={graphite} />
          <rect x="16" y="19" width="5" height="10" rx="2" fill={paint} />
          <rect x="18" y="22" width="1.6" height="4" rx="1" fill={light} />
        </g>
      ))}
      <rect
        x="6.8"
        y="9"
        width="34.4"
        height="28"
        rx="12"
        fill={shell}
        stroke={paint}
        strokeWidth="1.5"
      />
      <rect x="9.6" y="14" width="28.8" height="20" rx="9" fill={graphite} />
      <path d="M13 21 Q14 16 21 16" stroke={shell} opacity=".25" fill="none" />
      {crown === 'peak' && <path d="M6 15 Q9 5 25 6 Q38 6 42 15 L31 17 H15Z" fill={paint} />}
      {crown === 'beret' && (
        <g transform="rotate(7 24 10)">
          <ellipse cx="24" cy="9" rx="18" ry="6" fill={paint} />
          <circle cx="21" cy="3" r="2" fill={paint} />
          <path d="M41 18L42 4" stroke="#ffc343" strokeWidth="2.5" />
        </g>
      )}
      {crown === 'radio' && (
        <>
          <path d="M9 15H39M40 19L43 5" stroke={accent} strokeWidth="2" />
          <path d="M39 24L36 29H33" stroke={graphite} strokeWidth="2.5" />
        </>
      )}
      {[18, 30].map((x) => (
        <g key={x}>
          <ellipse
            cx={x}
            cy="23"
            rx={eyes === 1 ? 3.1 : 2.4}
            ry={eyes === 3 ? 2.6 : 3.9}
            fill={light}
          />
          <circle cx={x - 0.7} cy="21.7" r="1.15" fill={shell} />
          <ellipse cx={x < 24 ? 14.5 : 33.5} cy="27" rx="1.9" ry="1" fill="#ff9c85" />
        </g>
      ))}
      {glasses !== 'none' && (
        <g fill="none" stroke={outfit === 'writer' ? paint : '#d6a24b'} strokeWidth="1.4">
          {[18, 30].map((x) => (
            <rect
              key={x}
              x={x - 5.3}
              y="17.9"
              width="10.6"
              height="10.2"
              rx={glasses === 'round' ? 5 : 1.5}
            />
          ))}
          <path d="M23 22H25" />
        </g>
      )}
      <path d="M21 28 Q24 31 27 28" stroke={light} strokeWidth="1.6" fill="none" />
    </svg>
  )
}
