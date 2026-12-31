import { relative, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'

// Include lazy-loaded chunks, the WebGL fallback art, fonts and install icons.
const root = new URL('../dist/', import.meta.url)
const files = (await readdir(root, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && entry.name !== 'sw.js')
  .map(entry => relative(fileURLToPath(root), join(entry.parentPath, entry.name)).split(sep).join('/'))
  .sort()
const hash = createHash('sha256')
for (const file of files) hash.update(file).update(await readFile(new URL(file, root)))
const worker = await readFile(new URL('./worker.js', import.meta.url), 'utf8')
const version = hash.update(worker).digest('hex').slice(0, 16)
await writeFile(new URL('sw.js', root),
  'const cacheName = "hansa-' + version + '"\nconst assets = ' + JSON.stringify(files) + '\n' + worker)
