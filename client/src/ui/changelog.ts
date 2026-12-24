export interface PatchNote {
  version: string;
  at: string;
  title: string;
  items: string[];
}

export const CHANGELOG: PatchNote[] = [
  {
    version: "0.161.1",
    at: "24. Dez 2026, 01:24 Uhr",
    title: "Laternen immer neben der Straße oder frei",
    items: [
      "Straßenlaternen nie auf der Fahrbahn: Laternen auf Straßenzellen stehen jetzt strikt auf dem äußeren Gehwegrand/Grünstreifen (±4,52) abseits der Fahrspuren und Strommasten — niemals mehr auf dem Asphalt oder mitten in Kreuzungen; auf freien Feldern stehen sie weiterhin mittig.",
    ],
  },
  {
    version: "0.161.0",
    at: "24. Dez 2026, 01:21 Uhr",
    title: "Freie Stromleitungen über Straßen, flüssige Zebrastreifen-NPCs, Vorgärten & Uferdetails",
    items: [
      "Stromleitungen ohne Pfosten auf der Fahrbahn: Querende Leitungen über Straßen, Kreuzungen und Brücken überspannen die Fahrbahn jetzt frei und hoch über Autos und LKWs — ohne einen einzigen Strommast auf dem Asphalt. Entlang von Straßen stehen Masten strikt auf dem äußeren Grünstreifen jenseits des Bordsteins.",
      "Flüssige Zebrastreifen-Übergänge & besseres NPC-Verhalten: Der abrupte Gehweg-Sprung an Kreuzungen (das frühere „Nach-vorne-Schieben“ auf den ersten Metern vor dem Zebrastreifen) ist behoben — Fußgänger folgen jetzt durchgehenden Gehweg- und Ecken-Wegpunkten, bremsen bei herannahenden Autos am Bordstein ab, weichen einander sanft seitlich aus und koppeln ihren Walk-Cycle in Stadt und Park direkt an die echte Laufdistanz.",
      "Wohn- & Gewerbe-Vorgärten: Häuser, Stadthäuser und kleine Läden erhalten liebevolle Parkschild-Vorgärten mit geschnittenen Buchsbaumhecken, warmen Holzzäunen und steingefassten Blumenbeeten — strikt innerhalb des eigenen Grundstücks und gebatcht als InstancedMesh.",
      "See- & Uferdetails: Ruhige Binnenseen und geschützte Buchten werden jetzt von Rohrkolben-Schilfbüscheln, abgerundeten Ufersteinen und vereinzelten kleinen Holzstegen mit zwei tauumwickelten Pollern gesäumt — harmonisch abgestimmt auf alle fünf Biome.",
    ],
  },
  {
    version: "0.160.0",
    at: "24. Dez 2026, 00:59 Uhr",
    title: "Nacht-Renderer-Stabilität, synchrones Park-Klima & grüne Testsuiten",
    items: [
      "Desktop-Nacht-Glitch behoben: Im Glühwürmchen-Shader (und den Wasser-/Himmels-Shadern) wurden alle pow()-Aufrufe gegen 0/Negativwerte abgesichert, sodass im Nacht-Bloom auf Desktop-Grafik keine NaN-Artefakte (schwarzes Rechteck) mehr entstehen; zudem skaliert der Bloom-Composer bei Resize und Qualitätswechsel nun sauber mit der Display-PixelRatio.",
      "Synchronisierte Park-Nachtstimmung: Die Erlebnispark-Leiste, Statistik-Ansicht und 3D-Szene verwenden nun durchgängig dieselbe Klima-Vorschau (viewClimate) und ziehen Lichtstimmung und Laternen direkt beim Sync nach — ohne Diskrepanz zwischen Nacht-Uhrzeit und 3D-Beleuchtung.",
      "Besucher-Cap & Testsuiten komplett grün: Freundesgruppen im Park (ParkCrowd.spawn) respektieren jetzt strikt das Besucher-Limit, und die Offline-Besuchermodell-Checks prüfen geerdete Posen sowie Lauf-/Sprung-Flugphasen sauber getrennt — alle zwölf Testsuiten sind wieder grün.",
    ],
  },
  {
    version: "0.159.0",
    at: "24. Dez 2026, 00:25 Uhr",
    title: "RCT3-Besucher-Luftballons & Stadt-Straßendetails im Parkschild-Stil",
    items: [
      "RCT3-Luftballons für Parkbesucher: Gäste, die am Souvenirshop einkaufen (sowie ein sichtbarer Teil der Parkbesucher), tragen jetzt glänzende, rundliche Luftballons in den Parkschild-Farben (Signalrot, Goldgelb, Türkis, Waldgrün, Creme) an einer feinen Schnur über der Schulter, die beim Gehen sanft im Wind mitwippen und bei Fahrgeschäften automatisch ausgeblendet werden — komplett gebatcht in 2 InstancedMesh-Drawcalls.",
      "Stadt-Straßendetails & Parkschild-Stadtmöbel: Z-Fighting-freie Zebrastreifen in warmem Cremeweiß an 3- und 4-Wege-Kreuzungen sowie kleine Haltestellen-Schilder im Parkschild-Stil, rote Briefkästen und bepflanzte Eck-Pflanzkübel entlang belebter Wohn- und Gewerbeviertel mit sauberem Abstand zu Fahrbahnen, Gebäuden und Lichtmasten.",
      "Mobile-Feinschliff im Zu-Fuß-Modus: Noch mehr Luft zwischen Lauf-Joystick und ausgeklappter Bauleiste auf kleinen Handy-Bildschirmen.",
    ],
  },
  {
    version: "0.158.1",
    at: "23. Dez 2026, 23:45 Uhr",
    title: "Hotfix: Weicher Studio-Schornstein-Rauch jetzt live",
    items: [
      "Weicher Studio-Rauch aus Schornsteinen ist jetzt live: Die Schwaden von Kraftwerk, Industrie, Sägewerk und Wohnhäusern steigen nun als kleine, rundliche, sanft schattierte Rauchwölkchen auf, wachsen beim Aufsteigen, driften im Wind ab und verblassen weich — statt der früheren riesigen, kantigen Kristall-Brocken.",
      "Simulationstests für die kombinierte Versorgungsleitung aktualisiert: Wird die Leitung dort verlegt, wo bereits eine Leitung läuft, gilt das wie im Spiel als erledigt statt als Fehler.",
    ],
  },
  {
    version: "0.158.0",
    at: "23. Dez 2026, 23:37 Uhr",
    title: "Erlebnispark-Dressing im RCT3-Flair, Abend-/Nachtstimmung & Mobile-Zu-Fuß-Feinschliff",
    items: [
      "Erlebnispark-Dressing im Parkschild-Stil: Blumenkübel mit Holzleisten, Messingrand und bunten Blüten an Park-Kreuzungen und am Eingangstor, farbenfrohe Wimpelketten (Ocker, Waldgrün, Creme, Koralle) zwischen den Park-Laternen sowie RCT3-Eingangsschilder mit Samtseil-Pollern an Fahrgeschäften — vollständig gebatcht/instanced und sauber freigegeben.",
      "Gemütlichere Abend- & Nachtstimmung in Park und Stadt: Wärmere Bodenlicht-Pools unter Laternen, Ständen, Fahrgeschäften und Achterbahn-Stationen, sanftes Einsetzen der Abendbeleuchtung zur goldenen Stunde sowie klarere Mondlicht-Lesbarkeit und wärmere Ufer-Spiegelungen auf dem Nachtmeer.",
      "Mobile-UX im Zu-Fuß-Modus repariert: Das Park-Baumenü klappt beim Start von ‚Zu Fuß‘ automatisch ein (und der Einklapp-Pfeil schließt die Kartenleiste nun zuverlässig), sodass der Lauf-Joystick auf dem Handy nichts mehr überlappt.",
      "Weicher Studio-Rauch aus Schornsteinen: Die Schornstein-Schwaden von Kraftwerk, Industrie, Sägewerk und Wohnhäusern waren riesige, kantige, halbtransparente Kristall-Brocken, die bis in den Himmel ragten. Jetzt steigen kleine, rundliche, sanft schattierte Rauchwölkchen auf, die beim Aufsteigen wachsen, im Wind abdriften und weich verblassen.",
    ],
  },
  {
    version: "0.157.0",
    at: "23. Dez 2026, 23:05 Uhr",
    title: "Alle 5 Biome im Studio-Diorama-Look & End-to-End-Release-QA",
    items: [
      "Alle 5 Karten-Biome (Gemäßigt, Trocken, Alpin, Tropisch, Archipel) haben eigene Studio-Atmosphären für Himmel, Sonnenlicht, Nebel und Meerwasser — ohne zusätzliche Drawcalls.",
      "Biom-Veredelung im Detail: Trocken mit warmen Terrakotta-Dünen, sonnigen Sandstein-Felsen und grünem Oasen-Ufersaum; Alpin mit sattem Almgrün, dunklen Nadelwäldern, kühlem Bergsee-Blau und schneebedeckten Gipfeln; Tropisch mit lebendiger Türkis-Lagune, hellem Korallensand und sonnigen Dschungel-Kronen; Archipel mit frischem Insel-Blaugrün und hellen Sandbuchten.",
      "Die Lobby-Kartenvorschau spiegelt nun für jedes Biom die echten Wasser-, Strand-, Oasen- und Schneegipfel-Farben wider.",
      "Kompletter End-to-End-QA-Check auf Mobile (375×812) und Desktop durch Lobby, Stadtbau, Erlebnispark, Hafen/Boote, Zu-Fuß-Modus sowie alle 8 Testsuites mit 0 Fehlern bestanden.",
    ],
  },
  {
    version: "0.156.0",
    at: "23. Dez 2026, 22:56 Uhr",
    title: "Studio-Natur (Bäume & Moos-Felsen), Heißluftballons, Abend-Glühwürmchen & Einstellungs-Feinschliff",
    items: [
      "Handgemachte Studio-Diorama-Natur auf der gesamten Insel: Sechs neue, warm abgestimmte 3D-Baumarten (Sonnen-Eiche mit Wurzelanläufen, Silber-Birke mit dunklen Rindenbändern, Park-Linde, gestufte Alpen-Fichte & Douglasie) sowie geschichtete Moos-Granitfelsen, Sandstein-Ausläufer und Kieselgruppen mit Grasbüscheln ersetzen die kühlen Standard-Modelle — vollständig animiert im sanften Wind.",
      "Lebendiger Himmel & Abendmagie: Bunte Parkschild-Heißluftballons (Signalrot, Waldgrün, Goldocker) mit Weidenkorb und warm flackerndem Brennerlicht in der Dämmerung gleiten gemächlich über Stadt und Küste (bei Regen bleiben sie am Boden). Dazu tanzen abends und nachts bis zu 120 GPU-animierte, sanft blinkende Glühwürmchen über Wiesen, Parks und Seeufern.",
      "Einstellungs-Menü & Desktop-Zoom-Leiste repariert: Doppelte Overlay-Checkboxen (Zonen/Stromnetz/Wassernetz) im Einstellungs-Panel entfernt, alle Schalter sauber linksbündig ausgerichtet und die Desktop-Zoom-Leiste (+/–) links neben dem Panel platziert, damit nichts mehr überlappt.",
    ],
  },
  {
    version: "0.155.0",
    at: "23. Dez 2026, 22:37 Uhr",
    title: "Brücken, Erlebnispark-Tor, Einschienenbahn-Stationen & Zu-Fuß-Feinschliff",
    items: [
      "3×3-Erlebnispark-Stadteingang im Parkschild-Studio-Look: gestufte Stein-/Ziegel-Sockel mit Messingringen, geschwungener Torbogen mit goldenem Schlussstein, warmen Torbogen-Lämpchen, Mosaik-Kompass auf dem Vorplatz, Holzbänken, Formschnitt-Hecken, gestreiften Kassen-Markisen und stimmungsvoller Nachtbeleuchtung.",
      "Brücken & Einschienenbahn-Stationen veredelt: durchgehende Steinbrüstungen und dunkle Stahlgeländer, solide Pfeilersockel, warme Brückenlaternen mit Eisenhaube und Nachtschein sowie neue Parkschild-Bahnhöfe (waldgrünes Stufendach mit Goldkrone, Glas-Windschutz, Wartebänken und beleuchteten Bahnsteig-Leisten).",
      "Studio-Parkplatz mit rot-weißer Einfahrtsschranke, Parkschild-Kassenhäuschen, Doppel-Laterne, Radstoppern und Eck-Pflanzkübeln.",
      "Zu-Fuß-Modus mit sanftem, bewegungsreduktions-freundlichem Schritt-Wippen, natürlichem Blickwinkel und kollisionsfreiem Parkschild-Mobile-HUD.",
      "Balance-Test deterministisch repariert (fester Map-Seed und stabile Holz-Anlaufphase).",
    ],
  },
  {
    version: "0.154.0",
    at: "23. Dez 2026, 22:17 Uhr",
    title: "Regen- & Goldene-Stunde-Atmosphäre, Studio-Wohnen & Gewerbe und Performance-Feinschliff",
    items: [
      "Lebendige Regen-Atmosphäre & Plätscher-Ringe: Regenwetter zeichnet jetzt feine, windgeneigte 3D-Regenstreifen in einem einzigen Drawcall sowie 120 gepoolte Regentropfen-Plätscher-Ringe auf Meer, Seen und nassen Straßen — eingebettet in ein frisches Schieferblau-Licht mit sanft leuchtenden Fenstern und Straßenlaternen statt matschigem Grau (auch im Erlebnispark).",
      "Goldene Stunde & Morgenlicht verfeinert: Harmonische Diorama-Farben bei Sonnenaufgang und Sonnenuntergang mit warmem Bernstein-/Aprikosen-Horizont, kühlem Schatten-Fill und weicher Nebel-Tiefe.",
      "Wohnen & Gewerbe komplett auf Studio-Niveau (Stufen 1–5+): Alle sechs Wohn- und Gewerbe-Ausbaustufen (Kleines Haus, Stadthaus/Mehrfamilienhaus, Art-Deco-Wohnturm, Eck-Café/Laden, Stadt-Kontor/Bürohaus und Grand-Emporium-Kaufhaus) nutzen jetzt handgemachte Studio-3D-Modelle mit Fensterläden, Blumenkästen, gestreiften Café- und Laden-Markisen, Balkonen, Dachgauben, gläsernen Tonnendächern und mehrfarbig warm leuchtenden Abendfenstern.",
      "Performance- & Speicher-Audit: Per-Frame-Objekt-Allokationen in Licht-, Stadt-, Park- und Tauch-Hot-Loops eliminiert sowie fehlende GPU-Freigaben (ParkNightLights, ZooLayer und Park-Overlays) beim Schließen des Erlebnisparks ergänzt — stabiler Speicherverbrauch und konstante Mobile-Framezeiten um 2 ms.",
    ],
  },
  {
    version: "0.153.0",
    at: "23. Dez 2026, 21:36 Uhr",
    title: "Holzfäller-Sägewerk, Studio-Fabriken, 3D-LKW-Fracht & lebendiger Startscreen",
    items: [
      "Holzfäller-Sägewerk mit rotierendem Kreissägeblatt: Handgemachte Blockbohlen- und Fachwerk-Forsthütte mit offenem Sägedach, Sägetisch, frisch geschnittenem Balken, glänzendem gezahntem Kreissägeblatt (instanziiert animiert), gestapelten Baumstämmen mit hellen Schnittflächen, goldenen Sägespäne-Haufen und hölzerner Laderampe.",
      "Studio-Industrie & Fabriken (Stufen 1–5+): Werkstätten, Backstein-Fabriken und Großwerke nutzen jetzt eigene handgemachte 3D-Modelle statt schlichter Platzhalter — mit 3-fach-Sheddach und verglasten Oberlichtern, dunklen Stahlsprossen-Fenstern samt Steinsimsen, seitlichen Stahl-Silos, Rohrbrücken, Verladerampen, weicheren Diorama-Rauchwolken und warm leuchtenden Fabrikfenstern bei Nacht.",
      "Speditions-LKWs mit unverwechselbarer 3D-Fracht & Nacht-Scheinwerfern: Veredelte Zugmaschinen (Kühlergrill, Chrom-Seitenspiegel, Auspuff, Radkästen, silberne Felgen, Dach-Positionsleuchten, weiche Scheinwerfer-Lichtkegel & rote Rücklichter bei Nacht) sowie auf einen Blick erkennbare 3D-Ladungen: Baumstämme mit hellen Schnittenden & Stahl-Rungen (Holz), metallische I-Träger & Stahl-Coils (Stahl), prall gefüllte Obst-/Gemüsekisten mit gestreiftem Marktdach (Lebensmittel) und verzurrte Parkschild-Versandpaletten (Waren).",
      "Veredelter Startscreen mit Riesenrad-Atmosphäre: Die Titelszene hinter dem transparenten Vollbild-Profilscreen erstrahlt jetzt mit warmem Abendhimmel-Verlauf, weichen Sonnen- & Mond-Halos, sanft ziehenden Wolken, gleitenden Möwen, funkelnden goldenen Riesenrad-Lichtern, warm beleuchteten Gondelfenstern und schimmernder Promenaden-Reflexion — ganz ohne Unschärfe-Filter.",
    ],
  },
  {
    version: "0.152.0",
    at: "23. Dez 2026, 21:03 Uhr",
    title: "Studio-Boote mit Kielwasser & Positionslichtern, Küstenleben, Tauch-Atmosphäre & Mobile-QoL",
    items: [
      "Studio-Forschungsboote & Hafenflotte: Gestufter Rumpf mit roter Wasserlinie, Teak-Plankendeck, rundumlaufender Reling, verglastem zweistöckigem Steuerhaus, Rettungsringen an beiden Bordwänden, wehendem Mast-Wimpel sowie warmen maritimen Positionslichtern bei Nacht (Backbord rot, Steuerbord grün, Topp- & Hecklicht warmweiß mit weichem Radial-Glow und sanft leuchtender Kabine).",
      "Seidige Kielwasser- & Heckwellen-Spur: Fahrende Forschungsboote und Hafenboote ziehen jetzt eine gepoolte, performante Kielwasser-Spur aus weich auslaufenden Schaum-Ringen und gefedertem V-Bug-/Heck-Gischt hinter sich her — ganz ohne Frame-Einbruch.",
      "Lebendige Küste & Strand-Atmosphäre: Sandstrände und Uferbereiche sind jetzt sauber geerdet und instanziiert mit runden Ufersteinen, warmem Dünengras, verwitterten Holz-Anlegepfählen mit Tauwerk und fröhlichen gestreiften Sonnenschirmen samt Strandtuch belebt.",
      "Magische Unterwasser- & Tauch-Szene plus Mobile-QoL (375×812): Verfeinerte schimmernde Unterwasser-Lichtstrahlen (God-Rays) und stärkere Meeresboden-Kaustik, funkelnde Schwebepartikel, kontinuierlich aufsteigende Riff-Luftblasen-Ströme, lebendigere Fisch-Schwärme und kräftigere Korallen-Farben (weiterhin mit unbegrenzter Luft); dazu klarere Tauch-Plaketten im Parkschild-Stil, kollisionsfreier Tauch-Hinweis über dem Touch-Joystick und perfekt ausgerichtete 4-Spalten-Werte im mobilen Boots-Panel.",
    ],
  },
  {
    version: "0.151.0",
    at: "23. Dez 2026, 20:37 Uhr",
    title: "Studio-Achterbahn, 3D-Park-Stände, lebendige Gehege & sanfter Audio-Feinschliff",
    items: [
      "Achterbahn auf Studio-Niveau: Handgemachtes Parkschild-Stationshaus mit gestuften Sandstein-Bahnsteigen, gestreifter gezackter Dachblende, Holzstreben, farbigen Ein-/Ausgangs-Gattern, Giebelwappen und warmen Hängelaternen bei Nacht; neue Studio-Achterbahnwagen mit aerodynamischer Front-Nase, Parkschild-Streifen, Schienen-Drehgestellen, Sitzen, Sicherheitsbügeln und sanften Nacht-Scheinwerfern; alle Schienen- und Looping-Stützen stehen jetzt auf soliden Beton- und Stahl-Fundamentsockeln.",
      "Unverwechselbare 3D-Park-Stände & Nachtstimmung: Alle vier Park-Stände erhielten markante Studio-Silhouetten — Burger-&-Pommes-Imbiss mit riesigem 3D-Burger auf dem Dach, rot-cremefarbener Markise & Kreidetafel; Eis-&-Getränke-Pavillon mit gestreiftem Schirmdach, riesiger 3D-Eistüte & Becher mit Strohhalm; Souvenir-Boutique mit riesiger 3D-Geschenkbox samt Schleife, Plüsch-Auslage & Ballons; sowie ein neuer Parkschild-WC-Pavillon mit Dachreiter und Pflanzkübeln — abends sanft und warm unter den Markisen beleuchtet.",
      "Veredelte Tiergehege & organisches Tier-Leben: Alle Gehege erhielten saubere Stein-/Holz-Umrandungen mit goldbekrönten Eckpfeilern, biom-passende Schatten-Unterstände, Wassertränken, goldene Heu-Futtertröge und geschichtete Felsgruppen; die Tiere bewegen sich noch lebendiger mit natürlichem Kopfheben/-senken beim Grasen, neugierigem Umschauen in Pausen und sanftem Gang-Wippen.",
      "Dezenter Audio-Feinschliff: Bauen/Platzieren klingt jetzt als warmer, sanfter Holz-Marimba-Impuls mit feiner Tonhöhen-Variation und Abreißen als dezentes Staub-Setzen (respektvoll an die bestehenden Lautstärke- & Mute-Regeln gekoppelt; der Achterbahn-Jubel bleibt unverändert ganz leise).",
    ],
  },
  {
    version: "0.150.0",
    at: "23. Dez 2026, 20:00 Uhr",
    title: "Natur & Insel-Atmosphäre, Studio-Wahrzeichen, Fahrzeuge & taktiler Bau-Juice",
    items: [
      "Vielfältige Diorama-Natur & sanftes Wind-Wiegen: Mehrstufige Baum-Silhouetten und eine kuratierte Biom-Laubpalette (satte Grüntöne mit sanften Frühlings-, Herbstgold- und vereinzelten Blüten-Akzenten) sowie ein verfeinerter Wind-Sway-Shader, der sanfte Böen über die Baumkronen laufen lässt — ganz ohne zusätzliche Drawcalls.",
      "Lebendige Insel- & Himmels-Atmosphäre: 18 skulptierte, mehrstufige Diorama-Wolken ziehen kontinuierlich über die Insel, färben sich bei Sonnenauf- und -untergang warm gold-rosa und dunkeln nachts dezent ab; dazu kreisen detaillierte Möwen und Vögel mit realistischem Flügelschlag- und Gleit-Rhythmus über Küste, Hafen und Parks.",
      "Studio-Wahrzeichen & Fahrzeuge: Das Rathaus (6 Säulen mit Kapitellen, klassischer Giebel mit Goldwappen, Dachgauben, 4-seitiger Uhrturm, Kupferkuppel & Blumenbeete), der Fernsehturm (Glas-Pavillon, mehrstufige Panorama-Kanzel mit Goldbändern, Richtfunk-Antennen & pulsierendes rotes Flugwarnlicht bei Nacht) sowie das Riesenrad-Wahrzeichen (Parkschild-Torbogen, Doppelring-Felge, Sonnen-Nabe & Kassenhäuschen) glänzen auf Studio-Niveau; PKWs erhielten Seitenspiegel, Kühlergrill & Dachreling und die Einschienenbahn ein modernes Parkschild-Zugdesign mit Scheinwerfern und Schlusslichtern.",
      "Taktiler Bau- & Abriss-Juice in 3D: Beim Platzieren von Gebäuden, Straßen und Diensten lösen gepoolte 3D-Staub-Puff-Ringe, ein Boden-Impuls und ein knackiger Setz-Pop spürbares Feedback aus; beim Abreißen steigt eine passende Staub- und Schutt-Wolke auf.",
    ],
  },
  {
    version: "0.149.0",
    at: "23. Dez 2026, 19:35 Uhr",
    title: "Studio-Erlebnispark, Stadtpark-Springbrunnen, Sondergebäude & Wasserleben",
    items: [
      "Erlebnispark-Personal auf Studio-Niveau: Straßenkünstler mit Frack, Brokat-Weste, Zylinder, Münz-Hut und synchroner Kaskaden-Jonglage sowie drei charmante Maskottchen-Kostüme (Park-Bär in Latzhose, Park-Fuchs mit Schal & buschigem Schwanz, Park-Löwe mit Mähne & Weste) mit beiden animierten Armen, Winken und Jubel-Drehung.",
      "Studio-Fahrgeschäfte & Park-Nachtstimmung: Karussell (Zirkuszelt, Goldkrone, 8 geschnitzte Pferdchen mit sanftem Wippen), Riesenrad (Fachwerk-Stützen, Doppelring & 8 Gondeln), Autoscooter (offener Licht-Pavillon, dunkle Arena, 6 farbige Autos mit Stromabnehmern) und Aussichtsturm (360°-Panoramakabine) — nachts eingerahmt von warmen Lichterketten zwischen Laternen und funkelnden Fahrgeschäft-Kronen.",
      "Stadtpark & Sondergebäude neu gebaut: Stadtpark mit türkisem Springbrunnen-Becken, animierter mehrstrahliger Fontäne, Pflasterwegen, Hecken, Blumenbeeten und Bänken; Kraftwerk mit Turbinenhalle, Transformator-Isolatoren, Kühlturm & aufsteigendem Dampf; Wasserwerk mit blauem Wasserturm, Wasserstandsanzeige, Rohrleitungen & Klärbecken; Universität mit 6-Säulen-Portal, Patina-Kuppel & Fahne; Flughafen mit Glas-Terminal, achteckigem Tower, Hangar, Windsack & geerdetem Radar sowie verfeinertem Tourismuszentrum.",
      "Lebendigeres Wasserleben: Schiffe und Boote schaukeln jetzt natürlich in Pitch und Roll über die Wellen, und vor Häfen wiegen sich rot-grüne Kanal-Bojen sanft im Wasser.",
    ],
  },
  {
    version: "0.148.0",
    at: "23. Dez 2026, 19:04 Uhr",
    title: "Studio-Kerngebäude, animierter Hafenkran & Mobile-Zu-Fuß-Feinschliff",
    items: [
      "Kerngebäude auf Studio-3D-Niveau: Schule (Uhr-/Glockenturm, Gauben, Schulhof-Bank, Fahnenmast), Klinik (Notaufnahme-Vordach, Rotes Kreuz auf weißer Plakette, Dach-Helipad mit H), Feuerwehr (verglaste Rolltore, Schlauchturm, Dach-Blaulichter) und Polizei (4-Säulen-Portal, Wappenschild, Dach-Oberlicht, Fahnenmast & Blaulichter).",
      "Handgefertigter Studio-Hafen & schwenkender Kran: Stein-/Holzkai mit Pollern, Containerstapel in warmen Farben, 360°-Lagerschuppen mit Hafenkontor, rot-weißer Leuchtturm und geerdeter, schwenkender Hafen-Kran samt pendelndem Fracht-Container.",
      "Mehr lebendige Welt- & Park-Animationen: Wehende Fahnen an Schule, Polizei und Rathaus, dezent pulsierende Einsatz-Blaulichter bei Nacht, wehende Parkschild-Wimpel am Erlebnispark-Eingang sowie noch sanftere, frameraten-unabhängige Besucher-Kurven mit leichtem Kurven-Lehnen.",
      "Mobile-First-Person-Fix: Im Zu-Fuß-Modus auf dem Handy weicht die Zeit-Steuerung (1×) sauber nach rechts aus und überlappt nicht mehr mit dem virtuellen Lauf-Joystick.",
    ],
  },
  {
    version: "0.147.0",
    at: "23. Dez 2026, 18:34 Uhr",
    title: "Studio-3D-Upgrade, lebendige Gebäude-Animationen, individuelle Bewohner & Liefer-Feedback",
    items: [
      "Detailliertere 3D-Modelle im Diorama-Stil: Bauernhof mit roter Fachwerk-Scheune, Satteldach, Dachreiter, Silo mit Kuppeldach & Leiter, gepflügten Feldreihen, Heuballen, Zaun & Hof-Windrad; Bergwerk mit Stahl-Förderturm, holzverstärktem Stolleneingang & Grubenlampe, Schienen, Sortierhalle & Erzhaufen; Spedition mit Parkschild-Dachschild, Paletten & Schranke; dazu verzierte Parkschild-Straßenlaternen sowie feinere Park-Bänke und -Mülleimer.",
      "Lebendige, performante 3D-Animationen (Instancing): Drehende Bauernhof-Windräder, drehende Seilräder am Bergwerk-Förderturm, auf Schienen hin- und herfahrende Erz-Loren, öffnende Speditions-Schranken & pulsierende Hof-Warnleuchten, drehende Flughafen-Radarschüsseln sowie sanft aufsteigende Schornstein-Rauchwölkchen.",
      "Menschlichere, individuelle Bewohner & Park-Besucher: 24 harmonische Kleidungs-, Haar- und Hautton-Varianten, individuelle Körpergrößen & Staturen (Kinder bis große Erwachsene) sowie echte Animations-Variationen (Schlendern, zügiges Gehen, Joggen/Rennen, entspanntes Stehen & Umschauen, Winken/Jubeln & fröhliches Hüpfen im Park).",
      "Sichtbares 3D-Liefer-Feedback & klares Bau-QoL: Wenn ein Speditions-LKW ablädt, schwebt ein knackiger Parkschild-Hinweis (+€ · +Ressource) über dem Zielbetrieb; bei fehlendem Geld, Holz oder Stahl nennt das Bau-Feedback jetzt exakt die fehlende Menge. Zusätzlich wurden Höhen-Bugs bei LKWs und animierten Gebäude-Teilen auf hügeligem Gelände behoben.",
    ],
  },
  {
    version: "0.146.0",
    at: "23. Dez 2026, 00:48 Uhr",
    title: "Speditionen, Fahrer, anklickbare 3D-LKWs, runde Lieferketten & neu gegliedertes 4-Tab-Baumenü",
    items: [
      "Spedition & Fahrer: Neues baubares Logistik-Gebäude (3.600 € · 10 Holz) im Diorama-Stil mit Lagerhalle, Laderampen, Rolltoren, Vordach, Büro-Anbau, Frachtkisten und Nachtlicht. Im Infofenster stellst du bis zu 4 Fahrer ein (250 € · 12 €/Zyklus) oder entlässt sie — jeder Fahrer schickt sofort einen eigenen LKW auf die Straße.",
      "Echte fahrende 3D-LKWs auf dem Straßennetz: Große, klar von PKWs unterscheidbare 3D-LKWs fahren per Wegfindung über dein Straßennetz und tragen sichtbare Fracht (Holzstämme, Stahlträger, Erntekisten, Warenplane) sowie Scheinwerfer und rote Rücklichter bei Nacht.",
      "Anklickbare LKWs (Touch & Desktop): Jeder fahrende LKW hat eine großzügige Hitbox. Ein Tipp öffnet die kompakte Parkschild-LKW-Karte mit Kennung, Fahrername, Auftrag, Fracht-Icon & Menge, Route mit Fortschrittsbalken, Erlös/Effekt sowie den Buttons „LKW verfolgen“ (Kamera fährt mit, oberer Blick bleibt frei) und „Zur Spedition“.",
      "Runde Lieferketten & Betriebs-Transparenz: Holzfäller (Holz), Bauernhof (Lebensmittel), Bergwerk (Stahl) und Fabriken (Waren) werden per Spedition direkt an Fabriken, Gewerbe, Erlebnispark und Hafen/Flughafen geliefert (+€ Liefererlös, Ressourcen-Nachschub und +18 % Umsatz-/Produktionsbonus). Alle Betriebe zeigen jetzt eine eigene Lieferketten-Zeile im Infofenster.",
      "Klareres 4-Tab-Baumenü & QoL: Neu gegliedert in Zonen, Logistik (Spedition, Holzfäller, Bauernhof, Bergwerk zusammen), Verkehr (Straße, Leitung vor Kraftwerk, Wasser, Schiene, Hafen/Flughafen, Gelände/Abriss) und Dienste — passt ohne Abschneiden auf 375 px, plus sofortiger Start-Hinweis beim Bau einer Spedition.",
    ],
  },
  {
    version: "0.145.0",
    at: "23. Dez 2026, 00:05 Uhr",
    title: "Komplett-Überarbeitung aller Screens, HUDs & Menüs im Parkschild-Stil (inkl. Blind-Review-Feinschliff)",
    items: [
      "Start, Lobby & Profilauswahl: Klare Hierarchie zwischen + Neue Stadt-Ticket und Eigene Karte, voller Profil-Chip ohne Totraum, kompakter Offline-Status-Chip, luftiger Leerzustand ohne Textüberlauf und deckende, exakt ausgerichtete Profilkarten über der sichtbaren Riesenrad-Szene.",
      "Ladebildschirm / Seekarte: Doppelten Stadtnamen entfernt, angeschnittene Kompass-Kante beseitigt, linksbündig füllender Ladebalken und geschärfte Parkschild-Plakette.",
      "Stadt-HUD, Dock & Baumenü: Ruhige dunkle Emaille-Knöpfe im Bottom-Dock statt gelber Dauer-Wand (nur ein aktives Werkzeug in Gold, View-Toggles mit hellem Rand und Status-Punkt), redundante Beschreibungsbox im mobilen Baumenü entfernt (~50 px mehr Spielfläche), Zeitleiste überlappt keine offenen Fenster mehr.",
      "Dialoge, Fortschrittsbalken & Rang-Up: Dunkles Backdrop (ohne Blur) hinter offenen Fenstern, sichtbare leere Fortschritts-Tracks, Schloss-Icon bei gesperrten Wahrzeichen, Scroll-Fade am Listenende und aufgewerteter Rang-Up-Toast mit Goldrand, Pokal-Icon und Schließen-Taste.",
      "Erlebnispark & Personal: Einheitliche Parkschild-Line-Icons im Park-Dock und Personal-Fenster, abgeschnittener Button rechts in der Park-Bauleiste auf 375 px behoben, Achterbahn-Vorlagen mit S/I/Ü-Kürzeln und klarem €-Preis, Textwände im Personal-Fenster radikal gekürzt, Reserve-Badges auf den Rollenkarten und Ranger als kompakte Demnächst-Fußzeile.",
    ],
  },
  {
    version: "0.144.0",
    at: "22. Dez 2026, 23:20 Uhr",
    title: "Industrie-Überarbeitung: Holzfällerhütten, Sägewerk, animierte Holzfäller, Bauholz, sofortige Lade-Infos & Parkschild-UI",
    items: [
      "Holzfällerhütte & Holzverarbeitung: Neues Industriegebäude im Arbeit-Baumenü (ohne Holzkosten, damit keine Stadt feststeckt). Im Infofenster lässt sich die Hütte zum Sägewerk, zur Forstschule und zum Holzhandel & Lager ausbauen – mit höherem Holzertrag, Bauholz-Verkauf und +15 % Zuliefer-Bonus für nahe Fabriken und Werkstätten.",
      "Sichtbare 3D-Holzfäller: Rund um jede Holzfällerhütte laufen animierte Arbeiter in Flanellhemd und Mütze, schwingen Äxte mit fliegenden Holzspänen, fällen Bäume sichtbar bis zum Umstürzen und Baumstumpf (aus dem neue Setzlinge nachwachsen), tragen Stämme zurück, spalten am Hackklotz und bedienen die rotierende Kreissäge im Sägewerk.",
      "Holz als Bau-Ressource: Neue Städte starten mit 50 Holz, bestehende Spielstände erhalten automatisch 60 Holz. Wohnhäuser, Gewerbe, Industrie und ausgewählte Stadtgebäude kosten jetzt zusätzlich Holz (im Baumenü klar angezeigt); beim Abriss kommt die Hälfte zurück. Straßen, Leitungen, Kraftwerk, Wasserwerk und Holzfällerhütten bleiben holzfrei.",
      "Aufgewertete Fabriken & Industrie: Werkstatt, Fabrik und Industrieanlage erhielten Laderampen, Vordächer, Oberlichter, Rohrbrücken sowie Holz- und Stahlstapel passend zum Diorama-Look.",
      "Ladebildschirm-Infos sofort sichtbar: Die Stadt-Infos (Rang, Einwohner, Kasse, Tag) auf der Inselkarte erscheinen jetzt direkt ab Sekunde 0 ohne 1,9-Sekunden-Verzögerung und ziehen vorhandene Lobby- oder Speicherdaten sofort heran.",
      "Parkschild-UI-Pass: Glassmorphism-Unschärfen, runde Standard-Blasen, riesige weiche Schatten und uneinheitliche Braun-Verläufe in Fenstern, Dialogen, Park-Panels und Modals wurden durchgängig durch die klare Parkschild-Optik (dunkles Parkgrün, Creme, Gold-Rahmen, Bungee-Überschriften, Signalrot-Aktionen) ersetzt.",
    ],
  },
  {
    version: "0.143.0",
    at: "22. Dez 2026, 23:05 Uhr",
    title: "Stadt-Infos beim Laden, Park-Baumenü-Fix, größere Stände, neues Personal und ein aufgeräumter Achterbahn-Editor",
    items: [
      "Ladebildschirm: Unter dem Stadtnamen bei der Inselkarte stehen jetzt Rang, Einwohner, Kasse und Spieltag. Beim erneuten Öffnen sind sie zusammen mit der Insel sofort da und werden sanft aktualisiert, sobald die frischen Stadtdaten eintreffen. Eine ganz neue Stadt zeigt nur „Neue Insel“ statt leerer Nullwerte.",
      "Park-Baumenü: Wer das Personal-Fenster mit dem × geschlossen hat, bekam die Bauleiste auf dem Handy nicht mehr zurück. Jetzt erscheint sie sofort wieder; ein zweiter Tipp auf „Personal“ klappt das Fenster ebenfalls zu.",
      "Zu Fuß in der Stadt: Die Bodenhöhe folgt jetzt genau der gezeichneten Straße, auch an Brückenrampen und Kurven daneben. Das kurze Hochspringen in Kurven ist weg.",
      "Personal einstellen: Klare Rollen-Karten mit Farbbalken, Symbol und Preis im Parkschild-Look. Beim Einstellen zeigt sich am Einsatzort ein Ring in der Rollenfarbe mit Messing-Funken und einem Schild „Hausmeister eingestellt“, dazu ein kurzer Hinweis und Ton.",
      "Neue Personal-Figuren: Hausmeister und Mechaniker sind jetzt richtige kleine Figuren mit Schuhen, Hosenbeinen, Gürtel, Schultern, Händen und Gesicht; der Hausmeister mit Warnweste und roter Schirmmütze, der Mechaniker mit gelbem Schutzhelm, Werkzeuggürtel, Schraubenschlüssel und rotem Werkzeugkasten.",
      "Größere Stände: Essens-, Getränke- und Souvenirstände sowie Toiletten sind größer. Der Tresen bleibt auf Tresenhöhe, Markise und Dach sitzen jetzt deutlich über dem Kopf, auch im Zu-Fuß-Modus. Nachtlichter und Dampf sitzen passend höher.",
      "Achterbahn-Editor: Aufgeräumt im Parkschild-Stil mit Info-Leiste (Bahnname, Stahl, Höhe, Teile), gruppierten Streckenteilen mit klaren Schienen-Symbolen statt Emojis und einer eindeutigen roten Taste „Schiene bauen“. Auf dem Handy bleibt mehr Blick auf die Strecke frei.",
      "Leitung oder Kraftwerk: Die Leitung steht jetzt zuerst und zeigt ein Kabel mit Knotenpunkten; das Kraftwerk zeigt ein Gebäude mit Schornstein und kleinem Blitz. So greift man nicht mehr aus Versehen zum Kraftwerk.",
      "Besucher in Ich-Sicht folgen: Steigt der Besucher in eine Achterbahn, fährt die Kamera jetzt auf seinem Sitz im Zug mit; nach dem Aussteigen geht es nahtlos in der normalen Ich-Sicht auf dem Weg weiter.",
      "Erlebnispark in der Stadt bei Nacht: Ein breiter warm-goldener Lichtschein über dem ganzen Gelände, eine Lichterkette aus warmen und bunten Lampen rundherum, ein heller Schein über dem Riesenrad und ein großer goldener Lichtteich am Boden. Der Park ist jetzt nachts ein strahlender Blickfang.",
      "Feedback Board: Über der Tafel im Park steht jetzt gut lesbar „Feedback Board“, und das Fenster heißt genauso.",
    ],
  },
  {
    version: "0.142.0",
    at: "19. Dez 2026, 03:15 Uhr",
    title: "Diorama-Look mit feinen Kanten, Dach- und Straßendetails sowie tiefblauem Nachtmodus",
    items: [
      "Diorama-Perspektive & Tageslicht: Die Stadt- und Parkkamera nutzt jetzt eine ruhigere Teleobjektiv-Perspektive mit weniger Weitwinkel-Verzerrung (der Zu-Fuß-Modus bleibt unverändert). Warmes Sonnenlicht trifft auf kühle, leicht bläulich-violette Schatten und eine matte, harmonische Haus-Farbpalette in Creme, Sandstein, Terrakotta, Ocker, Salbei und Petrol.",
      "Feine Architektur-Kanten: Gebäude tragen jetzt dezente dunkle Ligne-claire-Konturen in einem gemeinsamen Zeichenaufruf – sauber ohne Flimmern und nachts automatisch zurückgenommen.",
      "Tiefblauer Nachtmodus & fließende Tageszeiten: Bei Nacht taucht tiefes Nachtblau/Indigo Himmel, Meer und Schatten ein, während Fenster pro Raum abwechslungsreich in warmem Bernstein, Gold oder dunklem Glas leuchten. Straßenlaternen werfen wärmere Lichtpools, fahrende Autos zeigen Scheinwerfer, rote Rücklichter und Lichtkegel auf der Straße. Alle Übergänge über Sonnenaufgang, Tag, Sonnenuntergang und Blaue Stunde laufen stufenlos ohne Sprünge.",
      "Dach- und Straßendetails: Flachdächer erhalten kleine Klimageräte, Dachterrassen-Pflanzkübel und Antennen, Geschäfte und Häuser farbige Markisen; an Kreuzungen liegen Zebrastreifen, dezente gelbe Kreuzungsmarkierungen und kleine Pflanzkübel auf dem Gehweg.",
    ],
  },
  {
    version: "0.141.1",
    at: "16. Dez 2026, 18:59 Uhr",
    title: "Insel im Start-Übergang früh sichtbar, Küstenlücken geschlossen, sinnvollere Wege für Bewohner und Autos",
    items: [
      "Start-Übergang: Die echte Inselform erscheint jetzt gleich zu Beginn der Seekarte, aus dem Umriss des letzten Besuchs oder dem lokalen Spielstand der Stadt; eine neue Stadt kennt ihre Insel sofort. Sie bleibt mindestens 2 Sekunden sichtbar, bevor die Karte in die Stadt überblendet, auch wenn die Stadt schon früher geladen ist. Ein Fehler, durch den diese Wartezeit nach einem Bild übersprungen wurde, ist behoben, das kurze Aufblitzen am Ende gibt es nicht mehr.",
      "Küste: An den abgerundeten Küstenecken blieben zwischen den seitlichen Küstenwänden kleine Keile offen, durch die Wasser oder Hintergrund durchschien. Diese Lücken werden jetzt geschlossen, die Uferlinie ist durchgehend.",
      "Bewohner und Autos: Fußgänger und Autos gehen und fahren jetzt gezielt zu erreichbaren Zielen wie Wohnhäusern, Geschäften, Parks und Versorgung und folgen dabei einem gemerkten Weg über das verbundene Straßennetz. An einem Sackgassenende drehen sie um oder wählen ein neues Ziel, statt dort stehen zu bleiben. Autos, die sich überlappten oder sich an einer Kreuzung entgegenkamen, blockierten sich gegenseitig und standen dauerhaft; jetzt gibt nur eines nach. Ein Stillstands-Erkenner dreht festhängende Autos um und setzt sie notfalls auf eine gültige Straße zurück, auch wenn eine Straße unter ihnen entfernt oder ein Gebäude verschoben wurde. Wege werden zwischengespeichert und nur wenige pro Bild berechnet, damit es auf dem iPhone flüssig bleibt.",
    ],
  },
  {
    version: "0.141",
    at: "16. Dez 2026, 11:36 Uhr",
    title: "Schwerere Wirtschaft, Erlebnispark ab Dorf, echte Küste im Start-Übergang, Profile über der Titelszene",
    items: [
      "Wirtschaft: Städte haben jetzt laufende Kosten für Straßen (ab dem 15. Straßenfeld), Leitungen (ab der 21.) und Gebäude (Wohnhäuser 1,6, Betriebe 1,4 je Stufe und Abrechnung). Ab 48 Einwohnern sinken die Steuern je Gebäude sanft mit der Stadtgröße, höchstens um die Hälfte. Die ersten Straßen und Häuser bleiben günstig, später wächst das Geld deutlich langsamer.",
      "Erlebnispark: lässt sich erst ab Rang Dorf (48 Einwohner) bauen. Vorher zeigt das Baumenü ihn mit Schloss und dem Hinweis „Ab Rang Dorf (48 Einwohner)“.",
      "Start-Übergang: Die Insel auf der Seekarte ist jetzt die echte Küstenlinie der Stadt, aus denselben Landfeldern wie das Gelände und mit denselben abgerundeten Küstenecken wie im Spiel. Buchten, Seen, Halbinseln und kleine Inseln bleiben erhalten. Der verschwommene Umriss und die Platzhalter-Insel sind weg; solange die Stadt noch nicht da ist, zeigt die Karte keine Insel.",
      "Start-Übergang flüssiger: Die Route zeichnet sich gleichmäßig, die Karte zoomt sanft auf die Insel und driftet beim Laden langsam weiter heran, ein Licht läuft zweimal an der Küste entlang, dann „wird geladen“ und die weiche Überblendung in die echte Insel.",
      "Profilauswahl: Die Titelszene mit Riesenrad, Sonne und Mond bleibt im Hintergrund sichtbar. Die Profilauswahl füllt die ganze Seite als durchscheinende dunkle Fläche statt als deckende Karte.",
    ],
  },
  {
    version: "0.140",
    at: "16. Dez 2026, 02:55 Uhr",
    title: "Gebäude per langem Druck verschieben, Seekarte mit echter Insel, Koop-Extras, Fehlerjagd",
    items: [
      "Verschieben: Lang auf ein Gebäude drücken (Stadt: Häuser, Läden, Betriebe, öffentliche Gebäude; Park: Stände, Fahrgeschäfte, Bänke, Deko). Das Gebäude wackelt, mit dem Finger ziehen, grün heißt passt, rot heißt nicht. Loslassen setzt ab. Kostenlos, Werte, Bewohner und Arbeitsplätze bleiben. Straßen, Leitungen, Schienen, Gehege, Hafen, Flughafen und Erlebnispark bleiben fest.",
      "Langer Druck auf leeren Boden oder Straße öffnet wie bisher „Zu Fuß“. Im Koop sehen alle das Verschieben sofort, ein Gebäude, an dem gerade jemand arbeitet, ist gesperrt.",
      "iPhone: Langes Drücken markiert keinen Text mehr und zeigt kein „Kopieren“-Menü, kein Lupen-Effekt und kein Doppeltipp-Zoom im Spiel. Chat, Namensfeld und andere Eingaben bleiben markier- und kopierbar.",
      "Start-Übergang: Die Seekarte zeigt jetzt den echten Umriss der Insel, die gerade lädt (aus den Landdaten der Stadt). Danach ein Parkschild „wird geladen“, bis die Stadt bereit ist und gezeichnet wurde, dann blendet die Karte weich in die echte Insel über. Läuft als eine durchgehende Animation, Tippen überspringt weiterhin.",
      "Koop: Was ein Mitspieler gerade bauen will, siehst du live als Vorschau in seiner Farbe. In der Spielerliste „Folgen“: deine Kamera folgt der Person, bis du selbst tippst oder ziehst. Kurze Reaktionen als Parkschilder (Super, Danke, Hilfe?, Hierher, Moment, Los geht's) und kurze Hinweise wie „Wendi hat Schule gebaut“ oder „… gefangen“, sparsam und nie mehr als einer alle paar Sekunden.",
      "Auftrags-Hinweis „Tippen für deine erste Aufgabe“ ist auf dem iPhone 11 und schmaleren Handys vollständig sichtbar (unter dem Auftrag, nicht mehr abgeschnitten) und verdeckt den Erklär-Hinweis nicht mehr.",
      "Nach allen 12 Aufträgen zeigt das Auftragsbanner das nächste Stadt-Ziel: den nächsten Rang mit Einwohnerzahl, Belohnung und Bonus, bis zur Metropole. Vorher stand dort nur „Bau weiter, worauf du Lust hast“.",
    ],
  },
  {
    version: "0.139.2",
    at: "16. Dez 2026, 02:00 Uhr",
    title: "Forschungsboot lässt sich auf dem iPhone antippen, Boot liegt weiter draußen",
    items: [
      "Forschungsboot: Nach dem Verschieben der Karte mit dem Finger (Lupe) galt der nächste Tipp intern noch als Ziehen. Deshalb wählte ein Tipp aufs Boot nur das Feld darunter. Jetzt zählt nur die aktuelle Berührung: Das Bootsfenster geht auch nach dem Schieben auf.",
      "Ist noch ein Bauwerkzeug aktiv, öffnet ein Tipp aufs Boot das Boot statt zu bauen und wechselt zur Lupe. Nach dem Bau des Bootes ist die Lupe aktiv und das neue Boot ausgewählt.",
      "Neue Forschungsboote erscheinen 2–3 Felder weiter draußen auf freiem Wasser statt direkt am Steg. Ist dort kein Platz, rücken sie näher an den Steg.",
    ],
  },
  {
    version: "0.139.1",
    at: "16. Dez 2026, 01:27 Uhr",
    title: "Forschungsboot lässt sich wieder antippen",
    items: [
      "Forschungsboot: Antippen wählt jetzt das Boot statt des Feldes darunter, auch mit der Hand (Verschieben) und auf dem iPhone. Der Tippbereich ist großzügig (mindestens Daumenbreite), das Bootsfenster mit Steuerung geht sofort auf.",
      "Koop: Boote von Mitspielern lassen sich ebenfalls antippen und zeigen ihre Infos. Steuern, Verkaufen und Verschrotten bleiben beim Besitzer, Mittauchen geht.",
    ],
  },
  {
    version: "0.139",
    at: "16. Dez 2026, 01:07 Uhr",
    title: "Forschungsboot und Tauchen, runde Küsten, Park mit Vorschau und Verschieben, Seekarten-Übergang, besserer Koop",
    items: [
      "Forschungsboot: Am Hafen für 5.000 € bauen (kurze Bauzeit, bis zu 2 pro Hafen). Boot antippen (goldener Ring), dann Wasser antippen: es fährt um Land herum dorthin. Mehrere Boote, nur auf dem Wasser. Echolot zeigt, was unter dem Boot schwimmt.",
      "Tauchen: Steht das Boot, geht es mit „Tauchen“ in die Ich-Sicht unter Wasser, Steuerung wie Zu Fuß plus ▲▼ zum Auf- und Abtauchen (Luft vorerst unbegrenzt). „Auftauchen“ bringt dich zurück an Bord.",
      "Unterwasserwelt: Nebel mit Tiefenverlauf, Lichtstrahlen und Lichtnetz am Grund, Schwebeteilchen, Sand, Felsen, Seegras, Tang, Korallen und Fächer je nach Tiefe, Fischschwärme je nach Tiefe und Gegend, ein Wrack, Amphoren und Truhen an Felsen. Auf dem iPhone 11 sparsam gebaut.",
      "Harpune: Zielen und schießen, Fische fliehen, Treffer landen im Laderaum (12 Plätze). Schätze glitzern und werden beim Näherschwimmen geborgen. Am Hafen verkaufen (Fisch 12–240 €, Schätze 420–3.200 €), jeder Fund kommt ins Sammelbuch. Fische und Schätze kommen langsam wieder.",
      "Hai: Kreist erst sichtbar mit Warnung, dann schubst er dich zurück an Bord. Kein Tod, der Fang bleibt. Nahe am Boot bist du sicher.",
      "Von oben sieht man, wo viele Fische sind: kräuselndes Wasser, dunkle Schatten, kreisende Möwen und springende Fische.",
      "Koop: Boote und Taucher sehen alle (Server entscheidet, bis 4 Spieler). Steuern und Verkaufen darf der Besitzer, tauchen dürfen alle. Namensschilder mit Tätigkeit über den Mitspielern („Taucht im Meer“, „Baut …“). Neu: „Schau hier! · Markierung setzen“ im Spielerfenster setzt für alle eine rote Markierung mit Ton, „Anschauen“ springt hin.",
      "Küste: Ecken und Kanten der Land-Platten an der Küste sind jetzt abgerundet und abgeschrägt, mit weichem Licht statt harter Treppenstufen und einer leicht unregelmäßigen Uferlinie. Bauen, Hafen und Aufschütten bleiben aufs Feld genau.",
      "Übergang ins Spiel: Beim Tippen auf eine Stadt gleiten die Tafeln weg, das Riesenrad-Plakat kommt näher, eine Seekarte mit Kompass und Schild „<Stadt>“ zoomt auf deine Insel und geht in „<Stadt> wird geladen …“ und die Aufbauwelle über (ca. 2 s, Antippen überspringt, „Bewegung reduzieren“ blendet nur).",
      "Park: Erst Vorschau, dann bauen. Stände, Fahrgeschäfte, Bänke, Deko und Gehege zeigen beim Antippen einen Geist samt Größe („1×1“, „2×2“, „5×5“) und eine Leiste „✕ / ↻ / ✓ Bauen“ am Daumen (Enter/Esc am Rechner). Woanders tippen verschiebt die Vorschau. Rot mit Grund, wenn es nicht geht („Hier steht schon etwas“, „Schiene zu niedrig“, „Zu nah am Rand“, „Zu wenig Geld“). Ohne Weg daneben gibt es nur einen sanften Hinweis, gebaut werden darf trotzdem (auch Fahrgeschäfte brauchen keinen Weg mehr zum Platzieren).",
      "Park: Verschieben. „⇄ Verschieben“ im Infofenster von Stand oder Fahrgeschäft oder das ⇄-Werkzeug (auch für Bänke und Deko): neuen Platz antippen, ✓ Hier hin. Kostenlos, Preise und Werte bleiben. Wege, Achterbahnschienen und Gehege bleiben stehen.",
      "Park: Stände (Essen, Getränke, Souvenirs, Toiletten) zeigen mit der Theke jetzt zum Weg statt davon weg.",
      "Alle Gebäude leiten Strom und Wasser an Nachbarn weiter: auch Kraftwerk (Wasser), Wasserwerk (Strom), Laternen (jetzt auch Wasser), Erlebnispark-Teile, Hafen, Flughafen, Parkplätze, Parks und alle öffentlichen Gebäude. Jedes Werk bleibt Quelle für seine eigene Versorgung, Kapazitäten bleiben gleich.",
      "Schwarzes Brett: Steht in einer neuen Stadt neben der Straße und schaut zu ihr, nie mehr quer auf der Fahrbahn. Wird darüber gebaut, rückt es von selbst weiter.",
      "Neues Spiel: Der Auftrag oben leuchtet sanft mit dem Schild „Tippen für deine erste Aufgabe“, bis er einmal angetippt wurde.",
    ],
  },
  {
    version: "0.138.1",
    at: "15. Dez 2026, 23:46 Uhr",
    title: "Autos parken wirklich, Laternen zurück, weiches Nachtlicht, neues Meer, neues Park-Baumenü, Intro und Ladeübergang",
    items: [
      "Parken: Autos fahren jetzt wirklich auf Parkplätze, stehen dort eine Weile und fahren wieder los (vorher verschwanden sie, bevor sie ankamen). Ein geparktes Auto antippen zeigt Familie, Fahrer und „Parkplatz X von Y belegt“.",
      "Straßenlaternen sind zurück im Baumenü (Versorgung → Laterne, 120 €). Auf der Straße, an einer Stromleitung oder direkt an der Straße. Sie leuchten, sobald sie selbst Strom haben oder direkt neben einem versorgten Haus oder einer Leitung stehen. Ohne Strom bleibt die Laterne dunkel und sagt beim Bauen, warum. Im Koop sehen alle sofort die neuen Laternen.",
      "Nachtlicht: Weiches, breites Licht statt harter Punkte. Laternen werfen große warme Lichtflecken, beleuchtete Häuser wärmen ihre Straße, Hafen und Flughafen leuchten ganze Viertel an. Fenster glühen, der Park ist nachts flächig beleuchtet (Wege, Stände, Eingang). Alles in einer Lichtkarte, ohne echte Lampen, damit es auf dem iPhone flüssig bleibt.",
      "Meer: Neue Wasseroberfläche mit Tiefenverlauf (Lagune → Schelf → offenes Meer), Kräuselwellen, Lichtnetz im flachen Wasser, Glitzern, Schaum am Ufer. Nachts ein Mondpfad, schimmerndes Wasser statt Schwarz und warme Spiegelungen der Stadtlichter. Seen in der Stadt nutzen dasselbe Wasser.",
      "Park-Baumenü neu, im Stil des Stadt-Menüs: Reiter wie in RCT3 (Wege, Fahrgeschäfte mit Achterbahnen/Flatrides, Läden & Stände, Gehege, Deko, Personal), Kacheln mit Symbol, Name und Preis. Gesperrte Kacheln sagen warum (Zu wenig Geld, Stahl 14/18, Max. 4 Bahnen). Reihe „Zuletzt gebaut“, Aktionsleiste mit Drehen und Abbrechen, einklappbar, mit dem Daumen bedienbar. Das Menü springt zum passenden Reiter, wenn ein Werkzeug gewählt wird.",
      "Startbild-Intro: Der Mond geht hinter dem Riesenrad auf, die Lichterkette geht an, das Logo leuchtet Birne für Birne auf, dann gleiten die Tafeln nacheinander herein (ca. 1,7 s, beim zweiten Mal kürzer, Antippen überspringt, „Bewegung reduzieren“ blendet nur ein).",
      "Übergang ins Spiel: Schild „«Stadt» wird geladen …“ mit echten Schritten (Spielstand, Stadt, Modelle). Die Stadt baut sich danach in einer Welle von der Mitte auf, die Kamera schwebt von oben in die normale Ansicht. Antippen überspringt, kostet keine Ladezeit.",
      "Lobby: Beim Start gibt es kein X mehr, das auf eine leere Insel führt. X und Esc schließen die Lobby nur, wenn eine Stadt offen ist.",
      "Koop: Der Hinweis „Name: Geschwindigkeit 2×“ kommt jetzt zuverlässig bei allen an, auch wenn der Stadttakt schneller ist als die Meldung, ohne doppelte Meldungen.",
      "Achterbahn: Abreißen gibt jetzt auch die Hälfte des Stahls zurück (vorher nur Geld), damit ein Testbau den Park nicht ohne Stahl stehen lässt. Preis-Hinweis im Fahrgeschäft-Fenster spricht nicht mehr vom „Stand“.",
    ],
  },
  {
    version: "0.138",
    at: "15. Dez 2026, 21:21 Uhr",
    title: "Neuer Parkschild-Look, Koop bis 4 Spieler, Gebäude drehen, Bänke richtig, Bauen unter Schienen, Besuchergruppen, schneller",
    items: [
      "Neuer Look für Start und Menüs („Parkschild“): Startbild und Lobby zeigen ein gezeichnetes Stadt- und Parkpanorama mit Achterbahn, Riesenrad und Freifallturm, das langsam von Abend zu Nacht wechselt (Fenster und Lichterkette gehen an). Logo als Emaille-Schild mit Glühbirnen, eigene Schilder-Schrift (nur ~34 KB, mitgeliefert), dunkle Tafeln mit Creme-Schrift, Signalrot für die Hauptaktion, Städte als Eintrittskarten mit Perforation. Dieselben Farben und Kanten gelten jetzt auch für Park-Kopfleiste, Baumenü, Infofenster, Zeitleiste, Dev-Menü und Hinweise. Bei „Bewegung reduzieren“ steht alles still.",
      "Koop: Jetzt bis zu 4 Spieler pro Raum (vorher 2). Lobby zeigt „x/4“. Ist ein Raum voll, steht in der Lobby klar „Raum voll: hier bauen schon 4 Leute …“.",
      "Erlebnispark: Gebäude drehen in 90°-Schritten. Beim Bauen mit R (oder Z, wie in RCT3) oder dem ↻-Knopf, der Geist zeigt die Richtung. Neue Stände schauen von selbst zum Weg. Nachträglich drehen über „↻ Drehen“ im Infofenster oder das neue Werkzeug „Drehen“. Wird gespeichert und bei allen Mitspielern gleich angezeigt; alte Spielstände bleiben gültig.",
      "Bänke: Besucher sitzen jetzt richtig herum (Rücken zur Lehne, Blick nach vorn), bei jeder Bankrichtung, und nebeneinander statt ineinander.",
      "Unter hohen Achterbahn-Schienen darf gebaut werden: Wege, Bänke, Mülleimer und Blumen ab 2 Ebenen Höhe, Stände, Toiletten und Bäume ab 3 Ebenen. Niedrige Schienen blockieren weiter (Meldung „Schiene zu niedrig“). Stützen weichen neuen Objekten aus.",
      "Besucher kommen jetzt auch zu zweit (~28 %) oder zu dritt (~7 %): gleiche Ziele, gleiches Tempo, nebeneinander auf dem Weg, gemeinsam auf der Bank.",
      "Geparkte Autos lassen sich antippen: Infofenster „Geparkt“ mit „Parkplatz: X von Y belegt“.",
      "Schneller: Start-JavaScript 1.187 → 1.110 KB (gzip 400 → 372 KB), weil die Neuigkeiten (88 KB) erst nach dem Start geladen werden. Autos und Fußgänger prüfen Abstände über ein Raster statt jeder gegen jeden. Achterbahn-Streckenberechnung wird zwischengespeichert, Zoo-Tiere werden nicht mehr jedes Bild sortiert, weniger Speicher-Müll pro Bild. Der Server liest beim Speichern (alle 8 Takte) den alten Spielstand nicht mehr jedes Mal neu ein.",
      "Nie mehr festhängen: Verbindung weg → oben ein Schild „Verbindung weg – verbinde neu …“ mit Knopf „Neu verbinden“, verschwindet nach dem Wiederverbinden. Lobby-Kopf mit Schließen bleibt beim Scrollen oben und öffnet immer oben. „Zu wenig Geld“ sagt bei leerer Kasse, wie wieder Geld reinkommt.",
      "RCT3-Tasten im Park: Rücktaste schließt das oberste Fenster (wie Esc, verlässt den Park aber nicht; im Achterbahn-Editor bleibt sie „zurück“), P pausiert/setzt fort, Z dreht beim Bauen.",
      "Kleine Fixes: Pause-Knopf der Zeitleiste zeigt wieder sein Symbol. Zu Fuß am Handy: Der Joystick liegt über dem offenen Baumenü statt darunter. Live-Städte zeigen ihren Namen lesbar.",
    ],
  },
  {
    version: "0.137",
    at: "12. Dez 2026, 01:10 Uhr",
    title: "Sofort-Startbild, Zeitleiste, dunklere Nächte mit Lichtern, Parkplätze, lebendigere Stadt und Park, Dev-Menü",
    items: [
      "Schneller Start: Cityline zeigt sofort ein Startbild mit Logo („Cityline startet … Server wacht kurz auf“), noch bevor das Spiel geladen ist. Es blendet aus, sobald das Spiel bereit ist (antippen überspringt das Warten). Der Client kann jetzt auch getrennt vom Spielserver laufen (VITE_SERVER_URL), etwa als schnelle statische Seite.",
      "Zeitleiste: Links am Rand ein Uhr-Knopf, der eine Leiste mit Pause, 0,5×, 1× und 2× öffnet (die Leiste bleibt offen, bis du den Knopf erneut tippst). Simulation, Autos, Bewohner, Besucher, Achterbahnen, Tiere und Pfleger folgen dem Tempo, Pause friert alles ein. Im Koop gilt das Tempo für alle, mit kurzer Meldung, wer es geändert hat.",
      "Nacht: Stadt und Park werden nachts deutlich dunkler (tiefblauer Himmel, schwächeres Mond- und Umgebungslicht). Dafür leuchten Straßenlaternen mit Lichtkegeln auf dem Boden, Scheinwerfer, Fenster, große Gebäude, Parklaternen, Stände, Eingang und Fahrgeschäfte warm auf.",
      "Bewohner drehen in Sackgassen jetzt sichtbar um, statt zu verschwinden oder auf die andere Straßenseite zu springen. Sie bleiben ab und zu vor Läden und Parks stehen, schauen sich um, weichen einander weich aus und laufen nicht mehr ineinander.",
      "Neu: Parkplatz (Stadt-Menü, 1.500 €, acht Stellplätze, Straße daneben). Autos fahren ab und zu zum Parken auf einen nahen Parkplatz und stehen dort eine Weile. Findet ein Auto keinen freien Platz, kreist es mit einem durchgestrichenen P-Symbol über dem Dach und hupt hin und wieder. Bei zu wenigen Stellplätzen beschweren sich die Bewohner auf der Feedback-Tafel. Im Infofenster steht die Belegung.",
      "Mehr Bewegung: Bäume wiegen sich im Wind, Springbrunnen sprühen, Rauch und Vögel jetzt auch auf dem Handy, an Imbissständen dampft es, am Parkeingang wehen Fahnen. Tiere gehen ab und zu zum Futtertrog oder zur Tränke, senken den Kopf zum Fressen und Trinken oder legen sich hin. Besucher jubeln und winken bei Achterbahnen.",
      "Zoo: Die Pfleger sind jetzt animiert. Sie laufen mit Gehbewegung zwischen den Aufgaben und arbeiten am Ziel (auch auf schonender Grafik, im Tempo der Zeitleiste). Die Safari-Autos in den Gehegen sind entfernt.",
      "Gehege-Bau-Modus: Beim Scrollen nach rechts in den Leisten springt die Ansicht nicht mehr zurück an den Anfang; das Menü wird nur noch neu aufgebaut, wenn sich wirklich etwas geändert hat, und behält die Scrollposition.",
      "Achterbahn-Klänge: Rattern beim Hochziehen, Rauschen nach Tempo, Zischen der Bremsen, leises Klacken über die Schienenstöße und ein sehr, sehr leiser Jubel der Fahrgäste. Lauter, je näher die Kamera ist, aus in Pause.",
      "Kamera: Drehen/Orbit ist ruhiger und weniger empfindlich. Neues Dev-Menü (in den Einstellungen und im Park-Menü ☰): Empfindlichkeit für Drehen, Schieben, Zoom und Zu-Fuß-Blick mit Live-Wert, Stats-Overlay (FPS, Bildzeit, Draw Calls, NPCs), Tageszeit- und Wetter-Vorschau, Kamera-Info und -Zurücksetzen, +50.000 € zum Testen (nur allein).",
    ],
  },
  {
    version: "0.136",
    at: "11. Dez 2026, 23:40 Uhr",
    title: "Besucher folgen ohne Menü im Weg, Ich-Sicht, Strom- und Wassernetz korrigiert",
    items: [
      "Besucher folgen: Wenn du im Gast-Fenster auf „Folgen“ tippst, klappt das Fenster zu einer kleinen Leiste am oberen Rand zusammen (Name, Stimmung, „Ich-Sicht“ und „Folgen beenden“). Der Besucher bleibt frei in der Bildmitte sichtbar. Ein Tipp auf die Leiste öffnet das Fenster wieder, mit „–“ klappt es wieder ein, „Folgen beenden“ löst die Kamera.",
      "Ich-Sicht beim Folgen (optional): Mit „Ich-Sicht“ sitzt die Kamera auf Augenhöhe des Besuchers und dreht sich weich mit seiner Blickrichtung mit, beim Gehen, Anstehen oder Sitzen. Der eigene Besucher ist dabei ausgeblendet. „Verfolgen“ bringt dich zurück in die Ansicht von hinten.",
      "Stromnetz/Wassernetz: Öffentliche Gebäude (Schule, Klinik, Polizei, Feuerwehr, Park, Rathaus, Wahrzeichen …) neben einer Leitung oder Straßenlaterne bekamen bisher keinen Strom und kein Wasser. Jetzt werden sie versorgt, ebenso frisch ausgewiesene, noch leere Felder neben einem versorgten Gebäude.",
      "Overlay: In der gelben Strom- und blauen Wasseransicht leuchten jetzt alle Gebäude, auch öffentliche und Wahrzeichen, sowie versorgte ausgewiesene Felder. Nicht versorgte Gebäude bleiben rot.",
    ],
  },
  {
    version: "0.135",
    at: "10. Dez 2026, 23:05 Uhr",
    title: "Gehege-Menü aufgeräumt, eine Versorgungsleitung, Bewohner laufen sichtbar, Park-Kopfleiste",
    items: [
      "Gehege-Menü im RCT3-Stil: kompakter Kopf mit Name, Tierzahl und kleinen Balken für Gesundheit, Glück, Futter und Wasser. Darunter vier Reiter: Übersicht (Status-Hinweise, eingeklappt „Über dieses Gehege“ und „Statistik“), Tiere, Pflege (Auffüllen, Pfleger, Schaufütterung) und Gehege (Einrichten/Bauen). In der Tierkarte sind Geschichte, Gene, Stammbaum und Name & Abgabe eingeklappt.",
      "Eine Versorgungsleitung für Strom und Wasser statt getrennter Stromleitung und Wasserrohr: ein Werkzeug „Leitung“ (18 € pro Feld, das höhere der alten Kosten). Alte Spielstände: Jedes Feld mit Stromleitung oder Rohr wird zur gemeinsamen Leitung, kein Netz reißt ab. Alte Rohr-Befehle bauen dieselbe Leitung. Strom- und Wasser-Overlay zeigen weiter getrennt, die Kapazitäten von Kraftwerk und Wasserwerk gelten weiter. Tooltip: „Leitung aktiv · Strom · Wasser“.",
      "Darstellung: Strommasten mit Querträger und zwei leicht durchhängenden Leitungen auf einer einheitlichen Seite (Gehwegseite) der Straße. Die Drähte gehen von Mast zu Mast, auch an Ecken und Kreuzungen. Blaue Wasserrohre sind nicht mehr zu sehen. Die Masthöhe folgt der Straßenoberfläche aus 0.133.",
      "Bewohner in der Stadt: Auf dem Handy (niedrige Grafik) bekamen gehende Bewohner und Touristen die starre „low“-Pose. Jetzt nutzen sie dieselben eingebrannten Geh-Bilder wie die Besucher im Park, im Stehen die Idle-Bilder. Der Schritttakt läuft über Ecken hinweg weiter. Die Obergrenze für Bewohner auf der Straße wächst auf dem Handy jetzt auch mit der Einwohnerzahl. Nachts („Ruhezeit“) sind weiter nur wenige unterwegs, tagsüber und zur Rushhour deutlich mehr.",
      "Erlebnispark: Die schwebenden Gedankenblasen über den Besuchern (Herz, Tiergesicht, „Zu teuer!“) sind aus der 3D-Ansicht entfernt, samt ihrem Aufwand pro Bild. Gedanken stehen weiter im Gast-Fenster unter „Gedanken“.",
      "Erlebnispark-Kopfleiste: eine einzige Zeile mit „← Stadt“, Zeit/Wetter, Besuchern, Zufriedenheit, €/Tag und Kasse mit gezeichneten Symbolen. Der Parkname und die Knöpfe Schieben, Drehen, Statistik, Parkwertung, Zu Fuß und Feedback liegen im Menü rechts (☰). Die Stadt-Kopfleiste bleibt unverändert.",
    ],
  },
  {
    version: "0.134",
    at: "9. Dez 2026, 23:21 Uhr",
    title: "Strom und Wasser über Nachbargebäude, auch über Eck",
    items: [
      "Ein Gebäude, das ein versorgtes Gebäude oder eine aktive Leitung bzw. ein Rohr berührt — auch nur über Eck — bekommt jetzt Strom und Wasser. Bisher ging das nur über die Kante, ein später daneben gebautes Gebäude blieb oft ohne Versorgung.",
      "Schulen, Kliniken, Parks, Feuerwehr, Polizei und Wahrzeichen leiten Strom und Wasser ebenfalls an ihre Nachbarn weiter.",
      "Die Kapazität von Kraftwerk und Wasserwerk gilt weiter: Reicht sie nicht, bleiben die weiter entfernten Gebäude ohne Versorgung.",
    ],
  },
  {
    version: "0.133",
    at: "9. Dez 2026, 23:20 Uhr",
    title: "Straßen ohne Nähte an Hängen",
    items: [
      "Kenney-Straßenteile folgen jetzt dem Gelände über ihre vier Gitterecken. Benachbarte Straßen teilen sich dieselben Eckenhöhen, deshalb gibt es an Hängen keine Stufe und keinen Grasspalt mehr zwischen zwei Straßenteilen.",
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
      "Straßen nutzen Kenney-Straßenteile (CC0): Geraden, Kurven, T-Kreuzungen, Kreuzungen und Sackgassen, passend gedreht nach den Nachbarstraßen. Kurven gehen ohne Lücke und ohne Flackern in die Nachbarfelder über.",
      "Brücken bekommen das Kenney-Brückenteil mit Fahrbahn, Geländer und Eckpfeilern; an Kurven, Kreuzungen und Rampen tragen Kenney-Brückenpfeiler die Fahrbahn.",
      "Rampen: Die Brückenfahrbahn steigt gleichmäßig von der Straße am Ufer bis zur hohen Spannweite, ohne Stufen.",
      "Laden die Kenney-Teile nicht, bleiben die bisherigen Straßen und Brücken als Ersatz.",
    ],
  },
  {
    version: "0.130",
    at: "9. Dez 2026, 23:05 Uhr",
    title: "Handy: Zwei-Finger-Kamera ohne Sprünge",
    items: [
      "Drehen, Zoomen, Neigen und Schieben mit zwei Fingern gehen jetzt gleichzeitig und flüssig — in der Stadt und im Erlebnispark.",
      "Vorher hat die Kamera zwischen „Drehen“, „Neigen“, „Zoomen“ und „Schieben“ umgeschaltet und dabei schon gemachte Bewegungen zurückgenommen. Das sah aus wie ein Sprung.",
      "Die Geste rechnet jetzt Schritt für Schritt weiter statt vom Startpunkt aus. Wird ein Finger abgesetzt oder neu aufgesetzt, beginnt die Geste ohne Sprung neu.",
      "Sind die Finger sehr nah beieinander, pausieren Drehen und Zoomen kurz, damit die Kamera nicht wild ausschlägt.",
      "Maus und Tastatur am Computer bleiben unverändert.",
    ],
  },

  {
    version: "0.129",
    at: "9. Dez 2026, 23:00 Uhr",
    title: "Fahrgäste an der Einschienenbahn",
    items: [
      "An jeder Haltestelle mit Zug stehen ein paar Leute auf dem Bahnsteig und warten. Je mehr Fahrgäste die Haltestelle hat, desto mehr sind es.",
      "Hält der Zug, öffnen sich seine Türen sichtbar (zwei Schiebetüren pro Seite). Fahrgäste steigen aus, gehen über den Bahnsteig, die Treppe hinunter und zur nächsten Straße.",
      "Die Wartenden gehen durch die Tür in den Zug und verschwinden darin. Dann schließen sich die Türen und der Zug fährt weiter. Danach kommen neue Wartende von der Straße die Treppe herauf.",
      "Alles läuft nur im Browser und hängt an der Uhrzeit, im Koop sehen alle ungefähr dasselbe. Weit entfernte Haltestellen werden nicht gezeichnet, damit es auf dem Handy flüssig bleibt.",
    ],
  },

  {
    version: "0.127",
    at: "9. Dez 2026, 22:50 Uhr",
    title: "Einschienenbahn wie im Europa-Park",
    items: [
      "Neu im Tab „Verkehr“: Einschienenbahn-Gleis auf Stelzen. Es fährt über Straßen, Häuser und Wasser, bleibt aber eine Linie ohne Abzweig; als Ring gebaut fährt der Zug im Kreis.",
      "Haltestellen auf gerade Gleisstücke setzen: ab zwei Haltestellen pendelt ein gemächlicher Zug und hält überall. Lange Linien bekommen einen zweiten Zug.",
      "Bewohner im Umkreis von 4 Feldern fahren mit und zahlen Fahrkarten. Haltestelle, Gleis und Zug kosten Geld im Haushalt, Fahrkarten bringen welches rein.",
      "Rund um laufende Haltestellen sind die Leute zufriedener und die Straßen leerer. Die Statuszeile zeigt Linien, Halte, Fahrgäste und Gewinn.",
      "Funktioniert im Koop, wird mit der Stadt gespeichert und alte Städte laden wie gewohnt.",
    ],
  },

  {
    version: "0.126",
    at: "9. Dez 2026, 22:46 Uhr",
    title: "Erlebnispark: Fotopunkt, Mechaniker, Schaufütterung, Gäste-Fenster, Aussichtsplattform",
    items: [
      "Fotopunkt (450 €): an jeder Achterbahn und jedem Fahrgeschäft aufstellbar, die Kamera blitzt beim Vorbeifahren. Fahrgäste kaufen das Foto beim Aussteigen — Preis, Stelle an der Strecke und Einnahmen siehst du im Fahrgeschäft-Fenster.",
      "Mechaniker und Pannen: Fahrgeschäfte nutzen sich ab und können ausfallen (Warnschild, Bahn steht). Eingestellte Mechaniker (650 €, bis zu 4) laufen zum Defekt und reparieren; ohne Mechaniker kommt nach etwa einer Minute der Notdienst (250 €). Prüfintervall pro Bahn einstellbar: nie, 2, 3, 5 oder 8 Minuten.",
      "Schaufütterung (60 €): im Gehege-Fenster startbar. Der Pfleger füttert vor Publikum, Gäste kommen zum Zuschauen, die Tiere freuen sich, der Park wird beliebter und es gibt Trinkgeld.",
      "Gäste anklicken: Klick oder Tipp auf einen Besucher öffnet das Gast-Fenster mit Name, Gedanken, Geld, Glück, Hunger, Durst, Energie, Übelkeit und aktueller Fahrt. „Folgen“ lässt die Kamera mitlaufen.",
      "Aussichtsplattform: neues Fahrgeschäft (2×2) mit gläserner Kabine. Je mehr Gehege im Blickfeld, desto aufregender.",
      "Alte Spielstände laden unverändert; Fahrgeschäfte starten ohne Defekt, mit Standard-Prüfintervall.",
    ],
  },
  {
    version: "0.125",
    at: "9. Dez 2026, 22:50 Uhr",
    title: "Hafen: Straße direkt ran, Boote am Pier",
    items: [
      "Der Hafen steht mit Kai und Bootshäusern wieder auf seinem Küstenfeld — eine Straße auf dem Nachbarfeld schließt jetzt sichtbar direkt an den Hafen an.",
      "Boote legen längsseits am Pier an, warten dort und fahren dann wieder raus. Sie werden nicht mehr weit aufs Meer hinausgeschoben und bleiben nur auf dem Wasser.",
    ],
  },
  {
    version: "0.124",
    at: "9. Dez 2026, 22:40 Uhr",
    title: "Stadt nie wieder leer",
    items: [
      "Ursache behoben: Nach einem Server-Neustart oder in einem unbekannten Raum legte der Server eine leere Stadt an und speicherte sie. Leere Räume werden jetzt nie mehr gespeichert und bekommen deinen lokalen Stand automatisch zurück.",
      "Eine leere oder deutlich kleinere Stadt überschreibt nie mehr eine gebaute — weder lokal noch auf dem Server.",
      "Je Stadt 3 automatische Backups, speicherschonend und ohne Vorschaubild. Auf der Stadtkarte erscheint „Backup wiederherstellen“, wenn eine Stadt leer wirkt; beim Öffnen passiert das automatisch.",
      "Speichern in zwei Schritten (erst Zwischenspeicher prüfen, dann tauschen); bei vollem Speicher fliegen zuerst Vorschaubild und alte Backups raus.",
      "Beim Beitritt wird nichts gespeichert, bevor die Stadt vom Server da ist. Fehlende Städte-Listen werden aus vorhandenen Spielständen neu aufgebaut.",
    ],
  },
  {
    version: "0.123",
    at: "9. Dez 2026, 22:43 Uhr",
    title: "Realistische Besucher mit echten Animationen",
    items: [
      "Bewohner und Parkbesucher sind jetzt realistisch proportionierte Menschen (Quaternius „Animated Men/Women“, CC0) statt Mini-Figuren: 8 Outfits plus 4 Varianten mit anderen Hauttönen, Haaren und Kleidung.",
      "Echte Animationen aus den Clips: Stehen mit leichtem Wiegen, flüssiges Gehen (6 Phasen, Schritttempo passt zur Laufgeschwindigkeit), Sitzen auf Bänken und Klatschen — im Park klatschen Wartende in Schlangen und Tierfans gelegentlich.",
      "Handy-schonend: die Animationsphasen werden einmal beim Laden vorberechnet und per Instancing gezeichnet (ca. 2.000 Dreiecke pro Figur, +2,3 MB Download); lädt etwas nicht, springen die alten Kenney-Figuren ein.",
    ],
  },

  {
    version: "0.122",
    at: "9. Dez 2026, 22:40 Uhr",
    title: "Schneller laden und flüssiger laufen",
    items: [
      "Server komprimiert Skript, Styles und alle 3D-Modelle (Modelle: 7,8 MB → ca. 1,7 MB) und lässt den Browser sie zwischenspeichern — der zweite Start geht deutlich schneller.",
      "Der Stadtstand zwischen Server und Handy wird komprimiert (ca. 110 kB pro Update → wenige kB).",
      "Weniger Speicherabfall pro Bild bei Autos, Fußgängern und Parkbesuchern; Hafen lädt doppelte Teile nur einmal.",
    ],
  },
  {
    version: "0.119",
    at: "9. Dez 2026, 11:00 Uhr",
    title: "Bewohner mit sichtbarer Geh-Animation",
    items: [
      "Kenney-Walk-Posen nutzen die Schritt-Extreme und bleiben am Körper verankert — Beine wechseln wieder klar beim Gehen.",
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
      "Stadt: Häuser, Läden, Hochhäuser und Industrie aus dem Kenney City Kit; Wälder aus dem Nature Kit; Autos aus dem Car Kit (CC0).",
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
      "In der Ego-Ansicht bleibt das Baumenü erreichbar: Werkzeug wählen, dann tippen bzw. klicken setzt ein Feld (Fadenkreuz am Desktop).",
      "Lupe öffnet wie gewohnt das Infofenster; im Park bauen Wege, Gehege und Stände per Tipp, Auswählen öffnet weiterhin Tiere und Fahrgeschäfte.",
      "Esc schließt zuerst Panels bzw. das aktive Werkzeug, erst danach endet Zu Fuß.",
    ],
  },

  {
    version: "0.111",
    at: "8. Dez 2026, 23:20 Uhr",
    title: "Gelände-Werkzeuge wieder im Menü",
    items: [
      "Einebenen und Anheben stehen wieder unter dem Reiter Straßen (neben Abriss und Aufschütten) — nach dem schlanken Baumenü waren sie nur noch im Code, nicht in der Palette.",
    ],
  },

  {
    version: "0.110",
    at: "8. Dez 2026, 23:10 Uhr",
    title: "Zu Fuß am Handy per Langdruck",
    items: [
      "Am Handy startet „Zu Fuß“ nicht mehr per Dreifachtipp: lange auf Straße bzw. Weg drücken öffnet ein kleines Kontextmenü mit der Option „Zu Fuß“.",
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
      "Unter Nachfrage & Einstellungen gibt es „Test-Mitspieler“: ein lokaler Gast (Testgast), der Panels anschaut, im Park Markierungen setzt und in Achterbahnen mitfährt — aber nie baut.",
      "Zum Testen von Spieler-Liste, Aktivitätsanzeige und Mitfahrer-Namensschildern, auch allein. Speichert die Einstellung lokal.",
    ],
  },

  {
    version: "0.107",
    at: "8. Dez 2026, 21:35 Uhr",
    title: "Zwei Finger: Neigen statt nur Orbit",
    items: [
      "Am Handy trennt die Zwei-Finger-Geste klarer: senkrecht schieben neigt die Kamera, Drehen der Finger orbitiert, Zusammenziehen zoomt — auch wenn die Finger leicht zittern.",
      "Stadt und Erlebnispark nutzen dieselbe Gesten-Logik.",
    ],
  },

  {
    version: "0.106",
    at: "8. Dez 2026, 21:30 Uhr",
    title: "Pixel sanft wieder scharf",
    items: [
      "„Pixel sanft“ nutzt wieder dieselbe Pixelgröße wie Pixel-Art (kein feineres, unscharfes Raster) und eine klarere Palette — weiterhin weichere Konturen als der starke Pixel-Look.",
    ],
  },

  {
    version: "0.105",
    at: "8. Dez 2026, 21:25 Uhr",
    title: "Park-Besucher im Koop wieder flüssig",
    items: [
      "Im Multiplayer werden freie Parkbesucher nicht mehr Tick für Tick mitgeschleppt — jeder Client simuliert sie lokal, die grobe Besucherzahl kommt weiter aus dem gemeinsamen Stadtstand.",
      "Achterbahn- und Flachfahrgeschäfte bleiben über die Stadt-Uhr synchron; Schlangen und Einsteigen reagieren weiter auf die gemeinsamen Zug-Ankünfte. Weniger Ruckeln am Handy.",
    ],
  },

  {
    version: "0.104",
    at: "8. Dez 2026, 21:05 Uhr",
    title: "Orbit und Schieben im Park wie in der Stadt",
    items: [
      "Im Erlebnispark gelten dieselben Kameragesten wie in der Stadt: Rechtsziehen dreht und neigt, Mittelklick schiebt, Zwei-Finger drehen/neigen/zoomen.",
      "Oben gibt es Schieben und Drehen wie in der Stadt-HUD — derselbe Modus gilt für Park und Stadt. Orbit-Empfindlichkeit entspricht der Stadt (auch am Touch).",
    ],
  },

  {
    version: "0.103",
    at: "8. Dez 2026, 21:00 Uhr",
    title: "Sanftere Grafikstil-Varianten",
    items: [
      "Neben Standard, Pixel-Art und Comic gibt es drei mildere Varianten zum Ausprobieren: Kontur (dezente Outlines), Cel (weiches Cell-Shading) und Pixel sanft (gleiche Pixelgröße wie Pixel-Art, weichere Konturen).",
      "Die starken Looks Pixel-Art und Comic bleiben unverändert. Stilwahl unter Nachfrage & Einstellungen › Stil.",
    ],
  },

  {
    version: "0.102",
    at: "8. Dez 2026, 21:00 Uhr",
    title: "Bürger-Feedback-Tafel in der Stadt",
    items: [
      "Neben Rathaus, Park oder einer zentralen Straße steht eine hölzerne Feedback-Tafel. Ein Klick (Lupe) öffnet Lob, Beschwerden und Wünsche der Einwohner — aus dem echten Stadtzustand (Strom, Wasser, Nahrung, Verkehr, Parks, Jobs, Zufriedenheit).",
      "Im Detail siehst du Ort und Zahlen; „Zum Ort“ fliegt die Kamera hin. Escape schließt die Tafel. Im Koop ist der Inhalt deterministisch.",
    ],
  },

  {
    version: "0.101",
    at: "8. Dez 2026, 20:50 Uhr",
    title: "Relaxed Mode ohne Aufträge",
    items: [
      "Tutorial-Aufträge sind optional: Beim Anlegen einer Stadt gibt es „Relaxed Mode — ohne Aufträge“. Dann starten weder Quest-HUD noch die Auftrag-Einführung.",
      "In Nachfrage & Einstellungen lässt sich Relaxed Mode jederzeit an- und ausschalten (auch im Koop). Rang, Zoo und Fortschritt bleiben davon unberührt — nur die Tutorial-Verträge pausieren.",
    ],
  },

  {
    version: "0.100",
    at: "8. Dez 2026, 21:00 Uhr",
    title: "Zoom-Buttons am PC",
    items: [
      "Rechts an der Stadtkarte und im Erlebnispark gibt es + und − zum Heran- und Wegzoomen — ohne Mausrad. Auf dem Handy bleiben Pinch und die bestehende Steuerung.",
    ],
  },

  {
    version: "0.99",
    at: "8. Dez 2026, 20:55 Uhr",
    title: "Achterbahn-Zug: klein starten, Wagen nachkaufen",
    items: [
      "Neue Achterbahnen starten mit einem kleinen Wagen (4 Plätze). Im Bahn-Fenster unter Zug kaufst du Anhänger dazu — mehr Plätze, mehr Fahrgäste, mehr Einnahmen.",
      "Bis zu fünf Wagen. Abkoppeln ist kostenlos. Alte Bahnen ohne Angabe behalten ihren bisherigen Zug.",
    ],
  },

  {
    version: "0.98",
    at: "8. Dez 2026, 20:50 Uhr",
    title: "Achterbahn ohne Weg davor",
    items: [
      "Die Station einer Achterbahn braucht keinen Weg daneben mehr. Du kannst erst die Bahn setzen und den Weg danach bauen. Liegt schon ein Weg in der Nähe, entsteht die Warteschlange weiter automatisch.",
    ],
  },

  {
    version: "0.97",
    at: "8. Dez 2026, 20:45 Uhr",
    title: "Bau-Vorschau folgt dem Gelände",
    items: [
      "Die quadratischen Platzhalter beim Bauen (grün/gelb/rot) und die blauen Reichweiten-/Leitungs-Markierungen liegen auf der Geländeoberfläche und kippen mit der Anhöhe mit, statt flach durch den Hang zu schneiden.",
    ],
  },

  {
    version: "0.96",
    at: "8. Dez 2026, 20:40 Uhr",
    title: "Hauptmenü: Tab Spieler",
    items: [
      "Im Hauptmenü gibt es neben Städte den Tab Spieler. Dort siehst du alle bekannten Namen: Profile auf dem Gerät und zuletzt gesehene Mitspieler.",
      "Wer gerade online ist, steht ganz oben — mit grünem Status, Punkt-Icon und der Stadt, in der gespielt wird. Ist noch Platz frei, kannst du direkt beitreten.",
    ],
  },

  {
    version: "0.95",
    at: "8. Dez 2026, 20:35 Uhr",
    title: "Kleine Brandung am Ufer",
    items: [
      "Am Strand und an der Küste rollt jetzt weiches Weißwasser an: kurze Schaumstreifen und hellere Wellenbänder im Meer, die zur Insel hinlaufen.",
      "Auf Schonend bleibt die schwere Schaum-Animation aus; die leichte Bewegung im Wasser bleibt.",
    ],
  },

  {
    version: "0.94",
    at: "8. Dez 2026, 20:34 Uhr",
    title: "Gelände einebenen und anheben",
    items: [
      "Unter Werkzeuge: Einebenen (90 €/Feld) macht Hänge flach wie ein Baupad — gut für Straßen und Häuser.",
      "Anheben (140 €/Stufe, max. 5) hebt Land an und hält die Stufe eben. Ziehen formt eine Fläche. Strand und Wasser bleiben ausgenommen.",
    ],
  },

  {
    version: "0.93",
    at: "8. Dez 2026, 20:30 Uhr",
    title: "Mitfahren mit Namensschild im Koop",
    items: [
      "Wenn du in einer Achterbahn mitfährst, sitzt dein Charakter sichtbar im Wagen — mit Namensschild über dem Kopf. Dein Mitspieler sieht dich und kann sich in einen freien Sitz setzen.",
      "Jeder nimmt einen eigenen Sitz (vorne nebeneinander, sonst weiter hinten). In der Sitz-Kamera bist du selbst unsichtbar; in Verfolgung und den anderen Kameras siehst du dich mit Schild.",
      "In der Spielerliste steht während der Fahrt „Mitfahren“.",
    ],
  },

  {
    version: "0.92",
    at: "8. Dez 2026, 20:25 Uhr",
    title: "Bergwerk, Erz und Stahl für Schienen",
    items: [
      "Neues Gebäude: Bergwerk (Industrie). Bewohner können dort als Bergarbeiter anheuern und fördern Erz in ein gemeinsames Lager.",
      "Mit Schmelzofen und optionaler Gießerei schmilzt du Erz zu Stahl (manuell oder etwas automatisch). Tiefer Schacht steigert den Abbau.",
      "Achterbahn-Stationen, Schienenstücke und Vorlagen kosten Stahl zusätzlich zum Geld. Ohne genug Stahl bleibt der Geist rot und die Knöpfe zeigen den Bedarf. Neue Städte starten mit etwas Stahl-Vorrat.",
      "In der Stadt-Leiste gibt es die Stahl-Anzeige mit Erz-Lager und Abbau-Rate.",
    ],
  },

  {
    version: "0.91",
    at: "8. Dez 2026, 20:21 Uhr",
    title: "Mitspieler-Aktivität im Koop sichtbar",
    items: [
      "Im Koop siehst du grob, was dein Partner gerade macht: z. B. Autoscooter-Menü, Achterbahn, Stand, Bau-Werkzeug oder „Im Park“.",
      "Die Aktivität steht in der Spielerliste, als Hinweis oben rechts und am Mitspieler-Cursor; im Park erscheint ein Label am jeweiligen Fahrgeschäft.",
    ],
  },

  {
    version: "0.90",
    at: "8. Dez 2026, 20:17 Uhr",
    title: "Achterbahn und Besucher im Koop gleich",
    items: [
      "Im Multiplayer laufen Achterbahn-Wagen, Flachfahrgeschäfte und Parkbesucher nach der gemeinsamen Stadt-Uhr (Server-Tick), nicht mehr jeder Client für sich.",
      "Beim Betreten des Parks oder nach Umbauten holt die Ansicht den Stand nach, damit alle dieselbe Wagenposition und dieselben Besucher sehen.",
      "Im Einzelspieler bleibt alles wie bisher (lokale Simulation mit Vorlauf).",
    ],
  },

  {
    version: "0.89",
    at: "8. Dez 2026, 20:15 Uhr",
    title: "Handy-Leiste schlanker",
    items: [
      "Unten weniger Buttons: Drehen (Orbit) entfällt am Handy — zwei Finger reichen. Nachfrage/Einstellungen sitzen oben als Zahnrad, nicht mehr in der Bauleiste.",
      "Ein gemeinsamer Ansichts-Button wechselt Zonen, Stromnetz, Wassernetz und aus. Lupe und Schieben stehen etwas abgesetzt neben dem Baumenü.",
      "„Zu Fuß“-Knopf am Handy weg: dreimal schnell auf dieselbe Stelle (Straße bzw. Weg) tippen startet den First-Person-Modus dort. Am Desktop bleibt der Knopf.",
    ],
  },

  {
    version: "0.88",
    at: "8. Dez 2026, 20:06 Uhr",
    title: "Online-Städte ganz oben",
    items: [
      "Im Städtemenü stehen live gespielte Städte ganz oben: mit Screenshot, Spielername, Platz-Anzeige (1/2) und Beitreten-Knopf.",
      "Wer in einer Stadt spielt, schickt kurz ein Vorschaubild an den Server, damit andere den Raum auf einen Blick erkennen.",
    ],
  },

  {
    version: "0.87",
    at: "8. Dez 2026, 20:05 Uhr",
    title: "Orbit am Handy feiner",
    items: [
      "Drehen (Orbit) am Touch reagiert ruhiger: kleine Wackler zählen nicht als Zug, die Empfindlichkeit richtet sich nach der Bildschirmgröße.",
      "Zwei Finger in der Stadt: Pinch und Drehen kämpfen weniger gegeneinander; Neigen nur noch bei klarem Hoch-/Runterziehen; leichter Zwei-Finger-Schub, wenn die Mitte der Finger klar wandert.",
    ],
  },

  {
    version: "0.86",
    at: "8. Dez 2026, 20:20 Uhr",
    title: "Profil-Übersicht im Hauptmenü",
    items: [
      "Am Profilnamen oben im Städtemenü lässt sich ein Blatt aufklappen: Städteanzahl, Einwohner und Kasse über alle Städte, Level-Fortschritt und seit wann das Profil existiert. „Profil wechseln“ steckt darin.",
      "Level-Fortschritt gehört zum Profil (nicht mehr geräteweit für alle Profile zusammen).",
    ],
  },

  {
    version: "0.85",
    at: "8. Dez 2026, 20:15 Uhr",
    title: "Baumenü entschlackt",
    items: [
      "Weniger Kategorien (Straßen, Wohnen, Arbeit, Versorgung, Stadt, Zoo) — Werkzeuge, Handel, Öffentlich und Wahrzeichen stecken in Straßen bzw. Stadt.",
      "Am Anfang nur die wichtigsten Gebäude; dichtere Häuser, große Betriebe, Hafen, Uni und Wahrzeichen erscheinen mit dem Stadt-Rang. Im Level-Modus bleibt alles wählbar. Erlebnispark unverändert.",
    ],
  },

  {
    version: "0.84",
    at: "8. Dez 2026, 20:05 Uhr",
    title: "HUD-Panels dürfen sich nicht mehr überlappen",
    items: [
      "Feste Layout-Regeln: Kopfleiste, linke Städte-Leiste und untere Bauleiste sind Ankerzonen. Der Auftrag und Briefings stapeln sich rechts daneben; Inspektor, Nachfrage, Chat und Co. teilen sich rechts einen Slot. Abstände kommen aus gemessenen Safe-Areas — Panels schieben sich nicht mehr übereinander.",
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
      "Häuser zeigen nicht mehr dauerhaft das rote Arbeitslosen-Symbol — man kann ohnehin nicht jeden sofort anstellen. Offene Stellen am Betrieb (gelbes Symbol) erscheinen nur noch, wenn in der Stadt jemand Arbeit sucht. Anstellen geht weiter über den Betrieb.",
    ],
  },

  {
    version: "0.81",
    at: "8. Dez 2026, 19:55 Uhr",
    title: "Leitungen über versorgte Gebäude anschließen",
    items: [
      "Strom und Wasser: Sobald deine Leitung oder dein Rohr ein Gebäude berührt, das schon versorgt ist, bist du am Netz. Das Gebäude leitet weiter — du musst nicht um jedes Haus herum eine eigene Leitung legen.",
      "Ein neues Gebäude direkt neben einem versorgten Gebäude (Haus, Laden, Fabrik, Flughafen …) gilt ebenfalls als versorgt, auch ohne eigene Leitung auf der Kante. Kraftwerk, Wasserwerk, Leitungen und Rohre wie bisher.",
    ],
  },

  {
    version: "0.80",
    at: "8. Dez 2026, 19:45 Uhr",
    title: "Erste Schiene sichtbar, Schiene-bauen ohne Scrollen",
    items: [
      "Nach dem Setzen der Station schwenkt die Kamera steiler von oben auf den Geist der ersten Schiene, damit das Stationshäuschen die Strecke nicht verdeckt. Ab dem zweiten Teil bleibt die gewohnte Nahansicht.",
      "Am Desktop bleibt beim Streckenbauen die kompakte Leiste mit Links, Gerade, Rechts, Hoch, Runter und „Schiene bauen“ oben im Panel sichtbar. Unten klebt die Bau-Leiste mit, falls du im Katalog scrollst — kein Abschneiden mehr, Pfeil hoch für Gerade bleibt nutzbar.",
    ],
  },

  {
    version: "0.79",
    at: "7. Dez 2026, 00:47 Uhr",
    title: "Stadt mit einem Tipp starten",
    items: [
      "Ein Tipp oder Klick auf die Stadt-Karte (auch auf das Vorschaubild) startet sofort. Währenddessen zeigt die Karte und ein Hinweis „Lädt…“, weitere Klicks sind gesperrt. Schlägt der Start fehl oder dauert er länger als 15 Sekunden, kommt eine Meldung und du kannst es noch einmal versuchen. Dasselbe gilt für Beitreten und „Stadt starten“.",
    ],
  },

  {
    version: "0.78",
    at: "6. Dez 2026, 23:30 Uhr",
    title: "Profile, Stadt-Karten und Koop als Standard",
    items: [
      "Der Start beginnt mit der Profilwahl: große Karten mit Anfangsbuchstabe und Farbe, dazu „+ Neues Profil“. Auf dem Gerät sind mehrere Profile möglich (lokal, kein Server-Login). Im Städtemenü wechselt man das Profil oben links.",
      "Nach der Wahl erscheinen die gespeicherten Städte des Profils als Karten mit Vorschaubild, Name, Einwohnern, Kasse und zuletzt gespielt. Das Bild entsteht klein (JPEG, etwa 320×200) beim Speichern oder Verlassen und liegt in den lokalen Spielstand-Metadaten. Fehlt ein Bild, gibt es eine Platzhalter-Grafik. „Neue Stadt“ steht als eigene Karte dabei.",
      "Städte öffnen immer als Koop-Raum (Raumcode teilen wie bisher). Allein spielen heißt einfach: man ist allein im Raum. Die getrennte Wahl Solo/Koop entfällt. „Beitreten“ mit Raumcode steht oben im Menü. Der Level-Modus bleibt, ist aber zugeklappt (eine Karte „Level-Modus“ mit Fortschritt wie Level 3/10) und öffnet die Liste erst nach einem Tipp.",
    ],
  },

  {
    version: "0.77",
    at: "6. Dez 2026, 22:37 Uhr",
    title: "Straße über Wasser wird zur Brücke",
    items: [
      "Das eigene Werkzeug „Brücke“ entfällt. Wenn du eine Straße über Wasser ziehst, wird sie dort automatisch zur Brücke.",
      "Wasserfelder kosten den Brückenpreis, Landfelder den Straßenpreis. Die Zug-Vorschau zeigt die Brücke über dem Wasser und den gemischten Preis.",
      "Bestehende Brücken und gespeicherte Städte bleiben. Wenn die Strecke nicht passt (Kartenrand oder belegte Felder), gibt es einen klaren Hinweis.",
    ],
  },

  {
    version: "0.76",
    at: "6. Dez 2026, 22:25 Uhr",
    title: "Zu Fuß: Startpunkt wählen",
    items: [
      "Wenn du in der Stadt oder im Erlebnispark auf „Zu Fuß“ tippst, wählst du zuerst, wo du losläufst. Ein kurzer Hinweis sagt: Tippe auf einen Weg oder eine Straße. „Abbrechen“ oder Esc beendet die Auswahl, „Am Eingang starten“ (im Park) bzw. „Hier starten“ (in der Stadt) nimmt den bisherigen Start.",
      "Ein Tipp auf einen gültigen Weg (Park) oder ein begehbares Feld wie eine Straße (Stadt) startet die Ego-Kamera dort, mit Blick entlang des Weges. Ungültige Stellen bleiben in der Auswahl und zeigen kurz, dass man dort nicht laufen kann. Am Desktop wird ein gültiges Feld unter dem Zeiger hervorgehoben.",
    ],
  },

  {
    version: "0.75",
    at: "6. Dez 2026, 22:16 Uhr",
    title: "Kurven mit Steigung, sichtbares Schiene-bauen, Drehen mit zwei Fingern",
    items: [
      "Kurven dürfen jetzt steigen oder fallen: Ist Hoch oder Runter aktiv, setzen Links und Rechts eine passende Kurve (Hügelkurve oder Abfahrtskurve). Ist der Kettenlift gewählt, wird daraus eine Liftkurve — der Lift ist nicht mehr nur geradeaus, die Kette liegt auch in der Kurve. Im vollen Panel („Mehr“) gibt es die neuen Teile zusätzlich einzeln. Looping, hohe Strecken über Gehege und die bisherigen Teile bleiben unverändert.",
      "„Schiene bauen“ ist der große, goldene Knopf in der Handy-Leiste und im Desktop-Panel. Bis zum ersten gesetzten Teil pulsiert er leicht. Der Hinweis sagt klar: Teil wählen, dann Schiene bauen.",
      "Am Handy drehst du Stadt und Erlebnispark mit zwei Fingern um den Blickpunkt (drehen = drehen, senkrecht ziehen = neigen, zusammenziehen = zoomen). Ein Finger schiebt und setzt weiter wie bisher.",
    ],
  },

  {
    version: "0.74",
    at: "6. Dez 2026, 22:06 Uhr",
    title: "Achterbahn-Strecke: nahe Kamera und kompakte Steuerung",
    items: [
      "Beim Streckenbauen zoomt die Kamera nah an den Geist und das Streckenende und folgt nach jedem gesetzten Teil weich, damit die Strecke oberhalb des Panels sichtbar bleibt.",
      "Am Handy wird die Bauleiste zur schmalen Leiste unten: Links, Gerade, Rechts, Hoch, Runter, dazu Bauen, Rückgängig und Fertig. „Mehr“ öffnet das volle Panel (Looping, Schräglage, Kettenlift, Steil, Sturzflug, Testfahrt und die übrigen Teile). Hinweise, warum ein Teil nicht passt, bleiben.",
      "Am Desktop bleibt das Panel, ist beim Bauen aber schmaler und verdeckt den Geist nicht. Tastatur im Editor (nicht in einem Eingabefeld): Pfeil links/rechts/oben wählen Links, Rechts und Gerade; Bild auf/ab oder Umschalt+Pfeil hoch/runter wählen Hoch und Runter; Enter baut, Rücktaste nimmt zurück.",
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
      "Im Reiter Achterbahn gibt es drei Flachfahrgeschäfte: Karussell, Riesenrad und Autoscooter. Jedes braucht 2×2 Felder, direkt an einen Weg, ohne Streckenbau. Danach öffnet sich wie bei der Achterbahn ein Fenster mit Name, Ticketpreis, Öffnen und Schließen, Warteschlange und Bewertung (Aufregung, Intensität, Übelkeit).",
      "Gäste stellen sich an der Schlange an und zahlen den Preis, den du festlegst. Das Karussell dreht sich, das Riesenrad langsam, die Autoscooter fahren in der Bahn, sobald das Geschäft geöffnet ist. Gehege, Tiere, Wege, Achterbahnen und andere Gebäude blockieren den Platz. Ein Geist bleibt nach dem Bau nicht stehen.",
      "Wetter, Uhrzeit, Zu Fuß, Personal, Feedback, Tourismuszentrum, Namensschilder und die Achterbahnen (einschließlich Looping und erhöhter Strecke) bleiben unverändert. Neue Spiele beginnen weiter um 07:00 Uhr.",
    ],
  },

  {
    version: "0.71",
    at: "3. Dez 2026, 19:11 Uhr",
    title: "Wetter und Tageszeit im Park",
    items: [
      "Im Erlebnispark gelten dieselbe Uhrzeit und dasselbe Wetter wie in der Stadt. Oben siehst du die Uhr, Sonne, Wolken oder Regen und die Temperatur. Neue Spiele beginnen weiter um 07:00 Uhr.",
      "Am Abend wird das Licht warm und weich. Nachts wird der Park nur leicht dunkler und bleibt hell lesbar, nie stockfinster.",
      "Bei Regen siehst du den Regen im Park, und es kommen weniger Besucher. Ist es heiß (ab 26 °C), verkaufen die Getränkestände mehr.",
    ],
  },

  {
    version: "0.70",
    at: "3. Dez 2026, 18:30 Uhr",
    title: "Achterbahn-Schienen über Gehege",
    items: [
      "Erhöhte Achterbahn-Stücke (ab Höhe 2) dürfen über ein Gehege führen, damit die Bahn den ganzen Park zeigen kann. Station und alle Stücke, die auf dem Boden sitzen, bleiben verboten: Gehege, Tiere, Wege und Gebäude blockieren sie wie bisher, Blumen und Deko auch. Ein roter Geist und der Grund im Baumenü sagen, warum ein Stück nicht passt, zum Beispiel „Über Gehege erst ab Höhe 2“.",
      "Die Stützen einer erhöhten Strecke stehen nur auf Wiese, nicht im Gehege, nicht auf einem Weg und nicht auf einem Gebäude. Fehlt unter der Schiene freier Boden, rückt die Stütze zur nächsten Wiese (höchstens drei Felder daneben) und ein Arm verbindet sie mit der Schiene. Findet sich keine Wiese, bleibt der Geist rot mit „Keine freie Stütze“.",
      "Beim Looping in Tropfenform stehen die beiden kleinen A-Rahmen vorn und hinten außerhalb des Rings, die Öffnung bleibt leer. Ihre vier Füße stehen ebenfalls nur auf Wiese (höchstens ein Feld daneben); gibt es dort keine, ist der Looping rot („Keine freie Stütze“). Alte Spielstände behalten ihre Strecken.",
    ],
  },

  {
    version: "0.69",
    at: "3. Dez 2026, 17:42 Uhr",
    title: "Looping: Tropfenform mit leerem Ring, oben kopfüber",
    items: [
      "Der Looping ist jetzt ein senkrechter Looping in Tropfenform: ein runder Ring, durch den man frei hindurchsieht. Es läuft keine Schiene und keine Gerade mehr durch das Innere. Oben hängt die Schiene kopfüber, der Zug und die Mitfahren-Kamera hängen dort wirklich am Kopf.",
      "Anfahrt und Abfahrt bleiben auf der Streckenlinie, auf Höhe der Schiene, ohne S-Kurve seitlich weg. Nur an der Kreuzung unten im Tropfen liegen Aufstieg und Abfahrt ein Stück nebeneinander, damit der Zug nicht durch die andere Schiene fährt. Der Looping belegt weiter zwei Felder und endet in derselben Höhe und Richtung. Alte Spielstände behalten ihre Strecken, die typische Anfahrt mit Kettenlift und Abfahrt schafft ihn weiter.",
      "Die A-Rahmen stehen rechts und links neben dem Ring, auf dem Boden, nicht in der Öffnung.",
    ],
  },

  {
    version: "0.68",
    at: "3. Dez 2026, 14:59 Uhr",
    title: "Tourismuszentrum, Personal-Reserve und Stellenausschreibung",
    items: [
      "In der Stadt gibt es ein neues Gebäude: das Tourismuszentrum (10.000 €, 14 € Unterhalt, sechs Arbeitsplätze). Bewohner stellst du dort an wie in der Fabrik. Dann wählst du die Ausbildung: Hausmeister, Straßenkünstler, Maskottchen oder Ranger. Nach drei Stadt-Tagen stehen sie in der Personal-Reserve des Erlebnisparks bereit. Ranger kannst du ausbilden und in der Reserve halten; eine Stellenausschreibung oder Einstellung im Park gibt es für Ranger noch nicht, der Einsatz folgt später.",
      "Einstellen im Park verbraucht die Reserve und geht sofort, ohne die alten einmaligen Kosten (700 €, 500 €, 900 €). Der Unterhalt pro Tag bleibt (Hausmeister 150 €, Künstler 120 €, Maskottchen 180 €; Limits 6 Hausmeister und 8 Künstler/Maskottchen). Ohne Reserve startest du im Personal-Fenster eine Stellenausschreibung. Die dauert drei Tage und liefert nicht sofort jemanden; danach bewirbt sich ein Bewohner der Stadt und kann eingestellt werden. Entlassene gehen zurück in die Reserve. Personal in alten Spielständen bleibt angestellt; neue Leute brauchen Reserve oder Ausschreibung. Die Schulung eingestellter Leute im Park (0.66) bleibt und ist nicht dieselbe Ausbildung wie im Tourismuszentrum.",
    ],
  },

  {
    version: "0.67",
    at: "3. Dez 2026, 14:10 Uhr",
    title: "Feedback-Tafel: erst das Detail, dann zum Ort",
    items: [
      "Auf der Feedback-Tafel im Erlebnispark öffnet ein Klick auf einen Kommentar oder ein Top-Thema jetzt ein Detail: wer spricht, worum es geht, der Ort als Text und Zahlen aus dem Parkzustand. Die Kategorien bleiben. Der Sprung zum Ort erfolgt erst, wenn du im Detail „Gehege zeigen“, „Bahn zeigen“, „Stand zeigen“ oder „Zum Ort“ wählst — nicht mehr sofort beim Anklicken des Eintrags.",
      "Einträge ohne bestimmten Ort (zum Beispiel ein allgemeines Lob zum ganzen Park) haben ein Detail ohne Sprung-Knopf. „Zurück zur Liste“ schließt nur das Detail. Am Desktop sitzt die Tafel vollständig über Hinweis und Bauleiste. Am Handy ist das Detail vollständig erreichbar, nichts wird abgeschnitten. Stadt, Fahrphysik und der übrige Look sind unverändert.",
    ],
  },


  {
    version: "0.66",
    at: "3. Dez 2026, 13:56 Uhr",
    title: "Personal-Liste: Lohn, Schulen, Entlassen, Wünsche und Lob",
    items: [
      "Im Erlebnispark öffnet der Reiter „Personal“ ein Fenster mit allen eingestellten Leuten (Rolle und Vorname, zum Beispiel Hausmeister Rudi). Eine Person anklicken zeigt Lohn, Schulen, Entlassen und ihre Gedanken. Unten im selben Fenster stellst du Hausmeister, Straßenkünstler und Maskottchen ein (gleiche Kosten und Limits wie bisher: 700 € · höchstens 6 Hausmeister, 500 € bzw. 900 €, höchstens 8 Künstler und Maskottchen zusammen). Hausmeister erscheinen sofort, Künstler und Maskottchen setzt du danach auf einen Weg. Am Handy bleibt Einstellen im Fenster erreichbar, auch wenn die Bauleiste ausgeblendet ist; am Desktop bleiben die Knöpfe in der Bauleiste zusätzlich sichtbar.",
      "Das Fenster sitzt am Desktop vollständig über Hinweis und Bauleiste. Bis zu drei Gedanken bleiben im Fenster lesbar und sind nicht hinter der Leiste. Am Handy scrollt das Fenster, Liste, Aktionen und Einstellen sind vollständig erreichbar.",
      "Den Lohn stellst du pro Person in fünf Stufen ein (Hausmeister 90–210 €/Tag, Straßenkünstler 72–144 €/Tag, Maskottchen 108–252 €/Tag). Die üblichen Sätze bleiben 150, 120 und 180 €/Tag. Zu niedriger Lohn bedeutet schlechtere Arbeit und Kündigungsgefahr, zu hoher Lohn ist teurer und die Person ist motivierter. Alte Spielstände ohne eigenen Lohn bleiben bei den üblichen Sätzen.",
      "Schulen kostet 300 € (Hausmeister), 240 € (Straßenkünstler) oder 360 € (Maskottchen). Die Person ist einen Parktag nicht im Park einsetzbar (kein Fegen, keine Show, kein Namensschild), der Name bleibt. Danach arbeitet sie besser in ihrer Rolle (Hausmeister fegt effektiver, Künstler und Maskottchen heben die Zufriedenheit etwas stärker). Höchstens zwei Schulungen.",
      "Entlassen geht nur noch über die Liste und fragt kurz nach (nicht mehr als namenloses Entlassen in der Bauleisten-Zeile). Die Person und ihr Unterhalt sind danach weg; wer neu eingestellt wird, kann einen neuen Namen bekommen. Wünsche und Lob kommen aus dem Parkzustand (Lohn, Arbeit, Müll, Gäste, Schulung), nicht als reiner Flavourspruch. „Zeigen“ fliegt optional zur Figur. Stadt, Fahrphysik und der übrige Look sind unverändert.",
    ],
  },


  {
    version: "0.65",
    at: "3. Dez 2026, 13:26 Uhr",
    title: "Namensschilder fürs Personal im Erlebnispark",
    items: [
      "Über jedem Hausmeister, Straßenkünstler und Maskottchen hängt ein kleines Namensschild im Konzeptzeichnungs-Look, von außen in der normalen Parkansicht (Iso und Orbit) lesbar. Das Format ist „Rolle Vorname“, zum Beispiel „Hausmeister Rudi“ und „Hausmeister Bernd“. So unterscheidet man sie von den Besuchern, ohne eine Figur anklicken zu müssen.",
      "Die Vornamen stehen im gemeinsamen Parkzustand: Die Simulation (im Koop der Server) vergibt sie beim Einstellen, sie bleiben im Spielstand, und alle sehen dieselben Namen. Die Vornamen sind deutsch und in der ganzen Belegschaft eindeutig.",
      "Alte Spielstände ohne Namen bekommen beim Laden stabile Namen (zwei bisher namenlose Hausmeister werden zu Rudi und Bernd) und würfeln sie nicht jeden Takt neu. Wer jemanden entlässt und neu einstellt, kann einen neuen Namen bekommen.",
      "Zu Fuß bleiben die Schilder sichtbar, aber klein, damit sie die Sicht nicht zupflastern. Besucher bekommen keine Namensschilder. Stadt, Fahrphysik und der übrige Look sind unverändert. Die Einstellung im Reiter „Personal“ bleibt vorerst wie sie ist (sofort einstellen).",
      "Die Schilder liegen immer vor Dächern, Gehegen, Ständen und Figuren. Würde ein Schild in die Kopf- oder Bauleiste oder über den Bildrand ragen, rutscht es in den sichtbaren Parkbereich, der Text bleibt vollständig lesbar.",
    ],
  },

  {
    version: "0.64",
    at: "3. Dez 2026, 12:41 Uhr",
    title: "Zu Fuß im Park: nur auf Wegen, Einsteigen ohne Ruckeln",
    items: [
      "Im Erlebnispark läuft Zu Fuß nur noch auf Wegen (einschließlich Warteschlangen, die als Weg zählen) und durch das Tor. Wiese und Blumenbeete sind nicht mehr begehbar. An Wegrändern gleitet man entlang, statt auf die Wiese zu treten.",
      "Der Start liegt immer auf einem Weg. Stehst du beim Betreten von Zu Fuß nicht auf einem Weg, setzt dich das Spiel auf den nächsten Weg, nicht aufs Gras.",
      "Die Stadt bleibt unverändert: Zu Fuß dort weiter auf Straße und Gehweg wie bisher.",
      "Steigst du aus Zu Fuß in eine Achterbahn ein, endet der Gehmodus zuerst sauber (Mausfang, Blickglättung und Walk-Kamera aus). Danach greift die Sitzkamera wie beim normalen Einsteigen, ohne Ruckeln, Fliegen oder einen Kampf zweier Kameras. Das gilt auch am Handy (Steuerknüppel und Wischen, ohne Mausfang).",
      "Nach Aussteigen oder Esc bist du wieder zu Fuß auf einem Weg an der Station, in Augenhöhe, nicht neben dem Weg und nicht in der Luft. Kamera-Wechsel (C) und „Hände hoch!“ während der Fahrt sind unverändert. Die Fahrphysik bleibt unberührt.",
    ],
  },
  {
    version: "0.63",
    at: "3. Dez 2026, 11:54 Uhr",
    title: "Lackiererei, Hausmeister und Straßenkünstler",
    items: [
      "Lackiererei: Im Bahn-Panel gibt es jetzt einen Bereich zum Lackieren. Schienen, Stützen und Zug haben je zehn Farben zur Wahl, dazu ein Name, der als Schild an der Station hängt (auf beiden Seiten lesbar). Eine neue Farbe kostet 60 €, Umbenennen ist kostenlos. Die Farben stehen im Parkzustand, im Koop sehen alle dasselbe.",
      "Wagenzahl: zwischen 2 und 5 Wagen pro Zug (bisher fest 4). Jeder Wagen mehr kostet 350 € und rund 22 € Unterhalt pro Tag (ein Wagen weniger spart ihn), jeder Wagen trägt 4 Fahrgäste, die Bahn schafft also entsprechend mehr oder weniger Leute pro Fahrt. Die Fahrphysik und die Strecke bleiben gleich, nur die Zuglänge ändert sich. Mehr als 5 Wagen passen nicht in die Station, deshalb gibt es sie nicht.",
      "Alte Bahnen bleiben, wie sie waren: ohne Lackierung gelten die bisherigen Farben und 4 Wagen, im Spielstand wird dafür nichts Neues gespeichert. Sterne und „Hände hoch!“ laufen unverändert weiter.",
      "Müll: Wenn für die Besucher zu wenige Mülleimer da sind, liegt Abfall (Papier, Becher, Knäuel) sichtbar auf den Wegen. Die Menge rechnet die Simulation, im Koop der Server. Viel Müll senkt die Zufriedenheit (bis zu 12 Punkte, wenn die Wege voll sind). Beim Laden eines alten Spielstands liegt noch kein Müll, er entsteht erst im laufenden Park.",
      "Hausmeister: Im neuen Reiter „Personal“ lassen sich bis zu 6 Hausmeister einstellen (700 € Einstellung, 150 € Unterhalt pro Tag und Kopf). Sie laufen zum schmutzigsten Weg und fegen, jeder Hausmeister räumt pro Parktakt ein Stück weg. Entlassen geht im selben Reiter.",
      "Sterne-Sauberkeit: Der Teilwert Sauberkeit nutzt weiter Mülleimer und Toiletten. Neu zählt jeder Hausmeister wie zwei Mülleimer, und sichtbarer Müll nimmt bis zur Hälfte des Werts weg. Ein Park ohne Müll (jeder bestehende beim Laden) bleibt unverändert. Ein Park mit vielen Besuchern und zu wenigen Eimern kann dagegen jetzt Sauberkeit und damit Sterne verlieren, bis er Eimer baut oder Hausmeister einstellt. Das ist gewollt, aber der Wert fällt nur langsam, weil der Müll erst entsteht.",
      "Straßenkünstler (500 €, 120 € pro Tag) und Maskottchen (900 €, 180 € pro Tag) werden im Reiter „Personal“ ausgewählt und auf einen Weg oder ein Warteschlangenfeld gesetzt. Sie spielen und tanzen dort. Im Umkreis von 4 Feldern lindern sie den Ärger über lange Schlangen (halbe Wartestrafe) und heben die Zufriedenheit (Künstler +1,5, Maskottchen +2,5, insgesamt höchstens +6). Bis zu 8 Figuren, Entlassen mit dem Abriss-Werkzeug.",
      "Zu Fuß sind die Figuren fest wie Stände und Bänke: man kann nicht durch sie hindurchlaufen. Neue Rückmeldungen im Feedback: Müll (Klage, Wunsch nach Hausmeister, Lob) und Künstler (Lob). Alle neuen Befehle prüft die Simulation selbst, auch im Koop, und alte Spielstände laden unverändert.",
    ],
  },
  {
    version: "0.62",
    at: "3. Dez 2026, 11:07 Uhr",
    title: "Park-Sterne, Ziele und „Hände hoch!“",
    items: [
      "Der Erlebnispark hat jetzt eine Sternewertung (halbe Sterne bis 5). Sie setzt sich aus Zufriedenheit (35 %), Tierwohl (30 %), Bahnen (20 %) und Sauberkeit (15 %) zusammen und kommt aus dem gemeinsamen Parkzustand. Ohne offene Bahnen sind höchstens 4,5 Sterne möglich.",
      "Sauberkeit gibt es noch nicht als Müll im Park. Sie wird aus der Zahl der Mülleimer und Toiletten im Verhältnis zu den Besuchern berechnet (ein Mülleimer pro 25, eine Toilette pro 60 Besucher). Ein ruhiger Park braucht keine.",
      "Neuer Sterne-Knopf in der Kopfleiste öffnet die Parkwertung: die vier Teilwerte als Balken, was am meisten fehlt, und fünf Ziele mit Fortschritt und Prämie: Erster Stern (2.000 €), Volles Haus mit 50 Besuchern gleichzeitig (4.000 €), Nervenkitzel mit einer offenen Bahn ab Aufregung 5 (5.000 €), Artenvielfalt mit vier sichtbaren Arten (5.000 €) und Vier Sterne (12.000 €).",
      "Die Prämien zahlt die Simulation selbst aus (im Koop der Server), jede nur einmal, in die Stadtkasse. Im Park erscheint dazu die Meldung „Ziel erreicht“. Wer gerade nicht im Park ist, sieht nur den Haken im Fenster, keine Meldung. Alte Spielstände laden unverändert, bereits erfüllte Ziele werden beim nächsten Parktakt nachgezahlt.",
      "Neu beim Mitfahren in der Kamera „Im Sitz“: „Hände hoch!“. An jeder Abfahrt und jedem Looping leuchtet ein Zeitfenster in der Anzeige oben. Leertaste oder der große Knopf links unten (am Handy tippen) hebt die Hände. Im goldenen Bereich gibt es Perfekt (100 Punkte), sonst Gut (50), ungenutzt zählt es als verpasst.",
      "Gewertet wird eine ganze Runde ab Einsteigen. Die fünf besten Runden jeder Bahn stehen in einer Bestenliste (auch über „Rekord“ abrufbar), die nur auf diesem Gerät liegt. Wer die Kamera wechselt, ist für diese Runde draußen. In den anderen Kameras, beim Aussteigen und mit Esc ändert sich nichts. Das Spiel ist rein lokal, die Fahrphysik und der Spielstand bleiben unberührt.",
    ],
  },
  {
    version: "0.61",
    at: "3. Dez 2026, 06:57 Uhr",
    title: "Mitfahren: mehrere Kameras",
    items: [
      "Beim Mitfahren auf einer Achterbahn gibt es jetzt fünf Kameras zum Durchschalten: Im Sitz (wie bisher), Verfolgung (hinter und leicht über dem Zug), Seitenansicht (neben dem Zug), Übersicht (Hubschrauber über der ganzen Bahn) und Streckenrand (feste Kamera an der Strecke, der Zug fährt vorbei).",
      "Wechseln mit dem großen Knopf „Kamera“ unten (am Handy auch im Querformat gut erreichbar) oder mit der Taste C. Der Name der aktuellen Kamera steht im Knopf. Jede Fahrt beginnt im Sitz.",
      "Die Wechsel sind weich. Verfolgung, Seite und Übersicht halten Abstand zu Schienen, Stützen und Boden, auch beim Looping-Blitz. Die Streckenrand-Kamera wird übersprungen, wenn die Bahn keinen freien Platz dafür lässt. Die Fahrphysik ist unverändert.",
      "Beim Aussteigen (Knopf oder Esc) kommt die vorherige Parkkamera zurück. Die Kamera ist lokal: im Koop sieht jeder seine eigene.",
    ],
  },
  {
    version: "0.60",
    at: "3. Dez 2026, 06:26 Uhr",
    title: "Zu Fuß: Ego-Ansicht und Hinweistafel",
    items: [
      "Neuer Knopf „Zu Fuß“ in der Stadt und im Erlebnispark: Du gehst als Person mit Augenhöhe durch die Welt. Am PC mit W, A, S, D (oder Pfeilen) und Maus-Blick (Mauszeiger wird gefangen, Umschalt = rennen), am Handy mit einem Steuerknüppel unten links und Wischen zum Umschauen.",
      "Kollision: Häuser, Dienstgebäude, Bäume, Wasser und Kartenrand halten dich auf (Brücken kannst du gehen). Im Park sind Gehege, Stände, Bänke, Bäume, Bahnstrecken am Boden und Stützen im Weg; Wege, Wiese und Blumenbeete sind begehbar. Du gleitest an Wänden entlang und folgst der Geländehöhe.",
      "Im Park tippst du beim Gehen auf ein Gehege, ein Tier, einen Stand, den Eingang oder eine Bahn, dann öffnet sich das Panel. Mit Esc oder dem Knopf „Beenden“ kommst du zur vorherigen Kamera zurück. Die Oberfläche ist beim Gehen auf den Beenden-Knopf reduziert; Panels, Tafel und Hinweise bleiben sichtbar.",
      "Nacht ist in der Stadt nur leicht dunkler, der Konzeptzeichnungs-Look bleibt (der Park hat konstantes Licht). Es werden dieselben Modelle gezeichnet: im Test lagen die Draw-Calls zu Fuß auf dem Niveau der normalen Ansicht (Stadt 72 zu 71, Park 30 zu 30).",
      "Neue 3D-Hinweistafel aus Holz mit bunten Zetteln im Park neben dem Eingang. Ein Klick (oder Tippen, auch beim Gehen) öffnet die Feedback-Tafel; der Knopf in der Leiste bleibt.",
      "Kommentare zu Toiletten zeigen jetzt auf eine echte Toilette. Gibt es eine, zu der kein Weg führt, steht der Wunsch „Weg zu den Toiletten“ und „Zeigen“ geht zu ihr; nur ohne jede Toilette zeigt er auf den Eingang. Der Knopf heißt dann „Zeigen: Toilette“.",
      "Stadthäuser haben jetzt Fassaden: Fenster auf allen vier Seiten, Haustür, Dachüberstand und Farbvarianten bei Wohnhäusern. Dieselben Modelle gelten für Übersicht und Ego-Ansicht, es gibt keinen zweiten Satz Gebäude. Wohnhäuser drehen sich zur Straße.",
      "Bäume, Büsche und Steine sitzen jetzt exakt auf dem Gelände (vorher mit der Zellhöhe statt der Geländehöhe gesetzt, daher schwebend oder versunken an Hängen). Wolken sind beim Gehen höher und breiter, Hilfe-Symbole, Besucher-Smileys, Freileitungen, Rohre und Gedankenblasen sind ausgeblendet, Autos in unmittelbarer Nähe auch.",
      "Der Start in der Stadt liegt auf einer Straße zwischen Häusern. Wird unter dir gebaut, setzt dich das Spiel auf die nächste freie Stelle.",
      "Das Feld der Hinweistafel im Park ist reserviert: darauf kann nichts gebaut werden und Abriss entfernt sie nicht. Beim Gehen ist die untere Leiste ausgeblendet.",
    ],
  },
  {
    version: "0.59",
    at: "3. Dez 2026, 04:45 Uhr",
    title: "Feedback-Tafel im Erlebnispark",
    items: [
      "Neuer Knopf „Feedback“ in der Leiste des Erlebnisparks: eine Tafel, auf der Besucher kommentieren. Jeder Kommentar hat einen Besuchernamen, ein gezeichnetes Symbol und einen kurzen deutschen Satz.",
      "Die Kommentare kommen aus dem echten Park: Eintritts-, Stand- und Fahrpreise, Wartezeiten und Schlangen, Bewertung und Übelkeit der Bahnen, Gehege (Futter, Wasser, Laune, Platz, leer, ohne Weg), Toiletten, Bänke, Mülleimer, Grün, Gedränge und die Gesamtzufriedenheit. Baust du eine Toilette oder senkst einen Preis, ändert sich die Tafel mit.",
      "Drei Kategorien: Lob, Beschwerde und Wunsch, als Filter oben. Die „Top-Themen“ zeigen, wie viele Besucher ein Thema nennen.",
      "„Zeigen“ fliegt zum Thema: Bahn, Stand und Gehege öffnen ihr Panel, andere Orte (Toiletten, Eingang) bekommen einen Ring im Park.",
      "Am Handy ist die Tafel ein Fenster unten: Filter, Themen und Kommentare sind komplett sichtbar, die Liste scrollt, nichts wird abgeschnitten.",
      "Koop und Spielstand: die Tafel wird nur aus dem gemeinsamen Parkzustand berechnet (ohne Zufall und Uhr), beide Spieler sehen dieselben Kommentare. Es wird nichts Neues gespeichert, alte Spielstände laufen unverändert.",
    ],
  },
  {
    version: "0.58",
    at: "3. Dez 2026, 04:29 Uhr",
    title: "Strecken bauen wie in RCT",
    items: [
      "Der Streckeneditor zeigt am Streckenende einen 3D-Geist des nächsten Teils (Schienen, Schwellen, Stützen), grün wenn es passt, rot wenn nicht. Der Grund steht in einem kurzen deutschen Satz im Hinweis und im Panel: Gehege, Stand oder Baum im Weg, über einem Weg zu niedrig, Parkrand, zu hoch, Strecke kreuzt sich, zu steil, zu wenig Schwung.",
      "Neue Teile: Hügel hoch und Steil hoch (ohne Kette), Sanft runter und Sturzflug, dazu Kurven mit Schräglage (weniger Seitenkraft). Die Höhe des Streckenendes steht als Stufenanzeige im Panel.",
      "Schwung wie bei RCT: ein Hügel ohne Kette klappt nur, wenn der Zug von der Abfahrt davor genug Tempo hat. Ein Kettenlift ist nur dort erlaubt, wo er gebraucht wird (nicht, wenn der Zug noch viel Schwung hat). Nach einer steilen Abfahrt braucht es erst ein ebenes Tal. Der Server prüft dieselben Regeln.",
      "Setzen: Teil wählen, dann „Bauen“, Enter oder Klick auf den Geist. Am Handy über die Teile-Knöpfe (alle sichtbar, ohne Abschneiden) und „Bauen“; Grund und Knöpfe bleiben unten fest im Bild. Rückgängig auch mit Rück-Taste.",
      "Automatisch schließen nimmt Kettenlifte nur noch, wo ein Hügel ohne Kette nicht reichen würde.",
      "Die Vorlagen-Geister (0.57) sind jetzt ebenfalls 3D-Strecken. Am Handy ist der Vorlagen-Hinweis kurz und verdeckt den Park nicht mehr.",
      "Spielstände bleiben kompatibel: alte Strecken laden unverändert, die neuen Teile sind normale Streckenteile.",
    ],
  },
  {
    version: "0.57",
    at: "3. Dez 2026, 03:43 Uhr",
    title: "Fertige Achterbahnen",
    items: [
      "Fünf fertige Achterbahnen zum Auswählen im Tab „Achterbahn“: Familienflitzer, Wilde Maus, Panorama-Tour, Bergbahn und Looping-Blitz. Jede Karte zeigt eine gezeichnete Vorschau der Strecke, den Preis und die Werte Aufregung, Intensität und Übelkeit.",
      "Ein Klick setzt die ganze Bahn: Station, komplette Strecke und Warteschlange. Vorher zeigt ein Geist die ganze Strecke im Park, grün wenn alles passt, rot wenn etwas im Weg ist (Gehege, Wege unter niedriger Strecke, Stände, Bäume, andere Bahnen, Parkrand). R oder der Drehen-Knopf dreht die Bahn; passt sie so nicht, nimmt das Spiel automatisch die nächste Richtung, die passt.",
      "Die Werte sind schon beim Setzen bekannt, die Bahn kann ohne Testfahrt geöffnet werden. Preis = Station + Strecke (2.940 bis 4.000 €), die Warteschlange kostet wie sonst extra. Name, Ticketpreis und Strecke lassen sich danach im Panel und im Editor wie bei jeder anderen Bahn ändern.",
      "Spielstände bleiben kompatibel: eine Vorlagen-Bahn wird als normale Achterbahn gespeichert. Im Koop prüft der Server die ganze Bahn und beide Spieler sehen dieselbe Strecke.",
    ],
  },
  {
    version: "0.56",
    at: "3. Dez 2026, 03:33 Uhr",
    title: "Der große Erlebnispark",
    items: [
      "Der Erlebnispark ist jetzt ein richtiger Freizeitpark auf 3×3 Feldern: Eingangstor mit großem Schild „Erlebnis Park“ an der Straßenseite, Riesenrad, Achterbahn mit Lifthügel, Zug und Looping, bunte Zirkuszelte, Kartenhäuschen, Brunnen, Wege, Bäume und kleine Besucher.",
      "Setzen: auf die Mitte der 3×3 Fläche klicken, die Vorschau zeigt alle neun Felder. Die Fläche muss frei sein und mit einer Seite an einer Straße liegen. Abreißen entfernt immer den ganzen Park, die Rückzahlung gibt es einmal.",
      "Neuer Preis passend zur Größe: 12.000 € (vorher 4.500 €), Unterhalt 12 € (vorher 6 €).",
      "Nachts leuchten Laternen, Lichterketten, das Riesenrad und die Zeltöffnungen warm (leuchtende Materialien, keine zusätzlichen Lichtquellen). Das Modell ist ein einziges Mesh.",
      "Alte Spielstände: ein Ein-Feld-Park wächst beim Laden automatisch zum großen Park, wenn rund um ihn 3×3 Felder frei sind (nichts wird abgerissen oder verschoben). Ist kein Platz, bleibt er klein, mit einem Hinweis am Tor.",
      "Tier-Klicks im Park sind robuster; der Playtest wiederholt den Klick, falls das Tier gerade weitergelaufen ist.",
    ],
  },
  {
    version: "0.55",
    at: "3. Dez 2026, 01:28 Uhr",
    title: "Neues Gehege-Panel",
    items: [
      "Das Gehege-Panel hat Tabs im Stil von Zoo Tycoon: Übersicht, Tiere, Bauen und Pflege. Die Übersicht zeigt Kennzahlen, eine kompakte Icon-Leiste (Bauen, Tiere aufnehmen, Auffüllen, Pfleger) und die Bewohner als kleine Porträts.",
      "Tiere: Liste mit gezeichneten Porträts (Hintergrund je Gehegetyp), Gesundheit, Glück, Vertrauen und Hinweisen wie krank oder scheu. Pflege: Futter- und Wasserstand, Auffüllen, Pfleger und alle Tiere, die Zuwendung brauchen.",
      "Die restlichen Emoji im Gehege-Panel, in der Tierkarte, im Tier-Shop, in den Pflege-Knöpfen und im Bau-Modus sind durch gezeichnete Symbole ersetzt.",
      "Gedankenblasen und Tiersymbole der Besucher sind deutlich größer, das Mitfahr-HUD zeigt wieder ein Achterbahn-Symbol vor dem Namen.",
      "Funktioniert auch am Handy (kompakte Tab-Leiste im Bottom-Sheet) und in allen drei Grafikstilen.",
    ],
  },
  {
    version: "0.54",
    at: "3. Dez 2026, 01:17 Uhr",
    title: "Erlebnispark und gezeichnete Symbole",
    items: [
      "Der Tierpark heißt jetzt überall „Erlebnispark“ (Baumenü, Eingang, Panels, Meldungen). Alte Spielstände laden unverändert.",
      "Statt Emoji gibt es gezeichnete Symbole im Stil von RollerCoaster Tycoon: Gedankenblasen der Besucher (glücklich, begeistert, übel, Herz, „Zu teuer“ mit Münze) und kleine Tiergesichter für alle 18 Arten, dazu die Park-Bauleiste, Statistik, Panels und Kopfzeile.",
      "Warteschlangen sehen mehr nach RCT aus: Geländer mit gelbem Handlauf auf beiden Seiten, die Besucher stehen dichter hintereinander.",
      "Handy: Das Eintritts-Panel ist kompakter und wird unten nicht mehr abgeschnitten.",
    ],
  },
  {
    version: "0.53",
    at: "3. Dez 2026, 01:01 Uhr",
    title: "Warteschlangen, breite Wege und Eintrittspreis",
    items: [
      "Achterbahn-Stationen bekommen automatisch eine Warteschlange: ein eingezäunter Sandweg vom nächsten Besucherweg zur Station. Besucher stellen sich an, rücken auf, steigen sichtbar in die Wagen (sitzende Figuren) und steigen nach der Fahrt wieder aus. Im Panel stehen Wartende und Wartezeit; „Neu anlegen“ berechnet die Schlange neu, „Entfernen“ nimmt sie weg. Hohe Strecke darf über der Schlange verlaufen.",
      "Auch an Ständen bilden sich kleine Schlangen. Lange Wartezeiten drücken die Laune im Park ein wenig, wer zu lange anstehen müsste, fährt seltener mit.",
      "Neues Wegwerkzeug „↔️ Breiter Weg“: zieht Wege zwei Felder breit. Besucher nutzen die ganze Breite und verteilen sich auf beide Spuren. Alte Spielstände laden unverändert.",
      "Eintrittspreis: Ein Klick aufs Eingangstor öffnet ein Panel mit −/+, Schieberegler, Fair-Preis-Hinweis, Besucherstimmung, Nachfrage und Einnahmen pro Tag. Der faire Preis hängt von Gehegen, Tieren und Achterbahnen ab. Zu teuer: weniger Besucher und „Zu teuer“-Blasen am Tor; fair oder günstig: mehr Besucher.",
      "Fix: Die Park-Bauleiste springt beim Werkzeug-Wählen nicht mehr an den Anfang zurück, die Scroll-Position bleibt erhalten.",
      "Im Koop läuft alles über Server-Befehle (Schlange, Eintritt) und wird geprüft. Pixel-Art, Comic und Handy werden unterstützt; die Schlange braucht nur wenige zusätzliche Draw Calls.",
    ],
  },
  {
    version: "0.52",
    at: "20. Nov 2026, 03:13 Uhr",
    title: "Achterbahnen und einstellbare Preise",
    items: [
      "Neu im Tierpark-Baumenü: „🎢 Achterbahn“. Station neben einen Weg setzen (R dreht), dann Stück für Stück bauen: Gerade, Kurve links/rechts, Steigung mit Kettenlift, Abfahrt und Looping – mit grün/roter Vorschau, „Rückgängig“ und „🔁 Schließen“, das den Kurs automatisch zur Station zurückführt. Hohe Strecken dürfen über Wege führen.",
      "Jede Bahn hat Schienen, Schwellen, Stützen und einen Zug, der mit Schwerkraft und Kettenlift fährt. Wie in RollerCoaster Tycoon gibt es Bewertungen für Aufregung, Intensität und Übelkeit – aus Höhe, Gefällen, Loopings, Kurven, Tempo und schöner Umgebung (Gehege, Bäume, Blumen).",
      "Zustände Geschlossen, Testfahrt und Geöffnet: Die Testfahrt prüft, ob der Zug die Runde schafft, und schaltet die Bewertung frei. Geöffnet laufen Besucher zur Station, zahlen, fahren mit und zeigen ihre Laune (🤩 😀 🤢 oder „Zu teuer“). Das Panel zeigt Bewertung, Ticketpreis, Fahrgäste und Einnahmen.",
      "„🎥 Mitfahren“: Ego-Kamera im vorderen Wagen, auch durch den Looping, mit Name, km/h und „Aussteigen“ (oder Esc).",
      "Preise einstellen: Ein Klick auf Essensstand, Getränkestand oder Souvenirshop öffnet ein kleines Panel mit Kosten, Preis (−/+ oder Schieberegler), Verkäufen und Umsatz pro Tag und der Meinung der Besucher. Teurer heißt weniger Käufer und sinkende Zufriedenheit, günstig freut die Gäste. Achterbahn-Tickets funktionieren genauso.",
      "Im Koop prüft der Server jedes Bauteil, jeden Zustandswechsel und jeden Preis. Alte Spielstände laden ohne Änderung. Pixel-Art, Comic und Handy werden unterstützt; eine Achterbahn kostet nur wenige zusätzliche Draw Calls.",
    ],
  },
  {
    version: "0.51",
    at: "20. Nov 2026, 01:58 Uhr",
    title: "Gehege-Bau-Modus direkt im Tierpark",
    items: [
      "Die eigene Gehege-Innenansicht ist weg: Alles passiert jetzt im Tierpark selbst. Ein Klick aufs Gehege lässt die Kamera sanft heranfahren und öffnet das Gehege-Panel; ein Klick auf ein Tier öffnet seine Karte.",
      "Neu im Panel: „🔨 Bauen“. Im Bau-Modus wird der übrige Park leicht abgedunkelt, über dem Gehege liegt ein Raster. Näpfe, Tröge, Spielzeug, Felsen, Unterstände und neu Bäume, Heu und Teiche (2 × 2 Felder) setzt du direkt aufs Gehege – mit Vorschau (grün passt, rot belegt), Drehen per R oder ⟳ und „Entfernen“. Esc oder „✓ Fertig“ beendet den Bau-Modus.",
      "Gehege sehen im Park jetzt so aus wie früher nur innen: bemalter Boden je Gehegetyp, wiegendes Gras, Büsche, Blumen, Steine, Teiche mit Wellen, Eisschollen, Heuballen. Die Einrichtung ist auch aus der Parkübersicht zu sehen.",
      "Streicheln, Spielen, Füttern und Tierarzt zeigen Herzen und Sterne direkt am Tier im Park; das gewählte Tier bleibt stehen und bekommt einen Ring. Namensschilder, Umbenennen, Gene, Stammbaum, Zucht, Tierkauf mit Herkunft und der Pfleger (läuft jetzt sichtbar im Gehege herum) funktionieren wie gewohnt.",
      "Bestehende Spielstände übernehmen ihre Einrichtung 1:1 ins Parkgehege. Im Koop prüft weiter der Server jede Platzierung. Das ganze Gehege-Dekor samt Möbeln braucht nur wenige Draw Calls, und es gibt kein zweites WebGL-Canvas mehr.",
    ],
  },
  {
    version: "0.50",
    at: "20. Nov 2026, 01:12 Uhr",
    title: "Grafikstile: Pixel-Art und Comic",
    items: [
      "Neu in Nachfrage & Einstellungen: „Stil“. Standard ist der bisherige Look, dazu kommen Pixel-Art und Comic. Die Wahl wird gespeichert und gilt in der Stadt, im Tierpark und in der Gehege-Innenansicht.",
      "Pixel-Art: Die Low-Poly-Modelle bleiben 3D, werden aber als klare Pixelgrafik gezeichnet – große, scharfe Pixel ohne Unschärfe, eine handverlesene warme Palette (Orange, tiefes Petrol, violette Schatten), feine dunkle Pixel-Konturen, Dunst in der Ferne in der Farbe des Himmels und warmes Sonnenlicht an Kanten. Sanftes Dithering nur in Himmel und Dunst. Die Kamera rastet beim Schieben auf das Pixelraster ein, damit nichts flimmert.",
      "Comic: Cel-Shading mit harten Lichtstufen, dicke schwarze Tusche-Konturen (an Silhouetten kräftiger), etwas mehr Farbe und leichte Schraffur in den Schatten.",
      "Tag, Dämmerung und Nacht funktionieren in allen Stilen. Die Bedienoberfläche bleibt immer gestochen scharf.",
      "Auf „Niedrig“ werden die Pixel etwas größer und Comic lässt Schraffur und feine Linien weg, damit schwache Handys flüssig bleiben.",
    ],
  },
  {
    version: "0.49",
    at: "20. Nov 2026, 00:25 Uhr",
    title: "Fix: Gehege-Innenansicht lässt sich wieder verlassen",
    items: [
      "Fix: Gehege-Innenansicht lässt sich wieder verlassen. Der Tierpark gab beim Verlassen seine 3D-Ansicht nicht frei; nach ein paar Besuchen konnte die Innenansicht nicht mehr starten und blieb als leere Fläche ohne funktionierenden Zurück-Knopf stehen.",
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
      "Neu in der Kategorie Zoo: der Tierpark. Ein Eingangstor mit Zaun an der Straße, einmal pro Stadt. Antippen und „Tierpark betreten“ öffnet ein eigenes Park-Level mit 40 × 40 Feldern.",
      "Im Park baust du wie in Zoo Tycoon: Gehege nebeneinander, Wege zum Ziehen, Essens- und Getränkestand, Souvenirshop, Toiletten, Bänke, Mülleimer, Bäume und Blumen. Den Eingang kannst du an den Rand verlegen.",
      "Bewohner aus der Stadt kommen zu Besuch: Sie laufen nur auf Wegen, bleiben an den Gehegen stehen (Gedankenblasen und Herzen), kaufen an den Ständen (+€ schwebt hoch), setzen sich auf Bänke und gehen wieder.",
      "Wie viele kommen, hängt von der Einwohnerzahl und davon ab, wie schön der Park ist. Eintritt und Verkäufe gehen in die Stadtkasse. Die Statistik zeigt Besucher, Zufriedenheit und Einnahmen pro Tag, mit Tipps, was fehlt.",
      "Gehege, Innenansicht, Tierhandlung, Streicheln, Umbenennen, Gene, Stammbaum und Zucht funktionieren wie bisher, jetzt direkt aus dem Park heraus.",
      "Alte Spielstände ziehen automatisch um: Gehege aus der Stadt wandern samt Tieren und Einrichtung in einen Tierpark an der Stelle des ersten Geheges. Im Koop baut ihr den Park gemeinsam.",
    ],
  },
  {
    version: "0.47",
    at: "19. Nov 2026, 21:05 Uhr",
    title: "Zoo mit Tiergehegen",
    items: [
      "Neue Baukategorie Zoo: fünf Gehege (Savanne, Wald, Wasser, Polar, Streichelzoo). Die Tiere laufen darin herum, Besucher schauen zu und ein Safari-Jeep fährt Runden.",
      "Tierhandlung mit 17 Arten aus vier Herkünften: Zirkus-Rettung, schlechte Haltung, Züchter und Auswilderungsprogramm. Jedes Tier hat einen deutschen Namen und seine eigene Geschichte. Umbenennen geht, auch im Koop.",
      "Raubtiere wie Löwe, Bär, Wolf und Eisbär leben nur mit Artgenossen; der Shop zeigt, was nicht zusammenpasst.",
      "Innenansicht jedes Geheges: streicheln, spielen und füttern mit Herzen, Näpfe und Spielzeug platzieren, ein Pfleger füllt nach. Mit „Zur Stadt“ geht es zurück.",
      "Nachwuchs mit Familiennamen, Stammbaum und vererbten, sichtbaren Genen. Dazu Eintritt, laufende Kosten und neue Erfolge.",
      "Schönere Gehege: Boden je Lebensraum, wehende Gräser, Büsche, Blumen, Steine, Wasser mit Ufer und Eisschollen, warmes Licht mit weichen Schatten, Holzzäune. Gras auch draußen in der Stadtansicht.",
      "Runde, niedliche Low-Poly-Tiere. Dächer von Haus, Rathaus und Hafen sitzen jetzt richtig, und Bäume direkt vor der nahen Kamera blenden aus.",
    ],
  },
  {
    version: "0.46",
    at: "19. Nov 2026, 19:31 Uhr",
    title: "Schlankes Baumenü, näher ranzoomen",
    items: [
      "Baumenü viel flacher: Icon-Leiste und eine Reihe kleiner Kacheln, Beschreibung im Tooltip. Beim Platzieren klappt die Auswahl weg, nur ein kleiner Chip mit Gebäude und Preis bleibt.",
      "Obere Leiste schlanker und eleganter, auf dem Handy überlagert sich nichts mehr.",
      "Viel näher zoomen, bis auf Straßenhöhe; nah dran kippt die Kamera in die Seitenansicht.",
      "Nacht und Meer auf Handys und der Grafikstufe Schonend nicht mehr zu dunkel. Bei Regen verschwinden Sterne und Mond.",
      "Neuigkeiten zeigen jetzt Datum und Uhrzeit.",
    ],
  },
  {
    version: "0.45",
    at: "19. Nov 2026, 16:27 Uhr",
    title: "Neues Baumenü, hellere Nacht, Auftragstafel",
    items: [
      "Baumenü mit Icon-Leiste unten: Straßen, Wohnen, Arbeit, Versorgung, Handel, Öffentlich, Wahrzeichen, Werkzeuge. Kacheln mit Preis und Tastenkürzel, Tooltip zeigt, was ein Gebäude braucht; gesperrte Gebäude sagen, warum.",
      "Schnellknöpfe für Strom- und Wasserleitungen, Abriss, Verschieben und Drehen direkt neben den Kategorien. Auf dem Handy öffnet sich das Menü als Leiste von unten.",
      "Nacht nur noch leicht dunkler: warmes Blau-Violett, leuchtende Fenster, weiche Übergänge am Abend und Morgen.",
      "Mehr Leben: Anwohner vor den Häusern, Parkbesucher, Schlange am Riesenrad, Rauch aus Schornsteinen, Vogelschwärme, Möwen am Hafen und mehr Verkehr, je größer die Stadt wird.",
      "Neue Auftragstafel (Taste J): ab 24 Einwohnern drei Lieferaufträge für Nahrung, Waren oder Fisch, mit Zeitlimit und +30 % Express-Bonus. Abliefern mit Stempel und Münzregen.",
    ],
  },
  {
    version: "0.44",
    at: "18. Nov 2026, 01:39 Uhr",
    title: "Musik, Stadtleben und mehr Tempo",
    items: [
      "Dynamische Musik, die sich mit der Tageszeit ändert, dazu Stadtgeräusche je nach Kamera: Verkehr, Vögel, Grillen, Brandung, Möwen, Schiffshorn und Flugzeuge.",
      "Klang-Einstellungen: Musik, Stadtgeräusche und UI-Sounds einzeln an/aus und regelbar. Der Lautsprecher oben schaltet alles sofort stumm.",
      "Stadtränge vom Außenposten bis zur Metropole, Wahrzeichen (Riesenrad, Rathaus, Fernsehturm), Ereignisse mit Entscheidungen, Tagesaufgabe, 18 Erfolge, Glücksbonus und Bürger-Feed — alles hinter dem Pokal-Knopf.",
      "Deutlich weniger Rechenzeit pro Bild und ein viel kleinerer Download. Der Ton lädt erst nach dem ersten Klick.",
    ],
  },
  {
    version: "0.43",
    at: "17. Nov 2026, 12:08 Uhr",
    title: "Hafen am Ufer, Leitungen klarer",
    items: [
      "Hafen steht auf dem Küstenfeld direkt am Meer — ohne Straße. Klick ins Wasser setzt ihn aufs Ufer, der Steg ragt hinaus. Rot: „Hafen muss direkt am Wasser stehen.“",
      "Alte Speicherstände ohne Meer bekommen eine Küste am Kartenrand.",
      "Strom- und Wasserleitungen: L-förmig ziehen, Kosten am Zeiger, bestehende Leitungen gelten als Anschluss (grün). Rechte Maustaste entfernt nur die Leitung, nicht die Straße. Hinweise unten laufen um, nicht mit … ab.",
      "Versorgt ist ein Gebäude, wenn Leitung, Rohr oder Werk im Umkreis von einem Feld liegt (oder in derselben Häuserzeile). Overlay bei Leitungs-Werkzeug: gelbes Stromnetz, blaues Wassernetz, rotes Blitz-Icon / graues Tropfen-Icon an unversorgten Häusern. HUD zeigt Verbrauch/Kapazität sobald ein Werk steht.",
    ],
  },
  {
    version: "0.42",
    at: "17. Nov 2026, 02:08 Uhr",
    title: "Hafen, Meer und Handel im Feinschliff",
    items: [
      "Hafen mit Kai, Pier, Kran (bewegt Container), Lager, Leuchtturm und bunten Containern. Schiffe haben Rumpf, Kajüte und Kielwasser, legen am Pier an und bleiben auf dem Wasser.",
      "Flughafen mit Startbahn-Markierungen, Glas-Terminal und Tower. Flugzeuge rollen, starten und landen mit weicher Höhenkurve.",
      "Hügel und Küste: weiches Licht, Sand-Gras-Übergang, türkises Flachwasser als weicher Shader-Verlauf (keine Treppen am Ufer) und bewegte Gischt. Am Strand: gestreifte Schirme, bunte Tücher, Schwimmer und grüne Smileys.",
      "Handelspanel zeigt Route, Ware, Zeit, Plätze und Gewinn. Ankunft eines Schiffs oder Flugzeugs bringt eine kurze +€-Meldung. Touristen laufen vom Verbund zum Strand.",
      "Neue Aufträge: Hafenstadt und Logistik-Verbund. Grafikqualität Auto/Hoch/Mittel/Schonend bleibt gültig.",
    ],
  },
  {
    version: "0.41",
    at: "17. Nov 2026, 01:25 Uhr",
    title: "Hafen, Hügel und Strandglück",
    items: [
      "Neuer Hafen unter Verkehr: nur an der Meeresküste, mit Pier, Kran und Containern. Schiffe legen an und fahren aufs Meer.",
      "Hafen handelt in großen, günstigen, langsamen Ladungen. Der Flughafen bleibt schnell, teurer und mit weniger Kapazität. Zusammen in der Nähe bilden sie einen Logistik-Verbund (Touristen, bessere Preise, extra Handelsplatz).",
      "Export sättigt den Markt: Preise fallen und erholen sich mit der Zeit — kein Endlosgeld.",
      "Neue Karten haben sanfte Hügel. Gebäude und Straßen ebnen lokal ein. Am Meer liegt Sand, der weich ins Gras übergeht. Am Strand stehen nur Hafen und Wege.",
      "Häuser nah am Strand machen die Bewohner sehr glücklich. Nachmittags liegen sie am Wasser. Glückliche Leute tragen ein kleines grünes Smiley über dem Kopf.",
      "Bewohner sind stilisierte Low-Poly-Figuren (runder Kopf, Körper, Arme/Beine, bunte Kleidung). Sie laufen, sitzen oder liegen — auf Schonend als einfache Kapsel.",
    ],
  },
  {
    version: "0.40",
    at: "16. Nov 2026, 13:48 Uhr",
    title: "Stadt im Konzeptlicht",
    items: [
      "Beleuchtung, Himmel, Meer und Gelände folgen der Key-Art: warmes Sonnenlicht, weiche Schatten, klareres Blau im Wasser, helleres Gras und Sand am Ufer.",
      "Nachts bleibt die Karte nur etwas dunkler, mit warmen Fenstern, Laternen und einem blauen Himmel — nicht pechschwarz.",
      "Grafikqualität unter Nachfrage: Auto, Hoch, Mittel, Schonend. Handys und schwache Geräte gehen von allein auf Schonend, ohne die Simulation jedes Bild neu zu bauen.",
      "Neue Städte starten morgens um 07:00, mit warmem Morgenlicht wie in der Key-Art.",
    ],
  },
  {
    version: "0.39",
    at: "8. Nov 2026, 14:52 Uhr",
    title: "Aufträge im Blick & neues Baumenü",
    items: [
      "Der aktuelle Auftrag steht jetzt immer oben im Bild — mit Fortschritt, Belohnung und kurzem Hinweis beim Start. Auf dem Handy lässt er sich einklappen.",
      "Erledigte Aufträge werden groß gefeiert, inklusive Belohnung und dem nächsten Auftrag.",
      "Das Baumenü ist nach Kategorien sortiert (Gebäude, Verkehr, Versorgung, Dienste, Nahrung, Gelände) und zeigt kompakte Kacheln mit Preis. Details per Maus oder langem Tippen.",
    ],
  },
  {
    version: "0.38",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Stabiler Bau & Handy",
    items: [
      "Straßen und Zonen überschreiben keine Gebäude mehr. Laternen abreißen lässt Straße und Leitung stehen.",
      "Abriss von Gebäuden fragt nach. Voller Nahrungsspeicher blockiert Import. Kraftwerk und Wasserwerk gelten als versorgt.",
      "Koop übernimmt Biom und Wald. Seed und Kartenvorschau bleiben beim Start gleich. Handy Hoch/Quer ohne verdeckte Buttons.",
    ],
  },
  {
    version: "0.37",
    at: "4. Nov 2026, 22:12 Uhr",
    title: "Nachtlicht & Laternen",
    items: [
      "Nachts ist die Stadt dunkel — Häuser und Betriebe mit Strom leuchten selbst und ein Stück weit um sich herum.",
      "Laternen baust du unter Versorgung (auch auf Straßen und Stromleitungen). Die Leitung leitet Strom durch die Laterne weiter.",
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
      "Beim Anlegen: Biom wählen (gemäßigt, trocken, alpin, tropisch, Archipel), Seed und Slider für Meer, Seen, Flüsse und Wald.",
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
      "Limousine, Kleinwagen, Kombi und Transporter haben eigene Modelle mit Fenstern, Rädern und Lichtern statt einfacher Kisten.",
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
      "Gebäude gehen vor Autos bei der Lupe; Infofenster springt nicht mehr von allein um. Bauwerkzeuge bleiben aktiv.",
      "Verschieben endet beim Wechseln des Werkzeugs. Zoom folgt dem Mauszeiger, Level starten in der Übersicht.",
      "Straßen mit Lücke (Wasser/Rand) werden verweigert. Level 7 hat wieder einen Fluss. Häuser nur direkt an der Straße.",
      "Löschen fragt nach und räumt lokal plus Server gemeinsam ab (ohne Eigentümer-Sperre, Testphase).",
      "Escape schließt Städte und Neuigkeiten. Mobile: Bau-Menü und Chat lassen sich scrollen.",
    ],
  },
  {
    version: "0.26",
    at: "4. Nov 2026, 18:28 Uhr",
    title: "Flughafen: Strom, Wasser, Nahrung",
    items: [
      "Der Flughafen gilt als versorgt, wenn Leitungen oder Rohre ihn berühren, oder wenn Kraftwerk und Wasserwerk direkt daneben stehen.",
      "Nahrung ist ein stadtweiter Vorrat. Die Kasse oben zeigt diese Zahl. Getreide und Import erhöhen genau denselben Stand.",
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
      "Neuer Flughafen: 48.000 €, danach etwa 260 € alle 2 s. Kleiner Privatflugplatz mit an- und abfliegenden Flugzeugen. An der Lupe Import und Export.",
      "Nahrung kommt vom Bauernhof. Ohne Arbeiter wächst fast nichts. Neue Städte brauchen kaum Nahrung; ein Hof mit wenigen Arbeitern reicht am Anfang, später steigt der Bedarf mit der Einwohnerzahl.",
      "Getreide ist günstig im Import. Waren und Maschinen lassen sich teurer verkaufen, wenn Gewerbe oder Industrie stehen.",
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
      "Jede Stadt hat einen eigenen Speicherplatz. Eine neue Stadt überschreibt keine andere, auch nicht bei gleichem Namen.",
      "Nach dem Erstellen und nach dem Speichern steht die Stadt in der Liste. Nach dem Neuladen auch.",
      "Im Chat lassen sich die Nachrichten scrollen. Neue Nachrichten holen dich nach unten, wenn du schon unten warst.",
      "Wenn jemand den Tab schließt, bleibt die Koop-Stadt für die anderen offen. Später kann man denselben Raum wieder betreten.",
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
