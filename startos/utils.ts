import type { StoreType } from './fileModels/store.json'
import { i18n } from './i18n'

export const uiPort = 5030
export const uiHostId = 'ui-multi'
export const peerPort = 50300
export const peerHostId = 'peer'
export const adminUsername = 'admin'

export const appDir = '/app'
export const soularrDataDir = '/data'

// Lidarr's published host id and internal port.
export const lidarrHostId = 'ui-multi'
export const lidarrPort = 8686

export const localhostOnly = '127.0.0.1/32,::1/128'
// The StartOS container bridge: requests from other services on this server arrive from it.
export const bridgeOnly = '10.0.3.0/24,fd00:3::/64'

export const fileManagers = {
  filebrowser: { mountpoint: '/mnt/filebrowser', defaultFolder: 'slskd' },
  nextexplorer: {
    mountpoint: '/mnt/nextexplorer',
    defaultFolder: 'Files/slskd',
  },
} as const

export type FileManager = keyof typeof fileManagers

export const fileManagerTitles: Record<FileManager, string> = {
  filebrowser: 'FileBrowser Quantum',
  nextexplorer: 'NextExplorer',
}

// Preselected in Download Folder and Shared Folder when slskd has access to a volume with this name.
export const mediaVolumeName = 'Media'
export const defaultVolumeFolder = 'Downloads/soulseek'
export const defaultShareFolder = 'Music'
export const defaultUploadSlots = 1
export const defaultUploadSpeedKiB = 50

// Soularr's config parser expands `$`, so it is refused here.
export const folderPattern = {
  regex: '(?!/)(?!(?:.*/)?\\.\\.(?:/.*)?$)[^$\\\\\\n]+',
  description: i18n(
    'Cannot start with a slash, contain a .. folder, or use $ or \\',
  ),
}

export function cleanFolder(folder: string) {
  return folder.replace(/^\/+|\/+$/g, '')
}

// Lidarr mounts every volume it is given at this path too, so it finds downloads where slskd reports them.
export const sharedVolumePath = (name: string) => `/mnt/volumes/${name}`

/** A folder in a file manager or on a shared volume. An empty folder is the whole volume. */
export type Place = { folder: string } & (
  | { source: FileManager }
  | { source: 'volume'; volumeId: string }
)

export function downloadPlace(store: StoreType): Place | null {
  switch (store.downloadTarget) {
    case null:
      return null
    case 'volume':
      return store.downloadVolumeId
        ? {
            source: 'volume',
            volumeId: store.downloadVolumeId,
            folder: cleanFolder(store.volumeFolder),
          }
        : null
    default:
      return {
        source: store.downloadTarget,
        folder: cleanFolder(store[`${store.downloadTarget}Folder`]),
      }
  }
}

export function sharePlace(store: StoreType): Place | null {
  const folder = cleanFolder(store.shareFolder ?? '')
  if (store.shareSource === 'volume') {
    return store.shareVolumeId
      ? { source: 'volume', volumeId: store.shareVolumeId, folder }
      : null
  }
  return store.shareSource && folder
    ? { source: store.shareSource, folder }
    : null
}

export function preferredGrantId<T extends { id: string; name: string }>(
  grants: readonly T[],
  currentId: string | null | undefined,
): string | null {
  return (
    (
      grants.find((v) => v.id === currentId) ??
      grants.find((v) => v.name === mediaVolumeName) ??
      grants[0]
    )?.id ?? null
  )
}

/**
 * Completed downloads and a hidden incomplete sibling, on one mount.
 * slskd renames a finished file from incomplete to downloads, which fails
 * across mount points, so both directories sit under `mountpoint`.
 */
export function downloadLayout(root: string, folder: string) {
  const clean = cleanFolder(folder)
  const slash = clean.lastIndexOf('/')
  const parent = slash === -1 ? '' : clean.slice(0, slash)
  const name = slash === -1 ? clean : clean.slice(slash + 1)
  const mountpoint = parent ? `${root}/${parent}` : root
  const incompleteName = name ? `.${name}-incomplete` : '.incomplete'
  return {
    parent,
    name,
    mountpoint,
    // Null subpath is the whole volume or file-manager data root.
    subpath: parent || null,
    downloadDir: name ? `${mountpoint}/${name}` : mountpoint,
    incompleteDir: `${mountpoint}/${incompleteName}`,
    incompleteFolder: parent ? `${parent}/${incompleteName}` : incompleteName,
  }
}

export const defaultMediaDownloadDir = `${sharedVolumePath(mediaVolumeName)}/${defaultVolumeFolder}`

export function configuredDownloadDir(
  store: StoreType,
  grants: readonly { id: string; name: string }[],
): string | null {
  const place = downloadPlace(store)
  if (!place?.folder) return null
  const root =
    place.source === 'volume'
      ? grants.find((g) => g.id === place.volumeId)?.name
      : null
  if (place.source === 'volume') {
    return root
      ? downloadLayout(sharedVolumePath(root), place.folder).downloadDir
      : null
  }
  return downloadLayout(fileManagers[place.source].mountpoint, place.folder)
    .downloadDir
}

export function overlaps(a: Place, b: Place) {
  if (a.source !== b.source) return false
  if (
    a.source === 'volume' &&
    b.source === 'volume' &&
    a.volumeId !== b.volumeId
  ) {
    return false
  }
  const x = a.folder && `${a.folder}/`
  const y = b.folder && `${b.folder}/`
  return x.startsWith(y) || y.startsWith(x)
}

/** True when sharing `share` would include the download folder or its partials. */
export function conflicts(download: Place, share: Place) {
  if (download.source !== share.source) return false
  if (
    download.source === 'volume' &&
    share.source === 'volume' &&
    download.volumeId !== share.volumeId
  ) {
    return false
  }
  if (overlaps(download, share)) return true
  const incomplete = downloadLayout('', download.folder).incompleteFolder
  return overlaps({ ...download, folder: incomplete }, share)
}
