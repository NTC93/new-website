# NTC 93 – verbindlicher Designleitfaden

Version 1.0 · 04.12.2026 · Neuenhagener Tennisclub 93 e. V.

## Leitidee

Sportlich, klar, hochwertig und einladend. Tennis, Menschen und Gemeinschaft stehen im Vordergrund. Pro Abschnitt bzw. Motiv eine Hauptbotschaft, eine primäre Aktion. Bestehende Marke weiterentwickeln, nicht ersetzen. Website und ClubDisplay sind unterschiedliche Oberflächen derselben Vereinsidentität. Das Original-Vereinslogo und der bestehende Webdesign-/Entwicklungshinweis bleiben erhalten.

## Farb- und Typografiesystem

Die Werte sind aus der bestehenden Website übernommen; sie ersetzen keine offiziellen Logo-Farbspezifikationen.

| Rolle | Wert | Anwendung |
|---|---|---|
| Text | #19332F | Haupttext, Überschriften auf hell |
| Vereins-Petrol | #006668 | Primäraktion, Links, Akzente |
| Dunkelpetrol | #073E40 | Footer, Kontrastflächen |
| Tennisgelb | #F6DD3B | gezielte Highlights, CTA mit dunkler Schrift |
| Weiß | #FFFFFF | Hauptfläche und Logoflächen |
| Sekundärtext | #526963 | Metadaten auf hell |
| Linie | #DBE4DC | dezente Trennung |
| Hellgrün | #F2F7F3 | ruhige Infobereiche |

Keine neuen Markenfarben ohne Abstimmung. Statusfarben sind funktional: Sieg/Verfügbarkeit grün, Niederlage/Sperrung rot, Warnung/Verlegung amber; offene Zwischenstände neutral grau, niemals als Sieg/Niederlage einfärben. Status immer zusätzlich als Text oder Symbol. Kontrastziel WCAG 2.2 AA: mindestens 4,5:1 für normalen Text, 3:1 für großen Text und relevante Bedienelemente. Gelb nicht als Text auf Weiß.

**Schrift:** Segoe UI bzw. system-ui mit nativen System-Fallbacks. Eine serifenlose Familie je Medium, keine zusätzliche Webfont-Anfrage; Arial als kompatibler Fallback für Grafik und Präsentation. Keine künstliche Stauchung. H1 30–48 px, Hero gemäß responsivem Layout größer; H2 24–32 px, H3 18–22 px; Fließtext 16 px / 1,6–1,7; redaktionelle Metadaten 14 px, dichte Sportdaten bedarfsgerecht kleiner. Gewichte: 400 normal, 600–700 UI, 730–780 Titel (bei statischen Fonts nächstverfügbares Gewicht). Überschriften leicht negative Laufweite, Labels sparsam in Versalien. Ergebnisse und Termine tabellarische Ziffern. Ausnahmen: bestehende kompakte Navigation, Matchcenter-Zeilen und Spezialansichten nicht pauschal vergrößern.

## Layout und Komponenten

- 8 / 16 / 24 / 32 / 48 / 64 px Abstandsskala; responsive Zwischenwerte bei Bedarf. Mobile Innenabstände 16–24 px. Lesetext ideal ca. 60–75 Zeichen pro Zeile.
- Standardkarten: Weiß oder Hellgrün, dezenter Rahmen, 6 px Radius, möglichst kein Schatten. Schatten nur für schwebende Interaktionen. Keine konkurrierenden Farbflächen.
- Primärbutton: Petrol mit Weiß oder Gelb mit Dunkelpetrol auf dunklem Hero; sekundär: Outline; Textlinks erkennbar. Tastaturfokus sichtbar. Zielgröße 44 px bei großen Touch-Bedienelementen; dichte Tabellen und kompakte Navigation gesondert prüfen.
- Tabellen: eindeutige Kopfzeile, gleichmäßige Spalten, lesbare Zahlen, horizontal scrollbarer Bereich statt Seitenüberlauf. Keine unnötigen Icons.
- Nachrichten: authentisches Foto, Datum, Titel, kurzer Teaser. Termine: Datum/Uhrzeit, Titel, Ort, Status, Aktion. Nicht ausschließlich Farbe.
- Matchcenter: Heim/Auswärts klar benennen, Ergebnis mittig, Zwischenstand neutral, verlegte/abgebrochene Begegnungen eindeutig kennzeichnen. Bestehende feste Kachelhöhen sowie Filter- und Datenlogik erhalten.
- Platzstatus: Anlage/Platz, Status, ggf. Zeitraum und Grund, Buchungsaktion; keine Buchbarkeit erfinden. Wetter bleibt sekundär.
- Sponsoren: unverändertes Logo auf neutraler Fläche, gleichwertige optische Felder innerhalb einer Sponsoringstufe, Originalproportionen, object-fit: contain; keine Recoloring-/Verzerrungseffekte. Premiumflächen nach vereinbartem Sponsoringmodell.

## Bildsprache und Markenpartner

