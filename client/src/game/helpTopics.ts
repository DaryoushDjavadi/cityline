/** Short answers for the search. One topic, one thing, in plain words. */
export interface HelpTopic {
  title: string;
  /** Other words that lead here. */
  also: string;
  text: string;
}

export const HELP: readonly HelpTopic[] = [
  { title: "Ollie springen", also: "Sprung abspringen Trick Skateboard Snowboard Wakeboard Surfen Nollie", text: "Rechten Stick nach unten ziehen und nach oben schnippen. Nach unten schnippen macht einen Nollie. Am PC die Leertaste halten und loslassen." },
  { title: "Spin und Salto", also: "Drehen Flip Backflip Frontflip 360 Trick Luft", text: "In der Luft mit dem linken Stick: links und rechts dreht dich, oben und unten macht einen Salto. Am PC mit W A S D. Dreh selbst zu Ende, sonst stürzt du." },
  { title: "Grinden", also: "Rail Slide Boardslide Noseslide Coping Trick", text: "Spring mit einem Ollie auf ein Rail, eine Kante oder die Lippe der Welle. Mit dem rechten Stick drehst du das Brett quer. Mit Ollie und Lenken springst du zur Seite weg." },
  { title: "Take-off beim Surfen", also: "Aufstehen Welle erwischen lospaddeln", text: "Paddel zum gelben Zeichen und schau zum Strand. Wenn die Welle dich anhebt, drück Take-off. Zu früh fehlt der Schub, dann liegst du wieder." },
  { title: "In die Tube kommen", also: "Barrel Röhre Tunnel tief Welle surfen", text: "Fahr an der Wand entlang und zieh kurz zurück, bis die Welle über dir ist. Dann loslassen. Je tiefer du bist, desto mehr Punkte. Zu lange bremsen endet im Weißwasser." },
  { title: "Duckdive", also: "Untertauchen Welle Weißwasser tauchen surfen", text: "Kommt eine Welle auf dich zu, zieh den rechten Stick nach unten. Am PC die Umschalttaste. Du tauchst unter ihr durch." },
  { title: "Pitbike fahren", also: "Motorrad Wheelie Whip Motocross", text: "Links lenken, Gas und Bremse als Knöpfe. Rechts verlagerst du dein Gewicht: zurück für den Wheelie, in der Luft für Whips und Flips." },
  { title: "Schatz und Fische finden", also: "Tauchen Forschungsboot Sonar Harpune Aquarium Hotspot", text: "Bau am Hafen ein Forschungsboot. Tipp es an und nimm das Sonar, dann siehst du Schwärme und gute Stellen. Lang aufs Wasser drücken schickt das Boot hin." },
  { title: "Zusammen spielen", also: "Koop Freund Mehrspieler einladen Code Raum Multiplayer", text: "Unter Städte steht jeder offene Raum. Dein Freund tippt ihn an und ist dabei. Tippst du deinen Freund an, kannst du ihm folgen." },
  { title: "Warum fehlt Strom?", also: "Stromausfall Kraftwerk Leitung dunkel Energie", text: "Gebäude brauchen ein Kraftwerk und eine Leitung dorthin. Schalte die Ansicht Strom ein, dann siehst du, wo es endet." },
  { title: "Welches Kraftwerk ist das beste?", also: "Strom Energie Windrad Solarpark Welle Wasserkraft Kohle Gas Batterie Speicher", text: "Gas liefert immer gleich viel. Windräder mögen Berge und Küste, schau dafür die Ansicht Wind an. Solar gibt es nur am Tag, ein Batteriespeicher hebt es für den Abend auf. Kohle liefert am meisten, macht aber Dreck und braucht ein Bergwerk." },
  { title: "Was tun bei Stromausfall?", also: "Strom dunkel flackern Notstrom Generator Minispiel Kabel", text: "Tippe ein Kraftwerk an und starte den Notstrom: Kabel verbinden, dann läuft der Generator eine Minute. Macht ein Freund mit, zählt beides zusammen. Dort stellst du auch ein, wer zuerst abgeschaltet wird und ob übriger Strom verkauft wird." },
  { title: "Warum fehlt Wasser?", also: "Wasserwerk Leitung trocken", text: "Bau ein Wasserwerk und zieh eine Leitung zu den Häusern. Die Ansicht Wasser zeigt, welche Häuser trocken sind." },
  { title: "Mehr Geld verdienen", also: "Einnahmen Steuern pleite Kasse Euro", text: "Mehr Arbeitsplätze und zufriedene Bewohner bringen Steuern. Aufträge, Speditionen und der Handel am Hafen bringen extra Geld. Der Erlebnispark verdient mit Eintritt und Ständen." },
  { title: "Bewohner glücklicher machen", also: "Zufriedenheit Stimmung unzufrieden Park Schule", text: "Häuser mögen Schule, Klinik, Polizei, Feuerwehr und Grün in der Nähe. Tipp ein Haus an, dort steht, was fehlt. Lärm und Industrie nebenan stören." },
  { title: "Gebäude verschieben", also: "bewegen umziehen versetzen drehen", text: "Halte ein Gebäude gedrückt und zieh es auf ein freies Feld. Das kostet nichts. Kurz halten und loslassen öffnet das Auswahl-Rad." },
  { title: "Skilift bauen", also: "Sessellift Gipfel Tal Piste Berg", text: "Unter Skigebiet die Liftanlage wählen, die erste Station setzen, dann die zweite. Beide kannst du vor dem Bauen noch verschieben. Pisten formst du danach im Fenster des Lifts." },
  { title: "Schnee machen", also: "Schneekanone Kunstschnee Piste beschneien Winter", text: "Stell Schneekanonen neben die Piste. Mit Strom und Wasser vom Netz arbeiten sie am besten. Die Schneehöhe steht im Fenster der Kanone." },
  { title: "Erlebnispark bauen", also: "Freizeitpark Achterbahn Zoo Looping Tiere", text: "Bau den Erlebnispark und tipp das Tor an. Drinnen baust du Wege, Bahnen, Stände und Gehege. Ohne Weg kommt niemand hin." },
  { title: "Signal senden", also: "Marker hierher Feuerwerk Freund zeigen Ping", text: "Halte eine Stelle lang gedrückt und nimm Signal. Alle in der Stadt sehen dort ein Feuerwerk und können mit einem Tipp hinfliegen." },
  { title: "Dev-Menü öffnen", also: "Wellen einstellen Uhrzeit Wetter Entwickler", text: "Tipp dreimal schnell auf Bauen. Dort stellst du Wellen, Uhrzeit und Wetter für alle in der Stadt ein." },
  { title: "Stadt weiterspielen auf anderem Gerät", also: "Handy PC Profil speichern Konto Cloud", text: "Städte und Profile liegen auf dem Server. Öffne das Spiel auf dem anderen Gerät und wähl dein Profil aus." },
];
