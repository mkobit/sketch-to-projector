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
  activeGalleryId: "dino" as string | null,
  gallery: [] as GalleryItem[],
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

const bleCallbacks = {
  onStatusChange(connected: boolean, name?: string) {
    headerRef.setBleStatus(connected, name);
    if (connected) {
      void wakeLock.acquire();
    } else {
      void wakeLock.release();
      showToast("Projector disconnected", "warn");
    }
  },
  onLog(msg: string) {
    controlsRef.appendLog(msg);
  },
  onProgress(pct: number, label: string) {
    stageRef.setTransferProgress(true, pct, label);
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
  try {
    if (state.mode === "svg" && state.currentSvgText) {
      state.frames = await rasterizeLayeredSvg(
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
      controlsRef.setBadgeText(`${state.frames.length} SVG layers`);
    } else if (state.hasPhoto) {
      const res = processPhotoToSteps(
        state.sourceCanvas,
        state.bleConfig.width,
        state.bleConfig.height,
        state.options,
      );
      state.frames = res.frames;
      state.currentSvgText = res.layeredSvg;
      controlsRef.setBadgeText(`${res.strokeCount} strokes`);
    }

    if (state.currentStep >= state.frames.length) {
      state.currentStep = Math.max(0, state.frames.length - 1);
    }
    stageRef.renderFrames(state.frames, state.currentStep);
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), "error");
  }
}

async function projectCurrentStep() {
  const frame = state.frames[state.currentStep];
  if (!frame) return;
  try {
    const ok = await ble.sendFrame(
      frame.imageData,
      frame.label,
      state.bleConfig,
    );
    if (ok) showToast(`Projected ${frame.label}!`, "success");
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), "error");
  } finally {
    stageRef.setTransferProgress(false);
  }
}

function goToStep(idx: number) {
  if (state.frames.length === 0) return;
  state.currentStep = Math.max(0, Math.min(state.frames.length - 1, idx));
  stageRef.renderActive(state.frames, state.currentStep);
  if (state.autoSend && ble.isConnected && !ble.isSending) {
    void projectCurrentStep();
  }
}

async function loadGalleryItem(item: GalleryItem) {
  try {
    const res = await fetch(`./gallery/${item.file}`);
    if (!res.ok) throw new Error(`Could not load ${item.file}`);
    state.currentSvgText = await res.text();
    state.activeGalleryId = item.id;
    state.mode = "svg";
    state.currentStep = 0;
    state.options.rotation = 0;
    controlsRef.setMode("svg");
    controlsRef.setRotationLabel(0);
    controlsRef.setGallerySelection(state.activeGalleryId);
    await rebuildFrames();
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), "error");
  }
}

function loadUserFile(file: File) {
  if (
    file.name.toLowerCase().endsWith(".svg") ||
    file.type === "image/svg+xml"
  ) {
    void file.text().then(async (text) => {
      const check = validateLayeredSvg(text, file.name);
      if (!check.valid) {
        showToast(check.errors[0] || "Invalid layered SVG.", "error");
        return;
      }
      state.currentSvgText = text;
      state.activeGalleryId = null;
      state.mode = "svg";
      state.currentStep = 0;
      controlsRef.setMode("svg");
      controlsRef.setGallerySelection(null);
      await rebuildFrames();
      showToast(`Loaded layered SVG "${file.name}"`, "success");
    });
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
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

      state.hasPhoto = true;
      state.activeGalleryId = null;
      state.mode = "photo";
      state.currentStep = 0;
      state.options.rotation = 0;
      controlsRef.setMode("photo");
      controlsRef.setRotationLabel(0);
      controlsRef.setGallerySelection(null);
      void rebuildFrames();
      showToast(`Loaded photo "${file.name}"`, "success");
    };
    img.src = String(reader.result);
  };
  reader.readAsDataURL(file);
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
    async onConnect() {
      try {
        const name = await ble.connect(false);
        showToast(`Connected to ${name}`, "success");
      } catch (err) {
        if (err instanceof Error && err.name !== "NotFoundError") {
          showToast(err.message, "error");
        }
      }
    },
    onDisconnect() {
      ble.disconnect();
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
        showToast(
          "Take or upload a photo first to use Photo → Drawing mode.",
          "warn",
        );
        return;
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
      if (!state.currentSvgText) return;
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
    async onScanAllBle() {
      try {
        const name = await ble.connect(true);
        showToast(`Connected to ${name}`, "success");
      } catch (err) {
        if (err instanceof Error && err.name !== "NotFoundError") {
          showToast(err.message, "error");
        }
      }
    },
    async onHardwareCmd(cmdId, label) {
      try {
        await ble.sendCommand(cmdId, label);
        showToast(`Sent: ${label}`, "success");
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), "warn");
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
      if (!frame) return;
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

  window.addEventListener("keydown", (e) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "SELECT") return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      goToStep(state.currentStep + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      goToStep(state.currentStep - 1);
    }
  });

  const manifestRes = await fetch("./gallery/index.json");
  state.gallery = (await manifestRes.json()) as GalleryItem[];
  controlsRef.setGallery(state.gallery);
  if (state.gallery[0]) {
    await loadGalleryItem(state.gallery[0]);
  }
}

void init();
