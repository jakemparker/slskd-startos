import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

// Revisions of jakemparker/slskd-startos start at 100, to stay distinct from
// the lower revisions of sovsender/slskd-startos, which it is based on.
export const current = VersionInfo.of({
  version: '0.26.2:102',
  releaseNotes: {
    en_US:
      'Rewrites the description, instructions and action text so they are clearer and apply to any setup. The Connect Downtify action is now called Connect Another App; its address and API key are the same, so connected apps keep working. The instructions now also say that API keys work wherever the Web UI can be reached. New installs now suggest the folder slskd/downloads on the first shared volume slskd can write to; folders you already chose stay as they are. slskd itself is unchanged.',
    es_ES:
      'Reescribe la descripción, las instrucciones y los textos de las acciones para que sean más claros y sirvan para cualquier configuración. La acción Conectar Downtify ahora se llama Conectar otra aplicación; su dirección y su clave de API son las mismas, así que las aplicaciones conectadas siguen funcionando. Las instrucciones también indican ahora que las claves de API funcionan desde cualquier lugar donde se pueda acceder a la interfaz web. Las instalaciones nuevas sugieren ahora la carpeta slskd/downloads en el primer volumen compartido en el que slskd puede escribir; las carpetas que ya elegiste no cambian. slskd no cambia.',
    de_DE:
      'Beschreibung, Anleitung und Aktionstexte sind neu geschrieben, damit sie klarer sind und zu jeder Einrichtung passen. Die Aktion Downtify verbinden heißt jetzt Andere App verbinden; Adresse und API-Schlüssel sind gleich geblieben, verbundene Apps funktionieren also weiter. Die Anleitung sagt jetzt auch, dass API-Schlüssel überall funktionieren, wo die Weboberfläche erreichbar ist. Neue Installationen schlagen jetzt den Ordner slskd/downloads auf dem ersten freigegebenen Volume vor, auf das slskd schreiben kann; bereits gewählte Ordner bleiben, wie sie sind. slskd selbst ist unverändert.',
    pl_PL:
      'Opis, instrukcje i teksty akcji zostały napisane od nowa, aby były jaśniejsze i pasowały do każdej konfiguracji. Akcja Połącz Downtify nazywa się teraz Połącz inną aplikację; jej adres i klucz API są takie same, więc połączone aplikacje działają dalej. Instrukcje informują też teraz, że klucze API działają wszędzie tam, gdzie dostępny jest interfejs webowy. Nowe instalacje proponują teraz folder slskd/downloads na pierwszym woluminie współdzielonym, na którym slskd może zapisywać; wybrane już foldery pozostają bez zmian. Sam slskd pozostaje bez zmian.',
    fr_FR:
      'Réécrit la description, les instructions et les textes des actions pour qu’ils soient plus clairs et conviennent à toute configuration. L’action Connecter Downtify s’appelle désormais Connecter une autre application ; son adresse et sa clé API sont les mêmes, les applications connectées continuent donc de fonctionner. Les instructions précisent aussi que les clés API fonctionnent partout où l’interface web est accessible. Les nouvelles installations proposent désormais le dossier slskd/downloads sur le premier volume partagé où slskd peut écrire ; les dossiers déjà choisis ne changent pas. slskd lui-même ne change pas.',
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
