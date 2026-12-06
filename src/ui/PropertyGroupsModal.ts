import { Modal, Setting, SettingGroup, setIcon, type App } from 'obsidian'
import type { PropertyGroup } from '../base/settings'
import type SettingsManager from '../settings/SettingsManager'
import { IconSuggest, TextSuggest, propertyNames } from './TextSuggest'
import { propertyValues } from '../base/propertyGroups'

const KEY = 'zettelkastenSidebar.propertyGroups'

/** Edit the sidebar's property groups: one titled block per group, a labelled row per field */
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
  private async edit<K extends keyof PropertyGroup>(
    i: number,
    field: K,
    value: PropertyGroup[K]
  ): Promise<void> {
    const groups = this.groups()
    groups[i] = { ...groups[i], [field]: value }
    await this.save(groups)
  }

  private render(): void {
    const { contentEl } = this
    contentEl.empty()
    contentEl.addClass('zk-property-groups')
    contentEl.createEl('p', {
      cls: 'setting-item-description',
      text: 'Each group adds a sidebar section that lists the values of one property, with the notes under each value. Linked values open their note.',
    })
    this.groups().forEach((group, i) => this.renderGroup(group, i))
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

  private renderGroup(group: PropertyGroup, i: number): void {
    const heading = (name: string) => name.trim() || `Group ${i + 1}`
    const block = new SettingGroup(this.contentEl).setHeading(heading(group.name))
    block.addExtraButton((b) =>
      b
        .setIcon('trash')
        .setTooltip('Remove group')
        .onClick(async () => {
          await this.save(this.groups().filter((_, j) => j !== i))
          this.render()
        })
    )

    let nameInput: HTMLInputElement | undefined
    const setName = (value: string) => {
      block.setHeading(heading(value))
      void this.edit(i, 'name', value)
    }
    block.addSetting((s) => {
      s.setName('Name')
        .setDesc('Section heading in the sidebar')
        .addText((t) => {
          nameInput = t.inputEl
          t.setPlaceholder('Themes').setValue(group.name).onChange(setName)
        })
    })
    block.addSetting((s) => {
      s.setName('Property')
        .setDesc('Frontmatter property whose values become subsections')
        .addText((t) => {
          t.setPlaceholder('For example: theme')
            .setValue(group.property)
            .onChange((v) => void this.edit(i, 'property', v))
          // Picking a property names an unnamed group after it
          new TextSuggest(this.app, t.inputEl, propertyNames(this.app), (v) => {
            void this.edit(i, 'property', v)
            if (nameInput && !nameInput.value.trim()) {
              nameInput.value = v.charAt(0).toUpperCase() + v.slice(1)
              setName(nameInput.value)
            }
          })
        })
    })
    this.renderFilter(block, group, i)
    block.addSetting((s) => {
      s.setName('Zettelkasten notes only')
        .setDesc('Only notes in the inbox, literature, slip-box and projects folders')
        .addToggle((t) =>
          t
            .setValue(!!group.zettelkastenOnly)
            .onChange((on) => void this.edit(i, 'zettelkastenOnly', on))
        )
    })
    block.addSetting((s) => {
      s.setName('Group links by website')
        .setDesc('Web addresses become their site, so every goodreads.com link shares one value')
        .addToggle((t) =>
          t.setValue(!!group.bySite).onChange((on) => void this.edit(i, 'bySite', on))
        )
    })
    block.addSetting((s) => {
      s.setName('Keep sequences')
        .setDesc(
          'Nest each note under its parent in a folgezettel sequence (…570g under …570); a parent with notes below it gets a chevron to fold them.'
        )
        .addToggle((t) =>
          t.setValue(!!group.keepSequences).onChange((on) => void this.edit(i, 'keepSequences', on))
        )
    })
    block.addSetting((s) => {
      s.setName('Own panel')
        .setDesc(
          'Show this group in its own sidebar panel instead of the Zettelkasten sidebar, opened with the command "Open <name> panel"'
        )
        .addToggle((t) =>
          t.setValue(!!group.panel).onChange((on) => void this.edit(i, 'panel', on))
        )
    })
    block.addSetting((s) => {
      s.setName('Icon').setDesc('Lucide icon name')
      const preview = s.controlEl.createDiv({ cls: 'zk-icon-preview' })
      const show = (icon: string) => setIcon(preview, icon || 'tags')
      show(group.icon)
      s.addText((t) => {
        const set = (v: string) => {
          show(v)
          void this.edit(i, 'icon', v)
        }
        t.setPlaceholder('For example: tags').setValue(group.icon).onChange(set)
        new IconSuggest(this.app, t.inputEl, set)
      })
    })
  }

  /** Optional: only notes whose filter property contains the filter value, e.g. type = permanent */
  private renderFilter(block: SettingGroup, group: PropertyGroup, i: number): void {
    block.addSetting((s) => {
      s.setName('Only notes where')
        .setDesc('Property that limits which notes the group includes. Leave empty for all notes.')
        .addText((t) => {
          const set = (v: string) => void this.edit(i, 'filterProperty', v)
          t.setPlaceholder('For example: type')
            .setValue(group.filterProperty ?? '')
            .onChange(set)
          new TextSuggest(this.app, t.inputEl, propertyNames(this.app), set)
        })
    })
    block.addSetting((s) => {
      s.setName('Contains')
        .setDesc('Value that property must contain. A list matches if any item does.')
        .addText((t) => {
          const set = (v: string) => void this.edit(i, 'filterValue', v)
          // Suggest the values the chosen property takes, read when the field is used
          const values = (query: string) => {
            const key = this.groups()[i]?.filterProperty?.trim()
            if (!key) return []
            return propertyValues(this.app, key)
              .filter((v) => v.toLowerCase().includes(query))
              .slice(0, 20)
          }
          t.setPlaceholder('For example: permanent')
            .setValue(group.filterValue ?? '')
            .onChange(set)
          new TextSuggest(this.app, t.inputEl, values, set)
        })
    })
    const typeList = (field: 'includeTypes' | 'excludeTypes', name: string, desc: string) =>
      block.addSetting((s) => {
        s.setName(name)
          .setDesc(desc)
          .addText((t) =>
            t
              .setPlaceholder('For example: zettel, literature')
              .setValue((group[field] ?? []).join(', '))
              .onChange(
                (v) =>
                  void this.edit(
                    i,
                    field,
                    v
                      .split(',')
                      .map((x) => x.trim())
                      .filter(Boolean)
                  )
              )
          )
      })
    typeList(
      'includeTypes',
      'Only types',
      'Comma-separated note types to show. Leave empty for any type.'
    )
    typeList(
      'excludeTypes',
      'Hide types',
      'Comma-separated note types to never show. Wins over "Only types".'
    )
  }
}
