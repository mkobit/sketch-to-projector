export type InputMode = "svg" | "photo";
export type StrokeOrder = "macro" | "top" | "left";
export type HighlightPalette = "red-gray" | "blue-gray" | "bw";
export type Endianness = "be" | "le";

export interface StepFrame {
  label: string;
  imageData: ImageData;
  isColor: boolean;
}

export interface GalleryItem {
  id: string;
  title: string;
  emoji: string;
  file: string;
}

export interface BleConfig {
  width: number;
  height: number;
  chunkSize: number;
  compFlag: number;
  endian: Endianness;
}

export interface PhotoOptions {
  numSteps: number;
  threshold: number;
  bgCutoff: number;
  smoothPasses: number;
  minSpeckle: number;
  zoom: number;
  isolateSubject: boolean;
  thinEdges: boolean;
  includeColorStep: boolean;
  thickness: number;
  order: StrokeOrder;
  palette: HighlightPalette;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
}
