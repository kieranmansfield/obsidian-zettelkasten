import { compareZettelFiles } from './zettelIdOrder'

/** How a sidebar section orders its notes */
export type NoteOrder = 'name' | 'title' | 'modified' | 'created'

export const NOTE_ORDERS: Record<NoteOrder, string> = {
  name: 'File name (sequences intact)',
  title: 'Title',
  modified: 'Modified, newest first',
  created: 'Created, newest first',
}

interface Sortable {
  basename: string
  stat: { mtime: number; ctime: number }
}

/**
 * `files` in `order`, as a new array. File name puts ID-named notes in Folgezettel order
 * (a parent, then its descendants, `a9` before `a10`), then the rest by name.
 */
export function sortNotes<T extends Sortable>(
  files: T[],
  order: NoteOrder,
  title: (file: T) => string
): T[] {
  const compare: Record<NoteOrder, (a: T, b: T) => number> = {
    name: compareZettelFiles,
    title: (a, b) => title(a).localeCompare(title(b), undefined, { numeric: true }),
    modified: (a, b) => b.stat.mtime - a.stat.mtime,
    created: (a, b) => b.stat.ctime - a.stat.ctime,
  }
  return [...files].sort(compare[order])
}
