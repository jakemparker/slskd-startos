# slskd

## Documentation

- [slskd](https://github.com/slskd/slskd) — the original project, by jpdillingham and contributors.
- [slskd configuration reference](https://github.com/slskd/slskd/blob/master/docs/config.md) — what each slskd setting does.
- [Soularr README](https://github.com/mrusse/soularr/blob/main/README.md) — how Soularr picks and imports albums for Lidarr.

## What you get on StartOS

- **Web UI** — slskd's own interface, behind a sign-in: search, downloads and uploads, chat rooms, private messages, and other users' shared files.
- **Soulseek Peers** — lets other Soulseek users connect to you. Without it slskd still works, but you see fewer search results and can't reach some users.
- Finished downloads in a folder you choose, on a StartOS shared volume or in FileBrowser Quantum or NextExplorer.
- **Shared Folder**, to share one folder with other Soulseek users. Sharing is off until you choose a folder.
- **Connect Another App**, to let another app on your server search and download through slskd.
- An optional **Lidarr** connection. slskd downloads the albums Lidarr wants, and Lidarr renames them and moves them into your library.

## Getting set up

### Before you start

**How Soulseek works.** Soulseek has no central store of files. Everything you find is shared by another user, and you download it directly from them. A download can wait in that user's queue, and it stops if they go offline.

**Other Soulseek users can see your server's IP address.** See [Your IP address](#your-ip-address).

**Decide where downloads go.** You need one of these:

- **A shared volume** — storage that several StartOS services can use, such as a folder on the server, an external drive, or a network share. Open **System → Shared Volumes** in StartOS, add a volume or pick one you already have, and give slskd **Read/write** access. Any name works.
- **FileBrowser Quantum or NextExplorer** — install one of them first.

If Lidarr or another app will use the downloads, choose storage that it can use too.

### Steps

1. Run **Set Admin Password** and keep the username and password it shows. You sign in to the Web UI with them.
2. Run **Soulseek Account** and enter a username and password. Other Soulseek users see the username. Accounts are free: a new name is registered the first time slskd logs in, with the password in the form. If you already have an account, enter its details instead.
3. Run **Download Folder**. Choose the shared volume or file manager, and a folder in it that is only for downloads. **Do not use your music library folder.** The folder is created if it is missing.
4. Start slskd and check the **Soulseek Network** status on its StartOS dashboard. It turns green once you're logged in.
5. Open the **Web UI** and sign in.

The first time you run **Download Folder**, a shared volume is selected for you if slskd has **Read/write** access to one, with the folder `slskd/downloads`. Otherwise FileBrowser Quantum is selected, with the folder `slskd`. These are only suggestions. You can choose any volume, file manager or folder.

**If Soulseek Network says the login was refused**, the username probably belongs to someone else, or the password is wrong. Run **Soulseek Account** again with a different name, or correct the password.

**If it says slskd has stopped retrying**, slskd stays offline until you connect again in the Web UI or restart it. This happens after a refused login, after someone disconnects in the Web UI, or when the same Soulseek account logs in from another app. Use a separate account for each app.

## Using slskd

### Searching and downloading

Open **Search** in the Web UI, enter what you're looking for, and choose files from the results. **Downloads** shows their progress. Select a waiting file's progress bar to see its place in the other user's queue.

**Browse** lists everything a user shares. **Rooms** has the public chat rooms, and **Chat** has your private messages.

Unfinished downloads are kept in a hidden folder beside the download folder. Finished ones stay in the **Downloads** list until you remove them there.

### Sharing

Sharing is off until you turn it on. Many Soulseek users only send files to people who share something back.

Run **Shared Folder**, choose where the folder is, and enter its name, such as `Music` (or `Files/Music` in NextExplorer).

- The folder must already exist. It can't be the download folder, or be inside it or around it.
- slskd can read it but never change it, so for a shared volume **Read** access is enough.
- For a shared volume, leaving the folder empty shares the whole volume.
- After you add files to it, open **System → Shares** in the Web UI and select **Rescan Shares**.

Choose **Share nothing** to stop sharing.

### Transfer limits

Uploads start at 1 slot and 50 KiB/s, and downloads have no limit. Run **Transfer Limits** to change this, for example to share faster.

### Receiving incoming connections

To let other users connect to you, make the **Soulseek Peers** interface reachable from the internet on port 50300. If the **Soulseek Network** status says the port is different, another service on this server is already using 50300.

### Your IP address

slskd connects directly to other Soulseek users, so they can see your server's internet address. If you publish this service through a tunnel to keep your home IP private, send its outgoing traffic through that tunnel too. If you use a tunnel for another reason, such as a port your router can't forward, you don't need to change anything.

### After restoring a backup

Your downloads and shared files are not in slskd's backup. If they are on a shared volume, give slskd access to the volume again, then run **Download Folder** and **Shared Folder** and choose it there.

## Connecting other apps

Another app on your server can search and download through slskd.

1. If the app also reads the downloaded files, give it access to the shared volume or file manager that holds the download folder.
2. In slskd, run **Connect Another App**. It shows a URL, an API key and the path of the download folder. Run it again whenever you need them. The key never changes. The URL and path change only if slskd's port changes, or if you move the download folder or rename its shared volume.
3. Enter them in the other app. Copy the URL exactly as shown. It works only from services on this server.

The path is where slskd finds the folder. Many StartOS services see a shared volume at the same place, `/mnt/volumes/<volume name>`. If the app sees it somewhere else, enter that path instead.

**Treat the API key like a password.** It can search, download, manage transfers, and read and send Soulseek messages as you, but it can't change slskd's settings. It works wherever the Web UI can be reached, so if you make the Web UI reachable from the internet, the key works from there too. The key can't be replaced, so give it only to apps you trust.

### Example: Downtify

[Downtify](https://github.com/henriquesebastiao/downtify) can use slskd as one of its audio sources. It reads the finished files itself, so both services need the same shared volume. It can't use FileBrowser Quantum or NextExplorer storage.

1. Give slskd and Downtify **Read/write** access to the shared volume that holds slskd's download folder, and choose that volume in Downtify's **Music Folder** action.
2. In slskd, run **Connect Another App**.
3. In Downtify, open **Settings → Audio sources**, turn on **Use slskd**, and fill in:
   - **Server URL** — the URL from the action.
   - **API key** — the key from the action.
   - **slskd download folder** — the path from the action.
4. Select **Test connection**, then save.

## Lidarr

This is optional. Install Lidarr and give it the storage that holds slskd's download folder: **Read/write** access to the same shared volume, or the same file manager in Lidarr's **Media Storage** action.

| Folder                   | What it is for                                                                                      | Where you set it              |
| ------------------------ | --------------------------------------------------------------------------------------------------- | ----------------------------- |
| Download folder          | slskd saves finished downloads here, and Lidarr collects them. Files here are only passing through. | In slskd: **Download Folder** |
| Music library            | Lidarr renames the albums and moves them here.                                                      | In Lidarr: its Root Folder    |
| Shared folder (optional) | Other Soulseek users can download from it. It can be your music library.                            | In slskd: **Shared Folder**   |

- **The download folder and the music library must be different folders.**
- You don't need to tell Lidarr where the download folder is.

Then run **Lidarr** in slskd and choose a method. **Use only one.** Each method fetches Lidarr's missing albums by itself, so with both the same album could be downloaded twice.

### Lidarr plugin

Lidarr searches Soulseek and downloads through slskd itself, using the third-party [Tubifarry](https://github.com/TypNull/Tubifarry) plugin.

1. In Lidarr, open **System > Plugins**, install `https://github.com/TypNull/Tubifarry`, and restart Lidarr.
2. In slskd, run **Lidarr**, choose **Lidarr plugin**, and save. It shows a URL and an API key. Run the action again whenever you need them.
3. In Lidarr, add **Slskd** under **Settings > Indexers** and again under **Settings > Download Clients**. Enter that URL and API key in both.
4. Add an artist or album in Lidarr and search for it. Lidarr downloads it through slskd, then moves it into your library.

**Treat this API key like a password, and don't use it for anything else.** It has administrator rights in slskd, because the plugin's connection test needs them. Like the other key, it works wherever the Web UI can be reached.

### Soularr

Soularr is a helper included with slskd. It checks Lidarr for missing albums on a timer, downloads them, and tells Lidarr to import them. There is nothing to install in Lidarr.

1. In slskd, run **Lidarr**, choose **Soularr**, and save. You can change the preferred file types, how strictly files must match, and how often Soularr checks. Change how often it checks only while no album is downloading, because that restarts Soularr and it forgets albums in progress.
2. In Lidarr, add an artist or album and make sure it's monitored. Soularr picks up missing albums on its next check.

The **Lidarr Automation** status says if Lidarr can't be reached, or can't see the download folder.

## Troubleshooting

- **Few search results, or some users can't be reached.** Follow [Receiving incoming connections](#receiving-incoming-connections).
- **Users refuse to send you files.** Some only send to people who share. See [Sharing](#sharing).
- **slskd has stopped, and the Download Folder status shows an error.** The shared volume that holds the download folder is offline, or slskd lost its access. The status says which. slskd starts by itself once the volume is back with **Read/write** access.
- **The Sharing status shows an error.** slskd keeps running but shares nothing. The status says whether the folder is missing, its volume is offline, or slskd lost its access.
- **Another app can't connect.** Run **Connect Another App** again and copy the URL and key exactly.
- **Another app connects but can't find the files.** Check that it has access to the storage that holds the download folder, and that the path is right for that app. If you renamed the shared volume, slskd follows the new name by itself, but the other app needs the new path from **Connect Another App**.
- **An album stays in the download folder and never reaches your library.** Check these in Lidarr:
  - The artist's folder may be inside the download folder. Open the artist, choose **Edit**, and set a path in your music library.
  - The album may be flagged **Has unmatched tracks**. Open **Activity > Queue** or **Wanted > Manual Import**, match the files yourself, and import.
- **Soularr downloads the wrong albums.** In the **Lidarr** action, raise **Filename Match** or turn on **Include Artist in Searches**. If it finds too little, do the opposite.
- **An album was still downloading when slskd or Lidarr restarted.** It may not be imported. Soularr fetches it again by itself. With the plugin, you may need to search for it again in Lidarr.
- **You can't sign in to the Web UI.** Run **Reset Admin Password**. The old password stops working.

## Limitations

- Settings that no action covers, such as user groups and blacklists, can't be changed, including from slskd's own settings page.
- Soularr's own web page isn't included, because it has no login and shows your API keys.
