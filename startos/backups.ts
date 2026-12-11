import { sdk } from './sdk'

export const { createBackup, restoreInit } = sdk.setupBackups(async () =>
  sdk.Backups.ofVolumes('i2pd').setOptions({
    // Address Helper persists user-added names in addressbook/.
    // Root-only exclusions preserve every tunnel key.
    exclude: [
      '/certificates',
      '/netDb/',
      '/peerProfiles/',
      '/tags/',
      '/i2pd.pid',
    ],
  }),
)
