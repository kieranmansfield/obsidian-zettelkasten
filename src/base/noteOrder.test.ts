import { describe, expect, it } from 'vitest'
import { sortNotes } from './noteOrder'

const n = (basename: string, mtime = 0, ctime = 0) => ({ basename, stat: { mtime, ctime } })
const names = (files: Array<{ basename: string }>) => files.map((f) => f.basename)

describe('sortNotes', () => {
  const ts = '20240612153000123'
  const files = [
    n(`${ts}a10 Ten`),
    n('Index'),
    n(`${ts}a2 Two`),
    n(`${ts}a1a Child`),
    n(`${ts}a1 One`),
    n(`${ts}a9 Nine`),
  ]

  it('keeps sequences intact by file name: parent, descendants, a9 before a10, then the rest', () => {
    expect(names(sortNotes(files, 'name', (f) => f.basename))).toEqual([
      `${ts}a1 One`,
      `${ts}a1a Child`,
      `${ts}a2 Two`,
      `${ts}a9 Nine`,
      `${ts}a10 Ten`,
      'Index',
    ])
  })

  it('sorts by title, modified and created', () => {
    const t = [n('b', 1, 3), n('a', 2, 1), n('c', 3, 2)]
    expect(names(sortNotes(t, 'title', (f) => f.basename))).toEqual(['a', 'b', 'c'])
    expect(names(sortNotes(t, 'modified', (f) => f.basename))).toEqual(['c', 'a', 'b'])
    expect(names(sortNotes(t, 'created', (f) => f.basename))).toEqual(['b', 'c', 'a'])
  })
})
