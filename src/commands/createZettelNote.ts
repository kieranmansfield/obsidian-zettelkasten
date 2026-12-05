import type { CommandFactory } from '../base/command'
import { CreateNoteWithSuggestModal } from '../ui/CreateNoteWithSuggestModal'
import { Notice, type TFile } from 'obsidian'

/**
 * Command: Create Zettel
 *
 * Creates a new atomic zettel with a unique ZettelId
 */
export const createZettelNoteCommand: CommandFactory = (context) => {
  return {
    id: 'create-new-note',
    name: 'Create Zettel',
    icon: 'file-plus',

    metadata: {
      category: 'note-creation',
      description: 'Create a new atomic zettel with a unique ZettelId',
    },

    execute: () => {
      const create = (title: string) => {
        context.zettelNote.create(title).then(
          (file) => new Notice(`Created zettel: ${file.basename}`),
          (error: unknown) => {
            new Notice(
              `Error creating zettel: ${error instanceof Error ? error.message : String(error)}`
            )
            console.error('Failed to create zettel:', error)
          }
        )
      }
      const open = (file: TFile) => void context.app.workspace.getLeaf().openFile(file)
      const zettels = context.app.vault
        .getMarkdownFiles()
        .filter((f) => context.noteSequenceService.isZettel(f))
      new CreateNoteWithSuggestModal(context.app, zettels, create, open).open()
    },
  }
}
