import { healthFns } from '@start9labs/start-sdk'
import { request } from 'node:https'
import { rm } from 'node:fs/promises'
import { i18n } from './i18n'
import { sdk } from './sdk'
import {
  i2pdConfig,
  generateI2pdConf,
  generateTunnelsConf,
} from './fileModels/i2pd'
import { CHURN_FAMILY_COUNT, i2pdLogFilter } from './i2pdLogFilter'
import {
  I2PCONTROL_PASSWORD,
  i2pControlPort,
  ntcp2Port,
  ntcp2PublicIpv6,
  ssu2Port,
  transportPublicGateways,
} from './utils'

/** Accepts the self-signed certificate on loopback only. */
const i2pControlRpc = (
  method: string,
  params: Record<string, unknown>,
  signal: AbortSignal,
) =>
  new Promise<any>((resolve, reject) => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
    const req = request(
      {
        hostname: '127.0.0.1',
        port: i2pControlPort,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
        rejectUnauthorized: false,
        signal,
      },
      (res) => {
        let data = ''
        res.on('error', reject)
        res.on('data', (chunk: string) => (data += chunk))
        res.on('end', () => {
          try {
            resolve(JSON.parse(data))
          } catch {
            reject(new Error('Invalid JSON'))
          }
        })
      },
    )
    req.on('error', reject)
    req.setTimeout(10_000, () => req.destroy(new Error('I2PControl timeout')))
    req.write(body)
    req.end()
  })

/**
 * The router's own account of its network integration. Past the grace period
 * the states that will not resolve on their own report `failure` and say what
 * is wrong, so "still starting" cannot mean "never".
 */
async function checkRouter(
  signal: AbortSignal,
): Promise<healthFns.HealthCheckResult> {
  try {
    const auth = await i2pControlRpc(
      'Authenticate',
      { API: 1, Password: I2PCONTROL_PASSWORD },
      signal,
    )
    const token = auth?.result?.Token
    if (typeof token !== 'string' || !token) {
      throw new Error('I2PControl authentication failed')
    }
    const info = await i2pControlRpc(
      'RouterInfo',
      {
        Token: token,
        'i2p.router.net.status': null,
        'i2p.router.net.error': null,
        'i2p.router.netdb.knownpeers': null,
        'i2p.router.netdb.activepeers': null,
      },
      signal,
    )
    const netStatus = info?.result?.['i2p.router.net.status']
    const netError = info?.result?.['i2p.router.net.error']
    const knownPeers = info?.result?.['i2p.router.netdb.knownpeers']
    const activePeers = info?.result?.['i2p.router.netdb.activepeers']

    if (
      ![netStatus, netError, knownPeers, activePeers].every(
        (value) => typeof value === 'number' && Number.isFinite(value),
      )
    ) {
      return {
        result: 'starting',
        message: i18n('Starting the I2P router'),
      }
    }

    // An empty netDb means reseed never landed — the router has nothing to
    // connect to and will not recover on its own. It reseeds over HTTPS by
    // hostname, so the usual cause is that the server cannot resolve names.
    if (knownPeers <= 1) {
      return {
        result: 'failure',
        message: i18n(
          'No peers found. The router could not reach a reseed server, which usually means this server cannot resolve DNS. Check System > DNS Servers.',
        ),
      }
    }

    // RouterError 3 and 4 describe NAT, not fatal router failures.
    if (netError !== 0 && netError !== 3 && netError !== 4) {
      return {
        result: 'failure',
        message: i18n('The I2P router reported error status ${status}', {
          status: String(netError),
        }),
      }
    }

    // Reseeded, but no tunnels yet — this one does resolve itself.
    if (activePeers === 0) {
      return {
        result: 'starting',
        message: i18n('Building the network database'),
      }
    }

    return {
      result: 'success',
      message: i18n('Integrated with the I2P network (${peers} active peers)', {
        peers: String(activePeers),
      }),
    }
  } catch {
    return {
      result: 'starting',
      message: i18n('Starting the I2P router'),
    }
  }
}

