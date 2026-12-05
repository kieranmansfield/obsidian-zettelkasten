import type { App, TFile } from 'obsidian'
import { getFileTitle } from './fileHelpers'

/** One value of a property and the notes that carry it */
export interface PropertyValue {
  label: string
  /** Link target when the value is a [[link]], e.g. a theme note */
  link: string | null
  files: TFile[]
}

/** A frontmatter value as a label and, for "[[target|alias]]", its link target */
export function parseValue(raw: unknown): { label: string; link: string | null } | null {
  if (typeof raw === 'number' || typeof raw === 'boolean') return { label: String(raw), link: null }
  if (typeof raw !== 'string' || !raw.trim()) return null
  const m = /^\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]$/.exec(raw.trim())
  if (!m) return { label: raw.trim(), link: null }
  const link = m[1].trim()
  return { label: m[2]?.trim() || link.split('/').pop()!, link }
}

/** Links group by the note they resolve to (or their last path segment); plain values by text */
function groupKey(app: App, value: { label: string; link: string | null }, from: TFile): string {
  if (!value.link) return value.label.toLowerCase()
  const dest = app.metadataCache.getFirstLinkpathDest?.(value.link, from.path)
  return `[[${(dest?.path ?? value.link.split('/').pop()!).toLowerCase()}`
}

/**
 * The values `property` takes across `files`, A to Z, each with its notes by title.
 * Values match without regard to case; list properties put a note under each of their values.
 */
export function groupByProperty(app: App, files: TFile[], property: string): PropertyValue[] {
  const groups = new Map<string, PropertyValue>()
  for (const file of files) {
    const raw: unknown = app.metadataCache.getFileCache(file)?.frontmatter?.[property]
    for (const item of [raw].flat()) {
      const value = parseValue(item)
      if (!value) continue
      const key = groupKey(app, value, file)
      const group = groups.get(key) ?? { ...value, files: [] }
      if (!group.files.includes(file)) group.files.push(file)
      groups.set(key, group)
    }
  }
  const byTitle = (a: TFile, b: TFile) => getFileTitle(app, a).localeCompare(getFileTitle(app, b))
  return [...groups.values()]
    .map((g) => ({ ...g, files: g.files.sort(byTitle) }))
    .sort((a, b) => a.label.localeCompare(b.label))
}
