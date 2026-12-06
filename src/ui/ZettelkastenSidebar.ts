import {
  ItemView,
  WorkspaceLeaf,
  type Workspace,
  TFile,
  TFolder,
  setIcon,
  getIcon,
  Menu,
  MenuItem as ObsidianMenuItem,
  Platform,
  debounce,
  type ViewStateResult,
} from 'obsidian'
import type ZettelkastenPlugin from '../main'
import { openNoteSequencesView } from './NoteSequencesView'
import { onFileChanges } from './viewEvents'
import { sidebarAreas, type MenuItem } from './sidebarAreas'
import { getFileTitle, isInFolder, matchesFilter } from 'src/base/fileHelpers'
import type { Bookmark, PropertyGroup } from 'src/base/settings'
import {
  groupByProperty,
  hasValue,
  nestSequences,
  passesTypeFilter,
  type PropertyValue,
  type SequenceEntry,
} from 'src/base/propertyGroups'
import { NOTE_ORDERS, sortNotes, type NoteOrder } from 'src/base/noteOrder'

export const VIEW_TYPE_ZETTELKASTEN = 'zettelkasten-view'
/** One sidebar section in its own panel */
export const VIEW_TYPE_ZETTELKASTEN_SECTION = 'zettelkasten-section-view'

export const groupSectionId = (group: PropertyGroup) => `group:${group.name}`

/** Open a section's panel as a tab in the left sidebar, or reveal it if it is open */
export async function openSectionPanel(workspace: Workspace, id: string): Promise<void> {
  const open = workspace
    .getLeavesOfType(VIEW_TYPE_ZETTELKASTEN_SECTION)
    .find((leaf) => leaf.getViewState().state?.section === id)
  const leaf = open ?? workspace.getLeftLeaf(false)
  if (!leaf) return
  if (!open)
    await leaf.setViewState({ type: VIEW_TYPE_ZETTELKASTEN_SECTION, state: { section: id } })
  await workspace.revealLeaf(leaf)
}

/** Close the section panels whose section isn't in `keep` */
export function closePanelsExcept(workspace: Workspace, keep: Set<string>): void {
  for (const leaf of workspace.getLeavesOfType(VIEW_TYPE_ZETTELKASTEN_SECTION)) {
    const id = leaf.getViewState().state?.section
    if (typeof id !== 'string' || !keep.has(id)) leaf.detach()
  }
}

/** Open or focus the sidebar in the left dock, first moving it there if mobile put it elsewhere */
export async function revealZettelkastenSidebar(workspace: Workspace): Promise<void> {
  for (const leaf of workspace.getLeavesOfType(VIEW_TYPE_ZETTELKASTEN)) {
    if (Platform.isMobile && leaf.getRoot() !== workspace.leftSplit) leaf.detach()
  }
  await workspace.ensureSideLeaf(VIEW_TYPE_ZETTELKASTEN, 'left', { active: true })
}

const BOOKMARK_ICONS: Record<Bookmark['type'], string> = {
  file: 'file-text',
  search: 'search',
  graph: 'git-branch-plus',
  folder: 'folder',
}

interface SectionOptions {
  name: string
  icon: string
  /** Has children to show or hide */
  collapsible: boolean
  /** Heading action; a collapsible section toggles when there is none */
  onOpen?: () => void
  path?: string
  active?: boolean
  /** Collapse state key when names repeat (defaults to the name) */
  key?: string
  /** Start collapsed until the user opens it */
  startCollapsed?: boolean
  /** Number shown after the name */
  count?: number
  /** Icon at the end of the heading (pages: a chevron to the section's page) */
  trailingIcon?: string
  /** Fills the heading's right-click menu (and the page header's sort button) */
  menu?: (menu: Menu) => void
}

/** A sidebar section: its heading, and its subsections and/or content */
interface Section {
  id: string
  options: SectionOptions
  sub?: Section[]
  fill?: (el: HTMLElement) => void
  /** Shown in its own panel instead of the sidebar (property groups) */
  panel?: boolean
}

/**
 * ZettelkastenSidebar
 *
 * Sidebar view displaying folders for different note types
 * (Fleeting/Inbox, Zettels, Literature/References, Index, Note Sequences)
 */
