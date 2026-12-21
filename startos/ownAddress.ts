import {
  ExtendedVersion,
  StartSdk,
  T,
  VersionRange,
} from '@start9labs/start-sdk'

type Sdk = ReturnType<StartSdk<T.SDKManifest>['build']>

/** The first I2Pd release with Set Own Address. */
const servicesMaySetAddresses = VersionRange.parse('>=3.0.0:5')

export type OwnI2pAddress = {
  hostId: T.HostId
  internalPort: number
  /** The address the service serves itself through SAM, or `null` while it has none. */
  hostname: { const(effects: T.Effects): Promise<string | null> }
}

/**
 * Init and uninit scripts for a service that creates its own I2P destination
 * through the SAM bridge. I2Pd then lists that address on the binding's
 * interface, with no way to delete it there, and refuses to add a tunnel to it.
 * Pass the result to both `setupInit`, after the interfaces, and `setupUninit`.
 *
 * Init runs again whenever the address changes or I2Pd is installed or updated.
 * Uninit always clears the entry, since the version or flavor coming in may not
 * manage an address. Both do nothing while I2Pd is absent or predates the action.
 */
export function setupOwnI2pAddress(
  sdk: Pick<Sdk, 'setupOnInit' | 'getServiceManifest' | 'action'>,
  opts: OwnI2pAddress,
) {
  async function submit(
    effects: T.Effects,
    i2pdVersion: string | null,
    managed: boolean,
    hostname: string | null,
  ) {
    if (
      !i2pdVersion ||
      !ExtendedVersion.parse(i2pdVersion).satisfies(servicesMaySetAddresses)
    )
      return
    try {
      await sdk.action.run({
        effects,
        packageId: 'i2pd',
        actionId: 'set-own-address',
        input: () => ({
          binding: {
            hostId: opts.hostId,
            internalPort: opts.internalPort,
            managed,
            hostname,
          },
        }),
      })
    } catch (e) {
      console.warn(
        `I2P address not ${managed ? 'listed' : 'cleared'}: ${String(e)}`,
      )
    }
  }

  const { init } = sdk.setupOnInit(async (effects) => {
    const hostname = await opts.hostname.const(effects)
    // The manifest precedes action registration; lifecycle changes must retry failed calls.
    const i2pdVersion = await sdk
      .getServiceManifest(
        effects,
        'i2pd',
        (m) => m?.version ?? null,
        () => false,
      )
      .const()
    await submit(effects, i2pdVersion, true, hostname)
  })

  return {
    init,
    async uninit(effects: T.Effects) {
      const i2pdVersion = await sdk
        .getServiceManifest(effects, 'i2pd', (m) => m?.version ?? null)
        .once()
      await submit(effects, i2pdVersion, false, null)
    },
  }
}
