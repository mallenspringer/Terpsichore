import type {
  GeoLoomCollisionMode,
  GeoLoomFillMode,
  GeoLoomPreset,
} from '../state/types';
import {
  GEOM_GRID_W,
  GEOM_GRID_H,
  GEOM_TOTAL_CELLS,
  type SharedGeomSegment,
  type SharedGeomData,
  createCellMapWorkspace,
  rebuildEnclosedCellMap,
  packGeomSegmentRange,
} from './GeometryBus';

export const GEOLOOM_GRID_W = GEOM_GRID_W;
export const GEOLOOM_GRID_H = GEOM_GRID_H;
export const GEOLOOM_TOTAL_CELLS = GEOM_TOTAL_CELLS;

export type GeoLoomSegment = SharedGeomSegment;

interface GeoLoomWalker {
  x: number;
  y: number;
  angle: number;
  speed: number;
  hue: number;
  steps: number;
  alive: boolean;
  lastX: number;
  lastY: number;
  distAccum: number;
  depth: number;
}

export interface GeoLoomStepParams {
  preset: GeoLoomPreset;
  seedCount: number;
  growthSpeed: number;
  branchProb: number;
  angleStep: number;
  maxSegments: number;
  collisionMode: GeoLoomCollisionMode;
  fillMode: GeoLoomFillMode;
  holdDuration: number;
  paused: boolean;
  seedCv: number; // 0..1
  audioEnergy: number; // 0..2
  audioTransient: number; // 0..1
  audioSpectrumHue: number; // 0..1
}

export type GeoLoomGeomData = SharedGeomData;

export class GeoLoomSimulation {
  public readonly gridW = GEOLOOM_GRID_W;
  public readonly gridH = GEOLOOM_GRID_H;

  public ownSegments: GeoLoomSegment[] = [];
  public combinedSegments: GeoLoomSegment[] = [];
  public upstreamSegmentCount = 0;
  public ownOccupancy = new Uint8Array(GEOLOOM_TOTAL_CELLS);
  public sharedOccupancy = new Uint8Array(GEOLOOM_TOTAL_CELLS);
  public cellMapRGBA = new Uint8Array(GEOLOOM_TOTAL_CELLS * 4);
  public cellMapDirty = true;
  public cellMapVersion = 0;
  public resetCount = 0;
  public triggered = true;
  public triggerSeq = 0;

  private walkers: GeoLoomWalker[] = [];
  private waitForTrigger = false;
  private lastUpstreamTriggerSeq = -1;
  private lastUpstreamResetCount = -1;
  private rngState = 0x12345678;
  private simTime = 0;
  private holdTimer = 0;
  private currentPreset: GeoLoomPreset = 'pcb_traces';
  private framesSinceCellRebuild = 0;
  private lastSegmentCountForRebuild = -1;

  private cellWorkspace = createCellMapWorkspace();

  constructor(seedOffset = 1) {
    this.rngState = (0x9e3779b9 ^ (seedOffset * 2654435761)) >>> 0 || 1;
    this.reseed('pcb_traces', 6, 45, 0);
  }

  private rand(): number {
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 4294967296;
  }

  private snapAngle(angleRad: number, angleStepDeg: number): number {
    if (angleStepDeg <= 1) return angleRad;
    const stepRad = (angleStepDeg * Math.PI) / 180;
    return Math.round(angleRad / stepRad) * stepRad;
  }

