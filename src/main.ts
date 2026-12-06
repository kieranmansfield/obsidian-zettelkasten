import { Plugin, Platform } from 'obsidian'
import FileService from './service/file.service'
import { noteKinds } from './core/note.class'
import NoteSequenceService from './service/noteSequence.service'
import { isZettel } from './base/fileHelpers'
import CommandRegistry from './commands/CommandRegistry'
import SettingsManager from './settings/SettingsManager'
import SettingsTab from './settings/SettingsTab'
import type { PropertyGroup } from './base/settings'
import { allCommands } from './commands'
import { NoteSequencesView, VIEW_TYPE_NOTE_SEQUENCES } from './ui/NoteSequencesView'
import { SequenceNavigatorView, VIEW_TYPE_SEQUENCE_NAVIGATOR } from './ui/SequenceNavigatorView'
import {
  ZettelkastenSidebar,
  VIEW_TYPE_ZETTELKASTEN,
  VIEW_TYPE_ZETTELKASTEN_SECTION,
  groupSectionId,
  openSectionPanel,
  closePanelsExcept,
  revealZettelkastenSidebar,
} from './ui/ZettelkastenSidebar'
import { createNoteSequenceCardsViewRegistration } from './ui/NoteSequenceCardsView'

export default class ZettelkastenPlugin extends Plugin {
  private settingsManager!: SettingsManager
  private commandRegistry = new CommandRegistry(this)
  private groupPanelCommands: string[] = []

  async onload() {
    // Saved settings change what the sidebar shows
    this.settingsManager = new SettingsManager(this, () => {
      const { workspace } = this.app
      this.syncGroupPanels()
      for (const type of [VIEW_TYPE_ZETTELKASTEN, VIEW_TYPE_ZETTELKASTEN_SECTION])
        for (const leaf of workspace.getLeavesOfType(type))
          if (leaf.view instanceof ZettelkastenSidebar) leaf.view.refresh()
    })
    await this.settingsManager.load()
    this.addSettingTab(new SettingsTab(this.app, this))

    const fileService = new FileService(this.app)
    const noteSequenceService = new NoteSequenceService(this.app, (file) =>
      isZettel(this.app, file, this.settingsManager.get('zettel'))
    )

    // Views must be registered before Obsidian restores the workspace layout, or their tabs go blank
    this.registerView(VIEW_TYPE_ZETTELKASTEN, (leaf) => new ZettelkastenSidebar(leaf, this))
    this.registerView(
      VIEW_TYPE_ZETTELKASTEN_SECTION,
      (leaf) => new ZettelkastenSidebar(leaf, this, true)
    )
    this.registerView(
      VIEW_TYPE_NOTE_SEQUENCES,
      (leaf) => new NoteSequencesView(leaf, noteSequenceService)
    )
    this.registerView(
      VIEW_TYPE_SEQUENCE_NAVIGATOR,
      (leaf) => new SequenceNavigatorView(leaf, noteSequenceService)
    )

    const sequences = this.settingsManager.get('noteSequences')
    if (sequences.enabled && sequences.showSequencesView) {
      this.registerBasesView(
        'note-sequence-cards',
        createNoteSequenceCardsViewRegistration(noteSequenceService)
      )
    }

    this.app.workspace.onLayoutReady(() => {
      this.commandRegistry.registerAll(
        allCommands,
        {
          app: this.app,
          fileService,
          settingsManager: this.settingsManager,
          noteSequenceService,
          ...noteKinds(this.app, fileService, this.settingsManager),
        },
        this.settingsManager.getEnabledCommandsMap()
      )

      this.syncGroupPanels()

      // Mobile can restore the sidebar outside the left dock
      const { workspace } = this.app
      if (Platform.isMobile && workspace.getLeavesOfType(VIEW_TYPE_ZETTELKASTEN).length) {
        void revealZettelkastenSidebar(workspace)
      }
    })
  }

  /**
   * Property groups set to their own panel get an "Open … panel" command; panels of groups
   * that no longer have one (switched off, renamed, removed) close, returning them to the sidebar
   */
  private syncGroupPanels(): void {
    for (const id of this.groupPanelCommands) this.removeCommand(id)
    const groups = this.settingsManager
      .get('zettelkastenSidebar')
      .propertyGroups.filter((g) => g.panel && g.name.trim() && g.property.trim())
    this.groupPanelCommands = groups.map((group) => this.addGroupPanelCommand(group))
    closePanelsExcept(this.app.workspace, new Set(groups.map(groupSectionId)))
  }

  private addGroupPanelCommand(group: PropertyGroup): string {
    const name = group.name.trim()
    const id = `open-group-panel-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
    this.addCommand({
      id,
      name: `Open ${name} panel`,
      icon: group.icon || 'tags',
      callback: () => void openSectionPanel(this.app.workspace, groupSectionId(group)),
    })
    return id
  }

  public getSettingsManager(): SettingsManager {
    return this.settingsManager
  }

  public getCommandRegistry(): CommandRegistry {
    return this.commandRegistry
  }

  /** Add a command to the palette straight away and remember it */
  public async enableCommand(commandId: string): Promise<void> {
    this.commandRegistry.enableCommand(commandId)
    await this.settingsManager.enableCommand(commandId)
  }

  /** Remove a command from the palette straight away and remember it */
  public async disableCommand(commandId: string): Promise<void> {
    this.commandRegistry.disableCommand(commandId)
    await this.settingsManager.disableCommand(commandId)
  }
}