export const main = sdk.setupMain(async ({ effects }) => {
  console.info('Starting I2Pd!')

  // Re-sync conf files to the volume on every start so they always reflect the
  // current config.json.  Actions (addI2pTunnel, deleteI2pTunnel, etc.) also
  // write here, and i2pd is pointed at these paths via --conf, so hot-reload
  // (reloadI2pdTunnels) picks up the latest tunnels.conf without a restart.
  const config = await i2pdConfig.read().once()

  // Queued by the Reset Router action, applied here because no daemon exists
  // yet. Deny-list rather than allow-list: `tunnels/` holds the key material
  // behind every issued .b32.i2p, and `router.keys` is this router's identity.
  // `router.info` stays too — it is derived from those keys, but i2pd meets
  // keys-without-descriptor with a "malformed, creating new" path that emits
  // one Identity parse error per netDb entry it was mid-way through.
  if (config?.resetPending) {
    for (const path of ['netDb', 'peerProfiles']) {
      await rm(sdk.volumes.i2pd.subpath(path), { recursive: true, force: true })
    }
    await i2pdConfig.merge(effects, { resetPending: false })
    console.info('Router network database cleared; reseeding from scratch')
  }

  if (config) {
    await sdk.volumes.i2pd.writeFile(
      'etc/i2pd/i2pd.conf',
      generateI2pdConf(config, await ntcp2PublicIpv6(effects).const()),
    )
    await sdk.volumes.i2pd.writeFile(
      'etc/i2pd/tunnels.conf',
      generateTunnelsConf(config),
    )
  }

  const i2pdSub = sdk.SubContainer.of(
    effects,
    { imageId: 'i2pd' },
    sdk.Mounts.of().mountVolume({
      volume: sdk.volumes.i2pd,
      subpath: null,
      mountpoint: '/var/lib/i2pd',
      readonly: false,
    }),
    'i2pd-sub',
  )

  const filterLog = (config?.router?.loglevel ?? 'warn') === 'warn'
  if (filterLog) {
    // One line per start so a support reader can tell the filter is engaged,
    // and how big the drop list was, without reading source.
    console.info(
      `i2pd log filter active: ${CHURN_FAMILY_COUNT} known-weather families`,
    )
  }

  return sdk.Daemons.of(effects)
    .addOneshot('fix-perms', {
      subcontainer: i2pdSub,
      exec: {
        command: [
          'sh',
          '-c',
          'chown -R i2pd:i2pd /var/lib/i2pd && { [ -e /var/lib/i2pd/certificates ] || ln -s /usr/share/i2pd/certificates /var/lib/i2pd/certificates; }',
        ],
        user: 'root',
      },
      requires: [],
    })
    .addDaemon('i2pd', {
      subcontainer: i2pdSub,
      exec: {
        command: [
          'i2pd',
          '--conf=/var/lib/i2pd/etc/i2pd/i2pd.conf',
          '--datadir=/var/lib/i2pd',
        ],
        // Drop the router's known network-weather lines (see i2pdLogFilter.ts).
        // Both callbacks or neither: supplying either one switches the child's
        // stdio to pipes — all three streams, stdin included — and a pipe
        // nothing reads blocks i2pd once 64 KiB backs up.
        ...(filterLog
          ? {
              onStdout: i2pdLogFilter(process.stdout),
              onStderr: i2pdLogFilter(process.stderr),
            }
          : {}),
      },
      ready: {
        display: i18n('I2P Network'),
        gracePeriod: 5 * 60 * 1000,
        fn: checkRouter,
      },
      requires: ['fix-perms'],
    })
    .addHealthCheck('transport-gateway', {
      ready: {
        display: i18n('Transport Gateway'),
        fn: async () => {
          const outbound = await sdk.getOutboundGateway(effects).once()
          const exposed = [
            ...(
              await transportPublicGateways(
                effects,
                'ntcp2-multi',
                ntcp2Port,
                'ntcp2',
              ).once()
            ).map((exposure) => ({ ...exposure, transport: 'NTCP2' })),
            ...(
              await transportPublicGateways(
                effects,
                'ssu2-multi',
                ssu2Port,
                'ssu2',
              ).once()
            ).map((exposure) => ({ ...exposure, transport: 'SSU2' })),
          ]
          if (!exposed.length)
            return {
              result: 'disabled',
              message: i18n('No public transport address is exposed'),
            }
          // One transport's exposure cannot satisfy the other's gateway requirement.
          const stranded = [
            ...new Set(exposed.map((e) => e.transport)),
          ].flatMap((transport) =>
            (['ipv4', 'ipv6'] as const).flatMap((family) => {
              const gateways = [
                ...new Set(
                  exposed
                    .filter(
                      (e) => e.transport === transport && e.family === family,
                    )
                    .map((e) => e.gateway),
                ),
              ]
              return gateways.length && !gateways.includes(outbound)
                ? [{ transport, family, gateways }]
                : []
            }),
          )
          if (stranded.length)
            return {
              result: 'failure',
              message: i18n(
                'The I2P transports are exposed over ${family} on ${exposed}, but this service’s outbound traffic leaves through ${outbound}. The router learns its address from outbound traffic, so it cannot use the exposed address. Set this service’s outbound gateway to ${exposed}, or expose the transports on ${outbound}.',
                {
                  family: stranded
                    .map(
                      (s) =>
                        `${s.transport} ${s.family === 'ipv4' ? 'IPv4' : 'IPv6'}`,
                    )
                    .join(', '),
                  exposed: [
                    ...new Set(stranded.flatMap((s) => s.gateways)),
                  ].join(', '),
                  outbound,
                },
              ),
            }
          return {
            result: 'success',
            message: i18n('Exposed on the outbound gateway (${gateway})', {
              gateway: outbound,
            }),
          }
        },
      },
      requires: ['i2pd'],
    })
})
