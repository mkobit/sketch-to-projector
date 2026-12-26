import type { BleConfig } from "../types";
import {
  BLE_CHAR_UUID,
  BLE_SERVICE_UUID,
  buildSendImageCommand,
  buildSimpleCommand,
  imageDataToRgb565,
  type PixelSurface,
} from "./protocol";
import type { BleCallbacks, ProjectorTransport } from "./transport";

export type { BleCallbacks };

export class ProjectorBleClient implements ProjectorTransport {
  private device: BluetoothDevice | null = null;
  private characteristic: BluetoothRemoteGATTCharacteristic | null = null;
  private okResolver: ((val: string) => void) | null = null;
  private sending = false;
  private cancelRequested = false;

  constructor(private callbacks: BleCallbacks) {}

  get isSupported(): boolean {
    return typeof navigator !== "undefined" && Boolean(navigator.bluetooth);
  }

  get isConnected(): boolean {
    return Boolean(this.device?.gatt?.connected && this.characteristic);
  }

  get isSending(): boolean {
    return this.sending;
  }

  async connect(scanAll = false): Promise<string> {
    const bluetooth = navigator.bluetooth;
    if (!bluetooth) {
      throw new Error("Web Bluetooth is unavailable in this browser.");
    }

    this.callbacks.onLog(
      scanAll
        ? "Scanning all nearby BLE devices..."
        : "Scanning for projector...",
    );
    const options: RequestDeviceOptions = scanAll
      ? { acceptAllDevices: true, optionalServices: [BLE_SERVICE_UUID] }
      : {
          filters: [{ namePrefix: "smART" }, { services: [BLE_SERVICE_UUID] }],
          optionalServices: [BLE_SERVICE_UUID],
        };

    const device = await bluetooth.requestDevice(options);
    device.addEventListener("gattserverdisconnected", () => {
      this.characteristic = null;
      this.callbacks.onLog("Projector disconnected.");
      this.callbacks.onStatusChange(false);
    });

    this.callbacks.onLog(`Connecting to ${device.name || device.id}...`);
    if (!device.gatt)
      throw new Error("The selected device does not have a GATT server.");
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(BLE_SERVICE_UUID);
    const char = await service.getCharacteristic(BLE_CHAR_UUID);

    await char.startNotifications();
    char.addEventListener("characteristicvaluechanged", (evt: Event) => {
      const target = evt.target as BluetoothRemoteGATTCharacteristic;
      if (!target.value) return;
      const text = new TextDecoder().decode(target.value).trim();
      if (text && !text.startsWith("OK")) {
        this.callbacks.onLog(`← ${text}`);
      }
      if (
        this.okResolver &&
        (text.includes("OK") ||
          text.toLowerCase().includes("done") ||
          text.length > 0)
      ) {
        const resolve = this.okResolver;
        this.okResolver = null;
        resolve(text);
      }
    });

    this.device = device;
    this.characteristic = char;
    const name = device.name || "Projector";
    this.callbacks.onStatusChange(true, name);
    this.callbacks.onLog("Connected and listening for notifications.");
    return name;
  }

  disconnect(): void {
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.characteristic = null;
    this.callbacks.onStatusChange(false);
  }

  cancelTransfer(): void {
    this.cancelRequested = true;
  }

  async sendCommand(cmdId: number, label: string): Promise<void> {
    if (!this.isConnected) throw new Error("Not connected to projector.");
    this.callbacks.onLog(
      `→ ${label} (0x${cmdId.toString(16).padStart(2, "0")})`,
    );
    await this.writePacket(buildSimpleCommand(cmdId));
  }

  async sendFrame(
    imageData: PixelSurface,
    label: string,
    config: BleConfig,
  ): Promise<boolean> {
    if (!this.isConnected || !this.characteristic) {
      throw new Error("Connect to the projector over BLE first.");
    }
    if (this.sending) return false;

    this.sending = true;
    this.cancelRequested = false;
    let linesSent = 0;

    try {
      const rgb565 = imageDataToRgb565(imageData, config.endian);
      const bytesPerLine = config.width * 2;
      const chunk = config.chunkSize;

      const startCmd = buildSendImageCommand(chunk, config.compFlag);
      this.callbacks.onLog(
        `→ Send Image (${config.width}×${config.height}, chunk=${chunk}, flag=${config.compFlag})`,
      );
      this.callbacks.onProgress(0, `Sending ${label}...`);

      const startAck = this.waitForAck(3000);
      await this.writePacket(startCmd);
      await startAck;

      for (let y = 0; y < config.height; y++) {
        if (this.cancelRequested) {
          this.callbacks.onLog("Transfer cancelled.");
          return false;
        }
        const lineStart = y * bytesPerLine;
        const isNearEnd = y >= Math.floor(config.height * 0.92);
        const ackPromise = this.waitForAck(isNearEnd ? 800 : 2500);

        for (let offset = 0; offset < bytesPerLine; offset += chunk) {
          const slice = rgb565.subarray(
            lineStart + offset,
            Math.min(lineStart + offset + chunk, lineStart + bytesPerLine),
          );
          await this.writePacket(slice);
        }

        try {
          await ackPromise;
        } catch (err) {
          if (isNearEnd) {
            this.callbacks.onLog(
              `✓ Frame displayed after line ${y + 1}/${config.height}.`,
            );
            linesSent = config.height;
            this.callbacks.onProgress(100, `Sending ${label} (100%)`);
            break;
          }
          throw err;
        }

        linesSent = y + 1;
        const pct = Math.round((linesSent / config.height) * 100);
        this.callbacks.onProgress(pct, `Sending ${label} (${pct}%)`);
      }

      this.callbacks.onLog(`✓ ${label} projected.`);
      return linesSent >= config.height;
    } finally {
      this.sending = false;
      this.okResolver = null;
    }
  }

  private async writePacket(bytes: Uint8Array): Promise<void> {
    if (!this.characteristic) throw new Error("Not connected");
    const buffer = bytes.slice().buffer;
    if (this.characteristic.writeValueWithoutResponse) {
      await this.characteristic.writeValueWithoutResponse(buffer);
    } else {
      await this.characteristic.writeValue(buffer);
    }
  }

  private waitForAck(timeoutMs: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.okResolver) {
          this.okResolver = null;
          reject(new Error("Timed out waiting for projector response"));
        }
      }, timeoutMs);

      this.okResolver = (val: string) => {
        clearTimeout(timer);
        resolve(val);
      };
    });
  }
}
