import { z } from '@start9labs/start-sdk'
import { i2pdConfig } from '../fileModels/i2pd'
import { i18n } from '../i18n'
import { sdk } from '../sdk'

const { InputSpec, Value } = sdk

const inputSpec = InputSpec.of({
  binding: Value.hidden(
    z.looseObject({
      hostId: z.string(),
      internalPort: z.number().int().min(1).max(65535),
      managed: z.boolean(),
      hostname: z
        .string()
        .regex(/^[a-z2-7]{52}\.b32\.i2p$/)
        .nullable(),
    }),
  ),
})

export const setOwnAddress = sdk.Action.withInput(
  'set-own-address',

  async () => ({
    name: i18n('Set Own Address'),
    description: i18n(
      'List the I2P address a service manages itself on one of its ports',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: null,
    visibility: 'hidden',
    access: 'public',
  }),

  inputSpec,

  async () => null,

  async ({ effects, input, caller }) => {
    if (caller === null) {
      throw new Error('Only a service can set the address it manages')
    }
    const { hostId, internalPort, managed, hostname } = input.binding
    await i2pdConfig.merge(
      effects,
      {
        ownAddresses: {
          [caller]: {
            [hostId]: {
              [String(internalPort)]: managed ? { hostname } : undefined,
            },
          },
        },
      },
      { allowWriteAfterConst: true },
    )
  },
)
