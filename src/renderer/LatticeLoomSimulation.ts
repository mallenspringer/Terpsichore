import type {
  LatticeTopology,
  LatticeGrowthPattern,
  LatticeSymmetry,
  LatticeLifecycle,
  LatticeGeomInMode,
  LatticeTrussBrace,
  LoomModScope,
} from '../state/types';
import {
  GEOM_GRID_W,
  GEOM_GRID_H,
  GEOM_TOTAL_CELLS,
  SharedGeomSegment,
  SharedGeomData,
  rasterizeSegmentToGrid,
  createCellMapWorkspace,
  rebuildEnclosedCellMap,
  packGeomSegmentRange,
} from './GeometryBus';

interface CanonicalVertex {
  // Unit-space isotropic coordinates (cellScale = 1.0, gridAngle = 0).
  // For 'diamond', (u, v) store integer lattice basis coords (i, j) so rhombusSkew hinges live!
  u: number;
  v: number;
}

interface CanonicalEdge {
  a: number;
  b: number;
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  ring: number;
  baseOrder: number;
  hue: number;
}

export interface LatticeLoomStepParams {
  topology: LatticeTopology;
  growthPattern: LatticeGrowthPattern;
  symmetry: LatticeSymmetry;
  lifecycle: LatticeLifecycle;
  geomInMode: LatticeGeomInMode;
  trussBrace: LatticeTrussBrace;
  cellScale: number;
  gridAngle: number;
  rhombusSkew: number;
  sweepAngle: number;
  seedCount: number;
  growthSpeed: number;
  fillCap: number;
  holdDuration: number;
  paused: boolean;
  modScope?: LoomModScope;
  aspect: number;
  audioEnergy: number;
  audioTransient: number;
  audioSpectrumHue: number;
}

export class LatticeLoomSimulation {
  public readonly gridW = GEOM_GRID_W;
  public readonly gridH = GEOM_GRID_H;

  public ownSegments: SharedGeomSegment[] = [];
  public combinedSegments: SharedGeomSegment[] = [];
  public upstreamSegmentCount = 0;
  public ownOccupancy = new Uint8Array(GEOM_TOTAL_CELLS);
  public sharedOccupancy = new Uint8Array(GEOM_TOTAL_CELLS);
  public cellMapRGBA = new Uint8Array(GEOM_TOTAL_CELLS * 4);
  public cellMapVersion = 0;
  public resetCount = 0;
  public triggered = true;
  public triggerSeq = 0;

  private orderedEdges: CanonicalEdge[] = [];
  private waitForTrigger = false;
  private lastUpstreamTriggerSeq = -1;
  private lastUpstreamResetCount = -1;
  private maxRing = 1;
  private topologyKey = '';
  private lastTransformKey = '';
  private isDiamondBasis = false;

  // Continuous growth progress in normalized visible-edge units (preserved across live scale/angle/skew modulation!)
  private progress = 0;
  private direction = 1;
  private holdTimer = 0;
  private cueTargetRing = 1;
  private committedEdgeCount = 0;
  private bakedSegments: SharedGeomSegment[] = [];
  private framesSinceCellRebuild = 0;
  private cellMapDirty = true;
  private rngSeed = 1;

  private cellWorkspace = createCellMapWorkspace();

  constructor(seedOffset = 1) {
    this.rngSeed = (0x85ebca6b ^ (seedOffset * 2654435761)) >>> 0 || 1;
  }

  private hashFloat(n: number): number {
    let x = (this.rngSeed ^ Math.imul(n + 1, 0x27d4eb2d)) >>> 0;
    x ^= x >>> 15;
    x = Math.imul(x, 0x85ebca6b) >>> 0;
    x ^= x >>> 13;
    return (x >>> 0) / 4294967296;
  }

  public clear(): void {
    this.progress = 0;
    this.direction = 1;
    this.holdTimer = 0;
    this.cueTargetRing = 1;
    this.committedEdgeCount = 0;
    this.bakedSegments = [];
    this.ownSegments = [];
    this.combinedSegments = [];
    this.ownOccupancy.fill(0);
    this.sharedOccupancy.fill(0);
    this.cellMapDirty = true;
    this.resetCount++;
    this.triggered = !this.waitForTrigger;
  }

