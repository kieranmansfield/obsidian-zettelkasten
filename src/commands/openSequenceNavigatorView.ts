import type { CommandFactory } from '../base/command'
import { VIEW_TYPE_SEQUENCE_NAVIGATOR } from '../ui/SequenceNavigatorView'

/**
 * Command: Open Note Sequence Inspector Sidebar
 *
 * Opens the note sequence inspector: the current note's whole sequence, the note highlighted
 */
export const openSequenceNavigatorViewCommand: CommandFactory = (context) => {
  return {
    id: 'open-sequence-navigator-view',
    name: 'Open Note Sequence Inspector Sidebar',
    icon: 'layers',

    metadata: {
      category: 'note-sequences',
      description: "Open sidebar showing current note's whole sequence, the note highlighted",
    },

    execute: async () => {
      await context.app.workspace.ensureSideLeaf(VIEW_TYPE_SEQUENCE_NAVIGATOR, 'right', {
        active: true,
      })
    },
  }
}
