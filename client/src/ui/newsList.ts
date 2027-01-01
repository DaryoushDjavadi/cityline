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

/** Newest first. Every release with something to look at gets one or two entries. */
export const NEWS: readonly News[] = [
  { version: "0.303.48", shot: "fangfisch-sturm", title: "Dunklerer Sturm & helles Gipfelrestaurant", text: "Bei schwerem Sturm ist es jetzt auch am Boden deutlich dunkler und grauer. Im Gipfelrestaurant ist die Decke hell, und am Schlepplift sitzt der T-Bügel hinter dem Fahrer. Das Bild zeigt den gefangenen Fisch im Spiel." },
  { version: "0.303.47", shot: "fangfisch-sturm", title: "Schönerer Fangfisch & dunklerer Sturm", text: "Der gefangene Fisch ist jetzt ein Low-Poly-Fisch mit Schwanzflosse. Beim Sturm ist der Himmel von oben dunkler und der Regen deutlicher, und der Sternzähler beim Jagen zeigt jetzt /9." },
  { version: "0.303.45", shot: "zufuss", title: "Taler-Anzeige am Handy frei sichtbar", text: "Zu Fuß am Handy sitzt die Taler-Anzeige jetzt unter den runden Knöpfen statt dahinter. Beim Jagen stört kein Lauf-Hinweis mehr, und im Jagdladen bleibt der Titel frei von Taler-Meldungen." },
  { version: "0.303.44", shot: "wellen-helfer", title: "Aufgeräumtes Surf-HUD am Handy", text: "Beim Surfen am Handy liegen Zeitlupe, gelbe Banner und Taler-Meldungen jetzt frei neben den Knöpfen. Das Griffpolster auf dem Surfbrett ist pflaumenfarben, und Hinweise nennen am Handy keine PC-Tasten mehr." },
  { version: "0.303.43", shot: "pier", title: "Pier kostet jetzt Geld", text: "Der Pier am Wellenstrand kostet jetzt den angezeigten Preis, beim Abriss bekommst du die Hälfte zurück. Werden Teile abgelehnt, siehst du einen Fehler statt der Erfolgsmeldung. Hochsitz, Metzgerei, Deich und Blitzableiter haben jetzt eigene Kartenbilder im Baumenü." },
  { version: "0.303.42", shot: "jagen-missionen", title: "Weißer Hirsch & Förster-Aufträge", text: "Erledige tägliche Förster-Aufträge für Extra-Taler, halte Ausschau nach dem seltenen Legendären Weißen Hirsch (goldene Sondertrophäe!) und vertreibe Wildschweine beim Flurschaden-Ereignis von deinen Feldern." },
  { version: "0.303.41", shot: "jagen-welt", title: "Hochsitz, Jagdhund & Metzgerei", text: "Bau einen Hochsitz am Waldrand und klettere zu Fuß hinauf (E), ruf deinen Jagdhund zum Aufspüren (H), verwandle Wildfleisch in der neuen Metzgerei in Stadt-Nahrung und bewundere deine Trophäen in Wohnung & Berghütte." },
  { version: "0.303.39", shot: "jagdladen", title: "Jagdladen: Bogen, Schrot & 12×-Optik", text: "Öffne beim Jagen den neuen Jagdladen (nur Taler): hol dir Präzisionsgewehr, Schrotflinte für Enten & Fasane, den flüsterleisen Jagdbogen, 8×/12×-Zielfernrohre, Lockmittel (L) und Tarnung." },
  { version: "0.303.38", shot: "jagen-wald", title: "Neue Sportart: Jagen", text: "Zieh in Zu Fuß das Gewehr, schleich gegen den Wind durch den Wald und geh auf Pirsch nach Hirsch, Wildschwein, Fuchs, Bär & Co." },
  { version: "0.303.36", shot: "neue-lifte", title: "Schlepplift & Pendelbahn", text: "Bau einen günstigen Schlepplift und halte beim Hochfahren das Gleichgewicht, oder fahr mit der großen Pendelbahn zum Gipfelrestaurant. An den Talstationen stehen jetzt Warteschlangen, und das Liftmenü zeigt dir die Wartezeit." },
  { version: "0.303.33", shot: "obstacles-unified", title: "Alle Obstacles auf Land & Wasser", text: "Skateboard und Wakeboard teilen sich jetzt alle Obstacles samt Manual-Pads (S–XL) — jedes Teil steht an Land und schwimmt mit Schwimmkörpern auf dem Wasser. Das Custom Rail findest du jetzt in jeder Sport-Kategorie und setzt auch den ersten Ankerpunkt selbst." },
  { version: "0.303.32", shot: "pier-fixes", title: "Pier: Zu Fuß, Caveman & Wellen", text: "Drück lange auf deinen Pier und wähle „Zu Fuß“, um direkt auf dem Deck loszulaufen. Der Caveman-Sprung in die Welle läuft jetzt ruckelfrei auf allen Deckhöhen, Bewohner schlendern flüssig übers Holz und Wellen brechen natürlicher am Pier." },
  { version: "0.303.30", shot: "tornado", title: "Tornado, Deiche & Blitzableiter", text: "Bei der Tornadowarnung zieht ein mächtiger Trichter durch deine Stadt und wirbelt sogar Autos durch die Luft! Schütze deine Küste mit neuen Deichen, fange Blitze mit Blitzableitern ab und schau zu, wie deine Bauarbeiter Schäden automatisch wieder flicken." },
  { version: "0.303.29", shot: "sturm", title: "Sichtbarer Sturm & Sturmwellen", text: "Bei der Sturmwarnung ziehen dunkle Wolken auf, Straßen leeren sich und bald peitschen Regen, Wind, Blitze, Hagel und Hochwasser über die Insel. Danach warten dreieinhalb Minuten riesige Sturmwellen zum Surfen!" },
  { version: "0.303.28", shot: "angeln", title: "Angeln & Angelladen", text: "Drück lange aufs Wasser, den Pier oder ans Ufer und wähle „Angeln“. Wähle deinen Köder, achte auf die Luftblasen und hol den Fisch beim Anbiss ein! Im neuen Angelladen (Freizeit) kaufst du bessere Köder für Taler und sammelst Rekorde." },
  { version: "0.303.27", shot: "manual-pads", title: "Manual-Pads & Grind-Drehung", text: "Manual-Pads in vier Größen, an Land und schwimmend im Wasser, für Grind-Linien über das Wasser. Custom Rails öffnest du wieder per Tipp. Im Grind drehst du das Board mit dem linken Stick." },
  { version: "0.303.26", shot: "pier", title: "Brechende Wellen direkt am Pier", text: "Bau einen Pier am Wellenstrand und schau vom Deck aus zu, wie echte brechende Wellen mit Lippe über die ganze Länge rollen – inklusive Surfern, die dicht vorbei und unter dem Deck durch die Pfosten schießen!" },
  { version: "0.303.25", shot: "pier", title: "Pier: Abprallen & Deckhöhe", text: "Am Pier prallst du beim Surfen von den Pfosten ab, statt gleich zu stürzen – nur ein harter Frontalcrash ist ein Wipeout. Beim Bauen wählst du die Deckhöhe: niedrig, mittel oder hoch. Die Vorschau zeigt den Pier schon beim Ziehen." },
  { version: "0.303.24", shot: "custom-rail", title: "Custom Rail & Insel-Grinds", text: "Bau dein eigenes Traum-Rail mit Ankerpunkten, Höhen und sieben Profilen von Handrail bis Riffeltube und Box. Zieh es vom Wasser über Inseln zurück ins Meer – Wakeboard und Kitesurf grinden einfach weiter!" },
  { version: "0.303.23", shot: "grind-schwimmkoerper", title: "Grinds & Schwimmkörper", text: "Alle Sportarten grinden jetzt flüssig auf allen Obstacles – mit Trick-Wechseln, Ollie-180 mitten im Grind und neuen Hindernissen. Auf dem Wasser tragen sie Schwimmkörper, an Land stehen sie flach auf dem Boden." },
  { version: "0.303.22", shot: "pier", title: "Pier am Wellenstrand & Caveman", text: "Zieh am Wellenstrand deinen eigenen Pier ins Meer – mit Riesenrad, Ständen und Anglern. Nimm zu Fuß dein Surfbrett unter den Arm (B) und spring mit C oder übers Geländer als Caveman direkt auf dem Brett in die Welle!" },
  { version: "0.303.21", shot: "wake-hindernisse", title: "Wakeboard-Hindernisse frei setzen", text: "Setze Kicker, Slider, Rails und Tische einzeln aufs Wasser oder an Land. Verschieben, drehen und entfernen geht wie bei den Skate-Teilen." },
  { version: "0.303.20", shot: "zeitlupe-kamera", title: "Kamera in der Zeitlupe", text: "In der Zeitlupe und in der Wiederholung drehst und zoomst du die Kamera frei. Danach bleibt sie, bis du sie zurücksetzt." },
  { version: "0.303.18", shot: "sommer-schnee", title: "Schnee nach Jahreszeit und Höhe", text: "Im Sommer werden die Täler grün, hoch oben bleiben Gletscher verschneit. Lift- und Pisten-Menü zeigen, wie viel Schnee vor Ort liegt." },
  { version: "0.303.18", shot: "schneekanone-radius", title: "Radius der Schneekanonen", text: "Tippe eine Schneekanone an, um zu sehen, welche Fläche sie beschneit." },
  { version: "0.303.17", shot: "piste-funpark", title: "Funpark auf deiner Piste", text: "Würfle im Pisten-Menü Rails, Kicker und Boxen entlang der Piste. Würfle neu oder entferne den Funpark wieder." },
  { version: "0.303.17", shot: "zwischenstation-ausstieg", title: "An Zwischenstationen ein- und aussteigen", text: "Steig während der Liftfahrt an einer Zwischenstation aus und später zu Fuß oder mit dem Snowboard wieder ein." },
  { version: "0.303.16", shot: "piste-entwurf", title: "Piste vor dem Liftbau formen", text: "Beim neuen Sessellift siehst du die automatische Piste sofort. Forme sie an ihren Punkten und baue dann Lift und Piste zusammen." },
  { version: "0.303.16", shot: "lift-stationen", title: "Tal- und Gipfelstation verschieben", text: "Ziehe im Lift-Editor beide Stationen an neue Orte, auch auf einen anderen Berg. Mit T wählst du die Talstation, mit G die Gipfelstation." },
  { version: "0.303.13", shot: "lift-editor", title: "Sessellifte nachträglich bearbeiten", text: "Verschiebe Pfosten, baue Zwischenstationen und verlängere Lifte bis zum Gipfel. Mit dem Pisten-Menü benennst du Pisten und Lifte um." },
  { version: "0.303.8", shot: "kite-obstacles", title: "Kitesurfen: Zwei Sticks & Rails", text: "Steuere den Schirm jetzt per rechtem Stick inkl. Ollie und nutze alle Wakeboard-Kicker, Slider und Rails zum Springen und Grinden." },
  { version: "0.303.7", shot: "wellen-helfer", title: "Glattere Wellen & Helfer", text: "Große Wellen brechen sauberer ohne Tube-Flattern, mit weicherem Weißwasser und zuschaltbaren Gitter-, Bojen- und Spline-Overlays." },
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
