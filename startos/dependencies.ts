import { T } from '@start9labs/start-sdk'
import { storeJson } from './fileModels/store.json'
import {
  filebrowserDescription,
  lidarrDescription,
  nextexplorerDescription,
} from './manifest/i18n'
import { sdk } from './sdk'
import { FileManager, sharePlace } from './utils'

type Enabled = (options: { effects: T.Effects }) => Promise<boolean>

const used =
  (id: FileManager): Enabled =>
  async ({ effects }) =>
    (await storeJson
      .read((s) => s.downloadTarget === id || sharePlace(s)?.source === id)
      .const(effects)) ?? false

// File managers are `exists`: slskd uses their data volume whether or not they run.
export const dependencies = sdk.Dependencies.of()
  .addDependency(
    sdk.Dependency.optional('filebrowser', {
      description: filebrowserDescription,
      metadata: {
        title: 'FileBrowser Quantum',
        // Local files: start-cli pack fetches remote icons over HTTP and, when a
        // response is not a recognized image, stores it as icon.ico and then
        // fails with "cannot filter out unhashed file icon.ico".
        icon: 'icons/filebrowser.svg',
      },
      versionRange: '>=2.63.18:3 || >=#quantum:1.5.2:0',
      kind: 'exists',
      enabled: used('filebrowser'),
    }),
  )
  .addDependency(
    sdk.Dependency.optional('nextexplorer', {
      description: nextexplorerDescription,
      metadata: {
        title: 'NextExplorer',
        icon: 'icons/nextexplorer.svg',
      },
      versionRange: '>=2.2.7:0',
      kind: 'exists',
      enabled: used('nextexplorer'),
    }),
  )
  .addDependency(
    sdk.Dependency.optional('lidarr', {
      description: lidarrDescription,
      metadata: {
        title: 'Lidarr',
        icon: 'icons/lidarr.png',
      },
      versionRange: '>=3.1.6.5079:1',
      kind: 'running',
      healthChecks: ['primary'],
      enabled: async ({ effects }) =>
        (await storeJson.read((s) => s.soularrEnabled).const(effects)) ?? false,
    }),
  )
