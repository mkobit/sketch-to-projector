import type { BleConfig, GalleryItem, InputMode, PhotoOptions } from "../types";
import { icons } from "./icons";

export interface ControlsHandlers {
  onLoadFile: (file: File) => void;
  onSelectGallery: (item: GalleryItem) => void;
  onModeChange: (mode: InputMode) => void;
  onOptionsChange: (patch: Partial<PhotoOptions>) => void;
  onRotate: () => void;
  onExportSvg: () => void;
  onBleConfigChange: (patch: Partial<BleConfig>) => void;
  onScanAllBle: () => void;
  onHardwareCmd: (cmdId: number, label: string) => void;
}

export function createControls(
  initialOpts: PhotoOptions,
  initialBle: BleConfig,
  handlers: ControlsHandlers,
) {
  const col = document.createElement("section");
  col.className = "col controls-col";

  col.innerHTML = `
    <div id="drawing-source" class="card">
      <div class="card-header">
        <h2 id="drawing-source-heading" class="card-title" tabindex="-1">Choose a drawing</h2>
        <a class="btn mobile-source" href="#preview-heading">Back to preview</a>
      </div>
      <h3 class="section-label">Gallery</h3>
      <div id="gallery-grid" class="preset-grid"></div>
      <h3 class="section-label">Import your own</h3>
      <div class="upload-grid">
        <label class="upload-tile primary">
          ${icons.camera}<span>Take photo</span>
          <input id="in-camera" type="file" accept="image/*" capture="environment" />
        </label>
        <label class="upload-tile">
          ${icons.upload}<span>Open photo or SVG</span>
          <input id="in-file" type="file" accept="image/*,.svg" />
        </label>
      </div>
    </div>

    <div class="card stack">
      <div class="card-header">
        <h2 class="card-title">Drawing settings</h2>
        <span id="stroke-pill" class="pill">SVG layers</span>
      </div>

      <div class="segmented">
        <button id="tab-svg" type="button" class="seg-btn" aria-pressed="true">Layered SVG</button>
        <button id="tab-photo" type="button" class="seg-btn" aria-pressed="false">Photo to drawing</button>
      </div>

      <div id="photo-only-controls" class="stack hidden">
        <div class="control-row">
          <div class="control-meta"><label for="sl-steps">Tracing steps</label><span id="v-steps" class="control-val">${initialOpts.numSteps} steps</span></div>
          <input id="sl-steps" type="range" min="3" max="14" value="${initialOpts.numSteps}" />
        </div>

        <div class="control-row">
          <div class="control-meta"><label for="sl-thresh">Interior detail</label><span id="v-thresh" class="control-val">${initialOpts.threshold}</span></div>
          <input id="sl-thresh" type="range" min="60" max="235" value="${initialOpts.threshold}" />
        </div>

        <div class="control-row">
          <div class="control-meta"><label for="sl-bg">Background cutoff</label><span id="v-bg" class="control-val">${initialOpts.bgCutoff}</span></div>
          <input id="sl-bg" type="range" min="15" max="90" value="${initialOpts.bgCutoff}" />
          <p class="control-hint">Separates the subject silhouette from a couch/table.</p>
        </div>

        <div class="grid-2">
          <div class="control-row">
            <div class="control-meta"><label for="sl-smooth">Smoothing</label><span id="v-smooth" class="control-val">${initialOpts.smoothPasses}×</span></div>
            <input id="sl-smooth" type="range" min="0" max="5" value="${initialOpts.smoothPasses}" />
          </div>
          <div class="control-row">
            <div class="control-meta"><label for="sl-zoom">Center zoom</label><span id="v-zoom" class="control-val">${initialOpts.zoom.toFixed(1)}×</span></div>
            <input id="sl-zoom" type="range" min="100" max="250" step="10" value="${Math.round(initialOpts.zoom * 100)}" />
          </div>
        </div>

        <div class="check-row">
          <label class="check-label"><input id="chk-iso" type="checkbox" ${initialOpts.isolateSubject ? "checked" : ""} /><span>Isolate silhouette</span></label>
          <label class="check-label"><input id="chk-thin" type="checkbox" ${initialOpts.thinEdges ? "checked" : ""} /><span>Crisp 1 px lines</span></label>
        </div>

        <div class="control-row">
          <label for="sel-order" class="control-hint">Stroke order</label>
          <select id="sel-order">
            <option value="macro">Silhouette to details</option>
            <option value="top">Top to bottom</option>
            <option value="left">Left to right</option>
          </select>
        </div>
      </div>

      <div class="grid-2">
        <div class="control-row">
          <div class="control-meta"><label for="sl-thick">Line thickness</label><span id="v-thick" class="control-val">${initialOpts.thickness}×</span></div>
          <input id="sl-thick" type="range" min="1" max="3" value="${initialOpts.thickness}" />
        </div>
        <div class="control-row">
          <label for="sel-palette" class="control-hint">Line colors</label>
          <select id="sel-palette">
            <option value="red-gray">Red and gray</option>
            <option value="blue-gray">Blue and gray</option>
            <option value="bw">Black</option>
          </select>
        </div>
      </div>

      <div class="divider settings-actions">
        <div class="check-row">
          <label class="check-label"><input id="chk-color" type="checkbox" ${initialOpts.includeColorStep ? "checked" : ""} /><span>Final color step</span></label>
          <label class="check-label"><input id="chk-fx" type="checkbox" /><span>Mirror</span></label>
          <label class="check-label"><input id="chk-fy" type="checkbox" /><span>Flip</span></label>
        </div>
        <div class="header-actions">
          <button id="btn-rotate" type="button" class="btn">${icons.rotate}<span id="v-rot">Rotate 90°</span></button>
          <button id="btn-export-svg" type="button" class="btn" title="Export layered SVG">${icons.download}<span>Export SVG</span></button>
        </div>
      </div>
    </div>

    <details class="card">
      <summary><span>Projector settings</span>${icons.right}</summary>
      <div class="details-body stack">
        <div class="grid-2">
          <div class="control-row">
            <label for="p-res" class="control-hint">Resolution</label>
            <select id="p-res">
              <option value="128" ${initialBle.height === 128 ? "selected" : ""}>160 × 128 (Standard)</option>
              <option value="120" ${initialBle.height === 120 ? "selected" : ""}>160 × 120 (Alt)</option>
            </select>
          </div>
          <div class="control-row">
            <label for="p-chunk" class="control-hint">BLE chunk size</label>
            <select id="p-chunk">
              <option value="80" ${initialBle.chunkSize === 80 ? "selected" : ""}>80 bytes (4/line)</option>
              <option value="20" ${initialBle.chunkSize === 20 ? "selected" : ""}>20 bytes (Safe MTU)</option>
            </select>
          </div>
          <div class="control-row">
            <label for="p-flag" class="control-hint">Transfer flag</label>
            <select id="p-flag">
              <option value="1" ${initialBle.compFlag === 1 ? "selected" : ""}>0x01 (Standard)</option>
              <option value="2" ${initialBle.compFlag === 2 ? "selected" : ""}>0x02 (Alt)</option>
            </select>
          </div>
          <div class="control-row">
            <label for="p-end" class="control-hint">RGB565 byte order</label>
            <select id="p-end">
              <option value="be" ${initialBle.endian === "be" ? "selected" : ""}>Big-Endian (MSB)</option>
              <option value="le" ${initialBle.endian === "le" ? "selected" : ""}>Little-Endian (LSB)</option>
            </select>
          </div>
        </div>

        <button id="btn-scan-all" type="button" class="btn-link" style="text-align:left">Scan all nearby BLE devices (fallback)</button>

        <div class="grid-3">
          <button id="cmd-prev" type="button" class="btn">Previous cartridge step</button>
          <button id="cmd-next" type="button" class="btn">Next cartridge step</button>
          <button id="cmd-replay" type="button" class="btn">Replay step</button>
        </div>

        <div id="ble-log" class="ble-log"><div>[ready] Service 0000ffe0 · Char 0000ffe3</div></div>
      </div>
    </details>
  `;

  const q = <T extends HTMLElement>(sel: string) => col.querySelector<T>(sel)!;
  const galleryGrid = q<HTMLDivElement>("#gallery-grid");
  const tabSvg = q<HTMLButtonElement>("#tab-svg");
  const tabPhoto = q<HTMLButtonElement>("#tab-photo");
  const photoOnly = q<HTMLDivElement>("#photo-only-controls");
  const strokePill = q<HTMLSpanElement>("#stroke-pill");
  const bleLog = q<HTMLDivElement>("#ble-log");
  const scanAll = q<HTMLButtonElement>("#btn-scan-all");
  const cartridgeButtons =
    col.querySelectorAll<HTMLButtonElement>('[id^="cmd-"]');

  const bindFile = (input: HTMLInputElement) => {
    input.addEventListener("change", () => {
      if (input.files?.[0]) handlers.onLoadFile(input.files[0]);
      input.value = "";
    });
  };
  bindFile(q<HTMLInputElement>("#in-camera"));
  bindFile(q<HTMLInputElement>("#in-file"));

  tabSvg.addEventListener("click", () => handlers.onModeChange("svg"));
  tabPhoto.addEventListener("click", () => handlers.onModeChange("photo"));

  q<HTMLInputElement>("#sl-steps").addEventListener("input", (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    q("#v-steps").textContent = `${val} steps`;
    handlers.onOptionsChange({ numSteps: val });
  });
  q<HTMLInputElement>("#sl-thresh").addEventListener("input", (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    q("#v-thresh").textContent = String(val);
    handlers.onOptionsChange({ threshold: val });
  });
  q<HTMLInputElement>("#sl-bg").addEventListener("input", (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    q("#v-bg").textContent = String(val);
    handlers.onOptionsChange({ bgCutoff: val });
  });
  q<HTMLInputElement>("#sl-smooth").addEventListener("input", (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    q("#v-smooth").textContent = `${val}×`;
    handlers.onOptionsChange({ smoothPasses: val });
  });
  q<HTMLInputElement>("#sl-zoom").addEventListener("input", (e) => {
    const val = Number((e.target as HTMLInputElement).value) / 100;
    q("#v-zoom").textContent = `${val.toFixed(1)}×`;
    handlers.onOptionsChange({ zoom: val });
  });
  q<HTMLInputElement>("#sl-thick").addEventListener("input", (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    q("#v-thick").textContent = `${val}×`;
    handlers.onOptionsChange({ thickness: val });
  });
  q<HTMLInputElement>("#chk-iso").addEventListener("change", (e) => {
    handlers.onOptionsChange({
      isolateSubject: (e.target as HTMLInputElement).checked,
    });
  });
  q<HTMLInputElement>("#chk-thin").addEventListener("change", (e) => {
    handlers.onOptionsChange({
      thinEdges: (e.target as HTMLInputElement).checked,
    });
  });
  q<HTMLInputElement>("#chk-color").addEventListener("change", (e) => {
    handlers.onOptionsChange({
      includeColorStep: (e.target as HTMLInputElement).checked,
    });
  });
  q<HTMLInputElement>("#chk-fx").addEventListener("change", (e) => {
    handlers.onOptionsChange({ flipX: (e.target as HTMLInputElement).checked });
  });
  q<HTMLInputElement>("#chk-fy").addEventListener("change", (e) => {
    handlers.onOptionsChange({ flipY: (e.target as HTMLInputElement).checked });
  });
  q<HTMLSelectElement>("#sel-order").addEventListener("change", (e) => {
    handlers.onOptionsChange({
      order: (e.target as HTMLSelectElement).value as PhotoOptions["order"],
    });
  });
  q<HTMLSelectElement>("#sel-palette").addEventListener("change", (e) => {
    handlers.onOptionsChange({
      palette: (e.target as HTMLSelectElement).value as PhotoOptions["palette"],
    });
  });

  q<HTMLButtonElement>("#btn-rotate").addEventListener(
    "click",
    handlers.onRotate,
  );
  q<HTMLButtonElement>("#btn-export-svg").addEventListener(
    "click",
    handlers.onExportSvg,
  );
  q<HTMLButtonElement>("#btn-scan-all").addEventListener(
    "click",
    handlers.onScanAllBle,
  );
  q<HTMLButtonElement>("#cmd-prev").addEventListener("click", () =>
    handlers.onHardwareCmd(0x06, "Previous cartridge step"),
  );
  q<HTMLButtonElement>("#cmd-next").addEventListener("click", () =>
    handlers.onHardwareCmd(0x05, "Next cartridge step"),
  );
  q<HTMLButtonElement>("#cmd-replay").addEventListener("click", () =>
    handlers.onHardwareCmd(0x07, "Replay step"),
  );

  q<HTMLSelectElement>("#p-res").addEventListener("change", (e) => {
    handlers.onBleConfigChange({
      height: Number((e.target as HTMLSelectElement).value),
    });
  });
  q<HTMLSelectElement>("#p-chunk").addEventListener("change", (e) => {
    handlers.onBleConfigChange({
      chunkSize: Number((e.target as HTMLSelectElement).value),
    });
  });
  q<HTMLSelectElement>("#p-flag").addEventListener("change", (e) => {
    handlers.onBleConfigChange({
      compFlag: Number((e.target as HTMLSelectElement).value),
    });
  });
  q<HTMLSelectElement>("#p-end").addEventListener("change", (e) => {
    handlers.onBleConfigChange({
      endian: (e.target as HTMLSelectElement).value as BleConfig["endian"],
    });
  });

  return {
    element: col,
    setProjectorAvailability(canScan: boolean, canSend: boolean) {
      scanAll.setAttribute("aria-disabled", String(!canScan));
      for (const button of cartridgeButtons) {
        button.setAttribute("aria-disabled", String(!canSend));
      }
    },
    setGallery(items: GalleryItem[]) {
      galleryGrid.replaceChildren();
      for (const item of items) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn preset-btn";
        btn.value = item.id;
        btn.setAttribute("aria-pressed", "false");
        const image = document.createElement("img");
        image.src = `./gallery/${item.file}`;
        image.alt = "";
        image.width = 160;
        image.height = 128;
        const name = document.createElement("span");
        name.textContent = item.title;
        btn.append(image, name);
        btn.addEventListener("click", () => handlers.onSelectGallery(item));
        galleryGrid.appendChild(btn);
      }
    },
    setGallerySelection(activeId: string | null) {
      for (const button of galleryGrid.querySelectorAll("button")) {
        button.setAttribute("aria-pressed", String(button.value === activeId));
      }
    },
    setMode(mode: InputMode) {
      tabSvg.setAttribute("aria-pressed", String(mode === "svg"));
      tabPhoto.setAttribute("aria-pressed", String(mode === "photo"));
      photoOnly.classList.toggle("hidden", mode !== "photo");
    },
    setBadgeText(text: string) {
      strokePill.textContent = text;
    },
    setRotationLabel(deg: number) {
      q("#v-rot").textContent = deg === 0 ? "Rotate 90°" : `${deg}°`;
    },
    appendLog(msg: string) {
      const line = document.createElement("div");
      const ts = new Date().toLocaleTimeString([], {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      line.textContent = `[${ts}] ${msg}`;
      bleLog.appendChild(line);
      bleLog.scrollTop = bleLog.scrollHeight;
    },
  };
}
