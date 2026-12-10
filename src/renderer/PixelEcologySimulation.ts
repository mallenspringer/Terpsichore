import type {
  PixelEcologyBoundary,
  PixelEcologyEmitterLayout,
  PixelInteractionAction,
  PixelSpeciesConfig,
} from '../state/types';

export const PE_GRID_W = 240;
export const PE_GRID_H = 135;
export const PE_TOTAL_CELLS = PE_GRID_W * PE_GRID_H;

const DX8 = [-1, 0, 1, -1, 1, -1, 0, 1];
const DY8 = [-1, -1, -1, 0, 0, 1, 1, 1];
// Co-prime strides relative to 32400 (2^4 * 3^4 * 5^2) -> not divisible by 2, 3, or 5
const STRIDES = [7919, 10477, 13003, 4999, 17389, 21107];

export interface PixelEcologyStepParams {
  species: PixelSpeciesConfig[];
  matrix: PixelInteractionAction[][];
  simSpeed: number;
  seedDensity: number;
  emitIntensity: number;
  mutationRate: number;
  boundaryMode: PixelEcologyBoundary;
  emitterLayout: PixelEcologyEmitterLayout;
  paused: boolean;
  audioEnergy: number;
  audioMutateBoost: number;
}

export class PixelEcologySimulation {
  public readonly gridW = PE_GRID_W;
  public readonly gridH = PE_GRID_H;

  // 0 = empty, 1..6 = species 0..5
  public speciesGrid = new Uint8Array(PE_TOTAL_CELLS);
  public ageGrid = new Uint8Array(PE_TOTAL_CELLS);
  public flashGrid = new Uint8Array(PE_TOTAL_CELLS);
  public rgbaOut = new Uint8Array(PE_TOTAL_CELLS * 4);
  public version = 0;

  private rngState = 0x517cc1b7;
  private stepAccum = 0;
  private stepCount = 0;
  private initialized = false;

  constructor(seedOffset = 1) {
    this.rngSeed(seedOffset);
  }

  public rngSeed(seedOffset: number): void {
    this.rngState = (0x9e3779b9 ^ Math.imul(seedOffset, 2654435761)) >>> 0 || 1;
  }

  private rand(): number {
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 4294967296;
  }

  private randInt(max: number): number {
    return (this.rand() * max) | 0;
  }

  public setCell(x: number, y: number, speciesIdx0To5: number, flash = 0): void {
    if (x < 0 || x >= this.gridW || y < 0 || y >= this.gridH) return;
    const idx = y * this.gridW + x;
    this.speciesGrid[idx] = Math.max(0, Math.min(6, speciesIdx0To5 + 1));
    this.ageGrid[idx] = 0;
    this.flashGrid[idx] = flash;
  }

  public getCellSpecies(x: number, y: number): number {
    if (x < 0 || x >= this.gridW || y < 0 || y >= this.gridH) return -1;
    return this.speciesGrid[y * this.gridW + x] - 1;
  }

  public countAlive(): number {
    let c = 0;
    for (let i = 0; i < PE_TOTAL_CELLS; i++) {
      if (this.speciesGrid[i] > 0) c++;
    }
    return c;
  }

  public clear(): void {
    this.speciesGrid.fill(0);
    this.ageGrid.fill(0);
    this.flashGrid.fill(0);
    this.packRGBA();
  }

  private pickEnabledSpecies(species: PixelSpeciesConfig[]): number {
    const enabled: number[] = [];
    for (let i = 0; i < Math.min(6, species.length); i++) {
      if (species[i]?.enabled !== false) enabled.push(i);
    }
    if (enabled.length === 0) return -1;
    return enabled[this.randInt(enabled.length)];
  }

  private spawnAtLayout(
    layout: PixelEcologyEmitterLayout,
    spIdx: number,
    flash = 160
  ): void {
    const w = this.gridW;
    const h = this.gridH;
    let x = 0;
    let y = 0;

    if (layout === 'center') {
      x = Math.floor(w * 0.5 + (this.rand() - 0.5) * w * 0.14);
      y = Math.floor(h * 0.5 + (this.rand() - 0.5) * h * 0.18);
    } else if (layout === 'ring') {
      const ang = (spIdx / 6) * Math.PI * 2 + (this.rand() - 0.5) * 0.55;
      const rad = 0.28 + (this.rand() - 0.5) * 0.08;
      x = Math.floor((0.5 + Math.cos(ang) * rad * 0.75) * w);
      y = Math.floor((0.5 + Math.sin(ang) * rad) * h);
    } else if (layout === 'corners') {
      const c = spIdx % 4;
      const cx = c === 0 || c === 2 ? 0.14 : 0.86;
      const cy = c < 2 ? 0.18 : 0.82;
      x = Math.floor((cx + (this.rand() - 0.5) * 0.12) * w);
      y = Math.floor((cy + (this.rand() - 0.5) * 0.15) * h);
    } else if (layout === 'bars') {
      x = Math.floor(((spIdx + 0.5 + (this.rand() - 0.5) * 0.55) / 6) * w);
      y = this.randInt(h);
    } else {
      x = this.randInt(w);
      y = this.randInt(h);
    }

    x = Math.max(0, Math.min(w - 1, x));
    y = Math.max(0, Math.min(h - 1, y));
    const idx = y * w + x;
    if (this.speciesGrid[idx] === 0) {
      this.speciesGrid[idx] = spIdx + 1;
      this.ageGrid[idx] = 0;
      this.flashGrid[idx] = flash;
    }
  }

