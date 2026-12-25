<p align="center">
  <img src="icon.svg" alt="slskd Logo" width="21%">
</p>

# slskd on StartOS

> Everything not listed in this document should behave the same as upstream
> slskd. If a feature, setting, or behavior is not mentioned here, the upstream
> documentation is accurate and fully applicable — see the Documentation section
> of `instructions.md` for links.

[slskd](https://github.com/slskd/slskd) is a client for the Soulseek file-sharing network, with a web interface and an API. This package runs it with package-owned credentials, saves downloads to a StartOS shared volume, FileBrowser Quantum, or NextExplorer, and connects to Lidarr in one of two ways: an API key for Lidarr's [Tubifarry](https://github.com/TypNull/Tubifarry) plugin, or [Soularr](https://github.com/mrusse/soularr) run beside slskd to fetch the albums Lidarr is missing and hand them to Lidarr for import.

slskd is created by [jpdillingham](https://github.com/jpdillingham) and the [slskd contributors](https://github.com/slskd/slskd/graphs/contributors), and Soularr by [mrusse](https://github.com/mrusse) and its contributors. This package makes their work installable on StartOS.

The packaging is based on [sovsender/slskd-startos](https://github.com/sovsender/slskd-startos), under the same AGPL-3.0 license as that package and slskd. It is maintained separately, and is not made or endorsed by the authors of that package, slskd or Soularr, or by Start9. It differs from that package in these ways:

- It adds an action that shows an address and a read-write API key for other apps on the server.
- It preselects a shared volume in the Download Folder action when slskd already has read/write access to one.
- It suggests the folder `Music` when a shared volume is chosen in the Shared Folder action, instead of leaving the field blank, which shares the whole volume.
- It keeps unfinished downloads in a hidden folder beside the download folder.
- It starts uploads at 1 slot and 50 KiB/s.
- It checks for new slskd and Soularr releases on its own schedule, so the versions it contains can differ.

---

## Table of Contents

- [Image and Container Runtime](#image-and-container-runtime)
- [Volume and Data Layout](#volume-and-data-layout)
- [File Models](#file-models)
- [Dependencies](#dependencies)
- [Network Access and Interfaces](#network-access-and-interfaces)
- [Installation and First-Run Flow](#installation-and-first-run-flow)
- [Actions](#actions)
- [Tasks](#tasks)
- [Health Checks](#health-checks)
- [Backups and Restore](#backups-and-restore)
- [Limitations and Differences](#limitations-and-differences)
- [Quick Reference for AI Consumers](#quick-reference-for-ai-consumers)

---

## Image and Container Runtime

Two images: the upstream slskd image, run unmodified, and a Soularr image built by this package.

| Image     | Source                                                                                                                                    | Architectures   |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `slskd`   | `slskd/slskd`, unmodified                                                                                                                 | x86_64, aarch64 |
| `soularr` | `soularr.Dockerfile`: a digest-pinned slim Python base plus Soularr's source at a pinned commit, without its web UI or that UI's packages | x86_64, aarch64 |

| Subcontainer  | Runs                                                                                                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `slskd-sub`   | The `primary` daemon: the image's own entrypoint (`tini` → `entrypoint.sh` → `slskd`) as PID 1, with `PUID`/`PGID` 1000, so slskd runs as uid 1000                          |
| `soularr-sub` | The `soularr` daemon, only while the Lidarr method is Soularr: a shell loop that runs one Soularr pass, waits the check interval, and repeats, as user `soularr` (uid 1000) |

Two short-lived subcontainers may run while the package works out its configuration: `share-check`, when a shared folder is set, finds out whether that folder exists, and `download-folder`, when the download folder is on a shared volume, creates it if it is missing.

Two oneshots run as root before the daemons: `prepare-downloads` gives uid 1000 ownership of the download folder itself (not its contents), except on a network share, whose files keep the share's own ownership (a drive whose filesystem refuses `chown` is logged and left as it is), and `prepare-soularr` does the same for Soularr's data directory.

## Volume and Data Layout

The package has two volumes of its own and mounts the download folder and the shared folder, each from a file manager or a StartOS shared volume. While the Lidarr method is Soularr, the package's own code also mounts the volume Lidarr publishes its API key on.

| Volume / source           | Mounted in    | Mount point                        | Contents                                                                     |
| ------------------------- | ------------- | ---------------------------------- | ---------------------------------------------------------------------------- |
| `startos`                 | —             | —                                  | `store.json`: credentials, generated keys, and the choices made in actions   |
| `main`, subpath `slskd`   | `slskd-sub`   | `/app`                             | `slskd.yml`, slskd's SQLite databases in `data/`, and `logs/`                |
| `main`, subpath `soularr` | `soularr-sub` | `/data`                            | Soularr's `config.ini` and its state files (search attempts, failed imports) |
| Download folder           | both          | See below, read-write              | Finished downloads, with unfinished ones in a hidden folder beside them      |
| Shared folder             | `slskd-sub`   | See below, read-only               | Files shared with other Soulseek users                                       |
| Lidarr `public`           | package code  | `startos:/lidarr-share`, read-only | Lidarr's API key                                                             |

The mount point depends on where the folder is:

| Location            | Source                                                  | Mount point                           |
| ------------------- | ------------------------------------------------------- | ------------------------------------- |
| Shared volume       | The StartOS shared volume, granted to slskd by the user | `/mnt/volumes/<volume name>/<folder>` |
| FileBrowser Quantum | Its `data` volume                                       | `/mnt/filebrowser/<folder>`           |
| NextExplorer        | Its `data` volume                                       | `/mnt/nextexplorer/<folder>`          |

These are the paths Lidarr uses for the same locations, so the path slskd reports is valid inside it. The same holds for any other app that mounts a shared volume at `/mnt/volumes/<volume name>`, as Downtify's package does. The package mounts the parent of the download folder, not the whole volume. For example, with the default folder `slskd/downloads`, that mount is `/mnt/volumes/<volume name>/slskd`, finished files are in `/mnt/volumes/<volume name>/slskd/downloads`, and partials are in the hidden sibling `/mnt/volumes/<volume name>/slskd/.downloads-incomplete`, on the same mount, because slskd renames a finished file and that rename fails across mount points. `store.json` keeps a shared volume's id, not its name: after a rename, slskd restarts with the new path. A folder with no parent, such as `slskd` at the root of a file manager, mounts that whole data root so the partials can sit beside it.

## File Models

The package owns three files. The two configuration files are rewritten whole on every start and every settings change, so hand edits do not survive.

| File         | Format | Location                   | Written                                      |
| ------------ | ------ | -------------------------- | -------------------------------------------- |
| `store.json` | JSON   | `startos:/store.json`      | By init (generated keys) and by every action |
| `slskd.yml`  | YAML   | `main:/slskd/slskd.yml`    | Whole, before slskd starts                   |
| `config.ini` | INI    | `main:/soularr/config.ini` | Whole, while the Lidarr method is Soularr    |

`slskd.yml` sets remote configuration and remote file management off, the startup version check off, the downloads and incomplete directories, the shared directory (or none), the web listener (port 5030 on `0.0.0.0`, HTTPS off), authentication (user `admin`, the stored password, the stored JWT key, and the API keys), the Soulseek username, password, and listen port 50300, and the upload and download slot and speed limits from Transfer Limits (a limit left empty is omitted, which slskd treats as unlimited). Because remote configuration is off, slskd's web UI cannot edit the file, and every other slskd option keeps its upstream default.

`slskd.yml` holds up to four API keys. `startos` (read-only), used by the Soulseek health check, and `soularr` (read-write), present only while the Lidarr method is Soularr, are limited to `127.0.0.1/32,::1/128`. `downtify` (read-write) is always present and limited to the StartOS container bridge, `10.0.3.0/24,fd00:3::/64`, which is where another package on this server connects. StartOS's proxies also deliver Web UI requests from that bridge, so the key works wherever the Web UI is reachable, not only from other packages. It is the key for any other app, and Connect Another App shows it. `lidarr` (administrator), present only while the method is Lidarr plugin, uses the same bridge limit. It is an administrator key because Tubifarry's connection test reads `/api/v0/options`, which slskd reserves for that role; with remote configuration off it still cannot change slskd's settings. Apps that only search and transfer do not need that role. Downtify, for example, checks its connection with `/api/v0/application` or `/api/v0/transfers/downloads`.

`config.ini` sets Lidarr's API key, bridge address, and download path; slskd's API key, address (`http://127.0.0.1:5030`), and download path; `search_type = incrementing_page`; `log_to_file = False`, so Soularr logs only to the service log; and the Soularr values from the Lidarr action: `allowed_filetypes`, `download_filtering`, `album_prepend_artist`, `minimum_filename_match_ratio`, `search_source`, and `number_of_albums_to_grab`. Every other Soularr option uses Soularr's built-in fallback.

Environment variables set by the package: `PUID`, `PGID`, and `TZ` for slskd, read on every launch; `SOULARR_INTERVAL` (seconds) for the Soularr loop.

## Dependencies

All three dependencies are optional, and each is declared only while the package uses it.

| Dependency          | Declared while                                    | Kind                              | Mounted                                                             | Why                                                   |
| ------------------- | ------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------- |
| FileBrowser Quantum | It holds the download folder or the shared folder | `exists`                          | `data`: the download folder read-write, the shared folder read-only | Holds the folder chosen in it                         |
| NextExplorer        | It holds the download folder or the shared folder | `exists`                          | `data`: the download folder read-write, the shared folder read-only | Holds the folder chosen in it                         |
| Lidarr              | The Lidarr method is Soularr                      | `running`, health check `primary` | `public`, read-only                                                 | Supplies the missing-album list and imports downloads |

Shared volumes are not dependencies: StartOS provides them, and the user grants slskd access to each one. A file manager only has to be installed, not running. If the one holding the download folder is uninstalled, slskd refuses to start with a message naming it; if the one holding only the shared folder is, the Sharing check fails and slskd runs without a share. Lidarr is reached at its bridge address on its `ui-multi` host, port 8686, with the key it publishes as `api-key` on its `public` volume; a Lidarr too old to have that volume shows the `lidarr-key` health check. While Lidarr is uninstalled, the Soularr daemon is not started and the `lidarr-missing` health check reports it. With the Lidarr plugin method, Lidarr is not a dependency: Lidarr dials slskd, at slskd's bridge address, which the Lidarr action shows.

## Network Access and Interfaces

Two interfaces: the web UI and the Soulseek peer port.

| Interface      | Id     | Type | Port  | Protocol | Purpose                                        |
| -------------- | ------ | ---- | ----- | -------- | ---------------------------------------------- |
| Web UI         | `ui`   | ui   | 5030  | HTTP     | The slskd web interface and its API            |
| Soulseek Peers | `peer` | p2p  | 50300 | Raw TCP  | Incoming connections from other Soulseek users |

The peer port's external port must also be 50300: slskd reports its listen port to the Soulseek server, and other users dial that number. When another service already holds 50300, the Soulseek Network health check says so. Without incoming connections, slskd still works, with fewer search results and some users unreachable.

slskd connects out to the Soulseek server (`vps.slsknet.org`, port 2271) and directly to other users, so they learn the server's outgoing IP address. The `startos` and `soularr` keys work only from inside the package. The `downtify` and `lidarr` keys work for requests arriving from the container bridge, which includes the Web UI requests StartOS proxies, so both work from wherever the user makes the Web UI reachable. Another package reaches the web interface at `startos.internal:<assigned port>`. The package asks for port 5030; StartOS may assign another if 5030 is taken. Connect Another App reads the live address with `getBridgeAddress`.

## Installation and First-Run Flow

slskd's default `slskd`/`slskd` login is never active: the package writes its own credentials before slskd first starts.

1. Init generates the JWT signing key and the four API keys (`startos`, `soularr`, `downtify`, `lidarr`) and stores them in `store.json`. The `downtify` key is written into `slskd.yml` on every start, so a restart does not replace it.
2. Three critical tasks hold the service until the admin password, the Soulseek account, and the download location are set (see [Tasks](#tasks)).
3. On start, the package writes `slskd.yml`, prepares the download folder, and starts slskd.

A Soulseek username that does not exist yet is registered by the Soulseek server on its first login, with the password supplied. The Lidarr method starts off.

## Actions

Every action saves to `store.json`. While the service runs, the package rebuilds its configuration on each save and restarts only the daemons the change affects: slskd restarts when `slskd.yml` or its mounts change, which interrupts transfers in progress, and Soularr restarts when slskd does or when its check interval changes. Soularr's other settings take effect on its next pass without a restart.

- **Set Admin Password / Reset Admin Password** — Run at install, and again to rotate the password. It generates a 32-character password and a new JWT signing key, and returns the username `admin` and the password. Each run replaces the previous password and signs out every browser session.
- **Soulseek Account** — Run at install, or when the Soulseek Network check reports a refused login. It sets the Soulseek username and password. The password field is pre-filled with a random value. Safe to repeat.
- **Download Folder** (id `download-location`) — Run at install, or to move downloads. It chooses a shared volume, FileBrowser Quantum, or NextExplorer, and a folder in it; the folder is created if missing, and a hidden incomplete sibling is created beside it. When nothing is saved yet, the form preselects the first shared volume slskd has read/write access to, with the folder `slskd/downloads`, or FileBrowser Quantum with the folder `slskd` if there is no such volume. These are suggestions; any location can be chosen. Only shared volumes slskd has read/write access to can be picked. Files already downloaded stay where they are. It refuses a folder that is, contains, or sits inside the shared folder, or that would take in the partials.
- **Shared Folder** (id `sharing`) — Run to share one folder, or choose Share nothing to stop. Share nothing is the default. The folder can be on any shared volume slskd can read or in either file manager, whether or not the download folder is there too, and must already exist. Choosing a shared volume suggests the first one slskd has access to and the folder `Music`. The folder is always mounted read-only. On a shared volume, an empty folder field shares the whole volume. slskd scans it after the restart; a large library takes a while to scan. It refuses a folder that is, contains, or sits inside the download folder or the partials folder.
- **Transfer Limits** — Run to cap upload or download slots or bandwidth. Upload slots default to 1 and the upload speed limit to 50 KiB/s. Download limits are empty, meaning unlimited. Safe to repeat.
- **Connect Another App** (id `connect-downtify`) — Run to let another app on the server, such as Downtify, search and download through slskd. It shows slskd's bridge URL (`http://startos.internal:<port>`), the `downtify` API key, and the completed-download path, which is valid in another container that mounts the same storage at the same place. The action id and the key's name come from the first app it supported; the key is not limited to that app. The key is the one init stored, and no action replaces it. It does not change the Lidarr or Soularr settings. Safe to repeat.
- **Lidarr** (id `lidarr-automation`) — Chooses how Lidarr gets albums from Soulseek: Off, Lidarr plugin, or Soularr. The two methods exclude each other, because each fetches Lidarr's missing albums by itself, so the same album could be downloaded twice. **Lidarr plugin** adds the `lidarr` API key to `slskd.yml` and returns slskd's bridge URL and that key, to enter in Lidarr's Slskd indexer and Slskd download client (both come with the Tubifarry plugin, which the user installs in Lidarr under System > Plugins). Lidarr then searches, downloads, and imports on its own, but, depending on the Tubifarry version, may not recover its downloads after slskd or Lidarr restarts. Run the action again to see the URL and key. **Soularr** starts the Soularr daemon, declares Lidarr as a running dependency, adds the `soularr` key, and sets what Soularr searches for and accepts: preferred file types, music files only, artist in searches, filename match, which albums to search for, albums per check, and the wait between passes. Raise the filename match or turn on artist searches when Soularr picks wrong albums; lower them when it finds too little. Soularr leaves completed downloads in slskd's transfer list, so the user clears them in slskd's web interface. Soularr keeps the albums it is waiting on in memory only, so an album still downloading when Soularr restarts finishes in slskd but is never imported: it stays in the download folder under the uploader's folder name, and Lidarr fetches it again. Changing the method restarts slskd. Safe to repeat.

## Tasks

Three critical tasks are raised at install. Each blocks the service from starting until its action is run, and each returns if its value is ever missing from `store.json`.

| Action             | Raised while                               | Cleared by                 |
| ------------------ | ------------------------------------------ | -------------------------- |
| Set Admin Password | No admin password is stored                | Running Set Admin Password |
| Soulseek Account   | No Soulseek username or password is stored | Saving Soulseek Account    |
| Download Folder    | No download location is stored             | Saving Download Folder     |

## Health Checks

Up to four checks appear, depending on the configuration. When the shared volume holding the download folder cannot be used, slskd does not run and Download Folder is the only check.

| Check             | Id                | Shown                                                          | Probes                                                                                 |
| ----------------- | ----------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Web Interface     | `primary`         | Always                                                         | `GET /health` on port 5030                                                             |
| Soulseek Network  | `soulseek`        | Always                                                         | `GET /api/v0/application` with the `startos` key; reads the server login state         |
| Sharing           | `sharing`         | A shared folder is set                                         | Whether the folder was found, and its volume available, when slskd was configured      |
| Download Folder   | `download-folder` | The download folder's shared volume cannot be used             | Reports why slskd is not running                                                       |
| Lidarr Automation | `soularr`         | The Lidarr method is Soularr                                   | Lidarr's `system/status`, then whether Lidarr's file listing shows the download folder |
| Lidarr Automation | `lidarr-missing`  | The method is Soularr but Lidarr is not installed              | Reports that Lidarr is not installed                                                   |
| Lidarr Automation | `lidarr-key`      | The method is Soularr but Lidarr has not published its API key | Reports that Lidarr has not shared its key                                             |

- **Soulseek Network** has a 60-second grace period. "Connecting" between retries is normal right after a start. "Connected, but the login was refused" means the username belongs to someone else or the password is wrong: change them in Soulseek Account. "Not connected" means slskd cannot reach the Soulseek server; slskd keeps retrying on its own, waiting longer after each failure (up to about 5 minutes), so restarting slskd reconnects sooner once the network is back. "slskd has stopped retrying" means slskd's reconnect watchdog is off (`connectionWatchdog.isEnabled` is false in `/api/v0/application`). slskd turns it off after three disconnects, which its log names: "disconnected by the user" (the web interface's disconnect control), "invalid username or password", or "another client logged in using the same username". It stays offline until someone connects again in the web interface or restarts slskd. A success message that mentions a different peer port means incoming connections cannot reach slskd until port 50300 is free.
- **Sharing** failing means nothing is shared, while slskd keeps running. "Was not found" means the folder is missing: create it, then restart slskd. "Is not available" means its shared volume is offline; sharing resumes by itself once the volume is back, which restarts slskd. "No longer has access" means slskd's access to the volume was removed, the volume was deleted, or a restore gave it a new id: give access again in StartOS, or choose the volume again in Shared Folder.
- **Download Folder** appears only as a failure. The volume is offline, slskd's access to it was removed or is read-only, or the folder could not be created. slskd starts by itself once the volume is available with read/write access; the package tries again whenever StartOS reports a change to the volume, and every minute while the volume cannot be opened. After a restore, run Download Folder and choose the volume again, because a restored volume has a new id.
- **Lidarr Automation** (`soularr`) failing with "cannot see" means Lidarr has no access to where the download folder is, so it cannot import: give Lidarr read/write access to the shared volume in StartOS, or select the file manager in Lidarr's Media Storage action. "Cannot reach Lidarr" or an HTTP code means Lidarr is down or its key changed; a key change is picked up without a restart.

## Backups and Restore

Both volumes are copied whole with `ofVolumes`, excluding `slskd/incomplete` and `slskd/downloads` (both unused, since downloads go elsewhere), `slskd/logs`, and `slskd/data/backups` (slskd's own share-cache backups, rebuilt by a scan).

Finished downloads and the shared folder are not backed up here. A file manager's files are backed up with that file manager, and a shared volume is backed up only if the user includes it in the StartOS backup. A restore brings back the credentials, keys, settings, slskd's databases (transfer and search history), and Soularr's state. Unfinished downloads are not in this backup either. Restore the file manager, and Lidarr if the Lidarr method was Soularr, so that the next start finds them. Access to shared volumes is not restored: grant it again and choose the volume again in Download Folder and Shared Folder.

## Limitations and Differences

1. slskd options that no action sets cannot be changed: remote configuration is off and `slskd.yml` is rewritten on every start. This covers per-user upload limits, user groups, blacklists, integrations (webhooks, scripts, FTP, Pushbullet), the chat rooms to join automatically, and the user profile. Rooms can still be joined in slskd's web interface.
2. Downloads go only to a shared volume, FileBrowser Quantum, or NextExplorer; there is no download folder on the package's own volume.
3. One shared folder, not overlapping the download folder. Whether it exists is checked only when slskd is configured. The overlap check compares folders within one location, so it cannot tell when a shared volume and a file manager lead to the same files.
4. You cannot add your own slskd API keys or replace the existing ones. For another app, the `downtify` key (read-write, always on, container bridge) is the one to use. The `lidarr` key is a separate administrator key, created only by the Lidarr plugin method, and is also limited to the container bridge. The `startos` and `soularr` keys are localhost-only.
5. Soularr's web UI is not included: it has no login and shows both API keys. Soularr settings that the Lidarr action does not set, such as blacklists and accepted release countries, use its built-in defaults.
6. The admin username is always `admin`.
7. slskd's own HTTPS listener is off and its web listener is IPv4-only inside the container.
8. The peer port must be reachable at external port 50300 for incoming connections. Soulseek cannot run over Tor: peers connect by IP address.

---

## Quick Reference for AI Consumers

```yaml
package_id: slskd
image: slskd/slskd
architectures: [x86_64, aarch64]
subcontainers: [slskd-sub, soularr-sub]
volumes:
  startos: (store.json, not mounted)
  main/slskd: /app
  main/soularr: /data
shared_volumes: /mnt/volumes/<name>/<parent> (download parent rw; shared folder ro)
file_models:
  - startos:/store.json
  - main:/slskd/slskd.yml
  - main:/soularr/config.ini
startos_managed_env_vars:
  - PUID
  - PGID
  - TZ
  - SOULARR_INTERVAL
dependencies: [filebrowser, nextexplorer, lidarr]
interfaces:
  ui: { type: ui, port: 5030 }
  peer: { type: p2p, port: 50300 }
actions:
  - set-admin-password
  - soulseek-account
  - download-location
  - sharing
  - transfer-limits
  - connect-downtify
  - lidarr-automation
tasks:
  - { action: set-admin-password, severity: critical }
  - { action: soulseek-account, severity: critical }
  - { action: download-location, severity: critical }
health_checks:
  - primary
  - soulseek
  - sharing
  - download-folder
  - soularr
  - lidarr-missing
  - lidarr-key
```
