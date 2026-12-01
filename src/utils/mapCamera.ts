export type CameraPoint = { x: number; y: number };
export type MapCamera = { tx: number; ty: number; scale: number };
export type CameraWheelEvent = {
  deltaY: number;
  ctrlKey: boolean;
  preventDefault: () => void;
  stopPropagation: () => void;
};
export type CameraPointerEvent = {
  preventDefault: () => void;
  stopPropagation: () => void;
};

export const MIN_MAP_ZOOM = 0.65;
export const MAX_MAP_ZOOM = 4;
export const FIT_MAP_SCALE = 0.5;
export const MAP_VIEW_CENTER: CameraPoint = { x: 425, y: 345 };
export const MAP_ART_CENTER: CameraPoint = { x: 370, y: 690 };

export function clampMapZoom(scale: number) {
  return Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, scale));
}

/** 100% is the fitted board scale; UI zoom is multiplied by the fit scale. */
export function fitMapCamera(scale = 1): MapCamera {
  const zoom = clampMapZoom(scale);
  const effectiveScale = FIT_MAP_SCALE * zoom;
  return {
    tx: MAP_VIEW_CENTER.x - MAP_ART_CENTER.x * effectiveScale,
    ty: MAP_VIEW_CENTER.y - MAP_ART_CENTER.y * effectiveScale,
    scale: zoom,
  };
}

export function zoomMapAt(camera: MapCamera, scale: number, anchor: CameraPoint): MapCamera {
  const nextScale = clampMapZoom(scale);
  const previousEffectiveScale = FIT_MAP_SCALE * camera.scale;
  const nextEffectiveScale = FIT_MAP_SCALE * nextScale;
  const artPoint = {
    x: (anchor.x - camera.tx) / previousEffectiveScale,
    y: (anchor.y - camera.ty) / previousEffectiveScale,
  };
  return {
    tx: anchor.x - artPoint.x * nextEffectiveScale,
    ty: anchor.y - artPoint.y * nextEffectiveScale,
    scale: nextScale,
  };
}

/** Always suppress browser/page zoom for wheel gestures over the map, including Ctrl-pinch. */
export function consumeMapWheel(event: CameraWheelEvent, camera: MapCamera, anchor: CameraPoint): MapCamera {
  event.preventDefault();
  event.stopPropagation();
  const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.004 : 0.0012));
  return zoomMapAt(camera, camera.scale * factor, anchor);
}

/** Keep the pinch focal point under the moving midpoint while zooming and panning. */
export function pinchMapCamera(
  event: CameraPointerEvent,
  cameraAtStart: MapCamera,
  startDistance: number,
  currentDistance: number,
  startMidpoint: CameraPoint,
  currentMidpoint: CameraPoint,
): MapCamera {
  event.preventDefault();
  event.stopPropagation();
  if (startDistance <= 0) return cameraAtStart;
  const scale = clampMapZoom(cameraAtStart.scale * (currentDistance / startDistance));
  const startEffectiveScale = FIT_MAP_SCALE * cameraAtStart.scale;
  const nextEffectiveScale = FIT_MAP_SCALE * scale;
  const artPoint = {
    x: (startMidpoint.x - cameraAtStart.tx) / startEffectiveScale,
    y: (startMidpoint.y - cameraAtStart.ty) / startEffectiveScale,
  };
  return {
    tx: currentMidpoint.x - artPoint.x * nextEffectiveScale,
    ty: currentMidpoint.y - artPoint.y * nextEffectiveScale,
    scale,
  };
}

export function cameraButton(camera: MapCamera, action: "in" | "out" | "100" | "fit", anchor = MAP_VIEW_CENTER): MapCamera {
  if (action === "fit") return fitMapCamera(1);
  if (action === "100") return zoomMapAt(camera, 1, anchor);
  const scale = action === "in" ? camera.scale * 1.2 : camera.scale / 1.2;
  return zoomMapAt(camera, scale, anchor);
}
