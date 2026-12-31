export type ModGraph = [string, string[]][]

// Minimize a reproducible failure by removing groups, then individual jars.
// Keep transitive dependencies even when the group being removed contains a library.
export async function isolate(graph: ModGraph, reproduce: (mods: Set<string>) => Promise<boolean>) {
  const deps = new Map(graph)
  let current = new Set(deps.keys())
  if (!current.size || !await reproduce(current)) return null
  // Repartitioning can produce the same subset again. Keep only a small
  // window of negative results, using stable indices instead of jar paths.
  const passed = new Set<string>()
  const indices = new Map(graph.map(([name], index) => [name, index]))
  let divisions = 2
  while (current.size) {
    const files = [...current]
    const chunk = Math.ceil(files.length / divisions)
    let reduced = false
    for (let i = 0; i < files.length; i += chunk) {
      const trial = new Set(current)
      for (const file of files.slice(i, i + chunk)) trial.delete(file)
      for (const file of trial) for (const dep of deps.get(file) ?? []) trial.add(dep)
      if (trial.size === current.size) continue
      const key = [...trial].map(file => indices.get(file)).sort((a, b) => Number(a) - Number(b)).join(',')
      if (passed.has(key)) continue
      if (await reproduce(trial)) {
        current = trial
        divisions = Math.max(2, divisions - 1)
        reduced = true
        break
      }
      if (passed.size === 32) passed.delete(passed.values().next().value!)
      passed.add(key)
    }
    if (!reduced) {
      if (divisions >= files.length) break
      divisions = Math.min(files.length, divisions * 2)
    }
  }
  return [...current]
}
