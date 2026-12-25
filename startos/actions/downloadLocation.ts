import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import {
  cleanFolder,
  conflicts,
  defaultVolumeFolder,
  fileManagers,
  folderPattern,
  mediaVolumeName,
  Place,
  preferredGrantId,
  sharedVolumePath,
  sharePlace,
} from '../utils'

const { InputSpec, Value, Variants } = sdk

const inputSpec = InputSpec.of({
  location: Value.union({
    name: i18n('Location'),
    description: i18n(
      'The shared volume or file manager that holds the download folder. If Lidarr or another app uses the downloads, choose one it has access to as well.',
    ),
    default: 'filebrowser',
    variants: Variants.of({
      volume: {
        name: i18n('Shared Volume'),
        spec: InputSpec.of({
          volume: Value.dynamicSelect(async ({ effects }) => {
            const grants = await sdk.getSharedVolumes(effects).once()
            const current = await storeJson
              .read((s) => s.downloadVolumeId)
              .once()
            const writable = grants.filter((v) => !v.readonly)
            return {
              name: i18n('Shared Volume'),
              description: i18n(
                'The shared volume to save downloads on. Only volumes slskd has read/write access to can be chosen. Give it access under Shared Volumes in StartOS.',
              ),
              default: preferredGrantId(writable, current),
              values: Object.fromEntries(
                grants.map(({ id, name }) => [id, sharedVolumePath(name)]),
              ),
              disabled: grants.length
                ? grants.filter((v) => v.readonly).map((v) => v.id)
                : i18n(
                    'slskd has no access to a shared volume yet. Give it access under Shared Volumes in StartOS, then run this action again.',
                  ),
            }
          }),
          folder: Value.text({
            name: i18n('Folder'),
            description: i18n(
              'A folder just for downloads, such as Downloads/soulseek. Do not use your music library folder. Created automatically.',
            ),
            default: defaultVolumeFolder,
            required: true,
            placeholder: defaultVolumeFolder,
            patterns: [folderPattern],
          }),
        }),
      },
      filebrowser: {
        name: 'FileBrowser Quantum',
        spec: InputSpec.of({
          folder: Value.text({
            name: i18n('Folder'),
            description: i18n(
              'A folder just for downloads, such as slskd. Do not use your music library folder. Created automatically.',
            ),
            default: fileManagers.filebrowser.defaultFolder,
            required: true,
            placeholder: fileManagers.filebrowser.defaultFolder,
            patterns: [folderPattern],
          }),
        }),
      },
      nextexplorer: {
        name: 'NextExplorer',
        spec: InputSpec.of({
          folder: Value.text({
            name: i18n('Folder'),
            description: i18n(
              'A folder just for downloads, starting with one of the NextExplorer locations, such as Files/slskd. Do not use your music library folder. Created automatically.',
            ),
            default: fileManagers.nextexplorer.defaultFolder,
            required: true,
            placeholder: fileManagers.nextexplorer.defaultFolder,
            patterns: [folderPattern],
          }),
        }),
      },
    }),
  }),
})

export const downloadLocation = sdk.Action.withInput(
  'download-location',

  async () => ({
    name: i18n('Download Folder'),
    description: i18n(
      'Choose where slskd saves finished downloads. Use a folder just for downloads, not your music library. If you use Lidarr, it moves finished albums from here into your library. Saving restarts slskd.',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  }),

  inputSpec,

  // The volume is left to its select's default, which knows what slskd has access to.
  async ({ effects }) => {
    const store = await storeJson.read().const(effects)
    const grants = await sdk.getSharedVolumes(effects).once()
    const media = grants.some((v) => v.name === mediaVolumeName && !v.readonly)
    const selection =
      store?.downloadTarget ?? (media ? 'volume' : 'filebrowser')
    const { [selection]: value, ...other } = {
      volume: { folder: store?.volumeFolder ?? defaultVolumeFolder },
      filebrowser: {
        folder:
          store?.filebrowserFolder ?? fileManagers.filebrowser.defaultFolder,
      },
      nextexplorer: {
        folder:
          store?.nextexplorerFolder ?? fileManagers.nextexplorer.defaultFolder,
      },
    }
    return { location: { selection, value, other } }
  },

  async ({ effects, input }) => {
    const { location } = input
    const folder = cleanFolder(location.value.folder)
    let place: Place
    if (location.selection === 'volume') {
      const grant = (await sdk.getSharedVolumes(effects).once()).find(
        (v) => v.id === location.value.volume,
      )
      if (!grant || grant.readonly) {
        throw new Error(
          i18n(
            'slskd needs read/write access to that shared volume. Change its access under Shared Volumes in StartOS, then run this action again.',
          ),
        )
      }
      place = { source: 'volume', volumeId: grant.id, folder }
    } else {
      place = { source: location.selection, folder }
    }

    const share = await storeJson.read(sharePlace).once()
    if (share && conflicts(place, share)) {
      throw new Error(
        i18n(
          'The download folder cannot be the shared folder, or inside it or around it.',
        ),
      )
    }
    await storeJson.merge(effects, {
      downloadTarget: place.source,
      ...(place.source === 'volume'
        ? { downloadVolumeId: place.volumeId, volumeFolder: folder }
        : { [`${place.source}Folder`]: folder }),
    })
  },
)
