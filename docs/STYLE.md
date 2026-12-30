# Stil „Modellbau“

Cityline sieht aus wie eine liebevoll gebaute Modellstadt in warmer Nachmittagssonne: kantig, bunt, voller kleiner Details. Diese Regeln gelten für alles Neue und für alles, was überarbeitet wird.

## 1. Farben
Eine Farbfamilie für alles. Neue Farben kommen aus `STYLE` und `WALL_PAINTS` in `client/src/render/modelStyle.ts`.

| Farbe | Wert | Wofür |
|---|---|---|
| Ziegelrot | `#d9482c` | starke Fassaden, Markisen, Bahn, wichtigste Knöpfe |
| Dachorange | `#e8652d` | Ziegeldächer |
| Sonnengelb / Ocker | `#f5b83a` / `#f0a83c` | Akzente, Taxis, Schilder |
| Creme / Weiß | `#f6ebd9` / `#faf6ee` | Wände, Fensterrahmen, Geländer |
| Pflaume | `#5b4c58` | dunkle Dächer, Asphalt (`#645d6e`), statt Schwarz oder Blaugrau |
| Petrol | `#2f9c9c` | Fensterläden, Kupferdächer, Gegenfarbe zum Rot |
| Wiese | `#9fbf6b` | Boden im gemäßigten Klima |
| Laub / Nadel | `#5c9a42` / `#2f6a48` | Bäume |
| Weg / Gehsteig | `#e4d8c4` | Plätze, Bordsteine |

- Kein reines Schwarz, kein kaltes Grau. Dunkel heißt Pflaume, hell heißt Creme.
- Pro Gebäude eine Hauptfarbe, eine Nebenfarbe, Weiß für Kanten.
- Zustände (kein Strom, gesperrt) leicht entsättigen, nie abdunkeln, bis man nichts mehr erkennt.

## 2. Formen
- Wenige, klare Grundkörper mit sichtbaren Flächen. Felsen und Baumkronen haben harte Kanten (`facet`, `blob`), Wiesen bleiben weich.
- Dächer stehen über, haben Ziegelreihen und einen First. Flachdächer haben Rand, Kamin und Kleinkram.
- Jede Wand hat Fenster mit weißem Rahmen, Sprossen und Fensterbank. Rückseiten werden genauso gebaut wie die Front.
- Leicht überzeichnete Größen bei Türen, Schildern, Lampen und Pflanzen, damit man sie von oben erkennt.

## 3. Details
- Auf jedem Blick soll etwas zu entdecken sein: Blumenkasten, Markise, Wäscheleine, Fahrrad, Katze.
- Details erzählen, was das Gebäude ist. Keine Muster nur zum Füllen.
- Farben leicht streuen (Ziegel, Blätter), nie gleichmäßig fluten.

## 4. Licht
- Warme, eher tiefe Sonne, helles Himmelslicht, sichtbare weiche Schatten auf jeder Grafikstufe.
- Tonwerte „Neutral“ statt filmisch: Farben bleiben, wie sie in der Palette stehen.
- Etwa jedes fünfte Fenster ist auch am Tag warm beleuchtet, nachts fast alle.

## 5. Figuren
- Kantig wie die Stadt: große, klare Flächen (Achteck-Rumpf, Kopf aus wenigen Flächen, flache Schattierung), dazu ein weicher Farbverlauf nach unten. Keine runden Kugelköpfe, keine feinen Rillen oder Strähnen.
- Erwachsene Maße: kleiner Kopf, lange Beine. Schmal, normal und kräftig gemischt.
- Gesichter schlicht und freundlich: dunkle Augen mit einem Lichtpunkt, kurze Brauen, ein einfacher Mund. Keine weißen Augäpfel, Lider oder einzelnen Zähne, das wirkt unheimlich.
- Haare, Hüte und Kleidung sitzen als ganze Blöcke auf den Flächen des Körpers (`Profile`, `headShell` in `figureShapes.ts`).
- Kleidung aus der Palette, eine kräftige Farbe pro Figur.
- Gehen und Laufen kommen für alle aus `client/src/render/gait.ts`: Ferse zuerst, der stehende Fuß hält den Boden.

## 6. Schrift und Oberfläche
- Schilder und Überschriften in „CL Sign“ (Bungee), Text in „CL Text“.
- Karten und Tafeln creme mit dunkler Schrift, Leisten in Pflaume, Rot nur für die eine Hauptaktion, Gelb zum Hervorheben. Die Werte stehen als `--ls-…` in `client/src/leisten.css`.
- Oben bleibt die Sicht frei: nur Geld, Einwohner und Uhr stehen immer da. Alles andere kommt als Fähnchen, wenn es Aufmerksamkeit braucht, oder auf Tippen.
- Unten sind Gebäude Bausatz-Karten mit Bild, Name und Preis. Gesperrtes zeigt ein Schloss mit dem nötigen Rang.
- Die Kartenbilder stammen aus den Spielmodellen, auch die Tierfotos (`tier_…`) und Gehege-Teile (`moebel_…`). Nach Änderungen an Modellen neu erzeugen: `npx tsx scripts/karten-bilder.mts`, nur ein Teil mit `… karten-bilder.mts tier_`.
- Eine Meldung bringt ihre Lösung mit: Wo ein Problem steht, steht auch der Knopf dagegen.
- Beim Bauen gilt: Vorschau = Ergebnis (gleiche Höhe, Richtung und Neigung).
- Auf dem Handy: Finger-Ziele ab 44 px, Hauptknopf immer sichtbar, kein seitliches Scrollen.
- Zu jedem Update mit etwas Sichtbarem gehört eine Karte in `client/src/ui/newsList.ts`: ein Bild aus dem Spiel (960 × 540, `client/public/news`), ein kurzer Titel, ein Satz.
- Die Wasserröhre heißt „Tube“, hinter dem Boot heißt es „Wakeboarden“.

## 7. Leistung gehört zum Stil
- Gleiche Dinge werden als Instanzen gezeichnet, Farbvarianten macht der Shader (`aWindow = 2`: Wand mit eigenem Anstrich).
- Nichts wird pro Bild neu berechnet oder hochgeladen, was sich nicht geändert hat. Schatten werden nur bei Bewegung, neuem Sonnenstand oder Umbau neu gezeichnet.
- Kleine Zierflächen sind `plate` (4 Ecken), keine Quader.
