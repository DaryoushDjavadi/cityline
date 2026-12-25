export interface PatchNote {
  version: string;
  at: string;
  title: string;
  items: string[];
}

export const CHANGELOG: PatchNote[] = [
  {
    version: "0.198.0",
    at: "25. Dez 2026, 19:36 Uhr",
    title: "Einheitlicher Baumodus, Gebäude-Drehen & 3D-Picking",
    items: [
      "Einheitlicher Baumodus (Stadt & Park): gemeinsame Vorschau- & Bestätigungsleiste (Vorschau antippen, Drehen, Bauen, Abbrechen); Straßen, Leitungen & Gelände bleiben direkt ziehbar",
      "Gebäude drehen im Inspector: 90°-Drehen-Button mit SVG-Icon für drehbare Gebäude in Stadt & Park (inkl. Save- & Koop-Sync)",
      "Über Leitungen bauen: Häuser, Zonen & Land-Gebäude lassen sich direkt auf Strom-/Wasserleitungen setzen, das Netz bleibt nahtlos verbunden",
      "Stadt-Baumenü aufgeräumt: 5 klare Kategorien (Stadt, Wirtschaft, Versorgung, Verkehr, Freizeit) für schnelles Finden auf iPhone & Desktop",
      "3D-Klick-Erkennung verbessert: echte Gebäude-3D-Boxen (nächster Treffer gewinnt) & höhenkorrektes Terrain-Picking statt flacher Bodenebene",
    ],
  },
  {
    version: "0.197.0",
    at: "25. Dez 2026, 19:08 Uhr",
    title: "Charakter-Editor, Profil-Level-Badges & Kampf-Kamera-Fix",
    items: [
      "Kampf-Kamera (iPhone & Desktop): Park-Ansichts-Offset im Kampf abgeschaltet und Framing zentriert – Gegner steht komplett mit Kopf, Oberkörper & Fäusten mittig im Bild",
      "Tourismuszentrum & Gebäude-Inspector: fertig ausgebildete Mitarbeiter verschwinden aus der Ausbildungsliste (kompakte Reserve-Zeile oben); langer Titel schneidet den 44-px-Schließen-Button nicht mehr ab und der Sticky-Header deckt sauber ab",
      "Modularer Low-Poly-Charakter-Editor: nach der Namenseingabe (und jederzeit im Profilmenü) mit 3D-Vorschau, Haut/Haaren/Kleidung/Extras, Zufalls-Button & Gesichts-Nahaufnahme als Profil-Icon",
      "Profil- & Stadt-Karten: gestufte Spieler-Level-Badges (Einsteiger bis Platin), prominenter „+ Neues Profil“-Button oben, einzeiliger Ticket-Header & farbige Stadt-Stats mit Icons",
    ],
  },
  {
    version: "0.196.0",
    at: "25. Dez 2026, 18:46 Uhr",
    title: "Live-Test-Feinschliff, feste Kartenvorschau & Monorail pausiert",
    items: [
      "Neue Karte erstellen: Kartenvorschau bleibt beim Scrollen der Slider (Meer, Seen, Flüsse, Wald) oben angepinnt – Änderungen sind sofort live sichtbar",
      "Monorail & Haltestelle: vorerst aus dem Baumenü und aktiven Spiel genommen (bestehende Spielstände laden weiterhin sauber)",
      "Touch- & Dock-Abschirmung (iPhone 11): Tipps am Bauhammer oder zwischen Dock-Buttons klicken nicht mehr auf Fahrzeuge dahinter durch; Dock-, Baubanner- & Schließen-Buttons auf mindestens 44 px vergrößert",
      "Nutzfahrzeug-Inspector: Lieferwagen, Kurier-Transporter & Shuttles erscheinen sauber als Nutzfahrzeug mit Standort statt als „Familie“",
    ],
  },
  {
    version: "0.195.0",
    at: "25. Dez 2026, 16:51 Uhr",
    title: "Stadt-Lebendigkeit, Produktionsketten & Langzeit-Balance",
    items: [
      "Nutz- & Lieferverkehr: Kurier-, Werk-, Erz-, Holz- und Hof-Transporter sowie Hafen-Shuttle & Flughafen-Taxi beleben aktive Viertel je nach Tageszeit (instanziert, ohne Extra-Draw-Calls)",
      "Abend- & Nacht-Wärme: Gewerbeviertel & Wahrzeichen strahlen zur Goldenen Stunde und nachts wärmer in Straßen & Plätze",
      "Wirtschaft & Ketten: neue Übersicht in „Deine Stadt“ mit Bilanz-Aufschlüsselung, Strom/Wasser/Nahrung/Holz/Stahl-Status, Synergien & Ausbau-Tipp sowie klarere Synergie- & Schmelz-Infos in Gebäude-Inspectors",
      "Langzeit-Balance: Gießerei steigert die Auto-Schmelze spürbar (+50 % Durchsatz für Achterbahn-Stahl); Erlebnispark bringt Hafen & Flughafen +45 € Park-Tourismus-Synergie",
    ],
  },
  {
    version: "0.194.0",
    at: "25. Dez 2026, 16:41 Uhr",
    title: "Erlebnispark-Tiefe & RCT3-Feinschliff",
    items: [
      "Parkwertung: Überblick mit Wertung, Sauberkeit, Stimmung & Gewinn sowie Top-Gäste-Gedanken mit Besucherzahl – Antippen zeigt den Ort",
      "Attraktions-Inspector: RCT3-Trio Nervenkitzel / Intensität / Übelkeit mit Einordnung, dazu Fahrgäste, Auslastung & Umsatz pro Tag",
      "Park-Leben: Gäste tragen nach dem Kauf Pommes oder Getränk in der Hand (eine Instanz-Zeichenrunde)",
      "Handy: Park-Kopfleiste, Bauleiste, Inspector & Feedback-Tafel mit Touch-Zielen ab 44 px",
    ],
  },
  {
    version: "0.193.0",
    at: "25. Dez 2026, 16:28 Uhr",
    title: "Performance-, Mobile- & Logik-Feinschliff",
    items: [
      "Performance & GPU-Hygiene: gecachte HUD-Updates in Mine, Tauchen & Flugzeug (keine unnötigen Frame-DOM-Writes), weniger Per-Frame-Allokationen & vollständiges Aufräumen von Boot- und Unterwasser-Meshes",
      "Mobile-Layout (iPhone 11): „Rückgängig“-Toast sauber über Werkzeugleiste & Baubanner positioniert, größere Touch-Flächen (≥ 44 px) für Upgrades, Tauch-Abbruch & Flächen-Aufschütten, Bauleisten in Spezialmodi ausgeblendet",
      "Edge-Cases: Fallschirm-Absprung während des Wolken-Übergangs räumt Wolken-Effekte sauber auf; Direkt-Tauchen bricht sauber ab, falls der Zielplatz während der Anfahrt aufgeschüttet wird",
    ],
  },
  {
    version: "0.192.0",
    at: "25. Dez 2026, 16:13 Uhr",
    title: "Begehbare Mine: Rumlaufen, Aufsprengen & Adern entdecken",
    items: [
      "Frei in der 3D-Mine rumlaufen: WASD/Pfeiltasten oder virtueller Touch-Joystick, 360°-Umschauen, flackernde Grubenlampe & Schritt-SFX",
      "8 aufsprengbare Stollen: Dynamit an brüchige Felswände setzen, Countdown („In Deckung!“) abwarten & neue Gänge samt fliegenden Felsbrocken freisprengen (erste Sprengung gratis)",
      "Erzadern erst entdecken: am Start hat die Mine noch keine Ader — sprenge Stollen auf und finde bis zu 3 Eisen-Adern (jede weitere steigert deinen Ertrag), Kohle, Kupfer, Gold & Kristall-Schätze",
      "Arbeiter & Mithelfen: Bergarbeiter schürfen automatisch an deinen entdeckten Adern; per Klick oder Leertaste hilfst du direkt mit",
    ],
  },
  {
    version: "0.191.0",
    at: "25. Dez 2026, 15:58 Uhr",
    title: "Flughafen-Overhaul, Wolken-Übergang & Flächen-Aufschütten",
    items: [
      "Flughafen-Overhaul (3×2): großzügige Start- und Landebahn, Taxiway, Vorfeld mit Stellplätzen, Terminal, Hangar & Tower — 100 % innerhalb der eigenen Felder ohne Straßen-Clipping (inkl. kompaktem 1×1-Fallback für ältere Spielstände)",
      "Freie Flugbahnen: KI- und Selbstflug-Flugzeuge rollen mittig auf der Runway an und steigen/landen steil genug über Nachbargebäude & Bäume hinweg",
      "Nahtloser Flug-Übergang: zwischen Stadt und Erlebnispark fliegst du jetzt weich durch eine helle 3D-Wolkenbank — Tempo, Kamera & Motorensound laufen ohne Schnitt weiter",
      "Gelände-Aufschütten: per Ziehen als ganze Rechteck-Fläche oder Linie mit Live-Vorschau & Gesamtkosten — und aufgeschüttete Ex-Wasserfelder bleiben jetzt immer sofort bebaubar",
      "Gesperrte Gebäude-Upgrades: Pool & Co. zeigen direkt am Button, was fehlt, und nennen beim Antippen den genauen Grund",
    ],
  },
  {
    version: "0.190.0",
    at: "25. Dez 2026, 15:37 Uhr",
    title: "Harpune, Direkt-Tauchen & Unterwasser-Feinschliff",
    items: [
      "Harpune & Fischen: neue 3D-Harpune mit Rückstoß & Gummibändern, fliegender Speer mit Seil & Blasenbahn, Ziel-Hilfe im Fadenkreuz, Fang-Popups & seltene große Fische",
      "Direkt-Tauchen: Rechtsklick (am Handy langes Tippen) auf Wasser fragt „Hier tauchen?“, schickt dein Forschungsboot mit animierter Route hin & taucht automatisch ab",
      "Meeresgrund-Funde: einsammelbare Truhen, Amphoren & Glocken blinken jetzt mit klarer Leucht-Kontur & Bodenring",
      "Unterwasser-Sichtweite: dichterer, tiefenabhängiger Nebel für stimmungsvolle Tiefsee-Atmosphäre",
      "Boot-Grafik: Z-Fighting und Flackern an Deck, Plane/Wimpel und Rumpf der Boote behoben",
    ],
  },
  {
    version: "0.189.0",
    at: "25. Dez 2026, 15:17 Uhr",
    title: "3D-Welt-Details & Erlebnispark-Atmosphäre",
    items: [
      "Industrie & Kraftwerke: qualitätsgestufte, farblich differenzierte Dampf- und Rauchfahnen über Kühltürmen, Bergwerken & Fabriken",
      "Flughafen: laufende Anflug-Blitzlichter (ALSF), farbige Bahn-/Endlichter bei Dämmerung & Nacht sowie beweglicher Windsack",
      "Küste & Hafen: blinkende Rot-/Grün-Nachtlichter auf Hafenbojen & sanft schaukelnde, kreuzende Küsten-Segelboote",
      "Erlebnispark-Abendlicht: Lichterketten an Ständen & Eingangsbogen, leuchtender Brunnen mit Unterwasser-Spots & laufende Achterbahn-Akzentlichter",
      "Park-Leben: zweistufige Brunnen-Wasserfontäne mit Abend-Schimmer sowie Post-Ride-Jubel & fröhliches Hüpfen der Besucher am Brunnen",
    ],
  },
  {
    version: "0.188.0",
    at: "25. Dez 2026, 15:03 Uhr",
    title: "Spielgefühl, Soundscape & Feedback",
    items: [
      "Soundscape: weiche Übergänge & eigene Ambience-Betten fürs Tauchen (Strömung & Blasen), die Untergrund-Mine (Stollen & Tropfen) und den Ballon",
      "Audio-Feedback: Cockpit-Dämpfung im Flugzeug, sanfter Fallschirm-Aufsetzsound, Unterwasser-Harpunen-SFX & griffigeres Einrasten beim Bauen",
      "Flugzeug: geschmeidigeres Kamera-Damping mit Kurven-Seitenlage, breiterer Erlebnispark-Korridor & klare Kurs-/Entfernungsanzeige",
      "Mine: knackigerer Kamera-Impact beim Mithelfen, 3D- & HUD-Highlight der anvisierten Erzader samt Ertragsanzeige",
      "Tauchen & Hafen: Harpunen-Ladebalken mit Treffer-Ring, Seeungeheuer-Trefferpunkte im Banner & Forschungsboot-Hinweis im Hafen-Inspector",
    ],
  },
  {
    version: "0.187.0",
    at: "25. Dez 2026, 14:43 Uhr",
    title: "Gesamt-Feinschliff & Stil-Harmonie",
    items: [
      "Modus-Übergänge: Ballon, Flugzeug, Tauchen, Untergrund-Mine & Park schließen sich sauber gegenseitig aus (auch bei Save-Load, Menü & Szenenwechsel)",
      "Flugzeug & Park: verlassene sinkende Flugzeuge & Stick-Position werden bei Szenenwechsel und Park-Ausstieg restlos aufgeräumt",
      "Tastatur-Schutz: Stadt-Hotkeys (1–6, WASD, Werkzeuge) greifen nicht mehr versehentlich in Spezialmodi",
      "Mobile & Parkschild-Look: Ballon-/Flugzeug-HUDs überlappungsfrei für 375 px, ≥ 44 px Touch-Buttons in der Prügelei & einheitlicher Rahmen fürs Seeungeheuer-Banner",
      "Speicher-Hygiene: Geometrie-Cleanup bei Ballon, Prügelei & Mine ohne Per-Frame-Allokationen",
    ],
  },
  {
    version: "0.186.0",
    at: "25. Dez 2026, 14:27 Uhr",
    title: "Begehbare 3D-Untergrund-Mine & paralleler Erzabbau",
    items: [
      "Bergwerk: per Button „In die Mine“ direkt in den begehbaren 3D-Stollen mit Stützbalken, Laternen & fahrender Lore",
      "4 Erzadern parallel: Eisen (Stahl), Kohle (€-Bonus), Kupfer (€ & Stahl) und Gold & Edelsteine frei kombinierbar",
      "Auto-Abbau: Bergarbeiter verteilen sich auf aktive Adern, schürfen selbstständig & wirken auch nach dem Verlassen weiter",
      "Mithelfen: Erzader antippen oder „Mithelfen!“-Button / Leertaste für First-Person-Spitzhacke, Funken & Turbo-Abbau",
    ],
  },
  {
    version: "0.185.0",
    at: "25. Dez 2026, 14:10 Uhr",
    title: "Seeungeheuer im Ozean & beim Tauchen",
    items: [
      "Ozean: 3D-Seeungeheuer taucht draußen im tiefen Meer mit Wellenringen & Gischt auf",
      "Tauchen: Unterwasser-Seeungeheuer kann jederzeit mit tiefem Grollen aus dem Nebel angreifen",
      "Abwehr: mit 3 Harpunen-Treffern vertreiben (+150 € Prämie), seitlich ausweichen oder auftauchen",
      "Treffer & Schutz: 1. Biss warnt mit Kamera-Ruck, 2. Biss löst sicheren Notaufstieg zum Boot aus",
    ],
  },
  {
    version: "0.184.0",
    at: "25. Dez 2026, 13:56 Uhr",
    title: "Flughafen-Flugzeug, Cockpit & Direktflug zum Erlebnispark",
    items: [
      "Flughafen: Sportflieger, Doppeldecker oder Küsten-Jet wählen & direkt von der Landebahn abheben",
      "Flugmodus: Third-Person & First-Person Cockpit (C / Button), Joystick/WASD, Schub & Motor-Sound",
      "Direktflug: Ozean-Richtungspfeil führt direkt zum Erlebnispark (und wieder zurück zur Stadt)",
      "Fallschirmsprung: über Stadt oder Erlebnispark abspringen & nahtlos zu Fuß landen",
      "Notwasserung: das verlassene Flugzeug gleitet aufs Meer, spritzt auf, raucht & geht unter",
    ],
  },
  {
    version: "0.183.0",
    at: "25. Dez 2026, 13:33 Uhr",
    title: "Park-Prügelei-Overhaul & steuerbarer Heißluftballon",
    items: [
      "Park-Prügelei: Kamera weiter weg & größeres FOV (Gegner komplett im Bild)",
      "Park-Prügelei: neue Boxer-Animationen, Mimik, Hit-Stop, Combos & Trefferfunken",
      "Stadt: Heißluftballons anklicken & in First-Person im Korb mitfahren",
      "Ballon steuern: Joystick/WASD zum Lenken, Brenner/Sinken für Höhe, 360°-Umschauen",
      "Fallschirmsprung: aus dem Ballon springen, im Gleitflug steuern & nahtlos zu Fuß landen",
    ],
  },
  {
    version: "0.182.0",
    at: "25. Dez 2026, 12:05 Uhr",
    title: "Straßen, Brücken, Fahrzeuge & Kampf-Fixes",
    items: [
      "Straßen: Zebrastreifen mit Haltelinien & gestrichelte Mittellinien",
      "Brücken: Stahlträger unter dem Deck & steinerne Brückenköpfe am Ufer",
      "Monorail: Warnbaken mit Andreaskreuz an Straßenquerungen",
      "Fahrzeuge: Radläufe, Schweller, Spiegel & Kennzeichen; Licht ab Dämmerung",
      "Straßenrand: Hydranten, Mülleimer & Bushaltestellen (nicht auf Grafikstufe niedrig)",
      "Park-Prügelei: keine Besucher/Personal mehr in der Ego-Kamera",
      "Park-Prügelei: Topbar & Bauleiste während des Kampfes ausgeblendet",
      "First Person: Joystick sitzt weiter unten",
    ],
  },
  {
    version: "0.181.0",
    at: "25. Dez 2026, 05:36 Uhr",
    title: "Lichtstimmung, Atmosphäre & Park-Optik",
    items: [
      "Licht: wärmere Golden Hour, rosa-violette Dämmerung & Mondhof am Nachthimmel",
      "Nacht: etwas heller & besser lesbar, wärmere Laternen-Lichtkegel",
      "Wolken bleiben bis in die Dämmerung sichtbar",
      "Meer: kleine Segelboote weit draußen (mittlere/hohe Grafik)",
      "Erlebnispark: Springbrunnen mit Wasserspiel, Satteldach & Laternen am Eingangstor",
      "Park: eingefasste Blumenbeete, hellere Wegeinfassungen & wärmere Parklaternen",
    ],
  },
  {
    version: "0.180.0",
    at: "25. Dez 2026, 05:23 Uhr",
    title: "Terrain- & Vegetations-Optikpass",
    items: [
      "Terrain: weichere Flussläufe, nasser Ufersand, moosige Bachufer & Felshänge in allen 5 Biomen",
      "Bäume: neue Küsten-/Oasen-Palmen, Zypressen, Schirmkiefern & natürliche Stammneigung",
      "Flora: organische Waldgruppen, sonnige Blumenwiesen-Lichtung & Seerosen in ruhigen Seen",
      "Wasser & Licht: klarerer Tiefenverlauf, feiner Uferschaum & wärmere Biom-Stimmung",
      "Performance: O(N)-Höhen-Vorberechnung für schnelleren Terrain-Aufbau",
    ],
  },
  {
    version: "0.179.0",
    at: "25. Dez 2026, 05:08 Uhr",
    title: "Logik-, Usability- & Performance-Feinschliff",
    items: [
      "Forschungsboote: kein Stranden bei Landaufschüttung & Taucher-Lock-Cleanup bei Disconnect",
      "Wildtiere: stabilere Safari-Missionen & Bereinigung verwaister Fang-Zustände",
      "PvP-Einladung: stabiles Banner ohne Flackern & zuverlässiges Ausblenden",
      "Bedienung: saubere Escape-Reihenfolge (Park & Stadt) & 44px-Touchflächen",
      "Performance: Boot-Pfad ohne GPU-Neuallokation, weniger Frame-Allokationen & kein Blur-Ballast",
    ],
  },
  {
    version: "0.178.0",
    at: "25. Dez 2026, 04:58 Uhr",
    title: "Detailliertere 3D-Gebäude",
    items: [
      "Baufirma: Büro mit Satteldach, Materiallager, Baukran, Bauzaun & Mulde",
      "Spedition: Rolltor-Lamellen, Dachaufbauten, Container & Fensterrahmen",
      "Holzfäller: geschlossener Giebel, Spänesilo, Brennholz & Bretterstapel",
      "Bauernhof: Fachwerk-Scheune, Silo-Leitern, Traktor & Koppelpfosten",
      "Mine/Stahlwerk: Förderband, Ofenbänder, Schlackenrinne & Gießerei-Details",
      "Feuerwehr, Krankenhaus & Polizei: Rahmen, Dachaufbauten & Hofdetails",
      "Hafen & Rathaus: Giebel geschlossen",
    ],
  },
  {
    version: "0.177.0",
    at: "25. Dez 2026, 04:43 Uhr",
    title: "Park-Prügelei, PvP & Forschungsboote",
    items: [
      "Streit-Klick: Schlichten, Polizei oder Kämpfen",
      "First-Person-Prügelei mit Fäusten & Konter-Dodge",
      "Koop-PvP: Freunde steigen als Gegner ein",
      "Touch- & Desktop-Steuerung plus Box-Sounds",
      "Forschungsboote: Offenes Meer & iPhone-Touch gefixt",
    ],
  },
  {
    version: "0.176.0",
    at: "25. Dez 2026, 04:24 Uhr",
    title: "Wilde Tiere & Ranger-Safari",
    items: [
      "Wilde Tiere streifen durch unbebaute Wildnis",
      "Nähe zu Häusern löst Wildtier-Alarm aus",
      "Klick-Overlay mit Straßen-Check & Aktionen",
      "3D-Safari-Truck & animierte Zoo-Ranger",
      "Wildtiere verjagen oder ins Zoo-Gehege fangen",
    ],
  },
  {
    version: "0.175.1",
    at: "25. Dez 2026, 04:22 Uhr",
    title: "Startbildschirm-Hotfix",
    items: [
      "Startbildschirm-Hänger bei Holzbrücken-Prüfung behoben",
    ],
  },
  {
    version: "0.175.0",
    at: "25. Dez 2026, 03:49 Uhr",
    title: "Biome, Terrain, Wildnis & Holzstege",
    items: [
      "Alle 5 Biome optisch & spielerisch überarbeitet",
      "Neue Biom-Auswahlkarten beim Stadt-Erstellen",
      "Feineres Terrain-Noise & Auto-Einebnen beim Bauen",
      "Reichere Wildnis: Büsche, Blumen, Farne & Felsen",
      "Größere Holzstege & kleine Holzbrücken (löschbar)",
      "Leitplanken an Ufer- & Brückenkurven begradigt",
    ],
  },
  {
    version: "0.174.0",
    at: "25. Dez 2026, 03:22 Uhr",
    title: "Achterbahnen, Wasserrafting & Kamera",
    items: [
      "Neuer Park-Bahntyp: Wasserrafting mit Spritz-Effekt",
      "Achterbahn-Optik & RCT3-Info-Overlay überarbeitet",
      "Animierte Bump-Map für alle Wasserflächen",
      "Sanfte Kamera-Geländekollision beim Neigen",
      "First-Person: tiefer Joystick & schmaleres Baumenü",
      "Stadt-Baumodus-Anzeige & dezentes Rückgängig",
    ],
  },
  {
    version: "0.173.0",
    at: "25. Dez 2026, 02:25 Uhr",
    title: "Tiere, Ranger, Tickets & Feinschliff",
    items: [
      "„Streit testen“ im Park sofort auslösbar",
      "Ranger & Personal mit echter Laufanimation",
      "Alle 17 Tierarten überarbeitet & animiert",
      "Lebendige Besucher vorm Erlebnispark",
      "Profil-Auswahl im Freizeitpark-Ticket-Look",
      "Lobby aufgeräumt: ohne Spieler-Tab & Beitreten",
      "Bauarbeiter-Helm & Satteldach-Giebel gefixt",
      "Patchnotes noch knapper & kompakter",
    ],
  },
  {
    version: "0.172.0",
    at: "25. Dez 2026, 02:10 Uhr",
    title: "Haus-Upgrades, Baustellen-Auto & Gelände",
    items: [
      "5 Haus-Upgrades direkt am Wohnhaus",
      "Baustellen-Auto fährt zur Haus-Baustelle",
      "Live-Baustelle mit Bauarbeitern & Gerüst",
      "Eigener Tab „Gelände“ für Terraforming",
    ],
  },
  {
    version: "0.171.0",
    at: "24. Dez 2026, 23:55 Uhr",
    title: "Park-Proportionen, Personal & Klick-Fix",
    items: [
      "Realistische Proportionen bei Fahrgeschäften",
      "Achterbahn-Gäste & Personal vereinheitlicht",
      "Klick aufs Wohnhaus öffnet immer Gebäude-Info",
      "Park-Performance spürbar optimiert",
    ],
  },
  {
    version: "0.170.0",
    at: "24. Dez 2026, 17:18 Uhr",
    title: "Sinn-Check & Performance-Schub",
    items: [
      "Solaranlagen speisen Strom direkt ins Netz",
      "Schnelleres Rendering auf Desktop & Mobile",
      "Brückenrampen mit Geländern & Brüstungen",
      "Alle 17 Simulations-Tests bestanden",
    ],
  },
  {
    version: "0.169.0",
    at: "24. Dez 2026, 16:37 Uhr",
    title: "Wasser, Hafen, Flughafen & Ufer",
    items: [
      "Neuer Wasser- & Ozean-Shader",
      "Hafen mit Kaimauer & neuen Booten",
      "Flughafen mit Glas-Terminal & Tower",
      "Saubere See-Ufer & Brückenübergänge",
    ],
  },
  {
    version: "0.168.0",
    at: "24. Dez 2026, 15:43 Uhr",
    title: "Baufirma, Haus-Upgrades & Bauernhof",
    items: [
      "Neuer 3D-Bauhof mit Baufirma",
      "5 sichtbare Haus-Upgrades im Garten",
      "3D-Bauernhof-Arbeiter auf dem Feld",
      "Neue Stadt-Quests für Dienste",
    ],
  },
  {
    version: "0.167.0",
    at: "24. Dez 2026, 14:53 Uhr",
    title: "Stadtleben, Polizei & Personal",
    items: [
      "Tagesrhythmus & lebendige Gärten",
      "Autounfälle mit 3D-Polizeieinsatz",
      "Park-Streitereien mit Schlichten & Polizei",
      "Besseres Mondlicht & ruhigere Autoscooter",
    ],
  },
  {
    version: "0.166.0",
    at: "24. Dez 2026, 14:20 Uhr",
    title: "Hinterhöfe, Anti-Aliasing & Autoscooter",
    items: [
      "Abwechslungsreiche Hinterhöfe & Gärten",
      "Schärferes Anti-Aliasing & 2048er-Schatten",
      "Sandsteinwege & sattgrüne Parkwiesen",
      "Echte 2D-Ramm-Physik im Autoscooter",
    ],
  },
  {
    version: "0.165.0",
    at: "24. Dez 2026, 13:29 Uhr",
    title: "Flachgeschäfte, Ranger & Straßenkurven",
    items: [
      "Riesenrad & Flachgeschäfte neu gestaltet",
      "Ranger mit Khaki-Uniform & Safari-Hut",
      "Lebendigeres Tier- & NPC-Verhalten",
      "Straßenkurven & Küstenübergänge gefixt",
    ],
  },
  {
    version: "0.164.0",
    at: "24. Dez 2026, 12:33 Uhr",
    title: "Spedition, Overlays & Parkschild-Symbole",
    items: [
      "Speditions-Fahrer direkt anklickbar",
      "Neue Overlays für Stimmung & Logistik",
      "Einheitliche Parkschild-Symbole über Gebäuden",
      "Ufer-/Brückennaht & Stromleitungen gefixt",
    ],
  },
  {
    version: "0.163.0",
    at: "24. Dez 2026, 12:15 Uhr",
    title: "Besucher auf Fahrgeschäften & Park-UI",
    items: [
      "Echte Besucher-Figuren auf Fahrgeschäften",
      "Park-UI auf Mobile aufgeräumt",
      "NPCs verschwinden nicht mehr auf Wegen",
      "Bäume ohne klobige Stammsockel",
    ],
  },
  {
    version: "0.162.0",
    at: "24. Dez 2026, 02:38 Uhr",
    title: "Parkschild-Login & anklickbare Autos",
    items: [
      "Login & Ladebildschirm im Parkschild-Look",
      "Autos in der Stadt anklickbar",
      "Besucher sichtbar auf Flachgeschäften",
    ],
  },
  {
    version: "0.161.1",
    at: "24. Dez 2026, 01:24 Uhr",
    title: "Laternen immer neben der Straße",
    items: [
      "Straßenlaternen nie auf der Fahrbahn",
    ],
  },
  {
    version: "0.161.0",
    at: "24. Dez 2026, 01:21 Uhr",
    title: "Freie Stromleitungen über Straßen, flüssige Zebrastreifen-NPCs",
    items: [
      "Stromleitungen ohne Pfosten auf der Fahrbahn",
      "Flüssige Zebrastreifen-Übergänge & besseres NPC-Verhalten",
      "Wohn- & Gewerbe-Vorgärten",
      "See- & Uferdetails",
    ],
  },
  {
    version: "0.160.0",
    at: "24. Dez 2026, 00:59 Uhr",
    title: "Nacht-Renderer-Stabilität, synchrones Park-Klima & grüne Testsuiten",
    items: [
      "Desktop-Nacht-Glitch behoben",
      "Synchronisierte Park-Nachtstimmung",
      "Besucher-Cap & Testsuiten komplett grün",
    ],
  },
  {
    version: "0.159.0",
    at: "24. Dez 2026, 00:25 Uhr",
    title: "RCT3-Besucher-Luftballons & Stadt-Straßendetails im Parkschild-Stil",
    items: [
      "RCT3-Luftballons für Parkbesucher",
      "Stadt-Straßendetails & Parkschild-Stadtmöbel",
      "Mobile-Feinschliff im Zu-Fuß-Modus",
    ],
  },
  {
    version: "0.158.1",
    at: "23. Dez 2026, 23:45 Uhr",
    title: "Hotfix: Weicher Studio-Schornstein-Rauch jetzt live",
    items: [
      "Weicher Studio-Rauch aus Schornsteinen ist jetzt live",
      "Simulationstests für die kombinierte Versorgungsleitung aktualisiert",
    ],
  },
  {
    version: "0.158.0",
    at: "23. Dez 2026, 23:37 Uhr",
    title: "Erlebnispark-Dressing im RCT3-Flair, Abend-/Nachtstimmung & Mobile-Zu-Fuß-Feinschliff",
    items: [
      "Erlebnispark-Dressing im Parkschild-Stil",
      "Gemütlichere Abend- & Nachtstimmung in Park",
      "Mobile-UX im Zu-Fuß-Modus repariert",
      "Weicher Studio-Rauch aus Schornsteinen",
    ],
  },
  {
    version: "0.157.0",
    at: "23. Dez 2026, 23:05 Uhr",
    title: "Alle 5 Biome im Studio-Diorama-Look",
    items: [
      "Alle 5 Karten-Biome",
      "Biom-Veredelung im Detail",
      "Die Lobby-Kartenvorschau spiegelt nun für jedes Biom",
      "Kompletter End-to-End-QA-Check auf Mobile und Desktop",
    ],
  },
  {
    version: "0.156.0",
    at: "23. Dez 2026, 22:56 Uhr",
    title: "Studio-Natur, Heißluftballons, Abend-Glühwürmchen & Einstellungs-Feinschliff",
    items: [
      "Handgemachte Studio-Diorama-Natur auf der gesamten Insel",
      "Lebendiger Himmel & Abendmagie",
      "Einstellungs-Menü & Desktop-Zoom-Leiste repariert",
    ],
  },
  {
    version: "0.155.0",
    at: "23. Dez 2026, 22:37 Uhr",
    title: "Brücken, Erlebnispark-Tor, Einschienenbahn-Stationen & Zu-Fuß-Feinschliff",
    items: [
      "3×3-Erlebnispark-Stadteingang im Parkschild-Studio-Look",
      "Brücken & Einschienenbahn-Stationen veredelt",
      "Studio-Parkplatz mit rot-weißer Einfahrtsschranke",
      "Zu-Fuß-Modus mit sanftem",
      "Balance-Test deterministisch repariert",
    ],
  },
  {
    version: "0.154.0",
    at: "23. Dez 2026, 22:17 Uhr",
    title: "Regen- & Goldene-Stunde-Atmosphäre, Studio-Wohnen & Gewerbe",
    items: [
      "Lebendige Regen-Atmosphäre & Plätscher-Ringe",
      "Goldene Stunde & Morgenlicht verfeinert",
      "Wohnen & Gewerbe komplett auf Studio-Niveau",
      "Performance- & Speicher-Audit",
    ],
  },
  {
    version: "0.153.0",
    at: "23. Dez 2026, 21:36 Uhr",
    title: "Holzfäller-Sägewerk, Studio-Fabriken, 3D-LKW-Fracht & lebendiger Startscreen",
    items: [
      "Holzfäller-Sägewerk mit rotierendem Kreissägeblatt",
      "Studio-Industrie & Fabriken",
      "Speditions-LKWs mit unverwechselbarer 3D-Fracht & Nacht-Scheinwerfern",
      "Veredelter Startscreen mit Riesenrad-Atmosphäre",
    ],
  },
  {
    version: "0.152.0",
    at: "23. Dez 2026, 21:03 Uhr",
    title: "Studio-Boote mit Kielwasser & Positionslichtern, Küstenleben",
    items: [
      "Studio-Forschungsboote & Hafenflotte",
      "Seidige Kielwasser- & Heckwellen-Spur",
      "Lebendige Küste & Strand-Atmosphäre",
      "Magische Unterwasser- & Tauch-Szene plus Mobile-QoL",
    ],
  },
  {
    version: "0.151.0",
    at: "23. Dez 2026, 20:37 Uhr",
    title: "Studio-Achterbahn, 3D-Park-Stände, lebendige Gehege & sanfter",
    items: [
      "Achterbahn auf Studio-Niveau",
      "Unverwechselbare 3D-Park-Stände & Nachtstimmung",
      "Veredelte Tiergehege & organisches Tier-Leben",
      "Dezenter Audio-Feinschliff",
    ],
  },
  {
    version: "0.150.0",
    at: "23. Dez 2026, 20:00 Uhr",
    title: "Natur & Insel-Atmosphäre, Studio-Wahrzeichen, Fahrzeuge",
    items: [
      "Vielfältige Diorama-Natur & sanftes Wind-Wiegen",
      "Lebendige Insel- & Himmels-Atmosphäre",
      "Studio-Wahrzeichen & Fahrzeuge",
      "Taktiler Bau- & Abriss-Juice in 3D",
    ],
  },
  {
    version: "0.149.0",
    at: "23. Dez 2026, 19:35 Uhr",
    title: "Studio-Erlebnispark, Stadtpark-Springbrunnen, Sondergebäude & Wasserleben",
    items: [
      "Erlebnispark-Personal auf Studio-Niveau",
      "Studio-Fahrgeschäfte & Park-Nachtstimmung",
      "Stadtpark & Sondergebäude neu gebaut",
      "Lebendigeres Wasserleben",
    ],
  },
  {
    version: "0.148.0",
    at: "23. Dez 2026, 19:04 Uhr",
    title: "Studio-Kerngebäude, animierter Hafenkran & Mobile-Zu-Fuß-Feinschliff",
    items: [
      "Kerngebäude auf Studio-3D-Niveau",
      "Handgefertigter Studio-Hafen & schwenkender Kran",
      "Mehr lebendige Welt- & Park-Animationen",
      "Mobile-First-Person-Fix",
    ],
  },
  {
    version: "0.147.0",
    at: "23. Dez 2026, 18:34 Uhr",
    title: "Studio-3D-Upgrade, lebendige Gebäude-Animationen, individuelle Bewohner",
    items: [
      "Detailliertere 3D-Modelle im Diorama-Stil",
      "Lebendige, performante 3D-Animationen",
      "Menschlichere, individuelle Bewohner & Park-Besucher",
      "Sichtbares 3D-Liefer-Feedback & klares Bau-QoL",
    ],
  },
  {
    version: "0.146.0",
    at: "23. Dez 2026, 00:48 Uhr",
    title: "Speditionen, Fahrer, anklickbare 3D-LKWs, runde Lieferketten",
    items: [
      "Spedition & Fahrer",
      "Echte fahrende 3D-LKWs auf dem Straßennetz",
      "Anklickbare LKWs",
      "Runde Lieferketten & Betriebs-Transparenz",
      "Klareres 4-Tab-Baumenü & QoL",
    ],
  },
  {
    version: "0.145.0",
    at: "23. Dez 2026, 00:05 Uhr",
    title: "Komplett-Überarbeitung aller Screens, HUDs & Menüs",
    items: [
      "Start, Lobby & Profilauswahl",
      "Ladebildschirm / Seekarte",
      "Stadt-HUD, Dock & Baumenü",
      "Dialoge, Fortschrittsbalken & Rang-Up",
      "Erlebnispark & Personal",
    ],
  },
  {
    version: "0.144.0",
    at: "22. Dez 2026, 23:20 Uhr",
    title: "Industrie-Überarbeitung: Holzfällerhütten, Sägewerk, animierte Holzfäller, Bauholz",
    items: [
      "Holzfällerhütte & Holzverarbeitung",
      "Sichtbare 3D-Holzfäller",
      "Holz als Bau-Ressource",
      "Aufgewertete Fabriken & Industrie",
      "Ladebildschirm-Infos sofort sichtbar",
    ],
  },
  {
    version: "0.143.0",
    at: "22. Dez 2026, 23:05 Uhr",
    title: "Stadt-Infos beim Laden, Park-Baumenü-Fix, größere Stände",
    items: [
      "Ladebildschirm",
      "Park-Baumenü",
      "Zu Fuß in der Stadt",
      "Personal einstellen",
      "Neue Personal-Figuren",
    ],
  },
  {
    version: "0.142.0",
    at: "19. Dez 2026, 03:15 Uhr",
    title: "Diorama-Look mit feinen Kanten, Dach-",
    items: [
      "Diorama-Perspektive & Tageslicht",
      "Feine Architektur-Kanten",
      "Tiefblauer Nachtmodus & fließende Tageszeiten",
      "Dach- und Straßendetails",
    ],
  },
  {
    version: "0.141.1",
    at: "16. Dez 2026, 18:59 Uhr",
    title: "Insel im Start-Übergang früh sichtbar, Küstenlücken",
    items: [
      "Start-Übergang",
      "An den abgerundeten Küstenecken blieben zwischen",
      "Bewohner und Autos",
    ],
  },
  {
    version: "0.141",
    at: "16. Dez 2026, 11:36 Uhr",
    title: "Schwerere Wirtschaft, Erlebnispark ab Dorf, echte",
    items: [
      "Wirtschaft",
      "Erlebnispark",
      "Start-Übergang",
      "Start-Übergang flüssiger",
      "Profilauswahl",
    ],
  },
  {
    version: "0.140",
    at: "16. Dez 2026, 02:55 Uhr",
    title: "Gebäude per langem Druck verschieben, Seekarte",
    items: [
      "Verschieben",
      "Langer Druck auf leeren Boden oder Straße",
      "Langes Drücken markiert keinen Text",
      "Start-Übergang",
      "Was ein Mitspieler gerade bauen will",
    ],
  },
  {
    version: "0.139.2",
    at: "16. Dez 2026, 02:00 Uhr",
    title: "Forschungsboot lässt sich auf dem iPhone",
    items: [
      "Forschungsboot",
      "Ist noch ein Bauwerkzeug aktiv",
      "Neue Forschungsboote erscheinen 2–3 Felder weiter draußen",
    ],
  },
  {
    version: "0.139.1",
    at: "16. Dez 2026, 01:27 Uhr",
    title: "Forschungsboot lässt sich wieder antippen",
    items: [
      "Forschungsboot",
      "Boote von Mitspielern lassen sich ebenfalls antippen",
    ],
  },
  {
    version: "0.139",
    at: "16. Dez 2026, 01:07 Uhr",
    title: "Forschungsboot und Tauchen, runde Küsten, Park",
    items: [
      "Forschungsboot",
      "Tauchen: Steht das Boot",
      "Unterwasserwelt",
      "Harpune: Zielen und schießen",
      "Kreist erst sichtbar mit Warnung",
    ],
  },
  {
    version: "0.138.1",
    at: "15. Dez 2026, 23:46 Uhr",
    title: "Autos parken wirklich, Laternen zurück, weiches",
    items: [
      "Autos fahren jetzt wirklich auf Parkplätze",
      "Straßenlaternen sind zurück im Baumenü",
      "Nachtlicht",
      "Meer: Neue Wasseroberfläche mit Tiefenverlauf",
      "Park-Baumenü neu, im Stil des Stadt-Menüs",
    ],
  },
  {
    version: "0.138",
    at: "15. Dez 2026, 21:21 Uhr",
    title: "Neuer Parkschild-Look, Koop bis 4 Spieler",
    items: [
      "Neuer Look für Start und Menüs",
      "Jetzt bis zu 4 Spieler pro Raum",
      "Erlebnispark",
      "Besucher sitzen jetzt richtig herum",
      "Unter hohen Achterbahn-Schienen darf gebaut",
    ],
  },
  {
    version: "0.137",
    at: "12. Dez 2026, 01:10 Uhr",
    title: "Sofort-Startbild, Zeitleiste, dunklere Nächte mit Lichtern",
    items: [
      "Schneller Start",
      "Zeitleiste",
      "Stadt und Park werden nachts deutlich dunkler",
      "Bewohner drehen in Sackgassen jetzt sichtbar",
      "Neu: Parkplatz",
    ],
  },
  {
    version: "0.136",
    at: "11. Dez 2026, 23:40 Uhr",
    title: "Besucher folgen ohne Menü im Weg",
    items: [
      "Besucher folgen",
      "Ich-Sicht beim Folgen",
      "Stromnetz/Wassernetz",
      "In der gelben Strom- und blauen Wasseransicht",
    ],
  },
  {
    version: "0.135",
    at: "10. Dez 2026, 23:05 Uhr",
    title: "Gehege-Menü aufgeräumt, eine Versorgungsleitung, Bewohner laufen",
    items: [
      "Gehege-Menü im RCT3-Stil",
      "Eine Versorgungsleitung für Strom und Wasser statt",
      "Darstellung",
      "Bewohner in der Stadt",
      "Erlebnispark",
    ],
  },
  {
    version: "0.134",
    at: "9. Dez 2026, 23:21 Uhr",
    title: "Strom und Wasser über Nachbargebäude",
    items: [
      "Ein Gebäude, das ein versorgtes Gebäude",
      "Schulen, Kliniken, Parks, Feuerwehr, Polizei und Wahrzeichen",
      "Die Kapazität von Kraftwerk und Wasserwerk gilt",
    ],
  },
  {
    version: "0.133",
    at: "9. Dez 2026, 23:20 Uhr",
    title: "Straßen ohne Nähte an Hängen",
    items: [
      "Kenney-Straßenteile folgen jetzt dem Gelände über ihre",
      "Brücken und Rampen nutzen dieselben Eckenhöhen",
      "Das Gelände liegt unter der Straße mindestens",
      "Autos, Fußgänger auf dem Gehweg und Straßenmasten",
    ],
  },
  {
    version: "0.131",
    at: "9. Dez 2026, 23:05 Uhr",
    title: "Straßen und Brücken aus Kenney City",
    items: [
      "Straßen nutzen Kenney-Straßenteile",
      "Brücken bekommen das Kenney-Brückenteil mit Fahrbahn",
      "Die Brückenfahrbahn steigt gleichmäßig von der Straße",
      "Laden die Kenney-Teile",
    ],
  },
  {
    version: "0.130",
    at: "9. Dez 2026, 23:05 Uhr",
    title: "Handy: Zwei-Finger-Kamera ohne Sprünge",
    items: [
      "Drehen, Zoomen, Neigen und Schieben mit zwei",
      "Vorher hat die Kamera zwischen „Drehen“",
      "Die Geste rechnet jetzt Schritt für Schritt",
      "Sind die Finger sehr nah beieinander",
      "Maus und Tastatur am Computer bleiben unverändert",
    ],
  },
  {
    version: "0.129",
    at: "9. Dez 2026, 23:00 Uhr",
    title: "Fahrgäste an der Einschienenbahn",
    items: [
      "An jeder Haltestelle mit Zug stehen",
      "Hält der Zug",
      "Die Wartenden gehen durch die Tür",
      "Alles läuft nur im Browser und hängt",
    ],
  },
  {
    version: "0.127",
    at: "9. Dez 2026, 22:50 Uhr",
    title: "Einschienenbahn wie im Europa-Park",
    items: [
      "Neu im Tab „Verkehr“",
      "Haltestellen auf gerade Gleisstücke setzen",
      "Bewohner im Umkreis von 4 Feldern fahren",
      "Rund um laufende Haltestellen sind die Leute",
      "Funktioniert im Koop",
    ],
  },
  {
    version: "0.126",
    at: "9. Dez 2026, 22:46 Uhr",
    title: "Erlebnispark: Fotopunkt, Mechaniker, Schaufütterung, Gäste-Fenster, Aussichtsplattform",
    items: [
      "Fotopunkt",
      "Mechaniker und Pannen",
      "Schaufütterung",
      "Gäste anklicken",
      "Aussichtsplattform",
    ],
  },
  {
    version: "0.125",
    at: "9. Dez 2026, 22:50 Uhr",
    title: "Hafen: Straße direkt ran, Boote",
    items: [
      "Der Hafen steht mit Kai und Bootshäusern",
      "Boote legen längsseits am Pier",
    ],
  },
  {
    version: "0.124",
    at: "9. Dez 2026, 22:40 Uhr",
    title: "Stadt nie wieder leer",
    items: [
      "Ursache behoben",
      "Eine leere oder deutlich kleinere Stadt überschreibt",
      "Je Stadt 3 automatische Backups",
      "Speichern in zwei Schritten",
      "Beim Beitritt wird nichts gespeichert",
    ],
  },
  {
    version: "0.123",
    at: "9. Dez 2026, 22:43 Uhr",
    title: "Realistische Besucher mit echten Animationen",
    items: [
      "Bewohner und Parkbesucher sind jetzt realistisch proportionierte",
      "Echte Animationen aus den Clips",
      "Handy-schonend",
    ],
  },
  {
    version: "0.122",
    at: "9. Dez 2026, 22:40 Uhr",
    title: "Schneller laden und flüssiger laufen",
    items: [
      "Server komprimiert Skript",
      "Der Stadtstand zwischen Server und Handy",
      "Weniger Speicherabfall pro Bild bei Autos",
    ],
  },
  {
    version: "0.119",
    at: "9. Dez 2026, 11:00 Uhr",
    title: "Bewohner mit sichtbarer Geh-Animation",
    items: [
      "Kenney-Walk-Posen nutzen die Schritt-Extreme und bleiben",
      "Fußgänger in der Stadt und Parkbesucher bekommen",
    ],
  },
  {
    version: "0.118",
    at: "9. Dez 2026, 10:50 Uhr",
    title: "Boote nur auf Wasser",
    items: [
      "Boote prüfen einen Rumpf-Bereich",
      "Liegeplätze und Fischerrunden starten weiter seewärts",
    ],
  },
  {
    version: "0.117",
    at: "9. Dez 2026, 10:45 Uhr",
    title: "Bewohner laufen geradeaus",
    items: [
      "Kenney-Besucher behalten ein festes Aussehen und drehen",
      "Blickrichtung und Walk-Posen zeigen wieder in Laufrichtung",
    ],
  },
  {
    version: "0.116",
    at: "9. Dez 2026, 1:50 Uhr",
    title: "Kenney-Hafen und Boote",
    items: [
      "Hafen aus Kenney Watercraft plus Pirate-Kit-Docks",
      "Frachter, Fischerboot und Fähre aus dem Watercraft",
      "Alte Platzhalter-Kästen entfallen",
    ],
  },
  {
    version: "0.115",
    at: "9. Dez 2026, 1:00 Uhr",
    title: "Felsen und Geröll in der Landschaft",
    items: [
      "Neben Bäumen liegen jetzt Kenney-Nature-Felsen und kleineres",
      "Die alten Dodecaeder-Steine entfallen zugunsten der Rock-Meshes",
    ],
  },
  {
    version: "0.114",
    at: "9. Dez 2026, 0:50 Uhr",
    title: "Kenney Mini Characters für Besucher",
    items: [
      "Fußgänger in der Stadt und Besucher",
      "Procedural-Menschen bleiben Fallback",
    ],
  },
  {
    version: "0.113",
    at: "9. Dez 2026, 0:40 Uhr",
    title: "Kenney- & Quaternius-Modelle",
    items: [
      "Stadt: Häuser",
      "Tiere von Quaternius plus Kenney Cube Pets",
      "Achterbahn-Wagen, Ride-Eingang und Park-Stände/Tor aus dem Kenney",
      "Procedural-Meshes bleiben Fallback",
    ],
  },
  {
    version: "0.112",
    at: "9. Dez 2026, 0:20 Uhr",
    title: "Zu Fuß bauen und auswählen",
    items: [
      "In der Ego-Ansicht bleibt das Baumenü erreichbar",
      "Lupe öffnet wie gewohnt das Infofenster",
      "Esc schließt zuerst Panels bzw",
    ],
  },
  {
    version: "0.111",
    at: "8. Dez 2026, 23:20 Uhr",
    title: "Gelände-Werkzeuge wieder im Menü",
    items: [
      "Einebenen und Anheben stehen wieder",
    ],
  },
  {
    version: "0.110",
    at: "8. Dez 2026, 23:10 Uhr",
    title: "Zu Fuß am Handy per Langdruck",
    items: [
      "Am Handy startet „Zu Fuß“",
      "Ziehen bricht den Langdruck",
    ],
  },
  {
    version: "0.109",
    at: "8. Dez 2026, 22:00 Uhr",
    title: "Achterbahnen wieder flüssig",
    items: [
      "Züge und Flachfahrgeschäfte laufen wieder bildgenau",
      "Im Koop sind die Wagenpositionen dafür vorerst",
    ],
  },
  {
    version: "0.108",
    at: "8. Dez 2026, 21:40 Uhr",
    title: "Test-Mitspieler zum Ausprobieren",
    items: [
      "Unter Nachfrage & Einstellungen gibt es „Test-Mitspieler“",
      "Zum Testen von Spieler-Liste",
    ],
  },
  {
    version: "0.107",
    at: "8. Dez 2026, 21:35 Uhr",
    title: "Zwei Finger: Neigen statt nur Orbit",
    items: [
      "Am Handy trennt die Zwei-Finger-Geste klarer",
      "Stadt und Erlebnispark nutzen dieselbe Gesten-Logik",
    ],
  },
  {
    version: "0.106",
    at: "8. Dez 2026, 21:30 Uhr",
    title: "Pixel sanft wieder scharf",
    items: [
      "„Pixel sanft“ nutzt wieder dieselbe Pixelgröße",
    ],
  },
  {
    version: "0.105",
    at: "8. Dez 2026, 21:25 Uhr",
    title: "Park-Besucher im Koop wieder flüssig",
    items: [
      "Im Multiplayer werden freie Parkbesucher",
      "Achterbahn- und Flachfahrgeschäfte bleiben über die Stadt-Uhr",
    ],
  },
  {
    version: "0.104",
    at: "8. Dez 2026, 21:05 Uhr",
    title: "Orbit und Schieben im Park",
    items: [
      "Im Erlebnispark gelten dieselben Kameragesten",
      "Oben gibt es Schieben und Drehen",
    ],
  },
  {
    version: "0.103",
    at: "8. Dez 2026, 21:00 Uhr",
    title: "Sanftere Grafikstil-Varianten",
    items: [
      "Neben Standard, Pixel-Art und Comic gibt",
      "Die starken Looks Pixel-Art und Comic bleiben",
    ],
  },
  {
    version: "0.102",
    at: "8. Dez 2026, 21:00 Uhr",
    title: "Bürger-Feedback-Tafel in der Stadt",
    items: [
      "Neben Rathaus, Park oder einer zentralen Straße",
      "Im Detail siehst du Ort und Zahlen",
    ],
  },
  {
    version: "0.101",
    at: "8. Dez 2026, 20:50 Uhr",
    title: "Relaxed Mode ohne Aufträge",
    items: [
      "Tutorial-Aufträge sind optional",
      "In Nachfrage & Einstellungen lässt sich Relaxed",
    ],
  },
  {
    version: "0.100",
    at: "8. Dez 2026, 21:00 Uhr",
    title: "Zoom-Buttons am PC",
    items: [
      "Rechts an der Stadtkarte und im Erlebnispark",
    ],
  },
  {
    version: "0.99",
    at: "8. Dez 2026, 20:55 Uhr",
    title: "Achterbahn-Zug: klein starten, Wagen nachkaufen",
    items: [
      "Neue Achterbahnen starten mit einem kleinen Wagen",
      "Bis zu fünf Wagen",
    ],
  },
  {
    version: "0.98",
    at: "8. Dez 2026, 20:50 Uhr",
    title: "Achterbahn ohne Weg davor",
    items: [
      "Die Station einer Achterbahn braucht keinen Weg",
    ],
  },
  {
    version: "0.97",
    at: "8. Dez 2026, 20:45 Uhr",
    title: "Bau-Vorschau folgt dem Gelände",
    items: [
      "Die quadratischen Platzhalter beim Bauen",
    ],
  },
  {
    version: "0.96",
    at: "8. Dez 2026, 20:40 Uhr",
    title: "Hauptmenü: Tab Spieler",
    items: [
      "Im Hauptmenü gibt es neben Städte",
      "Wer gerade online",
    ],
  },
  {
    version: "0.95",
    at: "8. Dez 2026, 20:35 Uhr",
    title: "Kleine Brandung am Ufer",
    items: [
      "Am Strand und an der Küste rollt",
      "Auf Schonend bleibt die schwere Schaum-Animation",
    ],
  },
  {
    version: "0.94",
    at: "8. Dez 2026, 20:34 Uhr",
    title: "Gelände einebenen und anheben",
    items: [
      "Unter Werkzeuge",
      "Anheben",
    ],
  },
  {
    version: "0.93",
    at: "8. Dez 2026, 20:30 Uhr",
    title: "Mitfahren mit Namensschild im Koop",
    items: [
      "Wenn du in einer Achterbahn mitfährst",
      "Jeder nimmt einen eigenen Sitz",
      "In der Spielerliste steht während der Fahrt",
    ],
  },
  {
    version: "0.92",
    at: "8. Dez 2026, 20:25 Uhr",
    title: "Bergwerk, Erz und Stahl für Schienen",
    items: [
      "Neues Gebäude",
      "Mit Schmelzofen und optionaler Gießerei schmilzt",
      "Achterbahn-Stationen, Schienenstücke und Vorlagen kosten Stahl zusätzlich",
      "In der Stadt-Leiste gibt es die Stahl-Anzeige",
    ],
  },
  {
    version: "0.91",
    at: "8. Dez 2026, 20:21 Uhr",
    title: "Mitspieler-Aktivität im Koop sichtbar",
    items: [
      "Im Koop siehst du grob",
      "Die Aktivität steht in der Spielerliste",
    ],
  },
  {
    version: "0.90",
    at: "8. Dez 2026, 20:17 Uhr",
    title: "Achterbahn und Besucher im Koop gleich",
    items: [
      "Im Multiplayer laufen Achterbahn-Wagen",
      "Beim Betreten des Parks oder nach Umbauten",
      "Im Einzelspieler bleibt alles wie bisher",
    ],
  },
  {
    version: "0.89",
    at: "8. Dez 2026, 20:15 Uhr",
    title: "Handy-Leiste schlanker",
    items: [
      "Unten weniger Buttons",
      "Ein gemeinsamer Ansichts-Button wechselt Zonen",
      "„Zu Fuß“-Knopf am Handy weg",
    ],
  },
  {
    version: "0.88",
    at: "8. Dez 2026, 20:06 Uhr",
    title: "Online-Städte ganz oben",
    items: [
      "Im Städtemenü stehen live gespielte Städte",
      "Wer in einer Stadt spielt",
    ],
  },
  {
    version: "0.87",
    at: "8. Dez 2026, 20:05 Uhr",
    title: "Orbit am Handy feiner",
    items: [
      "Drehen am Touch reagiert ruhiger",
      "Zwei Finger in der Stadt",
    ],
  },
  {
    version: "0.86",
    at: "8. Dez 2026, 20:20 Uhr",
    title: "Profil-Übersicht im Hauptmenü",
    items: [
      "Am Profilnamen oben im Städtemenü",
      "Level-Fortschritt gehört zum Profil",
    ],
  },
  {
    version: "0.85",
    at: "8. Dez 2026, 20:15 Uhr",
    title: "Baumenü entschlackt",
    items: [
      "Weniger Kategorien",
      "Am Anfang nur die wichtigsten Gebäude",
    ],
  },
  {
    version: "0.84",
    at: "8. Dez 2026, 20:05 Uhr",
    title: "HUD-Panels dürfen sich nicht mehr überlappen",
    items: [
      "Feste Layout-Regeln",
    ],
  },
  {
    version: "0.83",
    at: "8. Dez 2026, 19:55 Uhr",
    title: "Regen leiser",
    items: [
      "Regen-Ambience ist deutlich leiser und weicher",
    ],
  },
  {
    version: "0.82",
    at: "8. Dez 2026, 19:51 Uhr",
    title: "Kein Dauer-Arbeitslosen-Symbol auf Häusern",
    items: [
      "Häuser zeigen nicht mehr dauerhaft das rote",
    ],
  },
  {
    version: "0.81",
    at: "8. Dez 2026, 19:55 Uhr",
    title: "Leitungen über versorgte Gebäude anschließen",
    items: [
      "Strom und Wasser",
      "Ein neues Gebäude direkt neben einem versorgten",
    ],
  },
  {
    version: "0.80",
    at: "8. Dez 2026, 19:45 Uhr",
    title: "Erste Schiene sichtbar, Schiene-bauen ohne Scrollen",
    items: [
      "Nach dem Setzen der Station schwenkt",
      "Am Desktop bleibt beim Streckenbauen die kompakte",
    ],
  },
  {
    version: "0.79",
    at: "7. Dez 2026, 00:47 Uhr",
    title: "Stadt mit einem Tipp starten",
    items: [
      "Ein Tipp oder Klick auf die Stadt-Karte",
    ],
  },
  {
    version: "0.78",
    at: "6. Dez 2026, 23:30 Uhr",
    title: "Profile, Stadt-Karten und Koop als Standard",
    items: [
      "Der Start beginnt mit der Profilwahl",
      "Nach der Wahl erscheinen die gespeicherten Städte",
      "Städte öffnen immer als Koop-Raum",
    ],
  },
  {
    version: "0.77",
    at: "6. Dez 2026, 22:37 Uhr",
    title: "Straße über Wasser wird zur Brücke",
    items: [
      "Das eigene Werkzeug „Brücke“ entfällt",
      "Wasserfelder kosten den Brückenpreis",
      "Bestehende Brücken und gespeicherte Städte bleiben",
    ],
  },
  {
    version: "0.76",
    at: "6. Dez 2026, 22:25 Uhr",
    title: "Zu Fuß: Startpunkt wählen",
    items: [
      "Wenn du in der Stadt",
      "Ein Tipp auf einen gültigen Weg",
    ],
  },
  {
    version: "0.75",
    at: "6. Dez 2026, 22:16 Uhr",
    title: "Kurven mit Steigung, sichtbares Schiene-bauen, Drehen",
    items: [
      "Kurven dürfen jetzt steigen oder fallen",
      "„Schiene bauen“ ist der große",
      "Am Handy drehst du Stadt und Erlebnispark",
    ],
  },
  {
    version: "0.74",
    at: "6. Dez 2026, 22:06 Uhr",
    title: "Achterbahn-Strecke: nahe Kamera und kompakte Steuerung",
    items: [
      "Beim Streckenbauen zoomt die Kamera nah",
      "Am Handy wird die Bauleiste zur schmalen",
      "Am Desktop bleibt das Panel",
    ],
  },
  {
    version: "0.73",
    at: "6. Dez 2026, 22:00 Uhr",
    title: "Weniger Startgeld für neue Städte",
    items: [
      "Neue Städte starten mit 40.000 € statt",
    ],
  },
  {
    version: "0.72",
    at: "3. Dez 2026, 19:57 Uhr",
    title: "Flachfahrgeschäfte: Karussell, Riesenrad und Autoscooter",
    items: [
      "Im Reiter Achterbahn gibt es drei Flachfahrgeschäfte",
      "Gäste stellen sich an der Schlange",
      "Wetter, Uhrzeit, Zu Fuß, Personal, Feedback",
    ],
  },
  {
    version: "0.71",
    at: "3. Dez 2026, 19:11 Uhr",
    title: "Wetter und Tageszeit im Park",
    items: [
      "Im Erlebnispark gelten dieselbe Uhrzeit und dasselbe",
      "Am Abend wird das Licht warm",
      "Bei Regen siehst du den Regen",
    ],
  },
  {
    version: "0.70",
    at: "3. Dez 2026, 18:30 Uhr",
    title: "Achterbahn-Schienen über Gehege",
    items: [
      "Erhöhte Achterbahn-Stücke dürfen über ein Gehege führen",
      "Die Stützen einer erhöhten Strecke stehen nur",
      "Beim Looping in Tropfenform stehen die beiden",
    ],
  },
  {
    version: "0.69",
    at: "3. Dez 2026, 17:42 Uhr",
    title: "Looping: Tropfenform mit leerem Ring, oben",
    items: [
      "Der Looping ist jetzt ein senkrechter Looping",
      "Anfahrt und Abfahrt bleiben auf der Streckenlinie",
      "Die A-Rahmen stehen rechts und links neben",
    ],
  },
  {
    version: "0.68",
    at: "3. Dez 2026, 14:59 Uhr",
    title: "Tourismuszentrum, Personal-Reserve und Stellenausschreibung",
    items: [
      "In der Stadt gibt",
      "Einstellen im Park verbraucht die Reserve",
    ],
  },
  {
    version: "0.67",
    at: "3. Dez 2026, 14:10 Uhr",
    title: "Feedback-Tafel: erst das Detail, dann",
    items: [
      "Auf der Feedback-Tafel im Erlebnispark öffnet",
      "Einträge ohne bestimmten Ort haben ein Detail",
    ],
  },
  {
    version: "0.66",
    at: "3. Dez 2026, 13:56 Uhr",
    title: "Personal-Liste: Lohn, Schulen, Entlassen, Wünsche",
    items: [
      "Im Erlebnispark öffnet der Reiter „Personal“",
      "Das Fenster sitzt am Desktop vollständig",
      "Den Lohn stellst du pro Person",
      "Schulen kostet 300 €",
      "Entlassen geht nur noch über die Liste",
    ],
  },
  {
    version: "0.65",
    at: "3. Dez 2026, 13:26 Uhr",
    title: "Namensschilder fürs Personal im Erlebnispark",
    items: [
      "Über jedem Hausmeister",
      "Die Vornamen stehen im gemeinsamen Parkzustand",
      "Alte Spielstände ohne Namen bekommen beim Laden",
      "Zu Fuß bleiben die Schilder sichtbar",
      "Die Schilder liegen immer vor Dächern",
    ],
  },
  {
    version: "0.64",
    at: "3. Dez 2026, 12:41 Uhr",
    title: "Zu Fuß im Park: nur",
    items: [
      "Im Erlebnispark läuft Zu Fuß nur",
      "Der Start liegt immer auf einem Weg",
      "Die Stadt bleibt unverändert",
      "Steigst du aus Zu Fuß",
      "Nach Aussteigen oder Esc bist du wieder",
    ],
  },
  {
    version: "0.63",
    at: "3. Dez 2026, 11:54 Uhr",
    title: "Lackiererei, Hausmeister und Straßenkünstler",
    items: [
      "Lackiererei",
      "Wagenzahl",
      "Alte Bahnen bleiben",
      "Wenn für die Besucher zu wenige Mülleimer",
      "Hausmeister",
    ],
  },
  {
    version: "0.62",
    at: "3. Dez 2026, 11:07 Uhr",
    title: "Park-Sterne, Ziele und „Hände hoch!“",
    items: [
      "Der Erlebnispark hat jetzt eine Sternewertung",
      "Sauberkeit gibt es noch nicht als Müll",
      "Neuer Sterne-Knopf in der Kopfleiste öffnet",
      "Die Prämien zahlt die Simulation selbst",
      "Neu beim Mitfahren in der Kamera „Im",
    ],
  },
  {
    version: "0.61",
    at: "3. Dez 2026, 06:57 Uhr",
    title: "Mitfahren: mehrere Kameras",
    items: [
      "Beim Mitfahren auf einer Achterbahn gibt",
      "Wechseln mit dem großen Knopf „Kamera“ unten",
      "Die Wechsel sind weich",
      "Beim Aussteigen kommt die vorherige Parkkamera zurück",
    ],
  },
  {
    version: "0.60",
    at: "3. Dez 2026, 06:26 Uhr",
    title: "Zu Fuß: Ego-Ansicht und Hinweistafel",
    items: [
      "Neuer Knopf „Zu Fuß“ in der Stadt",
      "Kollision",
      "Im Park tippst du beim Gehen",
      "Nacht ist in der Stadt nur leicht",
      "Neue 3D-Hinweistafel aus Holz mit bunten Zetteln",
    ],
  },
  {
    version: "0.59",
    at: "3. Dez 2026, 04:45 Uhr",
    title: "Feedback-Tafel im Erlebnispark",
    items: [
      "Neuer Knopf „Feedback“ in der Leiste",
      "Die Kommentare kommen aus dem echten Park",
      "Drei Kategorien",
      "„Zeigen“ fliegt zum Thema",
      "Am Handy ist die Tafel ein Fenster",
    ],
  },
  {
    version: "0.58",
    at: "3. Dez 2026, 04:29 Uhr",
    title: "Strecken bauen wie in RCT",
    items: [
      "Der Streckeneditor zeigt am Streckenende einen 3D-Geist",
      "Neue Teile",
      "Schwung wie bei RCT",
      "Setzen: Teil wählen",
      "Automatisch schließen nimmt Kettenlifte nur",
    ],
  },
  {
    version: "0.57",
    at: "3. Dez 2026, 03:43 Uhr",
    title: "Fertige Achterbahnen",
    items: [
      "Fünf fertige Achterbahnen zum Auswählen im Tab",
      "Ein Klick setzt die ganze Bahn",
      "Die Werte sind schon beim Setzen bekannt",
      "Spielstände bleiben kompatibel",
    ],
  },
  {
    version: "0.56",
    at: "3. Dez 2026, 03:33 Uhr",
    title: "Der große Erlebnispark",
    items: [
      "Der Erlebnispark ist jetzt ein richtiger Freizeitpark",
      "auf die Mitte der 3×3 Fläche klicken",
      "Neuer Preis passend zur Größe",
      "Nachts leuchten Laternen",
      "Alte Spielstände",
    ],
  },
  {
    version: "0.55",
    at: "3. Dez 2026, 01:28 Uhr",
    title: "Neues Gehege-Panel",
    items: [
      "Das Gehege-Panel hat Tabs im Stil",
      "Tiere: Liste mit gezeichneten Porträts",
      "Die restlichen Emoji im Gehege-Panel",
      "Gedankenblasen und Tiersymbole der Besucher sind deutlich",
      "Funktioniert auch am Handy und in allen",
    ],
  },
  {
    version: "0.54",
    at: "3. Dez 2026, 01:17 Uhr",
    title: "Erlebnispark und gezeichnete Symbole",
    items: [
      "Der Tierpark heißt jetzt überall „Erlebnispark“",
      "Statt Emoji gibt es gezeichnete Symbole",
      "Warteschlangen sehen mehr nach RCT",
      "Das Eintritts-Panel ist kompakter und wird unten",
    ],
  },
  {
    version: "0.53",
    at: "3. Dez 2026, 01:01 Uhr",
    title: "Warteschlangen, breite Wege und Eintrittspreis",
    items: [
      "Achterbahn-Stationen bekommen automatisch eine Warteschlange",
      "Auch an Ständen bilden sich kleine Schlangen",
      "Neues Wegwerkzeug „↔️ Breiter Weg“",
      "Eintrittspreis",
      "Die Park-Bauleiste springt beim Werkzeug-Wählen",
    ],
  },
  {
    version: "0.52",
    at: "20. Nov 2026, 03:13 Uhr",
    title: "Achterbahnen und einstellbare Preise",
    items: [
      "Neu im Tierpark-Baumenü",
      "Jede Bahn hat Schienen",
      "Zustände Geschlossen, Testfahrt und Geöffnet",
      "„🎥 Mitfahren“",
      "Preise einstellen",
    ],
  },
  {
    version: "0.51",
    at: "20. Nov 2026, 01:58 Uhr",
    title: "Gehege-Bau-Modus direkt im Tierpark",
    items: [
      "Die eigene Gehege-Innenansicht ist weg",
      "Neu im Panel",
      "Gehege sehen im Park jetzt so",
      "Streicheln, Spielen, Füttern und Tierarzt zeigen Herzen",
      "Bestehende Spielstände übernehmen ihre Einrichtung 1:1 ins",
    ],
  },
  {
    version: "0.50",
    at: "20. Nov 2026, 01:12 Uhr",
    title: "Grafikstile: Pixel-Art und Comic",
    items: [
      "Neu in Nachfrage & Einstellungen",
      "Pixel-Art",
      "Comic: Cel-Shading mit harten Lichtstufen",
      "Tag, Dämmerung und Nacht funktionieren in allen",
      "Auf „Niedrig“ werden die Pixel etwas größer",
    ],
  },
  {
    version: "0.49",
    at: "20. Nov 2026, 00:25 Uhr",
    title: "Fix: Gehege-Innenansicht lässt sich wieder verlassen",
    items: [
      "Gehege-Innenansicht lässt sich wieder verlassen",
      "Startet eine Ansicht doch einmal",
      "Esc geht Schritt für Schritt zurück",
      "Die Kopfleisten von Tierpark und Innenansicht halten",
    ],
  },
  {
    version: "0.48",
    at: "19. Nov 2026, 23:32 Uhr",
    title: "Tierpark als eigenes Level",
    items: [
      "Neu in der Kategorie Zoo",
      "Im Park baust du wie in Zoo",
      "Bewohner aus der Stadt kommen zu Besuch",
      "Wie viele kommen",
      "Gehege, Innenansicht, Tierhandlung, Streicheln",
    ],
  },
  {
    version: "0.47",
    at: "19. Nov 2026, 21:05 Uhr",
    title: "Zoo mit Tiergehegen",
    items: [
      "Neue Baukategorie Zoo",
      "Tierhandlung mit 17 Arten aus vier Herkünften",
      "Raubtiere wie Löwe",
      "Innenansicht jedes Geheges",
      "Nachwuchs mit Familiennamen",
    ],
  },
  {
    version: "0.46",
    at: "19. Nov 2026, 19:31 Uhr",
    title: "Schlankes Baumenü, näher ranzoomen",
    items: [
      "Baumenü viel flacher",
      "Obere Leiste schlanker und eleganter",
      "Viel näher zoomen",
      "Nacht und Meer auf Handys",
      "Neuigkeiten zeigen jetzt Datum und Uhrzeit",
    ],
  },
  {
    version: "0.45",
    at: "19. Nov 2026, 16:27 Uhr",
    title: "Neues Baumenü, hellere Nacht, Auftragstafel",
    items: [
      "Baumenü mit Icon-Leiste unten",
      "Schnellknöpfe für Strom- und Wasserleitungen",
      "Nacht nur noch leicht dunkler",
      "Mehr Leben",
      "Neue Auftragstafel",
    ],
  },
  {
    version: "0.44",
    at: "18. Nov 2026, 01:39 Uhr",
    title: "Musik, Stadtleben und mehr Tempo",
    items: [
      "Dynamische Musik, die sich mit der Tageszeit",
      "Klang-Einstellungen",
      "Stadtränge vom Außenposten bis zur Metropole",
      "Deutlich weniger Rechenzeit pro Bild",
    ],
  },
  {
    version: "0.43",
    at: "17. Nov 2026, 12:08 Uhr",
    title: "Hafen am Ufer, Leitungen klarer",
    items: [
      "Hafen steht auf dem Küstenfeld direkt",
      "Alte Speicherstände ohne Meer bekommen eine Küste",
      "Strom- und Wasserleitungen",
      "Versorgt ist ein Gebäude",
    ],
  },
  {
    version: "0.42",
    at: "17. Nov 2026, 02:08 Uhr",
    title: "Hafen, Meer und Handel im Feinschliff",
    items: [
      "Hafen mit Kai",
      "Flughafen mit Startbahn-Markierungen",
      "Hügel und Küste",
      "Handelspanel zeigt Route",
      "Neue Aufträge: Hafenstadt und Logistik-Verbund",
    ],
  },
  {
    version: "0.41",
    at: "17. Nov 2026, 01:25 Uhr",
    title: "Hafen, Hügel und Strandglück",
    items: [
      "Neuer Hafen unter Verkehr",
      "Hafen handelt in großen",
      "Export sättigt den Markt",
      "Neue Karten haben sanfte Hügel",
      "Häuser nah am Strand machen die Bewohner",
    ],
  },
  {
    version: "0.40",
    at: "16. Nov 2026, 13:48 Uhr",
    title: "Stadt im Konzeptlicht",
    items: [
      "Beleuchtung, Himmel, Meer und Gelände folgen",
      "Nachts bleibt die Karte nur etwas dunkler",
      "Grafikqualität unter Nachfrage",
      "Neue Städte starten morgens",
    ],
  },
  {
    version: "0.39",
    at: "8. Nov 2026, 14:52 Uhr",
    title: "Aufträge im Blick & neues Baumenü",
    items: [
      "Der aktuelle Auftrag steht jetzt immer oben",
      "Erledigte Aufträge werden groß gefeiert",
      "Das Baumenü ist nach Kategorien sortiert",
    ],
  },
  {
    version: "0.38",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Stabiler Bau & Handy",
    items: [
      "Straßen und Zonen überschreiben keine Gebäude",
      "Abriss von Gebäuden fragt",
      "Koop übernimmt Biom und Wald",
    ],
  },
  {
    version: "0.37",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Nachtlicht & Laternen",
    items: [
      "Nachts ist die Stadt dunkel",
      "Laternen baust du unter Versorgung",
    ],
  },
  {
    version: "0.36",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Werte immer im Blick",
    items: [
      "Die Statusleiste ist standardmäßig sichtbar",
      "Hover oder Klick auf einen Wert erklärt",
    ],
  },
  {
    version: "0.35",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Solo oder Koop wählen",
    items: [
      "Neue Stadt",
      "Gespeicherte Städte haben Solo- und Koop-Buttons",
    ],
  },
  {
    version: "0.34",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Karten & Biome",
    items: [
      "Beim Anlegen",
      "Kartenvorschau zeigt die Landschaft vor dem Start",
      "Terrain-Generation mit Fjorden",
    ],
  },
  {
    version: "0.33",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Stadt im Rhythmus",
    items: [
      "Rushhour morgens und abends",
      "Nachts ruhiger, mit Scheinwerfern und Straßenlaternen",
    ],
  },
  {
    version: "0.32",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Bauernhof ausbauen",
    items: [
      "Höfe starten mit Getreide",
      "Anbau ist von außen sichtbar",
      "Tiere und Verbesserungen erhöhen die Nahrung",
    ],
  },
  {
    version: "0.31",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Bessere Autos",
    items: [
      "Limousine, Kleinwagen, Kombi und Transporter haben eigene",
    ],
  },
  {
    version: "0.30",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Tag, Nacht und Fußgänger",
    items: [
      "Gemeinsamer Tag-Nacht-Zyklus für Solo und Koop",
      "Hell und dunkel wechseln",
      "Bewohner laufen auf dem Gehweg",
    ],
  },
  {
    version: "0.29",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Drehen und Nahzoom",
    items: [
      "Neuer Schauen-Modus Drehen neben Verschieben: Ziehen orbitiert",
      "Doppelklick oder Doppeltipp auf ein Gebäude zoomt",
    ],
  },
  {
    version: "0.28",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Feedback und Atmosphäre",
    items: [
      "Kurze Sounds beim Bauen",
      "Neue Gebäude poppen kurz",
      "Schule, Klinik und Co",
      "Auftrags-Toasts und die Kasse reagieren sichtbarer",
      "Im Baumodus hängt ein Hinweis am Zeiger",
    ],
  },
  {
    version: "0.27",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Testbericht-Fixes",
    items: [
      "Gebäude gehen vor Autos bei der Lupe",
      "Verschieben endet beim Wechseln des Werkzeugs",
      "Straßen mit Lücke werden verweigert",
      "Löschen fragt nach und räumt lokal plus",
      "Escape schließt Städte und Neuigkeiten",
    ],
  },
  {
    version: "0.26",
    at: "4. Nov 2026, 18:28 Uhr",
    title: "Flughafen: Strom, Wasser, Nahrung",
    items: [
      "Der Flughafen gilt als versorgt",
      "Nahrung ist ein stadtweiter Vorrat",
    ],
  },
  {
    version: "0.25",
    at: "4. Nov 2026, 18:26 Uhr",
    title: "Städtemenü",
    items: [
      "Das Startmenü ist klarer",
      "Gespeicherte Städte zeigen Einwohner und zuletzt gespielt",
      "Eine leere Liste erklärt",
    ],
  },
  {
    version: "0.24",
    at: "4. Nov 2026, 17:49 Uhr",
    title: "Leitungen, Flughafen, Nahrung",
    items: [
      "Strom und Wasser folgen dem Raster",
      "Ein Haus direkt neben Kraftwerk oder Wasserwerk",
      "Neuer Flughafen",
      "Nahrung kommt vom Bauernhof",
      "Getreide ist günstig im Import",
    ],
  },
  {
    version: "0.23",
    at: "4. Nov 2026, 17:17 Uhr",
    title: "Handy und Tablet",
    items: [
      "Auf schmalen Bildschirmen klappen Menü",
      "Unten liegen kleine Buttons für Bauen",
      "Am großen Bildschirm bleibt die Oberfläche",
    ],
  },
  {
    version: "0.22",
    at: "4. Nov 2026, 17:01 Uhr",
    title: "Eigene Städte, Chat, Koop",
    items: [
      "Jede Stadt hat einen eigenen Speicherplatz",
      "Nach dem Erstellen und nach dem Speichern",
      "Im Chat lassen sich die Nachrichten scrollen",
      "Wenn jemand den Tab schließt",
    ],
  },
  {
    version: "0.21",
    at: "4. Nov 2026, 16:39 Uhr",
    title: "Automatisch speichern",
    items: [
      "Eigene Städte speichern sich alle zwei Minuten",
      "Rechts unten erscheint kurz „Stadt gespeichert“",
    ],
  },
  {
    version: "0.20",
    at: "4. Nov 2026, 16:36 Uhr",
    title: "Städtemenü, Verschieben, Koop-Zeiger",
    items: [
      "Im Städtemenü steht zuerst dein Name",
      "Unter Schauen gibt es Verschieben",
      "Im Koop siehst du den Zeiger",
    ],
  },
  {
    version: "0.19",
    at: "4. Nov 2026, 16:28 Uhr",
    title: "Chat, Städtemenü, Baumenü",
    items: [
      "Rechts oben gibt es Chat",
      "Im Koop schreibt ihr euch über denselben",
      "Das Städtemenü hat oben ein X",
      "Abriss und Aufschütten stehen unter Gelände",
      "Im Städtemenü stehen laufende Koop-Räume grün",
    ],
  },
  {
    version: "0.18",
    at: "4. Nov 2026, 14:15 Uhr",
    title: "HUD ohne Überlappung",
    items: [
      "Aufgabe, Menü, Spielerliste und Inspektor liegen nebeneinander",
      "Die Spielerliste und die Lupe teilen",
    ],
  },
  {
    version: "0.17",
    at: "4. Nov 2026, 14:15 Uhr",
    title: "Level-Koop und Spielerliste",
    items: [
      "Die Aufgabe bleibt oben rechts sichtbar",
      "Jedes Level geht auch zu zweit",
      "Beim ersten Besuch fragt das Spiel",
    ],
  },
  {
    version: "0.16",
    at: "4. Nov 2026, 14:15 Uhr",
    title: "Level-Modus",
    items: [
      "Im Menü Städte gibt es zehn Level",
      "Jedes Level hat eine klare Aufgabe",
      "Freies Bauen und Koop bleiben wie sie",
    ],
  },
  {
    version: "0.15",
    at: "3. Nov 2026, 18:10 Uhr",
    title: "Aufträge und Nachfrage",
    items: [
      "Links unten liegt immer ein Auftrag",
      "Die Stadt bekommt einen Rang",
      "Ab 25 Nachfrage gibt es beim Bauen",
    ],
  },
  {
    version: "0.14",
    at: "3. Nov 2026, 17:45 Uhr",
    title: "Runde Küste",
    items: [
      "Die Inselkante ist gerundet",
      "Eine Böschung geht unter die Wellen",
    ],
  },
  {
    version: "0.13",
    at: "3. Nov 2026, 17:08 Uhr",
    title: "Runde Insel, dichtes Ufer",
    items: [
      "Die Insel ist eine Küste mit Buchten",
      "Das Meer bleibt unter dem Boden",
    ],
  },
  {
    version: "0.12",
    at: "3. Nov 2026, 17:00 Uhr",
    title: "Meer, Modelle, Aufschütten",
    items: [
      "Um die Insel liegt Meer",
      "Wohnhäuser, Läden, Fabriken und öffentliche Gebäude",
      "Aufschütten macht aus einem Wasserfeld Land",
      "Das Baumenü und dieser Verlauf sind neu",
    ],
  },
  {
    version: "0.11",
    at: "3. Nov 2026, 16:46 Uhr",
    title: "Insel und Kasse",
    items: [
      "Neue Städte liegen auf einer Insel",
      "Wohnhäuser zahlen Steuern",
      "Unter der Kasse steht",
    ],
  },
  {
    version: "0.10",
    at: "3. Nov 2026, 16:20 Uhr",
    title: "Brücken, Jobs, einzelne Häuser",
    items: [
      "Brücken über Wasser",
      "Strom und Wasser lassen sich über Straßen",
      "Einzelne Häuser, Läden und Fabriken statt",
      "Arbeitslose stellt man im Betrieb",
    ],
  },
  {
    version: "0.9",
    at: "3. Nov 2026, 15:30 Uhr",
    title: "Stadt, Netze, Speicher",
    items: [
      "Häuser zeigen Familien",
      "Eine Leitung versorgt eine zusammenhängende Häusergruppe",
      "Städte lassen sich speichern",
    ],
  },
];

const MONTHS: Record<string, number> = { Jan: 1, Feb: 2, "Mär": 3, Mar: 3, Apr: 4, Mai: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Okt: 10, Nov: 11, Dez: 12 };

/** "19. Nov 2026, 16:27 Uhr" → "2026-11-19T16:27+01:00" (Berlin time; the patch notes are all CET). */
export function noteIso(at: string): string | null {
  const m = /^(\d{1,2})\.\s*([A-Za-zä]{3})\w*\.?\s+(\d{4}),\s*(\d{1,2}):(\d{2})/.exec(at);
  const month = m ? MONTHS[m[2]] : undefined;
  if (!m || !month) return null;
  const pad = (n: number | string) => String(n).padStart(2, "0");
  return `${m[3]}-${pad(month)}-${pad(m[1])}T${pad(m[4])}:${m[5]}+01:00`;
}

/** Newest first, whatever order the list above is written in (stable for equal times). */
export function sortedNotes(notes: PatchNote[] = CHANGELOG): PatchNote[] {
  const time = (note: PatchNote) => Date.parse(noteIso(note.at) ?? "") || 0;
  return notes.map((note, index) => ({ note, index })).sort((a, b) => time(b.note) - time(a.note) || a.index - b.index).map((entry) => entry.note);
}
