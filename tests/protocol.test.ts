import { describe, expect, test } from "bun:test";
import {
  CMD_NEXT_STEP,
  CMD_SEND_IMAGE,
  buildSendImageCommand,
  buildSimpleCommand,
  imageDataToRgb565,
  rgb565ToRgba,
} from "../src/ble/protocol";

describe("BLE protocol helpers", () => {
  test("buildSendImageCommand packs 8-byte header with chunk size and comp flag", () => {
    const cmd = buildSendImageCommand(80, 1);
    expect(Array.from(cmd)).toEqual([CMD_SEND_IMAGE, 0, 0, 0, 0x50, 0, 1, 0]);
  });

  test("buildSimpleCommand packs 8-byte command", () => {
    const cmd = buildSimpleCommand(CMD_NEXT_STEP);
    expect(Array.from(cmd)).toEqual([0x05, 0, 0, 0, 0, 0, 0, 0]);
  });

  test("RGB565 round-trip preserves pure primaries in big-endian and little-endian", () => {
    const surface = {
      width: 4,
      height: 1,
      data: new Uint8ClampedArray([
        255,
        0,
        0,
        255, // red
        0,
        255,
        0,
        255, // green
        0,
        0,
        255,
        255, // blue
        255,
        255,
        255,
        255, // white
      ]),
    };

    for (const endian of ["be", "le"] as const) {
      const encoded = imageDataToRgb565(surface, endian);
      expect(encoded.length).toBe(8);
      const decoded = rgb565ToRgba(encoded, 4, 1, endian);
      expect(Array.from(decoded)).toEqual(Array.from(surface.data));
    }
  });
});