  public clear(): void {
    this.ownSegments = [];
    this.combinedSegments = [];
    this.ownOccupancy.fill(0);
    this.sharedOccupancy.fill(0);
    this.walkers = [];
    this.holdTimer = 0;
    this.cellMapDirty = true;
    this.lastSegmentCountForRebuild = -1;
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

  public trigger(
    preset: GeoLoomPreset,
    seedCount: number,
    angleStepDeg: number,
    seedCv = 0
  ): void {
    this.triggered = true;
    this.triggerSeq++;
    this.reseed(preset, seedCount, angleStepDeg, seedCv);
  }

  public reseed(
    preset: GeoLoomPreset,
    seedCount: number,
    angleStepDeg: number,
    seedCv = 0
  ): void {
    this.currentPreset = preset;
    const count = Math.max(1, Math.min(32, Math.round(seedCount)));
    if (seedCv > 0.001) {
      this.rngState = ((this.rngState + Math.floor(seedCv * 99991)) >>> 0) || 1;
    }

    for (let i = 0; i < count; i++) {
      let x = 0.1 + this.rand() * 0.8;
      let y = 0.1 + this.rand() * 0.8;
      let angle = this.rand() * Math.PI * 2;
      let speed = 0.16 + this.rand() * 0.14;
      const hue = (i / count + this.rand() * 0.15) % 1.0;

      if (preset === 'pcb_traces') {
        // Snap seeds to a crisp PCB grid
        x = Math.round((0.1 + this.rand() * 0.8) * 16) / 16;
        y = Math.round((0.1 + this.rand() * 0.8) * 9) / 9;
        const step = angleStepDeg >= 45 ? angleStepDeg : 45;
        angle = this.snapAngle(angle, step);
      } else if (preset === 'hex_lattice') {
        const hexDirs = 6;
        angle = (Math.floor(this.rand() * hexDirs) * Math.PI) / 3;
      } else if (preset === 'subdivision') {
        x = 0.15 + this.rand() * 0.7;
        y = 0.15 + this.rand() * 0.7;
        const step = angleStepDeg >= 45 ? angleStepDeg : 90;
        angle = this.snapAngle(angle, step);
        speed = 0.24;
      } else if (preset === 'radial_star') {
        const hubX = count > 8 && i % 2 === 1 ? 0.25 + this.rand() * 0.5 : 0.5;
        const hubY = count > 8 && i % 2 === 1 ? 0.25 + this.rand() * 0.5 : 0.5;
        x = hubX;
        y = hubY;
        angle = (i / count) * Math.PI * 2 + (seedCv * Math.PI);
        speed = 0.2;
      } else if (preset === 'truchet_maze') {
        x = Math.round((0.1 + this.rand() * 0.8) * 20) / 20;
        y = Math.round((0.1 + this.rand() * 0.8) * 12) / 12;
        angle = Math.floor(this.rand() * 4) * (Math.PI / 2);
        speed = 0.18;
      } else if (preset === 'chord_loom') {
        const theta = (i / count) * Math.PI * 2 + this.rand() * 0.3;
        x = 0.5 + Math.cos(theta) * 0.44;
        y = 0.5 + Math.sin(theta) * 0.44;
        const targetTheta = theta + Math.PI * (0.65 + this.rand() * 0.7);
        const tx = 0.5 + Math.cos(targetTheta) * 0.44;
        const ty = 0.5 + Math.sin(targetTheta) * 0.44;
        angle = Math.atan2(ty - y, tx - x);
        speed = 0.26;
      }

      this.walkers.push({
        x,
        y,
        angle,
        speed,
        hue,
        steps: 0,
        alive: true,
        lastX: x,
        lastY: y,
        distAccum: 0,
        depth: 0,
      });
    }
  }

  public getGeomOutData(maxLineWidthPx = 2.0): GeoLoomGeomData {
    return {
      segments: this.combinedSegments,
      occupancy: this.sharedOccupancy,
      maxLineWidthPx,
      triggered: this.triggered,
      triggerSeq: this.triggerSeq,
      resetCount: this.resetCount,
    };
  }

  private rasterizeLine(grid: Uint8Array, x0: number, y0: number, x1: number, y1: number): void {
    const px0 = Math.max(0, Math.min(this.gridW - 1, Math.round(x0 * (this.gridW - 1))));
    const py0 = Math.max(0, Math.min(this.gridH - 1, Math.round(y0 * (this.gridH - 1))));
    const px1 = Math.max(0, Math.min(this.gridW - 1, Math.round(x1 * (this.gridW - 1))));
    const py1 = Math.max(0, Math.min(this.gridH - 1, Math.round(y1 * (this.gridH - 1))));

    let cx = px0;
    let cy = py0;
    const dx = Math.abs(px1 - px0);
    const dy = Math.abs(py1 - py0);
    const sx = px0 < px1 ? 1 : -1;
    const sy = py0 < py1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      grid[cy * this.gridW + cx] = 1;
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

  private isOccupied(x: number, y: number): boolean {
    const gx = Math.round(x * (this.gridW - 1));
    const gy = Math.round(y * (this.gridH - 1));
    if (gx < 1 || gx >= this.gridW - 1 || gy < 1 || gy >= this.gridH - 1) return true;
    return this.sharedOccupancy[gy * this.gridW + gx] === 1;
  }

  public step(
    dt: number,
    params: GeoLoomStepParams,
    upstreamGeom: GeoLoomGeomData | null
  ): void {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.simTime += clampedDt;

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
          this.trigger(params.preset, params.seedCount, params.angleStep, params.seedCv);
        }
      }
    }

    if (params.preset !== this.currentPreset) {
      this.currentPreset = params.preset;
      this.clear();
      if (this.triggered) {
        this.reseed(params.preset, params.seedCount, params.angleStep, params.seedCv);
      }
    }

    // Merge upstream occupancy first so walkers respect upstream geometry
    if (upstreamGeom) {
      for (let i = 0; i < GEOLOOM_TOTAL_CELLS; i++) {
        this.sharedOccupancy[i] = this.ownOccupancy[i] | upstreamGeom.occupancy[i];
      }
    } else {
      this.sharedOccupancy.set(this.ownOccupancy);
    }

