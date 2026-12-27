import { ProjectorBleClient } from "./ble/client";
import { MockProjectorTransport } from "./ble/mock";
import type { ProjectorTransport } from "./ble/transport";
import { createControls } from "./components/controls";
import { createHeader } from "./components/header";
import { createStage } from "./components/stage";
import { showToast } from "./components/toast";
import { processPhotoToSteps } from "./imaging/photoToSteps";
import { rasterizeLayeredSvg } from "./svg/parser";
import { validateLayeredSvg } from "./svg/validate";
import type {
  BleConfig,
  GalleryItem,
  InputMode,
  PhotoOptions,
  StepFrame,
} from "./types";
import {
  WakeLockController,
  registerServiceWorker,
  setupInstallPrompt,
} from "./utils/pwa";

const isMockMode =
  new URLSearchParams(window.location.search).get("mock") === "1";

const state = {
  mode: "svg" as InputMode,
  kidMode: false,
  sourceName: "",
  photoName: "",
  currentSvgText: "",
  sourceCanvas: document.createElement("canvas"),
  hasPhoto: false,
  frames: [] as StepFrame[],
  currentStep: 0,
  autoSend: true,
  bleConfig: {
    width: 160,
    height: 128,
    chunkSize: 80,
    compFlag: 1,
    endian: "be",
  } as BleConfig,
  options: {
    numSteps: 8,
    threshold: 170,
    bgCutoff: 40,
    smoothPasses: 2,
    minSpeckle: 4,
    zoom: 1.0,
    isolateSubject: true,
    thinEdges: true,
    includeColorStep: true,
    thickness: 1,
    order: "macro",
    palette: "red-gray",
    rotation: 0,
    flipX: false,
    flipY: false,
  } as PhotoOptions,
};

let headerRef: ReturnType<typeof createHeader>;
let controlsRef: ReturnType<typeof createControls>;
let stageRef: ReturnType<typeof createStage>;
let triggerPwaInstall: (() => Promise<boolean>) | null = null;

const wakeLock = new WakeLockController();
let sourceRequest = 0;
let previewRequest = 0;
let previewBusy = false;
let connecting = false;
let projectorBusy = false;

const bleCallbacks = {
  onStatusChange(connected: boolean, name?: string) {
    headerRef.setBleStatus(connected, name);
    updateProjectorControls();
    if (connected) {
      void wakeLock.acquire();
    } else {
      ble.cancelTransfer();
      void wakeLock.release();
      showToast("Projector disconnected", "warn");
    }
  },
  onLog(msg: string) {
    controlsRef.appendLog(msg);
  },
  onProgress(pct: number) {
    stageRef.updateTransferProgress(pct);
  },
};

const ble: ProjectorTransport = isMockMode
  ? new MockProjectorTransport(bleCallbacks, { lineDelayMs: 4 })
  : new ProjectorBleClient(bleCallbacks);

function applyTheme(dark: boolean) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  headerRef.setThemeIcon(dark);
  try {
    localStorage.setItem("sketch-to-projector-theme", dark ? "dark" : "light");
  } catch {
    // ignore storage errors
  }
}

function applyKidMode(enabled: boolean) {
  state.kidMode = enabled;
  document.body.classList.toggle("kid-mode", enabled);
  headerRef.setKidMode(enabled);
}

async function rebuildFrames() {
  const request = ++previewRequest;
  previewBusy = true;
  stageRef.setPreviewBusy(true);
  try {
    let frames: StepFrame[];
    let badge: string;
    if (state.mode === "svg" && state.currentSvgText) {
      frames = await rasterizeLayeredSvg(
        state.currentSvgText,
        state.bleConfig.width,
        state.bleConfig.height,
        state.options.palette,
        state.options.includeColorStep,
        state.options.thickness,
        state.options.rotation,
        state.options.flipX,
        state.options.flipY,
      );
      badge = `${frames.length} SVG layers`;
    } else if (state.hasPhoto) {
      const result = processPhotoToSteps(
        state.sourceCanvas,
        state.bleConfig.width,
        state.bleConfig.height,
        state.options,
      );
      frames = result.frames;
      state.currentSvgText = result.layeredSvg;
      badge = `${result.strokeCount} strokes`;
    } else {
      frames = [];
      badge = "";
    }

    if (request !== previewRequest) return false;
    state.frames = frames;
    state.currentStep = Math.min(
      state.currentStep,
      Math.max(0, frames.length - 1),
    );
    controlsRef.setBadgeText(badge);
    stageRef.renderFrames(frames, state.currentStep, state.sourceName);
    return frames.length > 0;
  } catch (err) {
    if (request !== previewRequest) return false;
    state.frames = [];
    state.currentStep = 0;
    controlsRef.setBadgeText("");
    stageRef.renderFrames([], 0, "");
    showToast(err instanceof Error ? err.message : String(err), "error");
    return false;
  } finally {
    if (request === previewRequest) {
      previewBusy = false;
      stageRef.setPreviewBusy(false);
    }
  }
}

