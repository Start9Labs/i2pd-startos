import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '3.0.0.1:0',
  releaseNotes: {
    en_US:
      'Updated i2pd to 3.0.0.1, a small maintenance release that only affects Android builds; nothing changes in how the service works. Full upstream changes: https://github.com/PurpleI2P/i2pd/compare/3.0.0...3.0.0.1',
    es_ES:
      'i2pd actualizado a 3.0.0.1, una pequeña versión de mantenimiento que solo afecta a las compilaciones para Android; el funcionamiento del servicio no cambia. Cambios completos del proyecto: https://github.com/PurpleI2P/i2pd/compare/3.0.0...3.0.0.1',
    de_DE:
      'i2pd auf 3.0.0.1 aktualisiert, eine kleine Wartungsversion, die nur Android-Builds betrifft; an der Funktionsweise des Dienstes ändert sich nichts. Vollständige Änderungen: https://github.com/PurpleI2P/i2pd/compare/3.0.0...3.0.0.1',
    pl_PL:
      'Zaktualizowano i2pd do 3.0.0.1, niewielkiego wydania serwisowego, które dotyczy tylko kompilacji na Androida; działanie usługi się nie zmienia. Pełna lista zmian: https://github.com/PurpleI2P/i2pd/compare/3.0.0...3.0.0.1',
    fr_FR:
      'i2pd mis à jour vers 3.0.0.1, une petite version de maintenance qui ne concerne que les compilations Android ; le fonctionnement du service ne change pas. Liste complète des changements : https://github.com/PurpleI2P/i2pd/compare/3.0.0...3.0.0.1',
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
