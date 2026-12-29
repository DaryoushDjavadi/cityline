/** Where the wedding is held. */
import { Sheet } from "./sheet.ts";
import "./photo.css";

export interface WedPlace { name: string; x: number; z: number }

export class WedSheet extends Sheet {
  private places: WedPlace[] = [];
  private pick: (place: WedPlace) => string | null = () => null;

  constructor() { super("Hochzeit"); }

  /** `pick` answers with what is in the way, null = the bells are ringing. */
  show(name: string, places: WedPlace[], pick: (place: WedPlace) => string | null): void {
    this.places = places;
    this.pick = pick;
    this.reveal();
    this.paint(name);
  }

  private paint(name: string, problem = ""): void {
    const body = this.fill("Wo feiert ihr?", false, `<p></p>${this.places.map((place, i) => `<button type="button" class="fe-row" data-act="pick" data-i="${i}"><b>${place.name}</b><strong>Hier!</strong></button>`).join("")}`);
    body.querySelector("p")!.textContent = problem || (this.places.length ? `Such den schönsten Platz für dich und ${name} aus. Gäste, Torte und Blumen kommen von allein.` : "In der Stadt ist gerade nirgends genug Platz. Ihr braucht eine freie Wiese oder einen Strand, zwei mal zwei Felder groß.");
    body.dataset.name = name;
  }

  protected act(act: string, button: HTMLButtonElement): void {
    if (act !== "pick") return;
    const problem = this.pick(this.places[Number(button.dataset.i)]!);
    if (problem) this.paint(this.root.querySelector<HTMLElement>(".rc-body")!.dataset.name ?? "", problem);
    else this.close();
  }
}