  public seedBurst(
    layout: PixelEcologyEmitterLayout,
    species: PixelSpeciesConfig[],
    density: number
  ): void {
    const count = Math.max(40, Math.round(PE_TOTAL_CELLS * Math.max(0.01, Math.min(0.5, density))));
    for (let i = 0; i < count; i++) {
      const sp = this.pickEnabledSpecies(species);
      if (sp < 0) break;
      this.spawnAtLayout(layout, sp, 180);
    }
    this.packRGBA();
  }

  public mutateWave(species: PixelSpeciesConfig[], fraction = 0.18): void {
    for (let i = 0; i < PE_TOTAL_CELLS; i++) {
      if (this.speciesGrid[i] > 0 && this.rand() < fraction) {
        const sp = this.pickEnabledSpecies(species);
        if (sp >= 0) {
          this.speciesGrid[i] = sp + 1;
          this.ageGrid[i] = 0;
          this.flashGrid[i] = 255;
        }
      }
    }
    this.packRGBA();
  }

  private resolveNeighbor(
    x: number,
    y: number,
    dx: number,
    dy: number,
    boundary: PixelEcologyBoundary
  ): number {
    let nx = x + dx;
    let ny = y + dy;
    if (boundary === 'wrap') {
      if (nx < 0) nx += this.gridW;
      else if (nx >= this.gridW) nx -= this.gridW;
      if (ny < 0) ny += this.gridH;
      else if (ny >= this.gridH) ny -= this.gridH;
      return ny * this.gridW + nx;
    }
    if (nx < 0 || nx >= this.gridW || ny < 0 || ny >= this.gridH) return -1;
    return ny * this.gridW + nx;
  }

