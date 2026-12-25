export interface PatchNote {
  version: string;
  at: string;
  title: string;
  items: string[];
}

export const CHANGELOG: PatchNote[] = [
  {
    version: "0.172.0",
    at: "25. Dez 2026, 02:10 Uhr",
    title: "Haus-Upgrades, Baustellen-Auto & Gelände-Kategorie",
    items: [
      "Haus-Upgrades: Pool, Gewächshaus, Pavillon, Carport & Solar realistisch skaliert.",
      "Baustellen-Auto fährt zum Haus, parkt dort und kehrt danach zurück.",
      "Live-Baustelle: 2–3 Min. in 3 Phasen mit Bauarbeitern.",
      "Eigener Tab „Gelände“: Aufschütten, Anheben, Einebnen, Abriss.",
    ],
  },
  {
    version: "0.171.0",
    at: "24. Dez 2026, 23:55 Uhr",
    title: "Park-Proportionen, Achterbahn-Gäste, Personal & Klick-Fix",
    items: [
      "Fahrgeschäfte & Sitzpositionen: Realistische Proportionen bei Karussell, Autoscooter, Riesenrad & Aussichtsturm – Gäste sitzen tief im Sattel/Wagen ohne Schweben oder Clipping ins Dach.",
      "Achterbahn-Fahrgäste & Park-Personal: Achterbahn-Wagen nutzen jetzt dieselben hochwertigen Besucher-Modelle wie draußen; Hausmeister, Mechaniker, Künstler, Ranger & Polizei sind schlank auf Besuchergröße skaliert.",
      "Stadt-Klick-Fix: Tipp aufs Wohnhaus öffnet immer das Haus-Overlay; nur ein direkter 3D-Tipp auf die Bewohner-Figur öffnet das Bewohner-Overlay.",
      "Park-Performance: Schatten kleiner Deko-Props deaktiviert, leere InstancedMeshes & GPU-Buffer-Uploads übersprungen, Mobile-DPR auf 1,25× optimiert.",
    ],
  },
  {
    version: "0.170.0",
    at: "24. Dez 2026, 17:18 Uhr",
    title: "Sinn-Check, Performance-Schub & Feinschliff",
    items: [
      "Solaranlagen & Quests: Solaranlagen auf Wohnhäusern versorgen jetzt wirklich direkt im Stromnetz (+4 Strom), und Polizei, Baufirma, Haus-Upgrade & Spedition folgen logisch im Mittelspiel statt erst nach Hafen/Flughafen.",
      "Performance (Desktop & Mobile): Reduzierte Schatten-Draw-Calls (-111k Dreiecke/Frame auf Desktop), Mobile-DPR-Anpassung (1,25×), gedrosselte Hintergrund-Animationen auf schwachen Geräten und sauberer Composer-Dispose ohne GPU-Leaks.",
      "Brückenrampen & Stadtwiese: Geländer und Steinbrüstungen auf Brückenauffahrten folgen jetzt sauber der Rampenneigung; Grasbüschel leuchten in warmem Wiesengrün ohne dunkle Selbstschatten.",
      "Tests: Alle 17 Simulations- und Fortschrittstests inkl. progress-tests und flach-tests laufen wieder komplett grün.",
    ],
  },
  {
    version: "0.169.0",
    at: "24. Dez 2026, 16:37 Uhr",
    title: "Wasser-Material, Hafen & Boote, Flughafen & Welt-Details",
    items: [
      "Wasser & Ozean: Einheitlicher Multi-Scale-Shader mit winkelstabilem Fresnel auf allen Zoomstufen (Tag & Nacht) ohne Farb- oder Mustersprünge.",
      "Hafen & Boote: Massive Kaimauer bis ins Wasser mit Fendern, Pollern, Containern, Kran & warmen Laternen sowie detaillierte Fracht-, Ausflugs-, Fisch- und Segelboote sauber auf der Wasserlinie.",
      "Flughafen & Flugzeuge: Modernes Glas-Terminal, schräge Tower-Kanzel, Jetway, Vorfeldfahrzeuge & Landebahn-Befeuerung; Jets mit gepfeilten Flügeln, Winglets, Triebwerken, Fahrwerk & blinkenden Positionslichtern.",
      "Binnenufer, Brücken & Stadtwiese: Geglättete See-Ufer ohne Sanduhr-Ecken, klare Brücken-Geländer & Pfeiler, abgerundete Straßenenden und sanft wiegende Grasbüschel.",
    ],
  },
  {
    version: "0.168.0",
    at: "24. Dez 2026, 15:43 Uhr",
    title: "Baufirma, 5 Haus-Upgrades, Bauernhof-Arbeiter & neue Quests",
    items: [
      "Baufirma & Bauarbeiter: Neues 3D-Bauhof-Gebäude (Bauwagen, gelber Mini-Bagger, Baustoffe) mit bis zu 4 Bauarbeitern und klarem Engpass-Hinweis im Haus-Inspector.",
      "5 sichtbare Haus-Upgrades: Garten-Pool (Baden & Sonnenliege, +Miete/+Stimmung), Solaranlage (+Strom), Pavillon (+Stimmung/+Miete), Carport & Gewächshaus (+Nahrung) inkl. Baustellen-Phase mit Schutzhelm-Arbeiter.",
      "Bauernhof-Arbeiter: Sichtbare 3D-Arbeiter in Latzhose & Strohhut pflegen und ernten tagsüber draußen entlang der Feldreihen.",
      "Neue Stadt-Quests: Aufträge für Polizei, Spedition, Baufirma und das erste fertige Haus-Upgrade (abwärtskompatibel zu bestehenden Spielständen).",
    ],
  },
  {
    version: "0.167.0",
    at: "24. Dez 2026, 14:53 Uhr",
    title: "Lebendige Stadt, Polizei-Einsätze & Personal-Overhaul",
    items: [
      "Tagesrhythmus & Gartenleben: Bewohner gehen morgens zur Arbeit/Schule und grillen, gärtnern oder plaudern abends mit Rauch & Glut im Garten (anklickbar im Inspector).",
      "Autounfälle & 3D-Polizei: Seltene Unfälle (+ „Unfall testen“) mit Blaulicht-Streifenwagen, Stau und Warnung bei fehlender oder überlasteter Polizeiwache.",
      "Park-Streitereien & Personal: 3D-Schlägereien (+ „Streit testen“) mit Schlichten/Polizei rufen, klarere 3D-Uniformen für Putzkraft, Mechaniker & Künstler sowie auf Wegen patrouillierende Ranger.",
      "Nacht- & Fahrgeschäft-Feinschliff: Besseres Mondlicht, ruhige unbesetzte Autoscooter mit tief im Cockpit sitzenden Fahrern und korrigiertes Toast-Layout.",
    ],
  },
  {
    version: "0.166.0",
    at: "24. Dez 2026, 14:20 Uhr",
    title: "Hinterhöfe, schärferes Anti-Aliasing, Park-Feinschliff, schlauere NPCs & Autoscooter-Physik",
    items: [
      "Wohnhäuser: Abwechslungsreiche Hinterhöfe & Gärten (Zäune, Hecken, Terrassen, Sonnenschirm-Tische, Hochbeete, Bäume, Gartenhäuser & Grillbänke).",
      "Schärfere Fernansicht & Post-Processing: Multisample-Render-Target (MSAA), Mipmaps/Anisotropie, 2048er-Schatten, distanzabhängiger Dunst & ausgewogeneres Grading/Bloom.",
      "Erlebnispark aufgewertet: Neue Sandstein-/Kieswege, sattere Wiesen, blühende Buschinseln & Wegeleuchten entlang der Promenaden.",
      "Natürlicheres Verhalten: Stadt-Passanten mit Ausweichschritten & Schaufenster-/Parkpausen; Parkbesucher mit eigenen Vorlieben, Warteschlangen-Wechsel & Hunger-/Durst-Planung.",
      "Autoscooter mit echter 2D-Kollisions- & Ramm-Physik: gezieltes Anfahren, elastischer Abprall ohne Clipping, Arena-Bande, Kontakt-Funken & mitwippende Fahrer.",
    ],
  },
  {
    version: "0.165.0",
    at: "24. Dez 2026, 13:29 Uhr",
    title: "Flachgeschäfte, Ranger & Tiere, mehr Animationen & Straßenkurven",
    items: [
      "Flachgeschäfte neu gestaltet: Riesenrad mit offenen Speichen & aufrechten Gondeln, Fachwerk-Turm, Baldachin-Karussell & frei kurvende Autoscooter inkl. sichtbarer Fahrgäste.",
      "Gehege-Ranger mit klarer Khaki-Uniform, breitem Safari-Hut, Rucksack & Futtereimer sowie überarbeitete 3D-Tiere.",
      "Lebendigeres Tier- & NPC-Verhalten (Grasen, Ruhen, Neugier am Zaun, Herdenabstand, Umschauen) und individuelle prozedurale Animationen (Bäume, Flaggen, Boote, Lichterketten).",
      "Straßenkurven & Küstenstraßen-Übergänge sauber korrigiert.",
    ],
  },
  {
    version: "0.164.0",
    at: "24. Dez 2026, 12:33 Uhr",
    title: "Speditions-Sprung, neue Overlays, Parkschild-Symbole & Ufer-Fix",
    items: [
      "Spedition: Fahrer anklickbar — Kamera springt direkt zum LKW (oder ins Depot).",
      "Neue Overlays für Stimmung, Dienst-Abdeckung & Logistik mit kompakter Legende.",
      "Neues Arbeitslosen-Symbol & alle schwebenden Symbole einheitlich im scharfen Parkschild-Stil.",
      "Weiße Ufer-/Brückennaht geschlossen & Stromleitungen um Hafen und Brücke aufgeräumt.",
    ],
  },
  {
    version: "0.163.0",
    at: "24. Dez 2026, 12:15 Uhr",
    title: "Besucher auf Flachgeschäften, Park-UI & NPCs",
    items: [
      "Flachgeschäfte: Besucher als echte Figuren auf Karussell, Riesenrad, Autoscooter & Turm; Einsteigen sofort statt nach einer Runde.",
      "Park: „Zuletzt“-Reiter entfernt, Kopfleiste auf dem iPhone ohne abgeschnittenes €/Tag.",
      "NPCs verschwinden nicht mehr mitten auf Weg oder Straße.",
      "Bäume ohne klobige dunkle Stammsockel.",
    ],
  },
  {
    version: "0.162.0",
    at: "24. Dez 2026, 02:38 Uhr",
    title: "Schicker Login- & Ladebildschirm, anklickbare Autos, Besucher auf Flachgeschäften",
    items: [
      "Login- & Ladebildschirm im Parkschild-Studio-Look: Eintrittskarte vor der sichtbaren 3D-Riesenrad-Szene.",
      "Autos auf der Straße wieder anklick- und antippbar (Desktop & Touch).",
      "Besucher sitzen sichtbar auf Karussell, Riesenrad, Autoscooter & Co.",
      "Alle Patchnotes kompakt: kurze Stichpunkte statt langer Textblöcke.",
    ],
  },
  {
    version: "0.161.1",
    at: "24. Dez 2026, 01:24 Uhr",
    title: "Laternen immer neben der Straße oder frei",
    items: [
      "Straßenlaternen nie auf der Fahrbahn.",
    ],
  },
  {
    version: "0.161.0",
    at: "24. Dez 2026, 01:21 Uhr",
    title: "Freie Stromleitungen über Straßen, flüssige Zebrastreifen-NPCs, Vorgärten & Uferdetails",
    items: [
      "Stromleitungen ohne Pfosten auf der Fahrbahn.",
      "Flüssige Zebrastreifen-Übergänge & besseres NPC-Verhalten.",
      "Wohn- & Gewerbe-Vorgärten.",
      "See- & Uferdetails.",
    ],
  },
  {
    version: "0.160.0",
    at: "24. Dez 2026, 00:59 Uhr",
    title: "Nacht-Renderer-Stabilität, synchrones Park-Klima & grüne Testsuiten",
    items: [
      "Desktop-Nacht-Glitch behoben.",
      "Synchronisierte Park-Nachtstimmung.",
      "Besucher-Cap & Testsuiten komplett grün.",
    ],
  },
  {
    version: "0.159.0",
    at: "24. Dez 2026, 00:25 Uhr",
    title: "RCT3-Besucher-Luftballons & Stadt-Straßendetails im Parkschild-Stil",
    items: [
      "RCT3-Luftballons für Parkbesucher.",
      "Stadt-Straßendetails & Parkschild-Stadtmöbel.",
      "Mobile-Feinschliff im Zu-Fuß-Modus.",
    ],
  },
  {
    version: "0.158.1",
    at: "23. Dez 2026, 23:45 Uhr",
    title: "Hotfix: Weicher Studio-Schornstein-Rauch jetzt live",
    items: [
      "Weicher Studio-Rauch aus Schornsteinen ist jetzt live.",
      "Simulationstests für die kombinierte Versorgungsleitung aktualisiert.",
    ],
  },
  {
    version: "0.158.0",
    at: "23. Dez 2026, 23:37 Uhr",
    title: "Erlebnispark-Dressing im RCT3-Flair, Abend-/Nachtstimmung & Mobile-Zu-Fuß-Feinschliff",
    items: [
      "Erlebnispark-Dressing im Parkschild-Stil.",
      "Gemütlichere Abend- & Nachtstimmung in Park und Stadt.",
      "Mobile-UX im Zu-Fuß-Modus repariert.",
      "Weicher Studio-Rauch aus Schornsteinen.",
    ],
  },
  {
    version: "0.157.0",
    at: "23. Dez 2026, 23:05 Uhr",
    title: "Alle 5 Biome im Studio-Diorama-Look & End-to-End-Release-QA",
    items: [
      "Alle 5 Karten-Biome.",
      "Biom-Veredelung im Detail.",
      "Die Lobby-Kartenvorschau spiegelt nun für jedes Biom die echten Wasser.",
      "Kompletter End-to-End-QA-Check auf Mobile (375×812) und Desktop durch Lobby, Stadt, Park und Hafen mit 0 Fehlern bestanden.",
    ],
  },
  {
    version: "0.156.0",
    at: "23. Dez 2026, 22:56 Uhr",
    title: "Studio-Natur (Bäume & Moos-Felsen), Heißluftballons, Abend-Glühwürmchen & Einstellungs-Feinschliff",
    items: [
      "Handgemachte Studio-Diorama-Natur auf der gesamten Insel.",
      "Lebendiger Himmel & Abendmagie.",
      "Einstellungs-Menü & Desktop-Zoom-Leiste repariert.",
    ],
  },
  {
    version: "0.155.0",
    at: "23. Dez 2026, 22:37 Uhr",
    title: "Brücken, Erlebnispark-Tor, Einschienenbahn-Stationen & Zu-Fuß-Feinschliff",
    items: [
      "3×3-Erlebnispark-Stadteingang im Parkschild-Studio-Look.",
      "Brücken & Einschienenbahn-Stationen veredelt.",
      "Studio-Parkplatz mit rot-weißer Einfahrtsschranke.",
      "Zu-Fuß-Modus mit sanftem, bewegungsreduktions-freundlichem Schritt-Wippen.",
      "Balance-Test deterministisch repariert (fester Map-Seed und stabile Holz-Anlaufphase).",
    ],
  },
  {
    version: "0.154.0",
    at: "23. Dez 2026, 22:17 Uhr",
    title: "Regen- & Goldene-Stunde-Atmosphäre, Studio-Wohnen & Gewerbe und Performance-Feinschliff",
    items: [
      "Lebendige Regen-Atmosphäre & Plätscher-Ringe.",
      "Goldene Stunde & Morgenlicht verfeinert.",
      "Wohnen & Gewerbe komplett auf Studio-Niveau (Stufen 1–5+).",
      "Performance- & Speicher-Audit.",
    ],
  },
  {
    version: "0.153.0",
    at: "23. Dez 2026, 21:36 Uhr",
    title: "Holzfäller-Sägewerk, Studio-Fabriken, 3D-LKW-Fracht & lebendiger Startscreen",
    items: [
      "Holzfäller-Sägewerk mit rotierendem Kreissägeblatt.",
      "Studio-Industrie & Fabriken (Stufen 1–5+).",
      "Speditions-LKWs mit unverwechselbarer 3D-Fracht & Nacht-Scheinwerfern.",
      "Veredelter Startscreen mit Riesenrad-Atmosphäre.",
    ],
  },
  {
    version: "0.152.0",
    at: "23. Dez 2026, 21:03 Uhr",
    title: "Studio-Boote mit Kielwasser & Positionslichtern, Küstenleben, Tauch-Atmosphäre & Mobile-QoL",
    items: [
      "Studio-Forschungsboote & Hafenflotte.",
      "Seidige Kielwasser- & Heckwellen-Spur.",
      "Lebendige Küste & Strand-Atmosphäre.",
      "Magische Unterwasser- & Tauch-Szene plus Mobile-QoL (375×812).",
    ],
  },
  {
    version: "0.151.0",
    at: "23. Dez 2026, 20:37 Uhr",
    title: "Studio-Achterbahn, 3D-Park-Stände, lebendige Gehege & sanfter Audio-Feinschliff",
    items: [
      "Achterbahn auf Studio-Niveau.",
      "Unverwechselbare 3D-Park-Stände & Nachtstimmung.",
      "Veredelte Tiergehege & organisches Tier-Leben.",
      "Dezenter Audio-Feinschliff.",
    ],
  },
  {
    version: "0.150.0",
    at: "23. Dez 2026, 20:00 Uhr",
    title: "Natur & Insel-Atmosphäre, Studio-Wahrzeichen, Fahrzeuge & taktiler Bau-Juice",
    items: [
      "Vielfältige Diorama-Natur & sanftes Wind-Wiegen.",
      "Lebendige Insel- & Himmels-Atmosphäre.",
      "Studio-Wahrzeichen & Fahrzeuge.",
      "Taktiler Bau- & Abriss-Juice in 3D.",
    ],
  },
  {
    version: "0.149.0",
    at: "23. Dez 2026, 19:35 Uhr",
    title: "Studio-Erlebnispark, Stadtpark-Springbrunnen, Sondergebäude & Wasserleben",
    items: [
      "Erlebnispark-Personal auf Studio-Niveau.",
      "Studio-Fahrgeschäfte & Park-Nachtstimmung.",
      "Stadtpark & Sondergebäude neu gebaut.",
      "Lebendigeres Wasserleben.",
    ],
  },
  {
    version: "0.148.0",
    at: "23. Dez 2026, 19:04 Uhr",
    title: "Studio-Kerngebäude, animierter Hafenkran & Mobile-Zu-Fuß-Feinschliff",
    items: [
      "Kerngebäude auf Studio-3D-Niveau.",
      "Handgefertigter Studio-Hafen & schwenkender Kran.",
      "Mehr lebendige Welt- & Park-Animationen.",
      "Mobile-First-Person-Fix.",
    ],
  },
  {
    version: "0.147.0",
    at: "23. Dez 2026, 18:34 Uhr",
    title: "Studio-3D-Upgrade, lebendige Gebäude-Animationen, individuelle Bewohner & Liefer-Feedback",
    items: [
      "Detailliertere 3D-Modelle im Diorama-Stil.",
      "Lebendige, performante 3D-Animationen (Instancing).",
      "Menschlichere, individuelle Bewohner & Park-Besucher.",
      "Sichtbares 3D-Liefer-Feedback & klares Bau-QoL.",
    ],
  },
  {
    version: "0.146.0",
    at: "23. Dez 2026, 00:48 Uhr",
    title: "Speditionen, Fahrer, anklickbare 3D-LKWs, runde Lieferketten & neu gegliedertes 4-Tab-Baumenü",
    items: [
      "Spedition & Fahrer.",
      "Echte fahrende 3D-LKWs auf dem Straßennetz.",
      "Anklickbare LKWs (Touch & Desktop).",
      "Runde Lieferketten & Betriebs-Transparenz.",
      "Klareres 4-Tab-Baumenü & QoL.",
    ],
  },
  {
    version: "0.145.0",
    at: "23. Dez 2026, 00:05 Uhr",
    title: "Komplett-Überarbeitung aller Screens, HUDs & Menüs im Parkschild-Stil (inkl. Blind-Review-Feinschliff)",
    items: [
      "Start, Lobby & Profilauswahl.",
      "Ladebildschirm / Seekarte.",
      "Stadt-HUD, Dock & Baumenü.",
      "Dialoge, Fortschrittsbalken & Rang-Up.",
      "Erlebnispark & Personal.",
    ],
  },
  {
    version: "0.144.0",
    at: "22. Dez 2026, 23:20 Uhr",
    title: "Industrie-Überarbeitung: Holzfällerhütten, Sägewerk, animierte Holzfäller, Bauholz, sofortige Lade-Infos & Parkschild-UI",
    items: [
      "Holzfällerhütte & Holzverarbeitung.",
      "Sichtbare 3D-Holzfäller.",
      "Holz als Bau-Ressource.",
      "Aufgewertete Fabriken & Industrie.",
      "Ladebildschirm-Infos sofort sichtbar.",
      "Parkschild-UI-Pass.",
    ],
  },
  {
    version: "0.143.0",
    at: "22. Dez 2026, 23:05 Uhr",
    title: "Stadt-Infos beim Laden, Park-Baumenü-Fix, größere Stände, neues Personal und ein aufgeräumter Achterbahn-Editor",
    items: [
      "Ladebildschirm.",
      "Park-Baumenü.",
      "Zu Fuß in der Stadt.",
      "Personal einstellen.",
      "Neue Personal-Figuren.",
      "Größere Stände.",
      "Achterbahn-Editor.",
      "Leitung oder Kraftwerk.",
      "Besucher in Ich-Sicht folgen.",
      "Erlebnispark in der Stadt bei Nacht.",
      "Feedback Board: Über der Tafel im Park steht jetzt gut lesbar „Feedback Board“, und das Fenster heißt genauso.",
    ],
  },
  {
    version: "0.142.0",
    at: "19. Dez 2026, 03:15 Uhr",
    title: "Diorama-Look mit feinen Kanten, Dach- und Straßendetails sowie tiefblauem Nachtmodus",
    items: [
      "Diorama-Perspektive & Tageslicht.",
      "Feine Architektur-Kanten.",
      "Tiefblauer Nachtmodus & fließende Tageszeiten.",
      "Dach- und Straßendetails.",
    ],
  },
  {
    version: "0.141.1",
    at: "16. Dez 2026, 18:59 Uhr",
    title: "Insel im Start-Übergang früh sichtbar, Küstenlücken geschlossen, sinnvollere Wege für Bewohner und Autos",
    items: [
      "Start-Übergang.",
      "Küste: An den abgerundeten Küstenecken blieben zwischen den seitlichen Küstenwänden kleine Keile offen.",
      "Bewohner und Autos.",
    ],
  },
  {
    version: "0.141",
    at: "16. Dez 2026, 11:36 Uhr",
    title: "Schwerere Wirtschaft, Erlebnispark ab Dorf, echte Küste im Start-Übergang, Profile über der Titelszene",
    items: [
      "Wirtschaft.",
      "Erlebnispark.",
      "Start-Übergang.",
      "Start-Übergang flüssiger.",
      "Profilauswahl.",
    ],
  },
  {
    version: "0.140",
    at: "16. Dez 2026, 02:55 Uhr",
    title: "Gebäude per langem Druck verschieben, Seekarte mit echter Insel, Koop-Extras, Fehlerjagd",
    items: [
      "Verschieben.",
      "Langer Druck auf leeren Boden oder Straße öffnet wie bisher „Zu Fuß“.",
      "iPhone: Langes Drücken markiert keinen Text mehr und zeigt kein „Kopieren“-Menü.",
      "Start-Übergang.",
      "Koop: Was ein Mitspieler gerade bauen will, siehst du live als Vorschau in seiner Farbe.",
      "Auftrags-Hinweis „Tippen für deine erste Aufgabe“ ist auf dem iPhone 11 und schmaleren Handys vollständig sichtbar.",
      "Nach allen 12 Aufträgen zeigt das Auftragsbanner das nächste Stadt-Ziel: den nächsten Rang mit Einwohnerzahl.",
    ],
  },
  {
    version: "0.139.2",
    at: "16. Dez 2026, 02:00 Uhr",
    title: "Forschungsboot lässt sich auf dem iPhone antippen, Boot liegt weiter draußen",
    items: [
      "Forschungsboot.",
      "Ist noch ein Bauwerkzeug aktiv, öffnet ein Tipp aufs Boot das Boot statt zu bauen und wechselt zur Lupe.",
      "Neue Forschungsboote erscheinen 2–3 Felder weiter draußen auf freiem Wasser statt direkt am Steg.",
    ],
  },
  {
    version: "0.139.1",
    at: "16. Dez 2026, 01:27 Uhr",
    title: "Forschungsboot lässt sich wieder antippen",
    items: [
      "Forschungsboot.",
      "Koop: Boote von Mitspielern lassen sich ebenfalls antippen und zeigen ihre Infos.",
    ],
  },
  {
    version: "0.139",
    at: "16. Dez 2026, 01:07 Uhr",
    title: "Forschungsboot und Tauchen, runde Küsten, Park mit Vorschau und Verschieben, Seekarten-Übergang, besserer Koop",
    items: [
      "Forschungsboot.",
      "Tauchen: Steht das Boot, geht es mit „Tauchen“ in die Ich-Sicht unter Wasser.",
      "Unterwasserwelt.",
      "Harpune: Zielen und schießen, Fische fliehen, Treffer landen im Laderaum (12 Plätze).",
      "Hai: Kreist erst sichtbar mit Warnung, dann schubst er dich zurück an Bord.",
      "Von oben sieht man, wo viele Fische sind.",
      "Koop: Boote und Taucher sehen alle (Server entscheidet, bis 4 Spieler).",
      "Küste: Ecken und Kanten der Land-Platten an der Küste sind jetzt abgerundet und abgeschrägt.",
      "Übergang ins Spiel.",
      "Park: Erst Vorschau, dann bauen.",
      "Park: Verschieben.",
      "Park: Stände (Essen, Getränke, Souvenirs, Toiletten) zeigen mit der Theke jetzt zum Weg statt davon weg.",
      "Alle Gebäude leiten Strom und Wasser an Nachbarn weiter.",
      "Schwarzes Brett.",
      "Neues Spiel.",
    ],
  },
  {
    version: "0.138.1",
    at: "15. Dez 2026, 23:46 Uhr",
    title: "Autos parken wirklich, Laternen zurück, weiches Nachtlicht, neues Meer, neues Park-Baumenü, Intro und Ladeübergang",
    items: [
      "Parken: Autos fahren jetzt wirklich auf Parkplätze.",
      "Straßenlaternen sind zurück im Baumenü (Versorgung → Laterne, 120 €).",
      "Nachtlicht.",
      "Meer: Neue Wasseroberfläche mit Tiefenverlauf (Lagune → Schelf → offenes Meer).",
      "Park-Baumenü neu, im Stil des Stadt-Menüs.",
      "Startbild-Intro.",
      "Übergang ins Spiel.",
      "Lobby: Beim Start gibt es kein X mehr, das auf eine leere Insel führt.",
      "Koop: Der Hinweis „Name: Geschwindigkeit 2×“ kommt jetzt zuverlässig bei allen.",
      "Achterbahn.",
    ],
  },
  {
    version: "0.138",
    at: "15. Dez 2026, 21:21 Uhr",
    title: "Neuer Parkschild-Look, Koop bis 4 Spieler, Gebäude drehen, Bänke richtig, Bauen unter Schienen, Besuchergruppen, schneller",
    items: [
      "Neuer Look für Start und Menüs („Parkschild“).",
      "Koop: Jetzt bis zu 4 Spieler pro Raum (vorher 2).",
      "Erlebnispark.",
      "Bänke: Besucher sitzen jetzt richtig herum.",
      "Unter hohen Achterbahn-Schienen darf gebaut werden.",
      "Besucher kommen jetzt auch zu zweit (~28 %) oder zu dritt (~7 %).",
      "Geparkte Autos lassen sich antippen: Infofenster „Geparkt“ mit „Parkplatz: X von Y belegt“.",
      "Schneller.",
      "Nie mehr festhängen.",
      "RCT3-Tasten im Park.",
      "Kleine Fixes.",
    ],
  },
  {
    version: "0.137",
    at: "12. Dez 2026, 01:10 Uhr",
    title: "Sofort-Startbild, Zeitleiste, dunklere Nächte mit Lichtern, Parkplätze, lebendigere Stadt und Park, Dev-Menü",
    items: [
      "Schneller Start.",
      "Zeitleiste.",
      "Nacht: Stadt und Park werden nachts deutlich dunkler (tiefblauer Himmel, schwächeres Mond- und Umgebungslicht).",
      "Bewohner drehen in Sackgassen jetzt sichtbar um.",
      "Neu: Parkplatz (Stadt-Menü, 1.500 €, acht Stellplätze, Straße daneben).",
      "Mehr Bewegung.",
      "Zoo: Die Pfleger sind jetzt animiert.",
      "Gehege-Bau-Modus.",
      "Achterbahn-Klänge.",
      "Kamera: Drehen/Orbit ist ruhiger und weniger empfindlich.",
    ],
  },
  {
    version: "0.136",
    at: "11. Dez 2026, 23:40 Uhr",
    title: "Besucher folgen ohne Menü im Weg, Ich-Sicht, Strom- und Wassernetz korrigiert",
    items: [
      "Besucher folgen.",
      "Ich-Sicht beim Folgen (optional).",
      "Stromnetz/Wassernetz.",
      "Overlay: In der gelben Strom- und blauen Wasseransicht leuchten jetzt alle Gebäude.",
    ],
  },
  {
    version: "0.135",
    at: "10. Dez 2026, 23:05 Uhr",
    title: "Gehege-Menü aufgeräumt, eine Versorgungsleitung, Bewohner laufen sichtbar, Park-Kopfleiste",
    items: [
      "Gehege-Menü im RCT3-Stil.",
      "Eine Versorgungsleitung für Strom und Wasser statt getrennter Stromleitung und Wasserrohr: ein Werkzeug „Leitung“.",
      "Darstellung.",
      "Bewohner in der Stadt.",
      "Erlebnispark.",
      "Erlebnispark-Kopfleiste.",
    ],
  },
  {
    version: "0.134",
    at: "9. Dez 2026, 23:21 Uhr",
    title: "Strom und Wasser über Nachbargebäude, auch über Eck",
    items: [
      "Ein Gebäude, das ein versorgtes Gebäude oder eine aktive Leitung bzw.",
      "Schulen, Kliniken, Parks, Feuerwehr, Polizei und Wahrzeichen leiten Strom und Wasser ebenfalls an ihre Nachbarn weiter.",
      "Die Kapazität von Kraftwerk und Wasserwerk gilt weiter.",
    ],
  },
  {
    version: "0.133",
    at: "9. Dez 2026, 23:20 Uhr",
    title: "Straßen ohne Nähte an Hängen",
    items: [
      "Kenney-Straßenteile folgen jetzt dem Gelände über ihre vier Gitterecken.",
      "Brücken und Rampen nutzen dieselben Eckenhöhen: Die Rampe geht ohne Stufe in die Straße am Ufer über.",
      "Das Gelände liegt unter der Straße mindestens 0,07 tiefer, es schaut also nicht durch den Asphalt.",
      "Autos, Fußgänger auf dem Gehweg und Straßenmasten stehen auf der neuen Straßenhöhe.",
    ],
  },
  {
    version: "0.131",
    at: "9. Dez 2026, 23:05 Uhr",
    title: "Straßen und Brücken aus Kenney City Kit (Roads)",
    items: [
      "Straßen nutzen Kenney-Straßenteile (CC0).",
      "Brücken bekommen das Kenney-Brückenteil mit Fahrbahn, Geländer und Eckpfeilern.",
      "Rampen: Die Brückenfahrbahn steigt gleichmäßig von der Straße am Ufer bis zur hohen Spannweite, ohne Stufen.",
      "Laden die Kenney-Teile nicht, bleiben die bisherigen Straßen und Brücken als Ersatz.",
    ],
  },
  {
    version: "0.130",
    at: "9. Dez 2026, 23:05 Uhr",
    title: "Handy: Zwei-Finger-Kamera ohne Sprünge",
    items: [
      "Drehen, Zoomen, Neigen und Schieben mit zwei Fingern gehen jetzt gleichzeitig und flüssig.",
      "Vorher hat die Kamera zwischen „Drehen“, „Neigen“.",
      "Die Geste rechnet jetzt Schritt für Schritt weiter statt vom Startpunkt aus.",
      "Sind die Finger sehr nah beieinander, pausieren Drehen und Zoomen kurz, damit die Kamera nicht wild ausschlägt.",
      "Maus und Tastatur am Computer bleiben unverändert.",
    ],
  },

  {
    version: "0.129",
    at: "9. Dez 2026, 23:00 Uhr",
    title: "Fahrgäste an der Einschienenbahn",
    items: [
      "An jeder Haltestelle mit Zug stehen ein paar Leute auf dem Bahnsteig und warten.",
      "Hält der Zug, öffnen sich seine Türen sichtbar (zwei Schiebetüren pro Seite).",
      "Die Wartenden gehen durch die Tür in den Zug und verschwinden darin.",
      "Alles läuft nur im Browser und hängt an der Uhrzeit, im Koop sehen alle ungefähr dasselbe.",
    ],
  },

  {
    version: "0.127",
    at: "9. Dez 2026, 22:50 Uhr",
    title: "Einschienenbahn wie im Europa-Park",
    items: [
      "Neu im Tab „Verkehr“.",
      "Haltestellen auf gerade Gleisstücke setzen.",
      "Bewohner im Umkreis von 4 Feldern fahren mit und zahlen Fahrkarten.",
      "Rund um laufende Haltestellen sind die Leute zufriedener und die Straßen leerer.",
      "Funktioniert im Koop, wird mit der Stadt gespeichert und alte Städte laden wie gewohnt.",
    ],
  },

  {
    version: "0.126",
    at: "9. Dez 2026, 22:46 Uhr",
    title: "Erlebnispark: Fotopunkt, Mechaniker, Schaufütterung, Gäste-Fenster, Aussichtsplattform",
    items: [
      "Fotopunkt (450 €).",
      "Mechaniker und Pannen.",
      "Schaufütterung (60 €).",
      "Gäste anklicken.",
      "Aussichtsplattform.",
      "Alte Spielstände laden unverändert; Fahrgeschäfte starten ohne Defekt, mit Standard-Prüfintervall.",
    ],
  },
  {
    version: "0.125",
    at: "9. Dez 2026, 22:50 Uhr",
    title: "Hafen: Straße direkt ran, Boote am Pier",
    items: [
      "Der Hafen steht mit Kai und Bootshäusern wieder auf seinem Küstenfeld.",
      "Boote legen längsseits am Pier an, warten dort und fahren dann wieder raus.",
    ],
  },
  {
    version: "0.124",
    at: "9. Dez 2026, 22:40 Uhr",
    title: "Stadt nie wieder leer",
    items: [
      "Ursache behoben.",
      "Eine leere oder deutlich kleinere Stadt überschreibt nie mehr eine gebaute — weder lokal noch auf dem Server.",
      "Je Stadt 3 automatische Backups, speicherschonend und ohne Vorschaubild.",
      "Speichern in zwei Schritten (erst Zwischenspeicher prüfen, dann tauschen).",
      "Beim Beitritt wird nichts gespeichert, bevor die Stadt vom Server da ist.",
    ],
  },
  {
    version: "0.123",
    at: "9. Dez 2026, 22:43 Uhr",
    title: "Realistische Besucher mit echten Animationen",
    items: [
      "Bewohner und Parkbesucher sind jetzt realistisch proportionierte Menschen.",
      "Echte Animationen aus den Clips.",
      "Handy-schonend.",
    ],
  },

  {
    version: "0.122",
    at: "9. Dez 2026, 22:40 Uhr",
    title: "Schneller laden und flüssiger laufen",
    items: [
      "Server komprimiert Skript, Styles und alle 3D-Modelle (Modelle.",
      "Der Stadtstand zwischen Server und Handy wird komprimiert (ca. 110 kB pro Update → wenige kB).",
      "Weniger Speicherabfall pro Bild bei Autos, Fußgängern und Parkbesuchern; Hafen lädt doppelte Teile nur einmal.",
    ],
  },
  {
    version: "0.119",
    at: "9. Dez 2026, 11:00 Uhr",
    title: "Bewohner mit sichtbarer Geh-Animation",
    items: [
      "Kenney-Walk-Posen nutzen die Schritt-Extreme und bleiben am Körper verankert.",
      "Fußgänger in der Stadt und Parkbesucher bekommen einen leichten Schritt-Bob.",
    ],
  },

  {
    version: "0.118",
    at: "9. Dez 2026, 10:50 Uhr",
    title: "Boote nur auf Wasser",
    items: [
      "Boote prüfen einen Rumpf-Bereich: kein Überhang mehr auf Strand oder Land.",
      "Liegeplätze und Fischerrunden starten weiter seewärts.",
    ],
  },

  {
    version: "0.117",
    at: "9. Dez 2026, 10:45 Uhr",
    title: "Bewohner laufen geradeaus",
    items: [
      "Kenney-Besucher behalten ein festes Aussehen und drehen nicht mehr wild beim Gehen.",
      "Blickrichtung und Walk-Posen zeigen wieder in Laufrichtung.",
    ],
  },

  {
    version: "0.116",
    at: "9. Dez 2026, 1:50 Uhr",
    title: "Kenney-Hafen und Boote",
    items: [
      "Hafen aus Kenney Watercraft (Bootshaus, Container, Bojen) plus Pirate-Kit-Docks — Pier sitzt weiter im Wasser.",
      "Frachter, Fischerboot und Fähre aus dem Watercraft Kit; Boote bleiben auf Wasserzellen.",
      "Alte Platzhalter-Kästen entfallen, sobald die Packs geladen sind.",
    ],
  },

  {
    version: "0.115",
    at: "9. Dez 2026, 1:00 Uhr",
    title: "Felsen und Geröll in der Landschaft",
    items: [
      "Neben Bäumen liegen jetzt Kenney-Nature-Felsen und kleineres Geröll (mehr in Alpin/Wüste).",
      "Die alten Dodecaeder-Steine entfallen zugunsten der Rock-Meshes.",
    ],
  },

  {
    version: "0.114",
    at: "9. Dez 2026, 0:50 Uhr",
    title: "Kenney Mini Characters für Besucher",
    items: [
      "Fußgänger in der Stadt und Besucher im Park nutzen Kenney Mini Characters (Idle/Walk/Sit, mehrere Varianten).",
      "Procedural-Menschen bleiben Fallback, bis die Packs geladen sind.",
    ],
  },

  {
    version: "0.113",
    at: "9. Dez 2026, 0:40 Uhr",
    title: "Kenney- & Quaternius-Modelle",
    items: [
      "Stadt: Häuser, Läden, Hochhäuser und Industrie aus dem Kenney City Kit.",
      "Park/Zoo: Tiere von Quaternius plus Kenney Cube Pets; Büsche/Steine/Bäume im Gehege aus dem Nature Kit.",
      "Achterbahn-Wagen, Ride-Eingang und Park-Stände/Tor aus dem Kenney Coaster Kit (Schiene bleibt prozedural).",
      "Procedural-Meshes bleiben Fallback, bis die Packs geladen sind.",
    ],
  },

  {
    version: "0.112",
    at: "9. Dez 2026, 0:20 Uhr",
    title: "Zu Fuß bauen und auswählen",
    items: [
      "In der Ego-Ansicht bleibt das Baumenü erreichbar.",
      "Lupe öffnet wie gewohnt das Infofenster; im Park bauen Wege.",
      "Esc schließt zuerst Panels bzw. das aktive Werkzeug, erst danach endet Zu Fuß.",
    ],
  },

  {
    version: "0.111",
    at: "8. Dez 2026, 23:20 Uhr",
    title: "Gelände-Werkzeuge wieder im Menü",
    items: [
      "Einebenen und Anheben stehen wieder unter dem Reiter Straßen (neben Abriss und Aufschütten).",
    ],
  },

  {
    version: "0.110",
    at: "8. Dez 2026, 23:10 Uhr",
    title: "Zu Fuß am Handy per Langdruck",
    items: [
      "Am Handy startet „Zu Fuß“ nicht mehr per Dreifachtipp.",
      "Ziehen bricht den Langdruck ab (Kamera wie gewohnt). Am Desktop bleibt der Knopf.",
    ],
  },

  {
    version: "0.109",
    at: "8. Dez 2026, 22:00 Uhr",
    title: "Achterbahnen wieder flüssig",
    items: [
      "Züge und Flachfahrgeschäfte laufen wieder bildgenau wie früher — auch beim Mitfahren ruckelt nichts mehr.",
      "Im Koop sind die Wagenpositionen dafür vorerst nicht mehr zwischen den Spielern abgeglichen.",
    ],
  },

  {
    version: "0.108",
    at: "8. Dez 2026, 21:40 Uhr",
    title: "Test-Mitspieler zum Ausprobieren",
    items: [
      "Unter Nachfrage & Einstellungen gibt es „Test-Mitspieler“.",
      "Zum Testen von Spieler-Liste, Aktivitätsanzeige und Mitfahrer-Namensschildern, auch allein.",
    ],
  },

  {
    version: "0.107",
    at: "8. Dez 2026, 21:35 Uhr",
    title: "Zwei Finger: Neigen statt nur Orbit",
    items: [
      "Am Handy trennt die Zwei-Finger-Geste klarer.",
      "Stadt und Erlebnispark nutzen dieselbe Gesten-Logik.",
    ],
  },

  {
    version: "0.106",
    at: "8. Dez 2026, 21:30 Uhr",
    title: "Pixel sanft wieder scharf",
    items: [
      "„Pixel sanft“ nutzt wieder dieselbe Pixelgröße wie Pixel-Art (kein feineres, unscharfes Raster) und eine klarere Palette.",
    ],
  },

  {
    version: "0.105",
    at: "8. Dez 2026, 21:25 Uhr",
    title: "Park-Besucher im Koop wieder flüssig",
    items: [
      "Im Multiplayer werden freie Parkbesucher nicht mehr Tick für Tick mitgeschleppt.",
      "Achterbahn- und Flachfahrgeschäfte bleiben über die Stadt-Uhr synchron.",
    ],
  },

  {
    version: "0.104",
    at: "8. Dez 2026, 21:05 Uhr",
    title: "Orbit und Schieben im Park wie in der Stadt",
    items: [
      "Im Erlebnispark gelten dieselben Kameragesten wie in der Stadt.",
      "Oben gibt es Schieben und Drehen wie in der Stadt-HUD — derselbe Modus gilt für Park und Stadt.",
    ],
  },

  {
    version: "0.103",
    at: "8. Dez 2026, 21:00 Uhr",
    title: "Sanftere Grafikstil-Varianten",
    items: [
      "Neben Standard, Pixel-Art und Comic gibt es drei mildere Varianten zum Ausprobieren: Kontur (dezente Outlines).",
      "Die starken Looks Pixel-Art und Comic bleiben unverändert. Stilwahl unter Nachfrage & Einstellungen › Stil.",
    ],
  },

  {
    version: "0.102",
    at: "8. Dez 2026, 21:00 Uhr",
    title: "Bürger-Feedback-Tafel in der Stadt",
    items: [
      "Neben Rathaus, Park oder einer zentralen Straße steht eine hölzerne Feedback-Tafel.",
      "Im Detail siehst du Ort und Zahlen; „Zum Ort“ fliegt die Kamera hin.",
    ],
  },

  {
    version: "0.101",
    at: "8. Dez 2026, 20:50 Uhr",
    title: "Relaxed Mode ohne Aufträge",
    items: [
      "Tutorial-Aufträge sind optional.",
      "In Nachfrage & Einstellungen lässt sich Relaxed Mode jederzeit an- und ausschalten (auch im Koop).",
    ],
  },

  {
    version: "0.100",
    at: "8. Dez 2026, 21:00 Uhr",
    title: "Zoom-Buttons am PC",
    items: [
      "Rechts an der Stadtkarte und im Erlebnispark gibt es + und − zum Heran- und Wegzoomen — ohne Mausrad.",
    ],
  },

  {
    version: "0.99",
    at: "8. Dez 2026, 20:55 Uhr",
    title: "Achterbahn-Zug: klein starten, Wagen nachkaufen",
    items: [
      "Neue Achterbahnen starten mit einem kleinen Wagen (4 Plätze).",
      "Bis zu fünf Wagen. Abkoppeln ist kostenlos. Alte Bahnen ohne Angabe behalten ihren bisherigen Zug.",
    ],
  },

  {
    version: "0.98",
    at: "8. Dez 2026, 20:50 Uhr",
    title: "Achterbahn ohne Weg davor",
    items: [
      "Die Station einer Achterbahn braucht keinen Weg daneben mehr.",
    ],
  },

  {
    version: "0.97",
    at: "8. Dez 2026, 20:45 Uhr",
    title: "Bau-Vorschau folgt dem Gelände",
    items: [
      "Die quadratischen Platzhalter beim Bauen (grün/gelb/rot) und die blauen Reichweiten-/Leitungs-Markierungen liegen auf dem Gelände und kippen mit der Anhöhe mit.",
    ],
  },

  {
    version: "0.96",
    at: "8. Dez 2026, 20:40 Uhr",
    title: "Hauptmenü: Tab Spieler",
    items: [
      "Im Hauptmenü gibt es neben Städte den Tab Spieler.",
      "Wer gerade online ist, steht ganz oben — mit grünem Status, Punkt-Icon und der Stadt, in der gespielt wird.",
    ],
  },

  {
    version: "0.95",
    at: "8. Dez 2026, 20:35 Uhr",
    title: "Kleine Brandung am Ufer",
    items: [
      "Am Strand und an der Küste rollt jetzt weiches Weißwasser an.",
      "Auf Schonend bleibt die schwere Schaum-Animation aus; die leichte Bewegung im Wasser bleibt.",
    ],
  },

  {
    version: "0.94",
    at: "8. Dez 2026, 20:34 Uhr",
    title: "Gelände einebenen und anheben",
    items: [
      "Unter Werkzeuge: Einebenen (90 €/Feld) macht Hänge flach wie ein Baupad — gut für Straßen und Häuser.",
      "Anheben.",
    ],
  },

  {
    version: "0.93",
    at: "8. Dez 2026, 20:30 Uhr",
    title: "Mitfahren mit Namensschild im Koop",
    items: [
      "Wenn du in einer Achterbahn mitfährst, sitzt dein Charakter sichtbar im Wagen — mit Namensschild über dem Kopf.",
      "Jeder nimmt einen eigenen Sitz (vorne nebeneinander, sonst weiter hinten).",
      "In der Spielerliste steht während der Fahrt „Mitfahren“.",
    ],
  },

  {
    version: "0.92",
    at: "8. Dez 2026, 20:25 Uhr",
    title: "Bergwerk, Erz und Stahl für Schienen",
    items: [
      "Neues Gebäude.",
      "Mit Schmelzofen und optionaler Gießerei schmilzt du Erz zu Stahl (manuell oder etwas automatisch).",
      "Achterbahn-Stationen, Schienenstücke und Vorlagen kosten Stahl zusätzlich zum Geld.",
      "In der Stadt-Leiste gibt es die Stahl-Anzeige mit Erz-Lager und Abbau-Rate.",
    ],
  },

  {
    version: "0.91",
    at: "8. Dez 2026, 20:21 Uhr",
    title: "Mitspieler-Aktivität im Koop sichtbar",
    items: [
      "Im Koop siehst du grob, was dein Partner gerade macht.",
      "Die Aktivität steht in der Spielerliste, als Hinweis oben rechts und am Mitspieler-Cursor.",
    ],
  },

  {
    version: "0.90",
    at: "8. Dez 2026, 20:17 Uhr",
    title: "Achterbahn und Besucher im Koop gleich",
    items: [
      "Im Multiplayer laufen Achterbahn-Wagen, Flachfahrgeschäfte und Parkbesucher nach der gemeinsamen Stadt-Uhr (Server-Tick).",
      "Beim Betreten des Parks oder nach Umbauten holt die Ansicht den Stand nach.",
      "Im Einzelspieler bleibt alles wie bisher (lokale Simulation mit Vorlauf).",
    ],
  },

  {
    version: "0.89",
    at: "8. Dez 2026, 20:15 Uhr",
    title: "Handy-Leiste schlanker",
    items: [
      "Unten weniger Buttons.",
      "Ein gemeinsamer Ansichts-Button wechselt Zonen, Stromnetz, Wassernetz und aus.",
      "„Zu Fuß“-Knopf am Handy weg.",
    ],
  },

  {
    version: "0.88",
    at: "8. Dez 2026, 20:06 Uhr",
    title: "Online-Städte ganz oben",
    items: [
      "Im Städtemenü stehen live gespielte Städte ganz oben.",
      "Wer in einer Stadt spielt, schickt kurz ein Vorschaubild an den Server.",
    ],
  },

  {
    version: "0.87",
    at: "8. Dez 2026, 20:05 Uhr",
    title: "Orbit am Handy feiner",
    items: [
      "Drehen (Orbit) am Touch reagiert ruhiger.",
      "Zwei Finger in der Stadt.",
    ],
  },

  {
    version: "0.86",
    at: "8. Dez 2026, 20:20 Uhr",
    title: "Profil-Übersicht im Hauptmenü",
    items: [
      "Am Profilnamen oben im Städtemenü lässt sich ein Blatt aufklappen.",
      "Level-Fortschritt gehört zum Profil (nicht mehr geräteweit für alle Profile zusammen).",
    ],
  },

  {
    version: "0.85",
    at: "8. Dez 2026, 20:15 Uhr",
    title: "Baumenü entschlackt",
    items: [
      "Weniger Kategorien (Straßen, Wohnen, Arbeit, Versorgung, Stadt, Zoo).",
      "Am Anfang nur die wichtigsten Gebäude; dichtere Häuser.",
    ],
  },

  {
    version: "0.84",
    at: "8. Dez 2026, 20:05 Uhr",
    title: "HUD-Panels dürfen sich nicht mehr überlappen",
    items: [
      "Feste Layout-Regeln.",
    ],
  },

  {
    version: "0.83",
    at: "8. Dez 2026, 19:55 Uhr",
    title: "Regen leiser",
    items: [
      "Regen-Ambience ist deutlich leiser und weicher — weniger Zischen, weniger Wind-Boost bei Regen.",
    ],
  },

  {
    version: "0.82",
    at: "8. Dez 2026, 19:51 Uhr",
    title: "Kein Dauer-Arbeitslosen-Symbol auf Häusern",
    items: [
      "Häuser zeigen nicht mehr dauerhaft das rote Arbeitslosen-Symbol.",
    ],
  },

  {
    version: "0.81",
    at: "8. Dez 2026, 19:55 Uhr",
    title: "Leitungen über versorgte Gebäude anschließen",
    items: [
      "Strom und Wasser.",
      "Ein neues Gebäude direkt neben einem versorgten Gebäude.",
    ],
  },

  {
    version: "0.80",
    at: "8. Dez 2026, 19:45 Uhr",
    title: "Erste Schiene sichtbar, Schiene-bauen ohne Scrollen",
    items: [
      "Nach dem Setzen der Station schwenkt die Kamera steiler von oben auf den Geist der ersten Schiene.",
      "Am Desktop bleibt beim Streckenbauen die kompakte Leiste mit Links.",
    ],
  },

  {
    version: "0.79",
    at: "7. Dez 2026, 00:47 Uhr",
    title: "Stadt mit einem Tipp starten",
    items: [
      "Ein Tipp oder Klick auf die Stadt-Karte (auch auf das Vorschaubild) startet sofort.",
    ],
  },

  {
    version: "0.78",
    at: "6. Dez 2026, 23:30 Uhr",
    title: "Profile, Stadt-Karten und Koop als Standard",
    items: [
      "Der Start beginnt mit der Profilwahl.",
      "Nach der Wahl erscheinen die gespeicherten Städte des Profils als Karten mit Vorschaubild.",
      "Städte öffnen immer als Koop-Raum (Raumcode teilen wie bisher).",
    ],
  },

  {
    version: "0.77",
    at: "6. Dez 2026, 22:37 Uhr",
    title: "Straße über Wasser wird zur Brücke",
    items: [
      "Das eigene Werkzeug „Brücke“ entfällt.",
      "Wasserfelder kosten den Brückenpreis, Landfelder den Straßenpreis.",
      "Bestehende Brücken und gespeicherte Städte bleiben.",
    ],
  },

  {
    version: "0.76",
    at: "6. Dez 2026, 22:25 Uhr",
    title: "Zu Fuß: Startpunkt wählen",
    items: [
      "Wenn du in der Stadt oder im Erlebnispark auf „Zu Fuß“ tippst, wählst du zuerst, wo du losläufst.",
      "Ein Tipp auf einen gültigen Weg (Park) oder ein begehbares Feld wie eine Straße (Stadt) startet die Ego-Kamera dort.",
    ],
  },

  {
    version: "0.75",
    at: "6. Dez 2026, 22:16 Uhr",
    title: "Kurven mit Steigung, sichtbares Schiene-bauen, Drehen mit zwei Fingern",
    items: [
      "Kurven dürfen jetzt steigen oder fallen.",
      "„Schiene bauen“ ist der große, goldene Knopf in der Handy-Leiste und im Desktop-Panel.",
      "Am Handy drehst du Stadt und Erlebnispark mit zwei Fingern um den Blickpunkt.",
    ],
  },

  {
    version: "0.74",
    at: "6. Dez 2026, 22:06 Uhr",
    title: "Achterbahn-Strecke: nahe Kamera und kompakte Steuerung",
    items: [
      "Beim Streckenbauen zoomt die Kamera nah an den Geist und das Streckenende und folgt nach jedem gesetzten Teil weich.",
      "Am Handy wird die Bauleiste zur schmalen Leiste unten.",
      "Am Desktop bleibt das Panel, ist beim Bauen aber schmaler und verdeckt den Geist nicht.",
    ],
  },

  {
    version: "0.73",
    at: "6. Dez 2026, 22:00 Uhr",
    title: "Weniger Startgeld für neue Städte",
    items: [
      "Neue Städte starten mit 40.000 € statt 100.000 €. Bestehende Spielstände behalten ihr Guthaben.",
    ],
  },

  {
    version: "0.72",
    at: "3. Dez 2026, 19:57 Uhr",
    title: "Flachfahrgeschäfte: Karussell, Riesenrad und Autoscooter",
    items: [
      "Im Reiter Achterbahn gibt es drei Flachfahrgeschäfte.",
      "Gäste stellen sich an der Schlange an und zahlen den Preis, den du festlegst.",
      "Wetter, Uhrzeit, Zu Fuß, Personal, Feedback.",
    ],
  },

  {
    version: "0.71",
    at: "3. Dez 2026, 19:11 Uhr",
    title: "Wetter und Tageszeit im Park",
    items: [
      "Im Erlebnispark gelten dieselbe Uhrzeit und dasselbe Wetter wie in der Stadt.",
      "Am Abend wird das Licht warm und weich.",
      "Bei Regen siehst du den Regen im Park, und es kommen weniger Besucher.",
    ],
  },

  {
    version: "0.70",
    at: "3. Dez 2026, 18:30 Uhr",
    title: "Achterbahn-Schienen über Gehege",
    items: [
      "Erhöhte Achterbahn-Stücke (ab Höhe 2) dürfen über ein Gehege führen.",
      "Die Stützen einer erhöhten Strecke stehen nur auf Wiese.",
      "Beim Looping in Tropfenform stehen die beiden kleinen A-Rahmen vorn und hinten außerhalb des Rings.",
    ],
  },

  {
    version: "0.69",
    at: "3. Dez 2026, 17:42 Uhr",
    title: "Looping: Tropfenform mit leerem Ring, oben kopfüber",
    items: [
      "Der Looping ist jetzt ein senkrechter Looping in Tropfenform.",
      "Anfahrt und Abfahrt bleiben auf der Streckenlinie, auf Höhe der Schiene, ohne S-Kurve seitlich weg.",
      "Die A-Rahmen stehen rechts und links neben dem Ring, auf dem Boden, nicht in der Öffnung.",
    ],
  },

  {
    version: "0.68",
    at: "3. Dez 2026, 14:59 Uhr",
    title: "Tourismuszentrum, Personal-Reserve und Stellenausschreibung",
    items: [
      "In der Stadt gibt es ein neues Gebäude.",
      "Einstellen im Park verbraucht die Reserve und geht sofort.",
    ],
  },

  {
    version: "0.67",
    at: "3. Dez 2026, 14:10 Uhr",
    title: "Feedback-Tafel: erst das Detail, dann zum Ort",
    items: [
      "Auf der Feedback-Tafel im Erlebnispark öffnet ein Klick auf einen Kommentar oder ein Top-Thema jetzt ein Detail: wer spricht.",
      "Einträge ohne bestimmten Ort (zum Beispiel ein allgemeines Lob zum ganzen Park) haben ein Detail ohne Sprung-Knopf.",
    ],
  },


  {
    version: "0.66",
    at: "3. Dez 2026, 13:56 Uhr",
    title: "Personal-Liste: Lohn, Schulen, Entlassen, Wünsche und Lob",
    items: [
      "Im Erlebnispark öffnet der Reiter „Personal“ ein Fenster mit allen eingestellten Leuten.",
      "Das Fenster sitzt am Desktop vollständig über Hinweis und Bauleiste.",
      "Den Lohn stellst du pro Person in fünf Stufen.",
      "Schulen kostet 300 € (Hausmeister), 240 € (Straßenkünstler) oder 360 € (Maskottchen).",
      "Entlassen geht nur noch über die Liste und fragt kurz nach.",
    ],
  },


  {
    version: "0.65",
    at: "3. Dez 2026, 13:26 Uhr",
    title: "Namensschilder fürs Personal im Erlebnispark",
    items: [
      "Über jedem Hausmeister, Straßenkünstler und Maskottchen hängt ein kleines Namensschild im Konzeptzeichnungs-Look.",
      "Die Vornamen stehen im gemeinsamen Parkzustand.",
      "Alte Spielstände ohne Namen bekommen beim Laden stabile Namen.",
      "Zu Fuß bleiben die Schilder sichtbar, aber klein, damit sie die Sicht nicht zupflastern.",
      "Die Schilder liegen immer vor Dächern, Gehegen, Ständen und Figuren.",
    ],
  },

  {
    version: "0.64",
    at: "3. Dez 2026, 12:41 Uhr",
    title: "Zu Fuß im Park: nur auf Wegen, Einsteigen ohne Ruckeln",
    items: [
      "Im Erlebnispark läuft Zu Fuß nur noch auf Wegen.",
      "Der Start liegt immer auf einem Weg.",
      "Die Stadt bleibt unverändert: Zu Fuß dort weiter auf Straße und Gehweg wie bisher.",
      "Steigst du aus Zu Fuß in eine Achterbahn.",
      "Nach Aussteigen oder Esc bist du wieder zu Fuß auf einem Weg an der Station.",
    ],
  },
  {
    version: "0.63",
    at: "3. Dez 2026, 11:54 Uhr",
    title: "Lackiererei, Hausmeister und Straßenkünstler",
    items: [
      "Lackiererei.",
      "Wagenzahl.",
      "Alte Bahnen bleiben, wie sie waren.",
      "Müll: Wenn für die Besucher zu wenige Mülleimer da sind.",
      "Hausmeister.",
      "Sterne-Sauberkeit.",
      "Straßenkünstler (500 €, 120 € pro Tag) und Maskottchen.",
      "Zu Fuß sind die Figuren fest wie Stände und Bänke.",
    ],
  },
  {
    version: "0.62",
    at: "3. Dez 2026, 11:07 Uhr",
    title: "Park-Sterne, Ziele und „Hände hoch!“",
    items: [
      "Der Erlebnispark hat jetzt eine Sternewertung (halbe Sterne bis 5).",
      "Sauberkeit gibt es noch nicht als Müll im Park.",
      "Neuer Sterne-Knopf in der Kopfleiste öffnet die Parkwertung.",
      "Die Prämien zahlt die Simulation selbst aus (im Koop der Server), jede nur einmal, in die Stadtkasse.",
      "Neu beim Mitfahren in der Kamera „Im Sitz“.",
      "Gewertet wird eine ganze Runde ab Einsteigen.",
    ],
  },
  {
    version: "0.61",
    at: "3. Dez 2026, 06:57 Uhr",
    title: "Mitfahren: mehrere Kameras",
    items: [
      "Beim Mitfahren auf einer Achterbahn gibt es jetzt fünf Kameras zum Durchschalten: Im Sitz (wie bisher).",
      "Wechseln mit dem großen Knopf „Kamera“ unten (am Handy auch im Querformat gut erreichbar) oder mit der Taste C.",
      "Die Wechsel sind weich.",
      "Beim Aussteigen (Knopf oder Esc) kommt die vorherige Parkkamera zurück.",
    ],
  },
  {
    version: "0.60",
    at: "3. Dez 2026, 06:26 Uhr",
    title: "Zu Fuß: Ego-Ansicht und Hinweistafel",
    items: [
      "Neuer Knopf „Zu Fuß“ in der Stadt und im Erlebnispark.",
      "Kollision.",
      "Im Park tippst du beim Gehen auf ein Gehege.",
      "Nacht ist in der Stadt nur leicht dunkler, der Konzeptzeichnungs-Look bleibt (der Park hat konstantes Licht).",
      "Neue 3D-Hinweistafel aus Holz mit bunten Zetteln im Park neben dem Eingang.",
      "Kommentare zu Toiletten zeigen jetzt auf eine echte Toilette.",
      "Stadthäuser haben jetzt Fassaden.",
      "Bäume, Büsche und Steine sitzen jetzt exakt auf dem Gelände.",
      "Der Start in der Stadt liegt auf einer Straße zwischen Häusern.",
      "Das Feld der Hinweistafel im Park ist reserviert.",
    ],
  },
  {
    version: "0.59",
    at: "3. Dez 2026, 04:45 Uhr",
    title: "Feedback-Tafel im Erlebnispark",
    items: [
      "Neuer Knopf „Feedback“ in der Leiste des Erlebnisparks.",
      "Die Kommentare kommen aus dem echten Park.",
      "Drei Kategorien.",
      "„Zeigen“ fliegt zum Thema.",
      "Am Handy ist die Tafel ein Fenster unten.",
      "Koop und Spielstand.",
    ],
  },
  {
    version: "0.58",
    at: "3. Dez 2026, 04:29 Uhr",
    title: "Strecken bauen wie in RCT",
    items: [
      "Der Streckeneditor zeigt am Streckenende einen 3D-Geist des nächsten Teils.",
      "Neue Teile.",
      "Schwung wie bei RCT.",
      "Setzen: Teil wählen, dann „Bauen“, Enter oder Klick auf den Geist.",
      "Automatisch schließen nimmt Kettenlifte nur noch, wo ein Hügel ohne Kette nicht reichen würde.",
      "Die Vorlagen-Geister (0.57) sind jetzt ebenfalls 3D-Strecken.",
      "Spielstände bleiben kompatibel: alte Strecken laden unverändert, die neuen Teile sind normale Streckenteile.",
    ],
  },
  {
    version: "0.57",
    at: "3. Dez 2026, 03:43 Uhr",
    title: "Fertige Achterbahnen",
    items: [
      "Fünf fertige Achterbahnen zum Auswählen im Tab „Achterbahn“.",
      "Ein Klick setzt die ganze Bahn.",
      "Die Werte sind schon beim Setzen bekannt, die Bahn kann ohne Testfahrt geöffnet werden.",
      "Spielstände bleiben kompatibel.",
    ],
  },
  {
    version: "0.56",
    at: "3. Dez 2026, 03:33 Uhr",
    title: "Der große Erlebnispark",
    items: [
      "Der Erlebnispark ist jetzt ein richtiger Freizeitpark auf 3×3 Feldern.",
      "Setzen: auf die Mitte der 3×3 Fläche klicken, die Vorschau zeigt alle neun Felder.",
      "Neuer Preis passend zur Größe: 12.000 € (vorher 4.500 €), Unterhalt 12 € (vorher 6 €).",
      "Nachts leuchten Laternen, Lichterketten, das Riesenrad und die Zeltöffnungen warm.",
      "Alte Spielstände.",
      "Tier-Klicks im Park sind robuster; der Playtest wiederholt den Klick, falls das Tier gerade weitergelaufen ist.",
    ],
  },
  {
    version: "0.55",
    at: "3. Dez 2026, 01:28 Uhr",
    title: "Neues Gehege-Panel",
    items: [
      "Das Gehege-Panel hat Tabs im Stil von Zoo Tycoon.",
      "Tiere: Liste mit gezeichneten Porträts (Hintergrund je Gehegetyp).",
      "Die restlichen Emoji im Gehege-Panel, in der Tierkarte.",
      "Gedankenblasen und Tiersymbole der Besucher sind deutlich größer.",
      "Funktioniert auch am Handy (kompakte Tab-Leiste im Bottom-Sheet) und in allen drei Grafikstilen.",
    ],
  },
  {
    version: "0.54",
    at: "3. Dez 2026, 01:17 Uhr",
    title: "Erlebnispark und gezeichnete Symbole",
    items: [
      "Der Tierpark heißt jetzt überall „Erlebnispark“ (Baumenü, Eingang, Panels, Meldungen).",
      "Statt Emoji gibt es gezeichnete Symbole im Stil von RollerCoaster Tycoon: Gedankenblasen der Besucher.",
      "Warteschlangen sehen mehr nach RCT aus.",
      "Handy: Das Eintritts-Panel ist kompakter und wird unten nicht mehr abgeschnitten.",
    ],
  },
  {
    version: "0.53",
    at: "3. Dez 2026, 01:01 Uhr",
    title: "Warteschlangen, breite Wege und Eintrittspreis",
    items: [
      "Achterbahn-Stationen bekommen automatisch eine Warteschlange.",
      "Auch an Ständen bilden sich kleine Schlangen.",
      "Neues Wegwerkzeug „↔️ Breiter Weg“.",
      "Eintrittspreis.",
      "Fix: Die Park-Bauleiste springt beim Werkzeug-Wählen nicht mehr an den Anfang zurück.",
      "Im Koop läuft alles über Server-Befehle (Schlange, Eintritt) und wird geprüft.",
    ],
  },
  {
    version: "0.52",
    at: "20. Nov 2026, 03:13 Uhr",
    title: "Achterbahnen und einstellbare Preise",
    items: [
      "Neu im Tierpark-Baumenü.",
      "Jede Bahn hat Schienen, Schwellen, Stützen und einen Zug, der mit Schwerkraft und Kettenlift fährt.",
      "Zustände Geschlossen, Testfahrt und Geöffnet.",
      "„🎥 Mitfahren“.",
      "Preise einstellen.",
      "Im Koop prüft der Server jedes Bauteil, jeden Zustandswechsel und jeden Preis.",
    ],
  },
  {
    version: "0.51",
    at: "20. Nov 2026, 01:58 Uhr",
    title: "Gehege-Bau-Modus direkt im Tierpark",
    items: [
      "Die eigene Gehege-Innenansicht ist weg.",
      "Neu im Panel.",
      "Gehege sehen im Park jetzt so aus wie früher nur innen.",
      "Streicheln, Spielen, Füttern und Tierarzt zeigen Herzen und Sterne direkt am Tier im Park.",
      "Bestehende Spielstände übernehmen ihre Einrichtung 1:1 ins Parkgehege.",
    ],
  },
  {
    version: "0.50",
    at: "20. Nov 2026, 01:12 Uhr",
    title: "Grafikstile: Pixel-Art und Comic",
    items: [
      "Neu in Nachfrage & Einstellungen.",
      "Pixel-Art.",
      "Comic: Cel-Shading mit harten Lichtstufen.",
      "Tag, Dämmerung und Nacht funktionieren in allen Stilen. Die Bedienoberfläche bleibt immer gestochen scharf.",
      "Auf „Niedrig“ werden die Pixel etwas größer und Comic lässt Schraffur und feine Linien weg.",
    ],
  },
  {
    version: "0.49",
    at: "20. Nov 2026, 00:25 Uhr",
    title: "Fix: Gehege-Innenansicht lässt sich wieder verlassen",
    items: [
      "Fix: Gehege-Innenansicht lässt sich wieder verlassen.",
      "Startet eine Ansicht doch einmal nicht, bleibst du jetzt im Park bzw. in der Stadt und bekommst einen Hinweis.",
      "Esc geht Schritt für Schritt zurück: Innenansicht → Gehege-Panel → Tierpark → Stadt.",
      "Die Kopfleisten von Tierpark und Innenansicht halten Abstand zu Notch und Statusleiste.",
    ],
  },
  {
    version: "0.48",
    at: "19. Nov 2026, 23:32 Uhr",
    title: "Tierpark als eigenes Level",
    items: [
      "Neu in der Kategorie Zoo.",
      "Im Park baust du wie in Zoo Tycoon.",
      "Bewohner aus der Stadt kommen zu Besuch.",
      "Wie viele kommen, hängt von der Einwohnerzahl und davon ab, wie schön der Park ist.",
      "Gehege, Innenansicht, Tierhandlung, Streicheln.",
      "Alte Spielstände ziehen automatisch um.",
    ],
  },
  {
    version: "0.47",
    at: "19. Nov 2026, 21:05 Uhr",
    title: "Zoo mit Tiergehegen",
    items: [
      "Neue Baukategorie Zoo.",
      "Tierhandlung mit 17 Arten aus vier Herkünften.",
      "Raubtiere wie Löwe, Bär, Wolf und Eisbär leben nur mit Artgenossen; der Shop zeigt, was nicht zusammenpasst.",
      "Innenansicht jedes Geheges.",
      "Nachwuchs mit Familiennamen, Stammbaum und vererbten, sichtbaren Genen.",
      "Schönere Gehege.",
      "Runde, niedliche Low-Poly-Tiere.",
    ],
  },
  {
    version: "0.46",
    at: "19. Nov 2026, 19:31 Uhr",
    title: "Schlankes Baumenü, näher ranzoomen",
    items: [
      "Baumenü viel flacher.",
      "Obere Leiste schlanker und eleganter, auf dem Handy überlagert sich nichts mehr.",
      "Viel näher zoomen, bis auf Straßenhöhe; nah dran kippt die Kamera in die Seitenansicht.",
      "Nacht und Meer auf Handys und der Grafikstufe Schonend nicht mehr zu dunkel.",
      "Neuigkeiten zeigen jetzt Datum und Uhrzeit.",
    ],
  },
  {
    version: "0.45",
    at: "19. Nov 2026, 16:27 Uhr",
    title: "Neues Baumenü, hellere Nacht, Auftragstafel",
    items: [
      "Baumenü mit Icon-Leiste unten.",
      "Schnellknöpfe für Strom- und Wasserleitungen, Abriss, Verschieben und Drehen direkt neben den Kategorien.",
      "Nacht nur noch leicht dunkler: warmes Blau-Violett, leuchtende Fenster, weiche Übergänge am Abend und Morgen.",
      "Mehr Leben.",
      "Neue Auftragstafel (Taste J).",
    ],
  },
  {
    version: "0.44",
    at: "18. Nov 2026, 01:39 Uhr",
    title: "Musik, Stadtleben und mehr Tempo",
    items: [
      "Dynamische Musik, die sich mit der Tageszeit ändert.",
      "Klang-Einstellungen.",
      "Stadtränge vom Außenposten bis zur Metropole.",
      "Deutlich weniger Rechenzeit pro Bild und ein viel kleinerer Download. Der Ton lädt erst nach dem ersten Klick.",
    ],
  },
  {
    version: "0.43",
    at: "17. Nov 2026, 12:08 Uhr",
    title: "Hafen am Ufer, Leitungen klarer",
    items: [
      "Hafen steht auf dem Küstenfeld direkt am Meer — ohne Straße.",
      "Alte Speicherstände ohne Meer bekommen eine Küste am Kartenrand.",
      "Strom- und Wasserleitungen.",
      "Versorgt ist ein Gebäude, wenn Leitung, Rohr oder Werk im Umkreis von einem Feld liegt.",
    ],
  },
  {
    version: "0.42",
    at: "17. Nov 2026, 02:08 Uhr",
    title: "Hafen, Meer und Handel im Feinschliff",
    items: [
      "Hafen mit Kai, Pier, Kran (bewegt Container), Lager, Leuchtturm und bunten Containern.",
      "Flughafen mit Startbahn-Markierungen, Glas-Terminal und Tower.",
      "Hügel und Küste.",
      "Handelspanel zeigt Route, Ware, Zeit, Plätze und Gewinn.",
      "Neue Aufträge: Hafenstadt und Logistik-Verbund. Grafikqualität Auto/Hoch/Mittel/Schonend bleibt gültig.",
    ],
  },
  {
    version: "0.41",
    at: "17. Nov 2026, 01:25 Uhr",
    title: "Hafen, Hügel und Strandglück",
    items: [
      "Neuer Hafen unter Verkehr.",
      "Hafen handelt in großen, günstigen, langsamen Ladungen.",
      "Export sättigt den Markt: Preise fallen und erholen sich mit der Zeit — kein Endlosgeld.",
      "Neue Karten haben sanfte Hügel.",
      "Häuser nah am Strand machen die Bewohner sehr glücklich.",
      "Bewohner sind stilisierte Low-Poly-Figuren (runder Kopf, Körper, Arme/Beine, bunte Kleidung).",
    ],
  },
  {
    version: "0.40",
    at: "16. Nov 2026, 13:48 Uhr",
    title: "Stadt im Konzeptlicht",
    items: [
      "Beleuchtung, Himmel, Meer und Gelände folgen der Key-Art.",
      "Nachts bleibt die Karte nur etwas dunkler, mit warmen Fenstern, Laternen und einem blauen Himmel.",
      "Grafikqualität unter Nachfrage.",
      "Neue Städte starten morgens um 07:00, mit warmem Morgenlicht wie in der Key-Art.",
    ],
  },
  {
    version: "0.39",
    at: "8. Nov 2026, 14:52 Uhr",
    title: "Aufträge im Blick & neues Baumenü",
    items: [
      "Der aktuelle Auftrag steht jetzt immer oben im Bild — mit Fortschritt, Belohnung und kurzem Hinweis beim Start.",
      "Erledigte Aufträge werden groß gefeiert, inklusive Belohnung und dem nächsten Auftrag.",
      "Das Baumenü ist nach Kategorien sortiert.",
    ],
  },
  {
    version: "0.38",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Stabiler Bau & Handy",
    items: [
      "Straßen und Zonen überschreiben keine Gebäude mehr. Laternen abreißen lässt Straße und Leitung stehen.",
      "Abriss von Gebäuden fragt nach.",
      "Koop übernimmt Biom und Wald.",
    ],
  },
  {
    version: "0.37",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Nachtlicht & Laternen",
    items: [
      "Nachts ist die Stadt dunkel — Häuser und Betriebe mit Strom leuchten selbst und ein Stück weit um sich herum.",
      "Laternen baust du unter Versorgung (auch auf Straßen und Stromleitungen).",
    ],
  },
  {
    version: "0.36",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Werte immer im Blick",
    items: [
      "Die Statusleiste (Kasse, Einwohner, Strom …) ist standardmäßig sichtbar und lässt sich über „Werte“ ausblenden.",
      "Hover oder Klick auf einen Wert erklärt, was er bedeutet.",
    ],
  },
  {
    version: "0.35",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Solo oder Koop wählen",
    items: [
      "Neue Stadt: Solo starten oder Koop starten.",
      "Gespeicherte Städte haben Solo- und Koop-Buttons. Online-Räume zeigen Beitreten.",
    ],
  },
  {
    version: "0.34",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Karten & Biome",
    items: [
      "Beim Anlegen.",
      "Kartenvorschau zeigt die Landschaft vor dem Start. Zufalls-Seed per Knopf.",
      "Terrain-Generation mit Fjorden, Inselketten und biomtypischer Vegetation.",
    ],
  },
  {
    version: "0.33",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Stadt im Rhythmus",
    items: [
      "Rushhour morgens und abends: mehr Autos und Fußgänger, vollere Straßen, langsameres Tempo.",
      "Nachts ruhiger, mit Scheinwerfern und Straßenlaternen. Oben steht der aktuelle Stadtpuls.",
    ],
  },
  {
    version: "0.32",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Bauernhof ausbauen",
    items: [
      "Höfe starten mit Getreide. Im Infofenster: Tiere kaufen, zurück zu Getreide, Bewässerung und Silo.",
      "Anbau ist von außen sichtbar (goldener Acker vs. Weide mit Tieren). Ausbauten ändern das Modell.",
      "Tiere und Verbesserungen erhöhen die Nahrung; der Stand speichert sich und gilt auch im Koop.",
    ],
  },
  {
    version: "0.31",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Bessere Autos",
    items: [
      "Limousine, Kleinwagen, Kombi und Transporter haben eigene Modelle mit Fenstern.",
    ],
  },
  {
    version: "0.30",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Tag, Nacht und Fußgänger",
    items: [
      "Gemeinsamer Tag-Nacht-Zyklus (etwa 5 Minuten pro Tag) für Solo und Koop, mit Uhr und Wetter oben.",
      "Hell und dunkel wechseln; manchmal regnet es. Tag- und Nachtschichten beleben die Straßen unterschiedlich.",
      "Bewohner laufen auf dem Gehweg. Wer gerade arbeitet, ist nicht unterwegs.",
    ],
  },
  {
    version: "0.29",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Drehen und Nahzoom",
    items: [
      "Neuer Schauen-Modus Drehen neben Verschieben: Ziehen orbitiert die Kamera, mit Cursor-Hinweis.",
      "Doppelklick oder Doppeltipp auf ein Gebäude (Lupe oder Verschieben) zoomt nah heran.",
    ],
  },
  {
    version: "0.28",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Feedback und Atmosphäre",
    items: [
      "Kurze Sounds beim Bauen, Ablehnen, Auftrag und Level-Ende.",
      "Neue Gebäude poppen kurz auf. Versorgungs-Icons pulsieren.",
      "Schule, Klinik und Co. zeigen beim Platzieren den Wirkungsradius.",
      "Auftrags-Toasts und die Kasse reagieren sichtbarer. Level-Ende fährt weicher ein.",
      "Im Baumodus hängt ein Hinweis am Zeiger; Doppelklick beendet den Modus.",
    ],
  },
  {
    version: "0.27",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Testbericht-Fixes",
    items: [
      "Gebäude gehen vor Autos bei der Lupe; Infofenster springt nicht mehr von allein um.",
      "Verschieben endet beim Wechseln des Werkzeugs. Zoom folgt dem Mauszeiger, Level starten in der Übersicht.",
      "Straßen mit Lücke (Wasser/Rand) werden verweigert.",
      "Löschen fragt nach und räumt lokal plus Server gemeinsam ab (ohne Eigentümer-Sperre, Testphase).",
      "Escape schließt Städte und Neuigkeiten. Mobile: Bau-Menü und Chat lassen sich scrollen.",
    ],
  },
  {
    version: "0.26",
    at: "4. Nov 2026, 18:28 Uhr",
    title: "Flughafen: Strom, Wasser, Nahrung",
    items: [
      "Der Flughafen gilt als versorgt, wenn Leitungen oder Rohre ihn berühren.",
      "Nahrung ist ein stadtweiter Vorrat.",
    ],
  },
  {
    version: "0.25",
    at: "4. Nov 2026, 18:26 Uhr",
    title: "Städtemenü",
    items: [
      "Das Startmenü ist klarer: Name oben, dann Neue Stadt und Levels, darunter die Städte als Karten.",
      "Gespeicherte Städte zeigen Einwohner und zuletzt gespielt. Laufende Koop-Städte bleiben grün markiert.",
      "Eine leere Liste erklärt, wie man die erste Stadt anlegt. Koop-Hosten steht darunter.",
    ],
  },
  {
    version: "0.24",
    at: "4. Nov 2026, 17:49 Uhr",
    title: "Leitungen, Flughafen, Nahrung",
    items: [
      "Strom und Wasser folgen dem Raster: Ecken und T-Stücke ohne schräge Geisterstücke.",
      "Ein Haus direkt neben Kraftwerk oder Wasserwerk gilt als versorgt, auch ohne Leitung auf der Kante.",
      "Neuer Flughafen.",
      "Nahrung kommt vom Bauernhof.",
      "Getreide ist günstig im Import.",
    ],
  },
  {
    version: "0.23",
    at: "4. Nov 2026, 17:17 Uhr",
    title: "Handy und Tablet",
    items: [
      "Auf schmalen Bildschirmen klappen Menü, Aufgabe, Kasse, Nachfrage und Chat ein. Die Karte bleibt frei.",
      "Unten liegen kleine Buttons für Bauen, Verschieben, Städte und Nachfrage. Ein Finger baut, zwei Finger zoomen.",
      "Am großen Bildschirm bleibt die Oberfläche wie bisher.",
    ],
  },
  {
    version: "0.22",
    at: "4. Nov 2026, 17:01 Uhr",
    title: "Eigene Städte, Chat, Koop",
    items: [
      "Jede Stadt hat einen eigenen Speicherplatz.",
      "Nach dem Erstellen und nach dem Speichern steht die Stadt in der Liste. Nach dem Neuladen auch.",
      "Im Chat lassen sich die Nachrichten scrollen.",
      "Wenn jemand den Tab schließt, bleibt die Koop-Stadt für die anderen offen.",
    ],
  },
  {
    version: "0.21",
    at: "4. Nov 2026, 16:39 Uhr",
    title: "Automatisch speichern",
    items: [
      "Eigene Städte speichern sich alle zwei Minuten von selbst, nicht im Level-Modus.",
      "Rechts unten erscheint kurz „Stadt gespeichert“.",
    ],
  },
  {
    version: "0.20",
    at: "4. Nov 2026, 16:36 Uhr",
    title: "Städtemenü, Verschieben, Koop-Zeiger",
    items: [
      "Im Städtemenü steht zuerst dein Name, dann eine neue Stadt erstellen, danach die vorgefertigten Levels.",
      "Unter Schauen gibt es Verschieben: Ziehen bewegt die Karte, auch ohne rechte Maustaste.",
      "Im Koop siehst du den Zeiger der anderen Person mit Namen auf der Karte.",
    ],
  },
  {
    version: "0.19",
    at: "4. Nov 2026, 16:28 Uhr",
    title: "Chat, Städtemenü, Baumenü",
    items: [
      "Rechts oben gibt es Chat. Zugeklappt zeigt eine Zahl, wenn etwas Neues da ist.",
      "Im Koop schreibt ihr euch über denselben Raum, frei oder im Level.",
      "Das Städtemenü hat oben ein X. So kommst du zurück, ohne neu zu laden.",
      "Abriss und Aufschütten stehen unter Gelände, Leitungen bei der Versorgung.",
      "Im Städtemenü stehen laufende Koop-Räume grün als Online-Koop-Stadt, bereit zum Beitreten.",
    ],
  },
  {
    version: "0.18",
    at: "4. Nov 2026, 14:15 Uhr",
    title: "HUD ohne Überlappung",
    items: [
      "Aufgabe, Menü, Spielerliste und Inspektor liegen nebeneinander, nicht übereinander.",
      "Die Spielerliste und die Lupe teilen sich die rechte Seite: immer nur eines ist offen.",
    ],
  },
  {
    version: "0.17",
    at: "4. Nov 2026, 14:15 Uhr",
    title: "Level-Koop und Spielerliste",
    items: [
      "Die Aufgabe bleibt oben rechts sichtbar. Ein Klick öffnet das Briefing wieder.",
      "Jedes Level geht auch zu zweit: Raum l3-hauptstadt ist Level 3 in der Stadt hauptstadt.",
      "Beim ersten Besuch fragt das Spiel nach dem Namen. Die Spielerliste zeigt, wer da ist.",
    ],
  },
  {
    version: "0.16",
    at: "4. Nov 2026, 14:15 Uhr",
    title: "Level-Modus",
    items: [
      "Im Menü Städte gibt es zehn Level. Level 1 ist frei, der Rest geht nacheinander auf.",
      "Jedes Level hat eine klare Aufgabe. Geschafft schaltet das nächste frei.",
      "Freies Bauen und Koop bleiben wie sie sind.",
    ],
  },
  {
    version: "0.15",
    at: "3. Nov 2026, 18:10 Uhr",
    title: "Aufträge und Nachfrage",
    items: [
      "Links unten liegt immer ein Auftrag. Erledigt bringt eine Prämie.",
      "Die Stadt bekommt einen Rang, vom Außenposten bis zur Großstadt.",
      "Ab 25 Nachfrage gibt es beim Bauen bis zu 40 % des Preises zurück.",
    ],
  },
  {
    version: "0.14",
    at: "3. Nov 2026, 17:45 Uhr",
    title: "Runde Küste",
    items: [
      "Die Inselkante ist gerundet, ohne die eckigen Kacheln am Ufer.",
      "Eine Böschung geht unter die Wellen, damit das Meer nicht mehr durch den Boden schneidet.",
    ],
  },
  {
    version: "0.13",
    at: "3. Nov 2026, 17:08 Uhr",
    title: "Runde Insel, dichtes Ufer",
    items: [
      "Die Insel ist eine Küste mit Buchten, kein Rechteck mehr.",
      "Das Meer bleibt unter dem Boden. Wellen schneiden nicht mehr durchs Land.",
    ],
  },
  {
    version: "0.12",
    at: "3. Nov 2026, 17:00 Uhr",
    title: "Meer, Modelle, Aufschütten",
    items: [
      "Um die Insel liegt Meer bis zum Horizont, die Fläche bewegt sich.",
      "Wohnhäuser, Läden, Fabriken und öffentliche Gebäude haben eigene Modelle.",
      "Aufschütten macht aus einem Wasserfeld Land, für 8.000 € das Stück.",
      "Das Baumenü und dieser Verlauf sind neu.",
    ],
  },
  {
    version: "0.11",
    at: "3. Nov 2026, 16:46 Uhr",
    title: "Insel und Kasse",
    items: [
      "Neue Städte liegen auf einer Insel, mit Küste, Fluss und manchmal einem See.",
      "Wohnhäuser zahlen Steuern, besetzte Betriebe bringen den Gewinn.",
      "Unter der Kasse steht, was alle zwei Sekunden übrig bleibt.",
    ],
  },
  {
    version: "0.10",
    at: "3. Nov 2026, 16:20 Uhr",
    title: "Brücken, Jobs, einzelne Häuser",
    items: [
      "Brücken über Wasser, mit Rampe und Türmen. Autos fahren auf der Fahrbahn.",
      "Strom und Wasser lassen sich über Straßen, Brücken und Wasser legen.",
      "Einzelne Häuser, Läden und Fabriken statt eines Zonenpinsels.",
      "Arbeitslose stellt man im Betrieb an. Offene Stellen und Arbeitslose zeigen ein Symbol.",
    ],
  },
  {
    version: "0.9",
    at: "3. Nov 2026, 15:30 Uhr",
    title: "Stadt, Netze, Speicher",
    items: [
      "Häuser zeigen Familien, Autos und Bildung. Ein Abschluss braucht eine Schule in der Nähe.",
      "Eine Leitung versorgt eine zusammenhängende Häusergruppe.",
      "Städte lassen sich speichern, laden und löschen. Koop geht im gleichen Netzwerk.",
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
