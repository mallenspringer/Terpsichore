import { useEngineStore } from '../state/store';
import { SensorZoneConfig } from '../state/types';

export interface SensorSignals {
  motion: number;            // 0..1 smoothed motion (or foreground coverage for proximity)
  rawMotion: number;         // 0..1 instant motion
  gate: number;              // 0 or 1
  trig: number;              // 1 on crossing/trigger pulse, holds ~100ms
  r: number;                 // 0..1
  g: number;                 // 0..1
  b: number;                 // 0..1
  hue: number;               // 0..1
  sat: number;               // 0..1
  luma: number;              // 0..1
  proximity?: number;        // 0..1 perspective-linearized IRL proximity
  rawProximity?: number;     // 0..1 unsmoothed proximity
  velocity?: number;         // -1..+1 bipolar velocity CV (approaching +, receding -), mapped via floor/ceiling
  rawVelocity?: number;      // signed corridor-lengths per second
  detectedY?: number;        // 0..1 normalized image Y of tracked floor contact (-1 if empty)
  thresholdTrigs?: number[]; // 0 or 1 trigger pulses for T1..T4
}

/**
 * Maps a signed real-world velocity (corridor-lengths/sec) to bipolar CV [-1, +1]
 * using a deadzone `floor` and full-scale `ceiling`.
 */
export function mapVelocityToCV(
  rawVel: number,
  floor = 0.05,
  ceiling = 1.0
): number {
  const f = Math.max(0, floor);
  const c = Math.max(f + 0.01, ceiling);
  const absV = Math.abs(rawVel);
  if (absV <= f) return 0;
  const mag = Math.min(1, (absV - f) / (c - f));
  return rawVel >= 0 ? mag : -mag;
}

/**
 * 1D Projective Homography (cross-ratio) mapping vertical image coordinate `y`
 * to linearized real-world proximity `p` in [0, 1].
 *
 * - farY  -> p = 0.0 (farthest line, smallest Y in image)
 * - midY  -> p = 0.5 (real-world halfway point between far and near)
 * - nearY -> p = 1.0 (closest line, largest Y in image)
 */
export function computePerspectiveProximity(
  y: number,
  farY: number,
  midY: number,
  nearY: number
): number {
  const f = Math.min(farY, nearY);
  const n = Math.max(farY, nearY);
  const span = n - f;
  if (span <= 1e-5) return 0;

  if (y <= f) return 0;
  if (y >= n) return 1;

  // Clamp midY strictly inside (f, n) so cross-ratio stays well-defined
  const m = Math.max(f + span * 0.02, Math.min(n - span * 0.02, midY));

  const a = (y - f) * (n - m);
  const b = (n - y) * (m - f);
  const denom = a + b;
  if (denom <= 1e-9) return (y - f) / span;
  return Math.max(0, Math.min(1, a / denom));
}

/**
 * Inverse 1D Projective Homography: maps a real-world proximity `p` in [0, 1]
 * back to normalized image Y coordinate (for drawing perspective-spaced ticks).
 */
export function proximityToImageY(
  p: number,
  farY: number,
  midY: number,
  nearY: number
): number {
  const f = Math.min(farY, nearY);
  const n = Math.max(farY, nearY);
  const span = n - f;
  if (span <= 1e-5) return f;

  const pc = Math.max(0, Math.min(1, p));
  if (pc <= 0) return f;
  if (pc >= 1) return n;

  const m = Math.max(f + span * 0.02, Math.min(n - span * 0.02, midY));
  const w0 = (1 - pc) * (n - m);
  const w1 = pc * (m - f);
  const denom = w0 + w1;
  if (denom <= 1e-9) return f + pc * span;
  return (f * w0 + n * w1) / denom;
}

interface LineTracker {
  sideAActive: boolean;
  sideBActive: boolean;
  timeA: number;
  timeB: number;
  lastCrossTime: number;
}

interface ProximityThresholdState {
  side: 'unknown' | 'far' | 'near';
  lastCrossTime: number;
  trigExpiry: number;
}

interface ProximityTracker {
  lastValidProximity: number;
  lastProximity: number;
  lastTime: number;
  wasPresent: boolean;
  smoothedRawVelocity: number;
  thresholds: Map<string, ProximityThresholdState>;
}

