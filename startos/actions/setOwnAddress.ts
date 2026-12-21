import { ownAddresses } from '../fileModels/i2pd'
import { ownAddressInputShape } from '../fileModels/ownAddresses'
import { i18n } from '../i18n'
import { sdk } from '../sdk'

const { InputSpec, Value } = sdk

const inputSpec = InputSpec.of({
  binding: Value.hidden(ownAddressInputShape),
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
    await ownAddresses.set(
      effects,
      { packageId: caller, hostId, internalPort },
      managed ? { hostname } : null,
    )
  },
)
