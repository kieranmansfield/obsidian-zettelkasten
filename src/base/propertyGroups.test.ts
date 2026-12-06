import { describe, expect, it, vi } from 'vitest'
import type { App, TFile } from 'obsidian'
import {
  groupByProperty,
  hasValue,
  nestSequences,
  parseValue,
  passesTypeFilter,
} from './propertyGroups'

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

  it('groups web addresses by site when asked, leaving links and text alone', () => {
    const sourced = [
      note('a', { sources: ['https://www.goodreads.com/book/1', '[[Highlights]]'] }),
      note('b', { sources: 'https://goodreads.com/book/2' }),
      note('c', { sources: 'A book' }),
    ] as unknown as TFile[]
    const labels = (bySite: boolean) =>
      groupByProperty(app, sourced, 'sources', bySite).map((g) => [g.label, g.files.length])
    expect(labels(true)).toEqual([
      ['A book', 1],
      ['goodreads.com', 2],
      ['Highlights', 1],
    ])
    expect(labels(false)).toHaveLength(4)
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

describe('passesTypeFilter', () => {
  const typed = (type: unknown) => note('n', { type }) as unknown as TFile

  it('allows any type when both lists are empty', () => {
    expect(passesTypeFilter(app, typed('source'), {})).toBe(true)
    expect(passesTypeFilter(app, typed(undefined), { includeTypes: [], excludeTypes: [] })).toBe(
      true
    )
  })

  it('white list keeps only the listed types, list-valued types included', () => {
    const f = { includeTypes: ['zettel', 'Literature'] }
    expect(passesTypeFilter(app, typed('literature'), f)).toBe(true)
    expect(passesTypeFilter(app, typed(['hub', 'zettel']), f)).toBe(true)
    expect(passesTypeFilter(app, typed('source'), f)).toBe(false)
    expect(passesTypeFilter(app, typed(undefined), f)).toBe(false)
  })

  it('black list drops the listed types and beats the white list', () => {
    expect(passesTypeFilter(app, typed('daily'), { excludeTypes: ['daily'] })).toBe(false)
    expect(passesTypeFilter(app, typed('zettel'), { excludeTypes: ['daily'] })).toBe(true)
    expect(
      passesTypeFilter(app, typed('zettel'), { includeTypes: ['zettel'], excludeTypes: ['zettel'] })
    ).toBe(false)
  })
})

describe('nestSequences', () => {
  type N = { basename: string }
  const shape = (es: ReturnType<typeof nestSequences<N>>): unknown[] =>
    es.map((e) => (e.children.length ? [e.file.basename, shape(e.children)] : e.file.basename))
  const R = '20240101000000000'

  it('nests branches under their parent, children in Folgezettel order', () => {
    const files = [`${R}a10`, R, `${R}a9`, `${R}a9b`].map((basename) => ({ basename }))
    expect(shape(nestSequences(files))).toEqual([[R, [[`${R}a9`, [`${R}a9b`]], `${R}a10`]]])
  })

  it('uses the nearest ancestor present, so a gap does not orphan a note', () => {
    const files = [R, `${R}a1b`].map((basename) => ({ basename }))
    expect(shape(nestSequences(files))).toEqual([[R, [`${R}a1b`]]])
  })

  it('keeps unrelated and non-ID notes as roots in the given order', () => {
    const files = ['Zed', `${R}a`, 'Alpha', '20240202000000000'].map((basename) => ({ basename }))
    expect(shape(nestSequences(files))).toEqual(['Zed', `${R}a`, 'Alpha', '20240202000000000'])
  })
})
