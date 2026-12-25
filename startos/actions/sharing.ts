import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import {
  cleanFolder,
  conflicts,
  defaultShareFolder,
  downloadPlace,
  folderPattern,
  Place,
  preferredGrantId,
  sharedVolumePath,
} from '../utils'

const { InputSpec, Value, Variants } = sdk

const inputSpec = InputSpec.of({
  location: Value.union({
    name: i18n('Location'),
    description: i18n(
      'Where the folder to share is. It does not have to be where the download folder is. slskd can read the folder but never change it.',
    ),
    default: 'none',
    variants: Variants.of({
      none: { name: i18n('Share nothing'), spec: InputSpec.of({}) },
      volume: {
        name: i18n('Shared Volume'),
        spec: InputSpec.of({
          volume: Value.dynamicSelect(async ({ effects }) => {
            const grants = await sdk.getSharedVolumes(effects).once()
            const current = await storeJson.read((s) => s.shareVolumeId).once()
            return {
              name: i18n('Shared Volume'),
              description: i18n(
                'The shared volume that holds the folder to share. Read access is enough. Give slskd access under Shared Volumes in StartOS.',
              ),
              default: preferredGrantId(grants, current),
              values: Object.fromEntries(
                grants.map(({ id, name }) => [id, sharedVolumePath(name)]),
              ),
              disabled: grants.length
                ? false
                : i18n(
                    'slskd has no access to a shared volume yet. Give it access under Shared Volumes in StartOS, then run this action again.',
                  ),
            }
          }),
          folder: Value.text({
            name: i18n('Folder'),
            description: i18n(
              'An existing folder on the shared volume, such as Music. Leave empty to share the whole volume.',
            ),
            default: defaultShareFolder,
            required: false,
            placeholder: defaultShareFolder,
            patterns: [folderPattern],
          }),
        }),
      },
      filebrowser: {
        name: 'FileBrowser Quantum',
        spec: InputSpec.of({
          folder: Value.text({
            name: i18n('Folder'),
            description: i18n('An existing folder, such as Music.'),
            default: null,
            required: true,
            placeholder: 'Music',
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
              'An existing folder, starting with one of the NextExplorer locations, such as Files/Music.',
            ),
            default: null,
            required: true,
            placeholder: 'Files/Music',
            patterns: [folderPattern],
          }),
        }),
      },
    }),
  }),
})

export const sharing = sdk.Action.withInput(
  'sharing',

  async () => ({
    name: i18n('Shared Folder'),
    description: i18n(
      'Let other Soulseek users download from one folder you choose. Nothing is shared until you choose one. Many users only send files to people who share. Saving restarts slskd.',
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
    const folder = store?.shareFolder ?? null
    switch (store?.shareSource) {
      case 'volume':
        return {
          location: { selection: 'volume' as const, value: { folder } },
        }
      case 'filebrowser':
      case 'nextexplorer':
        return {
          location: {
            selection: store.shareSource,
            value: { folder: folder ?? undefined },
          },
        }
      default:
        return { location: { selection: 'none' as const, value: {} } }
    }
  },

  async ({ effects, input }) => {
    const { location } = input
    if (location.selection === 'none') {
      await storeJson.merge(effects, { shareSource: null, shareFolder: null })
      return
    }

    const folder = cleanFolder(location.value.folder ?? '')
    let place: Place
    if (location.selection === 'volume') {
      const grant = (await sdk.getSharedVolumes(effects).once()).find(
        (v) => v.id === location.value.volume,
      )
      if (!grant) {
        throw new Error(
          i18n(
            'slskd has no access to that shared volume. Give it access under Shared Volumes in StartOS, then run this action again.',
          ),
        )
      }
      place = { source: 'volume', volumeId: grant.id, folder }
    } else {
      place = { source: location.selection, folder }
    }

    const download = await storeJson.read(downloadPlace).once()
    if (download && conflicts(download, place)) {
      throw new Error(
        i18n(
          'The shared folder cannot be the download folder, or inside it or around it.',
        ),
      )
    }
    await storeJson.merge(effects, {
      shareSource: place.source,
      shareFolder: folder || null,
      ...(place.source === 'volume' ? { shareVolumeId: place.volumeId } : {}),
    })
  },
)
