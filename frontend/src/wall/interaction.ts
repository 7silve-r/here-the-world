// Hover/focus are visual only. Activation is the sole entry to geometry changes.
export function activateSlot(
  selectedSlot: string | null,
  slot: string,
  canOpen = true,
) {
  return { selectedSlot: slot, open: canOpen && selectedSlot === slot };
}

export type WallAction = "center" | "explore" | "clear" | "retry";
export function requestWallAction(action: WallAction) {
  window.dispatchEvent(new CustomEvent("htw:wall-action", { detail: action }));
}
