import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '3.0.0:4',
  releaseNotes: {
    en_US:
      'Add I2P Tunnel checks that the selected interface is still exposed before creating an address. Existing I2P addresses are unchanged.',
    es_ES:
      'Agregar túnel I2P comprueba que la interfaz seleccionada siga expuesta antes de crear una dirección. Las direcciones I2P existentes no cambian.',
    de_DE:
      '„I2P-Tunnel hinzufügen“ prüft vor dem Erstellen einer Adresse, ob die ausgewählte Schnittstelle noch freigegeben ist. Bestehende I2P-Adressen bleiben unverändert.',
    pl_PL:
      'Akcja „Dodaj tunel I2P” przed utworzeniem adresu sprawdza, czy wybrany interfejs jest nadal udostępniony. Istniejące adresy I2P pozostają bez zmian.',
    fr_FR:
      'L’action « Ajouter un tunnel I2P » vérifie que l’interface sélectionnée est toujours exposée avant de créer une adresse. Les adresses I2P existantes restent inchangées.',
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
