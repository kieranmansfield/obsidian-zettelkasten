import { describe, expect, it, vi } from 'vitest'
import type { App, TFile } from 'obsidian'
import NoteCore from './note.class'
import type FileService from '../service/file.service'
import { ZettelDetectionMode } from '../base/settings'

// obsidian has no runtime code outside the app
vi.mock('obsidian', () => ({ TFolder: class {}, normalizePath: (p: string) => p }))

const file = { basename: 'n', path: 'slipbox/n.md' } as TFile

/** A NoteCore whose template is `template`, recording what the file service and vault were asked */
function setup(template: string) {
  let written = ''
  const fileService = {
    loadTemplate: vi.fn(async () => template),
    create: vi.fn(async (_f: string, _n: string, content: string) => ((written = content), file)),
    createWithTemplater: vi.fn(async () => ((written = 'rendered by Templater {{title}}'), file)),
  }
  const app = {
    vault: {
      process: vi.fn(async (_f: TFile, fn: (t: string) => string) => (written = fn(written))),
    },
    fileManager: { processFrontMatter: vi.fn() },
    workspace: { getLeaf: () => ({ openFile: vi.fn() }) },
  } as unknown as App
  const note = new NoteCore(
    app,
    fileService as unknown as FileService,
    () => ({
      folder: 'slipbox',
      templatePath: 'T.md',
      template: '',
      mode: ZettelDetectionMode.FOLDER,
      marker: '',
      openOnCreate: false,
    }),
    (title) => title
  )
  return { note, fileService, written: () => written }
}

describe('NoteCore.create', () => {
  it('fills a plain template itself', async () => {
    const { note, fileService, written } = setup('# {{title}}')
    await note.create('Idea')
    expect(fileService.createWithTemplater).not.toHaveBeenCalled()
    expect(written()).toBe('# Idea')
  })

  it('hands a Templater template to Templater, then fills {{title}}', async () => {
    const { note, fileService, written } = setup('<% tp.file.title %> {{title}}')
    await note.create('Idea')
    expect(fileService.create).not.toHaveBeenCalled()
    expect(fileService.createWithTemplater).toHaveBeenCalledWith('slipbox', 'Idea', 'T.md')
    expect(written()).toBe('rendered by Templater Idea')
  })
})