  public setWaitForTrigger(wait: boolean): void {
    if (wait && !this.waitForTrigger) {
      this.waitForTrigger = true;
      this.clear();
    } else if (!wait && this.waitForTrigger) {
      this.waitForTrigger = false;
      if (!this.triggered) {
        this.triggered = true;
        this.triggerSeq++;
      }
    }
  }

  public triggerStart(): void {
    if (!this.triggered) {
      this.triggered = true;
      this.triggerSeq++;
    }
  }

  public triggerStep(): void {
    const wasTriggered = this.triggered;
    this.triggerStart();
    if (wasTriggered) {
      this.cueTargetRing = Math.min(this.maxRing + 2, this.cueTargetRing + 1);
    }
  }

  public getGeomOutData(maxLineWidthPx = 2.0): SharedGeomData {
    return {
      segments: this.combinedSegments,
      occupancy: this.sharedOccupancy,
      maxLineWidthPx,
      triggered: this.triggered,
      triggerSeq: this.triggerSeq,
      resetCount: this.resetCount,
    };
  }

  /**
   * Only topological/structural choices trigger a canonical graph rebuild.
   * Continuous geometric parameters (cellScale, gridAngle, rhombusSkew, sweepAngle, lineWidth)
   * NEVER reset growth progress and modulate smoothly in real time!
   */
  private buildTopologyKey(p: LatticeLoomStepParams): string {
    return [
      p.topology,
      p.growthPattern,
      p.symmetry,
      p.trussBrace,
      Math.round(p.seedCount),
    ].join('|');
  }

  private buildTransformKey(p: LatticeLoomStepParams): string {
    return [
      Math.round((p.cellScale || 0.09) * 2000),
      Math.round((p.gridAngle || 0) * 20),
      Math.round((p.rhombusSkew || 60) * 20),
      Math.round((p.sweepAngle || 0) * 10),
      Math.round((p.aspect || 1.777) * 100),
    ].join('|');
  }

  private projectUnitPoint(
    u: number,
    v: number,
    scale: number,
    cosR: number,
    sinR: number,
    aspect: number,
    diamondCos: number,
    diamondSin: number
  ): [number, number] {
    let px = u;
    let py = v;
    if (this.isDiamondBasis) {
      // u = i, v = j basis indices -> smoothly hinges with rhombusSkew!
      px = (u + v) * diamondCos;
      py = (u - v) * diamondSin;
    }
    px *= scale;
    py *= scale;
    const ru = px * cosR - py * sinR;
    const rv = px * sinR + py * cosR;
    return [0.5 + ru / aspect, 0.5 + rv];
  }

