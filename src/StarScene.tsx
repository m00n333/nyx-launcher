import { useId } from 'react'

// The same lunar silhouette appears in the style sample and the launch panel.
export function MaterialMoon({ sample = false }: { sample?: boolean }) {
  return (
    <svg aria-hidden="true" className={sample ? 'sample-moon' : 'material-moon'}
      x={sample ? 148 : undefined} y={sample ? 18 : undefined}
      width={sample ? 56 : '100%'} height={sample ? 56 : undefined} viewBox="0 0 240 240">
      <g className="moon-petals" fill="var(--accent)">
        <circle cx="120" cy="120" r="87" />
        {Array.from({ length: 12 }, (_, i) =>
          <circle key={i} cx="120" cy="47" r="34" transform={`rotate(${i * 30} 120 120)`} />)}
      </g>
      <g fill="var(--accent-ink)">
        <path d="M127 60A61 61 0 1 0 180 140A55 55 0 0 1 127 60Z" />
        <path className="moon-spark" d="M151 64Q154 90 177 93Q154 96 151 121Q148 96 125 93Q148 90 151 64Z" />
        <path d="M183 107Q184 117 193 118Q184 119 183 129Q182 119 173 118Q182 117 183 107Z" />
      </g>
    </svg>
  )
}

const SPARKS: { x: number; y: number; r: number; fill: string; cls: string }[] = [
  { x: 70, y: 70, r: 8, fill: '#e6a01e', cls: 'spark-1' },
  { x: 298, y: 78, r: 7, fill: 'var(--accent)', cls: 'spark-2' },
  { x: 302, y: 188, r: 6, fill: '#e6a01e', cls: 'spark-3' },
  { x: 68, y: 190, r: 5, fill: 'var(--accent)', cls: 'spark-4' },
  { x: 142, y: 38, r: 4, fill: 'var(--accent)', cls: 'spark-5' },
  { x: 240, y: 224, r: 5, fill: '#e6a01e', cls: 'spark-6' },
]

const DOTS: { x: number; y: number; r: number; fill: string; cls: string }[] = [
  { x: 46, y: 132, r: 1.7, fill: 'var(--accent)', cls: 'spark-2' },
  { x: 324, y: 134, r: 1.7, fill: '#e6a01e', cls: 'spark-4' },
  { x: 258, y: 44, r: 1.5, fill: '#e6a01e', cls: 'spark-1' },
  { x: 104, y: 226, r: 1.5, fill: 'var(--accent)', cls: 'spark-3' },
]

function fourPoint(r: number): string {
  const k = r * 0.2426
  return `0,${-r} ${k},${-k} ${r},0 ${k},${k} 0,${r} ${-k},${k} ${-r},0 ${-k},${-k}`
}

