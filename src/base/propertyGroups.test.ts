import { describe, expect, it, vi } from 'vitest'
import type { App, TFile } from 'obsidian'
import { groupByProperty, hasValue, parseValue } from './propertyGroups'

// obsidian has no runtime code outside the app; fileHelpers only needs it for getAllTags
vi.mock('obsidian', () => ({ getAllTags: () => [] }))

const note = (basename: string, frontmatter: object) => ({ basename, frontmatter })
const files = [
  note('b', { theme: ['[[Themes/Time (Theme)]]', '[[Death (Theme)|Death]]'] }),
  note('a', { theme: '[[time (theme)]]' }),
  note('c', { theme: [] }),
  note('d', { domain: 'Business' }),
]
const app = {
  metadataCache: {
    getFileCache: (f: { frontmatter: object }) => ({ frontmatter: f.frontmatter }),
  },
} as unknown as App

describe('parseValue', () => {
  it('reads links, aliases and plain values', () => {
    expect(parseValue('[[Themes/Time (Theme)]]')).toEqual({
      label: 'Time (Theme)',
      link: 'Themes/Time (Theme)',
    })
    expect(parseValue('[[Death (Theme)|Death]]')).toEqual({ label: 'Death', link: 'Death (Theme)' })
    expect(parseValue('Business')).toEqual({ label: 'Business', link: null })
    expect(parseValue(3)).toEqual({ label: '3', link: null })
    expect(parseValue('')).toBeNull()
    expect(parseValue(null)).toBeNull()
  })
})

describe('groupByProperty', () => {
  it('groups notes under each value, A to Z, ignoring case', () => {
    const groups = groupByProperty(app, files as unknown as TFile[], 'theme')
    expect(groups.map((g) => [g.label, g.files.map((f) => f.basename)])).toEqual([
      ['Death', ['b']],
      ['Time (Theme)', ['a', 'b']],
    ])
  })

  it('returns nothing for a property no note has', () => {
    expect(groupByProperty(app, files as unknown as TFile[], 'missing')).toEqual([])
  })
})

describe('hasValue', () => {
  const typed = (type: unknown) => note('n', { type }) as unknown as TFile

  it('matches a plain value, a list item or a link, ignoring case', () => {
    expect(hasValue(app, typed('permanent'), 'type', 'Permanent')).toBe(true)
    expect(hasValue(app, typed(['fleeting', 'theme']), 'type', 'theme')).toBe(true)
    expect(hasValue(app, typed('[[Types/Theme|Theme]]'), 'type', 'theme')).toBe(true)
    expect(hasValue(app, typed('[[Theme]]'), 'type', '[[theme]]')).toBe(true)
  })

  it('needs the whole value, and the property', () => {
    expect(hasValue(app, typed('permanent-ish'), 'type', 'permanent')).toBe(false)
    expect(hasValue(app, typed(undefined), 'type', 'permanent')).toBe(false)
    expect(hasValue(app, typed('permanent'), 'type', '')).toBe(false)
  })
})
