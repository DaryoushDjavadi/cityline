> **Achtung, alter Stand:** Dieser Bericht beschreibt **Version 0.208.0** (Commit `4448799`), getestet am 26.12.2026 bis 10:17 UTC. Aktuell ist inzwischen mindestens **0.209.1**. Einige Punkte sind also vielleicht schon erledigt. Laut Changelog wurde der Pitbike-Bau (Punkt 2) in 0.208.1 und 0.209.1 repariert und der Wildtier-Hinweis in 0.209.1 überarbeitet. Beides habe ich nicht nachgespielt. Zeilennummern passen nicht mehr. Bitte jeden Punkt zuerst am aktuellen Code prüfen.

# Cityline: Spielbericht zu Version 0.208.0 (alter Stand)

Stand: 26.12.2026, 10:17 UTC, vierte Fassung. Getestet auf cityline.onrender.com, Stadt „Claudehausen“, zuerst allein, dann mit zwei Spielern in getrennten Browserprofilen. Ergebnis: alle Aufträge und Parkziele erledigt, Rang „Großstadt“, 756 Einwohner.

Vier Versionen gesehen: `index-wJThlaTo.js`, `index-DEg5Kbqk.js`, `index-DCHxoJbm.js` und zuletzt `index-CqrVgVxu.js` (Dateidatum 03:44:28 UTC). Automatisiertes Chromium ohne Grafikkarte, mit zwei Fenstern nur etwa 3 Bilder pro Sekunde. Verzögerungen unter 10 Sekunden sind deshalb nicht aussagekräftig.

Für Punkt 1 und 2 habe ich zusätzlich den Quellcode im Repository gelesen (Commit `4448799`), sonst nur den Spielcode im Browser. „Beobachtet“ heißt: selbst erlebt. „Vermutet“ heißt: bitte im Code prüfen.

## Schon behoben, danke

- **Reiter „Fahrgeschäfte“:** Der Absturz `reading 'blurb'` ist weg. Alle drei Unterreiter öffnen sich ohne Fehler, geprüft in `index-CqrVgVxu.js`.
- **Auswahl der Pitbike-Strecken:** Der Absturz `reading 'name'` ist weg. Bauen geht aber noch nicht, siehe Punkt 2.

## Zuerst beheben

### 1. Städte verschwinden vom Server
- **Priorität:** kritisch, weil Spieler Fortschritt verlieren.
- **Beobachtet, erstes Mal:** Gegen 01:22 UTC sprang Claudehausen von 14 auf 13 erledigte Aufträge zurück, eine fertige Brücke war weg. Die fremde Stadt „Rockefeller“ (384 Einwohner, rund 2,6 Mio. €) stand um 01:13:36 UTC noch in `/api/rooms`, danach nicht mehr. Ich habe sie nie geöffnet.
- **Passt zeitlich:** Die Version `index-DEg5Kbqk.js` hat das Dateidatum 01:21:27 UTC.
- **Beobachtet, zweites Mal:** Claudehausen war um 01:36 UTC gespeichert und um 01:59 UTC komplett aus `/api/rooms` verschwunden. „teststadt“ mit Stand vom 3. November blieb beide Male erhalten.
- **Beobachtet, drittes Mal:** Um 02:13 UTC gespeichert, um 10:10 UTC wieder weg. Dazwischen liegt die Version von 03:44 UTC.
- **„Rockefeller“ ist wieder da:** Um 10:11 UTC war die Stadt mit einem Spieler online und wieder auf dem Server. Vermutlich hat dessen Browser sie hochgeladen.
- **Zurück kam Claudehausen nur,** weil mein Browser eine lokale Kopie hatte und sie beim Öffnen wieder hochgeladen hat. Wer von einem anderen Gerät spielt, hätte sie verloren.
- **Im Code geprüft:** `server/src/persist.ts` speichert richtig nach `DATA_DIR`, und `render.yaml` sieht dafür eine dauerhafte Festplatte unter `/var/data` vor. „teststadt“ liegt in `server/seed/rooms` und wird beim Start in einen leeren Ordner kopiert. Das Muster passt also zu einem Speicherordner, der nach einem Neustart leer ist.
- **Vermutet:** Beim laufenden Render-Dienst fehlt die Festplatte oder `DATA_DIR`. Render übernimmt `render.yaml` nur, wenn der Dienst als Blueprint verwaltet wird.
- **Lösung, nur im Render-Dashboard möglich:** Prüfen, ob am Dienst eine Festplatte unter `/var/data` hängt und `DATA_DIR=/var/data/rooms` gesetzt ist. Das muss der Besitzer des Render-Kontos machen.
- **Lösung im Code:** Beim Start den Speicherordner und die Zahl der gefundenen Städte ins Log schreiben und deutlich warnen, wenn `DATA_DIR` in Produktion fehlt. Bei SIGTERM alle offenen Städte speichern, dafür gibt es im Server noch keinen Code.
- **Fertig, wenn:** Nach einem Deploy alle Städte noch da sind und höchstens wenige Sekunden fehlen.

