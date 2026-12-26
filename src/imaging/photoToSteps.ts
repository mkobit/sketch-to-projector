import type { PhotoOptions, StepFrame } from "../types";

interface StrokeGroup {
  pixels: number[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  span: number;
  isSilhouette: boolean;
}

export interface PhotoProcessResult {
  frames: StepFrame[];
  strokeCount: number;
  layeredSvg: string;
}

function dilateMask(
  src: Uint8Array,
  W: number,
  H: number,
  r: number,
): Uint8Array {
  const dst = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let hit = 0;
      for (let dy = -r; dy <= r && !hit; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= H) continue;
        for (let dx = -r; dx <= r; dx++) {
          const nx = x + dx;
          if (nx >= 0 && nx < W && src[ny * W + nx]) {
            hit = 1;
            break;
          }
        }
      }
      dst[y * W + x] = hit;
    }
  }
  return dst;
}

function erodeMask(
  src: Uint8Array,
  W: number,
  H: number,
  r: number,
): Uint8Array {
  const dst = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let all = 1;
      for (let dy = -r; dy <= r && all; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= H) {
          all = 0;
          break;
        }
        for (let dx = -r; dx <= r; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= W || !src[ny * W + nx]) {
            all = 0;
            break;
          }
        }
      }
      dst[y * W + x] = all;
    }
  }
  return dst;
}

function smoothRgbPass(src: Float32Array, W: number, H: number) {
  const dst = new Float32Array(src.length);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 3;
      const u = (Math.max(0, y - 1) * W + x) * 3;
      const d = (Math.min(H - 1, y + 1) * W + x) * 3;
      const l = (y * W + Math.max(0, x - 1)) * 3;
      const r = (y * W + Math.min(W - 1, x + 1)) * 3;
      for (let c = 0; c < 3; c++) {
        dst[o + c] =
          (src[u + c] + src[d + c] + src[l + c] + src[r + c] + 4 * src[o + c]) /
          8;
      }
    }
  }
  return dst;
}

function extractComponents(
  binMask: Uint8Array,
  W: number,
  H: number,
  minPx: number,
  isSilhouette: boolean,
): StrokeGroup[] {
  const visited = new Uint8Array(W * H);
  const comps: StrokeGroup[] = [];
  const dirs = [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1];

  for (let idx = 0; idx < W * H; idx++) {
    if (!binMask[idx] || visited[idx]) continue;
    const pixels: number[] = [];
    const q = [idx];
    visited[idx] = 1;
    let head = 0;
    let minX = W,
      maxX = 0,
      minY = H,
      maxY = 0;

    while (head < q.length) {
      const curr = q[head++];
      pixels.push(curr);
      const cx = curr % W;
      const cy = (curr - cx) / W;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      for (let d = 0; d < 8; d++) {
        const n = curr + dirs[d];
        if (n < 0 || n >= W * H || visited[n] || !binMask[n]) continue;
        const nx = n % W;
        if (Math.abs(nx - cx) > 1) continue;
        visited[n] = 1;
        q.push(n);
      }
    }

    if (pixels.length >= minPx) {
      comps.push({
        pixels,
        minX,
        maxX,
        minY,
        maxY,
        span: maxX - minX + (maxY - minY),
        isSilhouette,
      });
    }
  }
  return comps;
}

function buildLayeredSvgFromBuckets(
  buckets: StrokeGroup[][],
  W: number,
  H: number,
): string {
  const lines = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">`,
  ];
  buckets.forEach((bucket, idx) => {
    const rects: string[] = [];
    for (const group of bucket) {
      for (const px of group.pixels) {
        const x = px % W;
        const y = (px - x) / W;
        rects.push(`M${x} ${y}h1v1h-1z`);
      }
    }
    lines.push(`  <g data-step="${idx + 1}" fill="#000000" stroke="none">`);
    if (rects.length > 0) {
      lines.push(`    <path d="${rects.join("")}" />`);
    }
    lines.push(`  </g>`);
  });
  lines.push(`</svg>`);
  return lines.join("\n");
}

