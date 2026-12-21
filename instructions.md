# I2Pd

## Documentation

- [i2pd documentation](https://i2pd.readthedocs.io/) — the upstream operator and configuration reference for the router.

## Getting Started

I2P starts as soon as you launch it, but it is not usable straight away: the first 3 to 10 minutes are spent finding peers and joining the network. The **I2P Network** health check reports that progress and turns green once the router is integrated. The wait is normal, not a fault. After its five-minute grace period, it reports router errors such as clock skew or being offline; a firewalled NAT classification alone is not a failure.

## Warnings

- **Uninstalling I2P permanently deletes all I2P tunnel keys and `.b32.i2p` addresses.** Any service reachable through one of those addresses will lose it. Make a backup first if you want to keep your addresses.

## Browsing I2P Sites

To browse the invisible web, configure your web browser's proxy settings to use this server's IP address with the following ports:

- **HTTP proxy:** port 4444
- **SOCKS5 proxy:** port 4447

The HTTP proxy accepts IPv4 and IPv6 connections. Use an IPv4 address for the SOCKS5 proxy.

Please note that these proxies only work for routing traffic to internal .i2p and .b32.i2p addresses. They are not general-purpose privacy proxies for accessing the regular internet (clearnet).

Jump-service links, which add an I2P name to the router's address book as you open them, work only with **Address Helper** turned on in the **Configure Router** action. It is off by default; with it on, such a link can also change an existing entry. Backups keep saved address-book entries.

## Hosting Services on I2P

To give any installed application a `.b32.i2p` address, open that service, go to its **Interfaces** tab, and find the **I2Pd** section under the interface you want to publish. Click **Add I2P Tunnel** there. You can paste the base64-encoded contents of an existing i2pd `.dat` key file to reuse an address you already own, or leave it blank to generate a fresh one.

Two things will stop an address being created. If the interface serves HTTPS only, leave **SSL** switched on — a plaintext tunnel would have nothing to forward to. And if the interface is not exposed at all, enable it first, for the same reason.

Some services, such as Bitcoin, can run their own I2P address through this router. On an interface where a service does that, the **I2Pd** section shows its address with no delete button, and **Add I2P Tunnel** is refused: turn I2P on or off in the settings of that service instead.

The address joins the interface's other addresses immediately, but expect a few minutes before it is reachable over I2P — the router has to build inbound tunnels and publish the address to the network first.

## Relaying for Others

By default this router carries only the traffic of your own services — it relays nothing for anyone else, so running it costs you no bandwidth beyond what you use.

I2P depends on volunteers who do relay, so turning it on is a real contribution. Use the **Configure Router** action, set **Transit Tunnels** to Enabled, and choose how much to give: **Share** is the percentage of the bandwidth class you are willing to hand to relayed traffic, and **Maximum Transit Tunnels** caps how many you carry at once. Every bandwidth setting here bounds relayed traffic only; none of them limits your own.

## If the Router Gets Stuck

A router that cannot find peers — no tunnels after twenty minutes, or a health check reporting no peers found — usually has a stale or empty view of the network.

Run the **Reset Router** action. It clears what the router has cached about the network and restarts so it finds peers from scratch. It takes several minutes to integrate again. Your `.b32.i2p` addresses and the router's own identity are not touched.

If it happens repeatedly, the cause is usually that this server cannot resolve DNS — the router reseeds over HTTPS by hostname. Check **System > DNS Servers**.

## Router Console

Open the **I2P Router Console** from this service's Interfaces section to monitor the router: network status (OK / Firewalled), tunnel creation success rate, known routers, and active tunnels.

The console asks you to sign in. Run the **Set Console Password** action to get the username and password; running it again replaces the password.

## NAT and Reachability

I2P may work behind a NAT out of the box by using intermediary relay nodes. If it does not, or your tunnels remain unreachable, you will need to manually port-forward.

### Port Forwarding Steps

For significantly better performance and to be classified as a directly-reachable ("O-type") router:

1. **Configure your router to forward:**
   - **UDP port 4450** → StartOS IP (e.g., 10.0.0.6):4450 for SSU2 transport
   - **TCP port 4451** → StartOS IP (e.g., 10.0.0.6):4451 for NTCP2 transport

2. Run the **Configure Router** action and put your external IP address or hostname in the **External IP / Hostname** field, so the router advertises a reachable address to its peers.

Saving restarts the router. Give it 5–10 minutes to settle; the router console should move from "Firewalled" to "OK".

Send I2Pd's outbound traffic through the same gateway you publish its ports on. The router learns its address from the connections it opens to other routers, so if they leave through a different gateway it advertises an address nobody can reach it at and stays firewalled. Through StartTunnel, those routers would also see your home IP. The **Transport Gateway** health check fails when the two don't match, and names the gateway to choose.
