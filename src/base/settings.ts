import type { NoteOrder } from './noteOrder'
/**
 * Plugin Settings
 *
 * Defines all configurable settings for the Zettelkasten plugin
 */

/**
 * Filename format modes for zettel notes
 */
export enum FilenameFormat {
  /**
   * Pure ZettelId only (e.g., "20240612153000000a1b2.md")
   */
  ID_ONLY = 'id-only',

  /**
   * ZettelId + title (e.g., "20240612153000000a1b2 My Note.md"), with an optional separator
   */
  ID_TITLE = 'id-title',
}

/**
 * Zettel detection mode
 */
export enum ZettelDetectionMode {
  /**
   * Detect zettels based on folder location
   */
  FOLDER = 'folder',

  /**
   * Detect zettels based on tags
   */
  TAG = 'tag',

  /**
   * Detect zettels based on links to a target note
   */
  LINK = 'link',

  /**
   * Detect zettels based on a frontmatter property ("key: value", or "key:" for exists)
   */
  PROPERTY = 'property',
}

/**
 * Settings for command availability
 */
export interface CommandSettings {
  /**
   * Map of command ID to enabled state
   * If command ID is not in map, uses command's default enabled state
   */
  enabledCommands: Record<string, boolean>
}

/**
 * Settings for zettel notes
 */
export interface ZettelSettings {
  /**
   * Enable/disable zettel note type
   * @default true
   */
  enabled: boolean

  /**
   * How to detect zettel notes: FOLDER (the slip-box) or PROPERTY.
   * TAG and LINK are not allowed: they stamp type tags or bare links onto permanent notes.
   * @default ZettelDetectionMode.FOLDER
   */
  zettelDetectionMode: ZettelDetectionMode

  /**
   * Property that marks zettel notes (only used when zettelDetectionMode is PROPERTY)
   * @default "type: permanent"
   */
  zettelTag: string

  /**
   * The slip-box: one flat folder holding permanent notes, structure notes and the Index
   * @default "slipbox"
   */
  defaultFolder: string

  /**
   * Path to template file (relative to vault root)
   * If empty, uses inline template
   * @default ""
   */
  templatePath: string

  /**
   * Inline template content (used if templatePath is empty)
   */
  template: string

  /**
   * Filename format mode
   * @default FilenameFormat.ID_TITLE
   */
  filenameFormat: FilenameFormat

  /**
   * Optional separator between ID and title (only used when filenameFormat is ID_TITLE)
   * @default ""
   */
  separator: string

  /**
   * Whether to open newly created zettels in editor
   * @default true
   */
  openOnCreate: boolean
}

/**
 * Settings for fleeting notes
 */
export interface FleetingSettings {
  /**
   * Enable/disable fleeting note type
   * @default true
   */
  enabled: boolean

  /**
   * How to detect fleeting notes (folder-based or tag-based)
   * @default ZettelDetectionMode.FOLDER
   */
  detectionMode: ZettelDetectionMode

  /**
   * Tag to identify fleeting notes (only used when detectionMode is TAG)
   * @default "fleeting"
   */
  tag: string

  /**
   * Folder for fleeting notes: the single capture inbox
   * @default "inbox"
   */
  folder: string

  /**
   * Path to template file (relative to vault root)
   * If empty, uses inline template
   * @default ""
   */
  templatePath: string

  /**
   * Inline template content (used if templatePath is empty)
   * @default "# {{title}}\n\n"
   */
  template: string

  /**
   * Whether to open newly created fleeting notes in editor
   * @default true
   */
  openOnCreate: boolean
}

/**
 * Settings for structure notes and the Index.
 * Both live in the slip-box (zettel.defaultFolder); structure notes are marked `type: structure`.
 */
export interface IndexSettings {
  /**
   * Enable/disable structure notes
   * @default true
   */
  enabled: boolean

  /**
   * Path to structure note template file (relative to vault root)
   * If empty, uses inline template
   * @default ""
   */
  templatePath: string

