/** The photo album of the city: everybody who plays here sticks their photos in. */
import "./photo.css";
import { ALBUM_MAX, type AlbumPhoto } from "../../../shared/src/places.ts";
import { apiUrl } from "../game/serverUrl.ts";
import { escapeText, Sheet } from "./sheet.ts";

const WHY: Record<string, string> = { full: "Das Album ist voll. Nimm erst ein Foto heraus.", busy: "Gerade kommen zu viele Fotos an. Versuch es später noch einmal.", missing: "Diese Stadt ist noch nicht gespeichert." };

export async function albumCall(city: string, body?: object): Promise<{ photos: AlbumPhoto[] } | { why: string }> {
  try {
    const answer = await fetch(apiUrl(`/api/album/${encodeURIComponent(city)}`), body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
    const data = await answer.json() as { ok?: boolean; photos?: AlbumPhoto[]; reason?: string };
    if (data.ok && data.photos) return { photos: data.photos };
    return { why: WHY[data.reason ?? ""] ?? "Das hat nicht geklappt." };
  } catch {
    return { why: "Keine Verbindung." };
  }
}

export class AlbumCard extends Sheet {
  private photos: AlbumPhoto[] | null = null;
  private big: string | null = null;
  private why = "";
  private sure = false;

  constructor(private readonly hooks: { city: () => string | null; name: () => string; shoot: () => void }) { super("Fotoalbum"); }

  show(): void {
    this.photos = null;
    this.big = null;
    this.why = "";
    this.reveal();
    this.paint();
    const city = this.hooks.city();
    if (city) void albumCall(city).then((answer) => this.took(answer));
    else this.took({ why: "In dieser Stadt gibt es kein Album." });
  }

  private took(answer: { photos: AlbumPhoto[] } | { why: string }): void {
    if ("photos" in answer) {
      this.photos = answer.photos;
      this.why = "";
    } else this.why = answer.why;
    if (this.open) this.paint();
  }

  private url(id: string): string { return apiUrl(`/api/album/${encodeURIComponent(this.hooks.city() ?? "")}/${id}`); }

  private paint(): void {
    const photo = this.photos?.find((entry) => entry.id === this.big);
    const title = `Album: ${this.hooks.name()}`;
    if (photo) {
      const day = new Date(photo.at).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
      this.fill(photo.text || "Foto", true, `<img class="al-big" src="${this.url(photo.id)}" alt="${escapeText(photo.text)}"><p>${photo.by ? `Von ${escapeText(photo.by)}, ` : ""}${day}</p><div class="rc-foot"><a class="tc-small tc-link" href="${this.url(photo.id)}" download="cityline-foto.jpg">Speichern</a><button type="button" class="tc-small tc-bad" data-act="drop">${this.sure ? "Wirklich wegwerfen?" : "Wegwerfen"}</button></div>`);
      return;
    }
    const list = this.photos;
    this.fill(title, false, `${this.why ? `<p>${this.why}</p>` : !list ? "<p>Das Album wird aufgeschlagen …</p>" : list.length === 0 ? "<p>Noch ist das Album leer. Such dir einen schönen Blick und drück ab. Alle, die hier spielen, sehen die Fotos.</p>" : `<div class="al-grid">${list.map((entry) => `<button type="button" data-act="big" data-id="${entry.id}"><img src="${this.url(entry.id)}" alt="" loading="lazy"><span>${escapeText(entry.text || entry.by || "Foto")}</span></button>`).join("")}</div><p>${list.length} von ${ALBUM_MAX} Plätzen</p>`}<button type="button" class="rc-main" data-act="shoot">Foto machen</button>`);
  }

  protected act(name: string, button: HTMLButtonElement): void {
    if (name === "shoot") {
      this.close();
      this.hooks.shoot();
      return;
    }
    if (name === "drop") {
      if (this.sure) {
        const id = this.big!;
        this.big = null;
        void albumCall(this.hooks.city()!, { drop: id }).then((answer) => this.took(answer));
      }
      this.sure = !this.sure;
    } else {
      this.sure = false;
      this.big = name === "big" ? button.dataset.id! : null;
    }
    this.paint();
  }
}
