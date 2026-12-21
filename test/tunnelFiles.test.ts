import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import {
  access,
  mkdir,
  mkdtemp,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  removeDestinationKeys,
  removeTunnelFiles,
} from '../startos/tunnelFiles.ts'

const volumeWith = async (t: TestContext, files: Record<string, string>) => {
  const volume = await mkdtemp(join(tmpdir(), 'i2pd-tunnels-'))
  t.after(() => rm(volume, { recursive: true }))
  for (const [path, content] of Object.entries(files)) {
    await mkdir(join(volume, path, '..'), { recursive: true })
    await writeFile(join(volume, path), content)
  }
  return volume
}

test('deletes the host and package folders with their last tunnel', async (t) => {
  const volume = await volumeWith(t, {
    'tunnels/a/main/tunnel_0/hostname': 'aaa.b32.i2p\n',
    'tunnels/a/main/tunnel_1/hostname': 'bbb.b32.i2p',
    'tunnels/b/main/tunnel_0/hostname': 'ccc.b32.i2p',
  })
  assert.equal(
    await removeTunnelFiles(volume, 'tunnels/a/main/tunnel_0'),
    'aaa.b32.i2p',
  )
  assert.deepEqual(await readdir(join(volume, 'tunnels/a/main')), ['tunnel_1'])
  await removeTunnelFiles(volume, 'tunnels/a/main/tunnel_1')
  assert.deepEqual(await readdir(join(volume, 'tunnels')), ['b'])
  await access(join(volume, 'tunnels/b/main/tunnel_0/hostname'))
})

test('tolerates a tunnel with no files', async (t) => {
  const volume = await volumeWith(t, {})
  assert.equal(await removeTunnelFiles(volume, 'tunnels/a/main/tunnel_0'), null)
  await removeDestinationKeys(volume, ['aaa.b32.i2p'])
})

test("deletes only the removed addresses' destination keys", async (t) => {
  const volume = await volumeWith(t, {
    'destinations/aaa.0.dat': '',
    'destinations/aaa.4.dat': '',
    'destinations/aaab.4.dat': '',
    'destinations/aaa.4.dat.bak': '',
    'destinations/bbb.4.dat': '',
  })
  await removeDestinationKeys(volume, ['aaa.b32.i2p'])
  assert.deepEqual((await readdir(join(volume, 'destinations'))).sort(), [
    'aaa.4.dat.bak',
    'aaab.4.dat',
    'bbb.4.dat',
  ])
})

test('keeps shared keys under a host directory named hostname', async (t) => {
  const volume = await volumeWith(t, {
    'tunnels/a/main/tunnel_0/hostname': 'aaa.b32.i2p',
    'tunnels/b/hostname/tunnel_0/hostname': 'aaa.b32.i2p\n',
    'destinations/aaa.4.dat': '',
  })
  await removeTunnelFiles(volume, 'tunnels/a/main/tunnel_0')
  await removeDestinationKeys(volume, ['aaa.b32.i2p'])
  assert.deepEqual(await readdir(join(volume, 'destinations')), ['aaa.4.dat'])
  await removeTunnelFiles(volume, 'tunnels/b/hostname/tunnel_0')
  await removeDestinationKeys(volume, ['aaa.b32.i2p'])
  assert.deepEqual(await readdir(join(volume, 'destinations')), [])
})