  public stepOnce(
    species: PixelSpeciesConfig[],
    matrix: PixelInteractionAction[][],
    mutationRate: number,
    boundary: PixelEcologyBoundary
  ): void {
    const stride = STRIDES[this.stepCount % STRIDES.length];
    let idx = this.randInt(PE_TOTAL_CELLS);
    this.stepCount++;

    for (let step = 0; step < PE_TOTAL_CELLS; step++) {
      idx = (idx + stride) % PE_TOTAL_CELLS;
      const spVal = this.speciesGrid[idx];
      if (spVal === 0) continue;

      const spA = spVal - 1;
      const cfgA = species[spA];
      if (!cfgA || cfgA.enabled === false) {
        this.speciesGrid[idx] = 0;
        continue;
      }

      // Decay reaction flash shimmer
      if (this.flashGrid[idx] > 0) {
        this.flashGrid[idx] = this.flashGrid[idx] > 18 ? this.flashGrid[idx] - 18 : 0;
      }

      // Age & lifespan mortality
      const age = this.ageGrid[idx];
      if (age < 255) this.ageGrid[idx] = age + 1;
      if (cfgA.lifespan > 0.01) {
        const deathChance = cfgA.lifespan * 0.035 * (0.25 + age / 255);
        if (this.rand() < deathChance) {
          this.speciesGrid[idx] = 0;
          this.ageGrid[idx] = 0;
          this.flashGrid[idx] = 0;
          continue;
        }
      }

      // Spontaneous mutation
      if (mutationRate > 0 && this.rand() < mutationRate * 0.25) {
        const nextSp = this.pickEnabledSpecies(species);
        if (nextSp >= 0) {
          this.speciesGrid[idx] = nextSp + 1;
          this.ageGrid[idx] = 0;
          this.flashGrid[idx] = 255;
        }
      }

      const x = idx % this.gridW;
      const y = (idx / this.gridW) | 0;
      const dir = this.randInt(8);
      const nIdx = this.resolveNeighbor(x, y, DX8[dir], DY8[dir], boundary);
      if (nIdx < 0) continue;

      const nVal = this.speciesGrid[nIdx];
      if (nVal === 0) {
        // Empty neighbor: move according to species mobility
        if (this.rand() < cfgA.mobility) {
          this.speciesGrid[nIdx] = spVal;
          this.ageGrid[nIdx] = this.ageGrid[idx];
          this.flashGrid[nIdx] = this.flashGrid[idx];
          this.speciesGrid[idx] = 0;
          this.ageGrid[idx] = 0;
          this.flashGrid[idx] = 0;
        }
      } else {
        const spB = nVal - 1;
        const action: PixelInteractionAction = matrix[spA]?.[spB] ?? 'none';
        if (action === 'multiply') {
          // Spawn up to 4 copies of spA into empty 8-neighbors
          let spawned = 0;
          for (let k = 0; k < 8 && spawned < 4; k++) {
            const d = (dir + k) & 7;
            const tIdx = this.resolveNeighbor(x, y, DX8[d], DY8[d], boundary);
            if (tIdx >= 0 && this.speciesGrid[tIdx] === 0) {
              this.speciesGrid[tIdx] = spVal;
              this.ageGrid[tIdx] = 0;
              this.flashGrid[tIdx] = 255;
              spawned++;
            }
          }
          this.flashGrid[idx] = 255;
        } else if (action === 'obliterate') {
          this.speciesGrid[idx] = 0;
          this.ageGrid[idx] = 0;
          this.flashGrid[idx] = 0;
        } else if (action === 'convert') {
          this.speciesGrid[nIdx] = spVal;
          this.ageGrid[nIdx] = 0;
          this.flashGrid[nIdx] = 255;
        } else if (action === 'mutate') {
          const next = (spA + 1) % 6;
          if (species[next]?.enabled !== false) {
            this.speciesGrid[idx] = next + 1;
            this.ageGrid[idx] = 0;
            this.flashGrid[idx] = 255;
          }
        } else if (action === 'repel') {
          const oppIdx = this.resolveNeighbor(x, y, -DX8[dir], -DY8[dir], boundary);
          if (oppIdx >= 0 && this.speciesGrid[oppIdx] === 0) {
            this.speciesGrid[oppIdx] = spVal;
            this.ageGrid[oppIdx] = this.ageGrid[idx];
            this.flashGrid[oppIdx] = 200;
            this.speciesGrid[idx] = 0;
            this.ageGrid[idx] = 0;
            this.flashGrid[idx] = 0;
          }
        } else if (action === 'spawn_next') {
          const child = (spA + spB + 1) % 6;
          if (species[child]?.enabled !== false) {
            for (let k = 0; k < 8; k++) {
              const d = (dir + k) & 7;
              const tIdx = this.resolveNeighbor(x, y, DX8[d], DY8[d], boundary);
              if (tIdx >= 0 && this.speciesGrid[tIdx] === 0) {
                this.speciesGrid[tIdx] = child + 1;
                this.ageGrid[tIdx] = 0;
                this.flashGrid[tIdx] = 255;
                break;
              }
            }
          }
        }
      }
    }
  }

  public step(dt: number, params: PixelEcologyStepParams): void {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    if (!this.initialized) {
      this.initialized = true;
      this.seedBurst(params.emitterLayout, params.species, params.seedDensity);
    }

    if (params.paused) return;

    const effSpeed = Math.max(0.05, params.simSpeed * (1.0 + params.audioEnergy));
    this.stepAccum += clampedDt * effSpeed * 22.0;

    const subSteps = Math.min(4, Math.floor(this.stepAccum));
    if (subSteps <= 0) return;
    this.stepAccum -= subSteps;

    const effMutate = Math.min(0.2, Math.max(0, params.mutationRate + params.audioMutateBoost));

    for (let s = 0; s < subSteps; s++) {
      // Continuous emitters per species
      if (params.emitIntensity > 0.01) {
        const totalEmit = Math.round(params.emitIntensity * 28);
        for (let e = 0; e < totalEmit; e++) {
          const sp = this.pickEnabledSpecies(params.species);
          if (sp < 0) break;
          if (this.rand() < (params.species[sp]?.emitRate ?? 0.5)) {
            this.spawnAtLayout(params.emitterLayout, sp, 140);
          }
        }
      }
      this.stepOnce(params.species, params.matrix, effMutate, params.boundaryMode);
    }

    this.packRGBA();
  }

  public packRGBA(): void {
    for (let i = 0; i < PE_TOTAL_CELLS; i++) {
      const sp = this.speciesGrid[i];
      const p = i * 4;
      this.rgbaOut[p] = sp;
      this.rgbaOut[p + 1] = this.ageGrid[i];
      this.rgbaOut[p + 2] = this.flashGrid[i];
      this.rgbaOut[p + 3] = sp > 0 ? 255 : 0;
    }
    this.version++;
  }
}
