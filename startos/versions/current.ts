import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

// Downstream revisions from 100 are this fork (jakemparker/slskd-startos).
// sovsender/slskd-startos uses 0.26.2:0 through 0.26.2:5.
export const current = VersionInfo.of({
  version: '0.26.2:100',
  releaseNotes: {
    en_US:
      'Fork of the community slskd package, for use with Downtify. Finished downloads default to the shared volume Media, folder Downloads/soulseek, which Downtify sees as /mnt/volumes/Media/Downloads/soulseek. Partial downloads stay on that same volume, in a hidden folder beside it. Connect Downtify shows a read/write API key that is kept across restarts, and the address other apps on this server use. Sharing stays off until you choose a folder; Media/Music is offered, read-only. Upload slots default to 1 and the upload speed limit to 50 KiB/s.',
    es_ES:
      'Bifurcación del paquete comunitario de slskd, para usarlo con Downtify. Las descargas terminadas van por defecto al volumen compartido Media, carpeta Downloads/soulseek, que Downtify ve como /mnt/volumes/Media/Downloads/soulseek. Las descargas parciales se quedan en ese mismo volumen, en una carpeta oculta al lado. Conectar Downtify muestra una clave de API de lectura y escritura que se conserva entre reinicios, y la dirección que usan otras aplicaciones de este servidor. No se comparte nada hasta que elijas una carpeta; se ofrece Media/Music, solo lectura. Las ranuras de subida predeterminadas son 1 y el límite de velocidad de subida es 50 KiB/s.',
    de_DE:
      'Fork des Community-Pakets von slskd, zur Nutzung mit Downtify. Fertige Downloads liegen standardmäßig auf dem freigegebenen Volume Media im Ordner Downloads/soulseek, den Downtify als /mnt/volumes/Media/Downloads/soulseek sieht. Unvollständige Downloads bleiben auf demselben Volume, in einem versteckten Ordner daneben. Downtify verbinden zeigt einen Lese-Schreib-API-Schlüssel, der über Neustarts erhalten bleibt, und die Adresse, die andere Apps auf diesem Server nutzen. Es wird nichts freigegeben, bis du einen Ordner wählst; angeboten wird Media/Music, nur lesend. Upload-Slots sind standardmäßig 1 und das Upload-Limit 50 KiB/s.',
    pl_PL:
      'Fork społecznościowego pakietu slskd, do użycia z Downtify. Ukończone pobieranie domyślnie trafia na wolumin współdzielony Media, do folderu Downloads/soulseek, który Downtify widzi jako /mnt/volumes/Media/Downloads/soulseek. Pliki częściowe zostają na tym samym woluminie, w ukrytym folderze obok. Połącz Downtify pokazuje klucz API do odczytu i zapisu, zachowywany po ponownym uruchomieniu, oraz adres, którego używają inne aplikacje na tym serwerze. Nic nie jest udostępniane, dopóki nie wybierzesz folderu; oferowany jest Media/Music, tylko do odczytu. Domyślnie jest 1 miejsce wysyłania i limit prędkości wysyłania 50 KiB/s.',
    fr_FR:
      'Fork du paquet communautaire slskd, pour Downtify. Les téléchargements terminés vont par défaut sur le volume partagé Media, dossier Downloads/soulseek, que Downtify voit comme /mnt/volumes/Media/Downloads/soulseek. Les téléchargements partiels restent sur ce même volume, dans un dossier caché à côté. Connecter Downtify affiche une clé API en lecture-écriture conservée entre les redémarrages, et l’adresse qu’utilisent les autres applications de ce serveur. Rien n’est partagé tant qu’un dossier n’est pas choisi ; Media/Music est proposé, en lecture seule. Le nombre d’envois par défaut est 1 et la limite de vitesse d’envoi est 50 KiB/s.',
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
