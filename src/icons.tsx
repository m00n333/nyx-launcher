import { useId, type ReactNode, type SVGProps } from 'react'

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  size?: number
}

function Svg({ size = 16, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  )
}

/** Isometric block used as a build glyph. */
export function BlockMark({ size = 22, className = '' }: { size?: number; className?: string }) {
  return (
    <svg className={`cube ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <polygon className="cube-top" points="12,2 22,7 12,12 2,7" />
      <polygon className="cube-left" points="2,7 12,12 12,22 2,17" />
      <polygon className="cube-right" points="22,7 12,12 12,22 22,17" />
    </svg>
  )
}

const NYX_STAR = '90,22 93.89,34.11 106,38 93.89,41.89 90,54 86.11,41.89 74,38 86.11,34.11'

/** Nyx brand mark: neon «Луна» tile — a glowing indigo crescent with a gold star. */
export function NyxMark({ size = 22, className = '' }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '')
  const maskId = `nyx-moon-mask-${uid}`
  const moonId = `nyx-moon-fill-${uid}`
  const glowId = `nyx-glow-${uid}`
  const blurId = `nyx-glow-blur-${uid}`

  return (
    <svg
      className={`nyx-mark ${className}`}
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="128" height="128">
          <circle cx="64" cy="64" r="50" fill="#fff" />
          <circle cx="86" cy="50" r="40" fill="#000" />
        </mask>
        <linearGradient id={moonId} x1="30" y1="16" x2="98" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#c1baff" />
          <stop offset="0.5" stopColor="#8a7dff" />
          <stop offset="1" stopColor="#6558e0" />
        </linearGradient>
        <radialGradient
          id={glowId}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(236 268) scale(240)"
        >
          <stop offset="0" stopColor="#7b70ff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#7b70ff" stopOpacity="0" />
        </radialGradient>
        <filter
          id={blurId}
          x="-50"
          y="-50"
          width="228"
          height="228"
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur stdDeviation="12" />
        </filter>
      </defs>
      <rect width="512" height="512" rx="108" fill="#0c0a1c" />
      <rect width="512" height="512" rx="108" fill={`url(#${glowId})`} />
      <g transform="translate(57.60 51.20) scale(3.2)" opacity="0.75" filter={`url(#${blurId})`}>
        <circle cx="64" cy="64" r="50" fill="#756af0" mask={`url(#${maskId})`} />
        <polygon points={NYX_STAR} fill="#ffd166" stroke="#ffd166" strokeWidth="3" strokeLinejoin="round" />
      </g>
      <g transform="translate(57.60 51.20) scale(3.2)">
        <circle className="nyx-moon" cx="64" cy="64" r="50" fill={`url(#${moonId})`} mask={`url(#${maskId})`} />
        <polygon
          className="nyx-star"
          points={NYX_STAR}
          fill="#ffd166"
          stroke="#ffd166"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
}

export function IconBuilds(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z" />
      <path d="m4 7.5 8 4.5 8-4.5" />
      <path d="M12 12v9" />
    </Svg>
  )
}

export function IconContent(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <path d="M16.5 13.5v6M13.5 16.5h6" />
    </Svg>
  )
}

export function IconModpacks(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 8h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V8Z" />
      <path d="M3 4h18v4H3z" />
      <path d="M10 12h4" />
    </Svg>
  )
}

export function IconAccounts(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </Svg>
  )
}

export function IconSkins(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M8.5 4 4 6.5 6 10l2-1v10h8V9l2 1 2-3.5L15.5 4a3.7 3.7 0 0 1-7 0Z" />
    </Svg>
  )
}

export function IconWorlds(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17" />
      <path d="M12 3.5c3 2.8 3 14.2 0 17-3-2.8-3-14.2 0-17Z" />
    </Svg>
  )
}

export function IconServers(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="4" y="5" width="16" height="6" rx="2" />
      <rect x="4" y="13" width="16" height="6" rx="2" />
      <path d="M8 8h.01M8 16h.01" />
    </Svg>
  )
}

export function IconSettings(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5 7h8M19 7h.01M5 17h.01M11 17h8" />
      <circle cx="16" cy="7" r="2.2" />
      <circle cx="8" cy="17" r="2.2" />
    </Svg>
  )
}

export function IconPlay(p: IconProps) {
  return (
    <Svg {...p} stroke="none">
      <path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" />
    </Svg>
  )
}

export function IconStop(p: IconProps) {
  return (
    <Svg {...p} stroke="none">
      <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
    </Svg>
  )
}

export function IconMinus(p: IconProps) {
  return <Svg {...p}><path d="M5 12h14" /></Svg>
}

export function IconPlus(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  )
}

export function IconFolder(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v7.5A1.5 1.5 0 0 1 19 18.5H5A1.5 1.5 0 0 1 3.5 17V7.5Z" />
    </Svg>
  )
}

export function IconFile(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20V4a.5.5 0 0 1 .5-.5Z" />
      <path d="M14 3.5V8h4" />
      <path d="M9 12h6M9 16h6" />
    </Svg>
  )
}

export function IconCopy(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="8" y="8" width="11" height="11" rx="2" />
      <path d="M5 15V6a1 1 0 0 1 1-1h9" />
    </Svg>
  )
}

export function IconPencil(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m4.5 19.5.9-3.6L15.8 5.5a1.8 1.8 0 0 1 2.6 2.6L8.1 18.6l-3.6.9Z" />
      <path d="m14.5 6.8 2.7 2.7" />
    </Svg>
  )
}

export function IconTrash(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4.5 7h15" />
      <path d="M9 7V5.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V7" />
      <path d="M6.5 7 7.4 20a1 1 0 0 0 1 .9h7.2a1 1 0 0 0 1-.9L17.5 7" />
      <path d="M10 11v6M14 11v6" />
    </Svg>
  )
}

export function IconRefresh(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4.5V9H15" />
    </Svg>
  )
}

export function IconExternal(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M14 4h6v6" />
      <path d="m20 4-9 9" />
      <path d="M18 13v5.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H11" />
    </Svg>
  )
}

export function IconX(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Svg>
  )
}

export function IconSearch(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </Svg>
  )
}

export function IconDownload(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 4v11" />
      <path d="m7.5 11 4.5 4.5 4.5-4.5" />
      <path d="M5 20h14" />
    </Svg>
  )
}

export function IconUpload(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 16V5" />
      <path d="m7.5 9.5 4.5-4.5 4.5 4.5" />
      <path d="M5 20h14" />
    </Svg>
  )
}

export function IconCheck(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Svg>
  )
}

export function IconChevronLeft(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m14.5 6-6 6 6 6" />
    </Svg>
  )
}

export function IconChevronRight(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m9.5 6 6 6-6 6" />
    </Svg>
  )
}

export function IconMicrosoft(p: IconProps) {
  return (
    <Svg {...p} stroke="none">
      <rect x="4" y="4" width="7" height="7" rx="1" fill="currentColor" />
      <rect x="13" y="4" width="7" height="7" rx="1" fill="currentColor" />
      <rect x="4" y="13" width="7" height="7" rx="1" fill="currentColor" />
      <rect x="13" y="13" width="7" height="7" rx="1" fill="currentColor" />
    </Svg>
  )
}

export function IconLogin(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14" />
      <path d="m10 8 4 4-4 4" />
      <path d="M14 12H4" />
    </Svg>
  )
}
