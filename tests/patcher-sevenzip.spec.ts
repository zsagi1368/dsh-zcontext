/**
 * ZCTX-HARDEN — 7-Zip lookup: a pinned app-managed copy (`%LOCALAPPDATA%\
 * zctx-patch\bin\7z.exe`) beats the PATH lookup, and the PATH hit stays
 * flagged volatile. Background: on this machine the only `7z` on PATH is a
 * TRAE-managed copy under %APPDATA% that disappears with that app.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { locateSevenZip, managedSevenZipPath } from '../patcher/zctx-patch.mjs'

const dirs: string[] = []
const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'zctx-7z-'))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('locateSevenZip: app-managed pin (ZCTX-HARDEN)', () => {
  it('prefers the pinned app-managed copy over the PATH lookup, and is not flagged volatile', () => {
    const dir = tempDir()
    const managed = join(dir, '7z.exe')
    writeFileSync(managed, '')
    const result = locateSevenZip({
      managedPath: managed,
      standardPaths: [join(dir, 'no-program-files.exe')],
      whereImpl: () => 'C:/volatile/trae/7z.exe',
    })
    expect(result).toMatchObject({ ok: true, path: managed, source: 'app-managed', volatile: false })
  })

  it('a missing managed copy falls through to the PATH hit (kept volatile) and misses honestly', () => {
    const dir = tempDir()
    const hit = locateSevenZip({ managedPath: join(dir, 'absent.exe'), standardPaths: [], whereImpl: () => 'C:/volatile/trae/7z.exe' })
    expect(hit).toMatchObject({ ok: true, path: 'C:/volatile/trae/7z.exe', source: 'path-lookup', volatile: true })
    const miss = locateSevenZip({ managedPath: join(dir, 'absent.exe'), standardPaths: [], whereImpl: () => undefined })
    expect(miss.ok).toBe(false)
    // The not-found message names the app-managed copy it looked for (review S1).
    expect(miss.reason).toContain('app-managed')
    expect(miss.guidance).toContain('zctx-patch')
  })

  it('explicit path and standard install still outrank the managed copy', () => {
    const dir = tempDir()
    const managed = join(dir, '7z.exe')
    const standard = join(dir, 'Program7z.exe')
    const explicit = join(dir, 'explicit7z.exe')
    writeFileSync(managed, '')
    writeFileSync(standard, '')
    writeFileSync(explicit, '')
    expect(locateSevenZip({ explicitPath: explicit, managedPath: managed, standardPaths: [standard] })).toMatchObject({ path: explicit, source: 'explicit' })
    expect(locateSevenZip({ managedPath: managed, standardPaths: [standard] })).toMatchObject({ path: standard, source: 'standard-install' })
  })

  it('managedSevenZipPath sits under %LOCALAPPDATA%/zctx-patch/bin', () => {
    expect(managedSevenZipPath().replaceAll('\\', '/')).toMatch(/\/zctx-patch\/bin\/7z\.exe$/)
  })
})