/** A ringed planet lit by the current accent. The near rim passes in front of the sphere. */
export function OrbitScene({ profile }: { profile?: string }) {
  const id = useId()
  const paint = (name: string) => `url(#${id}${name})`
  return (
    <svg className="orbit-scene" viewBox="0 0 440 360" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={id + 'halo'}>
          <stop stopColor="var(--accent)" stopOpacity=".64" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id + 'sphere'} cx=".77" cy=".8" r=".89">
          <stop stopColor="var(--rail)" />
          <stop offset=".32" stopColor="var(--rail)" />
          <stop offset=".7" stopColor="var(--accent)" />
          <stop offset=".92" stopColor="var(--rail-text)" />
          <stop offset="1" stopColor="var(--rail-text)" />
        </radialGradient>
        <linearGradient id={id + 'dust'}>
          <stop stopColor="var(--accent)" />
          <stop offset=".29" stopColor="var(--rail-text)" />
          <stop offset=".7" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--rail-text)" />
        </linearGradient>
        <clipPath id={id + 'disc'}><circle r="82" /></clipPath>
        <path id={id + 'rim'} d="M-148 0a148 33 0 1 0 296 0" />
      </defs>
      <g transform="translate(220 180)">
        <circle r="200" fill={paint('halo')} />
        <g fill="var(--rail-text)">
          {Array.from({ length: 68 }, (_, i) => (
            <circle key={i} cx={(i * 193) % 432 - 216} cy={(i * i * 19 + 27 * i) % 346 - 173}
              r={i % 5 === 0 ? 1.4 : .8} opacity={.28 + (i % 4) * .17} />
          ))}
          {[[-132, -97], [105, -112], [158, 69], [-86, 126]].map(([x, y], i) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <polygon className={`spark spark-${i + 1}`} points={fourPoint(i % 2 ? 5 : 8)} />
            </g>
          ))}
        </g>
        <g key={profile} fill="var(--rail-text)">
          <path className="orbit-meteor" d="M0 0 84-37 3 2Z" />
          <path className="orbit-meteor orbit-meteor-small" d="M0 0 48-21 2 1.5Z" />
        </g>
        <g transform="rotate(-21)" fill="none">
          <g stroke="var(--rail-text)">
            <ellipse rx="180" ry="115" strokeOpacity=".2" />
            <ellipse rx="164" ry="58" strokeOpacity=".24" />
            <ellipse className="orbit-moon" rx="180" ry="115" strokeWidth="10" strokeLinecap="round" />
            <ellipse className="orbit-moon orbit-moon-inner" rx="164" ry="58" strokeWidth="6" strokeLinecap="round" />
          </g>
          <ellipse rx="148" ry="33" stroke={paint('dust')} strokeWidth="9" opacity=".8" />
          <ellipse rx="135" ry="29" stroke="var(--rail-text)" strokeOpacity=".65" />
          <circle r="82" fill={paint('sphere')} />
          <g clipPath={paint('disc')} stroke="var(--rail-text)" opacity=".17">
            <path d="M-89-42Q0-13 89-42M-90-33Q0-4 90-33M-90 2Q0 37 90 2" strokeWidth="4" />
            <path d="M-89-38Q0-9 89-38M-90-23Q0 4 90-23M-90-19Q0 8 90-19M-85 51Q0 79 85 51" />
            <use href={'#' + id + 'rim'} stroke="var(--rail)" strokeWidth="14" transform="translate(0 10)" />
          </g>
          <use href={'#' + id + 'rim'} stroke={paint('dust')} strokeWidth="9" />
          <use href={'#' + id + 'rim'} stroke="var(--rail-text)" strokeWidth="1.5" opacity=".78" />
          <use href={'#' + id + 'rim'} transform="scale(.91 .88)" stroke="var(--rail-text)" opacity=".66" />
          <use href={'#' + id + 'rim'} transform="scale(1.05 1.21)" stroke={paint('dust')} />
        </g>
      </g>
    </svg>
  )
}