### 2. Pitbike-Strecken lassen sich noch nicht bauen

Getestet am 26.12.2026 um 10:14 UTC auf cityline.onrender.com (Release 0.208.0). Betroffen: „Pitbike-Strecke“ (selbst bauen), „Mini-Supercross“, „Freestyle-Track“ und „Whip-Arena“. Die Vorschau stürzt auch bei „Wasser-Rafting“ (selbst bauen) ab. Die übrigen 26 Bau-Werkzeuge im Park zeigen ihre Vorschau ohne Fehler.

Alle Stellen liegen in `client/src/ui/parkView.ts`, Zeilennummern vom Commit `4448799`. Die Ursachen sind im Quellcode gelesen, die Lösung ist noch nicht ausprobiert.

#### Ursache A: Die Pitbike-Vorschau steht in der falschen Funktion

- **Stelle:** Zeile 1896 bis 1920, am Anfang von `click()`. Die beiden Blöcke für `pitbike` und `pbHoverBp` zeichnen dort die Vorschau und enden mit `return`.
- **Folge 1:** `previewInner()` (ab Zeile 2457) kennt `pitbike`, `pb:` und `rafting` nicht. Sie landen im allgemeinen Fall am Ende, der ein Deko-Modell sucht. Meldung beim Bewegen der Maus: `IK[i] is not a function` (Name vom Build verkürzt).
- **Folge 2:** Solange die Maus über einem Feld steht, kommt `click()` nie bis zu `pbstart` (Zeile 1954) und `pbblueprint` (Zeile 1963).
- **Lösung:** Beide Blöcke aus `click()` entfernen und nach `previewInner()` verschieben, hinter die Prüfung `if (!grid || !tool)`. `scene.pitbikes.setGhost([], false)` muss in `previewInner()` laufen, sobald ein anderes oder kein Werkzeug aktiv ist oder kein Feld unter der Maus liegt. `rafting` dort wie `coaster` behandeln (`setStationGhost`). Die Bedingung `tool !== "coaster"` in Zeile 2485 ebenfalls um `rafting` ergänzen.

#### Ursache B: Der Klick wird wie ein Weg behandelt

- **Stelle:** `buildDrag` in Zeile 1773 und dieselbe Liste als `stroke` in `walkAct` (ab Zeile 3279). `pitbike` und `pb:` fehlen in beiden Ausnahmelisten.
- **Folge:** Beim Loslassen läuft `commitDrag()` (Zeile 2102) und schickt `pbuild` mit `pitbike`. Dafür gibt es keinen Preis. Meldung: `Cannot read properties of undefined (reading 'cost')`.
- **Lösung:** `pitbike` und `pbBpOf(tool)` in beide Listen aufnehmen, am besten über eine gemeinsame Funktion. In `commitDrag()` zusätzlich `rafting`, `pitbike` und `pb:` am Anfang abfangen.

**A und B müssen zusammen behoben werden.** Nur mit B bleibt der Klick in der Vorschau in `click()` hängen.

#### Fertig, wenn