  /**
   * Inline structure note template (used if templatePath is empty)
   */
  template: string

  /**
   * Whether to open newly created structure notes in editor
   * @default true
   */
  openOnCreate: boolean
}

/**
 * Settings for literature notes
 */
export interface LiteratureSettings {
  /**
   * Enable/disable literature note type
   * @default true
   */
  enabled: boolean

  /**
   * How to detect literature notes (folder-based or tag-based)
   * @default ZettelDetectionMode.FOLDER
   */
  detectionMode: ZettelDetectionMode

  /**
   * Tag to identify literature notes (only used when detectionMode is TAG)
   * @default "literature"
   */
  tag: string

  /**
   * Folder for literature notes, one per source
   * @default "reference"
   */
  folder: string

  /**
   * Path to template file (relative to vault root)
   * If empty, uses inline template
   * @default ""
   */
  templatePath: string

  /**
   * Inline template content (used if templatePath is empty)
   */
  template: string

  /**
   * Whether to open newly created literature notes in editor
   * @default true
   */
  openOnCreate: boolean
}

/**
 * Bookmark type for saved references
 */
export interface Bookmark {
  type: 'file' | 'search' | 'graph' | 'folder'
  path?: string
  title: string
  query?: string
}

/**
 * A sidebar section that groups notes by the values of one property, e.g. themes or domains
 */
export interface PropertyGroup {
  /** Section name, e.g. "Themes" */
  name: string
  /** Frontmatter property whose values become the subsections, e.g. "theme" */
  property: string
  /** Lucide icon name for the section heading */
  icon: string
  /** In its own sidebar panel (opened by an "Open … panel" command) instead of the sidebar */
  panel?: boolean
  /** Only notes whose `filterProperty` contains `filterValue`, e.g. type = permanent */
  filterProperty?: string
  filterValue?: string
  /** URL values group under their website (`https://www.goodreads.com/…` → goodreads.com) */
  bySite?: boolean
  /** Only notes in the Zettelkasten's own folders (inbox, literature, slip-box, projects) */
  zettelkastenOnly?: boolean
  /** Only notes whose `type` is one of these (empty: any type) */
  includeTypes?: string[]
  /** Never notes whose `type` is one of these; wins over `includeTypes` */
  excludeTypes?: string[]
  /** Nest each note under its parent in a sequence (Folgezettel), collapsible */
  keepSequences?: boolean
}

/**
 * Settings for projects
 */
export interface ProjectSettings {
  /**
   * Enable/disable projects section
   * @default false
   */
  enabled: boolean

  /**
   * How to detect project notes (folder-based or tag-based)
   * @default ZettelDetectionMode.FOLDER
   */
  detectionMode: ZettelDetectionMode

  /**
   * Tag to identify project notes (only used when detectionMode is TAG)
   * @default "project"
   */
  tag: string

  /**
   * Folder for project notes
   * @default "projects"
   */
  folder: string

  /**
   * Path to template file (relative to vault root)
   * If empty, uses inline template
   * @default ""
   */
  templatePath: string

  /**
   * Inline template content (used if templatePath is empty)
   * @default "# {{title}}\n\n## Overview\n\n## Tasks\n\n"
   */
  template: string

  /**
   * Whether to open newly created project notes in editor
   * @default true
   */
  openOnCreate: boolean
}

/**
 * Settings for the Zettelkasten sidebar view
 */
export interface ZettelkastenSidebarSettings {
  /**
   * Custom name for inbox section
   * @default "Inbox"
   */
  inboxName: string

  /**
   * Custom name for zettels section
   * @default "Zettels"
   */
  zettelsName: string

  /**
   * Custom name for literature section
   * @default "Literature"
   */
  literatureName: string

  /**
   * Custom name for index section
   * @default "Index"
   */
  indexName: string

  /**
   * Custom name for projects section
   * @default "Projects"
   */
  projectsName: string

  /**
   * Custom name for bookmarks section
   * @default "Bookmarks"
   */
  bookmarksName: string

