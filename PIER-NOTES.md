# Pier-Notizen (Stand 01. Jan 2027, 04:02)

- Lokal (Vite, 375x812 Touch, eigene Stadt GrokOpt2-Pier): Pier am Wellenstrand gebaut, sichtbar, nach Reload weiter da. "Nicht sichtbar" aus dem Playtest lokal NICHT reproduziert.
- Bestätigt: Pier kostete nichts. skateChangeCost() summiert nur SKATE_KINDS, Pier-Arten sind dort ausgeschlossen. Deshalb blieb das Geld bei 40.000 €. Behoben: PIER_KINDS zählen mit (Abriss gibt die Hälfte zurück).
- street-Befehl verwirft neue Teile, die streetProblem ablehnt, meldet aber ok. Der Client zeigte dann trotzdem "gebaut". Jetzt prüft er, ob alle Teile in progress.street angekommen sind, räumt Teilbauten ab und zeigt einen Fehler.
- Speichern: progress.street behält Pier-Teile (cleanStreetPieces kennt PIER_KINDS); lokal nach Reload vorhanden.
- Kartenbilder hunting_stand, butcher, dike, lightning_rod mit scripts/karten-bilder.mts erzeugt (Modellnamen huntingStand/lightningRod ergänzt).

## /api/players um 04:04
- Es läuft noch der Playtest-Daemon von 03:01 (`node daemon.mjs`, Port 18765) mit seinem Headless-Chromium (PID 744246). Die Sitzung ist also sehr wahrscheinlich noch offen und kein Geist nach einem toten Tab.
- Server: rooms.ts entfernt Spieler bei socket "disconnect". Ob ein Raum nach einem hart abgebrochenen Headless-Tab hängen bleibt, wurde nicht geprüft (nur Bericht, nichts geändert).

## Live-Retest 0.303.43 (01. Jan 2027, ca. 04:30–04:43)
- Live-Bundle enthält 0.303.43. Neue eigene Stadt GrokOpt2-Live-Pier (375x812 Touch).
- Pier gebaut: 62 m, „Bauen · 2.520 €“. Danach sichtbar (live16-after.png, live16-after2.png). Gespeichert: 5 Pier-Teile, funds 38.936 € (vorher 40.000 €, also abgezogen; Anzeige danach durch Einnahmen wieder gestiegen).
- Nach Reload weiter vorhanden (live17-pier.png, live20.png, weiterhin 5 Teile).
- Langer Druck auf den Pier öffnet das Rad mit „Pier · Deck 5,0 m“ (live17-wheel.png). „Zu Fuß“ startet auf dem Deck, Figur sichtbar, Ansicht klar, auch nachts (live18-zufuss.png, live19-start.png, live19-walk.png). Laufen auf dem Deck klappt.
- Caveman live noch NICHT geprüft: Der Knopf „Surfbrett unter den Arm“ wurde per Skript nicht ausgelöst (kein Bounding-Box-Treffer), der Caveman-Knopf blieb versteckt. Kein Absturz beobachtet, Seite blieb bedienbar.
- Hinweis: Die neue Stadt liegt in der Profilliste des Profils „Test“, weil beim Anlegen das aktive Profil nach dem Neuladen wieder „Test“ war. Inhalt anderer Städte wurde nicht geöffnet oder geändert.

## Zusätzlich für PR 2
- Handy: Der gelbe Hinweis „Zieh eine Straße über die Wiese, mindestens sechs Felder lang. / Straße legen“ schaut hinter der Pier-Bestätigungsleiste hervor (live15-preview.png).
- Die Pier-Leiste zeigt auf dem Handy den nur am PC gültigen Hinweis „R dreht“.