function updateProjectorControls() {
  const connected = ble.isConnected;
  const available = connected && !connecting && !projectorBusy;
  headerRef.setProjectorBusy(connecting, projectorBusy);
  controlsRef.setProjectorAvailability(
    ble.isSupported && !connected && !connecting && !projectorBusy,
    available,
  );
  let hint = "";
  if (!ble.isSupported) hint = "Bluetooth is unavailable in this browser.";
  else if (connecting) hint = "Connecting to the projector…";
  else if (!connected) hint = "Connect the projector to send a step.";
  stageRef.setProjectorAvailability(available, hint);
}

async function connectProjector(scanAll = false) {
  if (!ble.isSupported || ble.isConnected || connecting || projectorBusy)
    return;
  connecting = true;
  updateProjectorControls();
  try {
    const name = await ble.connect(scanAll);
    showToast(`Connected to ${name}`, "success");
  } catch (err) {
    if (err instanceof Error && err.name !== "NotFoundError") {
      showToast(err.message, "error");
    }
  } finally {
    connecting = false;
    updateProjectorControls();
  }
}

async function projectCurrentStep() {
  const frames = state.frames;
  const frame = frames[state.currentStep];
  if (!frame || previewBusy || !ble.isConnected || connecting || projectorBusy)
    return;
  projectorBusy = true;
  updateProjectorControls();
  stageRef.startTransfer(frame.label);
  let sent = false;
  try {
    sent = await ble.sendFrame(frame.imageData, frame.label, {
      ...state.bleConfig,
    });
    if (sent) showToast(`Projected ${frame.label}`, "success");
    else showToast("Transfer cancelled", "warn");
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), "error");
  } finally {
    projectorBusy = false;
    stageRef.endTransfer();
    updateProjectorControls();
  }

  if (
    sent &&
    state.autoSend &&
    state.frames === frames &&
    frames[state.currentStep] !== frame
  ) {
    void projectCurrentStep();
  }
}

function goToStep(idx: number) {
  if (state.frames.length === 0) return;
  const step = Math.max(0, Math.min(state.frames.length - 1, idx));
  if (step === state.currentStep) return;
  state.currentStep = step;
  stageRef.renderActive(state.frames, state.currentStep);
  if (state.autoSend) {
    void projectCurrentStep();
  }
}

async function loadGalleryItem(item: GalleryItem) {
  const request = ++sourceRequest;
  try {
    const res = await fetch(`./gallery/${item.file}`);
    if (!res.ok) throw new Error(`Could not load ${item.file}`);
    const svg = await res.text();
    if (request !== sourceRequest) return;
    state.currentSvgText = svg;
    state.sourceName = item.title;
    state.mode = "svg";
    state.currentStep = 0;
    state.options.rotation = 0;
    controlsRef.setMode("svg");
    controlsRef.setRotationLabel(0);
    controlsRef.setGallerySelection(item.id);
    await rebuildFrames();
  } catch (err) {
    if (request === sourceRequest) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  }
}

async function loadUserFile(file: File) {
  const request = ++sourceRequest;
  try {
    if (
      file.name.toLowerCase().endsWith(".svg") ||
      file.type === "image/svg+xml"
    ) {
      const svg = await file.text();
      if (request !== sourceRequest) return;
      const check = validateLayeredSvg(svg, file.name);
      if (!check.valid)
        throw new Error(check.errors[0] || "Invalid layered SVG.");
      state.currentSvgText = svg;
      state.mode = "svg";
    } else {
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = () => reject(new Error("Could not open this photo."));
          image.src = url;
        });
        if (request !== sourceRequest) return;
        const scale = Math.min(1, 640 / Math.max(img.width, img.height));
        state.sourceCanvas.width = Math.max(1, Math.round(img.width * scale));
        state.sourceCanvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = state.sourceCanvas.getContext("2d")!;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, state.sourceCanvas.width, state.sourceCanvas.height);
        ctx.drawImage(
          img,
          0,
          0,
          state.sourceCanvas.width,
          state.sourceCanvas.height,
        );
      } finally {
        URL.revokeObjectURL(url);
      }
      state.hasPhoto = true;
      state.photoName = file.name;
      state.mode = "photo";
    }

    state.sourceName = file.name;
    state.currentStep = 0;
    state.options.rotation = 0;
    controlsRef.setMode(state.mode);
    controlsRef.setRotationLabel(0);
    controlsRef.setGallerySelection(null);
    const ready = await rebuildFrames();
    if (ready && request === sourceRequest) {
      const kind = state.mode === "photo" ? "photo" : "layered SVG";
      showToast(`Loaded ${kind} "${file.name}"`, "success");
    }
  } catch (err) {
    if (request === sourceRequest) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  }
}

