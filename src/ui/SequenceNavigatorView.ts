import { ItemView, WorkspaceLeaf, TFile, setIcon } from 'obsidian'
import { ancestorIds, type SequenceNode } from '../base/noteSequence'
import type NoteSequenceService from '../service/noteSequence.service'
import { getFileTitle } from '../base/fileHelpers'
import { onFileChanges } from './viewEvents'

export const VIEW_TYPE_SEQUENCE_NAVIGATOR = 'sequence-navigator-view'

/**
 * SequenceNavigatorView
 *
 * Sidebar view displaying the current note's sequence in a tree format.
 * Shows the full hierarchy from root to current note with all siblings and children.
 */
export class SequenceNavigatorView extends ItemView {
  private sequenceService: NoteSequenceService
  private currentFile: TFile | null = null
  private collapsedNodes: Set<string> = new Set()
  /** The current note's ancestors: never shown collapsed, so the current note stays visible */
  private currentPath: Set<string> = new Set()

  constructor(leaf: WorkspaceLeaf, sequenceService: NoteSequenceService) {
    super(leaf)
    this.sequenceService = sequenceService
    this.registerEvents()
  }

  private registerEvents(): void {
    // Refresh when active file changes
    this.registerEvent(
      this.app.workspace.on('active-leaf-change', () => {
        this.refresh()
      })
    )

    onFileChanges(this, this.app.vault, () => this.refresh())
  }

  public refresh(): void {
    const container = this.containerEl.children[1] as HTMLElement
    container.empty()
    container.addClass('sequence-navigator-view')
    this.renderContent(container)
  }

  getViewType(): string {
    return VIEW_TYPE_SEQUENCE_NAVIGATOR
  }

  getDisplayText(): string {
    return 'Note sequence inspector'
  }

  getIcon(): string {
    return 'layers'
  }

  async onOpen(): Promise<void> {
    const container = this.containerEl.children[1] as HTMLElement
    container.empty()
    container.addClass('sequence-navigator-view')
    this.renderContent(container)
  }

  private renderContent(container: HTMLElement): void {
    // Get current active file
    const activeFile = this.app.workspace.getActiveFile()

    if (!activeFile) {
      container.createDiv({
        cls: 'sequence-nav-empty',
        text: 'No active note',
      })
      return
    }

    this.currentFile = activeFile

    // Check if this file is a zettel
    const isZettel = this.sequenceService.isZettel(activeFile)
    if (!isZettel) {
      container.createDiv({
        cls: 'sequence-nav-empty',
        text: 'Not a zettel note',
      })
      return
    }

    // Get the sequence for this file
    const sequence = this.sequenceService.getSequenceForFile(activeFile)
    if (!sequence) {
      container.createDiv({
        cls: 'sequence-nav-empty',
        text: 'No sequence found',
      })
      return
    }

    // Render the tree
    this.renderTree(container, sequence.root)
  }

  private renderTree(container: HTMLElement, root: SequenceNode): void {
    // Create tree container using Obsidian's file explorer classes
    const treeContainer = container.createDiv({
      cls: 'nav-files-container',
    })

    // Render the full tree including the root/parent
    this.currentPath = new Set(ancestorIds(root, this.currentFile?.path ?? ''))
    this.renderNode(treeContainer, root)
    treeContainer.querySelector('.tree-item-self.is-active')?.scrollIntoView({ block: 'nearest' })
  }

  /** One row in file-explorer style; nesting, indent guides and the active highlight are Obsidian's */
  private renderNode(container: HTMLElement, node: SequenceNode): void {
    const hasChildren = node.children.length > 0
    const collapsed = hasChildren && this.isCollapsed(node)
    const kind = hasChildren ? 'nav-folder' : 'nav-file'
    const treeItem = container.createDiv({ cls: ['tree-item', kind] })
    treeItem.toggleClass('is-collapsed', collapsed)
    const self = treeItem.createDiv({
      cls: ['tree-item-self', 'is-clickable', `${kind}-title`],
      attr: { 'data-path': node.file.path },
    })
    self.toggleClass('mod-collapsible', hasChildren)
    self.toggleClass('is-active', this.currentFile?.path === node.file.path)

    if (hasChildren) this.renderChevron(self, node, collapsed)
    self.createDiv({
      cls: 'tree-item-inner nav-file-title-content',
      text: getFileTitle(this.app, node.file),
    })
    self.addEventListener('click', () => void this.app.workspace.getLeaf(false).openFile(node.file))

    if (hasChildren && !collapsed) {
      const children = treeItem.createDiv({ cls: 'tree-item-children nav-folder-children' })
      for (const child of node.children) this.renderNode(children, child)
    }
  }

  /** Folded by the user, unless the current note is inside */
  private isCollapsed(node: SequenceNode): boolean {
    return this.collapsedNodes.has(node.zettelId) && !this.currentPath.has(node.zettelId)
  }

  private renderChevron(self: HTMLElement, node: SequenceNode, collapsed: boolean): void {
    const chevron = self.createDiv({ cls: 'tree-item-icon collapse-icon' })
    chevron.toggleClass('is-collapsed', collapsed)
    setIcon(chevron, 'right-triangle')
    // The row opens its note; the chevron only folds
    chevron.addEventListener('click', (e) => {
      e.stopPropagation()
      this.toggleCollapse(node)
    })
  }

  private toggleCollapse(node: SequenceNode): void {
    if (this.collapsedNodes.has(node.zettelId)) {
      this.collapsedNodes.delete(node.zettelId)
    } else {
      this.collapsedNodes.add(node.zettelId)
    }

    this.refresh()
  }

  async onClose(): Promise<void> {
    // Cleanup
  }
}
