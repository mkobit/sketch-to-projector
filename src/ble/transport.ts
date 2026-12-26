import type { BleConfig } from "../types";
import type { PixelSurface } from "./protocol";

export interface BleCallbacks {
  onStatusChange: (connected: boolean, deviceName?: string) => void;
  onLog: (message: string) => void;
  onProgress: (percent: number, label: string) => void;
}

export interface ProjectorTransport {
  readonly isSupported: boolean;
  readonly isConnected: boolean;
  readonly isSending: boolean;
  connect(scanAll?: boolean): Promise<string>;
  disconnect(): void;
  cancelTransfer(): void;
  sendCommand(cmdId: number, label: string): Promise<void>;
  sendFrame(
    imageData: PixelSurface,
    label: string,
    config: BleConfig,
  ): Promise<boolean>;
}
