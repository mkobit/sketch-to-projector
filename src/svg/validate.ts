export interface SvgValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  stepCount: number;
  hasColorLayer: boolean;
  byteSize: number;
}

export const MAX_SVG_BYTES = 64 * 1024;

const FORBIDDEN_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /<script\b/i, reason: "Contains forbidden <script> element" },
  {
    pattern: /<foreignObject\b/i,
    reason: "Contains forbidden <foreignObject> element",
  },
  { pattern: /<iframe\b/i, reason: "Contains forbidden <iframe> element" },
  { pattern: /<object\b/i, reason: "Contains forbidden <object> element" },
  { pattern: /<embed\b/i, reason: "Contains forbidden <embed> element" },
  { pattern: /javascript:/i, reason: "Contains forbidden javascript: URI" },
  {
    pattern: /\bon[a-z]+\s*=/i,
    reason: "Contains forbidden inline event handler (on*=)",
  },
  {
    pattern: /(?:xlink:)?href\s*=\s*["']https?:/i,
    reason: "Contains forbidden external HTTP(S) href",
  },
];

export function validateLayeredSvg(
  svgText: string,
  filename = "drawing.svg",
): SvgValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const byteSize = new TextEncoder().encode(svgText).length;

  if (byteSize === 0) {
    errors.push(`${filename}: file is empty`);
  } else if (byteSize > MAX_SVG_BYTES) {
    errors.push(
      `${filename}: exceeds ${MAX_SVG_BYTES} byte limit (${byteSize} bytes)`,
    );
  }

  const rootMatch = svgText.match(/<svg\b([^>]*)>/i);
  if (!rootMatch) {
    errors.push(`${filename}: missing root <svg> element`);
  } else {
    const attrs = rootMatch[1];
    const vbMatch = attrs.match(/\bviewBox\s*=\s*["']\s*([^"']+)\s*["']/i);
    if (!vbMatch) {
      errors.push(
        `${filename}: missing viewBox attribute (expected "0 0 160 128")`,
      );
    } else {
      const normalized = vbMatch[1].replace(/\s+/g, " ").trim();
      if (normalized === "0 0 160 120") {
        warnings.push(
          `${filename}: viewBox is "0 0 160 120" (canonical is "0 0 160 128")`,
        );
      } else if (normalized !== "0 0 160 128") {
        errors.push(
          `${filename}: invalid viewBox "${normalized}" (expected "0 0 160 128")`,
        );
      }
    }
  }

  for (const { pattern, reason } of FORBIDDEN_PATTERNS) {
    if (pattern.test(svgText)) {
      errors.push(`${filename}: ${reason}`);
    }
  }

  const stepNums: number[] = [];
  const stepRegex = /<g\b[^>]*\bdata-step\s*=\s*["']([^"']+)["'][^>]*>/gi;
  for (const match of svgText.matchAll(stepRegex)) {
    const raw = match[1].trim();
    const num = Number(raw);
    if (!Number.isInteger(num) || num < 1) {
      errors.push(
        `${filename}: invalid data-step="${raw}" (must be positive integer >= 1)`,
      );
    } else {
      stepNums.push(num);
    }
  }

  if (stepNums.length === 0) {
    errors.push(
      `${filename}: must contain at least one <g data-step="1"> layer`,
    );
  } else {
    const sorted = [...stepNums].sort((a, b) => a - b);
    const unique = new Set(sorted);
    if (unique.size !== sorted.length) {
      errors.push(
        `${filename}: duplicate data-step numbers found (${sorted.join(", ")})`,
      );
    }
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i] !== i + 1) {
        errors.push(
          `${filename}: data-step numbers must be contiguous 1..${sorted.length} (found ${sorted.join(", ")})`,
        );
        break;
      }
    }
  }

  const colorMatches =
    svgText.match(/<g\b[^>]*\bdata-color(?:\s*=\s*["'][^"']*["'])?[^>]*>/gi) ??
    [];
  if (colorMatches.length > 1) {
    errors.push(
      `${filename}: found ${colorMatches.length} <g data-color> layers (at most 1 allowed)`,
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stepCount: stepNums.length,
    hasColorLayer: colorMatches.length === 1,
    byteSize,
  };
}
