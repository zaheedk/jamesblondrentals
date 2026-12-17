import { describe, expect, test } from "bun:test";
import JSZip from "jszip";
import { batchZipName, buildPhotoZip, zipEntryName } from "../src/lib/photo-batch-download";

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
});
