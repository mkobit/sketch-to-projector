import { describe, expect, test } from "bun:test";
import { MockProjectorTransport } from "../src/ble/mock";
import type { BleConfig } from "../src/types";

const CONFIG: BleConfig = {
  width: 160,
  height: 128,
  chunkSize: 80,
  compFlag: 1,
  endian: "be",
};

describe("MockProjectorTransport", () => {
  test("streams full 160x128 frame in 80-byte chunks and decodes pixels", async () => {
    const progressEvents: number[] = [];
    const logs: string[] = [];
    const mock = new MockProjectorTransport({
      onStatusChange: () => {},
      onLog: (m) => logs.push(m),
      onProgress: (pct) => progressEvents.push(pct),
    });

    await mock.connect();
    expect(mock.isConnected).toBe(true);

    const data = new Uint8ClampedArray(160 * 128 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = 255;
    }
    // Paint pixel (0, 0) pure red
    data[0] = 255;
    data[1] = 0;
    data[2] = 0;

    const ok = await mock.sendFrame(
      { width: 160, height: 128, data },
      "Step 1",
      CONFIG,
    );
    expect(ok).toBe(true);
    expect(mock.framesReceived).toBe(1);
    // 1 header packet + 128 lines * (320 / 80 = 4 packets per line) = 513 packets
    expect(mock.packetsReceived).toBe(1 + 128 * 4);
    expect(progressEvents.at(-1)).toBe(100);
    expect(mock.lastFrameRgba?.[0]).toBe(255);
    expect(mock.lastFrameRgba?.[1]).toBe(0);
    expect(mock.lastFrameRgba?.[2]).toBe(0);
    expect(logs.some((l) => l.includes("DONE"))).toBe(true);
  });

  test("rejects frame transfer when disconnected", async () => {
    const mock = new MockProjectorTransport({
      onStatusChange: () => {},
      onLog: () => {},
      onProgress: () => {},
    });
    const surface = {
      width: 160,
      height: 128,
      data: new Uint8ClampedArray(160 * 128 * 4),
    };
    await expect(mock.sendFrame(surface, "Step 1", CONFIG)).rejects.toThrow();
  });
});