  /**
   * Show inbox section in sidebar
   * @default true
   */
  showInbox: boolean

  /**
   * Show inbox files subsection
   * @default true
   */
  showInboxFiles: boolean

  /**
   * Show zettels section in sidebar
   * @default true
   */
  showZettels: boolean

  /**
   * Show zettel files subsection
   * @default true
   */
  showZettelFiles: boolean

  /**
   * Show literature section in sidebar
   * @default true
   */
  showLiterature: boolean

  /**
   * Show literature files subsection
   * @default true
   */
  showLiteratureFiles: boolean

  /**
   * Show index section in sidebar
   * @default true
   */
  showIndex: boolean

  /**
   * Show index files subsection
   * @default true
   */
  showIndexFiles: boolean

  /**
   * Show projects section in sidebar
   * @default false
   */
  showProjects: boolean

  /**
   * Show project files subsection
   * @default true
   */
  showProjectFiles: boolean

  /**
   * Dashboard note for fleeting/inbox section
   * @default ""
   */
  dashboardFleetingNote: string

  /**
   * Dashboard note for zettel section
   * @default ""
   */
  dashboardZettelNote: string

  /**
   * Dashboard note for literature section
   * @default ""
   */
  dashboardLiteratureNote: string

  /**
   * Dashboard note for index section
   * @default ""
   */
  dashboardIndexNote: string

  /**
   * Dashboard note for projects section
   * @default ""
   */
  dashboardProjectsNote: string

  /**
   * Filter tag for inbox section (empty = no additional filter)
   * @default ""
   */
  inboxFilterTag: string

  /**
   * Filter tag for zettels section (empty = no additional filter)
   * @default ""
   */
  zettelsFilterTag: string

  /**
   * Filter tag for literature section (empty = no additional filter)
   * @default ""
   */
  literatureFilterTag: string

  /**
   * Filter tag for index section (empty = no additional filter)
   * @default ""
   */
  indexFilterTag: string

  /**
   * Filter tag for projects section (empty = no additional filter)
   * @default ""
   */
  projectsFilterTag: string

  /**
   * Saved bookmarks
   * @default []
   */
  bookmarks: Bookmark[]

  /**
   * User-defined sections grouping notes by a property (themes, info types, domains…)
   * @default []
   */
  propertyGroups: PropertyGroup[]

  /**
   * Frontmatter property holding a note's icon (a Lucide name); empty turns note icons off
   * @default "icon"
   */
  iconProperty: string

  /**
   * Collapsible tree, pages (a section fills the sidebar, with a back button), or auto:
   * the tree on desktop and tablets, pages on phones
   * @default "auto"
   */
  layout: 'auto' | 'collapsible' | 'pages'

  /**
   * Note order per section id, set from the section's menu; unset sections keep their default
   * (areas newest first, property groups by title)
   * @default {}
   */
  sort: Record<string, NoteOrder>
}

/**
 * Settings for note sequences
 */
export interface NoteSequenceSettings {
  /**
   * Enable/disable note sequences feature
   * @default true
   */
  enabled: boolean

  /**
   * Show sequences view (card view of all sequences)
   * @default true
   */
  showSequencesView: boolean
}

/**
 * Main plugin settings interface
 */
export interface PluginSettings {
  /**
   * Command settings
   */
  commands: CommandSettings

  /**
   * Zettel note settings
   */
  zettel: ZettelSettings

  /**
   * Fleeting note settings
   */
  fleeting: FleetingSettings

  /**
   * Structure note and Index settings
   */
  index: IndexSettings

  /**
   * Literature note settings
   */
  literature: LiteratureSettings

  /**
   * Project note settings
   */
  projects: ProjectSettings

  /**
   * Zettelkasten sidebar view settings
   */
  zettelkastenSidebar: ZettelkastenSidebarSettings

  /**
   * Note sequence settings
   */
  noteSequences: NoteSequenceSettings
}
