import {
  defaultRouter,
  i2pdConfig,
  tunnelDir,
  generateI2pdConf,
  generateTunnelsConf,
} from '../fileModels/i2pd'
import { sdk } from '../sdk'
import { i18n } from '../i18n'
import { removeDestinationKeys, removeTunnelFiles } from '../tunnelFiles'
import { reloadI2pdTunnels } from '../utils'

const { InputSpec, Value } = sdk

const inputSpec = InputSpec.of({
  urlPluginMetadata: Value.hidden<{
    interfaceId: string
    packageId: string
    hostId: string
    internalPort: number
    ssl: boolean
    public: boolean
    hostname: string
    port: number | null
    info: unknown
  }>(),
})

export const deleteI2pTunnel = sdk.Action.withInput(
  'delete-i2p-tunnel',

  async () => ({
    name: i18n('Delete I2P Tunnel'),
    description: i18n('Remove an I2P tunnel'),
    warning: i18n(
      'This I2P address stops serving this port. If it serves no other port, its key is deleted and the address is gone for good; it cannot be issued again.',
    ),
    allowedStatuses: 'any',
    group: null,
    visibility: 'hidden',
  }),

  inputSpec,

  async () => null,

  async ({ effects, input }) => {
    const { packageId, hostId, hostname, port, ssl } = input.urlPluginMetadata

    const config = await i2pdConfig.read().once()
    const i2pServices = structuredClone(config?.i2pServices || {})
    const services = i2pServices[packageId]?.[hostId]
    if (!services) return

    let deleted = false
    for (const [key, svc] of Object.entries(services)) {
      let tunnelHostname: string | undefined
      try {
        const content = await sdk.volumes.i2pd.readFile(
          `${tunnelDir(packageId, hostId, key)}/hostname`,
        )
        tunnelHostname = content.toString().trim()
      } catch (e: any) {
        if (e?.code !== 'ENOENT') throw e
        continue
      }

      if (tunnelHostname !== hostname) continue

      // Found the matching entry — remove the specific port
      const portKey = port !== null ? String(port) : null
      if (portKey && svc.ports[portKey]) {
        const portInfo = svc.ports[portKey]!
        if (portInfo.ssl === ssl) {
          delete svc.ports[portKey]
        }
      }

      // If no ports remain, remove the entire entry and clean up files
      if (Object.keys(svc.ports).length === 0) {
        delete services[key]
        await removeTunnelFiles(
          sdk.volumes.i2pd.path,
          tunnelDir(packageId, hostId, key),
        )
        deleted = true
      }
      break
    }

    // Clean up empty host/package entries
    if (Object.keys(services).length === 0) {
      delete i2pServices[packageId][hostId]
    }
    if (Object.keys(i2pServices[packageId] || {}).length === 0) {
      delete i2pServices[packageId]
    }

    const updatedConfig = {
      ...config,
      i2pServices,
      ownAddresses: config?.ownAddresses ?? {},
      floodfill: config?.floodfill ?? { enabled: false },
      router: config?.router ?? defaultRouter,
      resetPending: config?.resetPending ?? false,
    }
    await i2pdConfig.write(effects, updatedConfig)
    await sdk.volumes.i2pd.writeFile(
      'etc/i2pd/i2pd.conf',
      generateI2pdConf(updatedConfig),
    )
    await sdk.volumes.i2pd.writeFile(
      'etc/i2pd/tunnels.conf',
      generateTunnelsConf(updatedConfig),
    )
    await reloadI2pdTunnels(effects)
    if (deleted) await removeDestinationKeys(sdk.volumes.i2pd.path, [hostname])
  },
)