export class SensorEngine {
  private static instance: SensorEngine;

  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private activeDeviceId: string = '';
  private isRunning: boolean = false;
  private animFrameId: number | null = null;

  // Analysis offscreen canvas
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private width = 320;
  private height = 180;
  private prevFrame: Uint8ClampedArray | null = null;
  private lastMirrored: boolean = true;

  // Background plate state (for proximity sensing)
  private bgFrame: Uint8ClampedArray | null = null;
  private bgCaptureRemaining = 0;
  private bgAccum: Float32Array | null = null;
  private bgAccumCount = 0;
  private fgMask: Uint8Array | null = null;

  // Signal state
  private sensorValues: Map<string, SensorSignals> = new Map();
  private trigExpiries: Map<string, number> = new Map();
  private lineTrackers: Map<string, LineTracker> = new Map();
  private proximityTrackers: Map<string, ProximityTracker> = new Map();
  private listeners: Set<() => void> = new Set();

  private constructor() {
    if (typeof window !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = this.width;
      this.canvas.height = this.height;
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });

      // Subscribe to store changes to keep device / enabled in sync
      useEngineStore.subscribe((state) => {
        const sys = state.sensorSystem;
        if (!sys) return;
        if (sys.deviceId !== this.activeDeviceId) {
          this.setDevice(sys.deviceId);
        }
      });
    }
  }

  public static getInstance(): SensorEngine {
    if (!SensorEngine.instance) {
      SensorEngine.instance = new SensorEngine();
    }
    return SensorEngine.instance;
  }

  public getVideoElement(): HTMLVideoElement | null {
    return this.video;
  }

  public getStream(): MediaStream | null {
    return this.stream;
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public getSensorSignals(sensorId: string): SensorSignals | undefined {
    return this.sensorValues.get(sensorId);
  }

  public getAllSignals(): Map<string, SensorSignals> {
    return this.sensorValues;
  }

  public captureBackground(numFrames = 12): void {
    this.bgCaptureRemaining = Math.max(1, numFrames);
    this.bgAccum = null;
    this.bgAccumCount = 0;
  }

  public setBackgroundFrame(pixels: Uint8ClampedArray): void {
    this.bgFrame = new Uint8ClampedArray(pixels);
    this.bgCaptureRemaining = 0;
    this.bgAccum = null;
    this.bgAccumCount = 0;
  }

  public clearBackground(): void {
    this.bgFrame = null;
    this.bgCaptureRemaining = 0;
    this.bgAccum = null;
    this.bgAccumCount = 0;
    this.fgMask = null;
  }

  public hasBackground(): boolean {
    return this.bgFrame !== null;
  }

  public isCapturingBackground(): boolean {
    return this.bgCaptureRemaining > 0;
  }

  public getForegroundMask(): Uint8Array | null {
    return this.fgMask;
  }

  public getAnalysisDimensions(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  public async setDevice(deviceId: string): Promise<boolean> {
    this.activeDeviceId = deviceId;
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }

    if (!deviceId && deviceId !== '') {
      this.stop();
      return false;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return false;
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: deviceId
          ? {
              deviceId: { exact: deviceId },
              width: { ideal: 1920, max: 3840 },
              height: { ideal: 1080, max: 2160 },
              aspectRatio: { ideal: 1.7777777778 }
            }
          : {
              width: { ideal: 1920, max: 3840 },
              height: { ideal: 1080, max: 2160 },
              aspectRatio: { ideal: 1.7777777778 }
            },
        audio: false
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.stream = stream;

      if (!this.video) {
        this.video = document.createElement('video');
        this.video.muted = true;
        this.video.playsInline = true;
        this.video.autoplay = true;
      }
      this.video.srcObject = stream;
      await this.video.play().catch(() => {});

      if (!this.isRunning) {
        this.start();
      }
      return true;
    } catch (err) {
      console.warn('SensorEngine: could not access media device:', err);
      return false;
    }
  }

  public start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.loop();
  }

  public stop() {
    this.isRunning = false;
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
    }
  }

  private loop = () => {
    if (!this.isRunning) return;
    this.processFrame();
    this.animFrameId = requestAnimationFrame(this.loop);
  };

  public processFrame() {
    if (!this.video || !this.ctx || this.video.readyState < 2) {
      return;
    }

    const vidW = this.video.videoWidth || 16;
    const vidH = this.video.videoHeight || 9;
    const targetW = 320;
    const targetH = Math.max(90, Math.min(320, Math.round(targetW * (vidH / vidW))));

    if (this.width !== targetW || this.height !== targetH) {
      this.width = targetW;
      this.height = targetH;
      if (this.canvas) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
      this.prevFrame = null;
      this.bgFrame = null;
      this.fgMask = null;
    }

    const w = this.width;
    const h = this.height;

    const state = useEngineStore.getState();
    const sensorSystem = state.sensorSystem;
    const isMirrored = sensorSystem?.mirror ?? true;

    if (this.lastMirrored !== isMirrored) {
      this.lastMirrored = isMirrored;
      this.prevFrame = null;
      this.bgFrame = null;
      this.fgMask = null;
    }

    if (isMirrored) {
      this.ctx.save();
      this.ctx.translate(w, 0);
      this.ctx.scale(-1, 1);
      this.ctx.drawImage(this.video, 0, 0, w, h);
      this.ctx.restore();
    } else {
      this.ctx.drawImage(this.video, 0, 0, w, h);
    }

    let imgData: ImageData;
    try {
      imgData = this.ctx.getImageData(0, 0, w, h);
    } catch {
      return;
    }

    const currentPixels = imgData.data;

    // Background plate multi-frame averaging capture
    if (this.bgCaptureRemaining > 0) {
      if (!this.bgAccum || this.bgAccum.length !== currentPixels.length) {
        this.bgAccum = new Float32Array(currentPixels.length);
        this.bgAccumCount = 0;
      }
      for (let i = 0; i < currentPixels.length; i++) {
        this.bgAccum[i] += currentPixels[i];
      }
      this.bgAccumCount++;
      this.bgCaptureRemaining--;

      if (this.bgCaptureRemaining === 0 && this.bgAccumCount > 0) {
        const bg = new Uint8ClampedArray(currentPixels.length);
        const inv = 1 / this.bgAccumCount;
        for (let i = 0; i < currentPixels.length; i++) {
          bg[i] = Math.round(this.bgAccum[i] * inv);
        }
        this.bgFrame = bg;
        this.bgAccum = null;
        this.bgAccumCount = 0;
      }
    }

    const prev = this.prevFrame;
    const now = performance.now();

    const sensors = sensorSystem?.sensors || [];

    if (!prev || prev.length !== currentPixels.length) {
      this.prevFrame = new Uint8ClampedArray(currentPixels);
      return;
    }

    // Prepare foreground mask buffer if any proximity sensor is active
    const hasProximity = sensors.some(s => s.enabled && s.type === 'proximity');
    if (hasProximity && this.bgFrame && this.bgFrame.length === currentPixels.length) {
      if (!this.fgMask || this.fgMask.length !== w * h) {
        this.fgMask = new Uint8Array(w * h);
      } else {
        this.fgMask.fill(0);
      }
    }

    sensors.forEach((sensor) => {
      if (!sensor.enabled) {
        return;
      }

      let signals = this.sensorValues.get(sensor.id);
      if (!signals) {
        signals = {
          motion: 0,
          rawMotion: 0,
          gate: 0,
          trig: 0,
          r: 0,
          g: 0,
          b: 0,
          hue: 0,
          sat: 0,
          luma: 0,
          proximity: 0,
          rawProximity: 0,
          velocity: 0,
          rawVelocity: 0,
          detectedY: -1,
          thresholdTrigs: [0, 0, 0, 0]
        };
        this.sensorValues.set(sensor.id, signals);
      }

      if (sensor.type === 'line') {
        this.processLineSensor(sensor, currentPixels, prev, w, h, signals, now);
      } else if (sensor.type === 'circle') {
        this.processCircleSensor(sensor, currentPixels, prev, w, h, signals, now);
      } else if (sensor.type === 'proximity') {
        this.processProximitySensor(sensor, currentPixels, this.bgFrame, w, h, signals, now);
      } else {
        // default: rect
        this.processRectSensor(sensor, currentPixels, prev, w, h, signals, now);
      }

      // Check trigger pulse expiry (e.g. 100ms pulse duration)
      const expiry = this.trigExpiries.get(sensor.id) ?? 0;
      if (now > expiry) {
        signals.trig = 0;
      }
    });

    // Copy current frame to prevFrame
    prev.set(currentPixels);

    // Notify UI subscribers
    this.listeners.forEach(cb => cb());
  }

  private processRectSensor(
    sensor: SensorZoneConfig,
    curr: Uint8ClampedArray,
    prev: Uint8ClampedArray,
    w: number,
    h: number,
    out: SensorSignals,
    now: number
  ) {
    const rx = Math.max(0, Math.min(1, sensor.x ?? 0));
    const ry = Math.max(0, Math.min(1, sensor.y ?? 0));
    const rw = Math.max(0.01, Math.min(1 - rx, sensor.width ?? 0.2));
    const rh = Math.max(0.01, Math.min(1 - ry, sensor.height ?? 0.2));

    const x0 = Math.floor(rx * w);
    const y0 = Math.floor(ry * h);
    const x1 = Math.min(w, Math.floor((rx + rw) * w));
    const y1 = Math.min(h, Math.floor((ry + rh) * h));

    let diffSum = 0;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;

    for (let y = y0; y < y1; y++) {
      let idx = (y * w + x0) * 4;
      for (let x = x0; x < x1; x++, idx += 4) {
        const cr = curr[idx];
        const cg = curr[idx + 1];
        const cb = curr[idx + 2];

        const pr = prev[idx];
        const pg = prev[idx + 1];
        const pb = prev[idx + 2];

        // Luma differencing
        const cluma = 0.299 * cr + 0.587 * cg + 0.114 * cb;
        const pluma = 0.299 * pr + 0.587 * pg + 0.114 * pb;
        diffSum += Math.abs(cluma - pluma);

        rSum += cr;
        gSum += cg;
        bSum += cb;
        count++;
      }
    }

    this.finalizeZoneSignals(sensor, count, diffSum, rSum, gSum, bSum, out, now);
  }

  private processCircleSensor(
    sensor: SensorZoneConfig,
    curr: Uint8ClampedArray,
    prev: Uint8ClampedArray,
    w: number,
    h: number,
    out: SensorSignals,
    now: number
  ) {
    const cx = (sensor.cx ?? 0.5) * w;
    const cy = (sensor.cy ?? 0.5) * h;
    const radiusNorm = sensor.radius ?? 0.15;
    const rPx = radiusNorm * Math.min(w, h);
    const rSq = rPx * rPx;

    const x0 = Math.max(0, Math.floor(cx - rPx));
    const x1 = Math.min(w, Math.ceil(cx + rPx));
    const y0 = Math.max(0, Math.floor(cy - rPx));
    const y1 = Math.min(h, Math.ceil(cy + rPx));

    let diffSum = 0;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;

    for (let y = y0; y < y1; y++) {
      const dy = y - cy;
      const dySq = dy * dy;
      let idx = (y * w + x0) * 4;
      for (let x = x0; x < x1; x++, idx += 4) {
        const dx = x - cx;
        if (dx * dx + dySq <= rSq) {
          const cr = curr[idx];
          const cg = curr[idx + 1];
          const cb = curr[idx + 2];

          const pr = prev[idx];
          const pg = prev[idx + 1];
          const pb = prev[idx + 2];

          const cluma = 0.299 * cr + 0.587 * cg + 0.114 * cb;
          const pluma = 0.299 * pr + 0.587 * pg + 0.114 * pb;
          diffSum += Math.abs(cluma - pluma);

          rSum += cr;
          gSum += cg;
          bSum += cb;
          count++;
        }
      }
    }

    this.finalizeZoneSignals(sensor, count, diffSum, rSum, gSum, bSum, out, now);
  }

  private finalizeZoneSignals(
    sensor: SensorZoneConfig,
    count: number,
    diffSum: number,
    rSum: number,
    gSum: number,
    bSum: number,
    out: SensorSignals,
    now: number
  ) {
    if (count <= 0) return;

    // Average color
    const r = (rSum / count) / 255.0;
    const g = (gSum / count) / 255.0;
    const b = (bSum / count) / 255.0;
    out.r = r;
    out.g = g;
    out.b = b;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    out.luma = 0.299 * r + 0.587 * g + 0.114 * b;
    out.sat = max === 0 ? 0 : delta / max;

    if (delta === 0) {
      out.hue = 0;
    } else if (max === r) {
      out.hue = (((g - b) / delta) % 6 + 6) % 6 / 6.0;
    } else if (max === g) {
      out.hue = (((b - r) / delta) + 2) / 6.0;
    } else {
      out.hue = (((r - g) / delta) + 4) / 6.0;
    }

    // Motion calculation
    const sens = (sensor.sensitivity ?? 0.5) * 8.0;
    const avgDiff = (diffSum / count) / 255.0;
    const rawMotion = Math.min(1.0, avgDiff * sens);
    out.rawMotion = rawMotion;

    // Smoothing
    const smoothing = Math.max(0, Math.min(0.95, sensor.smoothing ?? 0.3));
    out.motion = out.motion * smoothing + rawMotion * (1.0 - smoothing);

    // Gate & Trigger logic
    const threshold = sensor.threshold ?? 0.3;
    const isOver = sensor.algorithm === 'chrominance'
      ? out.luma >= threshold
      : out.motion >= threshold;

    const prevGate = out.gate;
    out.gate = isOver ? 1.0 : 0.0;

    if (out.gate > 0 && prevGate === 0) {
      out.trig = 1.0;
      this.trigExpiries.set(sensor.id, now + 100);
    }
  }

  private processLineSensor(
    sensor: SensorZoneConfig,
    curr: Uint8ClampedArray,
    prev: Uint8ClampedArray,
    w: number,
    h: number,
    out: SensorSignals,
    now: number
  ) {
    const x1 = (sensor.x1 ?? 0.2) * w;
    const y1 = (sensor.y1 ?? 0.5) * h;
    const x2 = (sensor.x2 ?? 0.8) * w;
    const y2 = (sensor.y2 ?? 0.5) * h;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return;

    // Normal vector
    const nx = -dy / len;
    const ny = dx / len;
    const offsetPx = 5; // distance from line for strip A and strip B

    const numSamples = Math.max(5, Math.floor(len / 2));
    let diffA = 0;
    let diffB = 0;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let sampleCount = 0;

    for (let i = 0; i <= numSamples; i++) {
      const t = i / numSamples;
      const lx = x1 + dx * t;
      const ly = y1 + dy * t;

      // Strip A (negative normal)
      const ax = Math.max(0, Math.min(w - 1, Math.round(lx - nx * offsetPx)));
      const ay = Math.max(0, Math.min(h - 1, Math.round(ly - ny * offsetPx)));
      const aIdx = (ay * w + ax) * 4;

      const aCr = curr[aIdx];
      const aCg = curr[aIdx + 1];
      const aCb = curr[aIdx + 2];
      const aPr = prev[aIdx];
      const aPg = prev[aIdx + 1];
      const aPb = prev[aIdx + 2];
      diffA += Math.abs((0.299 * aCr + 0.587 * aCg + 0.114 * aCb) - (0.299 * aPr + 0.587 * aPg + 0.114 * aPb));

      // Strip B (positive normal)
      const bx = Math.max(0, Math.min(w - 1, Math.round(lx + nx * offsetPx)));
      const by = Math.max(0, Math.min(h - 1, Math.round(ly + ny * offsetPx)));
      const bIdx = (by * w + bx) * 4;

      const bCr = curr[bIdx];
      const bCg = curr[bIdx + 1];
      const bCb = curr[bIdx + 2];
      const bPr = prev[bIdx];
      const bPg = prev[bIdx + 1];
      const bPb = prev[bIdx + 2];
      diffB += Math.abs((0.299 * bCr + 0.587 * bCg + 0.114 * bCb) - (0.299 * bPr + 0.587 * bPg + 0.114 * bPb));

      // On-line color
      const cx = Math.max(0, Math.min(w - 1, Math.round(lx)));
      const cy = Math.max(0, Math.min(h - 1, Math.round(ly)));
      const cIdx = (cy * w + cx) * 4;
      rSum += curr[cIdx];
      gSum += curr[cIdx + 1];
      bSum += curr[cIdx + 2];
      sampleCount++;
    }

    if (sampleCount === 0) return;

    // Average color on line
    out.r = (rSum / sampleCount) / 255.0;
    out.g = (gSum / sampleCount) / 255.0;
    out.b = (bSum / sampleCount) / 255.0;
    out.luma = 0.299 * out.r + 0.587 * out.g + 0.114 * out.b;

    // Differencing on strip A and strip B
    const sens = (sensor.sensitivity ?? 0.5) * 8.0;
    const avgA = (diffA / sampleCount) / 255.0 * sens;
    const avgB = (diffB / sampleCount) / 255.0 * sens;
    const rawMotion = Math.min(1.0, (avgA + avgB) * 0.5);
    out.rawMotion = rawMotion;

    const smoothing = Math.max(0, Math.min(0.95, sensor.smoothing ?? 0.2));
    out.motion = out.motion * smoothing + rawMotion * (1.0 - smoothing);

    // Directional tripwire crossing logic
    const threshold = sensor.threshold ?? 0.25;
    let tracker = this.lineTrackers.get(sensor.id);
    if (!tracker) {
      tracker = { sideAActive: false, sideBActive: false, timeA: 0, timeB: 0, lastCrossTime: 0 };
      this.lineTrackers.set(sensor.id, tracker);
    }

    const aActive = avgA >= threshold;
    const bActive = avgB >= threshold;

    if (aActive && !tracker.sideAActive) {
      tracker.timeA = now;
    }
    if (bActive && !tracker.sideBActive) {
      tracker.timeB = now;
    }

    tracker.sideAActive = aActive;
    tracker.sideBActive = bActive;

    // Check crossing if both activated within a 400ms window
    const direction = sensor.lineDirection || 'both';
    let crossed = false;

    if (aActive && bActive && (now - tracker.lastCrossTime > 300)) {
      const deltaT = tracker.timeB - tracker.timeA; // positive: A first, then B (A -> B)
      if (Math.abs(deltaT) < 400) {
        if (direction === 'both') {
          crossed = true;
        } else if (direction === 'a_to_b' && deltaT > 0) {
          crossed = true;
        } else if (direction === 'b_to_a' && deltaT < 0) {
          crossed = true;
        }
      }
    } else if ((aActive || bActive) && direction === 'both' && (now - tracker.lastCrossTime > 300)) {
      if (out.motion >= threshold) {
        crossed = true;
      }
    }

    if (crossed) {
      tracker.lastCrossTime = now;
      out.gate = 1.0;
      out.trig = 1.0;
      this.trigExpiries.set(sensor.id, now + 100);
    } else {
      // Hold gate if tripwire currently occupied
      out.gate = (aActive || bActive) ? 1.0 : 0.0;
    }
  }

  private processProximitySensor(
    sensor: SensorZoneConfig,
    curr: Uint8ClampedArray,
    bg: Uint8ClampedArray | null,
    w: number,
    h: number,
    out: SensorSignals,
    now: number
  ) {
    if (!out.thresholdTrigs || out.thresholdTrigs.length < 4) {
      out.thresholdTrigs = [0, 0, 0, 0];
    }

    if (!bg || bg.length !== curr.length) {
      out.gate = 0;
      out.rawMotion = 0;
      out.motion = 0;
      out.detectedY = -1;
      if (!sensor.holdLastValue) {
        out.proximity = 0;
        out.rawProximity = 0;
      }
      out.velocity = 0;
      out.rawVelocity = 0;
      out.thresholdTrigs[0] = 0;
      out.thresholdTrigs[1] = 0;
      out.thresholdTrigs[2] = 0;
      out.thresholdTrigs[3] = 0;
      return;
    }

    const rx = Math.max(0, Math.min(1, sensor.x ?? 0.1));
    const ry = Math.max(0, Math.min(1, sensor.y ?? 0.1));
    const rw = Math.max(0.02, Math.min(1 - rx, sensor.width ?? 0.8));
    const rh = Math.max(0.02, Math.min(1 - ry, sensor.height ?? 0.8));

    const farY = Math.max(0, Math.min(1, sensor.farY ?? ry));
    const nearY = Math.max(0, Math.min(1, sensor.nearY ?? (ry + rh)));
    const topNorm = Math.min(farY, nearY);
    const botNorm = Math.max(farY, nearY);
    const midY = Math.max(
      topNorm + 0.005,
      Math.min(botNorm - 0.005, sensor.midY ?? (topNorm + (botNorm - topNorm) * 0.35))
    );

    const x0 = Math.max(0, Math.floor(rx * w));
    const x1 = Math.min(w, Math.ceil((rx + rw) * w));
    const y0 = Math.max(0, Math.floor(topNorm * h));
    const y1 = Math.min(h, Math.ceil(botNorm * h));
    const rowWidth = x1 - x0;
    const rowCount = y1 - y0;

    if (rowWidth <= 0 || rowCount <= 1) return;

    // Sensitivity maps to pixel difference threshold (higher sensitivity = smaller threshold)
    const sens = Math.max(0.05, Math.min(1.0, sensor.sensitivity ?? 0.5));
    const pixelThresh = 10 + (1.0 - sens) * 55; // ~37.5 at sens=0.5

    const rowFgCounts = new Uint16Array(rowCount);
    let totalFg = 0;
    let totalPixels = 0;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;

    for (let y = y0; y < y1; y++) {
      let fgInRow = 0;
      let idx = (y * w + x0) * 4;
      let maskIdx = y * w + x0;
      for (let x = x0; x < x1; x++, idx += 4, maskIdx++) {
        const cr = curr[idx];
        const cg = curr[idx + 1];
        const cb = curr[idx + 2];
        const br = bg[idx];
        const bgG = bg[idx + 1];
        const bb = bg[idx + 2];

        const cLuma = 0.299 * cr + 0.587 * cg + 0.114 * cb;
        const bLuma = 0.299 * br + 0.587 * bgG + 0.114 * bb;
        const dLuma = Math.abs(cLuma - bLuma);
        const dMax = Math.max(Math.abs(cr - br), Math.abs(cg - bgG), Math.abs(cb - bb));

        let isFg = dLuma >= pixelThresh || dMax >= pixelThresh * 1.25;

        // Shadow suppression: darkening with preserved chromaticity ratio
        if (isFg && cLuma < bLuma && bLuma > 20 && cLuma > bLuma * 0.35 && dLuma < pixelThresh * 2.2) {
          const invC = 1 / Math.max(1, cLuma);
          const invB = 1 / bLuma;
          const cDiff =
            Math.abs(cr * invC - br * invB) +
            Math.abs(cg * invC - bgG * invB) +
            Math.abs(cb * invC - bb * invB);
          if (cDiff < 0.22) {
            isFg = false;
          }
        }

        if (isFg) {
          fgInRow++;
          totalFg++;
          rSum += cr;
          gSum += cg;
          bSum += cb;
          if (this.fgMask) {
            this.fgMask[maskIdx] = 1;
          }
        }
        totalPixels++;
      }
      rowFgCounts[y - y0] = fgInRow;
    }

    // Row occupancy filter (prevents isolated single-pixel noise from tripping lines)
    const minRowFg = Math.max(3, Math.floor(rowWidth * 0.05));
    let occupiedRows = 0;
    let closestRow = -1;
    let weightedYSum = 0;
    let weightedFgSum = 0;

    for (let r = 0; r < rowCount; r++) {
      const currOcc = rowFgCounts[r] >= minRowFg;
      const neighborOcc =
        (r > 0 && rowFgCounts[r - 1] >= minRowFg) ||
        (r < rowCount - 1 && rowFgCounts[r + 1] >= minRowFg);

      if (currOcc && neighborOcc) {
        occupiedRows++;
        const absY = y0 + r;
        closestRow = absY; // scanning top-to-bottom, so last valid row is lowest (closest)
        weightedYSum += absY * rowFgCounts[r];
        weightedFgSum += rowFgCounts[r];
      }
    }

    const hasPresence = occupiedRows >= 2;
    const fgRatio = totalPixels > 0 ? Math.min(1, totalFg / totalPixels) : 0;

    // Color stats of detected foreground (or corridor if empty)
    if (totalFg > 0) {
      out.r = (rSum / totalFg) / 255;
      out.g = (gSum / totalFg) / 255;
      out.b = (bSum / totalFg) / 255;
      out.luma = 0.299 * out.r + 0.587 * out.g + 0.114 * out.b;
    }

    out.rawMotion = fgRatio;
    const smoothing = Math.max(0, Math.min(0.95, sensor.smoothing ?? 0.25));
    out.motion = out.motion * smoothing + fgRatio * (1 - smoothing);
    out.gate = hasPresence ? 1.0 : 0.0;

    let tracker = this.proximityTrackers.get(sensor.id);
    if (!tracker) {
      tracker = {
        lastValidProximity: 0,
        lastProximity: 0,
        lastTime: now,
        wasPresent: false,
        smoothedRawVelocity: 0,
        thresholds: new Map()
      };
      this.proximityTrackers.set(sensor.id, tracker);
    }

    let rawProx = 0;
    if (hasPresence) {
      const trackMode = sensor.proximityTrackMode || 'closest';
      const trackedY =
        trackMode === 'average' && weightedFgSum > 0
          ? (weightedYSum / weightedFgSum) / h
          : (closestRow + 0.5) / h;

      out.detectedY = trackedY;
      rawProx = computePerspectiveProximity(trackedY, farY, midY, nearY);
      tracker.lastValidProximity = rawProx;
    } else {
      out.detectedY = -1;
      rawProx = sensor.holdLastValue ? tracker.lastValidProximity : 0.0;
    }

    out.rawProximity = rawProx;
    const prevProx = out.proximity ?? 0;
    const smoothedProx =
      hasPresence || !sensor.holdLastValue
        ? prevProx * smoothing + rawProx * (1 - smoothing)
        : prevProx;
    out.proximity = Math.max(0, Math.min(1, smoothedProx));

    // Compute signed IRL velocity (corridor-lengths/sec) and map via floor/ceiling to [-1, +1]
    const dtSec = Math.max(0.004, Math.min(0.5, (now - tracker.lastTime) / 1000));
    const velSmooth = Math.min(0.92, smoothing * 0.8);
    if (hasPresence && tracker.wasPresent && now > tracker.lastTime) {
      const instVel = (out.proximity - tracker.lastProximity) / dtSec;
      tracker.smoothedRawVelocity =
        tracker.smoothedRawVelocity * velSmooth + instVel * (1 - velSmooth);
    } else if (!hasPresence) {
      tracker.smoothedRawVelocity *= velSmooth;
      if (Math.abs(tracker.smoothedRawVelocity) < 0.001) {
        tracker.smoothedRawVelocity = 0;
      }
    } else {
      // Entry frame: avoid artificial jump spike from 0 -> entry position
      tracker.smoothedRawVelocity = 0;
    }

    tracker.lastProximity = out.proximity;
    tracker.lastTime = now;
    tracker.wasPresent = hasPresence;

    const velFloor = sensor.velocityFloor ?? 0.05;
    const velCeil = sensor.velocityCeiling ?? 1.0;
    out.rawVelocity = tracker.smoothedRawVelocity;
    out.velocity = mapVelocityToCV(tracker.smoothedRawVelocity, velFloor, velCeil);

    // Evaluate directional threshold lines (up to 4: T1..T4)
    const thresholds = sensor.proximityThresholds || [];
    const HYST = 0.025;
    const COOLDOWN_MS = 250;
    let anyTriggered = false;

    for (let i = 0; i < 4; i++) {
      const line = thresholds[i];
      if (!line) {
        out.thresholdTrigs[i] = 0;
        continue;
      }

      const threshP = computePerspectiveProximity(line.y, farY, midY, nearY);
      let tState = tracker.thresholds.get(line.id);
      if (!tState) {
        tState = {
          side: out.proximity >= threshP ? 'near' : 'far',
          lastCrossTime: 0,
          trigExpiry: 0
        };
        tracker.thresholds.set(line.id, tState);
      }

      const p = out.proximity;
      let fired = false;

      if (tState.side === 'far' && p >= threshP + HYST) {
        tState.side = 'near';
        if (
          (line.direction === 'approaching' || line.direction === 'both') &&
          now - tState.lastCrossTime > COOLDOWN_MS
        ) {
          fired = true;
        }
      } else if (tState.side === 'near' && p <= threshP - HYST) {
        tState.side = 'far';
        if (
          (line.direction === 'receding' || line.direction === 'both') &&
          now - tState.lastCrossTime > COOLDOWN_MS
        ) {
          fired = true;
        }
      }

      if (fired) {
        tState.lastCrossTime = now;
        tState.trigExpiry = now + 100;
        anyTriggered = true;
      }

      out.thresholdTrigs[i] = now <= tState.trigExpiry ? 1.0 : 0.0;
    }

    if (anyTriggered) {
      out.trig = 1.0;
      this.trigExpiries.set(sensor.id, now + 100);
    }
  }
}
