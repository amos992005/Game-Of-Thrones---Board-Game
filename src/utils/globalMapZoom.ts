export type MapZoomShortcut = "in" | "out" | "fit";

export function mapZoomShortcut(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">): MapZoomShortcut | null {
  if ((!event.ctrlKey && !event.metaKey) || event.altKey) return null;
  if (event.key === "+" || event.key === "=" || event.key === "Add") return "in";
  if (event.key === "-" || event.key === "_" || event.key === "Subtract") return "out";
  if (event.key === "0" || event.key === "Numpad0") return "fit";
  return null;
}

export function isBrowserZoomWheel(event: Pick<WheelEvent, "ctrlKey" | "metaKey">): boolean {
  return event.ctrlKey || event.metaKey;
}

export function mapGestureDelta(previousScale: number, currentScale: number): number | null {
  if (previousScale <= 0 || currentScale <= 0 || previousScale === currentScale) return null;
  return -Math.log(currentScale / previousScale) / 0.004;
}

export function viewportCompensationFactor(previousScale: number, nextScale: number, previousDpr: number, nextDpr: number): number {
  if (previousScale <= 0 || nextScale <= 0 || previousDpr <= 0 || nextDpr <= 0) return 1;
  return (previousScale / nextScale) * (previousDpr / nextDpr);
}

export function preventBrowserZoom(event: { preventDefault: () => void; stopPropagation: () => void }) {
  event.preventDefault();
  event.stopPropagation();
}
