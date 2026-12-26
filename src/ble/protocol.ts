import type { Endianness } from "../types";

export const BLE_SERVICE_UUID = "0000ffe0-0000-1000-8000-00805f9b34fb";
export const BLE_CHAR_UUID = "0000ffe3-0000-1000-8000-00805f9b34fb";

export const CMD_SEND_IMAGE = 0x01;
export const CMD_NEXT_STEP = 0x05;
export const CMD_PREV_STEP = 0x06;
export const CMD_REPLAY_STEP = 0x07;
export const CMD_BRIGHTNESS = 0x0f;
export const CMD_SEND_PARTIAL = 0x17;

export interface PixelSurface {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export function buildSendImageCommand(
  chunkSize: number,
  compFlag: number,
): Uint8Array {
  return new Uint8Array([
    CMD_SEND_IMAGE,
    0x00,
    0x00,
    0x00,
    chunkSize & 0xff,
    0x00,
    compFlag & 0xff,
    0x00,
  ]);
}

export function buildSimpleCommand(cmdId: number): Uint8Array {
  return new Uint8Array([
    cmdId & 0xff,
    0x00,
    0x00,
    0x00,
    0x00,
    0x00,
    0x00,
    0x00,
  ]);
}

export function imageDataToRgb565(
  imageData: PixelSurface,
  endian: Endianness,
): Uint8Array {
  const { width, height, data } = imageData;
  const out = new Uint8Array(width * height * 2);
  const bigEndian = endian === "be";

  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const rgb565 = ((r & 0xf8) << 8) | ((g & 0xfc) << 3) | (b >> 3);
    if (bigEndian) {
      out[i * 2] = (rgb565 >> 8) & 0xff;
      out[i * 2 + 1] = rgb565 & 0xff;
    } else {
      out[i * 2] = rgb565 & 0xff;
      out[i * 2 + 1] = (rgb565 >> 8) & 0xff;
    }
  }
  return out;
}

export function rgb565ToRgba(
  bytes: Uint8Array,
  width: number,
  height: number,
  endian: Endianness,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const bigEndian = endian === "be";
  const count = Math.min(width * height, Math.floor(bytes.length / 2));

  for (let i = 0; i < count; i++) {
    const rgb565 = bigEndian
      ? (bytes[i * 2] << 8) | bytes[i * 2 + 1]
      : bytes[i * 2] | (bytes[i * 2 + 1] << 8);
    const r5 = (rgb565 >> 11) & 0x1f;
    const g6 = (rgb565 >> 5) & 0x3f;
    const b5 = rgb565 & 0x1f;

    out[i * 4] = (r5 << 3) | (r5 >> 2);
    out[i * 4 + 1] = (g6 << 2) | (g6 >> 4);
    out[i * 4 + 2] = (b5 << 3) | (b5 >> 2);
    out[i * 4 + 3] = 255;
  }
  return out;
}
