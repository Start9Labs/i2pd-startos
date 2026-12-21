import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { T } from '@start9labs/start-sdk'
import { ownAddressStore } from '../startos/fileModels/ownAddresses.ts'

test('claim cleanup leaves unrelated bindings intact', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'i2p-own-addresses-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const claims = ownAddressStore(join(dir, 'own-addresses.json'))
  const effects = {} as T.Effects
  const peer = { packageId: 'first', hostId: 'peer', internalPort: 8333 }
  const sibling = { ...peer, internalPort: 8334 }
  const otherHost = { ...peer, hostId: 'another-peer' }
  const otherService = { ...peer, packageId: 'second' }
  const address = { hostname: `${'a'.repeat(52)}.b32.i2p` }

  await claims.set(effects, peer, { hostname: null })
  assert.equal(await claims.has(peer), true)
  await claims.set(effects, peer, address)
  await claims.set(effects, sibling, { hostname: null })
  await claims.set(effects, otherHost, address)
  await claims.set(effects, otherService, address)

  await claims.set(effects, peer, null)
  assert.equal(await claims.has(peer), false)
  assert.equal(await claims.has(sibling), true)

  await claims.pruneHost(effects, peer, async () => false)
  assert.equal(await claims.has(sibling), true)
  await claims.pruneHost(effects, peer, async () => true)
  assert.equal(await claims.has(sibling), false)
  assert.deepEqual(await claims.read().once(), [
    { ...otherHost, ...address },
    { ...otherService, ...address },
  ])
})
