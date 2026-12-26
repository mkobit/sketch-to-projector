import type { BleConfig } from "../types";
import {
  buildSendImageCommand,
  buildSimpleCommand,
  imageDataToRgb565,
  rgb565ToRgba,
  type PixelSurface,
} from "./protocol";
import type { BleCallbacks, ProjectorTransport } from "./transport";

export interface MockTransportOptions {
  lineDelayMs?: number;
  deviceName?: string;
}

export class MockProjectorTransport implements ProjectorTransport {
  private connected = false;
  private sending = false;
  private cancelRequested = false;
  private readonly lineDelayMs: number;
  private readonly deviceName: string;

  public packetsReceived = 0;
  public framesReceived = 0;
  public lastCommand: Uint8Array | null = null;
  public lastFrameRgb565: Uint8Array | null = null;
  public lastFrameRgba: Uint8ClampedArray | null = null;

  constructor(
    private callbacks: BleCallbacks,
    options: MockTransportOptions = {},
  ) {
    this.lineDelayMs = options.lineDelayMs ?? 0;
    this.deviceName = options.deviceName ?? "Mock Projector (Sim)";
  }

  get isSupported(): boolean {
    return true;
  }

  get isConnected(): boolean {
    return this.connected;
  }

  get isSending(): boolean {
    return this.sending;
  }

  async connect(): Promise<string> {
    this.connected = true;
    this.callbacks.onStatusChange(true, this.deviceName);
    this.callbacks.onLog(`[MOCK] Connected to ${this.deviceName}.`);
    return this.deviceName;
  }

  disconnect(): void {
    this.connected = false;
    this.callbacks.onStatusChange(false);
    this.callbacks.onLog("[MOCK] Disconnected.");
  }

  cancelTransfer(): void {
    this.cancelRequested = true;
  }

  async sendCommand(cmdId: number, label: string): Promise<void> {
    if (!this.connected) throw new Error("Not connected to projector.");
    this.lastCommand = buildSimpleCommand(cmdId);
    this.packetsReceived += 1;
    this.callbacks.onLog(
      `[MOCK] → ${label} (0x${cmdId.toString(16).padStart(2, "0")})`,
    );
  }

  async sendFrame(
    imageData: PixelSurface,
    label: string,
    config: BleConfig,
  ): Promise<boolean> {
    if (!this.connected) {
      throw new Error("Connect to the projector over BLE first.");
    }
    if (this.sending) return false;

    this.sending = true;
    this.cancelRequested = false;

    try {
      const rgb565 = imageDataToRgb565(imageData, config.endian);
      const bytesPerLine = config.width * 2;
      const chunk = config.chunkSize;
      const received = new Uint8Array(config.width * config.height * 2);

      this.lastCommand = buildSendImageCommand(chunk, config.compFlag);
      this.packetsReceived += 1;
      this.callbacks.onLog(
        `[MOCK] → Send Image (${config.width}×${config.height}, chunk=${chunk}, flag=${config.compFlag})`,
      );
      this.callbacks.onProgress(0, `Sending ${label}...`);

      for (let y = 0; y < config.height; y++) {
        if (this.cancelRequested) {
          this.callbacks.onLog("[MOCK] Transfer cancelled.");
          return false;
        }
        const lineStart = y * bytesPerLine;
        for (let offset = 0; offset < bytesPerLine; offset += chunk) {
          const end = Math.min(
            lineStart + offset + chunk,
            lineStart + bytesPerLine,
          );
          received.set(
            rgb565.subarray(lineStart + offset, end),
            lineStart + offset,
          );
          this.packetsReceived += 1;
        }
        if (this.lineDelayMs > 0) {
          await new Promise((r) => setTimeout(r, this.lineDelayMs));
        }
        const pct = Math.round(((y + 1) / config.height) * 100);
        this.callbacks.onProgress(pct, `Sending ${label} (${pct}%)`);
      }

      this.lastFrameRgb565 = received;
      this.lastFrameRgba = rgb565ToRgba(
        received,
        config.width,
        config.height,
        config.endian,
      );
      this.framesReceived += 1;
      this.callbacks.onLog(`[MOCK] ← DONE (${label} decoded)`);
      return true;
    } finally {
      this.sending = false;
    }
  }
}
