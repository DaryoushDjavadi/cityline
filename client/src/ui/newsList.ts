/** What the "Neu im Update" card shows. */
import { newer, VERSION } from "../version.ts";

export interface News {
  version: string;
  /** client/public/news/<shot>.webp, 960 × 540, taken in the game itself. */
  shot: string;
  title: string;
  text: string;
}

/** For somebody who has never played: what the game is about, in three pictures. */
export const INTRO: readonly Pick<News, "shot" | "title" | "text">[] = [
  { shot: "start-insel", title: "Bau deine eigene Insel", text: "Straßen, Häuser, Berge, Freizeitpark: Du fängst mit einer Wiese an und machst eine Stadt daraus." },
  { shot: "start-welle", title: "Dann ab in die Welle", text: "Surf durch die Tube, fahr mit dem Snowboard vom Gipfel oder dreh mit dem Motocross eine Runde durch deine Stadt." },
  { shot: "start-freunde", title: "Hol deine Freunde dazu", text: "Einer fährt das Boot, einer macht den Backflip. Ihr spielt zusammen in einer Stadt, am Handy und am PC." },
];

/** The best of the game for the loading screen: what somebody should know who was away for long. */
export const HIGHLIGHTS: readonly Pick<News, "shot" | "title" | "text">[] = [
  INTRO[0]!,
  INTRO[1]!,
  { shot: "start-freunde", title: "Zu zweit macht es mehr Spaß", text: "Lade Freunde in deine Stadt ein: bauen, Wakeboard fahren, feiern." },
  { shot: "crossstrecke", title: "Motocross und BMX", text: "Bau dir Strecken und Rampen und spring drüber." },
  { shot: "neue-lifte", title: "Ab in den Schnee", text: "Lifte und Pisten bauen, dann mit dem Snowboard vom Gipfel." },
  { shot: "villa", title: "Dein eigenes Zuhause", text: "Haus einrichten, in den Pool springen, Freunde einladen." },
  { shot: "pier", title: "Pier am Wellenstrand", text: "Spaziere über den Pier und spring mit dem Brett hinein." },
  { shot: "jagen-wald", title: "Jagen und Angeln", text: "Schleich durch den Wald oder wirf am Strand die Angel aus." },
];