  private buildCanonicalLattice(p: LatticeLoomStepParams): void {
    const vertices: CanonicalVertex[] = [];
    const vertMap = new Map<string, number>();
    const edgeSet = new Set<string>();
    const rawEdges: { a: number; b: number; u0: number; v0: number; u1: number; v1: number }[] = [];

    this.isDiamondBasis = p.topology === 'diamond';

    const addVert = (u: number, v: number): number => {
      const ku = Math.round(u * 1000);
      const kv = Math.round(v * 1000);
      const key = `${ku},${kv}`;
      const existing = vertMap.get(key);
      if (existing !== undefined) return existing;
      const id = vertices.length;
      vertices.push({ u, v });
      vertMap.set(key, id);
      return id;
    };

    const addEdge = (u0: number, v0: number, u1: number, v1: number) => {
      const a = addVert(u0, v0);
      const b = addVert(u1, v1);
      if (a === b) return;
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (edgeSet.has(key)) return;
      edgeSet.add(key);
      rawEdges.push({ a, b, u0, v0, u1, v1 });
    };

    // Generous unit-space radius so live cellScale modulation from 0.03..0.28 always covers the screen
    const unitRadius = 15;

    if (p.topology === 'diamond') {
      // Store integer basis (i, j) so rhombusSkew dynamically hinges the diamonds without rebuilding
      const r = 13;
      for (let i = -r; i <= r; i++) {
        for (let j = -r; j <= r; j++) {
          if (Math.abs(i + j) > 18 || Math.abs(i - j) > 18) continue;
          addEdge(i, j, i + 1, j);
          addEdge(i, j, i, j + 1);
        }
      }
    } else if (p.topology === 'tri_grid') {
      const e1x = 1.0;
      const e1y = 0.0;
      const e2x = 0.5;
      const e2y = Math.sqrt(3) * 0.5;
      for (let i = -unitRadius; i <= unitRadius; i++) {
        for (let j = -unitRadius; j <= unitRadius; j++) {
          const u = i * e1x + j * e2x;
          const v = i * e1y + j * e2y;
          if (Math.hypot(u, v) > unitRadius) continue;
          addEdge(u, v, u + e1x, v + e1y);
          addEdge(u, v, u + e2x, v + e2y);
          addEdge(u + e1x, v + e1y, u + e2x, v + e2y);
        }
      }
    } else if (p.topology === 'hex_grid' || p.topology === 'rhombille') {
      const r = 0.72;
      const dx = r * 1.5;
      const dy = r * Math.sqrt(3);
      const cols = 14;
      const rows = 12;
      for (let c = -cols; c <= cols; c++) {
        for (let row = -rows; row <= rows; row++) {
          const cu = c * dx;
          const cv = row * dy + (c & 1 ? dy * 0.5 : 0);
          if (Math.hypot(cu, cv) > unitRadius) continue;
          const corners: [number, number][] = [];
          for (let k = 0; k < 6; k++) {
            const ang = (k * Math.PI) / 3;
            corners.push([cu + Math.cos(ang) * r, cv + Math.sin(ang) * r]);
          }
          for (let k = 0; k < 6; k++) {
            const c0 = corners[k];
            const c1 = corners[(k + 1) % 6];
            addEdge(c0[0], c0[1], c1[0], c1[1]);
          }
          if (p.topology === 'rhombille') {
            for (let k = 0; k < 6; k += 2) {
              addEdge(cu, cv, corners[k][0], corners[k][1]);
            }
          }
        }
      }
    } else if (p.topology === 'truss') {
      const r = 13;
      for (let i = -r; i <= r; i++) {
        for (let j = -r; j <= r; j++) {
          if (Math.hypot(i, j) > r + 1) continue;
          addEdge(i, j, i + 1, j);
          addEdge(i, j, i, j + 1);
          if (p.trussBrace === 'single') {
            addEdge(i, j, i + 1, j + 1);
          } else if (p.trussBrace === 'x_brace') {
            addEdge(i, j, i + 1, j + 1);
            addEdge(i + 1, j, i, j + 1);
          } else if (p.trussBrace === 'alternating') {
            if (((i + j) & 1) === 0) {
              addEdge(i, j, i + 1, j + 1);
            } else {
              addEdge(i + 1, j, i, j + 1);
            }
          }
        }
      }
    } else if (p.topology === 'semi_regular') {
      const s = 1.15;
      const d = s * 0.2928932;
      const gSteps = 11;
      for (let i = -gSteps; i <= gSteps; i++) {
        for (let j = -gSteps; j <= gSteps; j++) {
          const cx = i * s;
          const cy = j * s;
          if (Math.hypot(cx, cy) > unitRadius) continue;
          const h = s * 0.5;
          const pts: [number, number][] = [
            [cx - h + d, cy - h],
            [cx + h - d, cy - h],
            [cx + h, cy - h + d],
            [cx + h, cy + h - d],
            [cx + h - d, cy + h],
            [cx - h + d, cy + h],
            [cx - h, cy + h - d],
            [cx - h, cy - h + d],
          ];
          for (let k = 0; k < 8; k++) {
            const p0 = pts[k];
            const p1 = pts[(k + 1) % 8];
            addEdge(p0[0], p0[1], p1[0], p1[1]);
          }
        }
      }
    } else if (p.topology === 'polar_web') {
      const spokes = 16;
      const ringCount = 15;
      const ringStep = 0.85;
      for (let rIdx = 1; rIdx <= ringCount; rIdx++) {
        const rad = rIdx * ringStep;
        const prevRad = (rIdx - 1) * ringStep;
        for (let k = 0; k < spokes; k++) {
          const a0 = (k / spokes) * Math.PI * 2;
          const a1 = ((k + 1) / spokes) * Math.PI * 2;
          const u0 = Math.cos(a0) * rad;
          const v0 = Math.sin(a0) * rad;
          const u1 = Math.cos(a1) * rad;
          const v1 = Math.sin(a1) * rad;
          addEdge(u0, v0, u1, v1);
          addEdge(Math.cos(a0) * prevRad, Math.sin(a0) * prevRad, u0, v0);
        }
      }
    }

    // Build adjacency list
    const adj: { to: number; edgeIdx: number }[][] = Array.from({ length: vertices.length }, () => []);
    for (let i = 0; i < rawEdges.length; i++) {
      const e = rawEdges[i];
      adj[e.a].push({ to: e.b, edgeIdx: i });
      adj[e.b].push({ to: e.a, edgeIdx: i });
    }

    // Unit-space reference coordinates for seed selection & symmetry
    const refCoord = (v: CanonicalVertex): [number, number] => {
      if (this.isDiamondBasis) {
        return [(v.u + v.v) * 0.866, (v.u - v.v) * 0.5];
      }
      return [v.u, v.v];
    };

    const seeds: number[] = [];
    const sCount = Math.max(1, Math.min(8, Math.round(p.seedCount || 1)));
    const targets: [number, number][] = [[0, 0]];
    for (let s = 1; s < sCount; s++) {
      const ang = ((s - 1) / Math.max(1, sCount - 1)) * Math.PI * 2;
      targets.push([Math.cos(ang) * 3.5, Math.sin(ang) * 3.5]);
    }
    for (const [tx, ty] of targets) {
      let bestId = -1;
      let bestDist = Infinity;
      for (let i = 0; i < vertices.length; i++) {
        const [rx, ry] = refCoord(vertices[i]);
        const d = Math.hypot(rx - tx, ry - ty);
        if (d < bestDist) {
          bestDist = d;
          bestId = i;
        }
      }
      if (bestId >= 0 && !seeds.includes(bestId)) seeds.push(bestId);
    }

    // BFS ring distance from seeds
    const vertDist = new Int32Array(vertices.length).fill(-1);
    const bfsQ: number[] = [];
    for (const s of seeds) {
      vertDist[s] = 0;
      bfsQ.push(s);
    }
    let head = 0;
    while (head < bfsQ.length) {
      const u = bfsQ[head++];
      const du = vertDist[u];
      for (const nb of adj[u]) {
        if (vertDist[nb.to] < 0) {
          vertDist[nb.to] = du + 1;
          bfsQ.push(nb.to);
        }
      }
    }

    let maxRing = 1;
    const edges: CanonicalEdge[] = rawEdges.map((re, idx) => {
      const da = vertDist[re.a] >= 0 ? vertDist[re.a] : 999;
      const db = vertDist[re.b] >= 0 ? vertDist[re.b] : 999;
      const ring = Math.min(da, db);
      if (ring < 999 && ring > maxRing) maxRing = ring;
      const flip = db < da;
      return {
        a: flip ? re.b : re.a,
        b: flip ? re.a : re.b,
        u0: flip ? re.u1 : re.u0,
        v0: flip ? re.v1 : re.v0,
        u1: flip ? re.u0 : re.u1,
        v1: flip ? re.v0 : re.v1,
        ring: ring < 999 ? ring : maxRing + 1,
        baseOrder: idx,
        hue: 0,
      };
    });

    if (p.growthPattern === 'ripple') {
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const [rx0, ry0] = refCoord({ u: e.u0, v: e.v0 });
        const [rx1, ry1] = refCoord({ u: e.u1, v: e.v1 });
        const angNorm = (Math.atan2((ry0 + ry1) * 0.5, (rx0 + rx1) * 0.5) + Math.PI) / (Math.PI * 2);
        e.baseOrder = e.ring + angNorm * 0.85;
      }
    } else if (p.growthPattern === 'dfs_weave') {
      const visitedV = new Uint8Array(vertices.length);
      const edgeOrder = new Float32Array(edges.length).fill(-1);
      let seq = 0;
      const stack: number[] = seeds.length > 0 ? [seeds[0]] : vertices.length > 0 ? [0] : [];
      if (stack.length > 0) visitedV[stack[0]] = 1;
      while (stack.length > 0) {
        const u = stack[stack.length - 1];
        let pushed = false;
        const list = adj[u];
        for (let k = 0; k < list.length; k++) {
          const nb = list[k];
          if (!visitedV[nb.to]) {
            visitedV[nb.to] = 1;
            edgeOrder[nb.edgeIdx] = seq++;
            stack.push(nb.to);
            pushed = true;
            break;
          }
        }
        if (!pushed) stack.pop();
      }
      for (let i = 0; i < edges.length; i++) {
        if (edgeOrder[i] < 0) {
          edgeOrder[i] = seq + this.hashFloat(i) * edges.length;
        }
        edges[i].baseOrder = edgeOrder[i];
      }
    } else if (p.growthPattern === 'spark') {
      for (let i = 0; i < edges.length; i++) {
        edges[i].baseOrder = this.hashFloat(i * 17 + 3);
      }
    }

