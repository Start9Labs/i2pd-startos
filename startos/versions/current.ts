import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '3.0.0:3',
  releaseNotes: {
    en_US:
      'I2Pd stops without waiting for a running health check to finish. Backups keep saved address-book entries and all I2P tunnel keys. Configure Router accepts custom HTTPS reseed URLs.',
    es_ES:
      'I2Pd se detiene sin esperar a que termine una comprobación de estado en curso. Las copias de seguridad conservan las entradas guardadas de la libreta de direcciones y todas las claves de los túneles I2P. Configurar Router acepta URL HTTPS personalizadas para el reseed.',
    de_DE:
      'I2Pd wird beendet, ohne auf den Abschluss einer laufenden Statusprüfung zu warten. Sicherungen enthalten gespeicherte Adressbucheinträge und alle I2P-Tunnelschlüssel. Unter „Router konfigurieren“ lassen sich benutzerdefinierte HTTPS-Reseed-URLs speichern.',
    pl_PL:
      'I2Pd zatrzymuje się bez czekania na zakończenie trwającego sprawdzania stanu. Kopie zapasowe zachowują zapisane wpisy książki adresowej i wszystkie klucze tuneli I2P. Akcja Konfiguruj router przyjmuje własne adresy HTTPS serwerów reseed.',
    fr_FR:
      'I2Pd s’arrête sans attendre la fin d’une vérification d’état en cours. Les sauvegardes conservent les entrées enregistrées du carnet d’adresses et toutes les clés des tunnels I2P. L’action Configurer le routeur accepte les URL HTTPS personnalisées de réensemencement.',
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
