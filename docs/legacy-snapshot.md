# NTC Website – eingefrorener Migrationsbestand

Die normale Preview-Pipeline baut aus der versionierten GitHub-Release `legacy-source-v1` (öffentliche Quellseiten, Archivindex und lokale Medien). Die alte WordPress-Website wird nur beim einmaligen Bootstrap abgefragt; nach dem Bootstrap sind Zugriffe auf ntc93.com im Build verboten. Die Release enthält keine CMS-Datenbank, Zugangsdaten, Anmeldungen oder privaten Dateien. Das Release-Archiv wird mit SHA-256 geprüft.

Der Quellcode, die Templates, die Redaktionsdatenbank und die nuLiga-Aktualisierung bleiben getrennt. Neue redaktionelle Inhalte werden im neuen CMS gepflegt. Änderungen an den Templates erfolgen weiterhin im Hauptbranch. Fehlende Migrationsquellen werden nicht still durch Live-Abrufe ersetzt. Ein erneuter Import wäre eine bewusste separate Migration mit neuer Snapshot-Version.

Deployment weiterhin ausschließlich nach neu.ntc93.de, mit dem vorhandenen FTPS-Zieltest.