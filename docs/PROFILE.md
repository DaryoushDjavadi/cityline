# Profile und Städte auf jedem Gerät

- Jedes Profil hat einen persönlichen Code (12 Zeichen, `shared/src/cloudCode.ts`). Er entsteht im Browser. Der Server speichert nur seine Prüfsumme.
- Der Server (`server/src/profiles.ts`) hält unter `DATA_DIR/profiles` je Profil eine Übersicht und je Stadt eine Datei. Auf Cloudflare liegen beide in der Datenbank der Durable Object.
- Der Browser (`client/src/game/cloudProfile.ts`) behält seine eigene Kopie und gleicht ab: beim Öffnen des Profils, nach jedem Speichern (höchstens einmal pro Minute und Stadt) und beim Verlassen.
- Haben sich beide Seiten geändert: Bei einer Koop-Stadt gilt der neuere Stand. Sonst bleibt der eigene als zweite Stadt „… (dieses Gerät)“ erhalten.
- Zurzeit ist alles offen (`OPEN_PROFILES` in `shared/src/cloudCode.ts`): „Wer spielt?“ zeigt alle Profile (`GET /api/profiles`), die Städteliste alle Städte. Niemand gibt einen Code ein. Städte, die nur auf einem Gerät liegen, lädt das Spiel in der Lobby von selbst hoch.
- **Später schließen:** `OPEN_PROFILES = false`. Dann ist die Liste leer und der Server nimmt nur noch den persönlichen Code an, den das Gerät kennt, auf dem das Profil entstand. Für andere Geräte braucht es dann wieder eine Anmeldung.
- Ein gelöschtes Profil wird auf dem Server nur ausgeblendet (`hidden`), nichts geht verloren.
- Test: `npx tsx scripts/profile-cloud-tests.mts`
