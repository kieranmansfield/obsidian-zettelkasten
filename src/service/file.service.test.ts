import { describe, expect, it, vi } from 'vitest'
import type { App } from 'obsidian'
import FileService from './file.service'

// obsidian has no runtime code outside the app
vi.mock('obsidian', () => ({ TFolder: class {}, normalizePath: (p: string) => p }))

const service = (vault: object) => new FileService({ vault } as unknown as App)

describe('linksFollowRenames', () => {
  it('blocks only when Obsidian says links are not updated', () => {
    expect(service({ getConfig: () => false }).linksFollowRenames()).toBe(false)
    expect(service({ getConfig: () => true }).linksFollowRenames()).toBe(true)
    expect(service({}).linksFollowRenames()).toBe(true)
  })
})
