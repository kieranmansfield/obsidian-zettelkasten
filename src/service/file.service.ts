import { App, TFolder, normalizePath, type TFile } from 'obsidian'

/** The part of Templater's internal API used here (templater-obsidian 2.x) */
interface Templater {
  create_new_note_from_template(
    template: TFile,
    folder?: TFolder,
    filename?: string,
    open_new_note?: boolean
  ): Promise<TFile | undefined>
}

/** A template that holds Templater commands (`<% … %>`) */
export const usesTemplater = (template: string): boolean => template.includes('<%')

export default class FileService {
  private app: App

  constructor(app: App) {
    this.app = app
  }

  /** Create `folder/filename.md`, making the folder if needed. Throws if the file exists (never overwrites). */
  async create(folder: string, filename: string, content: string): Promise<TFile> {
    const dir = await this.ensureFolder(folder)
    return this.app.vault.create(normalizePath(`${dir}/${filename}.md`), content)
  }

  /**
   * Create `folder/filename.md` from a Templater template, run by Templater.
   * Throws if Templater is off, the note exists (never overwrites) or Templater fails.
   */
  async createWithTemplater(
    folder: string,
    filename: string,
    templatePath: string
  ): Promise<TFile> {
    const templater = this.templater()
    if (!templater)
      throw new Error('the template uses Templater commands: turn on the Templater plugin')
    const template = this.app.vault.getFileByPath(templatePath)
    if (!template) throw new Error(`template not found: ${templatePath}`)
    const dir = await this.ensureFolder(folder)
    const path = normalizePath(`${dir}/${filename}.md`)
    if (this.app.vault.getAbstractFileByPath(path)) throw new Error(`${path} already exists`)
    const parent = dir ? this.app.vault.getAbstractFileByPath(dir) : this.app.vault.getRoot()
    if (!(parent instanceof TFolder)) throw new Error(`${dir} is not a folder`)
    const file = await templater.create_new_note_from_template(template, parent, filename, false)
    if (!file) throw new Error('Templater could not create the note (see the console)')
    return file
  }

  /**
   * False when Obsidian's "Automatically update internal links" is off, so renames would break
   * links. True when it is on, or when the setting can't be read.
   */
  linksFollowRenames(): boolean {
    // ponytail: vault.getConfig is internal (not in the typings); unknown means don't block
    const vault = this.app.vault as unknown as { getConfig?: (key: string) => unknown }
    return vault.getConfig?.('alwaysUpdateLinks') !== false
  }

  /** Templater's API when the Templater plugin is enabled */
  private templater(): Templater | null {
    // ponytail: app.plugins is internal; Templater offers no public API
    const plugins = (
      this.app as unknown as {
        plugins?: {
          enabledPlugins?: Set<string>
          plugins?: Record<string, { templater?: Templater } | undefined>
        }
      }
    ).plugins
    if (!plugins?.enabledPlugins?.has('templater-obsidian')) return null
    return plugins.plugins?.['templater-obsidian']?.templater ?? null
  }

  /** Make `folder` if it is missing; returns it trimmed of slashes ('' = vault root) */
  private async ensureFolder(folder: string): Promise<string> {
    const dir = folder.trim().replace(/^\/+|\/+$/g, '')
    if (dir && !this.app.vault.getAbstractFileByPath(dir)) await this.app.vault.createFolder(dir)
    return dir
  }

  /** Rename a file in its folder; `newName` may include the extension. Links to it are updated. */
  async rename(file: TFile, newName: string): Promise<void> {
    // ponytail: suffix check, not a regex: titles can contain dots
    const name = newName.endsWith(`.${file.extension}`) ? newName : `${newName}.${file.extension}`
    // fileManager (not vault) rewrites links to the file, per the user's link settings
    await this.app.fileManager.renameFile(file, normalizePath(`${file.parent?.path ?? ''}/${name}`))
  }

  /** The template file's content, or `fallback` when no path is set or the file is missing */
  async loadTemplate(templatePath: string, fallback: string): Promise<string> {
    if (!templatePath.trim()) return fallback
    const file = this.app.vault.getFileByPath(templatePath)
    if (file) return this.app.vault.cachedRead(file)
    console.warn(`Template file not found: ${templatePath}, using fallback template`)
    return fallback
  }
}
