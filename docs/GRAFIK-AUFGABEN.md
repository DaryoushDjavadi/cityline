# Grafik-Aufgaben aus den Trailer-Screenshots (26.12.2026)

Ziel: Nichts soll mehr wie ein Platzhalter aussehen. Stil bleibt Low-Poly mit leichtem Pixel-Look.
Reihenfolge = Priorität. Jede Aufgabe einzeln bauen, im Spiel ansehen, Vorher/Nachher-Bild in den PR.

## 1. Surfen (`client/src/render/surfWaves.ts`, `walk/surfRide.ts`)
- [x] Eckige Schaum-Partikel rund und weich (`render/softDot.ts`) – noch im Spiel prüfen.
- [ ] Gischt: unterschiedliche Größen/Deckkraft, mehr kleine Tropfen, Sprühfahne an der Lippe statt Klumpen.
- [ ] Brechende Lippe wirkt wie eine glatte beige Wurst: kühleres Weiß, ausgefranste Kante, Löcher/Streifen im Schaum, sichtbare Röhre (`crossBarrelProfile`, Wellen-Shader).
- [ ] Wellenflanke: Strömungslinien entlang der Wand, heller Saum oben, keine harten Dreiecke im Schaum.
- [ ] Brettspur und Schaumteppich hinter der Welle.
- [ ] Surfer: richtige Surf-Haltung (Knie gebeugt, Arme zur Balance), Neopren/Boardshorts statt Alltagsfigur.

## 2. Meer und Boote (`render/seaLayer.ts`, `walk/wakeboardRide.ts`, `render/models.ts`)
- [ ] Offenes Meer ist eine leere blaue Fläche: kleine Dünung, Glitzern, Schaumkronen.
- [ ] Harter Horizontrand: in den Himmel ausblenden (Dunst).
- [ ] Kielwasser ist ein weißes Band mit geraden Kanten: ausfransen, nach hinten auflösen (`buildWakeGeometry`).
- [ ] Zugboot ist ein Kasten: Rumpfform, Windschutzscheibe, Reling, Motor, Fahrer sichtbar.

## 3. Berg und Skigebiet (`render/skiResortLayer.ts`)
- [ ] Berg ist grau und glatt: weißer Schnee mit blauen Schatten, Felskanten, Schneekante zur Wiese, Pistenspuren.
- [ ] Liftstützen und Sessel sind schwarze Stangen/Kästen: Stahlgrau, Rollenbatterien, Sitze mit Bügel, Talstation mit Dach.
- [ ] Pistenmarkierungen, Fangnetze, Hütte, mehr verschneite Bäume.

## 4. Stadt (`render/cityFleet.ts`, `CityRenderer.ts`)
- [ ] Krankenwagen und Bus: Pixel-Rauschen wirkt wie Dreck/Fehler. Ruhigere Textur, Scheiben, Spiegel, Stoßstangen, runde Räder.
- [ ] Straßen sind leer und flach: Gullys, Zebrastreifen, Bordsteine, Laternen, Bänke, Mülleimer, Fußgänger.
- [ ] Gras neben der Straße ist neongrün: an die Wiesenfarbe der Insel angleichen.

## 5. Freizeitpark (`render/parkScene.ts`, `coasterLayer.ts`)
- [ ] Parkboden ist eine gleichmäßig gesprenkelte Fläche: Plätze, gepflasterte Wege, Beete, Zäune, Themenbereiche.
- [ ] Parkrand/Umgebung: Wald, Parkplatz, Eingangstor statt nackter Scheibe.
- [ ] Wildwasserbahn: Stützen bis zum Boden, Wasserbecken mit Spritzfontäne, Boot mit Details.

## 6. Himmel und Gesamtbild (`render/look.ts`)
- [ ] Wolken sind Stapel halbtransparenter Kugeln mit sichtbaren Kanten: eine geschlossene Form (`buildDioramaCloudGeometry`).
- [ ] Wolken-Anflug ist fast komplett weiß: früher aufklaren, Insel sichtbar lassen.
- [ ] Weiche Kontaktschatten unter Fahrzeugen, Figuren und Bäumen.

## Außerdem prüfen
- [ ] In einem Test-Browser blieb die Live-Seite über eine Minute auf „Server wacht kurz auf“ hängen (`ui/splash.ts`). Ursache unbekannt.
