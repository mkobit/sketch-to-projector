---
name: ble-protocol
description: Hardware-verified BLE GATT protocol, RGB565 packing, chunking, and mock transport testing rules for Sketch to Projector.
---

# Sketch to Projector BLE Protocol

## GATT Endpoints
- **Service UUID**: `0000ffe0-0000-1000-8000-00805f9b34fb`
- **Characteristic UUID**: `0000ffe3-0000-1000-8000-00805f9b34fb` (Write Without Response + Notify)
- **Advertising note**: Hardware stops advertising while another phone/app holds an active GATT connection.

## 8-Byte Commands
| Command | Byte 0 | Payload |
| --- | --- | --- |
| Send Image | `0x01` | `[0x01, 0x00, 0x00, 0x00, chunkSize, 0x00, compFlag, 0x00]` |
| Next Step | `0x05` | `[0x05, 0, 0, 0, 0, 0, 0, 0]` |
| Prev Step | `0x06` | `[0x06, 0, 0, 0, 0, 0, 0, 0]` |
| Replay Step | `0x07` | `[0x07, 0, 0, 0, 0, 0, 0, 0]` |
| Brightness | `0x0F` | `[0x0F, level, 0, 0, 0, 0, 0, 0]` |

## Image Transfer Rules
1. Frame dimensions: `160 × 128` (or `160 × 120` fallback), **RGB565** (2 bytes/pixel = 320 bytes/line).
2. Default endianness is big-endian (`"be"`), chunk size `80` bytes (`0x50`, 4 packets per line), `compFlag = 1`.
3. Send the 8-byte `Send Image` header and wait for ASCII `OK` notification.
4. For each scanline `y = 0..height-1`, write `bytesPerLine` in `chunkSize` slices and wait for `OK`.
5. **Trailing ACK quirk**: Near the end of the frame (`y >= 92%`), hardware may display the image and emit `"DONE"` or stop sending `OK`. Treat a short timeout near the end as a completed frame rather than an error.

## Testing Without Hardware
- Unit tests: use `MockProjectorTransport` (`src/ble/mock.ts`) with `bun test` (`tests/protocol.test.ts`, `tests/mock-ble.test.ts`).
- Browser manual/E2E testing: open `/?mock=1` to bind `MockProjectorTransport` to the Connect/Project buttons.
