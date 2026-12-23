import { loaderId, type ContentKind, type Profile } from './api'

const SHADER_LOADERS = new Set(['fabric', 'quilt', 'forge', 'neoforge'])

/** Content types the build's loader can actually load. */
export function supportedContentKinds(profile: Profile): ContentKind[] {
  const loader = loaderId(profile)
  const kinds: ContentKind[] = []
  if (loader !== 'vanilla') kinds.push('mod')
  kinds.push('resourcepack')
  if (SHADER_LOADERS.has(loader)) kinds.push('shader')
  kinds.push('datapack')
  return kinds
}
