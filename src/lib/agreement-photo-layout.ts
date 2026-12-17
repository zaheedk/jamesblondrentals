// Sizing rules for inspection photos in the rental agreement PDF.
// Photos keep their own proportions; nothing is stretched to fill a cell.

export type QuarterTurn = 0 | 90 | 180 | 270;

export interface Size {
  width: number;
  height: number;
}

/** Next clockwise (dir 1) or anticlockwise (dir -1) quarter turn. */
export const nextTurn = (turn: number = 0, dir: 1 | -1 = 1): QuarterTurn =>
  ((((turn + dir * 90) % 360) + 360) % 360) as QuarterTurn;

/** Size of an image once it has been turned. */
export const turnedSize = (size: Size, turn: number = 0): Size =>
  turn % 180 === 0 ? { ...size } : { width: size.height, height: size.width };

/** Shrinks (never enlarges) so the longest side is at most maxDim. */
export const scaledSize = (size: Size, maxDim: number): Size => {
  const longest = Math.max(size.width, size.height);
  if (!longest || longest <= maxDim) return { ...size };
  const scale = maxDim / longest;
  return { width: Math.round(size.width * scale), height: Math.round(size.height * scale) };
};

/**
 * Fits a photo into a cell of fixed width and limited height, keeping its
 * proportions. Narrow photos are centred horizontally with offsetX.
 */
export const fitInCell = (photo: Size, cellWidth: number, maxHeight: number): Size & { offsetX: number } => {
  if (!photo.width || !photo.height) return { width: cellWidth, height: maxHeight, offsetX: 0 };
  const scale = Math.min(cellWidth / photo.width, maxHeight / photo.height);
  const width = photo.width * scale;
  return { width, height: photo.height * scale, offsetX: (cellWidth - width) / 2 };
};

const turnsKey = (reference: string) => `ra-photo-turns:${reference.trim().toUpperCase()}`;

export const loadPhotoTurns = (reference: string): Record<string, QuarterTurn> => {
  try {
    const saved = JSON.parse(localStorage.getItem(turnsKey(reference)) || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
};

export const savePhotoTurns = (reference: string, turns: Record<string, QuarterTurn>) => {
  try {
    localStorage.setItem(turnsKey(reference), JSON.stringify(turns));
  } catch {
    // Storage unavailable: the turns still apply for this visit.
  }
};
