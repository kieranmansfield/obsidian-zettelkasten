import type { CommandFactory } from '../base/command'
import { moveUnder, pickFromActiveZettel } from '../base/sequenceEdit'

/**
 * Command: Assign Child
 *
 * Moves a chosen zettel, with its descendants, to the end of the active zettel's children
 */
export const assignChildCommand: CommandFactory = (context) => ({
  id: 'assign-child',
  name: 'Assign Child',
  icon: 'link',
  metadata: {
    category: 'note-sequences',
    description: 'Assign a child zettel to the active note',
  },
  execute: () =>
    pickFromActiveZettel(context, 'Select child zettel...', (active, child) =>
      moveUnder(context, child, active.id, `Assigned ${child.basename} as child`)
    ),
})
