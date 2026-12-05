import { Modal, Setting, type App } from 'obsidian'
import type { PropertyGroup } from '../base/settings'
import type SettingsManager from '../settings/SettingsManager'

const KEY = 'zettelkastenSidebar.propertyGroups'

/** Edit the sidebar's property groups: a name, a property and an icon each */
export class PropertyGroupsModal extends Modal {
  private settings: SettingsManager

  constructor(app: App, settings: SettingsManager) {
    super(app)
    this.settings = settings
    this.setTitle('Property groups')
  }

  onOpen(): void {
    this.render()
  }

  private groups(): PropertyGroup[] {
    return [...this.settings.get('zettelkastenSidebar').propertyGroups]
  }

  private async save(groups: PropertyGroup[]): Promise<void> {
    await this.settings.setPath(KEY, groups)
  }

  /** Save one field of one group without redrawing, so typing keeps focus */
  private edit(i: number, field: keyof PropertyGroup) {
    return (value: string) => {
      const groups = this.groups()
      groups[i] = { ...groups[i], [field]: value }
      void this.save(groups)
    }
  }

  private render(): void {
    const { contentEl } = this
    contentEl.empty()
    contentEl.createEl('p', {
      cls: 'setting-item-description',
      text: 'Each group is a sidebar section listing the values of one property, such as theme, domain or epistemic-type, with the notes under each value. Linked values open their note.',
    })

    this.groups().forEach((group, i) => {
      new Setting(contentEl)
        .addText((t) =>
          t.setPlaceholder('Name').setValue(group.name).onChange(this.edit(i, 'name'))
        )
        .addText((t) =>
          t.setPlaceholder('Property').setValue(group.property).onChange(this.edit(i, 'property'))
        )
        .addText((t) =>
          t.setPlaceholder('Icon').setValue(group.icon).onChange(this.edit(i, 'icon'))
        )
        .addExtraButton((b) =>
          b
            .setIcon('trash')
            .setTooltip('Remove group')
            .onClick(async () => {
              await this.save(this.groups().filter((_, j) => j !== i))
              this.render()
            })
        )
    })

    new Setting(contentEl).addButton((b) =>
      b
        .setButtonText('Add group')
        .setCta()
        .onClick(async () => {
          await this.save([...this.groups(), { name: '', property: '', icon: 'tags' }])
          this.render()
        })
    )
  }
}
