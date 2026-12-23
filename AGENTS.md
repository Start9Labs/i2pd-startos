# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

## This repo

- **Prune a tunnel only when `sdk.host.get` returns `null`.** A lost key is a permanently lost address, and a _thrown_ lookup is not evidence the host is gone.
- **Don't rename the `set-own-address` action id or move `startos/ownAddress.ts`.** Services that manage their own address import the one and call the other.
- **Keep the health check in `main`.** Only the main procedure reaches the daemon's I2PControl port on `127.0.0.1`; that is why `reloadI2pdTunnels` shells into a temp subcontainer.