    const maxSegs = Math.max(50, Math.min(40000, Math.round(params.maxSegments)));

    if (this.triggered && !params.paused) {
      const effectiveSpeed = Math.max(0.02, params.growthSpeed * (1.0 + params.audioEnergy * 0.8));
      const emitDist =
        params.preset === 'truchet_maze'
          ? 0.032
          : params.preset === 'pcb_traces'
            ? 0.024
            : 0.02;

      // In cue_step mode, walkers only grow until maxSegments or all stop, waiting for grow_trig
      // In cycle mode, once full or all dead, hold for holdDuration then clear & reseed
      const allDead = this.walkers.every((w) => !w.alive);
      if ((allDead || this.ownSegments.length >= maxSegs) && params.fillMode === 'cycle') {
        this.holdTimer += clampedDt;
        if (this.holdTimer >= Math.max(0.2, params.holdDuration)) {
          this.clear();
          this.reseed(params.preset, params.seedCount, params.angleStep, params.seedCv);
        }
      } else if (allDead && params.fillMode === 'continuous' && this.ownSegments.length < maxSegs) {
        this.reseed(params.preset, Math.max(1, Math.min(6, Math.round(params.seedCount / 2))), params.angleStep, params.seedCv);
      }

      if (this.ownSegments.length < maxSegs) {
        const newWalkers: GeoLoomWalker[] = [];
        const stepDistBase = effectiveSpeed * clampedDt * 0.35;

        for (let i = 0; i < this.walkers.length; i++) {
          const w = this.walkers[i];
          if (!w.alive) continue;

          const moveDist = Math.min(0.015, w.speed * stepDistBase);
          const nx = w.x + Math.cos(w.angle) * moveDist;
          const ny = w.y + Math.sin(w.angle) * moveDist;

          // Boundary check
          let hitBounds = nx <= 0.01 || nx >= 0.99 || ny <= 0.01 || ny >= 0.99;
          let finalX = nx;
          let finalY = ny;

          if (hitBounds && params.collisionMode === 'wrap') {
            // Emit final segment up to edge, then wrap
            this.pushSegment(w.lastX, w.lastY, Math.max(0.005, Math.min(0.995, nx)), Math.max(0.005, Math.min(0.995, ny)), w.hue, 1.0, false);
            finalX = nx <= 0.01 ? 0.985 : nx >= 0.99 ? 0.015 : nx;
            finalY = ny <= 0.01 ? 0.985 : ny >= 0.99 ? 0.015 : ny;
            w.x = finalX;
            w.y = finalY;
            w.lastX = finalX;
            w.lastY = finalY;
            w.distAccum = 0;
            continue;
          }

          if (hitBounds) {
            finalX = Math.max(0.01, Math.min(0.99, nx));
            finalY = Math.max(0.01, Math.min(0.99, ny));
          }

          // Geometry collision check slightly ahead
          const probeX = finalX + Math.cos(w.angle) * (1.6 / this.gridW);
          const probeY = finalY + Math.sin(w.angle) * (1.6 / this.gridH);
          const midX = (w.x + finalX) * 0.5;
          const midY = (w.y + finalY) * 0.5;
          const hitGeom =
            w.steps > 3 &&
            params.collisionMode !== 'cross' &&
            (this.isOccupied(probeX, probeY) || this.isOccupied(finalX, finalY) || this.isOccupied(midX, midY));

          if (hitBounds || hitGeom) {
            if (Math.hypot(finalX - w.lastX, finalY - w.lastY) > 0.003) {
              this.pushSegment(w.lastX, w.lastY, finalX, finalY, w.hue, 1.0, true);
              w.lastX = finalX;
              w.lastY = finalY;
            }

            if (params.collisionMode === 'bounce' || (params.preset === 'chord_loom' && hitBounds)) {
              if (nx <= 0.01 || nx >= 0.99) {
                w.angle = Math.PI - w.angle;
              } else if (ny <= 0.01 || ny >= 0.99) {
                w.angle = -w.angle;
              } else {
                const turn = this.snapAngle((this.rand() < 0.5 ? 1 : -1) * (Math.PI / 2), params.angleStep);
                w.angle += turn;
              }
              w.x = finalX;
              w.y = finalY;
              w.steps++;
              if (w.steps > 180) w.alive = false;
              continue;
            } else {
              // 'stop'
              w.alive = false;
              // Subdivision preset spawns perpendicular children from midpoint on collision
              if (params.preset === 'subdivision' && w.depth < 5 && this.walkers.length + newWalkers.length < 48) {
                const turnDir = this.rand() < 0.5 ? 1 : -1;
                newWalkers.push({
                  x: finalX,
                  y: finalY,
                  angle: this.snapAngle(w.angle + turnDir * (Math.PI / 2), params.angleStep),
                  speed: w.speed * 0.92,
                  hue: (w.hue + 0.08) % 1.0,
                  steps: 0,
                  alive: true,
                  lastX: finalX,
                  lastY: finalY,
                  distAccum: 0,
                  depth: w.depth + 1,
                });
              }
              continue;
            }
          }

          w.x = finalX;
          w.y = finalY;
          w.steps++;
          w.distAccum += moveDist;

          if (w.distAccum >= emitDist && this.ownSegments.length < maxSegs) {
            const turnChance =
              params.preset === 'truchet_maze'
                ? 0.45
                : params.preset === 'pcb_traces'
                  ? 0.22
                  : params.preset === 'hex_lattice'
                    ? 0.28
                    : params.preset === 'radial_star'
                      ? 0.05
                      : params.preset === 'chord_loom'
                        ? 0.02
                        : 0.12;

            let turned = false;
            if (this.rand() < turnChance) {
              const stepRad = Math.max(15, params.angleStep) * (Math.PI / 180);
              const dir = this.rand() < 0.5 ? 1 : -1;
              w.angle += dir * stepRad;
              turned = true;
            }

            const segHue =
              params.audioSpectrumHue > 0.001
                ? (w.hue * 0.5 + params.audioSpectrumHue * 0.5) % 1.0
                : w.hue;

            this.pushSegment(w.lastX, w.lastY, w.x, w.y, segHue, 1.0, turned);
            w.lastX = w.x;
            w.lastY = w.y;
            w.distAccum = 0;

            // Branching
            const effectiveBranch = Math.min(0.85, params.branchProb + params.audioTransient * 0.35);
            if (
              params.preset !== 'chord_loom' &&
              this.walkers.length + newWalkers.length < 48 &&
              this.rand() < effectiveBranch * 0.35
            ) {
              const branchStep = Math.max(30, params.angleStep) * (Math.PI / 180);
              const dir = this.rand() < 0.5 ? 1 : -1;
              newWalkers.push({
                x: w.x,
                y: w.y,
                angle: w.angle + dir * branchStep,
                speed: w.speed * (0.9 + this.rand() * 0.2),
                hue: (w.hue + 0.06) % 1.0,
                steps: 0,
                alive: true,
                lastX: w.x,
                lastY: w.y,
                distAccum: 0,
                depth: w.depth + 1,
              });
            }
          }
        }

        if (newWalkers.length > 0) {
          this.walkers.push(...newWalkers);
        }
      }
    }

