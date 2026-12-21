import { FileHelper, z } from '@start9labs/start-sdk'
import type { T } from '@start9labs/start-sdk'

const bindingShape = z.looseObject({
  hostId: z.string(),
  internalPort: z.number().int().min(1).max(65535),
})
const hostnameShape = z
  .string()
  .regex(/^[a-z2-7]{52}\.b32\.i2p$/)
  .nullable()

export const ownAddressInputShape = bindingShape.extend({
  managed: z.boolean(),
  hostname: hostnameShape,
})

const addressShape = bindingShape.extend({
  packageId: z.string(),
  hostname: hostnameShape,
})

type Address = z.infer<typeof addressShape>
export type AddressHost = Pick<Address, 'packageId' | 'hostId'>
export type AddressBinding = AddressHost & Pick<Address, 'internalPort'>

function sameHost(a: AddressHost, b: AddressHost) {
  return a.packageId === b.packageId && a.hostId === b.hostId
}

function sameBinding(a: AddressBinding, b: AddressBinding) {
  return sameHost(a, b) && a.internalPort === b.internalPort
}

export function ownAddressStore(path: string) {
  const file = FileHelper.json(path, z.array(addressShape))
  return {
    read: () => file.read(),
    async has(binding: AddressBinding) {
      const found = await file
        .read((rows) => rows.some((row) => sameBinding(row, binding)))
        .once()
      return found ?? false
    },
    /** A null report releases the claim. A null hostname retains it. */
    set(
      effects: T.Effects,
      binding: AddressBinding,
      report: Pick<Address, 'hostname'> | null,
    ) {
      return file.update(effects, (rows) => {
        if (report === null) {
          return rows?.filter((row) => !sameBinding(row, binding)) ?? null
        }
        const next = rows ?? []
        const index = next.findIndex((row) => sameBinding(row, binding))
        if (index === -1) next.push({ ...binding, ...report })
        else next[index] = { ...next[index], ...report }
        return next
      })
    },
    /** Rechecks absence under the writer lock. */
    pruneHost(
      effects: T.Effects,
      host: AddressHost,
      confirmAbsent: () => Promise<boolean>,
    ) {
      return file.update(
        effects,
        async (rows) => {
          if (!rows || !(await confirmAbsent())) return null
          return rows.filter((row) => !sameHost(row, host))
        },
        { allowWriteAfterConst: true },
      )
    },
  }
}
