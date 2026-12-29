/** Buttons at the top of the ride displays: words on a wide screen, only the picture on a phone (0.222). */
const PICTURES = {
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.6"/>',
  exit: '<path d="M6 6l12 12M18 6 6 18"/>',
  spot: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.800 12 21 12 21Z"/><path d="M9.500 9.500h5M12.500 7.200l2.300 2.300-2.300 2.300"/>',
  lineup: '<path d="M7 21V4M7 5l10 3.200L7 11.500"/><path d="M3 21c2 0 2-1.200 4-1.200s2 1.200 4 1.200 2-1.200 4-1.200 2 1.200 4 1.200"/>',
  tow: '<path d="M3 17h8l3-4h4l3 4M11 13l-2-4M8 9h3"/><path d="M2 20.500h11M17 20.500h4"/>',
  summit: '<path d="M3 20 10 8l3 5 2-3 6 10ZM10 8V3l5 2-5 2"/>',
  flag: '<path d="M6 21V4M6 5h11l-3 4 3 4H6"/><path d="M18 17v5M15.500 19.500h5"/>',
} as const;
export type RidePicture = keyof typeof PICTURES;

export function rideButtonInner(picture: RidePicture, label: string): string {
  return `<svg class="ride-pic" viewBox="0 0 24 24" aria-hidden="true">${PICTURES[picture]}</svg><span class="ride-word">${label}</span>`;
}

/** Changes the word without losing the picture. */
export function setRideButton(button: HTMLElement | null, label: string): void {
  const word = button?.querySelector(".ride-word");
  if (!button || !word || word.textContent === label) return;
  word.textContent = label;
  button.setAttribute("aria-label", label);
}
