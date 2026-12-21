import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '3.0.0:5',
  releaseNotes: {
    en_US:
      'Deleting an I2P tunnel now also removes its empty folders and the encryption keys I2P kept for its address.',
    es_ES:
      'Al eliminar un túnel I2P ahora también se borran sus carpetas vacías y las claves de cifrado que I2P guardaba para su dirección.',
    de_DE:
      'Beim Löschen eines I2P-Tunnels werden jetzt auch seine leeren Ordner und die Verschlüsselungsschlüssel entfernt, die I2P für seine Adresse gespeichert hat.',
    pl_PL:
      'Usunięcie tunelu I2P usuwa teraz także jego puste foldery i klucze szyfrowania przechowywane przez I2P dla jego adresu.',
    fr_FR:
      'La suppression d’un tunnel I2P supprime désormais aussi ses dossiers vides et les clés de chiffrement qu’I2P conservait pour son adresse.',
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
