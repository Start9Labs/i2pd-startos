import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '3.0.0:6',
  releaseNotes: {
    en_US:
      'A service that manages its own I2P address can now show it on its interface.',
    es_ES:
      'Un servicio que gestiona su propia dirección I2P ahora puede mostrarla en su interfaz.',
    de_DE:
      'Ein Dienst, der seine eigene I2P-Adresse verwaltet, kann sie jetzt an seiner Schnittstelle anzeigen.',
    pl_PL:
      'Usługa, która sama zarządza swoim adresem I2P, może teraz pokazać go na swoim interfejsie.',
    fr_FR:
      'Un service qui gère sa propre adresse I2P peut désormais l’afficher sur son interface.',
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