    // Build combined segment list (upstream + own)
    if (upstreamGeom && upstreamGeom.segments.length > 0) {
      this.combinedSegments = upstreamGeom.segments.concat(this.ownSegments);
      if (this.combinedSegments.length > 40000) {
        const dropped = this.combinedSegments.length - 40000;
        this.combinedSegments = this.combinedSegments.slice(dropped);
        this.upstreamSegmentCount = Math.max(0, upstreamGeom.segments.length - dropped);
      } else {
        this.upstreamSegmentCount = upstreamGeom.segments.length;
      }
    } else {
      this.combinedSegments = this.ownSegments;
      this.upstreamSegmentCount = 0;
    }

    // Recompute negative-space cell map (throttled to every 3 frames when dirty)
    this.framesSinceCellRebuild++;
    const segCount = this.combinedSegments.length;
    if (
      this.cellMapDirty ||
      (segCount !== this.lastSegmentCountForRebuild && this.framesSinceCellRebuild >= 3)
    ) {
      this.rebuildCellMap();
      this.framesSinceCellRebuild = 0;
      this.lastSegmentCountForRebuild = segCount;
      this.cellMapDirty = false;
    }
  }

  private pushSegment(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    hue: number,
    widthScale: number,
    hasJunction: boolean
  ): void {
    const age = Math.min(1, this.ownSegments.length / 1000);
    this.ownSegments.push({
      x0,
      y0,
      x1,
      y1,
      hue,
      age,
      widthScale,
      hasJunction: hasJunction ? 1 : 0,
    });
    this.rasterizeLine(this.ownOccupancy, x0, y0, x1, y1);
    this.rasterizeLine(this.sharedOccupancy, x0, y0, x1, y1);
    this.cellMapDirty = true;
  }

  public addManualSegment(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    hue = 0.5,
    widthScale = 1.0,
    hasJunction = false
  ): void {
    this.pushSegment(x0, y0, x1, y1, hue, widthScale, hasJunction);
    this.combinedSegments = this.ownSegments;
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

  public packSegmentRange(out: Float32Array, startIdx: number, count: number): number {
    return packGeomSegmentRange(this.combinedSegments, out, startIdx, count);
  }

  public packInstanceData(out: Float32Array, maxInstances: number): number {
    const count = Math.min(maxInstances, this.combinedSegments.length);
    const startIdx = this.combinedSegments.length - count;
    return packGeomSegmentRange(this.combinedSegments, out, startIdx, count);
  }
}
