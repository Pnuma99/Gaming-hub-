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
