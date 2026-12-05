import type { TFile } from 'obsidian'
import type { CommandFactory } from '../base/command'
import { pickZettelInFolder } from '../ui/ZettelSelectorModal'
import { activeZettel, moveUnder } from '../base/sequenceEdit'

/**
 * Command: Assign Child
 *
 * Moves a chosen zettel, with its descendants, to the end of the active zettel's children
 */
export const assignChildCommand: CommandFactory = (context) => {
  return {
    id: 'assign-child',
    name: 'Assign Child',
    icon: 'link',

    metadata: {
      category: 'note-sequences',
      description: 'Assign a child zettel to the active note',
    },

    execute: () => {
      const active = activeZettel(context)
      if (!active) return

      const isZettel = (f: TFile) => context.noteSequenceService.isZettel(f)
      pickZettelInFolder(context.app, active.file, isZettel, 'Select child zettel...', (child) =>
        moveUnder(context, child, active.id, `Assigned ${child.basename} as child`)
      )
    },
  }
}
