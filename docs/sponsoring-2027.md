# Sponsoring 2027 – Review-Stand

- Entwurf im isolierten Branch; kein Upload zur Hauptdomain und keine automatische Veröffentlichung.
- `/sponsoring/`: serverseitiger Katalog und unverbindliche Auswahl, clientseitige Vorschau, serverseitige Neuberechnung; der Katalog ist die gemeinsame Preisquelle.
- `/admin/?area=sponsoring`: ausschließlich Administratoren, vorhandene Session/CSRF. Eigene Tabellen, keine Änderung an bestehenden CMS-Tabellen.
- Freigabe standardmäßig aus. Auf neu.ntc93.de ist die Entwurfsseite direkt erreichbar, sobald ein Preview-Deployment erfolgt ist; Anfragen und öffentliche Feeds erst nach Aktivierung. Vor Freigabe Datenschutzseite um Anfrageverarbeitung, Empfänger, Rechtsgrundlage und Löschfristen ergänzen. Keine automatische E-Mail: Anfragen im Admin abrufen.
- Broschüre V4 nach Freigabe über CMS-Medienbibliothek hochladen; URL in Sponsoring-Einstellungen eintragen. Kein Link auf eine fehlende Datei.
- Public feed `/sponsoring/feed.php`: nur explizit freigegebene Partner mit aktiven Laufzeiten und öffentliche CD-Werbemittel. Keine Kontaktdaten, Anfragen, Beträge oder internen Notizen. ClubDisplay-Client benötigt gesonderte Integration mit Rotation, Moduswechsel und Ausspielstatistik; keine garantierten Ausspielungen.
- Homepage-Verknüpfung und automatische Logo-Synchronisation bewusst noch nicht aktiviert; CMS-Bestand muss zuerst abgeglichen werden. Bestehende Sponsorenseite und Navigation bleiben unverändert.
- Aktive Positionen prüfen überlappende CD/W/SM-Kapazitäten, Platzpatenschaft-Sichtblende/Netzwerbung je Platz und LK-Namensrechte pro Sponsoringjahr. Vereinheitlichte Turnier-Slugs und geprüfte Altverträge sind Voraussetzung. Einzelne Werbeplanen, konkrete Befestigungen, Kampagnenauslastung, individuelle Platin-Leistungen, konkrete Veranstaltungsbezüge bleiben manuell zu prüfen. Konfigurator reserviert nichts.
- Kombipakete erhalten keinen zusätzlichen Mehrjahresrabatt; Einzeljahresmodule 5/10/15 Prozent bei 2/3/5 Jahren. Alle Preise netto. Einmalige Module separat. Mehrfachbuchungen desselben Moduls können individuell angefragt werden.
- Test vor Merge: PHP-Lint, Node-Syntax, `php tools/check-sponsoring.php`, DB-/Session-Integration auf Preview, Formular-Test, Rechte, responsive Darstellung, Bestandsdaten und Feed. Erst danach Navigation auf neue Landingpage umstellen, dann Vorstandspreise freigeben.