async function init() {
  registerServiceWorker();
  const root = document.getElementById("app-root")!;

  headerRef = createHeader(ble.isSupported, isMockMode, {
    onToggleTheme() {
      applyTheme(document.documentElement.dataset.theme !== "dark");
    },
    onToggleKidMode() {
      applyKidMode(!state.kidMode);
    },
    async onInstallApp() {
      if (!triggerPwaInstall) return;
      const accepted = await triggerPwaInstall();
      if (accepted) {
        headerRef.setInstallAvailable(false);
        showToast("Sketch to Projector installed!", "success");
      }
    },
    onConnect: () => void connectProjector(),
    onDisconnect() {
      if (!projectorBusy) ble.disconnect();
    },
  });

  setupInstallPrompt((trigger) => {
    triggerPwaInstall = trigger;
    headerRef.setInstallAvailable(true);
  });

  controlsRef = createControls(state.options, state.bleConfig, {
    onLoadFile: loadUserFile,
    onSelectGallery: (item) => void loadGalleryItem(item),
    onModeChange(mode) {
      if (mode === "photo" && !state.hasPhoto) {
        showToast("Take or open a photo first.", "warn");
        return;
      }
      if (mode !== state.mode) ++sourceRequest;
      if (mode === "photo" && state.mode !== "photo") {
        state.sourceName = state.photoName;
        state.currentStep = 0;
        controlsRef.setGallerySelection(null);
      }
      state.mode = mode;
      controlsRef.setMode(mode);
      void rebuildFrames();
    },
    onOptionsChange(patch) {
      Object.assign(state.options, patch);
      void rebuildFrames();
    },
    onRotate() {
      state.options.rotation = (state.options.rotation + 90) % 360;
      controlsRef.setRotationLabel(state.options.rotation);
      void rebuildFrames();
    },
    onExportSvg() {
      if (!state.currentSvgText || previewBusy) return;
      const blob = new Blob([state.currentSvgText], {
        type: "image/svg+xml;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "sketch-to-projector-drawing.svg";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Exported layered SVG", "success");
    },
    onBleConfigChange(patch) {
      Object.assign(state.bleConfig, patch);
      if (patch.height !== undefined) void rebuildFrames();
    },
    onScanAllBle: () => void connectProjector(true),
    async onHardwareCmd(cmdId, label) {
      if (!ble.isConnected || connecting || projectorBusy) return;
      projectorBusy = true;
      updateProjectorControls();
      try {
        await ble.sendCommand(cmdId, label);
        showToast(`Sent ${label}`, "success");
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), "warn");
      } finally {
        projectorBusy = false;
        updateProjectorControls();
      }
    },
  });

  stageRef = createStage({
    onPrev: () => goToStep(state.currentStep - 1),
    onNext: () => goToStep(state.currentStep + 1),
    onProject: () => void projectCurrentStep(),
    onCancelTransfer: () => ble.cancelTransfer(),
    onSelectStep: goToStep,
    onJumpFinal: () => goToStep(state.frames.length - 1),
    onDownloadPng() {
      const frame = state.frames[state.currentStep];
      if (!frame || previewBusy) return;
      const a = document.createElement("a");
      a.download = frame.isColor
        ? "sketch-to-projector-color.png"
        : `sketch-to-projector-step-${state.currentStep + 1}.png`;
      a.href = stageRef.canvas.toDataURL("image/png");
      a.click();
      showToast("Saved PNG", "success");
    },
    onAutoSendChange(enabled) {
      state.autoSend = enabled;
    },
  });

  const main = document.createElement("main");
  main.className = "workspace";
  main.append(stageRef.element, controlsRef.element);
  root.append(headerRef.element, main);
  updateProjectorControls();

  try {
    const theme = localStorage.getItem("sketch-to-projector-theme");
    const dark =
      theme === "dark" ||
      (theme !== "light" &&
        window.matchMedia?.("(prefers-color-scheme: dark)").matches);
    if (dark) {
      document.documentElement.dataset.theme = "dark";
      headerRef.setThemeIcon(true);
    }
  } catch {
    // ignore
  }

  try {
    const manifestRes = await fetch("./gallery/index.json");
    if (!manifestRes.ok) throw new Error("Could not load the drawing list.");
    const gallery = (await manifestRes.json()) as GalleryItem[];
    controlsRef.setGallery(gallery);
    if (gallery[0] && sourceRequest === 0) await loadGalleryItem(gallery[0]);
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), "error");
  }
}

void init();