export class ZettelkastenSidebar extends ItemView {
  private plugin: ZettelkastenPlugin
  /** A section panel shows one section (`sectionId`) instead of the whole sidebar */
  private isPanel: boolean
  private sectionId: string | null = null
  /** Pages layout: ids from the top page down to the open one */
  private pagePath: string[] = []
  private collapsedSections: Set<string> = new Set()
  private scheduleRefresh = debounce(() => this.refresh(), 150, true)

  constructor(leaf: WorkspaceLeaf, plugin: ZettelkastenPlugin, isPanel = false) {
    super(leaf)
    this.plugin = plugin
    this.isPanel = isPanel
    this.loadCollapsedSections()
    this.registerEvents()
  }

  private collapsedStorageKey: string = 'obsidian-zettelkasten.collapsedSections'

  /** Per-vault state; falls back once to the old key that every vault shared */
  private loadCollapsedSections(): void {
    try {
      const stored: unknown =
        this.app.loadLocalStorage(this.collapsedStorageKey) ??
        JSON.parse(window.localStorage.getItem(this.collapsedStorageKey) ?? 'null')
      if (!Array.isArray(stored)) return
      stored.forEach((s: unknown) => {
        if (typeof s === 'string') this.collapsedSections.add(s)
      })
    } catch (e) {
      console.error('Failed to load collapsed sections', e)
    }
  }

  private saveCollapsedSections(): void {
    this.app.saveLocalStorage(this.collapsedStorageKey, Array.from(this.collapsedSections))
  }

