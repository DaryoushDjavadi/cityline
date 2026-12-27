# Profile und Städte auf jedem Gerät

- Jedes Profil hat einen persönlichen Code (12 Zeichen, `shared/src/cloudCode.ts`). Er entsteht im Browser. Der Server speichert nur seine Prüfsumme.
- Der Server (`server/src/profiles.ts`) hält unter `DATA_DIR/profiles` je Profil eine Übersicht und je Stadt eine Datei. Auf Cloudflare liegen beide in der Datenbank der Durable Object.
- Der Browser (`client/src/game/cloudProfile.ts`) behält seine eigene Kopie und gleicht ab: beim Öffnen des Profils, nach jedem Speichern (höchstens einmal pro Minute und Stadt) und beim Verlassen.
- Haben sich beide Seiten geändert: Bei einer Koop-Stadt gilt der neuere Stand. Sonst bleibt der eigene als zweite Stadt „… (dieses Gerät)“ erhalten.
- Einladung aufs andere Gerät: Code eintippen oder Link `/#profil=CODE`.
- Test: `npx tsx scripts/profile-cloud-tests.mts`
