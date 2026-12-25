import { utils } from '@start9labs/start-sdk'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import {
  configuredDownloadDir,
  defaultVolumeFolder,
  sharedVolumePath,
  uiHostId,
  uiPort,
} from '../utils'

const secret = () => utils.getDefaultString({ charset: 'a-z,A-Z,0-9', len: 48 })

export const connectDowntify = sdk.Action.withoutInput(
  'connect-downtify',

  async () => ({
    name: i18n('Connect Another App'),
    description: i18n(
      'Shows the address, API key and download folder that another app on this server, such as Downtify, needs to search and download through slskd. The API key stays the same each time.',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  }),

  async ({ effects }) => {
    let apiKey = await storeJson.read((s) => s.downtifyApiKey).once()
    if (!apiKey) {
      apiKey = secret()
      await storeJson.merge(effects, { downtifyApiKey: apiKey })
    }
    const address = await sdk.host
      .getBridgeAddress(effects, {
        hostId: uiHostId,
        internalPort: uiPort,
        ssl: false,
      })
      .once()
    if (!address) {
      throw new Error(
        i18n(
          'slskd has no address or API key yet. Start slskd, then try again.',
        ),
      )
    }
    const store = await storeJson.read().once()
    const grants = await sdk.getSharedVolumes(effects).once()
    const configured = store ? configuredDownloadDir(store, grants) : null

    return {
      version: '1' as const,
      title: i18n('Connect Another App'),
      message: i18n(
        'Enter this URL and API key in the other app. If it also reads the downloaded files, give it access to the storage that holds them and enter the path below. For example, in Downtify open Settings, then Audio sources, turn on Use slskd, and fill in Server URL, API key and slskd download folder. The key can also read and send Soulseek messages, so treat it like a password. Run this action again to see them later.',
      ),
      result: {
        type: 'group' as const,
        value: [
          {
            type: 'single' as const,
            name: 'URL',
            description: null,
            value: `http://${address}`,
            masked: false,
            copyable: true,
            qr: false,
            launchable: false,
          },
          {
            type: 'single' as const,
            name: i18n('API Key'),
            description: null,
            value: apiKey,
            masked: true,
            copyable: true,
            qr: false,
            launchable: false,
          },
          {
            type: 'single' as const,
            name: i18n('Download folder path'),
            description: configured
              ? i18n(
                  'Where slskd puts finished downloads. An app that sees this storage at another path needs that path instead. Unfinished downloads stay in a hidden folder beside this one.',
                )
              : i18n(
                  'slskd has no download folder it can use yet. Save Download Folder, then run this action again. The path shown is only an example.',
                ),
            value:
              configured ??
              `${sharedVolumePath(i18n('<volume name>'))}/${defaultVolumeFolder}`,
            masked: false,
            copyable: configured !== null,
            qr: false,
            launchable: false,
          },
        ],
      },
    }
  },
)