export function processPhotoToSteps(
  sourceCanvas: HTMLCanvasElement,
  W: number,
  H: number,
  opts: PhotoOptions,
): PhotoProcessResult {
  const work = document.createElement("canvas");
  work.width = W;
  work.height = H;
  const wctx = work.getContext("2d", { willReadFrequently: true })!;
  wctx.fillStyle = "#ffffff";
  wctx.fillRect(0, 0, W, H);

  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  const isRot90 = opts.rotation === 90 || opts.rotation === 270;
  const effW = isRot90 ? sh : sw;
  const effH = isRot90 ? sw : sh;

  const scale = Math.min(W / effW, H / effH) * opts.zoom;
  const dw = sw * scale;
  const dh = sh * scale;

  const drawnW = Math.min(W, effW * scale);
  const drawnH = Math.min(H, effH * scale);
  const validMinX = Math.max(2, Math.floor((W - drawnW) / 2) + 2);
  const validMaxX = Math.min(W - 3, Math.ceil((W + drawnW) / 2) - 3);
  const validMinY = Math.max(2, Math.floor((H - drawnH) / 2) + 2);
  const validMaxY = Math.min(H - 3, Math.ceil((H + drawnH) / 2) - 3);

  wctx.save();
  wctx.translate(W / 2, H / 2);
  if (opts.flipX || opts.flipY)
    wctx.scale(opts.flipX ? -1 : 1, opts.flipY ? -1 : 1);
  if (opts.rotation !== 0) wctx.rotate((opts.rotation * Math.PI) / 180);
  wctx.drawImage(sourceCanvas, -dw / 2, -dh / 2, dw, dh);
  wctx.restore();

  const imgData = wctx.getImageData(0, 0, W, H).data;
  let sm = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    sm[i * 3] = imgData[i * 4];
    sm[i * 3 + 1] = imgData[i * 4 + 1];
    sm[i * 3 + 2] = imgData[i * 4 + 2];
  }

  for (let p = 0; p < opts.smoothPasses; p++) {
    sm = smoothRgbPass(sm, W, H);
  }

  const silhouetteMask = new Uint8Array(W * H);
  const detailMask = new Uint8Array(W * H);
  let subjectMask: Uint8Array | null = null;

  if (opts.isolateSubject) {
    const rs: number[] = [];
    const gs: number[] = [];
    const bs: number[] = [];
    for (let y = validMinY; y <= validMaxY; y++) {
      for (let x = validMinX; x <= validMaxX; x++) {
        if (
          x < validMinX + 5 ||
          x > validMaxX - 5 ||
          y < validMinY + 5 ||
          y > validMaxY - 5
        ) {
          const o = (y * W + x) * 3;
          rs.push(sm[o]);
          gs.push(sm[o + 1]);
          bs.push(sm[o + 2]);
        }
      }
    }
    rs.sort((a, b) => a - b);
    gs.sort((a, b) => a - b);
    bs.sort((a, b) => a - b);
    const mid = Math.floor(rs.length / 2);
    const bgR = rs[mid] ?? 255;
    const bgG = gs[mid] ?? 255;
    const bgB = bs[mid] ?? 255;

    const rawFg = new Uint8Array(W * H);
    for (let y = validMinY; y <= validMaxY; y++) {
      for (let x = validMinX; x <= validMaxX; x++) {
        const i = y * W + x;
        const o = i * 3;
        if (
          Math.hypot(sm[o] - bgR, sm[o + 1] - bgG, sm[o + 2] - bgB) >
          opts.bgCutoff
        ) {
          rawFg[i] = 1;
        }
      }
    }

    const opened = dilateMask(erodeMask(rawFg, W, H, 1), W, H, 1);
    const closed = erodeMask(dilateMask(opened, W, H, 2), W, H, 2);

    const vis = new Uint8Array(W * H);
    let bestComp: number[] = [];
    let bestScore = -1;
    const cxMid = W / 2,
      cyMid = H / 2;

    for (let y = validMinY; y <= validMaxY; y++) {
      for (let x = validMinX; x <= validMaxX; x++) {
        const start = y * W + x;
        if (!closed[start] || vis[start]) continue;
        const q = [start];
        vis[start] = 1;
        let head = 0,
          sumX = 0,
          sumY = 0;
        while (head < q.length) {
          const curr = q[head++];
          const cx = curr % W;
          const cy = (curr - cx) / W;
          sumX += cx;
          sumY += cy;
          for (const n of [curr - 1, curr + 1, curr - W, curr + W]) {
            if (n < 0 || n >= W * H || vis[n] || !closed[n]) continue;
            if (Math.abs((n % W) - cx) > 1) continue;
            vis[n] = 1;
            q.push(n);
          }
        }
        if (q.length < 40) continue;
        const dist = Math.hypot(
          sumX / q.length - cxMid,
          sumY / q.length - cyMid,
        );
        const score = q.length / (1 + dist * 0.08);
        if (score > bestScore) {
          bestScore = score;
          bestComp = q;
        }
      }
    }

    if (bestComp.length >= 40) {
      subjectMask = new Uint8Array(W * H);
      for (const px of bestComp) subjectMask[px] = 1;
      const eroded1 = erodeMask(subjectMask, W, H, 1);
      for (let i = 0; i < W * H; i++) {
        if (subjectMask[i] && !eroded1[i]) silhouetteMask[i] = 1;
      }
    }
  }

  const interiorZone = subjectMask ? erodeMask(subjectMask, W, H, 2) : null;
  const mag = new Float32Array(W * H);
  const ang = new Float32Array(W * H);

  for (let y = validMinY + 1; y <= validMaxY - 1; y++) {
    for (let x = validMinX + 1; x <= validMaxX - 1; x++) {
      const i = y * W + x;
      if (interiorZone && !interiorZone[i]) continue;
      const l = (y * W + (x - 1)) * 3;
      const r = (y * W + (x + 1)) * 3;
      const u = ((y - 1) * W + x) * 3;
      const d = ((y + 1) * W + x) * 3;

      const gxR = sm[r] - sm[l],
        gyR = sm[d] - sm[u];
      const gxG = sm[r + 1] - sm[l + 1],
        gyG = sm[d + 1] - sm[u + 1];
      const gxB = sm[r + 2] - sm[l + 2],
        gyB = sm[d + 2] - sm[u + 2];
      mag[i] = Math.sqrt(
        (gxR * gxR +
          gyR * gyR +
          gxG * gxG +
          gyG * gyG +
          gxB * gxB +
          gyB * gyB) /
          3,
      );
      ang[i] = Math.atan2(
        0.299 * gyR + 0.587 * gyG + 0.114 * gyB,
        0.299 * gxR + 0.587 * gxG + 0.114 * gxB,
      );
    }
  }

  const edgeThresh = Math.max(8, (245 - opts.threshold) * 0.42);
  for (let y = validMinY + 1; y <= validMaxY - 1; y++) {
    for (let x = validMinX + 1; x <= validMaxX - 1; x++) {
      const i = y * W + x;
      const m = mag[i];
      if (m < edgeThresh) continue;
      if (opts.thinEdges) {
        let deg = (ang[i] * 180) / Math.PI;
        if (deg < 0) deg += 180;
        let n1 = 0,
          n2 = 0;
        if (deg < 22.5 || deg >= 157.5) {
          n1 = mag[i - 1];
          n2 = mag[i + 1];
        } else if (deg < 67.5) {
          n1 = mag[i - W + 1];
          n2 = mag[i + W - 1];
        } else if (deg < 112.5) {
          n1 = mag[i - W];
          n2 = mag[i + W];
        } else {
          n1 = mag[i - W - 1];
          n2 = mag[i + W + 1];
        }
        if (m >= n1 && m >= n2) detailMask[i] = 1;
      } else {
        detailMask[i] = 1;
      }
    }
  }

  const silComps = extractComponents(silhouetteMask, W, H, 10, true);
  const detComps = extractComponents(detailMask, W, H, opts.minSpeckle, false);

  const splitComps = (
    comps: StrokeGroup[],
    targetChunk: number,
  ): StrokeGroup[] => {
    const out: StrokeGroup[] = [];
    for (const comp of comps) {
      if (comp.pixels.length <= targetChunk * 1.35) {
        out.push(comp);
      } else {
        const ordered = comp.isSilhouette
          ? [...comp.pixels].sort(
              (a, b) =>
                Math.floor(a / W) - Math.floor(b / W) || (a % W) - (b % W),
            )
          : comp.pixels;
        const parts = Math.ceil(ordered.length / targetChunk);
        const perPart = Math.ceil(ordered.length / parts);
        for (let p = 0; p < parts; p++) {
          const slice = ordered.slice(p * perPart, (p + 1) * perPart);
          if (!slice.length) continue;
          let minX = W,
            maxX = 0,
            minY = H,
            maxY = 0;
          for (const px of slice) {
            const x = px % W,
              y = (px - x) / W;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
          out.push({
            pixels: slice,
            minX,
            maxX,
            minY,
            maxY,
            span: maxX - minX + (maxY - minY),
            isSilhouette: comp.isSilhouette,
          });
        }
      }
    }
    return out;
  };

  const totalSilPx = silComps.reduce((a, c) => a + c.pixels.length, 0);
  const totalDetPx = detComps.reduce((a, c) => a + c.pixels.length, 0);
  const totalInk = totalSilPx + totalDetPx;

  const silGroups = splitComps(
    silComps,
    Math.max(120, Math.ceil(totalSilPx / 2)),
  );
  const detGroups = splitComps(
    detComps,
    Math.max(
      40,
      Math.ceil(totalDetPx / Math.max(1, opts.numSteps - silGroups.length)),
    ),
  );

  if (opts.order === "macro") {
    detGroups.sort(
      (a, b) =>
        b.span * 2 +
        b.pixels.length * 0.25 -
        (a.span * 2 + a.pixels.length * 0.25),
    );
  } else if (opts.order === "top") {
    detGroups.sort((a, b) => a.minY - b.minY || a.minX - b.minX);
  } else {
    detGroups.sort((a, b) => a.minX - b.minX || a.minY - b.minY);
  }

  const strokeGroups = [...silGroups, ...detGroups];
  const actualSteps = Math.max(
    1,
    Math.min(opts.numSteps, Math.max(1, strokeGroups.length)),
  );
  const stepBuckets: StrokeGroup[][] = Array.from(
    { length: actualSteps },
    () => [],
  );

  if (strokeGroups.length > 0) {
    const targetPerStep = totalInk / actualSteps;
    let bucketIdx = 0;
    let currentWeight = 0;
    for (let i = 0; i < strokeGroups.length; i++) {
      const remainingGroups = strokeGroups.length - i;
      const remainingBuckets = actualSteps - bucketIdx;
      if (
        bucketIdx < actualSteps - 1 &&
        currentWeight >= targetPerStep &&
        remainingGroups >= remainingBuckets
      ) {
        bucketIdx++;
        currentWeight = 0;
      }
      stepBuckets[bucketIdx].push(strokeGroups[i]);
      currentWeight += strokeGroups[i].pixels.length;
    }
  }

  const paletteColors = {
    "red-gray": { prev: [148, 163, 184], curr: [220, 38, 38] },
    "blue-gray": { prev: [148, 163, 184], curr: [2, 132, 199] },
    bw: { prev: [30, 41, 59], curr: [0, 0, 0] },
  }[opts.palette];

  const radius = opts.thickness - 1;
  const drawBucket = (
    data: Uint8ClampedArray,
    bucket: StrokeGroup[],
    rgb: number[],
  ) => {
    for (const group of bucket) {
      for (const px of group.pixels) {
        const x0 = px % W;
        const y0 = (px - x0) / W;
        for (let dy = -radius; dy <= radius; dy++) {
          const ny = y0 + dy;
          if (ny < 0 || ny >= H) continue;
          for (let dx = -radius; dx <= radius; dx++) {
            const nx = x0 + dx;
            if (nx < 0 || nx >= W) continue;
            const o = (ny * W + nx) * 4;
            data[o] = rgb[0];
            data[o + 1] = rgb[1];
            data[o + 2] = rgb[2];
            data[o + 3] = 255;
          }
        }
      }
    }
  };

  const frames: StepFrame[] = [];
  for (let s = 0; s < actualSteps; s++) {
    const frame = new ImageData(W, H);
    frame.data.fill(255);
    for (let p = 0; p < s; p++)
      drawBucket(frame.data, stepBuckets[p], paletteColors.prev);
    drawBucket(frame.data, stepBuckets[s], paletteColors.curr);
    frames.push({ label: `Step ${s + 1}`, imageData: frame, isColor: false });
  }

  if (opts.includeColorStep) {
    const colorFrame = new ImageData(W, H);
    colorFrame.data.fill(255);
    const levels = 5;
    for (let i = 0; i < W * H; i++) {
      if (subjectMask && !subjectMask[i]) continue;
      const r = sm[i * 3],
        g = sm[i * 3 + 1],
        b = sm[i * 3 + 2];
      const avg = (r + g + b) / 3;
      const sr = Math.min(255, Math.max(0, avg + (r - avg) * 1.25));
      const sg = Math.min(255, Math.max(0, avg + (g - avg) * 1.25));
      const sb = Math.min(255, Math.max(0, avg + (b - avg) * 1.25));
      colorFrame.data[i * 4] = Math.round((sr / 255) * levels) * (255 / levels);
      colorFrame.data[i * 4 + 1] =
        Math.round((sg / 255) * levels) * (255 / levels);
      colorFrame.data[i * 4 + 2] =
        Math.round((sb / 255) * levels) * (255 / levels);
      colorFrame.data[i * 4 + 3] = 255;
    }
    for (let p = 0; p < actualSteps; p++)
      drawBucket(colorFrame.data, stepBuckets[p], [15, 23, 42]);
    frames.push({ label: "Color", imageData: colorFrame, isColor: true });
  }

  return {
    frames,
    strokeCount: strokeGroups.length,
    layeredSvg: buildLayeredSvgFromBuckets(stepBuckets, W, H),
  };
}
