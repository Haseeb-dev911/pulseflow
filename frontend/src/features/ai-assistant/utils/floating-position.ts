export interface FloatingPosition {
  x: number;
  y: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export const FLOATING_BUTTON_SIZE = 56;
export const VIEWPORT_MARGIN = 16;
export const DRAG_CLICK_THRESHOLD_PX = 6;

/**
 * Clamps the floating button coordinates inside viewport bounds with a safe margin
 * so dragging or resizing never pushes the control off-screen.
 */
export function clampButtonPosition(
  pos: FloatingPosition,
  viewport: ViewportSize,
  buttonSize = FLOATING_BUTTON_SIZE,
  margin = VIEWPORT_MARGIN
): FloatingPosition {
  const maxX = Math.max(margin, viewport.width - buttonSize - margin);
  const maxY = Math.max(margin, viewport.height - buttonSize - margin);

  return {
    x: Math.min(Math.max(margin, Math.round(pos.x)), maxX),
    y: Math.min(Math.max(margin, Math.round(pos.y)), maxY),
  };
}

export function getDefaultButtonPosition(
  viewport: ViewportSize,
  buttonSize = FLOATING_BUTTON_SIZE,
  margin = 24
): FloatingPosition {
  return clampButtonPosition(
    {
      x: viewport.width - buttonSize - margin,
      y: viewport.height - buttonSize - margin,
    },
    viewport,
    buttonSize,
    VIEWPORT_MARGIN
  );
}

export function isDragMovement(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  thresholdPx = DRAG_CLICK_THRESHOLD_PX
): boolean {
  const dx = currentX - startX;
  const dy = currentY - startY;
  return Math.hypot(dx, dy) > thresholdPx;
}

/**
 * Computes an anchored panel bounding box near the draggable launcher button,
 * automatically flipping left/right or up/down to stay inside the viewport.
 */
export function computePanelCoordinates(
  buttonPos: FloatingPosition,
  viewport: ViewportSize,
  buttonSize = FLOATING_BUTTON_SIZE
): { left: number; top: number; width: number; height: number } {
  const margin = 12;
  const panelWidth = Math.min(410, Math.max(280, viewport.width - margin * 2));
  const panelHeight = Math.min(580, Math.max(320, viewport.height - 96));

  const buttonCenterX = buttonPos.x + buttonSize / 2;
  const openToLeft = buttonCenterX > viewport.width / 2;

  const rawLeft = openToLeft
    ? buttonPos.x + buttonSize - panelWidth
    : buttonPos.x;
  const left = Math.min(
    Math.max(margin, Math.round(rawLeft)),
    Math.max(margin, viewport.width - panelWidth - margin)
  );

  const spaceAbove = buttonPos.y - margin;
  const spaceBelow = viewport.height - (buttonPos.y + buttonSize) - margin;
  const openAbove = spaceAbove >= panelHeight || spaceAbove >= spaceBelow;

  const rawTop = openAbove
    ? buttonPos.y - panelHeight - 12
    : buttonPos.y + buttonSize + 12;

  const top = Math.min(
    Math.max(margin, Math.round(rawTop)),
    Math.max(margin, viewport.height - panelHeight - margin)
  );

  return { left, top, width: panelWidth, height: panelHeight };
}
