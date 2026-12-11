import { i2pdConfig } from './fileModels/i2pd'
import { i18n } from './i18n'
import { sdk } from './sdk'
import {
  consolePort,
  consoleUsername,
  ntcp2Port,
  samHostId,
  samPort,
  socksHostId,
  socksPort,
  ssu2Port,
} from './utils'

export const setInterfaces = sdk.setupInterfaces(async ({ effects }) => {
  // I2P exposes SOCKS proxy on port 4447 (i2p network only)
  // and HTTP proxy on port 4444 (i2p network only)
  // These are not general privacy proxies like Tor's SOCKS5

  const socksMulti = sdk.MultiHost.of(effects, socksHostId)
  const socksOrigin = await socksMulti.bindPort(socksPort, {
    protocol: null,
    // The first SOCKS5 UDP association uses the listener port.
    transport: ['tcp', 'udp'],
    preferredExternalPort: socksPort,
    addSsl: null,
    secure: { ssl: false },
  })

  const socksInterface = sdk.createInterface(effects, {
    name: i18n('I2P SOCKS Proxy'),
    id: 'socks',
    description: i18n('SOCKS proxy for I2P network (i2p addresses only)'),
    type: 'api',
    masked: false,
    schemeOverride: { ssl: 'socks5', noSsl: 'socks5' },
    username: null,
    path: '',
    query: {},
  })

  const httpMulti = sdk.MultiHost.of(effects, 'http-multi')
  const httpOrigin = await httpMulti.bindPort(4444, {
    protocol: null,
    transport: 'tcp',
    preferredExternalPort: 4444,
    addSsl: null,
    secure: { ssl: false },
  })

  const httpInterface = sdk.createInterface(effects, {
    name: i18n('I2P HTTP Proxy'),
    id: 'http',
    description: i18n('HTTP proxy for I2P network (i2p addresses only)'),
    type: 'api',
    masked: false,
    schemeOverride: null,
    username: null,
    path: '',
    query: {},
  })

  const sockReceipt = await socksOrigin.export([socksInterface])
  const httpReceipt = await httpOrigin.export([httpInterface])

  // SAM is unauthenticated, so it is bound without an exported interface:
  // reachable by other services on the host bridge via
  // `sdk.host.getBridgeAddress`, never on the LAN, clearnet, or Tor.
  await sdk.MultiHost.of(effects, samHostId).bindPort(samPort, {
    protocol: null,
    transport: 'tcp',
    preferredExternalPort: samPort,
    addSsl: null,
    secure: { ssl: false },
  })

  const consoleMulti = sdk.MultiHost.of(effects, 'console-multi')
  const consolePassword = await i2pdConfig
    .read((c) => c.consolePassword)
    .const(effects)
  // An empty credential list rejects every request until a password is set.
  const consoleOrigin = await consoleMulti.bindPort(consolePort, {
    protocol: 'http',
    preferredExternalPort: consolePort,
    proxy: {
      auth: {
        type: 'basic',
        credentials: consolePassword
          ? [{ username: consoleUsername, password: consolePassword }]
          : [],
        realm: 'I2Pd',
      },
    },
  })

  const consoleInterface = sdk.createInterface(effects, {
    name: i18n('I2P Router Console'),
    id: 'console',
    description: i18n('Web console for monitoring and managing the I2P router'),
    type: 'ui',
    masked: false,
    schemeOverride: { ssl: 'https', noSsl: 'http' },
    username: null,
    path: '',
    query: {},
  })

  const consoleReceipt = await consoleOrigin.export([consoleInterface])

  // Bind the SSU2 (UDP) and NTCP2 (TCP) transport ports so StartOS / UPnP
  // can forward them from the external network.  Without a consistent
  // external port mapping i2pd shows "Firewalled - Symmetric NAT" and
  // inbound tunnel delivery fails, which breaks server tunnels.
  const ssu2Multi = sdk.MultiHost.of(effects, 'ssu2-multi')
  const ssu2Origin = await ssu2Multi.bindPort(ssu2Port, {
    protocol: null,
    transport: 'udp',
    preferredExternalPort: ssu2Port,
    addSsl: null,
    secure: { ssl: false },
  })
  const ssu2Interface = sdk.createInterface(effects, {
    name: i18n('I2P SSU2 Transport'),
    id: 'ssu2',
    description: i18n('I2P SSU2 peer-to-peer transport port'),
    type: 'p2p',
    masked: false,
    schemeOverride: null,
    username: null,
    path: '',
    query: {},
  })
  const ssu2Receipt = await ssu2Origin.export([ssu2Interface])

  const ntcp2Multi = sdk.MultiHost.of(effects, 'ntcp2-multi')
  const ntcp2Origin = await ntcp2Multi.bindPort(ntcp2Port, {
    protocol: null,
    transport: 'tcp',
    preferredExternalPort: ntcp2Port,
    addSsl: null,
    secure: { ssl: false },
  })
  const ntcp2Interface = sdk.createInterface(effects, {
    name: i18n('I2P NTCP2 Transport'),
    id: 'ntcp2',
    description: i18n('I2P NTCP2 peer-to-peer transport port'),
    type: 'p2p',
    masked: false,
    schemeOverride: null,
    username: null,
    path: '',
    query: {},
  })
  const ntcp2Receipt = await ntcp2Origin.export([ntcp2Interface])

  return [sockReceipt, httpReceipt, consoleReceipt, ssu2Receipt, ntcp2Receipt]
})
