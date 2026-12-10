export const GEOM_GRID_W = 640;
export const GEOM_GRID_H = 360;
export const GEOM_TOTAL_CELLS = GEOM_GRID_W * GEOM_GRID_H;

export interface SharedGeomSegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  hue: number;
  age: number; // 0..1 normalized birth order / ring depth
  widthScale: number;
  hasJunction: number; // 0 or 1
  // Resolved per-loom line RGB color & width so chained looms remain independent
  r?: number;
  g?: number;
  b?: number;
  colorValid?: number; // 1 = use r,g,b directly; 0 = shader upstream_video fallback
  widthPx?: number;    // resolved pixel line width of owning loom
  locked?: boolean;    // true once baked in 'bake' modScope so style stays frozen
}

export interface SharedGeomData {
  segments: SharedGeomSegment[];
  occupancy: Uint8Array;
  maxLineWidthPx: number;
  triggered: boolean;
  triggerSeq: number;
  resetCount: number;
}

export interface GeomPaletteLike {
  colors: number[][];
  count: number;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hf = ((h % 1) + 1) % 1;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = hf * 6;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hp < 1) { r = c; g = x; }
  else if (hp < 2) { r = x; g = c; }
  else if (hp < 3) { g = c; b = x; }
  else if (hp < 4) { g = x; b = c; }
  else if (hp < 5) { r = x; b = c; }
  else { r = c; b = x; }
  const m = l - 0.5 * c;
  return [r + m, g + m, b + m];
}

function sampleGeomPalette(t: number, pal: GeomPaletteLike | null): [number, number, number] {
  const tf = ((t % 1) + 1) % 1;
  if (!pal || pal.count < 1 || !pal.colors || pal.colors.length === 0) {
    return hslToRgb(tf, 0.85, 0.58);
  }
  if (pal.count === 1) {
    const c0 = pal.colors[0];
    return [c0[0], c0[1], c0[2]];
  }
  const idxF = tf * Math.max(1, pal.count - 1);
  const i0 = Math.max(0, Math.min(7, Math.floor(idxF)));
  const i1 = Math.max(0, Math.min(Math.min(7, pal.count - 1), i0 + 1));
  const f = idxF - Math.floor(idxF);
  const c0 = pal.colors[i0];
  const c1 = pal.colors[i1];
  return [
    c0[0] + (c1[0] - c0[0]) * f,
    c0[1] + (c1[1] - c0[1]) * f,
    c0[2] + (c1[2] - c0[2]) * f,
  ];
}

/**
 * Stamps resolved RGB colors and independent pixel line width onto a loom's own
 * segments so downstream synced looms preserve each loom's distinct style.
 */
export function stampSegmentColors(
  segments: SharedGeomSegment[],
  startIdx: number,
  lineColorMode: string,
  solidRgb: [number, number, number],
  pal: GeomPaletteLike | null,
  lineWidthPx?: number,
  lockOnStamp = false
): void {
  const safeStart = Math.max(0, startIdx);
  for (let i = safeStart; i < segments.length; i++) {
    const seg = segments[i];
    if (lockOnStamp && seg.locked) continue;
    if (lineWidthPx !== undefined) {
      seg.widthPx = lineWidthPx;
    }
    if (lineColorMode === 'upstream_video') {
      seg.r = solidRgb[0];
      seg.g = solidRgb[1];
      seg.b = solidRgb[2];
      seg.colorValid = 0;
      if (lockOnStamp) seg.locked = true;
      continue;
    }

    let rgb: [number, number, number];
    if (lineColorMode === 'solid') {
      rgb = solidRgb;
    } else if (lineColorMode === 'palette') {
      rgb = sampleGeomPalette(seg.hue, pal);
    } else if (lineColorMode === 'age') {
      rgb = sampleGeomPalette(seg.age, pal);
    } else if (lineColorMode === 'angle') {
      rgb = hslToRgb(seg.hue, 0.9, 0.6);
    } else {
      rgb = solidRgb;
    }
    seg.r = rgb[0];
    seg.g = rgb[1];
    seg.b = rgb[2];
    seg.colorValid = 1;
    if (lockOnStamp && seg.hasJunction >= 0.5) {
      // Lock completed segments; keep active frontier heads (hasJunction === 0) unlocked until baked
      seg.locked = true;
    } else if (!lockOnStamp) {
      seg.locked = false;
    }
  }
}

