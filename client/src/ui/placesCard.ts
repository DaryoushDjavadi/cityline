/** Places of the city: jump there, give names to districts and streets. */
import "./photo.css";
import { PLACE_KINDS, PLACES_MAX, type Place } from "../../../shared/src/places.ts";
import { escapeText, Sheet } from "./sheet.ts";

export const PLACE_COLORS = ["#f5b83a", "#d9482c", "#2f9c9c"] as const;
const IDEAS = ["Schönster Blick", "Altstadt", "Ahornweg"];

export interface PlacesHooks {
  list: () => readonly Place[];
  fly: (place: Place) => void;
  /** Where the camera looks right now. */
  here: () => { x: number; z: number; kind: number };
  save: (id: number | null, name: string, kind: number, at: { x: number; z: number } | null) => boolean;
  drop: (id: number) => void;
}

export class PlacesCard extends Sheet {
  private edit: { id: number | null; name: string; kind: number; at: { x: number; z: number } | null } | null = null;
  private sure = false;

  constructor(private readonly hooks: PlacesHooks) { super("Orte"); }

  show(): void {
    this.edit = null;
    this.reveal();
    this.paint();
  }

  /** Name a point on the map, or an existing place. */
  name(at: { x: number; z: number; kind: number } | Place): void {
    this.edit = "id" in at ? { id: at.id, name: at.name, kind: at.kind, at: null } : { id: null, name: "", kind: at.kind, at: { x: at.x, z: at.z } };
    this.sure = false;
    this.reveal();
    this.paint();
    if (!window.matchMedia("(pointer: coarse)").matches) this.root.querySelector("input")?.focus();
  }

  private paint(): void {
    const { edit } = this;
    if (edit) {
      const body = this.fill(edit.id === null ? "Ort benennen" : "Ort ändern", true, `<div class="pl-form"><input type="text" maxlength="28" aria-label="Name" autocomplete="off" placeholder="${IDEAS[edit.kind]}"><div role="group" aria-label="Art">${PLACE_KINDS.map((name, i) => `<button type="button" data-act="kind" data-kind="${i}" aria-pressed="${i === edit.kind}">${name}</button>`).join("")}</div></div>
        <p>${edit.kind === 0 ? "Merkt sich den Blick, so wie du gerade schaust." : "Der Name steht als Schild auf der Karte und in der Stadt."}</p>
        <button type="button" class="rc-main" data-act="save">${edit.id === null ? "Merken" : "Speichern"}</button>
        ${edit.id === null ? "" : `<div class="rc-foot"><button type="button" class="tc-small tc-bad" data-act="drop">${this.sure ? "Wirklich entfernen?" : "Entfernen"}</button></div>`}`);
      const input = body.querySelector("input")!;
      input.value = edit.name;
      input.addEventListener("input", () => { edit.name = input.value; });
      input.addEventListener("keydown", (event) => { if (event.key === "Enter") this.act("save"); });
      return;
    }
    const list = this.hooks.list();
    this.fill("Orte", false, `${list.length === 0 ? "<p>Merk dir schöne Stellen und gib Vierteln und Straßen einen Namen. Tippen bringt dich hin. Alle in der Stadt sehen sie.</p>" : list.map((place) => `<div class="pl-row"><button type="button" class="pl-go" data-act="fly" data-id="${place.id}"><i style="background:${PLACE_COLORS[place.kind]}"></i><b>${escapeText(place.name)}</b><small>${PLACE_KINDS[place.kind]}</small></button><button type="button" class="tc-small" data-act="edit" data-id="${place.id}">Ändern</button></div>`).join("")}
      ${list.length < PLACES_MAX ? '<button type="button" class="rc-main" data-act="here">Diesen Blick merken</button><p>Viertel oder Straße: lange auf die Karte drücken, dann „Ort“.</p>' : ""}`);
  }

  protected act(name: string, button?: HTMLButtonElement): void {
    const place = this.hooks.list().find((entry) => entry.id === Number(button?.dataset.id));
    if (name === "back") this.show();
    else if (name === "here") this.name({ ...this.hooks.here(), kind: 0 });
    else if (name === "edit" && place) this.name(place);
    else if (name === "fly" && place) {
      this.close();
      this.hooks.fly(place);
    } else if (this.edit) {
      if (name === "kind") {
        this.edit.kind = Number(button!.dataset.kind);
        this.paint();
      } else if (name === "drop") {
        if (this.sure) {
          this.hooks.drop(this.edit.id!);
          this.show();
        } else {
          this.sure = true;
          this.paint();
        }
      } else if (name === "save") {
        const { id, at, kind } = this.edit;
        const text = this.edit.name.trim() || this.root.querySelector("input")!.placeholder;
        if (this.hooks.save(id, text, kind, at)) this.show();
      }
    }
  }
}