    // Apply symmetry grouping in unit space
    if (p.symmetry !== 'none' && p.growthPattern !== 'sweep') {
      const symBuckets = new Map<string, number>();
      const symKeyFor = (e: CanonicalEdge): string => {
        const [rx0, ry0] = refCoord({ u: e.u0, v: e.v0 });
        const [rx1, ry1] = refCoord({ u: e.u1, v: e.v1 });
        const mx = (rx0 + rx1) * 0.5;
        const my = (ry0 + ry1) * 0.5;
        if (p.symmetry === 'mirror_2') {
          return `${Math.round(Math.abs(mx) * 6)},${Math.round(my * 6)}`;
        }
        if (p.symmetry === 'quad_4') {
          return `${Math.round(Math.abs(mx) * 6)},${Math.round(Math.abs(my) * 6)}`;
        }
        const r = Math.hypot(mx, my);
        let a = Math.atan2(my, mx);
        if (a < 0) a += Math.PI * 2;
        const sector = Math.PI / 3;
        const foldedA = a % sector;
        const mirrorA = foldedA > sector * 0.5 ? sector - foldedA : foldedA;
        return `${Math.round(r * 6)},${Math.round(mirrorA * 14)}`;
      };
      for (const e of edges) {
        const k = symKeyFor(e);
        const cur = symBuckets.get(k);
        if (cur === undefined || e.baseOrder < cur) symBuckets.set(k, e.baseOrder);
      }
      for (const e of edges) {
        e.baseOrder = symBuckets.get(symKeyFor(e)) ?? e.baseOrder;
      }
    }

