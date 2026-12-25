import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

// Downstream revisions from 100 are this fork (jakemparker/slskd-startos).
// sovsender/slskd-startos uses 0.26.2:0 through 0.26.2:5.
export const current = VersionInfo.of({
  version: '0.26.2:101',
  releaseNotes: {
    en_US:
      'Updates Soularr v1.2.4. Placeholder notes from the daily upstream check; replace them after reading UPDATING.md and the upstream release notes.',
    es_ES:
      'Actualiza Soularr v1.2.4. Notas provisionales de la comprobación diaria; sustitúyalas después de leer UPDATING.md y las notas de la versión original.',
    de_DE:
      'Aktualisiert Soularr v1.2.4. Platzhaltertext der täglichen Upstream-Prüfung; nach dem Lesen von UPDATING.md und den Upstream-Hinweisen ersetzen.',
    pl_PL:
      'Aktualizuje Soularr v1.2.4. Tymczasowe uwagi z codziennego sprawdzenia; zastąp je po przeczytaniu UPDATING.md i uwag wydania źródłowego.',
    fr_FR:
      "Met à jour Soularr v1.2.4. Notes provisoires de la vérification quotidienne ; remplacez-les après avoir lu UPDATING.md et les notes de version d'origine.",
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
