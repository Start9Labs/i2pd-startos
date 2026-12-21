import { FileHelper } from '@start9labs/start-sdk'
import type { T } from '@start9labs/start-sdk'
import { addI2pTunnel } from '../actions/addI2pTunnel'
import { deleteI2pTunnel } from '../actions/deleteI2pTunnel'
import {
  tunnelDir,
  i2pdConfig,
  ownAddresses,
  generateI2pdConf,
  generateTunnelsConf,
} from '../fileModels/i2pd'
import type { AddressHost } from '../fileModels/ownAddresses'
import { removeDestinationKeys, removeTunnelFiles } from '../tunnelFiles'
import { reloadI2pdTunnels } from '../utils'
import { sdk } from '../sdk'

export const registerUrlPlugin = sdk.setupOnInit(async (effects) =>
  sdk.plugin.url.register(effects, { tableAction: addI2pTunnel }),
)

function lookupHost(effects: T.Effects, { packageId, hostId }: AddressHost) {
  const host = sdk.host.get(effects, { packageId, hostId })
  const unavailable = (e: unknown) => {
    console.warn(`Skipping cleanup for ${packageId}/${hostId}: ${String(e)}`)
    return undefined
  }
  return {
    const: () => host.const().catch(unavailable),
    once: () => host.once().catch(unavailable),
  }
}

async function exportI2pUrl(
  effects: T.Effects,
  hostnameInfo: Omit<T.PluginHostnameInfo, 'public' | 'info'>,
  removeAction: typeof deleteI2pTunnel | null,
) {
  await sdk.plugin.url
    .exportUrl(effects, {
      hostnameInfo: { ...hostnameInfo, public: true, info: null },
      removeAction,
      overflowActions: [],
    })
    .catch((e) => {
      console.error('Failed to export url', e)
    })
}

async function exportOwnAddresses(effects: T.Effects) {
  const addresses = (await ownAddresses.read().const(effects)) ?? []
  for (const { packageId, hostId, internalPort, hostname } of addresses) {
    const target = { packageId, hostId }
    const lookup = lookupHost(effects, target)
    const host = await lookup.const()
    if (host === null) {
      await ownAddresses.pruneHost(
        effects,
        target,
        async () => (await lookup.once()) === null,
      )
      continue
    }
    if (hostname === null || !host?.bindings[internalPort]) continue

    await exportI2pUrl(
      effects,
      { packageId, hostId, internalPort, hostname, ssl: false, port: null },
      null,
    )
  }
}

export const exportUrls = sdk.plugin.url.setupExportedUrls(
  async ({ effects }) => {
    const i2pServices =
      (await i2pdConfig.read((t) => t.i2pServices).const(effects)) || {}

    // Phase 1: Remove I2P tunnel entries whose target interface no longer exists
    const cleaned = structuredClone(i2pServices)
    const removed: string[] = []
    const removedHostnames: string[] = []

    for (const [packageId, hosts] of Object.entries(cleaned)) {
      if (!hosts) continue

      for (const [hostId, services] of Object.entries(hosts)) {
        // Prune only on a confirmed-gone host. `sdk.host.get` returns null when
        // the host no longer exists; a thrown lookup (e.g. a legacy entry the
        // OS can't resolve) keeps the entry and its key material.
        const host = await lookupHost(effects, { hostId, packageId }).const()
        if (host !== null) continue

        for (const index of Object.keys(services ?? {})) {
          const hostname = await removeTunnelFiles(
            sdk.volumes.i2pd.path,
            tunnelDir(packageId, hostId, index),
          )
          if (hostname) removedHostnames.push(hostname)
        }
        delete hosts[hostId]
        removed.push(`${packageId}/${hostId}`)
      }

      if (Object.keys(hosts).length === 0) delete cleaned[packageId]
    }

    // Persist the cleaned config if we dropped any stale entries. We must NOT
    // return early here: setupExportedUrls calls clearUrls({ except }) with the
    // URLs exported during this run, so returning before Phase 2 would leave
    // `except` empty and transiently wipe every package's I2P address from
    // every host — firing host-info watchers and restarting every service that
    // watches its own address. Instead we fall through and export the
    // survivors in the same pass, so clearUrls only prunes the genuinely-stale
    // entries.
    if (removed.length) {
      console.info(`Removed stale I2P tunnel entries: ${removed.join(', ')}`)
      // merge() cannot remove a record entry; replace the map whole.
      await i2pdConfig.update(
        effects,
        (config) => config && { ...config, i2pServices: cleaned },
        { allowWriteAfterConst: true },
      )
      // Unlike Tor (where the file model IS the daemon's config file), i2pd
      // reads generated conf files — re-emit them from the updated config and
      // hot-reload the running router so it actually drops the stale tunnels.
      const updated = await i2pdConfig.read().once()
      if (updated) {
        await sdk.volumes.i2pd.writeFile(
          'etc/i2pd/i2pd.conf',
          generateI2pdConf(updated),
        )
        await sdk.volumes.i2pd.writeFile(
          'etc/i2pd/tunnels.conf',
          generateTunnelsConf(updated),
        )
        await reloadI2pdTunnels(effects)
        await removeDestinationKeys(sdk.volumes.i2pd.path, removedHostnames)
      }
    }

    // Phase 2: Export URLs for all surviving entries
    for (const [packageId, hosts] of Object.entries(cleaned)) {
      if (!hosts) continue
      for (const [hostId, services] of Object.entries(hosts)) {
        for (const [i, svc] of Object.entries(services ?? {})) {
          const hostnameFile = FileHelper.string({
            base: sdk.volumes.i2pd,
            subpath: `${tunnelDir(packageId, hostId, i)}/hostname`,
          })
          const hostname = await hostnameFile.read().const(effects)
          if (!hostname) continue

          for (const [externalPort, portInfo] of Object.entries(
            svc?.ports ?? {},
          )) {
            if (!portInfo) continue
            await exportI2pUrl(
              effects,
              {
                packageId,
                hostId,
                internalPort: portInfo.internalPort,
                ssl: portInfo.ssl,
                hostname: hostname.trim(),
                port: parseInt(externalPort, 10),
              },
              deleteI2pTunnel,
            )
          }
        }
      }
    }

    await exportOwnAddresses(effects)
  },
)
