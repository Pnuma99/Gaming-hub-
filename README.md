# Gaming Hub

Eine persönliche Gaming-Bibliothek mit lokaler Speicherung, Wunschliste, Entdecken, Gaming-News, Angeboten und optionaler Online-Community.

- Alte Bibliotheksdaten bleiben unter `mein-gaming-hub-v1` im Browser; Backup exportieren/importieren.
- Empfehlungen nutzen einen redaktionellen Startkatalog, Spielgenres, Stunden, Plattform und Bewertung. Es gibt keine automatische Vollabdeckung aller Spiele.
- News und Angebote: öffentliche GameStar-, GamePro- und Eurogamer.de-RSS-Feeds, CheapShark (PC, USD), GamerPower (Gratisaktionen). Die öffentliche Daten-Datei enthält keine privaten Bibliotheken. Für Switch, PlayStation, Xbox und Steam gibt es pro Wunschspiel einen Link zum Preisvergleich; automatische EUR-Preisalarme benötigen eine zusätzliche Datenquelle.
- Online-Mitspieler: separates Supabase-Projekt, Auth mit E-Mail/Passwort, freiwilliges sichtbares Spielerprofil, Gesuche, lokale Ausblendung, Meldungen. Supabase Row-Level Security schützt Profil- und Gesuchänderungen.
- Die Site URL und zulässige Redirect-URL für Supabase Auth müssen auf `https://pnuma99.github.io/Gaming-hub-/` gesetzt sein. Für öffentliche Registrierungen kann ein eigener SMTP-Maildienst erforderlich sein. Es werden keine Service-Role-Schlüssel im Frontend verwendet.
- Keine automatische Moderation und kein In-App-Chat. Gesuche werden 30 Tage angezeigt.
- `supabase/schema.sql`: Social-Schema (bereits auf dem verbundenen Projekt angewendet).
- `scripts/refresh-feeds.py`: Aggregation öffentlicher Feeds. Die geplante Github-Actions-Aktualisierung läuft alle drei Stunden, sofern sie aktiviert ist.


## V0.1 – Gaming-Galerien

- Fortschritt (optional, 0–100 %), Besitzart, Wunschpriorität sowie vorbereitete Provider-Felder. Alte lokale Daten werden weiterhin gelesen.
- Neue Navigation **Galerien**: eigene Bibliothek als Profil, öffentliche Sammlungen suchen, gemeinsame Spiele erkennen und Galerie-Link kopieren.
- Mit deinem bestehenden Konto optional ein **privates** Cloud-Backup erstellen, laden und entfernen. Laden ersetzt die lokale Sammlung erst nach Bestätigung. Sicherungslimits: max. 1.500 Spiele / 8 MiB.
- Öffentliche Galerie wird ausschließlich per ausdrücklicher Veröffentlichung aktualisiert. Der Link funktioniert auch ohne Anmeldung. Wunschliste und Spielzeit/Fortschritt sind separat auswählbar. Keine privaten Notizen, Kaufdaten, extern hochgeladenen Cover oder E-Mail werden vom Frontend veröffentlicht.
- Für PC-Wünsche ist ggf. ein Link zum Steam-Shop verfügbar; keine integrierte Geschenkabwicklung, keine Zahlungsdaten.
- SQL-Migration: `supabase/gallery-v01.sql`. Private Backups sind RLS-geschützt; veröffentlichte Galerien sind öffentlich lesbar, nur durch den Eigentümer änderbar.
- Steam-, PlayStation-, Xbox- und Nintendo-Importe sind noch nicht aktiv. Die Oberfläche zeigt den Planungsstand ehrlich an.
- Öffentliche Anmeldung: Supabase-E-Mail-Bestätigung und SMTP-Konfiguration ggf. noch einzurichten.

