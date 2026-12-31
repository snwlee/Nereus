import { expect, test } from 'vitest'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

const read = (file: string) => readFileSync(file, 'utf8')
const plan = {
  ownedGap: true, use: 'embedded-project', publisher: 'Quixel',
  listing: 'https://www.fab.com/listings/12345678-1234-4234-8234-123456789abc',
  acquired: '2026-01-01', license: 'Fab Standard', project: 'Garden',
  rightsConfirmed: true, maxBytes: 8, files: ['rock.fbx', 'base.png']
}

test('both distributions ship the same helper', () => {
  expect(read('plugins/nereus-game/lib/megascans.mjs')).toBe(read('plugins/nereus-3d/lib/megascans.mjs'))
})

for (const plugin of ['nereus-game', 'nereus-3d']) {
  const root = 'plugins/' + plugin
  test(plugin + ' routes Megascans to its own workflow', () => {
    const skill = plugin === 'nereus-game' ? 'asset' : 'threejs'
    const route = JSON.parse(read(root + '/nereus-extension.json')).routes.find(r => r.skill === plugin + ':' + skill)
    expect(new RegExp(route.re, 'i').test('Quixel Megascans')).toBe(true)
    expect(read(root + '/skills/' + skill + '/SKILL.md')).toContain('megascans.mjs')
    if (skill === 'asset') expect(read(root + '/skills/unity/SKILL.md')).toContain('Megascans')
  })

  test(plugin + ' standalone selective import', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'scans-test-'))
    try {
      copyFileSync(root + '/lib/megascans.mjs', join(cwd, 'cli.mjs'))
      const run = (input: object) => spawnSync(process.execPath, ['cli.mjs'], {
        cwd, input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, TMPDIR: cwd, TEMP: cwd, TMP: cwd }
      })
      const link = new URL(JSON.parse(run({ ownedGap: true, query: 'rock & sand' }).stdout).search)
      expect(link.origin + link.pathname).toBe('https://www.fab.com/search')
      expect(link.searchParams.get('q')).toBe('Quixel Megascans rock & sand')
      for (const file of [...plan.files, 'unused.png']) writeFileSync(join(cwd, file), 'mock')
      if (process.platform === 'win32') symlinkSync(cwd, join(cwd, 'link.png'), 'junction')
      else symlinkSync('unused.png', join(cwd, 'link.png'))
      const before = readdirSync(cwd)
      for (const bad of [
        { ownedGap: false }, { rightsConfirmed: 'yes' }, { license: 'unknown' }, { publisher: 'Other' },
        { listing: plan.listing.replace('fab.com', 'fab.com.invalid') }, { acquired: '2025-02-30' },
        { use: 'redistribute' }, { maxBytes: 7 }, { files: [] },
        ...['../x.png', 'dir\\x.png', 'link.png', 'rock.fbx', 'missing.png', 'cli.mjs'].map(f => ({ files: ['rock.fbx', f] }))
      ]) {
        expect(run({ ...plan, ...bad }).status, JSON.stringify(bad)).toBe(1)
        expect(readdirSync(cwd)).toEqual(before)
      }
      const result = run(plan)
      expect(result.status, result.stderr).toBe(0)
      const { directory } = JSON.parse(result.stdout)
      expect(readdirSync(directory).sort()).toEqual(['base.png', 'manifest.json', 'rock.fbx'])
      const manifest = JSON.parse(read(join(directory, 'manifest.json')))
      expect(manifest).toMatchObject({ listing: plan.listing, license: plan.license, acquired: plan.acquired })
      expect(manifest.files).toEqual(plan.files.map(name => ({
        name, bytes: 4, sha256: createHash('sha256').update('mock').digest('hex')
      })))
      expect(read(join(directory, 'rock.fbx'))).toBe('mock')
      expect(JSON.parse(run(plan).stdout).directory).not.toBe(directory)
    } finally {
      rmSync(cwd, { recursive: true, force: true })
    }
  }, 15000)
}
