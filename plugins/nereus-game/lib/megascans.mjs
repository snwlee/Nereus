// Keep identical in nereus-game and nereus-3d for standalone installs.
import { createHash } from 'node:crypto'
import { constants, readFileSync } from 'node:fs'
import { lstat, mkdtemp, open, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'

function requirePlan(ok, reason) {
  if (!ok) throw new Error(reason)
}

function label(value) {
  return typeof value === 'string' && value.trim() && value.length <= 160 && !/[\x00-\x1f]/.test(value)
}

async function stage(name, directory, remaining) {
  const stat = await lstat(name)
  requirePlan(stat.isFile() && stat.nlink === 1 && stat.size > 0 && stat.size <= remaining, 'Invalid file or byte budget')
  const source = await open(name, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
  try {
    const current = await source.stat()
    requirePlan(current.dev === stat.dev && current.ino === stat.ino && current.size === stat.size, 'File changed')
    const hash = createHash('sha256')
    const target = await open(join(directory, name), 'wx', 0o600)
    try {
      const stream = source.createReadStream({ end: stat.size - 1 })
      stream.on('data', chunk => hash.update(chunk))
      await pipeline(stream, target.createWriteStream())
      requirePlan(stream.bytesRead === stat.size, 'Incomplete copy')
      return { name, bytes: stat.size, sha256: hash.digest('hex') }
    } finally {
      await target.close()
    }
  } finally {
    await source.close()
  }
}

async function run(plan) {
  requirePlan(plan?.ownedGap === true, 'Check existing assets first')
  if ('query' in plan) {
    requirePlan(label(plan.query) && Object.keys(plan).length === 2, 'Expected search only')
    const url = new URL('https://www.fab.com/search')
    url.searchParams.set('q', 'Quixel Megascans ' + plan.query.trim())
    return { search: url.href }
  }

  const { listing, acquired, publisher, license, project, use, rightsConfirmed, maxBytes, files } = plan
  requirePlan(Object.keys(plan).length === 10 && publisher === 'Quixel' && license === 'Fab Standard' &&
    rightsConfirmed === true && use === 'embedded-project' && label(project), 'Review project rights')
  requirePlan(typeof listing === 'string' &&
    /^https:\/\/www\.fab\.com\/listings\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(listing), 'Expected Fab listing')
  requirePlan(typeof acquired === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(acquired) &&
    Date.parse(acquired) <= Date.now() && new Date(acquired).toISOString().startsWith(acquired), 'Check acquisition date')
  requirePlan(Number.isSafeInteger(maxBytes) && maxBytes > 0 && Array.isArray(files) && files.length > 0 &&
    files.every(name => typeof name === 'string' && /^[\p{L}\d_-][\p{L}\d _.-]*\.(fbx|glb|obj|png|jpe?g|exr|tga|tiff?)$/iu.test(name) &&
      !/^(con|prn|aux|nul|com\d|lpt\d) *\./i.test(name)), 'Select local model or texture filenames and byte budget')

  const directory = await mkdtemp(join(tmpdir(), 'megascans-'))
  try {
    const records = []
    let bytes = 0
    for (const name of files) {
      const record = await stage(name, directory, maxBytes - bytes)
      bytes += record.bytes
      records.push(record)
    }
    const manifest = { ...plan, terms: 'https://www.fab.com/eula', staged: new Date().toISOString(), bytes, files: records }
    await writeFile(join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 })
    return { directory, bytes }
  } catch (error) {
    await rm(directory, { recursive: true, force: true })
    throw error
  }
}

try {
  console.log(JSON.stringify(await run(JSON.parse(readFileSync(0, 'utf8')))))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