/** Moonlight on a mountain lake. The sky follows the user's accent. */
export function NightScene() {
  const id = useId()
  return (
    <svg className="night-scene" viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id + 'sky'} x2="0" y2="1">
          <stop stopColor="var(--rail)" />
          <stop offset=".58" stopColor="var(--accent)" stopOpacity=".76" />
          <stop offset="1" stopColor="var(--rail-text)" stopOpacity=".92" />
        </linearGradient>
        <linearGradient id={id + 'lake'} x2="0" y2="1">
          <stop stopColor="var(--rail-text)" stopOpacity=".78" />
          <stop offset=".42" stopColor="var(--accent)" stopOpacity=".72" />
          <stop offset="1" stopColor="var(--rail)" />
        </linearGradient>
        <path id={id + 'fir'} d="M0 0l-7 22 4-2-9 19 6-3-11 21 9-4-14 25 19-5v12h6V73l19 5L8 53l9 4L6 36l6 3-9-19 4 2Z" />
      </defs>
      <path fill={`url(#${id}sky)`} d="M0 0h800v280H0z" />
      <g fill="var(--rail-text)">
        <path d="M493 82a34 34 0 1 0 30 47 28 28 0 0 1-30-47Z" />
        <polygon points={fourPoint(9)} transform="translate(513 103)" />
        {[[238, 80], [331, 50], [383, 117], [555, 48], [638, 116], [703, 62]].map(([x, y]) =>
          <polygon key={x} points={fourPoint(4)} transform={`translate(${x} ${y})`} opacity=".82" />
        )}
        <path d="M156 105h.1m69 25h.1m67-82h.1m21 76h.1m49-45h.1m35-40h.1m17 48h.1m27-26h.1m9 76h.1m67-91h.1m43 101h.1m32-85h.1m15 50h.1m40-78h.1m12 58h.1m58-48h.1m32 69h.1" stroke="var(--rail-text)" strokeWidth="2" strokeLinecap="round" opacity=".8" />
        <path d="M217 168l65-8 43 2 82-6-44 8-63 1Zm293 14 109-16 32 3 93-4-93 12Z" opacity=".18" />
      </g>
      <g fill="var(--rail)">
        <path opacity=".34" d="M0 116l90 42 46-9 83 59 62-24 26 9 44-28 68 45 39-12 42 20 69-47 20 7 28-23 96 53 87-55v129H0Z" />
        <path opacity=".5" d="M0 164l111 30 66-32 48 26 39-7 87 46 36-9 65 32 86-47 22 3 77-68 19 12 16-6 79 52 49-41v127H0Z" />
        <path fill="var(--rail-text)" opacity=".32" d="m576 192 61-54 19 12 16-6 36 24-37-15-9 9-21-9 5 14-14-12-18 25 3-14Z" />
        <path opacity=".65" d="M0 206l106-28 36 8 61-24 53 41 45 5 73 32 63 18 42 3 80-21 73-36 32-4 86-52 50 9v125H0Z" />
        <path d="M0 231l136-19 118 16 92 31 94 18h85l103-28 50-29 122-34v106H0Z" />
      </g>
      <path d="M0 278h800v122H0z" fill={`url(#${id}lake)`} />
      <path d="M369 291h90m-62 13h26m31 8h83m-110 21h37m39 6h53m-59 30h19m-223-55h71m167-25h82m-50 24h52m-30 14h79" stroke="var(--rail)" opacity=".34" />
      <path d="M474 281h27m-23 5h14m-27 4h39m-20 5h9m-17 4h29m-36 6h15m4 3h7m-17 9h21m-20 5h8m0 9h15m-38 15h18" stroke="var(--rail-text)" strokeWidth="2" opacity=".84" />
      <g fill="var(--rail)">
        <path d="M0 251l223 8 105 27 82 10-78 7-124 15L0 314Zm800 5-65 3-98 31-52 6 49 6 166 4Z" />
        <path d="M0 251l152 24 95 56 94 16 66 27 87 26H0Zm800 5-69 36-58 6-80 54-66 16-34 32h307Z" />
        {[[201, 168, 1.8], [238, 209, 1.5], [280, 248, 1.1], [302, 265, .94], [333, 246, .56],
          [350, 262, .39], [602, 298, .68], [628, 243, 1.2], [655, 246, 1], [685, 188, 1.6],
          [719, 135, 2.2], [757, 160, 1.9], [797, 93, 2.6]].map(([x, y, s]) =>
          <use key={x} href={'#' + id + 'fir'} transform={`translate(${x} ${y}) scale(${s})`} />
        )}
      </g>
    </svg>
  )
}

/** Animated Nyx crescent and four-point star for the active build's hero panel. */
export function StarScene({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`star-scene ${className}`}
      viewBox="0 0 360 260"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <g transform="translate(180 130)">
        <g className="star-orbit">
          <ellipse rx="126" ry="92" transform="rotate(-14)" stroke="var(--line-strong)" strokeWidth="1.2" strokeDasharray="2 8" />
        </g>
      </g>

      <g transform="translate(104.5 56.5) scale(1.18)">
        <g className="star-moon">
          <path d="M68.2 14.18A50 50 0 1 0 110.91 81.29A40 40 0 1 1 68.2 14.18Z" fill="var(--accent)" />
        </g>
        <g transform="translate(90 38)">
          <g className="star-main">
            <polygon points={fourPoint(17)} fill="#e6a01e" stroke="#e6a01e" strokeWidth="3" strokeLinejoin="round" />
            <polygon points={fourPoint(7)} fill="#f4c95a" />
          </g>
        </g>
      </g>

      {SPARKS.map((s) => (
        <g key={s.cls} transform={`translate(${s.x} ${s.y})`}>
          <polygon className={`spark ${s.cls}`} points={fourPoint(s.r)} fill={s.fill} />
        </g>
      ))}
      {DOTS.map((d) => (
        <g key={d.cls + d.x} transform={`translate(${d.x} ${d.y})`}>
          <circle className={`spark ${d.cls}`} r={d.r} fill={d.fill} />
        </g>
      ))}
    </svg>
  )
}
