# Cityline auf Cloudflare (kostenlos)

Ein einziges Programm liefert alles: die Spieldateien, den Koop-Server und den Speicher für gemeinsame Städte.

## Einmal einrichten
1. Auf dash.cloudflare.com ein kostenloses Konto anlegen.
2. **Workers & Pages → Create → Import a repository** und GitHub verbinden, nur für `cityline`.
3. Name `cityline`, Zweig `main`, Deploy command `npx wrangler deploy`. Das Feld „Build command“ bleibt leer, den Bau startet `wrangler.jsonc` selbst.
4. **Deploy** drücken. Die Adresse lautet danach `https://cityline.<konto>.workers.dev`.

Danach kommt jeder Merge auf `main` von selbst live.

## Aufbau
- `server/cf/worker.ts`: Eingang und Koop-Welt (ein Durable Object). Regeln und Routen sind dieselben wie auf Node: `rooms.ts`, `routes.ts`.
- `server/cf/doFs.ts`: ersetzt `node:fs`. Städte liegen in der Datenbank des Durable Objects und überstehen Updates. Geschrieben wird gesammelt, höchstens alle 15 Sekunden.
- `shared/src/wire.ts` und `client/src/game/roomSocket.ts`: Verbindung über einfache WebSockets statt socket.io (Build mit `VITE_NET=ws`).

## Grenzen des Gratis-Tarifs (pro Tag)
- 100.000 Anfragen; 20 Nachrichten vom Spieler zählen als eine, Antworten zählen nicht.
- 13.000 GB-s Laufzeit; eine Welt rund um die Uhr braucht etwa 10.800.
- 100.000 geschriebene Zeilen, 5 GB Speicher insgesamt.

Ist eine Grenze erreicht, pausiert Koop bis 0 Uhr UTC. Es entstehen keine Kosten.

## Testen
`npm run cloudflare` startet alles lokal auf Port 8790, danach `npx tsx scripts/cloudflare-tests.mts`.

## Automatisch hochladen

Cloudflare baut jede neue Version auf `main` selbst (cityline → Settings → Builds). Ersatz, falls das hängt: `.github/workflows/deploy.yml` unter **Actions** von Hand starten. Dafür braucht das Repository unter **Settings → Secrets and variables → Actions** das Secret `CLOUDFLARE_API_TOKEN` (Cloudflare-Vorlage „Edit Cloudflare Workers“, nur Konto „Silicon Marjoram“).
