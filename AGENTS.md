# AGENTS.md — Entwicklungsstandard 1.0

## Zusammenarbeit und Umfang
- Lies vor Änderungen die relevanten Projektdateien, aktuellen Branch und bestehenden Entscheidungen. Projektbezogene Ergänzungen unten und spezifischere AGENTS.md-Dateien gelten für ihren Bereich.
- Erfülle den Auftrag vollständig mit kleinen, überprüfbaren Änderungen. Erhalte bestehende Funktionen, Regeln, Design, Datenformate und Schnittstellen, sofern der Auftrag nichts anderes verlangt.
- Plane bei komplexen, riskanten oder mehrstufigen Aufgaben zuerst Änderungen, Risiken und Tests. Unterscheide gesicherte Fakten von Annahmen; weise auf Widersprüche hin. Frage nur bei einer echten Blockade oder einer notwendigen Entscheidung nach.
- Nutze bestehende Tools, Komponenten und Tests zuerst. Neue Abhängigkeiten, große Refactorings und Formatierungsänderungen nur bei begründetem Bedarf. Keine ungefragten Funktions-, Preis-, Marken- oder Versionsänderungen.

## Qualität und Sicherheit
- Prüfe den Diff und den aktuellen Stand vor jedem Commit bzw. PR. Bestehende fremde oder lokale Änderungen erhalten; keine unerwarteten Änderungen überschreiben.
- Führe die passenden vorhandenen Tests aus und prüfe betroffene Grenzfälle. UI: mobil/desktop bzw. native Zielgeräte, relevante Zustände, Lesbarkeit, Bedienbarkeit und reduzierte Bewegung. Reale Geräte- oder Browserprüfung ehrlich von statischen Tests unterscheiden.
- Tests mit Beispieldaten oder isolierten Testdiensten durchführen. Keine echten Buchungen, Nachrichten, Zahlungen oder produktiven Datenänderungen durch Tests auslösen.
- Keine Zugangsdaten, Tokens, private personenbezogene Daten oder Sessiondaten in Code, Git, Logs oder öffentlichen Artefakten. Nur bereits genehmigte Zugänge nutzen; Zugriffsbeschränkungen respektieren.
- Fehler untersuchen und sinnvoll beheben; nicht durch Abschalten von Tests oder Umgehen der Ursache kaschieren. Nicht ausgeführte oder fehlgeschlagene Prüfungen benennen.

## Auslieferung
- Vor einem Push Workflow-Trigger, Branch, Zielumgebung und Seiteneffekte prüfen; bei Unsicherheit einen isolierten Branch verwenden. Produktiv-Deployments, irreversible Aktionen und externe Veröffentlichungen nur entsprechend dem konkreten Auftrag; nie allein zur Demonstration auslösen.
- Nach autorisierter Veröffentlichung Ziel, Ausführungsstatus und tatsächliches Ergebnis prüfen. Ein Commit oder grüner Build ist kein Nachweis einer Live-Aktualisierung.
- Abschluss knapp berichten: Änderungen, Tests/Ergebnisse, offene Punkte und tatsächlicher Deployment-/Release-Status.

## Projektspezifische Ergänzung
### NTC 93 – Website
- README.md, docs/project.md, DESIGN-GUIDE.md und bei Bedarf Fach-Dokumente lesen. Code unter site/, Prüfung unter tools/. Website und ClubDisplay als getrennte Oberflächen derselben Vereinsidentität behandeln.
- Original-Vereinslogo, Petrol/Tennisgelb, Typografie und freigegebene Sponsorenbilder bewahren; keine fiktiven Vereinsinhalte. Vereins-, Mannschafts-, Matchcenter- und Spielerinformationen nur aus bestätigten Quellen; sensible Daten und private Anmeldelisten nicht veröffentlichen.
- Testziel neu.ntc93.de. Bestehende Seite ntc93.com und Hauptdomain ntc93.de nicht ohne explizite Freigabe überschreiben oder umschalten; tatsächliches Ziel vor Auslieferung verifizieren.
- Passende Tests aus preview.yml: python3 tools/check-match-reports.py, python3 tools/check-result-timestamps.py, php tools/check-weather-summary.php, php tools/check-clubdisplay-feed.php; Matchcenter-/nuLiga-/Sponsoring-Prüfungen gemäß aktuellen Workflows. Nur lesend, keine Buchungen oder Datenaktionen: Live-Zugriff nur wenn ausdrücklich erforderlich/autorisiert.
- preview.yml hat main-Pfadfilter (site/**, tools/**, Workflow), manuelle Auslösung möglich; die Sponsoring-PR-Checks und nuLiga-Refresh sind separat. Root-Dokumentation nicht als Anlass zur Veröffentlichung nutzen.