/** Newest first. Every release with something to look at gets one or two entries. */
export const NEWS: readonly News[] = [
  { version: "0.303.90", shot: "insel-springen", title: "Springen auf jeder Insel", text: "Auch im Händlerdorf und bei den Piraten springst du jetzt, kletterst auf Dächer und machst Saltos." },
  { version: "0.303.88", shot: "tapeten", title: "Tapeten mit Mustern", text: "Streifen, Blumen, Karos, Punkte, Holz oder Ziegel, immer passend zu deiner Wandfarbe." },
  { version: "0.303.88", shot: "haus-des-tages", title: "Haus des Tages", text: "Gib anderen ein Herz für ihr Zuhause. Das beliebteste Haus findest du über die Lupe." },
  { version: "0.303.87", shot: "nachbarinseln", title: "Nachbarn am Horizont", text: "Weit draußen siehst du jetzt echte Inseln anderer Spieler. Nachts leuchten ihre Häuser." },
  { version: "0.303.86", shot: "jetski-leine", title: "Ab an die Leine", text: "Häng dich mit Surfbrett oder Wakeboard an den Jetski eines Freundes und lass in der Welle los." },
  { version: "0.303.86", shot: "boot-besuch", title: "Mit dem Boot zum Freund", text: "Ans Ufer seiner Insel fahren, an Land springen, herumlaufen. Er sieht dich die ganze Zeit." },
  { version: "0.303.86", shot: "heimkino", title: "Anbau mit Heimkino", text: "Bau dein Haus in zwei Stufen aus. Platz für Leinwand, Kinosessel und Popcorn." },
  { version: "0.303.86", shot: "garage-werkstatt", title: "Garage wird Werkstatt", text: "Drei Ausbaustufen mit Hebebühne, Cross-Ständer, Werkzeugwand und Reifenregal." },
  { version: "0.303.85", shot: "trophaeenwand", title: "Trophäen und Katzen", text: "Hänge Rekorde und Bilder an die Wand. Und die Katze läuft jetzt durchs ganze Haus." },
  { version: "0.303.85", shot: "fenster-leute", title: "Wer ist zu Hause?", text: "Von der Stadt aus siehst du Gärten und wer am Fenster steht. Vorhänge gibt es auch." },
  { version: "0.303.84", shot: "garten-stadt", title: "Garten mitten in der Stadt", text: "Rund um deinen Garten siehst du jetzt deine echte Stadt, mit Verkehr und Mitspielern." },
  { version: "0.303.83", shot: "insel-besuch", title: "Andere Inseln besuchen", text: "Auf der Seekarte zu Freunden fahren, umschauen und mit ihrer Erlaubnis mitbauen." },
  { version: "0.303.82", shot: "gartenskate", title: "Skaten im eigenen Garten", text: "Betonplatz, Rails und Miniramps in drei Größen. Im Haus kannst du springen und klettern." },
  { version: "0.303.81", shot: "seekarte", title: "Seekarte: auf zu den Inseln", text: "Experiment: Vom Boot aus zu Händlern, Piraten und wilden Tieren fahren." },
  { version: "0.303.80", shot: "wakeboard-anlage", title: "Wakeboard-Anlage", text: "Masten aufs Wasser setzen, Mitnehmer greifen, Runden drehen. Auch zu zweit." },
  { version: "0.303.80", shot: "landschaft-roden", title: "Landschaft und Roden", text: "Heben, graben, glätten und roden: Alles steckt jetzt in einem einzigen Werkzeug." },
  { version: "0.303.73", shot: "lift-abzweig", title: "Lifte zweigen ab", text: "Von der Zwischenstation führt ein zweiter Lift weiter. Umsteigen mit einem Tipp." },
  { version: "0.303.72", shot: "grosse-inseln", title: "Größere, schönere Inseln", text: "Mehr Platz, höhere Berge, Flüsse und Seen. Dazu neue Pinsel für Spitze, Grat und Terrasse." },
  { version: "0.303.71", shot: "zaeune-mauern", title: "Zäune, Mauern und Tore", text: "Neun Arten vom Gartenzaun bis zur Burgmauer: einfach ziehen, Tor hinein, fertig." },
  { version: "0.303.64", shot: "pistenleute", title: "Echtes Leben auf der Piste", text: "Skifahrer und Snowboarder stehen an, fahren hoch und springen durch deinen Funpark." },
  { version: "0.303.63", shot: "trampelpfad", title: "Trampelpfade", text: "Schmale Erdwege für Dorf und Feld. Nur zu Fuß, später zur Straße ausbauen." },
  { version: "0.303.48", shot: "fangfisch-sturm", title: "Dunkler Sturm, heller Gipfel", text: "Sturm macht den Boden dunkel. Gipfeldecke hell, T-Bügel hinten, der Fang ein echter Fisch." },
  { version: "0.303.42", shot: "jagen-missionen", title: "Weißer Hirsch, Förster", text: "Tägliche Förster-Aufträge, seltener weißer Hirsch und Wildschweine, die deine Felder plündern." },
  { version: "0.303.41", shot: "jagen-welt", title: "Hochsitz, Hund, Metzgerei", text: "Hochsitz am Wald (E), Jagdhund (H), Metzgerei macht aus Wild Nahrung, Trophäen zuhause." },
  { version: "0.303.39", shot: "jagdladen", title: "Jagdladen: Bogen und Optik", text: "Beim Jagen: Gewehr, Schrot, Bogen, 8×/12×-Optik, Lockmittel und Tarnung für Taler kaufen." },
  { version: "0.303.38", shot: "jagen-wald", title: "Neue Sportart: Jagen", text: "Gewehr zu Fuß, gegen den Wind schleichen: Hirsch, Wildschwein, Fuchs, Bär und mehr." },
  { version: "0.303.36", shot: "neue-lifte", title: "Schlepplift & Pendelbahn", text: "Schlepplift mit Balance, Pendelbahn zum Restaurant, Warteschlangen und Wartezeit im Liftmenü." },
  { version: "0.303.33", shot: "obstacles-unified", title: "Obstacles an Land und See", text: "Skate und Wake teilen alle Teile samt Pads. Custom Rail in jedem Sport-Reiter." },
  { version: "0.303.32", shot: "pier-fixes", title: "Pier: Zu Fuß und Caveman", text: "Lange auf den Pier: Zu Fuß aufs Deck. Caveman, Spaziergänger und Wellen laufen sauber." },
  { version: "0.303.30", shot: "tornado", title: "Tornado, Deich, Blitzstange", text: "Tornado wirbelt Autos. Deiche schützen die Küste, Blitzableiter fangen, Bautrupps flicken." },
  { version: "0.303.29", shot: "sturm", title: "Sturm und große Wellen", text: "Warnung: Wolken, Regen, Blitz, Hagel, Hochwasser. Danach dreieinhalb Minuten Riesenwellen." },
  { version: "0.303.28", shot: "angeln", title: "Angeln & Angelladen", text: "Lange aufs Wasser: Köder, Blasen, Anbiss. Im Angelladen bessere Köder und die Fangliste." },
  { version: "0.303.27", shot: "manual-pads", title: "Manual-Pads & Grind-Drehung", text: "Pads in vier Größen, auch schwimmend. Rails per Tipp. Im Grind dreht der linke Stick." },
  { version: "0.303.24", shot: "custom-rail", title: "Custom Rail & Insel-Grinds", text: "Eigenes Rail mit Punkten und Profilen, über Inseln. Wakeboard und Kite grinden weiter." },
  { version: "0.303.23", shot: "grind-schwimmkoerper", title: "Grinds & Schwimmkörper", text: "Grinds auf allen Teilen, Ollie-180 mittendrin. Wasser: Schwimmkörper. Land: flach am Boden." },
  { version: "0.303.22", shot: "pier", title: "Pier und Caveman-Sprung", text: "Pier am Wellenstrand. Brett unter den Arm, dann als Caveman vom Geländer in die Welle." },
  { version: "0.303.21", shot: "wake-hindernisse", title: "Wake-Teile frei setzen", text: "Kicker, Slider, Rails und Tische einzeln aufs Wasser oder Land. Verschieben wie Skate-Teile." },
  { version: "0.303.20", shot: "zeitlupe-kamera", title: "Kamera in der Zeitlupe", text: "In Zeitlupe und Wiederholung frei drehen und zoomen. So bleibt sie, bis du sie zurücksetzt." },
  { version: "0.303.18", shot: "sommer-schnee", title: "Schnee nach Höhe und Zeit", text: "Im Sommer Täler grün, oben Gletscher. Lift- und Pisten-Menü zeigen den Schnee vor Ort." },
  { version: "0.303.18", shot: "schneekanone-radius", title: "Radius der Schneekanonen", text: "Tippe eine Schneekanone an, um zu sehen, welche Fläche sie beschneit." },
  { version: "0.303.17", shot: "piste-funpark", title: "Funpark auf deiner Piste", text: "Im Pisten-Menü Rails, Kicker und Boxen würfeln. Neu würfeln oder den Funpark wieder entfernen." },
  { version: "0.303.17", shot: "zwischenstation-ausstieg", title: "Zwischenstation einsteigen", text: "Während der Fahrt an der Zwischenstation aussteigen, später zu Fuß oder per Board wieder ein." },
  { version: "0.303.16", shot: "piste-entwurf", title: "Piste vor dem Lift formen", text: "Beim Sessellift siehst du die Piste sofort. Forme die Punkte, dann baust du Lift und Piste." },
  { version: "0.303.16", shot: "lift-stationen", title: "Tal- und Gipfelstation", text: "Zieh beide Stationen um, auch auf einen anderen Berg. T ist das Tal, G der Gipfel." },
  { version: "0.303.13", shot: "lift-editor", title: "Sessellifte nachträglich", text: "Pfosten verschieben, Zwischenstationen, bis zum Gipfel. Pisten-Menü benennt Pisten und Lifte." },
  { version: "0.303.8", shot: "kite-obstacles", title: "Kite: zwei Sticks & Rails", text: "Schirm mit rechtem Stick plus Ollie. Wake-Kicker, Slider und Rails zum Springen." },
  { version: "0.303.7", shot: "wellen-helfer", title: "Glattere Wellen & Helfer", text: "Wellen ohne Tube-Flattern, weicheres Weißwasser, Gitter, Bojen und Splines zum Zuschalten." },
  { version: "0.303.2", shot: "strompanel", title: "Strom auf einen Blick", text: "Oben steht dein Überschuss. Tipp auf den Blitz zeigt alle Kraftwerke und Verbraucher." },
  { version: "0.303.1", shot: "windhud", title: "Wind & Tempo beim Kiten", text: "Der Windkompass zeigt sofort deinen Kurs und das Tempo in km/h – jetzt auch am Handy." },
  { version: "0.303.0", shot: "klang", title: "Klang im Hauptmenü", text: "Tipp oben auf den Lautsprecher: Musik und Geräusche einstellen, bevor es losgeht." },
  { version: "0.302.0", shot: "tasten", title: "Maus frei am PC", text: "Zu Fuß: Tab oder Esc holt die Maus zurück, du bleibst drin. F öffnet die Fahrzeuge." },
  { version: "0.302.0", shot: "symbol", title: "Cityline als App", text: "Auf dem Startbildschirm vom Handy hat das Spiel jetzt sein eigenes Symbol." },
  { version: "0.301.0", shot: "helfer", title: "Leichter Einstieg", text: "Neue Spieler werden Schritt für Schritt geführt: Knopf drücken, Platz ansehen, bauen." },
  { version: "0.300.2", shot: "hocke", title: "Hose sitzt wieder", text: "Tief in der Hocke schaut hinten keine Haut mehr aus Shorts, Rock oder Kleid." },
  { version: "0.300.0", shot: "namen", title: "Bewohner passen zum Namen", text: "Im Gespräch tragen sie genau das, was sie auf der Straße anhaben. Nora hat keinen Bart mehr." },
  { version: "0.299.0", shot: "pickup", title: "Motocross auf dem Pickup", text: "Drei Pickups: Klappe auf, Rampe raus, losfahren. Zwei davon gibt es für Taler im Laden." },
  { version: "0.299.0", shot: "sprit", title: "Autos brauchen Sprit", text: "Tank leer? Ab zur Tankstelle, Kanister raus oder abschleppen lassen. Eine steht schon." },
  { version: "0.298.0", shot: "verkehr", title: "Wo staut es sich?", text: "Neue Ansicht „Verkehr“: grüne Linien heißen freie Fahrt, rote zeigen dir jeden Stau." },
  { version: "0.297.0", shot: "kantig", title: "Neue Figuren", text: "Du und alle Bewohner: kantig wie die Stadt, neue Gesichter, und sie gehen und rennen richtig." },
  { version: "0.297.0", shot: "klettern", title: "Häng dich ran", text: "Spring an eine Kante und halt dich fest. Nach vorn ziehst du dich hoch, seitlich hangelst du." },
  { version: "0.296.0", shot: "gespraech", title: "Gespräche mit Leben", text: "Bewohner stehen groß vor dir, sprechen mit eigener Stimme und reagieren auf jede Antwort." },
  { version: "0.296.0", shot: "zufuss", title: "Aufgeräumt zu Fuß", text: "Oben nur noch runde Symbole und deine Taler. Und die Autos fahren jetzt weich und vernünftig." },
  { version: "0.295.0", shot: "ausblick", title: "Deine Stadt vorm Fenster", text: "Aus deinem Haus siehst du jetzt deine echte Insel. Dazu: Geschenke selbst auspacken." },
  { version: "0.294.0", shot: "hochformat", title: "Schöner im Hochformat", text: "Editor, Lobby, Park und Zuhause sind am Handy übersichtlicher und nichts ist verdeckt." },
  { version: "0.293.0", shot: "villa", title: "Neu: die Villa", text: "Wendeltreppe, drei Zimmer oben und ein Balkon über dem Pool. Das Stadthaus hat jetzt auch oben." },
  { version: "0.292.0", shot: "handy", title: "Aufgeräumt am Handy", text: "Zwei feste Zeilen oben, kleine Warnzeichen, und nichts verdeckt mehr das Baumenü." },
  { version: "0.291.0", shot: "lieder", title: "Mehr Musik", text: "Acht neue Lieder für Sport, Auto und Meer. Dazu ein Reiter „Sport“ und dein Strom oben." },
  { version: "0.290.0", shot: "hochzeit", title: "Willst du mich heiraten?", text: "Frag deinen besten Freund oder einen Mitspieler, such den Ort aus, und die ganze Stadt feiert." },
  { version: "0.289.0", shot: "mitbewohner", title: "Freunde ziehen ein", text: "Sprich Leute auf der Straße an. Wer dich mag, wohnt bald bei dir, kocht und tanzt." },
  { version: "0.289.0", shot: "hund", title: "Ein Hund für dich", text: "Er läuft dir durchs Haus nach, freut sich übers Streicheln und schläft nachts im Körbchen." },
  { version: "0.288.0", shot: "billard", title: "Billard und Kicker", text: "Spiel zuhause gegen die Nachbarn oder mit einem Freund am selben Tisch." },
  { version: "0.288.0", shot: "automat", title: "Möwenalarm", text: "Der Spielautomat läuft: Rette die Pommes und knack den Rekord." },
  { version: "0.287.0", shot: "party", title: "Party zuhause", text: "Platte auflegen, Discokugel an, Freunde einladen: Die Nachbarn tanzen schon." },
  { version: "0.287.0", shot: "koerbe", title: "Körbe werfen, ausruhen", text: "Basketball im Garten mit Serie und Rekord. Und Sofa, Bett und Whirlpool kannst du benutzen." },
  { version: "0.286.0", shot: "crossstrecke", title: "Eigene Crossstrecke", text: "Baumenü „Pitbike“: Absprünge, Tables, Steilkurven und Whoops frei in die Stadt stellen." },
  { version: "0.286.0", shot: "riffe", title: "Riffe umbauen", text: "Baumenü „Surfen“: Such dir für jeden Strand die Welle aus, von sanft bis Monster." },
  { version: "0.285.0", shot: "figuren", title: "Neue Frisuren und Kleider", text: "Dreads, Zöpfe, Daunenjacke, Hawaiihemd, Hasenschuhe: alles im Charakter-Editor." },
  { version: "0.284.0", shot: "haeuser", title: "Häuser wie die Insel", text: "Chalets in den Bergen, Strohdächer in den Tropen, bunte Holzhäuser im Norden, Kuppeln im Süden." },
  { version: "0.284.0", shot: "modern", title: "Altstadt und Moderne", text: "Jedes Viertel hat seinen eigenen Stil. Unter „Umgestalten“ wählst du für jedes Haus die Bauart." },
  { version: "0.283.0", shot: "nordlichter", title: "Der neue Himmel", text: "Glühende Sonnenuntergänge, Milchstraße, Sternschnuppen. Und mit etwas Glück ein Nordlicht." },
  { version: "0.283.0", shot: "lichterketten", title: "Bunte Nächte", text: "Neonschilder an den Läden, Lichterketten über den Straßen und jedes Viertel in seinem Licht." },
  { version: "0.283.0", shot: "rundfahrt", title: "Stadtrundfahrt", text: "Zurücklehnen und zuschauen: Die Kamera fährt von allein durch deine Stadt. Im Rad unter „Mehr“." },
  { version: "0.282.0", shot: "einsaetze", title: "Einsätze", text: "Lösch Brände, rette Verletzte, jag Diebe oder häng selbst die Polizei ab. Im Rad unter „Mehr“." },
  { version: "0.282.0", shot: "entdeckerpass", title: "Entdeckerpass", text: "Zwölf Stempel für alles, was es zu entdecken gibt. Jeder bringt Taler. Du findest ihn im Menü." },
  { version: "0.281.0", shot: "geschenk", title: "Tagesgeschenk", text: "Jeden Tag eine Überraschung. Dazu siehst du, was sich seit deinem letzten Besuch getan hat." },
  { version: "0.281.0", shot: "glocke", title: "Die Glocke", text: "Hinweise sammeln sich jetzt oben rechts, statt dir ins Bild zu springen." },
  { version: "0.280.0", shot: "allee", title: "Die Allee", text: "Eine Straße mit Bäumen, Blumen und Laternen. Strom und Wasser liegen gleich mit drin." },
  { version: "0.280.0", shot: "minikarte", title: "Minikarte", text: "Unterwegs siehst du oben links die Karte. Antippen, Ziel setzen, dem Pfeil folgen." },
  { version: "0.279.0", shot: "jahreszeiten", title: "Jahreszeiten", text: "Alle 20 Minuten wechselt die Jahreszeit. Im Winter fährst du auf jeder Wiese Ski!" },
  { version: "0.279.0", shot: "funde", title: "Versteckte Sachen", text: "Ostereier, Muscheln, Kürbisse, Geschenke: Finde alle zehn und kassiere Taler." },
  { version: "0.278.0", shot: "graffiti", title: "Graffiti sprühen", text: "Geh nah an eine Hauswand und sprüh dein eigenes Bild. Aber lass dich nicht erwischen!" },
  { version: "0.277.0", shot: "malen", title: "Selbst malen", text: "Bretter, Shirts und die Stadtflagge gestaltest du jetzt im Atelier." },
  { version: "0.276.0", shot: "gestalten", title: "Gebäude gestalten", text: "Farben, Dächer, Balkone und Schilder. Einfach ein Haus antippen." },
  { version: "0.275.0", shot: "bmx", title: "BMX mit Tricks", text: "Tailwhip, Barspin und Grinds, mit zwei Sticks wie bei den Brettern." },
  { version: "0.274.0", shot: "zuhause", title: "Dein eigenes Haus", text: "Bau es mitten in die Stadt, richte es ein und lass Freunde klingeln." },
];

export const NEWS_MAX = 5;
/** After a longer break there is more to catch up with. */
export const NEWS_MISSED = 12;
/** The latest pictures once more, from the settings. */
export const latest = (count = 10): News[] => NEWS.filter((one) => !newer(one.version, VERSION)).slice(0, count);
/** What somebody has not seen yet. Without a memory: the latest few. */
export function unseen(seen: string | null, list: readonly News[] = NEWS, now: string = VERSION): News[] {
  return list.filter((one) => !newer(one.version, now) && (!seen || newer(one.version, seen))).slice(0, seen ? NEWS_MISSED : NEWS_MAX);
}
/** How many there are in all since then. */
export const missed = (seen: string | null, list: readonly News[] = NEWS, now: string = VERSION): number => (seen ? list.filter((one) => !newer(one.version, now) && newer(one.version, seen)).length : 0);