  private registerEvents(): void {
    // Refresh panel when files are created, deleted, renamed or modified
    onFileChanges(this, this.app.vault, this.scheduleRefresh)
    this.registerEvent(this.app.vault.on('modify', () => this.scheduleRefresh()))

    // Refresh when metadata changes (tags, frontmatter, etc.)
    this.registerEvent(this.app.metadataCache.on('changed', () => this.scheduleRefresh()))
    this.registerEvent(this.app.metadataCache.on('resolved', () => this.scheduleRefresh()))

    // Refresh when active file changes to update highlighting
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.scheduleRefresh()))

    // Refresh when layout changes
    this.registerEvent(this.app.workspace.on('layout-change', () => this.scheduleRefresh()))
  }

  public refresh(): void {
    const container = this.containerEl.children[1] as HTMLElement
    container.empty()
    // Add specific class for scoping CSS and native file explorer structure
    container.addClass('zettelkasten-sidebar')
    container.addClass('nav-files-container')
    container.removeClass('zk-pages') // re-added by the pages layout
    this.renderContent(container)
  }

  getViewType(): string {
    return this.isPanel ? VIEW_TYPE_ZETTELKASTEN_SECTION : VIEW_TYPE_ZETTELKASTEN
  }

  getDisplayText(): string {
    return (this.isPanel && this.panelSection()?.options.name) || 'Zettelkasten'
  }

  getIcon(): string {
    return (this.isPanel && this.panelSection()?.options.icon) || 'square-library'
  }

  // Obsidian calls these to save and restore which section a panel shows
  // fallow-ignore-next-line unused-class-member
  getState(): Record<string, unknown> {
    return { ...super.getState(), section: this.sectionId }
  }

  // fallow-ignore-next-line unused-class-member
  async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const id = (state as { section?: unknown } | null)?.section
    if (typeof id === 'string') this.sectionId = id
    await super.setState(state, result)
    this.refresh()
  }

  async onOpen(): Promise<void> {
    this.refresh()
  }

  private panelSection(): Section | undefined {
    return this.sections().find((s) => s.id === this.sectionId)
  }

  private usesPages(): boolean {
    const layout = this.plugin.getSettingsManager().get('zettelkastenSidebar').layout
    return layout === 'pages' || (layout === 'auto' && Platform.isPhone)
  }

  private renderContent(container: HTMLElement): void {
    const all = this.sections()
    const roots = this.isPanel
      ? all.filter((s) => s.id === this.sectionId)
      : all.filter((s) => !s.panel)
    if (this.isPanel && !roots.length) {
      container.createDiv({ cls: 'pane-empty', text: 'This group no longer has its own panel.' })
      return
    }
    if (this.usesPages()) this.renderPages(container, roots)
    else this.renderTree(container, roots)
  }

  /** Collapsible layout: every section a heading, its subsections and notes nested below */
  private renderTree(container: HTMLElement, sections: Section[]): void {
    for (const section of sections) {
      const el = this.renderSection(container, section.options)
      if (section.sub) {
        el.addClass('zk-nested')
        this.renderTree(el, section.sub)
      }
      section.fill?.(el)
    }
  }

  /** Pages layout: the open page's heading with a back button, then its rows or notes */
  private renderPages(container: HTMLElement, roots: Section[]): void {
    const current = this.openPage(roots)
    if (current) this.renderPageHeader(container, current, this.pagePath.length > 0)
    // Rows go straight into the container: a wrapper div would let folder-colour snippets
    // (`.nav-files-container > div > .nav-folder`) style them as root folders
    container.addClass('zk-pages')
    for (const section of current ? (current.sub ?? []) : roots)
      this.renderPageRow(container, section)
    current?.fill?.(container)
  }

  /** Follow `pagePath` as far as it still leads (sections come and go); undefined is the top page */
  private openPage(roots: Section[]): Section | undefined {
    // In a panel the section itself is the top page
    let current: Section | undefined = this.isPanel ? roots[0] : undefined
    const path: string[] = []
    for (const id of this.pagePath) {
      const next = (current ? (current.sub ?? []) : roots).find((s) => s.id === id)
      if (!next) break
      current = next
      path.push(id)
    }
    this.pagePath = path
    return current
  }

  /** A section with content opens its page; one without runs its heading action */
  private renderPageRow(page: HTMLElement, section: Section): void {
    const opens = section.options.collapsible
    this.renderSection(page, {
      ...section.options,
      collapsible: false,
      // No data-path: folder-note plugins catch clicks on folder rows that have one
      path: undefined,
      trailingIcon: opens ? 'chevron-right' : undefined,
      onOpen: opens ? () => this.goTo([...this.pagePath, section.id]) : section.options.onOpen,
    })
  }

  private renderPageHeader(container: HTMLElement, section: Section, canGoBack: boolean): void {
    const header = container.createDiv({ cls: 'zk-page-header' })
    if (canGoBack) {
      const back = header.createDiv({
        cls: 'clickable-icon zk-page-back',
        attr: { 'aria-label': 'Back' },
      })
      setIcon(back, 'chevron-left')
      back.addEventListener('click', () => this.goTo(this.pagePath.slice(0, -1)))
    }
    setIcon(header.createDiv({ cls: 'zk-section-icon' }), section.options.icon)
    const title = header.createDiv({ cls: 'zk-page-title', text: section.options.name })
    const { onOpen, menu } = section.options
    if (onOpen) {
      title.addClass('is-clickable')
      title.addEventListener('click', onOpen)
    }
    if (menu) {
      const sort = header.createDiv({ cls: 'clickable-icon', attr: { 'aria-label': 'Sort' } })
      setIcon(sort, 'arrow-up-narrow-wide')
      sort.addEventListener('click', (e) => showMenu(e, menu))
    }
  }

  /** The section's note order: the one the user picked, else its default */
  private order(id: string, fallback: NoteOrder): NoteOrder {
    return this.plugin.getSettingsManager().get('zettelkastenSidebar').sort[id] ?? fallback
  }

  private sorted(files: TFile[], id: string, fallback: NoteOrder): TFile[] {
    return sortNotes(files, this.order(id, fallback), (f) => getFileTitle(this.app, f))
  }

  /** "Sort by" items for a section, the current order checked */
  private sortMenu(id: string, fallback: NoteOrder): (menu: Menu) => void {
    const settings = this.plugin.getSettingsManager()
    const current = this.order(id, fallback)
    return (menu) => {
      for (const [order, label] of Object.entries(NOTE_ORDERS) as [NoteOrder, string][])
        menu.addItem((item) =>
          item
            .setTitle(label)
            .setSection('sort')
            .setChecked(order === current)
            .onClick(() => {
              const sort = { ...settings.get('zettelkastenSidebar').sort, [id]: order }
              void settings.setPath('zettelkastenSidebar.sort', sort)
            })
        )
    }
  }

  private goTo(path: string[]): void {
    this.pagePath = path
    this.refresh()
  }

  /** Every enabled section, in sidebar order */
  private sections(): Section[] {
    const settings = this.plugin.getSettingsManager()
    const view = settings.get('zettelkastenSidebar')
    const sequences = settings.get('noteSequences')
    const groups = view.propertyGroups.filter((g) => g.name.trim() && g.property.trim())
    const sections = [
      ...sidebarAreas(this.app, settings).map((item) => this.areaSection(item)),
      ...groups.map((group) => this.groupSection(group)),
      this.bookmarksSection(),
    ]
    if (sequences.enabled && sequences.showSequencesView) {
      const name = 'Note Sequences'
      sections.push({
        id: name,
        options: {
          name,
          icon: 'layers',
          collapsible: false,
          onOpen: () => void openNoteSequencesView(this.app.workspace),
        },
      })
    }
    return sections
  }

  /**
   * A section heading in file-explorer style (chevron, icon, name; mobile puts the chevron last)
   * and its children container, collapsed state kept per section name
   */
  private renderSection(container: HTMLElement, section: SectionOptions): HTMLElement {
    // collapsedSections holds the sections whose state differs from where they start
    const key = section.key ?? section.name
    const startCollapsed = !!section.startCollapsed
    const collapsed = section.collapsible && this.collapsedSections.has(key) !== startCollapsed
    const itemEl = container.createDiv({ cls: 'tree-item nav-folder' })
    const headerEl = itemEl.createDiv({
      cls: 'tree-item-self nav-folder-title is-clickable mod-collapsible zk-indent-section',
    })
    headerEl.setAttribute('draggable', 'true')
    if (section.path !== undefined) headerEl.setAttribute('data-path', section.path)
    headerEl.toggleClass('is-active', !!section.active)

    const chevronEl = headerEl.createDiv({ cls: 'tree-item-icon collapse-icon' })
    if (section.collapsible) setIcon(chevronEl, 'right-triangle')
    else chevronEl.addClass('zk-chevron-hidden') // keeps the spacing
    const iconEl = headerEl.createDiv({ cls: 'zk-section-icon' })
    setIcon(iconEl, section.icon)
    const nameEl = headerEl.createDiv({
      cls: 'tree-item-inner nav-folder-title-content',
      text: section.name,
    })
    // Re-append in display order
    headerEl.append(...headerParts(headerEl, chevronEl, iconEl, nameEl, section.count))
    if (section.trailingIcon)
      setIcon(headerEl.createDiv({ cls: 'zk-trailing-icon' }), section.trailingIcon)

    const contentEl = itemEl.createDiv({ cls: 'tree-item-children nav-folder-children' })
    const setCollapsed = (value: boolean) => {
      itemEl.toggleClass('is-collapsed', value)
      chevronEl.toggleClass('is-collapsed', value)
      contentEl.setCssProps({ display: value ? 'none' : '' })
    }
    setCollapsed(collapsed)

    const toggle = () => {
      if (!section.collapsible) return section.onOpen?.()
      if (!this.collapsedSections.delete(key)) this.collapsedSections.add(key)
      const nowCollapsed = this.collapsedSections.has(key) !== startCollapsed
      setCollapsed(nowCollapsed)
      this.saveCollapsedSections()
    }
    const open = section.onOpen ?? toggle
    const onClick = (action: () => void) => (e: MouseEvent) => {
      e.stopPropagation()
      action()
    }
    const { menu } = section
    if (menu)
      headerEl.addEventListener('contextmenu', (e) => {
        e.preventDefault()
        showMenu(e, menu)
      })
    chevronEl.addEventListener('click', onClick(toggle))
    iconEl.addEventListener('click', onClick(toggle))
    nameEl.addEventListener('click', onClick(open))
    // Clicks on the heading's padding and gaps
    headerEl.addEventListener('click', (e) => {
      if (e.target === headerEl) onClick(open)(e)
    })
    return contentEl
  }

  private areaSection(item: MenuItem): Section {
    const files = item.showFiles
      ? this.sorted(this.getFilesForItem(item), item.name, 'modified')
      : []
    const dashboard = item.dashboardNote ? this.app.vault.getFileByPath(item.dashboardNote) : null
    return {
      id: item.name,
      options: {
        name: item.name,
        icon: item.icon,
        path: item.folder,
        active: !!dashboard && this.app.workspace.getActiveFile()?.path === dashboard.path,
        collapsible: files.length > 0,
        onOpen: dashboard
          ? () => void this.app.workspace.getLeaf(false).openFile(dashboard)
          : undefined,
        menu: files.length ? this.sortMenu(item.name, 'modified') : undefined,
      },
      fill: files.length ? (el) => this.displayFiles(el, files) : undefined,
    }
  }

  private getFilesForItem(item: MenuItem): TFile[] {
    return this.app.vault
      .getMarkdownFiles()
      .filter(
        (file) =>
          (!item.inFolder || isInFolder(file.path, item.folder)) &&
          (item.matches?.(file) ?? true) &&
          (!item.filterTag || matchesFilter(this.app, file, item.filterTag))
      )
  }

  /**
   * The notes as rows. With `nest` (a collapse-state key prefix), notes sit under their sequence
   * parent, and a parent's chevron folds its descendants.
   */
  private displayFiles(container: HTMLElement, files: TFile[], nest?: string): void {
    if (files.length === 0) return // nothing to display
    const entries: SequenceEntry<TFile>[] = nest
      ? nestSequences(files)
      : files.map((file) => ({ file, children: [] }))
    this.displayEntries(container, entries, 0, nest)
  }

  private displayEntries(
    container: HTMLElement,
    entries: SequenceEntry<TFile>[],
    depth: number,
    nest?: string
  ): void {
    const activeFile = this.app.workspace.getActiveFile()

    entries.forEach(({ file, children }) => {
      const fileEl = container.createDiv({ cls: 'tree-item nav-file' })

      // Inner container with native Obsidian classes
      const fileItemSelf = fileEl.createDiv({ cls: 'tree-item-self is-clickable nav-file-title' })

      // Apply native inline styles for padding (nested one level)
      fileItemSelf.addClass('zk-indent-item')
      if (depth) fileItemSelf.setCssProps({ '--zk-depth': String(depth) })
      if (nest !== undefined)
        this.sequenceChevron(fileEl, fileItemSelf, file, children, depth, nest)

      // Set the data attributes that Obsidian's file explorer uses
      fileItemSelf.setAttribute('data-path', file.path)

      // Highlight if this is the active file
      if (activeFile && file.path === activeFile.path) {
        fileItemSelf.addClass('is-active')
      }

      const icon = this.noteIcon(file)
      if (icon) setIcon(fileItemSelf.createDiv({ cls: 'tree-item-icon zk-note-icon' }), icon)
      fileItemSelf.createDiv({
        cls: 'tree-item-inner nav-file-title-content',
        text: getFileTitle(this.app, file),
      })

      // Click handler to open file
      fileItemSelf.addEventListener('click', (e) => {
        e.stopPropagation()
        void this.app.workspace.getLeaf(false).openFile(file)
      })

      // Context menu with native feel
      fileItemSelf.addEventListener('contextmenu', (e) => {
        e.preventDefault()
        e.stopPropagation()
        const menu = new Menu()

        menu.addItem((item: ObsidianMenuItem) => {
          item
            .setTitle('Open')
            .setIcon('file')
            .onClick(async () => {
              await this.app.workspace.getLeaf(false).openFile(file)
            })
        })

        menu.addItem((item: ObsidianMenuItem) => {
          item
            .setTitle('Open in new tab')
            .setIcon('lucide-file-plus')
            .onClick(async () => {
              await this.app.workspace.getLeaf('tab').openFile(file)
            })
        })

        menu.addItem((item: ObsidianMenuItem) => {
          item
            .setTitle('Open to the right')
            .setIcon('lucide-separator-vertical')
            .onClick(async () => {
              await this.app.workspace.getLeaf('split').openFile(file)
            })
        })

        menu.addSeparator()

        menu.addItem((item: ObsidianMenuItem) => {
          item
            .setTitle('Reveal in navigation')
            .setIcon('lucide-folder-open')
            .onClick(() => this.revealInExplorer(file))
        })

        menu.showAtMouseEvent(e)
      })

      // Add drag support for native feel
      fileItemSelf.setAttribute('draggable', 'true')
      fileItemSelf.addEventListener('dragstart', (e) => {
        e.dataTransfer?.setData('text/plain', file.path)
        e.dataTransfer!.effectAllowed = 'move'
      })
    })
  }

  /** Chevron before a note's icon (a spacer for leaves, to align), folding its sequence below it */
  private sequenceChevron(
    fileEl: HTMLElement,
    self: HTMLElement,
    file: TFile,
    children: SequenceEntry<TFile>[],
    depth: number,
    nest: string
  ): void {
    const chevron = self.createDiv({ cls: 'tree-item-icon collapse-icon zk-seq-chevron' })
    self.prepend(chevron)
    if (!children.length) {
      chevron.addClass('zk-chevron-hidden')
      return
    }
    setIcon(chevron, 'right-triangle')
    const key = `seq:${nest}:${file.path}`
    const box = fileEl.createDiv({ cls: 'tree-item-children' })
    this.displayEntries(box, children, depth + 1, nest)
    const apply = () => {
      const collapsed = this.collapsedSections.has(key)
      chevron.toggleClass('is-collapsed', collapsed)
      box.setCssProps({ display: collapsed ? 'none' : '' })
    }
    apply()
    chevron.addEventListener('click', (e) => {
      e.stopPropagation()
      if (!this.collapsedSections.delete(key)) this.collapsedSections.add(key)
      apply()
      this.saveCollapsedSections()
    })
  }

  /** A user-defined section: one subsection per value of the property, each listing its notes */
  private groupSection(group: PropertyGroup): Section {
    const key = group.filterProperty?.trim()
    const wanted = group.filterValue?.trim()
    const folders = group.zettelkastenOnly ? this.zettelkastenFolders() : null
    const files = this.app.vault
      .getMarkdownFiles()
      .filter((f) => !folders || folders.some((folder) => isInFolder(f.path, folder)))
      .filter((f) => !key || !wanted || hasValue(this.app, f, key, wanted))
      .filter((f) => passesTypeFilter(this.app, f, group))
    const values = groupByProperty(this.app, files, group.property.trim(), group.bySite)
    const id = groupSectionId(group)
    return {
      id,
      panel: group.panel,
      options: {
        name: group.name,
        key: id,
        icon: group.icon || 'tags',
        collapsible: values.length > 0,
        count: values.length,
        menu: values.length ? this.sortMenu(id, 'title') : undefined,
      },
      // A value's notes follow the group's order; its menu sorts the whole group
      sub: values.map((value) => {
        const options = { ...this.valueSection(group, value), menu: this.sortMenu(id, 'title') }
        const files = this.sorted(value.files, id, 'title')
        const nest = group.keepSequences ? options.key : undefined
        return { id: options.key!, options, fill: (el) => this.displayFiles(el, files, nest) }
      }),
    }
  }

  /** The inbox, literature, slip-box and projects folders */
  private zettelkastenFolders(): string[] {
    const s = this.plugin.getSettingsManager()
    return [
      s.get('fleeting').folder,
      s.get('literature').folder,
      s.get('zettel').defaultFolder,
      s.get('projects').folder,
    ].flatMap((f) => (f?.trim() ? [f.trim()] : []))
  }

  /** A property value's subsection; a linked value (e.g. a theme note) opens its note */
  private valueSection(group: PropertyGroup, value: PropertyValue): SectionOptions {
    const base = {
      name: value.label,
      key: `group:${group.name}:${value.link ?? value.label}`,
      icon: 'dot',
      collapsible: true,
      startCollapsed: true,
      count: value.files.length,
    }
    const target = value.link && this.app.metadataCache.getFirstLinkpathDest(value.link, '')
    if (!target) return base
    return {
      ...base,
      icon: this.noteIcon(target) ?? 'file-text',
      path: target.path,
      active: this.app.workspace.getActiveFile()?.path === target.path,
      onOpen: () => void this.app.workspace.getLeaf(false).openFile(target),
    }
  }

  /** The note's icon from its frontmatter, when it names an icon Obsidian has */
  private noteIcon(file: TFile): string | null {
    const key = this.plugin.getSettingsManager().get('zettelkastenSidebar').iconProperty.trim()
    const value: unknown = key && this.app.metadataCache.getFileCache(file)?.frontmatter?.[key]
    const name = typeof value === 'string' ? value.trim() : ''
    return name && getIcon(name) ? name : null
  }

  /** Saved bookmarks; with none, the heading adds the first one */
  private bookmarksSection(): Section {
    const view = this.plugin.getSettingsManager().get('zettelkastenSidebar')
    const { bookmarks } = view
    const name = view.bookmarksName || 'Bookmarks'
    return {
      id: name,
      options: {
        name,
        icon: 'bookmark',
        collapsible: bookmarks.length > 0,
        onOpen: bookmarks.length > 0 ? undefined : () => this.addBookmark(),
      },
      fill: (el) => this.displayBookmarks(el, bookmarks),
    }
  }

  /** Run the add-bookmark command (opens its modal) */
  private addBookmark(): void {
    const { commands } = this.app as unknown as {
      commands: { executeCommandById: (id: string) => boolean }
    }
    commands.executeCommandById(`${this.plugin.manifest.id}:add-bookmark`)
  }

  /**
   * Display bookmarks in the content area
   */
  private displayBookmarks(container: HTMLElement, bookmarks: Bookmark[]): void {
    if (bookmarks.length === 0) {
      const emptyEl = container.createDiv({
        cls: 'tree-item-self',
        text: `No bookmarks yet. ${Platform.isMobile ? 'Tap' : 'Click'} to add one.`,
      })
      emptyEl.addClass('zk-empty')
      emptyEl.addEventListener('click', (e) => {
        e.stopPropagation()
        this.addBookmark()
      })
      return
    }

    bookmarks.forEach((bookmark) => {
      const bookmarkEl = container.createDiv({ cls: 'tree-item nav-file' })
      const bookmarkItemSelf = bookmarkEl.createDiv({
        cls: 'tree-item-self is-clickable nav-file-title',
      })

      // Apply native inline styles for padding (nested one level)
      bookmarkItemSelf.addClass('zk-indent-item')

      const iconEl = bookmarkItemSelf.createDiv({ cls: 'tree-item-icon' })
      setIcon(iconEl, BOOKMARK_ICONS[bookmark.type])

      // Title
      const titleEl = bookmarkItemSelf.createDiv({ cls: 'tree-item-inner nav-file-title-content' })
      titleEl.setText(bookmark.title)

      // Click handler
      bookmarkItemSelf.addEventListener('click', (e) => {
        e.stopPropagation()
        void this.handleBookmarkClick(bookmark)
      })
    })
  }

  /** Open a bookmark: a file in the current tab, a search in the search pane, the graph, or a folder in the file explorer */
  private async handleBookmarkClick(bookmark: Bookmark): Promise<void> {
    const { workspace } = this.app
    const target = bookmark.path ? this.app.vault.getAbstractFileByPath(bookmark.path) : null
    switch (bookmark.type) {
      case 'graph':
        return workspace.getLeaf(false).setViewState({ type: 'graph', active: true })
      case 'search':
        return this.openSearch(bookmark.query)
      case 'file':
        if (target instanceof TFile) await workspace.getLeaf(false).openFile(target)
        return
      case 'folder':
        if (target instanceof TFolder) this.revealInExplorer(target)
    }
  }

  private async openSearch(query: string | undefined): Promise<void> {
    const leaf = this.app.workspace.getLeavesOfType('search')[0]
    if (!query || !leaf) return
    await this.app.workspace.revealLeaf(leaf)
    ;(leaf.view as unknown as { setQuery: (query: string) => void }).setQuery(query)
  }

  private revealInExplorer(file: TFile | TFolder): void {
    const explorer = this.app.workspace.getLeavesOfType('file-explorer')[0]?.view as unknown as
      { revealInFolder?: (file: TFile | TFolder) => void } | undefined
    explorer?.revealInFolder?.(file)
  }

  async onClose(): Promise<void> {
    this.scheduleRefresh.cancel()
  }
}

/** Heading parts in display order: mobile puts the chevron last; the count goes after the name */
function headerParts(
  headerEl: HTMLElement,
  chevronEl: HTMLElement,
  iconEl: HTMLElement,
  nameEl: HTMLElement,
  count?: number
): HTMLElement[] {
  const parts = [iconEl, nameEl]
  if (count !== undefined) {
    const flair = headerEl.createDiv({ cls: 'tree-item-flair-outer' })
    flair.createSpan({ cls: 'tree-item-flair', text: String(count) })
    parts.push(flair)
  }
  return Platform.isMobile ? [...parts, chevronEl] : [chevronEl, ...parts]
}

function showMenu(e: MouseEvent, fill: (menu: Menu) => void): void {
  const menu = new Menu()
  fill(menu)
  menu.showAtMouseEvent(e)
}
