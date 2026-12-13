import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import { defaultUploadSlots, defaultUploadSpeedKiB } from '../utils'

const { InputSpec, Value } = sdk

const inputSpec = InputSpec.of({
  uploadSlots: Value.number({
    name: i18n('Upload Slots'),
    description: i18n(
      'How many uploads to other users can run at once. Defaults to 1.',
    ),
    default: defaultUploadSlots,
    required: true,
    min: 1,
    max: 1000,
    integer: true,
  }),
  uploadSpeedLimit: Value.number({
    name: i18n('Upload Speed Limit'),
    description: i18n(
      'Total upload speed for all uploads. Defaults to 50 KiB/s. Empty means no limit.',
    ),
    default: defaultUploadSpeedKiB,
    required: false,
    min: 1,
    integer: true,
    units: 'KiB/s',
  }),
  downloadSlots: Value.number({
    name: i18n('Download Slots'),
    description: i18n(
      'How many downloads can run at once. Empty means no limit.',
    ),
    default: null,
    required: false,
    min: 1,
    integer: true,
  }),
  downloadSpeedLimit: Value.number({
    name: i18n('Download Speed Limit'),
    description: i18n(
      'Total download speed for all downloads. Empty means no limit.',
    ),
    default: null,
    required: false,
    min: 1,
    integer: true,
    units: 'KiB/s',
  }),
})

export const transferLimits = sdk.Action.withInput(
  'transfer-limits',

  async () => ({
    name: i18n('Transfer Limits'),
    description: i18n(
      'Limit how many transfers run at once and how much bandwidth they use. Saving restarts slskd.',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  }),

  inputSpec,

  async ({ effects }) => {
    const store = await storeJson.read().const(effects)
    return {
      uploadSlots: store?.uploadSlots ?? defaultUploadSlots,
      // Null is unlimited. The schema's catch supplies 50 when the value was never saved.
      uploadSpeedLimit: store ? store.uploadSpeedLimit : defaultUploadSpeedKiB,
      downloadSlots: store?.downloadSlots ?? null,
      downloadSpeedLimit: store?.downloadSpeedLimit ?? null,
    }
  },

  async ({ effects, input }) =>
    storeJson.merge(effects, {
      uploadSlots: input.uploadSlots,
      uploadSpeedLimit: input.uploadSpeedLimit,
      downloadSlots: input.downloadSlots,
      downloadSpeedLimit: input.downloadSpeedLimit,
    }),
)
