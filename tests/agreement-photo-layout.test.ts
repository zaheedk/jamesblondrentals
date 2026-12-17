import { describe, expect, test } from "bun:test";
import { fitInCell, nextTurn, scaledSize, turnedSize } from "../src/lib/agreement-photo-layout";

const ratio = (s: { width: number; height: number }) => s.width / s.height;

describe("rental agreement PDF photos", () => {
  test("a portrait photo keeps its proportions instead of filling a landscape cell", () => {
    const fitted = fitInCell({ width: 450, height: 800 }, 60, 80);
    expect(ratio(fitted)).toBeCloseTo(450 / 800, 5);
    expect(fitted.height).toBeCloseTo(80, 5);
    expect(fitted.width).toBeLessThan(60);
    expect(fitted.offsetX).toBeCloseTo((60 - fitted.width) / 2, 5);
  });

  test("a landscape photo uses the full cell width and keeps its proportions", () => {
    const fitted = fitInCell({ width: 800, height: 450 }, 60, 80);
    expect(fitted.width).toBeCloseTo(60, 5);
    expect(ratio(fitted)).toBeCloseTo(800 / 450, 5);
    expect(fitted.offsetX).toBe(0);
  });

  test("turning a sideways photo swaps its width and height", () => {
    expect(turnedSize({ width: 450, height: 800 }, 270)).toEqual({ width: 800, height: 450 });
    expect(turnedSize({ width: 450, height: 800 }, 180)).toEqual({ width: 450, height: 800 });
  });

  test("turns step in quarter turns both ways and wrap round", () => {
    expect(nextTurn(0, -1)).toBe(270);
    expect(nextTurn(270, 1)).toBe(0);
    expect(nextTurn(undefined, 1)).toBe(90);
  });

  test("photos are shrunk to the size limit but never enlarged", () => {
    expect(scaledSize({ width: 1080, height: 1920 }, 1000)).toEqual({ width: 563, height: 1000 });
    expect(scaledSize({ width: 400, height: 300 }, 1000)).toEqual({ width: 400, height: 300 });
  });
});
