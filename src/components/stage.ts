import type { StepFrame } from "../types";
import { icons } from "./icons";

export interface StageHandlers {
  onPrev: () => void;
  onNext: () => void;
  onProject: () => void;
  onCancelTransfer: () => void;
  onSelectStep: (idx: number) => void;
  onJumpFinal: () => void;
  onDownloadPng: () => void;
  onAutoSendChange: (enabled: boolean) => void;
}

export function createStage(handlers: StageHandlers) {
  const col = document.createElement("section");
  col.className = "col";
  col.innerHTML = `
    <div class="card stack">
      <div class="card-header" style="margin-bottom:0">
        <div>
          <h2 class="card-title">3. Live Projector Preview</h2>
          <p id="stage-sub" class="control-hint" style="margin-top:2px">Step 1</p>
        </div>
        <div class="header-actions">
          <label class="check-label" style="font-size:0.75rem; background:var(--surface-subtle); padding:6px 10px; border-radius:8px">
            <input id="chk-auto-send" type="checkbox" checked />
            <span>Auto-send</span>
          </label>
          <button id="btn-save-png" type="button" class="btn">${icons.download}<span>PNG</span></button>
        </div>
      </div>

      <div class="stage-frame">
        <div class="canvas-box">
          <canvas id="stage-canvas" width="160" height="128"></canvas>
          <div id="stage-badge" class="step-badge">Step 1</div>
          <div id="transfer-overlay" class="transfer-overlay hidden">
            <span id="transfer-label" style="font-size:0.85rem;font-weight:600">Sending...</span>
            <div class="progress-track"><div id="transfer-fill" class="progress-fill"></div></div>
            <button id="btn-cancel" type="button" class="btn">Cancel</button>
          </div>
        </div>
      </div>

      <div class="grid-3">
        <button id="btn-prev" type="button" class="btn btn-lg">${icons.left}<span>Prev</span></button>
        <button id="btn-project" type="button" class="btn btn-primary btn-lg">${icons.send}<span>Project</span></button>
        <button id="btn-next" type="button" class="btn btn-lg"><span>Next</span>${icons.right}</button>
      </div>

      <div>
        <div class="control-meta" style="margin-bottom:8px">
          <span style="color:var(--text-muted)">All Steps (← / → keys work)</span>
          <button id="btn-final" type="button" class="btn-link">Jump to Final</button>
        </div>
        <div id="step-strip" class="step-strip"></div>
      </div>
    </div>
  `;

  const canvas = col.querySelector<HTMLCanvasElement>("#stage-canvas")!;
  const badge = col.querySelector<HTMLDivElement>("#stage-badge")!;
  const sub = col.querySelector<HTMLParagraphElement>("#stage-sub")!;
  const strip = col.querySelector<HTMLDivElement>("#step-strip")!;
  const btnPrev = col.querySelector<HTMLButtonElement>("#btn-prev")!;
  const btnNext = col.querySelector<HTMLButtonElement>("#btn-next")!;
  const btnProject = col.querySelector<HTMLButtonElement>("#btn-project")!;
  const btnFinal = col.querySelector<HTMLButtonElement>("#btn-final")!;
  const btnSavePng = col.querySelector<HTMLButtonElement>("#btn-save-png")!;
  const chkAutoSend = col.querySelector<HTMLInputElement>("#chk-auto-send")!;
  const overlay = col.querySelector<HTMLDivElement>("#transfer-overlay")!;
  const transferLabel = col.querySelector<HTMLSpanElement>("#transfer-label")!;
  const transferFill = col.querySelector<HTMLDivElement>("#transfer-fill")!;
  const btnCancel = col.querySelector<HTMLButtonElement>("#btn-cancel")!;

  btnPrev.addEventListener("click", handlers.onPrev);
  btnNext.addEventListener("click", handlers.onNext);
  btnProject.addEventListener("click", handlers.onProject);
  btnFinal.addEventListener("click", handlers.onJumpFinal);
  btnSavePng.addEventListener("click", handlers.onDownloadPng);
  btnCancel.addEventListener("click", handlers.onCancelTransfer);
  chkAutoSend.addEventListener("change", () =>
    handlers.onAutoSendChange(chkAutoSend.checked),
  );

  return {
    element: col,
    canvas,
    renderFrames(frames: StepFrame[], activeIdx: number) {
      strip.innerHTML = "";
      frames.forEach((frame, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `step-thumb ${idx === activeIdx ? "active" : ""} ${frame.isColor ? "is-color" : ""}`;
        const thumb = document.createElement("canvas");
        thumb.width = frame.imageData.width;
        thumb.height = frame.imageData.height;
        thumb.getContext("2d")!.putImageData(frame.imageData, 0, 0);
        const lbl = document.createElement("span");
        lbl.textContent = frame.isColor ? "Color" : String(idx + 1);
        btn.append(thumb, lbl);
        btn.addEventListener("click", () => handlers.onSelectStep(idx));
        strip.appendChild(btn);
      });
      this.renderActive(frames, activeIdx);
    },
    renderActive(frames: StepFrame[], activeIdx: number) {
      const frame = frames[activeIdx];
      if (!frame) return;
      canvas.width = frame.imageData.width;
      canvas.height = frame.imageData.height;
      canvas.getContext("2d")!.putImageData(frame.imageData, 0, 0);

      badge.textContent = frame.isColor
        ? `Color Guide (${activeIdx + 1} / ${frames.length})`
        : `Step ${activeIdx + 1} / ${frames.length}`;
      sub.textContent = frame.isColor
        ? "Final Color Guide — project full color to color in your sketch"
        : `Step ${activeIdx + 1} of ${frames.length} — highlighted lines are new for this step`;

      btnPrev.disabled = activeIdx === 0;
      btnNext.disabled = activeIdx >= frames.length - 1;

      strip
        .querySelectorAll<HTMLButtonElement>(".step-thumb")
        .forEach((b, i) => {
          b.classList.toggle("active", i === activeIdx);
        });
    },
    setTransferProgress(visible: boolean, pct = 0, label = "Sending...") {
      overlay.classList.toggle("hidden", !visible);
      transferFill.style.width = `${pct}%`;
      transferLabel.textContent = label;
    },
  };
}