    if (p.growthPattern !== 'sweep') {
      edges.sort((a, b) => a.baseOrder - b.baseOrder);
    }

    const invMaxRing = 1 / Math.max(1, maxRing);
    for (let i = 0; i < edges.length; i++) {
      edges[i].hue = (edges[i].ring * invMaxRing + (i / Math.max(1, edges.length)) * 0.25) % 1.0;
    }

    this.orderedEdges = edges;
    this.maxRing = maxRing;
    this.progress = 0;
    this.direction = 1;
    this.holdTimer = 0;
    this.cueTargetRing = 1;
    this.committedEdgeCount = 0;
    this.ownOccupancy.fill(0);
    this.ownSegments = [];
    this.cellMapDirty = true;
    this.resetCount++;
  }

  private edgeHitsUpstream(x0: number, y0: number, x1: number, y1: number, upstreamOcc: Uint8Array): boolean {
    const px0 = Math.round(x0 * (this.gridW - 1));
    const py0 = Math.round(y0 * (this.gridH - 1));
    const px1 = Math.round(x1 * (this.gridW - 1));
    const py1 = Math.round(y1 * (this.gridH - 1));

    let cx = px0;
    let cy = py0;
    const dx = Math.abs(px1 - px0);
    const dy = Math.abs(py1 - py0);
    const sx = px0 < px1 ? 1 : -1;
    const sy = py0 < py1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      if (cx >= 0 && cx < this.gridW && cy >= 0 && cy < this.gridH) {
        if (upstreamOcc[cy * this.gridW + cx] === 1) return true;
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
    return false;
  }

  public step(
    dt: number,
    params: LatticeLoomStepParams,
    upstreamGeom: SharedGeomData | null
  ): void {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));

    // Sync trigger & clear state through geom_in
    if (upstreamGeom) {
      if (upstreamGeom.resetCount !== this.lastUpstreamResetCount) {
        this.lastUpstreamResetCount = upstreamGeom.resetCount;
        if (this.waitForTrigger && !upstreamGeom.triggered) {
          this.clear();
        }
      }
      if (upstreamGeom.triggerSeq !== this.lastUpstreamTriggerSeq) {
        this.lastUpstreamTriggerSeq = upstreamGeom.triggerSeq;
        if (upstreamGeom.triggered && !this.triggered) {
          this.triggerStart();
        }
      }
    }

    const topoKey = this.buildTopologyKey(params);
    if (topoKey !== this.topologyKey) {
      this.topologyKey = topoKey;
      this.buildCanonicalLattice(params);
    }

    if (!this.triggered) {
      this.ownSegments = [];
      this.ownOccupancy.fill(0);
      if (upstreamGeom) {
        this.sharedOccupancy.set(upstreamGeom.occupancy);
        this.combinedSegments = upstreamGeom.segments;
        this.upstreamSegmentCount = upstreamGeom.segments.length;
      } else {
        this.sharedOccupancy.fill(0);
        this.combinedSegments = [];
        this.upstreamSegmentCount = 0;
      }
      return;
    }

    const totalCanonical = this.orderedEdges.length;
    if (totalCanonical === 0) return;

    const aspect = Math.max(0.5, Math.min(3.0, params.aspect || 16 / 9));
    const scale = Math.max(0.03, Math.min(0.28, params.cellScale || 0.09));
    const rotRad = ((params.gridAngle || 0) * Math.PI) / 180;
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);
    const halfSkew = (Math.max(20, Math.min(90, params.rhombusSkew || 60)) * Math.PI) / 360;
    const diamondCos = Math.cos(halfSkew);
    const diamondSin = Math.sin(halfSkew);

    const transformKey = this.buildTransformKey(params);
    const transformChanged = transformKey !== this.lastTransformKey;
    this.lastTransformKey = transformKey;

    // Project canonical edges to current live viewport & keep visible subset
    const swRad = ((params.sweepAngle || 0) * Math.PI) / 180;
    const swX = Math.cos(swRad);
    const swY = Math.sin(swRad);

    const visibleEdges: {
      x0: number; y0: number; x1: number; y1: number;
      ring: number; hue: number; sweepProj: number;
    }[] = [];

    for (let i = 0; i < totalCanonical; i++) {
      const ce = this.orderedEdges[i];
      let [x0, y0] = this.projectUnitPoint(ce.u0, ce.v0, scale, cosR, sinR, aspect, diamondCos, diamondSin);
      let [x1, y1] = this.projectUnitPoint(ce.u1, ce.v1, scale, cosR, sinR, aspect, diamondCos, diamondSin);

      // Cull completely off-screen edges (keep slight 0.06 margin so border intersections stay clean)
      if (
        (x0 < -0.06 && x1 < -0.06) ||
        (x0 > 1.06 && x1 > 1.06) ||
        (y0 < -0.06 && y1 < -0.06) ||
        (y0 > 1.06 && y1 > 1.06)
      ) {
        continue;
      }

      let sweepProj = 0;
      if (params.growthPattern === 'sweep') {
        const p0 = (x0 - 0.5) * swX + (y0 - 0.5) * swY;
        const p1 = (x1 - 0.5) * swX + (y1 - 0.5) * swY;
        if (p1 < p0) {
          const tx = x0; const ty = y0;
          x0 = x1; y0 = y1;
          x1 = tx; y1 = ty;
        }
        sweepProj = (p0 + p1) * 0.5;
      }

      visibleEdges.push({ x0, y0, x1, y1, ring: ce.ring, hue: ce.hue, sweepProj });
    }

    if (params.growthPattern === 'sweep') {
      visibleEdges.sort((a, b) => a.sweepProj - b.sweepProj);
      for (let i = 0; i < visibleEdges.length; i++) {
        visibleEdges[i].ring = Math.floor((i / Math.max(1, visibleEdges.length)) * 10);
      }
    }

    const totalVisible = visibleEdges.length;
    if (totalVisible === 0) return;

    const fillCap = Math.max(0.05, Math.min(1.0, params.fillCap ?? 1.0));
    const capCount = Math.max(1, Math.round(totalVisible * fillCap));

    // Keep progress continuously preserved even when live cellScale changes capCount!
    if (params.modScope !== 'bake' && this.progress > capCount && params.lifecycle === 'fill_hold') {
      this.progress = capCount;
    }

    if (!params.paused) {
      const speedMul = Math.max(0.05, params.growthSpeed * (1.0 + params.audioEnergy * 0.9));
      const edgesPerSec = Math.max(8, totalVisible * 0.14) * speedMul;

      if (params.lifecycle === 'cue_step') {
        if (params.audioTransient > 0.65) {
          this.triggerStep();
        }
        let targetCount = 0;
        for (let i = 0; i < capCount; i++) {
          if (visibleEdges[i].ring <= this.cueTargetRing) targetCount = i + 1;
          else break;
        }
        if (this.progress < targetCount) {
          this.progress = Math.min(targetCount, this.progress + edgesPerSec * clampedDt);
        }
      } else if (params.lifecycle === 'fill_hold') {
        this.progress = Math.min(capCount, this.progress + edgesPerSec * clampedDt);
      } else if (params.lifecycle === 'cycle_clear') {
        if (this.progress < capCount) {
          this.progress = Math.min(capCount, this.progress + edgesPerSec * clampedDt);
        } else {
          this.holdTimer += clampedDt;
          if (this.holdTimer >= Math.max(0.2, params.holdDuration)) {
            this.clear();
          }
        }
      } else if (params.lifecycle === 'cycle_retract' || params.lifecycle === 'ping_pong') {
        if (this.direction > 0) {
          if (this.progress < capCount) {
            this.progress = Math.min(capCount, this.progress + edgesPerSec * clampedDt);
          } else {
            this.holdTimer += clampedDt;
            const waitDur = params.lifecycle === 'ping_pong' ? Math.min(0.4, params.holdDuration) : Math.max(0.2, params.holdDuration);
            if (this.holdTimer >= waitDur) {
              this.holdTimer = 0;
              this.direction = -1;
            }
          }
        } else {
          this.progress = Math.max(0, this.progress - edgesPerSec * clampedDt);
          if (this.progress <= 0.001) {
            this.direction = 1;
            this.holdTimer = 0;
            this.ownOccupancy.fill(0);
            this.committedEdgeCount = 0;
            this.cellMapDirty = true;
            this.resetCount++;
          }
        }
      }
    }

    const headWindow = Math.max(4, Math.min(48, Math.round(totalVisible * 0.03)));
    const activeMaxIdx = Math.min(capCount, Math.ceil(this.progress + headWindow));
    const fullyCommitted = Math.min(capCount, Math.floor(this.progress));
    const useClip = Boolean(upstreamGeom && params.geomInMode === 'clip');

    if (params.modScope === 'bake') {
      // Only shrink bakedSegments when progress actually retracts/clears (never when cellScale changes capCount)
      const targetCommitted = Math.floor(this.progress);
      if (targetCommitted < this.bakedSegments.length) {
        this.bakedSegments.length = Math.max(0, targetCommitted);
        this.ownOccupancy.fill(0);
        for (let i = 0; i < this.bakedSegments.length; i++) {
          const s = this.bakedSegments[i];
          rasterizeSegmentToGrid(this.ownOccupancy, this.gridW, this.gridH, s.x0, s.y0, s.x1, s.y1);
        }
        this.cellMapDirty = true;
      }

      // Bake any newly completed edges using current live transform
      const bakeLimit = Math.min(fullyCommitted, visibleEdges.length);
      for (let i = this.bakedSegments.length; i < bakeLimit; i++) {
        const e = visibleEdges[i];
        if (useClip && upstreamGeom && this.edgeHitsUpstream(e.x0, e.y0, e.x1, e.y1, upstreamGeom.occupancy)) {
          // Push placeholder zero-length / skipped marker? No, track index via bakedSegments or skip cleanly:
          // Keep alignment by pushing a degenerate invisible marker only if needed, or skip if not clipping.
          continue;
        }
        const segHue =
          params.audioSpectrumHue > 0.001
            ? (e.hue * 0.55 + params.audioSpectrumHue * 0.45) % 1.0
            : e.hue;
        this.bakedSegments.push({
          x0: e.x0,
          y0: e.y0,
          x1: e.x1,
          y1: e.y1,
          hue: segHue,
          age: i / Math.max(1, capCount),
          widthScale: 1.0,
          hasJunction: 1,
          locked: false,
        });
        rasterizeSegmentToGrid(this.ownOccupancy, this.gridW, this.gridH, e.x0, e.y0, e.x1, e.y1);
        this.cellMapDirty = true;
      }

      // Live frontier segments (still drawing 0% -> 100%, modulate freely until baked)
      const frontierSegments: SharedGeomSegment[] = [];
      for (let i = fullyCommitted; i < activeMaxIdx; i++) {
        const e = visibleEdges[i];
        if (useClip && upstreamGeom && this.edgeHitsUpstream(e.x0, e.y0, e.x1, e.y1, upstreamGeom.occupancy)) {
          continue;
        }
        const frac = Math.max(0, Math.min(1, (this.progress - i + headWindow * 0.25) / headWindow));
        if (frac <= 0.01) continue;
        const segHue =
          params.audioSpectrumHue > 0.001
            ? (e.hue * 0.55 + params.audioSpectrumHue * 0.45) % 1.0
            : e.hue;
        frontierSegments.push({
          x0: e.x0,
          y0: e.y0,
          x1: e.x0 + (e.x1 - e.x0) * frac,
          y1: e.y0 + (e.y1 - e.y0) * frac,
          hue: segHue,
          age: i / Math.max(1, capCount),
          widthScale: 1.0,
          hasJunction: 0,
          locked: false,
        });
      }

      this.committedEdgeCount = fullyCommitted;
      this.ownSegments = this.bakedSegments.concat(frontierSegments);
    } else {
      if (this.bakedSegments.length > 0) {
        this.bakedSegments = [];
      }
      const newSegments: SharedGeomSegment[] = [];
      const needFullOccRebuild = transformChanged || fullyCommitted < this.committedEdgeCount;
      if (needFullOccRebuild) {
        this.ownOccupancy.fill(0);
        this.committedEdgeCount = 0;
        this.cellMapDirty = true;
      }

      for (let i = 0; i < activeMaxIdx; i++) {
        const e = visibleEdges[i];
        if (useClip && upstreamGeom && this.edgeHitsUpstream(e.x0, e.y0, e.x1, e.y1, upstreamGeom.occupancy)) {
          continue;
        }

        let frac = 1.0;
        if (i >= fullyCommitted) {
          frac = Math.max(0, Math.min(1, (this.progress - i + headWindow * 0.25) / headWindow));
        }
        if (frac <= 0.01) continue;

        const ex1 = e.x0 + (e.x1 - e.x0) * frac;
        const ey1 = e.y0 + (e.y1 - e.y0) * frac;
        const segHue =
          params.audioSpectrumHue > 0.001
            ? (e.hue * 0.55 + params.audioSpectrumHue * 0.45) % 1.0
            : e.hue;

        newSegments.push({
          x0: e.x0,
          y0: e.y0,
          x1: ex1,
          y1: ey1,
          hue: segHue,
          age: i / Math.max(1, capCount),
          widthScale: 1.0,
          hasJunction: frac >= 0.99 ? 1 : 0,
        });

        if (frac >= 0.99 && (needFullOccRebuild || i >= this.committedEdgeCount)) {
          rasterizeSegmentToGrid(this.ownOccupancy, this.gridW, this.gridH, e.x0, e.y0, e.x1, e.y1);
          this.cellMapDirty = true;
        }
      }

      this.committedEdgeCount = fullyCommitted;
      this.ownSegments = newSegments;
    }

    // Merge upstream occupancy & segments
    if (upstreamGeom) {
      for (let i = 0; i < GEOM_TOTAL_CELLS; i++) {
        this.sharedOccupancy[i] = this.ownOccupancy[i] | upstreamGeom.occupancy[i];
      }
      this.combinedSegments = upstreamGeom.segments.concat(this.ownSegments);
      if (this.combinedSegments.length > 40000) {
        const dropped = this.combinedSegments.length - 40000;
        this.combinedSegments = this.combinedSegments.slice(dropped);
        this.upstreamSegmentCount = Math.max(0, upstreamGeom.segments.length - dropped);
      } else {
        this.upstreamSegmentCount = upstreamGeom.segments.length;
      }
    } else {
      this.sharedOccupancy.set(this.ownOccupancy);
      this.combinedSegments = this.ownSegments;
      this.upstreamSegmentCount = 0;
    }

    // Recompute enclosed-only negative-space cell map (throttled every 3 frames when dirty)
    this.framesSinceCellRebuild++;
    if (this.cellMapDirty && this.framesSinceCellRebuild >= 3) {
      this.rebuildCellMap();
      this.framesSinceCellRebuild = 0;
      this.cellMapDirty = false;
    }
  }

  public rebuildCellMap(): void {
    rebuildEnclosedCellMap(
      this.sharedOccupancy,
      this.cellMapRGBA,
      this.cellWorkspace,
      this.gridW,
      this.gridH
    );
    this.cellMapVersion++;
  }

  public getEdgeCount(): number {
    return this.orderedEdges.length;
  }

  public packSegmentRange(out: Float32Array, startIdx: number, count: number): number {
    return packGeomSegmentRange(this.combinedSegments, out, startIdx, count);
  }
}