Ausschließlich authentische NTC-Fotos und freigegebene Originalmedien verwenden; keine KI-Ersatzbilder der Anlage oder Mitglieder. Zuschnitte ohne Verfälschung, aussagekräftige Alternativtexte. Header-Fotos im Original auf vollständige Gesichter/Köpfe aller abgebildeten Personen prüfen. Header weiterhin bildfüllend darstellen und den Zuschnitt pro Motiv und Bildschirmformat auf Köpfe ausrichten, statt pauschal mittig oder nach unten zu beschneiden. Bei sehr schmalen Formaten gegebenenfalls einen Ausschnitt mit weniger Personen, aber nur vollständigen sichtbaren Köpfen wählen. Text darf wie bisher über dem Bild liegen. Desktop, Tablet und Smartphone vor Freigabe prüfen. Ungeeignete Originalmotive aus dem Header-Pool entfernen, nicht die Quelldateien verändern. Der feste Drohnenfilm bleibt im bisherigen Vollbildformat. Logo mit natürlichem Seitenverhältnis und Freiraum (Richtwert 1/4 der Logohöhe). Partnerlogos nicht ändern. Due Fratelli behält sein eigenes Logo und seine gastronomische Identität; NTC-Rahmen und klare Verlinkung verbinden beide. Neuenhagen Open als sportliches Turnierformat mit freigegebenen Originalmarken und konsistenten Datums-/Turnierinformationen.

## Medienübergreifende Anwendung

| Medium | Standard |
|---|---|
| Website | Responsive; zugängliche Navigation, fokussierte Hierarchie, echte Inhalte; Tokens in site/club-enhancements.css |
| TENNILO ClubDisplay | Gleiche Markenfarben, Originalmarken, Statussemantik und Daten; große Schrift (Richtwert 24–32 px Information, 40–64 px Titel bei 1080p), berührbare Ziele mindestens 48 px, Fernlesbarkeit, wenige gleichzeitig sichtbare Inhalte |
| Instagram/Facebook | 1080 × 1350 Feed bevorzugt; 1080 × 1920 Story/Reel; 1080 × 1080 optional; ein Titel, klare Metadaten, Originalfoto, Logo, www.ntc93.de |
| WhatsApp | 1080 × 1350 oder 1080 × 1920; kurz, Datum/Ort/CTA sofort erfassbar, keine winzige Schrift |
| Turnierplakat | A4/A3, 300 dpi bei Rasterbildern, 3 mm Beschnitt nur nach Druckvorgabe; Turniername, Datum, Ort, Anmeldung/QR und Partnerhierarchie |
| Veranstaltungshinweise | Titel, Datum, Uhrzeit, Ort, Anmeldung; einheitliche Datumsdarstellung |
| Vereinsinformationen | A4, klare H1/H2, strukturierte Absätze, aktuelle Quelle/Stand, lesbare Tabellen |
| Sponsorendarstellungen | Neutraler Logogrund, gleiche Feldgeometrie je Stufe, vertragliche Sichtbarkeit erhalten |
| Präsentationen | 16:9, Titel 36–48 pt, Fließtext ab ca. 24 pt, maximal eine Kernaussage je Folie |
| Werbevideos | 9:16 Social / 16:9 Display, kurze Texteinblendungen, Untertitel, echte Vereinsmedien, ruhige Übergänge, Originalmarken |

Bei 1080px Social-Grafiken sind ca. 64 px Sicherheitsabstand zu den Seiten ein Startwert; Stories/Reels zusätzlich oben/unten UI-Freiraum einplanen und in der Ziel-App prüfen. Größen sind Startwerte, keine Verpflichtung zu identischen Layouts.

## Gemeinsame Inhalte und Technik

Website und ClubDisplay verwenden die bestehenden CMS-/ClubDisplay-Feeds, nuLiga und Platzstatusdaten als jeweilige autoritative Quellen; keine manuell auseinanderlaufenden Ergebnislisten. Einheitliche Bezeichnungen, deutscher Datumsstil, lokale Zeit Europe/Berlin. Abweichungen zwischen Medien nur aufgrund des Einsatzzwecks. An Schnittstellen und Datenformaten wird für Designänderungen nichts geändert.

## Freigabe und Qualität

Vor Veröffentlichung: Desktop (1280/1440), Tablet (768), Smartphone (390), Tastatur, Kontraste, Zoom, reduzierte Bewegung, längere Texte, Tabellen, Logo- und Bildproportionen prüfen. Buchung, Navigation, Datenfeeds, Matchcenter, Kalender, CMS und externe Links als Regressionen beachten. Keine neuen Fonts, Tracker oder unnötigen Medien laden. Originaldateien und bestehende URLs erhalten. CSS-Assets über Content-Hash versionieren. Bis zur ausdrücklichen Live-Freigabe ausschließlich neu.ntc93.de verwenden. Der Designleitfaden gilt als Sollstandard für künftige Materialien; bestehende ClubDisplay-/Social-Vorlagen separat nachziehen und dort visuell prüfen.