1. Jedes Bau-Werkzeug im Park ausgewählt und über die Wiese bewegt werden kann, ohne Konsolenfehler.
2. Ein Klick mit „Mini-Supercross“ genau einen Befehl `pbblueprint` schickt, 3.000 € abzieht und die Strecke anzeigt.
3. Ein Klick mit „Pitbike-Strecke“ genau einen Befehl `pbstart` schickt und der Strecken-Editor aufgeht.
4. Beides auch in „Zu Fuß“ geht.
5. Beim Wechsel auf ein anderes Werkzeug keine Pitbike-Vorschau stehen bleibt.

### 3. Alte und neue Version spielen zusammen in einer Stadt
- **Beobachtet:** Nach einem Update mitten im Spiel lief Spieler 1 mit `index-DEg5Kbqk.js`, Spieler 2 mit `index-DCHxoJbm.js`. Keiner bekam einen Hinweis.
- **Risiko:** Neue Gebäude oder Regeln kennt die alte Version nicht.
- **Lösung:** Beim Verbinden die Version mitschicken und bei Unterschied „Neue Version, bitte neu laden“ anzeigen.

## Koop-Test mit zwei Spielern

| Test | Ergebnis |
|---|---|
| Beitreten über „Jetzt online“ | klappt, beide sehen „2/4 verbunden“ |
| Mitspieler auf der Karte | klappt, mit Name, Mauszeiger und Tätigkeit |
| Bauvorschau des anderen | klappt live |
| Straße, Häuser und Kasse | klappt, bei beiden gleich |
| Gemeinsam im Park bauen | klappt |
| Ereignis mit Entscheidung | klappt, wer zuerst klickt, entscheidet für beide |
| Chat | klappt, Verlauf bleibt nach Neuladen, HTML wird sicher als Text angezeigt |
| Verbindungsabbruch | klappt, verbindet sich selbst neu, nichts verloren |
| Beide bauen gleichzeitig auf ein Feld | unklar, siehe unten |

- **Gleichzeitig bauen:** Im ersten Versuch meldete das Spiel **beiden** Erfolg samt Rückzahlung (320 € und 314 €), es stand aber nur ein Haus. Im zweiten Versuch kam richtig „Diese Felder belegt gerade der andere Spieler.“ Ob beim ersten Mal doppelt bezahlt wurde, konnte ich nicht nachweisen. Bitte auf dem Server prüfen, dass Prüfen und Bauen eines Felds in einem Schritt passieren.
- **Verdeckte Knöpfe:** Die Karte des Mitspielers liegt oben rechts über „Chat“ und „Verlassen“. Klicken geht, man sieht die Knöpfe aber nicht.
- **Verbindungsabbrüche:** Je Spieler einmal beobachtet. Mögliche Gründe sind meine langsamen Fenster oder der Neustart beim Update.
- **Achterbahnwagen:** Fahren bei jedem Spieler an anderer Stelle. Nur ein Schönheitsfehler.

## Danach

### 4. Achterbahn-Werte aktualisieren sich nicht
- **Beobachtet:** Drei Blumenbeete neben der offenen Bahn änderten nichts, der Nervenkitzel blieb bei 4,9. Erst „Testfahrt“ und wieder „Offen“ ergab 5,2 und erfüllte das Ziel.
- **Ursache:** `cstate` berechnet die Werte nur bei „test“ oder wenn noch keine vorhanden sind.
- **Lösung:** Beim Öffnen und nach Deko-Änderungen in der Nähe neu berechnen. Im Bahn-Fenster erklären, dass Bäume und Blumen den Nervenkitzel erhöhen.

### 5. Entwickler-Knöpfe sind für alle sichtbar
- **Beobachtet:** In den Einstellungen steht „Dev-Menü öffnen“. Oben im Park sitzt ein roter Warnknopf „Streit testen“ (`data-act="test-brawl"`). Auch „Dev“-Knöpfe sind sichtbar. Ich habe sie nicht benutzt.
- **Lösung:** Nur in der Entwicklungsversion anzeigen und die Befehle auch auf dem Server sperren.

