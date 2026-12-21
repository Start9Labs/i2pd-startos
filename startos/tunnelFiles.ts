import { readdir, readFile, rm, rmdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const ignore =
  <T>(value: T, ...codes: string[]) =>
  (e: NodeJS.ErrnoException): T => {
    if (codes.includes(e.code ?? '')) return value
    throw e
  }

async function readTunnelHostname(dir: string): Promise<string | null> {
  const hostname = await readFile(join(dir, 'hostname'), 'utf8').catch(
    ignore(null, 'ENOENT'),
  )
  return hostname?.trim() || null
}

/** Deletes a tunnel's directory and any parent left empty. Returns its hostname. */
export async function removeTunnelFiles(
  volume: string,
  dir: string,
): Promise<string | null> {
  const path = join(volume, dir)
  const hostname = await readTunnelHostname(path)
  await rm(path, { recursive: true, force: true })
  const hostDir = dirname(dir)
  for (const parent of [hostDir, dirname(hostDir)]) {
    await rmdir(join(volume, parent)).catch(
      ignore(undefined, 'ENOTEMPTY', 'ENOENT'),
    )
  }
  return hostname
}

async function* scanTunnelHostnames(dir: string): AsyncGenerator<string> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(
    ignore([], 'ENOENT'),
  )
  for (const entry of entries) {
    if (entry.isDirectory()) {
      yield* scanTunnelHostnames(join(dir, entry.name))
    } else if (entry.isFile() && entry.name === 'hostname') {
      const hostname = await readTunnelHostname(dir)
      if (hostname) yield hostname
    }
  }
}

/**
 * Deletes i2pd's `destinations/` keys for addresses that no tunnel still holds.
 * Requires the updated tunnel configuration on disk.
 * Live destinations use in-memory keys.
 */
export async function removeDestinationKeys(
  volume: string,
  hostnames: string[],
): Promise<void> {
  const unused = new Set(hostnames)
  if (unused.size === 0) return

  for await (const hostname of scanTunnelHostnames(join(volume, 'tunnels'))) {
    unused.delete(hostname)
    if (unused.size === 0) return
  }

  const dir = join(volume, 'destinations')
  for (const file of await readdir(dir).catch(ignore([], 'ENOENT'))) {
    const address = /^([a-z2-7]+)\.\d+\.dat$/.exec(file)?.[1]
    if (address && unused.has(`${address}.b32.i2p`)) {
      await rm(join(dir, file), { force: true })
    }
  }
}
