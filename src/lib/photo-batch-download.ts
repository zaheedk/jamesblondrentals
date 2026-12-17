// Remembered photo turns and zip download for a batch of inspection photos.
import JSZip from "jszip";
import { turnedSize, type QuarterTurn } from "@/lib/agreement-photo-layout";

export interface BatchIdentity {
  reservationNo: string;
  rego: string;
  batchId: string;
}

const clean = (value: string) => value.trim().replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");

const turnsKey = (batch: BatchIdentity) =>
  `gallery-photo-turns:${[batch.reservationNo, batch.rego, batch.batchId].map((part) => part.trim().toUpperCase()).join("/")}`;

const isTurn = (value: unknown): value is QuarterTurn => value === 0 || value === 90 || value === 180 || value === 270;

/** Turns are kept per photo file name within one batch. */
export const loadBatchTurns = (batch: BatchIdentity): Record<string, QuarterTurn> => {
  try {
    const saved = JSON.parse(localStorage.getItem(turnsKey(batch)) || "{}");
    if (!saved || typeof saved !== "object") return {};
    return Object.fromEntries(Object.entries(saved).filter(([, turn]) => isTurn(turn))) as Record<string, QuarterTurn>;
  } catch {
    return {};
  }
};

export const saveBatchTurns = (batch: BatchIdentity, turns: Record<string, QuarterTurn>) => {
  try {
    localStorage.setItem(turnsKey(batch), JSON.stringify(turns));
  } catch {
    // Storage unavailable: the turns still apply for this visit.
  }
};

/**
 * The turn chosen in the photo gallery for a stored photo, from its storage path:
 * {reservation}/{rego}/{batch}/{file}, {reservation}/{rego}/{file} or {reservation}/{file}.
 */
export const galleryTurnForPath = (path: string): QuarterTurn => {
  const parts = path.split("/").filter(Boolean);
  const file = parts.pop();
  if (!file || parts.length < 1 || parts.length > 3) return 0;
  const [reservationNo, rego = "", batchId] = parts;
  const batch = { reservationNo, rego, batchId: batchId ?? (parts.length === 2 ? "legacy-rego" : "legacy-flat") };
  return loadBatchTurns(batch)[file] ?? 0;
};

/** Photos-34057-MCU53-2026-11-10.zip; parts that are missing are left out. */
export const batchZipName = (batch: BatchIdentity & { sortKey?: number }): string => {
  const date = batch.sortKey ? new Date(batch.sortKey) : null;
  const day = date && !isNaN(date.getTime())
    ? new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland" }).format(date)
    : "";
  return `${["Photos", clean(batch.reservationNo), clean(batch.rego), day].filter(Boolean).join("-")}.zip`;
};

/** Numbered so the zip keeps the on-screen order and no two entries share a name. */
export const zipEntryName = (index: number, name: string, turned = false): string => {
  const safe = clean(name) || "photo";
  const base = turned ? `${safe.replace(/\.[a-zA-Z0-9]+$/, "")}.jpg` : safe;
  return `${String(index + 1).padStart(3, "0")}-${base}`;
};

export interface ZipPhoto {
  name: string;
  blob: Blob;
  turned?: boolean;
}

export const buildPhotoZip = async (photos: ZipPhoto[]): Promise<Blob> => {
  const zip = new JSZip();
  // Entries are added from raw bytes: photos are already compressed, so they are stored as-is.
  for (const [index, photo] of photos.entries()) {
    zip.file(zipEntryName(index, photo.name, photo.turned), await photo.blob.arrayBuffer());
  }
  return zip.generateAsync({ type: "blob", compression: "STORE" });
};

/** Redraws a photo with the chosen quarter turn at its full size. */
export const turnPhotoBlob = async (blob: Blob, turn: QuarterTurn): Promise<Blob> => {
  if (!turn) return blob;
  const source = await createImageBitmap(blob, { imageOrientation: "from-image" });
  try {
    const out = turnedSize({ width: source.width, height: source.height }, turn);
    const canvas = document.createElement("canvas");
    canvas.width = out.width;
    canvas.height = out.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Photo could not be turned");
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate((turn * Math.PI) / 180);
    ctx.drawImage(source, -source.width / 2, -source.height / 2);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((result) => (result ? resolve(result) : reject(new Error("Photo could not be turned"))), "image/jpeg", 0.92));
  } finally {
    source.close();
  }
};

export const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
};
