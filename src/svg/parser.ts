import type { HighlightPalette, StepFrame } from "../types";

const PALETTES: Record<HighlightPalette, { prev: string; curr: string }> = {
  "red-gray": { prev: "#94a3b8", curr: "#dc2626" },
  "blue-gray": { prev: "#94a3b8", curr: "#0284c7" },
  bw: { prev: "#1e293b", curr: "#000000" },
};

function renderSvgStringToImageData(
  svgMarkup: string,
  width: number,
  height: number,
  rotation: number,
  flipX: boolean,
  flipY: boolean,
): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(width / 2, height / 2);
      if (flipX || flipY) {
        ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      }
      if (rotation !== 0) {
        ctx.rotate((rotation * Math.PI) / 180);
      }
      const isRot90 = rotation === 90 || rotation === 270;
      const scale = Math.min(
        width / (isRot90 ? height : width),
        height / (isRot90 ? width : height),
      );
      const dw = width * scale;
      const dh = height * scale;
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();

      URL.revokeObjectURL(url);
      resolve(ctx.getImageData(0, 0, width, height));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to rasterize layered SVG."));
    };
    img.src = url;
  });
}

function recolorGroup(
  group: Element,
  strokeColor: string,
  strokeWidthBoost: number,
): void {
  group.setAttribute("stroke", strokeColor);
  const elements = group.querySelectorAll(
    "path, circle, ellipse, rect, line, polyline, polygon",
  );
  elements.forEach((node) => {
    const fill = node.getAttribute("fill");
    if (fill && fill !== "none" && fill !== "transparent") {
      node.setAttribute("fill", strokeColor);
    }
    node.setAttribute("stroke", strokeColor);
    if (strokeWidthBoost > 1) {
      const current = Number(
        node.getAttribute("stroke-width") ||
          group.getAttribute("stroke-width") ||
          2,
      );
      node.setAttribute(
        "stroke-width",
        String(current + (strokeWidthBoost - 1)),
      );
    }
  });
}

export async function rasterizeLayeredSvg(
  svgText: string,
  width: number,
  height: number,
  palette: HighlightPalette,
  includeColorStep: boolean,
  thickness: number,
  rotation: number,
  flipX: boolean,
  flipY: boolean,
): Promise<StepFrame[]> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, "image/svg+xml");
  const root = doc.querySelector("svg");
  if (!root) {
    throw new Error("Invalid SVG file: missing <svg> root.");
  }

  const viewBox = root.getAttribute("viewBox") || "0 0 160 128";
  const stepNodes = Array.from(root.querySelectorAll("g[data-step]")).sort(
    (a, b) =>
      Number(a.getAttribute("data-step")) - Number(b.getAttribute("data-step")),
  );
  const colorNode = root.querySelector("g[data-color]");

  if (stepNodes.length === 0) {
    throw new Error(
      "SVG has no <g data-step> layers. Switch to Photo mode or add data-step attributes.",
    );
  }

  const colors = PALETTES[palette];
  const serializer = new XMLSerializer();
  const frames: StepFrame[] = [];

  for (let s = 0; s < stepNodes.length; s++) {
    const outSvg = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg",
    );
    outSvg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    outSvg.setAttribute("viewBox", viewBox);
    outSvg.setAttribute("width", String(width));
    outSvg.setAttribute("height", String(height));

    for (let p = 0; p <= s; p++) {
      const clone = stepNodes[p].cloneNode(true) as Element;
      recolorGroup(clone, p < s ? colors.prev : colors.curr, thickness);
      outSvg.appendChild(clone);
    }

    const imageData = await renderSvgStringToImageData(
      serializer.serializeToString(outSvg),
      width,
      height,
      rotation,
      flipX,
      flipY,
    );
    frames.push({ label: `Step ${s + 1}`, imageData, isColor: false });
  }

  if (includeColorStep && colorNode) {
    const outSvg = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg",
    );
    outSvg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    outSvg.setAttribute("viewBox", viewBox);
    outSvg.setAttribute("width", String(width));
    outSvg.setAttribute("height", String(height));

    outSvg.appendChild(colorNode.cloneNode(true));
    for (const stepNode of stepNodes) {
      const clone = stepNode.cloneNode(true) as Element;
      recolorGroup(clone, "#0f172a", thickness);
      outSvg.appendChild(clone);
    }

    const imageData = await renderSvgStringToImageData(
      serializer.serializeToString(outSvg),
      width,
      height,
      rotation,
      flipX,
      flipY,
    );
    frames.push({ label: "Color", imageData, isColor: true });
  }

  return frames;
}
