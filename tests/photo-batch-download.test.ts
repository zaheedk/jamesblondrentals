import { describe, expect, test } from "bun:test";
import JSZip from "jszip";
import { batchZipName, buildPhotoZip, galleryTurnForPath, saveBatchTurns, zipEntryName } from "../src/lib/photo-batch-download";

describe("photo batch zip download", () => {
  test("the zip is named after the reservation, rego and NZ batch date", () => {
    // 10 Nov 2026 07:49 pm NZDT
    const sortKey = Date.UTC(2026, 10, 10, 6, 49);
    expect(batchZipName({ reservationNo: "34057", rego: "MCU53", batchId: `batch-${sortKey}`, sortKey })).toBe("Photos-34057-MCU53-2026-11-10.zip");
    expect(batchZipName({ reservationNo: "34057", rego: "", batchId: "legacy-flat" })).toBe("Photos-34057.zip");
  });

  test("every photo of the batch is in the zip, in order, with its own bytes", async () => {
    const photos = [
      { name: "front.jpg", blob: new Blob(["aaa"]) },
      { name: "front.jpg", blob: new Blob(["bbbb"]) },
      { name: "rear view.png", blob: new Blob(["cc"]), turned: true },
    ];
    const zip = await JSZip.loadAsync(await (await buildPhotoZip(photos)).arrayBuffer());
    const names = Object.keys(zip.files).sort();
    expect(names).toEqual(["001-front.jpg", "002-front.jpg", "003-rear-view.jpg"]);
    expect(await zip.file("001-front.jpg")!.async("string")).toBe("aaa");
    expect(await zip.file("002-front.jpg")!.async("string")).toBe("bbbb");
  });

  test("a turned photo is saved as a JPEG; an untouched one keeps its name", () => {
    expect(zipEntryName(0, "photo-1.webp", true)).toBe("001-photo-1.jpg");
    expect(zipEntryName(11, "photo-1.webp")).toBe("012-photo-1.webp");
  });

  test("a turn chosen in the gallery is found again from the photo's storage path", () => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    saveBatchTurns({ reservationNo: "34057", rego: "MCU53", batchId: "batch-1" }, { "a.jpg": 270 });
    saveBatchTurns({ reservationNo: "34057", rego: "MCU53", batchId: "legacy-rego" }, { "old.jpg": 90 });
    expect(galleryTurnForPath("34057/MCU53/batch-1/a.jpg")).toBe(270);
    expect(galleryTurnForPath("34057/MCU53/batch-1/b.jpg")).toBe(0);
    expect(galleryTurnForPath("34057/MCU53/old.jpg")).toBe(90);
    expect(galleryTurnForPath("34058/MCU53/batch-1/a.jpg")).toBe(0);
  });
});