export function rasterizeSegmentToGrid(
  grid: Uint8Array,
  gridW: number,
  gridH: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): void {
  // Compute un-clamped grid coordinates so out-of-bounds endpoints never draw
  // artificial walls along the viewport border (which would falsely enclose outer cells).
  const px0 = Math.round(x0 * (gridW - 1));
  const py0 = Math.round(y0 * (gridH - 1));
  const px1 = Math.round(x1 * (gridW - 1));
  const py1 = Math.round(y1 * (gridH - 1));

  // Fast reject if completely outside bounds
  if (
    (px0 < 0 && px1 < 0) ||
    (px0 >= gridW && px1 >= gridW) ||
    (py0 < 0 && py1 < 0) ||
    (py0 >= gridH && py1 >= gridH)
  ) {
    return;
  }

  let cx = px0;
  let cy = py0;
  const dx = Math.abs(px1 - px0);
  const dy = Math.abs(py1 - py0);
  const sx = px0 < px1 ? 1 : -1;
  const sy = py0 < py1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    if (cx >= 0 && cx < gridW && cy >= 0 && cy < gridH) {
      grid[cy * gridW + cx] = 1;
    }
    if (cx === px1 && cy === py1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
}

export interface CellMapWorkspace {
  visited: Uint8Array;
  bfsQueue: Int32Array;
  regionPixels: Int32Array;
}

export function createCellMapWorkspace(): CellMapWorkspace {
  return {
    visited: new Uint8Array(GEOM_TOTAL_CELLS),
    bfsQueue: new Int32Array(GEOM_TOTAL_CELLS),
    regionPixels: new Int32Array(GEOM_TOTAL_CELLS),
  };
}

/**
 * Flood-fills enclosed empty regions on `occupancy` into `cellMapRGBA`.
 * Regions touching any viewport border are left transparent (A = 0).
 * Dilates every occupied line pixel bordering an enclosed region so cell fills
 * reach cleanly under the centerline of enclosing lines with zero inner gaps.
 */
export function rebuildEnclosedCellMap(
  occupancy: Uint8Array,
  cellMapRGBA: Uint8Array,
  workspace: CellMapWorkspace,
  gridW = GEOM_GRID_W,
  gridH = GEOM_GRID_H
): void {
  const total = gridW * gridH;
  const { visited, bfsQueue, regionPixels } = workspace;

  visited.fill(0);
  cellMapRGBA.fill(0);

  for (let startIdx = 0; startIdx < total; startIdx++) {
    if (occupancy[startIdx] !== 0 || visited[startIdx] !== 0) {
      continue;
    }

    let qHead = 0;
    let qTail = 0;
    let regionCount = 0;
    let sumX = 0;
    let sumY = 0;
    let touchesBorder = false;

    visited[startIdx] = 1;
    bfsQueue[qTail++] = startIdx;

    while (qHead < qTail) {
      const idx = bfsQueue[qHead++];
      regionPixels[regionCount++] = idx;
      const x = idx % gridW;
      const y = (idx / gridW) | 0;
      if (x === 0 || x === gridW - 1 || y === 0 || y === gridH - 1) {
        touchesBorder = true;
      }
      sumX += x;
      sumY += y;

      if (x > 0) {
        const n = idx - 1;
        if (occupancy[n] === 0 && visited[n] === 0) {
          visited[n] = 1;
          bfsQueue[qTail++] = n;
        }
      }
      if (x < gridW - 1) {
        const n = idx + 1;
        if (occupancy[n] === 0 && visited[n] === 0) {
          visited[n] = 1;
          bfsQueue[qTail++] = n;
        }
      }
      if (y > 0) {
        const n = idx - gridW;
        if (occupancy[n] === 0 && visited[n] === 0) {
          visited[n] = 1;
          bfsQueue[qTail++] = n;
        }
      }
      if (y < gridH - 1) {
        const n = idx + gridW;
        if (occupancy[n] === 0 && visited[n] === 0) {
          visited[n] = 1;
          bfsQueue[qTail++] = n;
        }
      }
    }

    if (touchesBorder) {
      continue;
    }

    const cx = Math.round((sumX / regionCount) * 0.5);
    const cy = Math.round((sumY / regionCount) * 0.5);
    let hash = ((cx * 73856093) ^ (cy * 19349663)) >>> 0;
    hash = ((hash ^ (hash >>> 16)) * 0x45d9f3b) >>> 0;
    const cellIdByte = 1 + (hash % 254);
    const areaByte = Math.min(255, Math.max(8, Math.round((Math.sqrt(regionCount) / 140) * 255)));

    for (let i = 0; i < regionCount; i++) {
      const p = regionPixels[i] * 4;
      cellMapRGBA[p] = cellIdByte;
      cellMapRGBA[p + 1] = areaByte;
      cellMapRGBA[p + 2] = Math.min(255, Math.round(((regionPixels[i] % gridW) / gridW) * 255));
      cellMapRGBA[p + 3] = 255;
    }
  }

  // Dilate every occupied line pixel that borders at least one enclosed cell
  // (8-connected check against non-occupied pixels so it never cascades into exterior space).
  // This guarantees small enclosed triangles/diamonds fill cleanly to the exact line centerline.
  for (let idx = 0; idx < total; idx++) {
    if (occupancy[idx] !== 1) continue;
    const x = idx % gridW;
    const y = (idx / gridW) | 0;
    if (x === 0 || x === gridW - 1 || y === 0 || y === gridH - 1) continue;
    let sampleIdx = -1;

    // Prefer 4-connected enclosed neighbors first, then diagonals
    if (x > 0 && occupancy[idx - 1] === 0 && cellMapRGBA[(idx - 1) * 4 + 3] === 255) {
      sampleIdx = idx - 1;
    } else if (x < gridW - 1 && occupancy[idx + 1] === 0 && cellMapRGBA[(idx + 1) * 4 + 3] === 255) {
      sampleIdx = idx + 1;
    } else if (y > 0 && occupancy[idx - gridW] === 0 && cellMapRGBA[(idx - gridW) * 4 + 3] === 255) {
      sampleIdx = idx - gridW;
    } else if (y < gridH - 1 && occupancy[idx + gridW] === 0 && cellMapRGBA[(idx + gridW) * 4 + 3] === 255) {
      sampleIdx = idx + gridW;
    } else if (x > 0 && y > 0 && occupancy[idx - gridW - 1] === 0 && cellMapRGBA[(idx - gridW - 1) * 4 + 3] === 255) {
      sampleIdx = idx - gridW - 1;
    } else if (x < gridW - 1 && y > 0 && occupancy[idx - gridW + 1] === 0 && cellMapRGBA[(idx - gridW + 1) * 4 + 3] === 255) {
      sampleIdx = idx - gridW + 1;
    } else if (x > 0 && y < gridH - 1 && occupancy[idx + gridW - 1] === 0 && cellMapRGBA[(idx + gridW - 1) * 4 + 3] === 255) {
      sampleIdx = idx + gridW - 1;
    } else if (x < gridW - 1 && y < gridH - 1 && occupancy[idx + gridW + 1] === 0 && cellMapRGBA[(idx + gridW + 1) * 4 + 3] === 255) {
      sampleIdx = idx + gridW + 1;
    }

    if (sampleIdx >= 0) {
      const dst = idx * 4;
      const src = sampleIdx * 4;
      cellMapRGBA[dst] = cellMapRGBA[src];
      cellMapRGBA[dst + 1] = cellMapRGBA[src + 1];
      cellMapRGBA[dst + 2] = cellMapRGBA[src + 2];
      cellMapRGBA[dst + 3] = 255;
    }
  }
}

/**
 * Packs segments into 12 floats (48 bytes) per instance:
 *   [x0, y0, x1, y1, hue, age, widthScale, hasJunction, r, g, b, colorValid]
 */
export function packGeomSegmentRange(
  segments: SharedGeomSegment[],
  out: Float32Array,
  startIdx: number,
  count: number
): number {
  const safeStart = Math.max(0, startIdx);
  const actualCount = Math.min(count, Math.max(0, segments.length - safeStart));
  for (let i = 0; i < actualCount; i++) {
    const seg = segments[safeStart + i];
    const base = i * 12;
    out[base] = seg.x0;
    out[base + 1] = seg.y0;
    out[base + 2] = seg.x1;
    out[base + 3] = seg.y1;
    out[base + 4] = seg.hue;
    out[base + 5] = seg.age;
    out[base + 6] = seg.widthPx ?? (seg.widthScale * 2.0);
    out[base + 7] = seg.hasJunction;
    out[base + 8] = seg.r ?? 0;
    out[base + 9] = seg.g ?? 0.94;
    out[base + 10] = seg.b ?? 1;
    out[base + 11] = seg.colorValid ?? 0;
  }
  return actualCount;
}