### 6. „Löschen“ steht auch bei fremden Städten
- **Beobachtet:** Die Städteliste zeigt den Knopf bei Städten, die mir nicht gehören.
- **Lösung:** Auf dem Server prüfen, ob die Person die Stadt besitzt, und den Knopf sonst ausblenden.

### 7. Stahl ohne Erz
- **Beobachtet:** Der „Stahl-Transport“ der Spedition hob Stahl von 40 auf 160, obwohl das Bergwerk 0 Erz und keine Ader hatte.
- **Lösung:** Entscheiden, ob das gewollt ist. Wenn nicht, Transport an Erz oder Lager koppeln.

### 8. Personalfenster zeigt alte Zahlen
- **Beobachtet:** Nach vier eingestellten Fahrern stand weiter 0/4 da, erst nach erneutem Öffnen 4/4.
- **Lösung:** Das Fenster nach jeder Einstellung neu zeichnen.

### 9. Rathaus zählt andere Einwohner
- **Beobachtet:** Das Rathaus zeigte „100 (38 Familien)“, die Stadt hatte gleichzeitig 384 Einwohner.
- **Lösung:** Gleiche Quelle nutzen oder erklären, dass nur eine Auswahl gezeigt wird.

## Bedienung und Feinschliff

- **Heißluftballon:** Fängt Bauklicks ab und wirft einen in die Ballonansicht, zweimal passiert. Bei aktivem Bauwerkzeug nicht anklickbar machen.
- **Esc im Park:** Ohne aktives Werkzeug landet man sofort in der Stadt. Besser erst ein Menü öffnen oder nachfragen.
- **Braunbär-Meldung:** „Wildes Tier in der Nähe der Häuser!“ kommt ständig, auch im Park und mitten in der Achterbahnfahrt über der Punkteanzeige. Einmal pro Tier reicht.
- **Beschriftung:** Achterbahnen haben „Offen“, Karussell und Riesenrad „Geöffnet“. Ein Wort für beides nehmen.
- **Personal-Karten im Park:** Die Texte der Ausschreibungen laufen aus den Karten und überlappen sich.
- **Bauen bestätigen:** Gebäude brauchen einen Extra-Klick auf „Bauen“, Straßen nicht. Einheitlich machen oder erklären.
- **Städteliste:** Wird ständig neu aufgebaut, meine automatischen Klicks gingen dabei verloren. Nur Änderungen aktualisieren.
- **Profil:** Liegt nur im Browser. Ein Übertragungscode würde den Gerätewechsel ermöglichen.
- **Tiere:** Laufen in den Gehegen ineinander.
- **Bitte nachprüfen:** Ein Haus nahe der Schule zeigte „Schule fehlt“. Das Bergwerk zeigte nach dem Nord-Stollen „0 entdeckt“, vielleicht bin ich nicht weit genug hineingelaufen.

## Das unbedingt behalten

- Der Park bei Nacht mit Lichterketten.
- Mitfahren in der eigenen Achterbahn mit „Hände hoch!“.
- Tiere mit Namen und das Beobachten der Gehege.
- Gäste-Gedanken: Sie sagen genau, was fehlt. Nach Mülleimern, Bänken und mehr Ständen stieg die Stimmung von 52 auf 88 %.
- Achterbahnen legen ihre Warteschlange selbst an.

## Reihenfolge

1. Festplatte in Render prüfen (1), möglichst vor dem nächsten Deploy, weil Städte sonst wieder verschwinden können.
2. Pitbike-Vorschau und Klick (2), danach Versionshinweis (3).
3. Gleichzeitiges Bauen auf dem Server absichern.
4. Dev-Knöpfe und Löschrechte (5 und 6).
5. Der Rest.

## Hinweis zum Test

Punkt 4 bis 8 und der Feinschliff stammen aus der ersten Runde mit der ältesten Version. Ich habe sie in der neuen nicht alle nachgeprüft; Braunbär-Meldung, „Streit testen“ und Dev-Knopf sind noch da. Für den inzwischen behobenen Absturz hatte ich in der ersten Runde nur in meinem Browser einen Knopf umgeleitet. Alle Bauten wurden normal bezahlt, Dev-Menü und Cheats habe ich nicht benutzt.
