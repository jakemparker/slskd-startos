# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

## Traps in this package

- The roots `/mnt/volumes/<name>`, `/mnt/filebrowser` and `/mnt/nextexplorer` are the ones Lidarr
  uses. slskd's and Soularr's paths reach Lidarr unchanged, so changing a mountpoint here breaks
  imports.
- The `startos` and `soularr` API keys are limited to localhost. The package's JavaScript and
  the Soularr subcontainer reach slskd at `127.0.0.1:5030`, which works because they share one
  network namespace with `slskd-sub`. The `downtify` key (read/write, always written into
  `slskd.yml`) and the `lidarr` key (administrator, only while the Lidarr plugin method is on)
  accept the container bridge, which is where other packages on this server connect. StartOS's
  proxies deliver Web UI requests from there too, so neither key is private to those packages.
- The `connect-downtify` action id and the `downtify` key name are kept for existing installs. The
  action is shown as Connect Another App and serves any app.
- Incomplete downloads are a hidden sibling of the complete folder (`Downloads/.soulseek-incomplete`
  next to `Downloads/soulseek`) on the same mount. slskd renames a finished file into the complete
  folder, and that rename fails across mount points.
- `main` returns `sdk.Daemons.dynamic`, which does not hash closures. A health check that reads
  a value slskd's configuration does not contain must read it from `live`, or it keeps the value
  from the build that started it.
- Soularr's config parser expands `$`. Any user text written into `config.ini` must exclude it,
  which is what `folderPattern` and the file-type pattern enforce; a shared volume's name can
  contain it, so `main.ts` doubles it there.
- Mounting a missing folder creates it in a file manager but fails on a shared volume.
- `web.ip_address` is `0.0.0.0` because slskd's default `[::]` aborts where IPv6 is unavailable.
- Soularr's web UI is deliberately left out of the image: it has no authentication and its
  `/api/config` returns both API keys.
