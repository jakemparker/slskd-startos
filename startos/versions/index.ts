import { VersionGraph } from '@start9labs/start-sdk'
import { current } from './current'
import { v_0_26_2_5 } from './v0.26.2_5'

export const versionGraph = VersionGraph.of({
  current,
  other: [v_0_26_2_5],
})
