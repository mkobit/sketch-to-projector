// Web Bluetooth methods used by the projector client.
interface Navigator {
  readonly bluetooth?: {
    requestDevice(options: RequestDeviceOptions): Promise<BluetoothDevice>;
  };
}

type RequestDeviceOptions = (
  | { acceptAllDevices: true }
  | { filters: Array<{ namePrefix: string } | { services: string[] }> }
) & { optionalServices?: string[] };

interface BluetoothDevice extends EventTarget {
  readonly id: string;
  readonly name?: string;
  readonly gatt?: BluetoothRemoteGATTServer;
}

interface BluetoothRemoteGATTServer {
  readonly connected: boolean;
  connect(): Promise<BluetoothRemoteGATTServer>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<{
    getCharacteristic(uuid: string): Promise<BluetoothRemoteGATTCharacteristic>;
  }>;
}

interface BluetoothRemoteGATTCharacteristic extends EventTarget {
  readonly value?: DataView;
  startNotifications(): Promise<BluetoothRemoteGATTCharacteristic>;
  writeValueWithoutResponse?(buffer: BufferSource): Promise<void>;
  writeValue(buffer: BufferSource): Promise<void>;
}
