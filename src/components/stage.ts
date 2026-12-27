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
  col.className = "col stage-col";
  col.setAttribute("aria-labelledby", "preview-heading");
  col.innerHTML = `
    <div class="card stack stage-card">
      <header class="stage-header">
        <div>
          <h2 class="stage-title" id="preview-heading" tabindex="-1">Drawing preview</h2>
          <p id="stage-sub" class="control-hint">Choose a drawing to start.</p>
        </div>
        <a class="btn mobile-source" href="#drawing-source-heading">Choose drawing</a>
        <span id="stage-badge" class="step-badge" role="status"></span>
      </header>

      <div class="stage-frame">
        <div class="canvas-box" id="drawing-preview" role="group" aria-labelledby="preview-heading">
          <canvas id="stage-canvas" width="160" height="128" role="img" aria-labelledby="stage-sub stage-badge"></canvas>
        </div>
      </div>

      <div class="stage-actions">
        <button id="btn-prev" type="button" aria-disabled="true" class="btn btn-lg">${icons.left}<span>Previous</span></button>
        <button id="btn-project" type="button" aria-disabled="true" aria-describedby="project-hint" class="btn btn-primary btn-lg">${icons.send}<span>Project step</span></button>
        <button id="btn-next" type="button" aria-disabled="true" class="btn btn-lg"><span>Next</span>${icons.right}</button>
      </div>

      <p id="project-hint" class="control-hint"></p>
      <div id="transfer-panel" class="transfer-panel hidden">
        <div class="transfer-meter">
          <label id="transfer-label" for="transfer-progress">Sending drawing</label>
          <progress id="transfer-progress" max="100"></progress>
        </div>
        <button id="btn-cancel" type="button" class="btn">Cancel transfer</button>
      </div>

      <div class="stage-steps">
        <div class="step-strip-header">
          <h3 class="section-label">Drawing steps</h3>
          <button id="btn-final" type="button" aria-disabled="true" class="btn-link">Go to final step</button>
        </div>
        <div id="step-strip" class="step-strip"></div>
      </div>

      <footer class="stage-tools divider">
        <label class="check-label">
          <input id="chk-auto-send" type="checkbox" checked />
          <span>Auto-send steps</span>
        </label>
        <button id="btn-save-png" type="button" disabled class="btn">${icons.download}<span>Save PNG</span></button>
      </footer>
    </div>
  `;

  const canvas = col.querySelector<HTMLCanvasElement>("#stage-canvas")!;
  const preview = col.querySelector<HTMLDivElement>("#drawing-preview")!;
  const badge = col.querySelector<HTMLSpanElement>("#stage-badge")!;
  const sub = col.querySelector<HTMLParagraphElement>("#stage-sub")!;
  const strip = col.querySelector<HTMLDivElement>("#step-strip")!;
  const btnPrev = col.querySelector<HTMLButtonElement>("#btn-prev")!;
  const btnNext = col.querySelector<HTMLButtonElement>("#btn-next")!;
  const btnProject = col.querySelector<HTMLButtonElement>("#btn-project")!;
  const btnFinal = col.querySelector<HTMLButtonElement>("#btn-final")!;
  const btnSavePng = col.querySelector<HTMLButtonElement>("#btn-save-png")!;
  const chkAutoSend = col.querySelector<HTMLInputElement>("#chk-auto-send")!;
  const projectHint = col.querySelector<HTMLParagraphElement>("#project-hint")!;
  const transferPanel = col.querySelector<HTMLDivElement>("#transfer-panel")!;
  const transferLabel = col.querySelector<HTMLLabelElement>("#transfer-label")!;
  const progress =
    col.querySelector<HTMLProgressElement>("#transfer-progress")!;
  const btnCancel = col.querySelector<HTMLButtonElement>("#btn-cancel")!;

  const navigate = (button: HTMLButtonElement, action: () => void) => {
    if (button.getAttribute("aria-disabled") !== "true") action();
  };
  btnPrev.addEventListener("click", () => navigate(btnPrev, handlers.onPrev));
  btnNext.addEventListener("click", () => navigate(btnNext, handlers.onNext));
  btnProject.addEventListener("click", () =>
    navigate(btnProject, handlers.onProject),
  );
  btnFinal.addEventListener("click", () =>
    navigate(btnFinal, handlers.onJumpFinal),
  );
  btnSavePng.addEventListener("click", handlers.onDownloadPng);
  btnCancel.addEventListener("click", () => {
    if (btnCancel.getAttribute("aria-disabled") === "true") return;
    btnCancel.setAttribute("aria-disabled", "true");
    transferLabel.textContent = "Cancelling transfer…";
    handlers.onCancelTransfer();
  });
  chkAutoSend.addEventListener("change", () =>
    handlers.onAutoSendChange(chkAutoSend.checked),
  );

  col.addEventListener("keydown", (event) => {
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      !(event.target instanceof HTMLElement) ||
      !event.target.closest("#btn-prev, #btn-next, #btn-final, .step-thumb")
    )
      return;

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      navigate(btnPrev, handlers.onPrev);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      navigate(btnNext, handlers.onNext);
    }
  });

  let hasFrames = false;
  let previewBusy = false;

  let projectorAvailable = false;
  let projectorHint = "";

  function updateFrameActions() {
    const canProject = hasFrames && !previewBusy && projectorAvailable;
    btnProject.setAttribute("aria-disabled", String(!canProject));
    projectHint.textContent = previewBusy ? "Updating preview…" : projectorHint;
    projectHint.classList.toggle("hidden", !projectHint.textContent);
    btnSavePng.disabled = !hasFrames || previewBusy;
  }

  return {
    element: col,
    canvas,
    setProjectorAvailability(available: boolean, hint: string) {
      projectorAvailable = available;
      projectorHint = hint;
      updateFrameActions();
    },
    setPreviewBusy(busy: boolean) {
      previewBusy = busy;
      preview.setAttribute("aria-busy", String(busy));
      updateFrameActions();
    },
    renderFrames(frames: StepFrame[], activeIdx: number, sourceName: string) {
      const focusedIndex = Array.from(strip.children).indexOf(
        document.activeElement!,
      );
      strip.replaceChildren();
      hasFrames = frames.length > 0;
      updateFrameActions();
      sub.textContent = sourceName || "Choose a drawing to start.";
      frames.forEach((frame, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `step-thumb ${frame.isColor ? "is-color" : ""}`;
        btn.setAttribute(
          "aria-label",
          frame.isColor ? "Color guide" : `Step ${idx + 1}`,
        );
        const thumb = document.createElement("canvas");
        thumb.setAttribute("aria-hidden", "true");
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
      if (focusedIndex >= 0) {
        const step = strip.children[Math.min(focusedIndex, frames.length - 1)];
        (step instanceof HTMLButtonElement ? step : btnNext).focus();
      }
    },
    renderActive(frames: StepFrame[], activeIdx: number) {
      const frame = frames[activeIdx];
      if (!frame) {
        canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
        badge.textContent = "";
        for (const button of [btnPrev, btnNext, btnFinal]) {
          button.setAttribute("aria-disabled", "true");
        }
        return;
      }
      canvas.width = frame.imageData.width;
      canvas.height = frame.imageData.height;
      canvas.getContext("2d")!.putImageData(frame.imageData, 0, 0);

      badge.textContent = frame.isColor
        ? `Color guide (${activeIdx + 1} / ${frames.length})`
        : `Step ${activeIdx + 1} / ${frames.length}`;
      const atEnd = activeIdx >= frames.length - 1;
      btnPrev.setAttribute("aria-disabled", String(activeIdx === 0));
      btnNext.setAttribute("aria-disabled", String(atEnd));
      btnFinal.setAttribute("aria-disabled", String(atEnd));

      strip
        .querySelectorAll<HTMLButtonElement>(".step-thumb")
        .forEach((b, i) => {
          b.setAttribute("aria-pressed", String(i === activeIdx));
        });
    },
    startTransfer(label: string) {
      btnCancel.removeAttribute("aria-disabled");
      transferPanel.classList.remove("hidden");
      progress.removeAttribute("value");
      transferLabel.textContent = `Sending ${label}`;
    },
    updateTransferProgress(percent: number) {
      if (btnCancel.getAttribute("aria-disabled") === "true") return;
      progress.value = percent;
    },
    endTransfer() {
      const restoreFocus = document.activeElement === btnCancel;
      transferPanel.classList.add("hidden");
      if (restoreFocus) btnProject.focus({ preventScroll: true });
    },
  };
}
