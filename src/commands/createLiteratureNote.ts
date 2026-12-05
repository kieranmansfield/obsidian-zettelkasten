import { Notice, type TFile } from 'obsidian'
import type { CommandFactory } from '../base/command'
import { isInFolder, matchesMarker } from '../base/fileHelpers'
import { ZettelDetectionMode } from '../base/settings'
import { CreateNoteWithSuggestModal } from '../ui/CreateNoteWithSuggestModal'

/**
 * Command: Create Literature Note
 *
 * Asks for the source. Picking an existing literature note, or typing its exact title, opens it,
 * so a source never gets a second note; a new title creates `<title>.md`.
 */
export const createLiteratureNoteCommand: CommandFactory = (context) => {
  return {
    id: 'create-literature-note',
    name: 'Create Literature Note',
    icon: 'book-open',

    metadata: {
      category: 'note-creation',
      description: 'Create a literature note for a source, or open the one it already has',
    },

    execute: () => {
      const { app } = context
      const s = context.settingsManager.get('literature')
      const notes = app.vault
        .getMarkdownFiles()
        .filter((f) =>
          s.detectionMode === ZettelDetectionMode.FOLDER
            ? isInFolder(f.path, s.folder)
            : matchesMarker(app, f, s.tag, s.detectionMode)
        )
      const open = (file: TFile) => void app.workspace.getLeaf().openFile(file)
      const create = (title: string) => {
        const existing = notes.find((f) => f.basename.toLowerCase() === title.toLowerCase())
        if (existing) return open(existing)
        void context.literatureNote.create(title).catch((err: unknown) => {
          console.error('Failed to create literature note:', err)
          new Notice(
            `Literature note not created: ${err instanceof Error ? err.message : String(err)}`
          )
        })
      }
      const modal = new CreateNoteWithSuggestModal(app, notes, create, open)
      modal.setPlaceholder('Source title, or pick an existing literature note')
      modal.open()
    },
  }
}
