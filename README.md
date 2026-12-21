<p align="center">
  <img src="icon.svg" alt="I2Pd Logo" width="21%">
</p>

# I2Pd on StartOS

> Everything not listed in this document should behave the same as upstream
> i2pd. If a feature, setting, or behavior is not mentioned here, the upstream
> documentation is accurate and fully applicable — see the Documentation
> section of `instructions.md` for links.

[i2pd](https://github.com/PurpleI2P/i2pd) is a C++ router for the I2P network. On StartOS it does two jobs: it lets you reach I2P sites through a proxy, and — through the URL plugin — it gives **any other installed service** a `.b32.i2p` address, the same way the Tor package gives them onion addresses.

- **Upstream repo:** <https://github.com/PurpleI2P/i2pd>
- **Wrapper repo:** <https://github.com/Start9Labs/i2pd-startos>

---

## Table of Contents

- [Image and Container Runtime](#image-and-container-runtime)
- [Volume and Data Layout](#volume-and-data-layout)
- [File Models](#file-models)
- [Dependencies](#dependencies)
- [Network Access and Interfaces](#network-access-and-interfaces)
- [Installation and First-Run Flow](#installation-and-first-run-flow)
- [Actions](#actions)
- [Tasks](#tasks)
- [Health Checks](#health-checks)
- [Backups and Restore](#backups-and-restore)
- [Limitations and Differences](#limitations-and-differences)
- [Quick Reference for AI Consumers](#quick-reference-for-ai-consumers)

---

## Image and Container Runtime

One image, built here.

| Property      | Value                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------------- |
| Image         | Built from this repo's `Dockerfile`                                                                               |
| Architectures | x86_64, aarch64, riscv64                                                                                          |
| Entrypoint    | Overridden — the router is launched against the volume's `i2pd.conf` and data directory, not the image's defaults |

| Subcontainer | Purpose                                                       |
| ------------ | ------------------------------------------------------------- |
| `i2pd-sub`   | The ownership oneshot and the router — the one to `attach` to |

**This package declares the `url-v0` plugin**, which is what lets it hand addresses to other services. That is the significant thing about it: most packages are only reachable, while this one makes other packages reachable.

**The router's log stream is filtered before it reaches the service log.** At `warn` a healthy router narrates its routine network weather at ~25 lines a minute, over 98% of its output and none of it actionable. `startos/i2pdLogFilter.ts` drops exactly the measured families — transport-session timeouts and handshake failures, peer-database maintenance, per-stream retry mechanics, tunnel build-and-test churn, SAM per-stream teardown, lookups for departed peers, undecryptable garlic records, and the `Token` diagnostic each health check triggers. Every pattern is anchored to one complete known message, so any line the list has never seen still passes, and each start logs `i2pd log filter active: N known-weather families`. Kept on purpose because each is failure evidence: everything about reseeding, binding, clock skew and router status; `SAM: Bind`, `SAM: Accept error` and `SAM: I2P acceptor has been reset`, the router-side signature of a SAM bridge that stopped serving; and both LeaseSet-publication complaints. **The filter applies at `warn` only** — a user who selects `info` or `debug` in Configure Router is diagnosing something and gets the raw stream.

## Volume and Data Layout

One volume, holding the router's identity and every tunnel's keys.

| Volume | Mount Point     | Purpose                                            |
| ------ | --------------- | -------------------------------------------------- |
| `i2pd` | `/var/lib/i2pd` | Router identity, generated config, and tunnel keys |

Paths below are relative to the volume root, so `etc/i2pd/i2pd.conf` is
`/var/lib/i2pd/etc/i2pd/i2pd.conf` inside the container.

| Path                               | Written by  | Holds                                                   |
| ---------------------------------- | ----------- | ------------------------------------------------------- |
| `config.json`                      | The package | The file model — see [File Models](#file-models)        |
| `own-addresses.json` | The package | Bindings whose service manages its own I2P address |
| `etc/i2pd/i2pd.conf`               | The package | The generated router configuration                      |
| `etc/i2pd/tunnels.conf`            | The package | The generated tunnel definitions                        |
| `tunnels/<pkg>/<host>/tunnel_<n>/` | The package | One tunnel's `.dat` key and its `hostname`              |
| `destinations/<b32>.<type>.dat`    | i2pd        | One address's encryption keys, regenerated when missing |

New destinations use Ed25519 signing and ElGamal encryption. The 679-byte `.dat` format is a 391-byte destination, a 256-byte encryption private key, then a 32-byte signing seed; the signing public key occupies the final 32 bytes of the destination's 128-byte signing field. On update, a stored key whose signing public key is all zero is replaced with a new key, and so a new address; the import field refuses such a key. Startup adjusts volume ownership without changing file modes.

**Each tunnel's key file is what owns its address.** A `.b32.i2p` address is derived from the key, so losing the key loses the address permanently — there is no way to reissue the same one. This is the single most consequential fact about the package, and it drives everything under [Backups and Restore](#backups-and-restore).

## File Models

One model, and two generated files that are not models.

| File           | Format | Modelled                | Written by                    |
| -------------- | ------ | ----------------------- | ----------------------------- |
| `config.json`  | JSON   | Yes — `FileHelper.json` | Init, the actions, the plugin |
| `own-addresses.json` | JSON | Yes — `FileHelper.json` | Set Own Address, the plugin |
| `i2pd.conf`    | INI    | No — generated          | The package, from the model   |
| `tunnels.conf` | INI    | No — generated          | The package, from the model   |

**The two `.conf` files are outputs, not inputs.** They are regenerated from the model whenever it changes, and re-emitted on every init — so an upgrade picks up generator changes shipped with the new package version. A hand edit to either is overwritten.

The model holds the router settings and a **nested map of tunnels**, keyed by package, then host, then index. That map is the package's record of every address it has issued.

Router settings cover the bandwidth class, whether to relay transit traffic (and if so its bandwidth share and tunnel ceiling), whether to run as a floodfill router, the log level, whether the HTTP proxy's address helper is on, and optional overrides for the external address and reseed source. The router console's password lives here too, unset until Set Console Password runs. A `resetPending` flag also lives here, set by Reset Router and consumed at the next start.

## Dependencies

None. i2pd joins the I2P network directly and needs nothing else on the server.

Other services depend on **it**, though not as a StartOS dependency: they receive addresses through the URL plugin.

## Network Access and Interfaces

Five interfaces, plus one port deliberately bound **without** one.

| Interface           | Id        | Type | Port | Description                        |
| ------------------- | --------- | ---- | ---- | ---------------------------------- |
| I2P HTTP Proxy      | `http`    | api  | 4444 | For browsing I2P sites             |
| I2P SOCKS Proxy     | `socks`   | api  | 4447 | The same, over SOCKS               |
| I2P Router Console  | `console` | ui   | 7070 | Monitoring and managing the router |
| I2P SSU2 Transport  | `ssu2`    | p2p  | 4450 | Peer-to-peer transport (UDP)       |
| I2P NTCP2 Transport | `ntcp2`   | p2p  | 4451 | Peer-to-peer transport (TCP)       |

The HTTP proxy listens on IPv4 and IPv6. SOCKS remains IPv4-only: i2pd 3.0.0 requires an IPv4 listener to reply to SOCKS UDP association requests. StartOS forwards TCP and UDP on the SOCKS port; i2pd uses that port for its first UDP association.

**The HTTP proxy's address helper is off by default** (`addresshelper = false`). With it on, a link carrying an `i2paddresshelper=` parameter — what jump services hand out — can add or change an entry in the router's address book. Configure Router turns it on.

**The router console asks for a login at the StartOS proxy** (HTTP Basic, user `admin`, realm `I2Pd`). Until Set Console Password has run, the credential list is empty and every request through an interface address is refused. i2pd's own console auth stays off: `reloadI2pdTunnels` drives the console on `127.0.0.1` inside the container, which the proxy never sees.

**The proxies are not general-purpose privacy proxies.** They reach `.i2p` addresses only — unlike Tor's SOCKS proxy, pointing a browser at them does not anonymize ordinary web traffic.

**SAM is bound on 7656 with no interface exported**, and that is a security decision: SAM is unauthenticated and lets a caller create server destinations, not merely proxy outbound, so it is reachable by other services over the internal bridge and from nowhere else — never on the LAN, clearnet, or Tor.

**A dependent resolves it with `sdk.host.getBridgeAddress`**, importing `samHostId` and `samPort` from `i2pd-startos/startos/utils` rather than hardcoding either; `socksHostId` and `socksPort` are exported alongside them for a dependent that must dial `.b32.i2p` peers itself. Those four names are a published contract — nothing in this repo outside `interfaces.ts` references them, so renaming one breaks dependents with no signal here.

**The two transport ports are exported so they can be forwarded.** Without a consistent external port mapping the router reports itself firewalled behind a symmetric NAT, and inbound tunnel delivery fails — which breaks every server tunnel this package issues. They are interfaces so the user can allow that forwarding.

**The transports run over IPv6 as well as IPv4.** When exactly one public IPv6 address is exposed on NTCP2's port, the package seeds `ntcp2.addressv6` with it, and the router restarts when that seed changes; otherwise the option is omitted. SSU2 address discovery updates both transports and can replace the seed with the server's egress IPv6 address, even when no NTCP2 IPv6 address is enabled in Interfaces. An advertised address therefore does not establish that NTCP2 is reachable there. The package never hands i2pd the container's own ULA.

## Installation and First-Run Flow

Install seeds the configuration and generates the two `.conf` files. The router starts immediately.

**The first three to ten minutes are spent finding peers and integrating into the network**, and the router is not usable until that finishes. A "loading" state on a fresh install is normal, not a fault.

Addresses for other services are not created here — they are requested from the other service's own interface settings, through the plugin, which is why this package's own actions for them are hidden.

## Actions

Six actions, and three of them are hidden.

### Configure Router

The router's own settings: bandwidth class, transit traffic, floodfill, log level, external address, and reseed URL.

- **What it changes:** the router settings in the model, and through them the generated configuration.
- **Cost:** saving restarts the router, so the service is briefly interrupted and needs several minutes to re-integrate.
- **Repeat safety:** idempotent; the form is pre-filled.
- **Floodfill is rejected with the Low bandwidth class**, and nothing is saved when it is — raise the class first, then re-run.
- **Transit is off by default**, so the router carries only the traffic of services on this server. Enabling it makes the node relay for other I2P users — good for the network, and a meaningful increase in bandwidth and connections — bounded by the share and the transit-tunnel ceiling that appear with it. Floodfill is the other setting that carries other people's traffic.
- **The bandwidth class costs nothing while transit is off.** Every limit i2pd offers — the class, the share, the tunnel ceiling — caps relayed traffic alone and never this router's own, which is why `notransit` rather than a low class is what takes relaying to zero, and why the class can stay high enough for LeaseSet publication to land.
- **The external address override is for hosts the router cannot detect correctly**, and setting it wrongly is a good way to become unreachable.
- **Address Helper is off by default.** Turn it on only to use jump-service links, which add or change address-book entries through the HTTP proxy.

### Set Console Password

Generates a random password for the router console and returns it with the username (`admin`).

- **What it changes:** the password in the model, and through it the credential the StartOS proxy accepts on the console interface.
- **Cost:** none; the router keeps running.
- **Repeat safety:** each run replaces the password, so the old one stops working. Once one is set, the action asks for confirmation first.

### Reset Router

Clears what the router has cached about the I2P network and restarts, so it selects peers from scratch.

- **When to run it:** the router cannot find peers, or stays unintegrated long past the first ten minutes.
- **What it changes:** it queues the wipe; the deletion happens at the next start, before any daemon exists — a running router holds netDb and peer profiles in memory and would write the same ones straight back.
- **Cost:** several minutes offline while it reseeds.
- **Repeat safety:** safe to re-run.
- **Your addresses and the router identity are not affected.** The wipe is a deny-list — `netDb/` and `peerProfiles/` — so `tunnels/`, `router.keys` and `router.info` are never in scope.

### Add I2P Tunnel — hidden

**Not user-facing in the Actions list.** It is the action the URL plugin invokes when a user asks for an I2P address on another service's interface, so it is reached from _there_, not from here.

- **What it changes:** generates a key, derives the address, records the tunnel in the model, and regenerates the tunnel configuration.
- **It can also import an existing key**, which is how an address is moved between servers.
- **Repeat safety:** each run without an imported key produces a **new** address.
- **It refuses** this package's own interfaces; a binding whose service manages its own address through Set Own Address; disabled bindings or selected interfaces that are no longer exported; bindings with no bridge-reachable address; plaintext tunnels over TLS-only bindings; and duplicate port and SSL settings on an existing I2P address.

### Delete I2P Tunnel — hidden

The counterpart, also invoked through the plugin.

- **What it changes:** removes one port binding from the address. The tunnel directory and **its key** are deleted only when that was the tunnel's last binding — an address serving both an SSL and a plaintext port keeps its key until both are gone. i2pd's `destinations/` files for the address go with it, unless another tunnel holds the same imported address.
- **Deleting the last binding is irreversible.** The address cannot be reissued without the key it was derived from.
- **Uninstalling a service has the same effect on its addresses.** The plugin deletes the tunnels and keys of a host that no longer exists, and leaves every other service's tunnels in place.

### Set Own Address — hidden

Run by another service, never by a user. A service that creates its own destination over SAM, as Bitcoin does, runs it to claim one of its own bindings and report the address it serves there, if it has one.

- **What it changes:** the binding's entry in `own-addresses.json`. The plugin lists the address in that interface's I2Pd section with no delete button, because the key belongs to the service and the router configuration has no tunnel for it.
- **While a binding is claimed**, Add I2P Tunnel refuses it, even when the service has no address to list. Tunnels added earlier stay and can still be deleted.
- **A service can claim only its own bindings.** StartOS supplies the caller's identity.
- **A service calls it through `setupOwnI2pAddress`** from `i2pd-startos/startos/ownAddress`.

## Tasks

One, and it never holds the service.

| Task                 | Severity  | Raised when                   | Points to            |
| -------------------- | --------- | ----------------------------- | -------------------- |
| Set console password | important | no console password is stored | Set Console Password |

The router runs while it is open; only the console stays locked.

## Health Checks

Two checks: the router's integration, and whether its exposed transport addresses are usable.

| Check               | Displayed as        | Method                                                                       |
| ------------------- | ------------------- | ---------------------------------------------------------------------------- |
| `i2pd`              | "I2P Network"       | i2pd's I2PControl `RouterInfo` on loopback                                   |
| `transport-gateway` | "Transport Gateway" | the gateways of the public NTCP2/SSU2 addresses against `getOutboundGateway` |

It authenticates on each check, then asks the router for `net.status`, `net.error`, `netdb.knownpeers` and `netdb.activepeers`. It reports integration with the network rather than a bound port — which is what makes the first several minutes read as starting rather than failing. Each HTTPS request has a ten-second inactivity timeout, and the self-signed certificate is accepted only for this loopback request.

**It is written to distinguish "slow" from "never".** Everything reads as starting during a five-minute grace period. Past it, an empty network database means the router never reached a reseed server and will not recover on its own; native router errors (1: clock skew, 2: offline, 5: no descriptors) are surfaced with their number. NAT classifications (3 and 4) are not fatal errors. A router that has reseeded but has no active peers yet reports starting.

**It fails closed.** Failed authentication, a JSON-RPC error, or a reply missing any of the four numeric metrics reports starting rather than success. Tokens are renewed on every check, including after a daemon restart. Upstream 3.0.0 accepts the required `Token` but also logs `I2PControl: RouterInfo unknown request Token` while iterating RouterInfo parameters; this diagnostic is not an authentication failure, and the log filter drops it at `warn`.

**Transport Gateway checks each transport and address family separately.** It fails when a transport's exposed addresses for a family all sit on gateways other than the service's outbound gateway. The router learns each family's address from its outbound traffic, so in that case it cannot use the address the user exposed. NTCP2 exposure cannot satisfy SSU2's check, or vice versa. Extra exposures alongside the outbound gateway pass for the same transport and family. Remapped external ports still count as exposures for this gateway check; a pass does not verify port forwarding or advertised ports. With no public transport address exposed, it reports disabled.

The empty-network-database case is usually not an I2P fault: reseeding resolves hostnames over the container's resolver, so a server whose DNS is not answering breaks I2P alone and looks like an I2P bug. A router that reseeded but stays unintegrated is usually a reachability problem instead — the transport ports not being forwarded is the common cause, and it also shows in the router console as a firewalled status.

## Backups and Restore

Backups exclude only the volume-root paths `netDb/`, `peerProfiles/`, `tags/`, `certificates`, and `i2pd.pid`. They keep the configuration, router identity, **every tunnel key**, and `addressbook/`, which stores user-added names that reseeding cannot recover.

**`router.info` is derived state that is deliberately kept.** Restoring `router.keys` without it lands i2pd on a "malformed, creating new" path that emits one `Identity` parse error per netDb entry before it recovers.

**This backup is the only thing standing between you and permanently losing every `.b32.i2p` address you have issued.** The addresses are derived from the keys; without a key, an address is gone and cannot be recreated, and any service that published it becomes unreachable at it forever.

**Uninstalling the package deletes those keys**, with the same effect. Take a backup first if the addresses matter.

A restored instance comes back with the same router identity and the same addresses, and needs several minutes to re-integrate with the network before they resolve again.

## Limitations and Differences

1. **Tunnel keys are irreplaceable.** Losing them — by uninstalling, or by restoring without a backup — permanently loses every address issued.
2. **The proxies reach `.i2p` addresses only.** They are not a general privacy proxy.
3. **SAM is unauthenticated**, and is deliberately reachable only from other services on this server.
4. **The generated `.conf` files are overwritten** on every init and every configuration change; hand edits do not survive.
5. **Both transport ports need forwarding** for inbound tunnels to work, or the router reports itself firewalled.
6. **Integration takes minutes** after every start, not seconds.
7. **The tunnel actions are hidden**, because they belong to the plugin flow on other services' pages.
8. **Transit relaying is off by default.** This router carries only the traffic of services on this server until Configure Router turns transit on.
9. **The router's log is filtered at `warn`**, dropping known-benign network weather. Selecting `info` or `debug` disables the filter along with raising the level.
10. **The HTTP proxy's address helper is off by default**, so jump-service links do nothing until Configure Router turns it on.
11. **The router console requires a login**, unavailable until Set Console Password has run. Other services on this server can still reach it over the internal bridge without one.

---

## Quick Reference for AI Consumers

```yaml
package_id: i2pd
image: built from ./Dockerfile
architectures:
  - x86_64
  - aarch64
  - riscv64
subcontainers:
  - i2pd-sub
volumes:
  i2pd: /var/lib/i2pd
file_models:
  - config.json # i2pd.conf and tunnels.conf are generated from it, not modelled
startos_managed_env_vars: []
dependencies: []
interfaces:
  http: { type: api, port: 4444 } # .i2p addresses only
  socks: { type: api, port: 4447 } # .i2p addresses only
  console: { type: ui, port: 7070 } # proxy basic auth, user admin
  ssu2: { type: p2p, port: 4450 } # forward for inbound tunnels
  ntcp2: { type: p2p, port: 4451 } # forward for inbound tunnels
actions:
  - configure-router
  - set-console-password # generates and returns the console login
  - reset-router # only-running; queues a netDb wipe applied at next start
  - add-i2p-tunnel # hidden; invoked via the URL plugin
  - delete-i2p-tunnel # hidden; invoked via the URL plugin
  - set-own-address # hidden; run by a service that serves its own address over SAM
tasks:
  - set-console-password # important; while no console password is stored
health_checks:
  - i2pd # displayed "I2P Network"; I2PControl RouterInfo, 5-min grace period
  - transport-gateway # displayed "Transport Gateway"; exposed transport gateways vs. outbound gateway
```