## V0.2.0 – Gaming Hub Dashboard & Community
- Neuer Bereich Übersicht mit Weiterspielen, Favoriten, zuletzt hinzugefügten Spielen und Schnellzugriffen; modernisierte, responsive Bibliothek.
- Private Favoriten, Erfolge (manuell), Abschlussdatum, Bewertungsrangliste, Backlog und Statistik. Jahresstunden werden ausschließlich aus ausdrücklich addierten Stunden ab V0.2 ermittelt; alte Gesamtstunden und Importwerte werden nicht auf Jahre verteilt. Die Historie enthält maximal 365 Einträge pro Spiel.
- Import für Steam, PlayStation, Xbox und Nintendo: CSV/JSON oder Einfügen; Auswahl/Vorschau, IDs und Titel/Plattform-Abgleich, bestehende Notizen/Bewertungen bleiben erhalten. Aktualisierung vorhandener Spielzeiten ist optional. Der Import ist lokal und begrenzt auf 1.500 Spiele. Beispiel: `title;hours;externalId` als Kopfzeile, Stunden dezimal. Steam unterstützt auch `response.games` aus dem GetOwnedGames-Format. Konsolenimport ist **keine** Kontoverbindung.
- Steam-Abruf: Authentifizierte Benutzer können sichtbare Steam-Bibliotheken per SteamID64 mit `steam-library` abrufen und in einer Vorschau importieren. Betreiber muss im Supabase-Projekt ein eigenes Secret `STEAM_WEB_API_KEY` einrichten. Kein Key im Frontend oder Repository, kein Steam-Passwort, kein Steam-Login/Ownership-Nachweis; bei privaten Spieldetails sind keine Daten abrufbar. Abruf ist manuell, nicht periodisch. PlayStation, Xbox, Nintendo haben derzeit keinen integrierten automatischen Abruf.
- Freundschaftsanfragen (annehmen/ablehnen/entfernen), explizit geteilte Aktivitäten für akzeptierte Freunde sowie öffentliche Gruppen und Mitgliedschaften für angemeldete Hub-Nutzer. Gruppenleiter können Gruppen oder Mitglieder entfernen. Öffentliche Galerien und gemeinsame Spiele bleiben erhalten. Kein Chat, keine integrierte automatische Moderation.
- Migration `supabase/network-v02.sql`; RLS, restriktive Grants, keine neuen öffentlichen Kundendaten. Edge Function `supabase/functions/steam-library/index.ts` benötigt gültige Hub-Authentifizierung und ein serverseitiges Secret; serverseitiger Rate Limiter von 60 s pro Konto.
- Tests: `node --test tests/gallery-unit.test.cjs tests/next-unit.test.cjs`; Browserregression mit lokalem HTTP-Server und `node tests/gallery.test.cjs` (Playwright/Chromium erforderlich).

## V0.2.1 – Nintendo-Spielaktivität
- Direkter Einstieg: `?import=nintendo`. Nintendo Store-App: Nutzerseite → Spielaktivitäten → Alle Aktivitäten, nach Konsole filtern und Gesamtspielzeit anzeigen. Screenshot oder per iOS Live Text kopierte Titel und Gesamtspielzeiten importieren.
- Lokal laufende, optionale Texterkennung für bis zu 5 PNG/JPG/WebP-Screenshots. Die isolierte OCR-Seite lädt fest versionierte Tesseract.js-/Core-Dateien und Deutsch-/Englisch-Sprachmodelle; die Bilder gehen nicht an den Hub-Server. Falls OCR auf einem Gerät nicht funktioniert, kopierten Text einfügen. Erkennung kann Fehler machen, daher sind Titel/Plattform/Stunden/Genauigkeit vor dem Import editierbar und müssen bestätigt werden.
- Doppelte Einträge aus sich überschneidenden Screenshots werden nicht addiert. Mindestwerte senken vorhandene höhere Spielzeit nicht. Unbekannte Werte werden als unbekannt markiert; Anzeige auf 0,1 Stunden gerundet. Importierte Aktivität beweist keinen Besitz; der Nutzer bestätigt den Bibliothekseintrag.
- Kein Nintendo-OAuth, keine Nintendo-Session-Tokens und keine Hintergrundsynchronisierung: öffentlich dokumentierte Nintendo-Schnittstelle für Drittanbieter-Play-Activity nicht gefunden. Keine Datenbankmigration. Test: `node --test tests/gallery-unit.test.cjs tests/next-unit.test.cjs tests/nintendo-unit.test.cjs`.
