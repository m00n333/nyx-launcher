type VoxelKind = 'rock' | 'ore' | 'stone'

const MINI_W = 9
const MINI_D = 4.5
const MINI_H = 8

function miniCube(key: string, cx: number, cy: number, kind: VoxelKind) {
  return (
    <g key={key} className={`vx vx-${kind}`}>
      <polygon
        className="vx-top"
        points={`${cx},${cy - MINI_D} ${cx + MINI_W},${cy} ${cx},${cy + MINI_D} ${cx - MINI_W},${cy}`}
      />
      <polygon
        className="vx-left"
        points={`${cx - MINI_W},${cy} ${cx},${cy + MINI_D} ${cx},${cy + MINI_D + MINI_H} ${cx - MINI_W},${cy + MINI_H}`}
      />
      <polygon
        className="vx-right"
        points={`${cx},${cy + MINI_D} ${cx + MINI_W},${cy} ${cx + MINI_W},${cy + MINI_H} ${cx},${cy + MINI_D + MINI_H}`}
      />
    </g>
  )
}

/** Three-block glyph that marks empty lists and panels. */
export function EmptyBlocks({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`empty-glyph rock-vanilla ${className}`}
      width="48"
      height="36"
      viewBox="0 0 48 36"
      aria-hidden="true"
    >
      <g shapeRendering="crispEdges">
        {miniCube('a', 16, 12, 'stone')}
        {miniCube('b', 32, 12, 'rock')}
        {miniCube('c', 24, 20, 'ore')}
      </g>
    </svg>
  )
}
