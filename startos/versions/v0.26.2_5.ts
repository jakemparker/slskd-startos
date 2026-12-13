import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'
import { storeJson } from '../fileModels/store.json'

export const v_0_26_2_5 = VersionInfo.of({
  version: '0.26.2:5',
  releaseNotes: {
    en_US:
      'You can now save downloads to a StartOS shared volume, and share a folder from one. The shared folder no longer has to be in the same place as the download folder. Existing settings stay as they are. Give slskd access to a volume under Shared Volumes in StartOS, then run Download Folder or Shared Folder.',
    es_ES:
      'Ahora puedes guardar las descargas en un volumen compartido de StartOS y compartir una carpeta desde uno. La carpeta compartida ya no tiene que estar en el mismo sitio que la carpeta de descargas. Los ajustes existentes no cambian. Da acceso a slskd a un volumen en Volúmenes compartidos en StartOS y ejecuta Carpeta de descargas o Carpeta compartida.',
    de_DE:
      'Du kannst Downloads jetzt auf einem freigegebenen Volume von StartOS speichern und einen Ordner davon freigeben. Der freigegebene Ordner muss nicht mehr am selben Ort wie der Download-Ordner liegen. Bestehende Einstellungen bleiben unverändert. Gib slskd in StartOS unter „Freigegebene Volumes“ Zugriff auf ein Volume und führe dann Download-Ordner oder Freigegebener Ordner aus.',
    pl_PL:
      'Możesz teraz zapisywać pobrane pliki na woluminie współdzielonym StartOS i udostępniać z niego folder. Udostępniany folder nie musi już być w tym samym miejscu co folder pobierania. Dotychczasowe ustawienia pozostają bez zmian. Przyznaj slskd dostęp do woluminu w sekcji Woluminy współdzielone w StartOS, a następnie uruchom akcję Folder pobierania lub Folder udostępniony.',
    fr_FR:
      'Vous pouvez désormais enregistrer les téléchargements sur un volume partagé de StartOS et partager un dossier depuis un tel volume. Le dossier partagé ne doit plus être au même endroit que le dossier de téléchargement. Les réglages existants restent inchangés. Donnez à slskd accès à un volume dans Volumes partagés de StartOS, puis lancez Dossier de téléchargement ou Dossier partagé.',
  },
  migrations: {
    // Before 0.26.2:5 the shared folder was always where the download folder was.
    up: async ({ effects }) => {
      const store = await storeJson.read().once()
      if (store?.shareFolder && !store.shareSource) {
        await storeJson.merge(effects, { shareSource: store.downloadTarget })
      }
    },
    down: IMPOSSIBLE,
  },
})
