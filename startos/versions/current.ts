import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

// Downstream revisions from 100 are this fork (jakemparker/slskd-startos).
// sovsender/slskd-startos uses 0.26.2:0 through 0.26.2:5.
export const current = VersionInfo.of({
  version: '0.26.2:101',
  releaseNotes: {
    en_US:
      'Updates Soularr, the optional Lidarr helper, to v1.2.4. A request that slskd never answers no longer makes Soularr hang. Soularr also no longer clears slskd’s list of finished downloads, so clear it on slskd’s Downloads page when you want to. slskd itself is unchanged.',
    es_ES:
      'Actualiza Soularr, el complemento opcional para Lidarr, a v1.2.4. Una solicitud que slskd no responde ya no deja bloqueado a Soularr. Además, Soularr ya no borra la lista de descargas terminadas de slskd, así que bórrala en la página Downloads de slskd cuando quieras. slskd no cambia.',
    de_DE:
      'Aktualisiert Soularr, den optionalen Helfer für Lidarr, auf v1.2.4. Eine Anfrage, die slskd nie beantwortet, lässt Soularr nicht mehr hängen. Außerdem leert Soularr die Liste abgeschlossener Downloads in slskd nicht mehr. Leere sie bei Bedarf auf der Seite Downloads in slskd. slskd selbst ist unverändert.',
    pl_PL:
      'Aktualizuje Soularr, opcjonalne narzędzie dla Lidarr, do v1.2.4. Żądanie, na które slskd nie odpowie, nie zawiesza już Soularr. Soularr nie czyści też już listy ukończonych pobrań w slskd, więc w razie potrzeby wyczyść ją na stronie Downloads w slskd. Sam slskd pozostaje bez zmian.',
    fr_FR:
      'Met à jour Soularr, l’assistant facultatif pour Lidarr, vers la v1.2.4. Une requête à laquelle slskd ne répond jamais ne bloque plus Soularr. Soularr ne vide plus non plus la liste des téléchargements terminés de slskd ; videz-la au besoin sur la page Downloads de slskd. slskd lui-même ne change pas.',
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
