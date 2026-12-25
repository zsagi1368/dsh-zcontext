// asar-read.mjs — the minimum READ-ONLY Electron asar reader the upgrade
// probes need (header walk + one-entry read + listing). Packed entries are
// read from the archive; `unpacked` ones from the sibling `<archive>.unpacked`
// directory. Nothing here writes.
import { closeSync, existsSync, openSync, readFileSync, readSync } from 'node:fs'

/**
 * Open an archive for reading.
 * @param {string} archive path to `app.asar`
 * @returns {{ entry: (path: string) => object | undefined, read: (path: string) => Buffer | undefined, list: (prefix: string) => string[], close: () => void } | null}
 *          null when the archive does not exist.
 */
export function openAsar(archive) {
  if (!existsSync(archive)) return null
  const fd = openSync(archive, 'r')
  try {
    const head = Buffer.alloc(16)
    readSync(fd, head, 0, 16, 0)
    const headerSize = head.readUInt32LE(4)
    const jsonLen = head.readUInt32LE(12)
    const jsonBuf = Buffer.alloc(jsonLen)
    readSync(fd, jsonBuf, 0, jsonLen, 16)
    const header = JSON.parse(jsonBuf.toString('utf8'))
    const dataStart = 8 + headerSize
    const entry = (path) => {
      let node = { files: header.files }
      for (const part of path.split('/').filter(Boolean)) {
        if (node.files === undefined || node.files[part] === undefined) return undefined
        node = node.files[part]
      }
      return node
    }
    const read = (path) => {
      const node = entry(path)
      if (node === undefined || node.files !== undefined || node.link !== undefined) return undefined
      if (node.unpacked) return readFileSync(`${archive}.unpacked/${path}`)
      const buf = Buffer.alloc(node.size)
      readSync(fd, buf, 0, node.size, dataStart + Number(node.offset))
      return buf
    }
    const list = (prefix) => {
      const start = entry(prefix)
      if (start === undefined) return []
      const out = []
      const walk = (node, rel) => {
        for (const [name, child] of Object.entries(node.files ?? {})) {
          const childRel = rel ? `${rel}/${name}` : name
          if (child.files !== undefined) walk(child, childRel)
          else out.push(childRel)
        }
      }
      walk(start, prefix)
      return out
    }
    return { entry, read, list, close: () => closeSync(fd) }
  } catch (error) {
    closeSync(fd)
    throw error
  }
}

/** The entry's text, or undefined. */
export function readText(asar, path) {
  const buf = asar.read(path)
  return buf === undefined ? undefined : buf.toString('utf8')
}
