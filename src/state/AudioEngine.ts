import { AudioBusData } from './types';
import { EnvelopeFollower } from '../dsp/EnvelopeFollower';
import { YinPitchDetector } from '../dsp/YinPitchDetector';
import { LpcFormantTracker } from '../dsp/LpcFormantTracker';
import { SpectralTimbreExtractor } from '../dsp/SpectralTimbreExtractor';
import { SpeechCadenceTracker, SpeechCadenceConfig } from '../dsp/SpeechCadenceTracker';

export class AudioEngine {
  private static instance: AudioEngine;

  public context: AudioContext;
  private sources: Map<string, MediaElementAudioSourceNode> = new Map();
  private analyzers: Map<string, AnalyserNode> = new Map();
  private moduleGains: Map<string, GainNode> = new Map();
  private layerGains: Map<string, GainNode> = new Map();
  private masterGain: GainNode;
  private channelSplitters: Map<string, ChannelSplitterNode> = new Map();
  private channelGains: Map<string, GainNode> = new Map();

  // Dynamic Effect Nodes for Audio Transformers
  private processingNodes: Map<string, {
    input: GainNode;
    filter: BiquadFilterNode;
    comp: DynamicsCompressorNode;
    dryGain: GainNode;
    wetGain: GainNode;
    output: GainNode;
    analyzer: AnalyserNode;
    bus: AudioBusData;
  }> = new Map();

  private modulatorNodes: Map<string, {
    input: GainNode;
    dryGain: GainNode;
    wetGain: GainNode;
    ringOsc: OscillatorNode;
    ringMult: GainNode;
    ringMix: GainNode;
    octaveClean: GainNode;
    octaveHigh1: WaveShaperNode;
    octaveHigh2: WaveShaperNode;
    octaveHigh1Gain: GainNode;
    octaveHigh2Gain: GainNode;
    octaveSub1: GainNode;
    octaveSub2: GainNode;
    output: GainNode;
    analyzer: AnalyserNode;
    bus: AudioBusData;
  }> = new Map();

  private gateNodes: Map<string, {
    input: GainNode;
    dryGain: GainNode;
    wetGain: GainNode;
    gateGain: GainNode;
    output: GainNode;
    inputAnalyzer: AnalyserNode;
    outputAnalyzer: AnalyserNode;
    bus: AudioBusData;
    thresholdDb: number;
    bypass: boolean;
    isOpen: boolean;
    releaseMs: number;
  }> = new Map();
  private streamGates: Map<string, {
    inputAnalyzer: AnalyserNode;
    gateGain: GainNode;
    enabled: boolean;
    thresholdDb: number;
    mode: 'voice' | 'music';
    isOpen: boolean;
    lastAboveSec: number;
  }> = new Map();
  private pendingStreamGateConfigs: Map<string, {
    enabled: boolean;
    thresholdDb: number;
    mode: 'voice' | 'music';
  }> = new Map();

  private activeConnections: Map<string, string> = new Map(); // nodeId -> fromBusId
  private activeModConnections: Map<string, string> = new Map(); // nodeId -> fromBusId
  private activeLayerAudioTargets: Map<string, string | null> = new Map(); // layerId -> busId or null (default source)

  // Dynamic DSP Extractor Instances per Bus
  private envelopeFollowers: Map<string, EnvelopeFollower> = new Map();
  private pitchDetectors: Map<string, YinPitchDetector> = new Map();
  private formantTrackers: Map<string, LpcFormantTracker> = new Map();
  private timbreExtractors: Map<string, SpectralTimbreExtractor> = new Map();
  private cadenceTrackers: Map<string, SpeechCadenceTracker> = new Map();
  private streams: Map<string, MediaStream> = new Map();

  // Global Audio Bus Registry
  private buses: Map<string, AudioBusData> = new Map();
  private tempoTrackers: WeakMap<AudioBusData, {
    lowEma: number;
    fluxEma: number;
    lastOnsetSec: number;
    onsets: number[];
    wasRising: boolean;
  }> = new WeakMap();
  private fftSize = 2048;
  private gateInputScratch = new Float32Array(2048);
  private _masterMuted = false;

  private constructor() {
    this.context = new (window.AudioContext || (window as any).webkitAudioContext)();

    this.masterGain = this.context.createGain();
    this.masterGain.connect(this.context.destination);

    // Initialize Default Buses & analyze master bus for unpatched fallbacks
    this.initializeBus('master', 'Master Audio');
    if (typeof this.context.createAnalyser === 'function') {
      const masterAnalyzer = this.context.createAnalyser();
      masterAnalyzer.fftSize = this.fftSize;
      masterAnalyzer.smoothingTimeConstant = 0.6;
      this.masterGain.connect(masterAnalyzer);
      this.analyzers.set('master', masterAnalyzer);
    }
  }

  public static getInstance(): AudioEngine {
    if (!AudioEngine.instance) {
      AudioEngine.instance = new AudioEngine();
    }
    return AudioEngine.instance;
  }

  public async resume() {
    if (this.context.state === 'suspended') {
      await this.context.resume();
    }
  }

  public getSampleRate(): number {
    return this.context?.sampleRate ?? 44100;
  }

  /**
   * Initializes or resets an audio bus with necessary buffers
   */
  private initializeBus(id: string, name: string) {
    if (!this.buses.has(id)) {
      this.buses.set(id, {
        id,
        name,
        peak: 0,
        rms: 0,
        fft: new Float32Array(this.fftSize / 2),
        waveform: new Float32Array(this.fftSize),
        onset: false,
        bpm: 120,
        confidence: 0,
        bands: { 
          bass: 0, mid: 0, high: 0,
          low: 0, lowMid: 0, midGranular: 0, highMid: 0, highGranular: 0
        }
      });
    }
  }

  public registerMediaElement(id: string, element: HTMLMediaElement) {
    if (this.sources.has(id)) return;

    try {
      const source = this.context.createMediaElementSource(element);
      const moduleGain = this.context.createGain();
      const analyzer = this.context.createAnalyser();
      const layerGain = this.context.createGain();

      analyzer.fftSize = this.fftSize;
      analyzer.smoothingTimeConstant = 0.6;

      // Chain: Source -> Analyzer -> ModuleGain -> LayerGain -> Master -> Output
      source.connect(analyzer);
      analyzer.connect(moduleGain);
      moduleGain.connect(layerGain);
      layerGain.connect(this.masterGain);

      this.sources.set(id, source);
      this.moduleGains.set(id, moduleGain);
      this.analyzers.set(id, analyzer);
      this.layerGains.set(id, layerGain);

      // Register this as a bus
      this.initializeBus(id, `Layer ${id}`);

      // Setup Channel Splitter (Ch 1 / Left and Ch 2 / Right mono buses)
      this.setupChannelSplitter(id, source);

    } catch (e) {
      console.error(`[AudioEngine] Failed to register element ${id}`, e);
    }
  }
  
  public async registerStream(id: string, stream: MediaStream) {
    if (this.sources.has(id)) {
      if (this.streams.get(id) === stream) return;
      this.unregisterMediaElement(id);
    }
    
    try {
      await this.resume();
      const source = this.context.createMediaStreamSource(stream);
      const inputAnalyzer = this.context.createAnalyser();
      const gateGain = this.context.createGain();
      const moduleGain = this.context.createGain();
      const analyzer = this.context.createAnalyser();
      const layerGain = this.context.createGain();

      inputAnalyzer.fftSize = this.fftSize;
      analyzer.fftSize = this.fftSize;
      analyzer.smoothingTimeConstant = 0.6;

      const gateCfg = this.pendingStreamGateConfigs.get(id) ?? {
        enabled: false,
        thresholdDb: -40,
        mode: 'voice' as const
      };
      gateGain.gain.value = gateCfg.enabled ? 0.0 : 1.0;

      // Chain: Source -> InputAnalyzer (sidechain)
      //        Source -> GateGain -> Analyzer -> ModuleGain -> LayerGain -> Master -> Output
      source.connect(inputAnalyzer);
      source.connect(gateGain);
      gateGain.connect(analyzer);
      analyzer.connect(moduleGain);
      moduleGain.connect(layerGain);
      layerGain.connect(this.masterGain);

      this.sources.set(id, source as any); // Cast as MediaStreamSource is slightly different but works for connect
      this.moduleGains.set(id, moduleGain);
      this.analyzers.set(id, analyzer);
      this.layerGains.set(id, layerGain);
      this.streams.set(id, stream);
      this.streamGates.set(id, {
        inputAnalyzer,
        gateGain,
        enabled: gateCfg.enabled,
        thresholdDb: gateCfg.thresholdDb,
        mode: gateCfg.mode,
        isOpen: !gateCfg.enabled,
        lastAboveSec: 0
      });
      
      this.initializeBus(id, `Stream ${id}`);

      // Setup Channel Splitter downstream of gateGain so Ch1/Ch2 mono buses reflect noise gating
      this.setupChannelSplitter(id, gateGain as any);
    } catch (e) {
      console.error(`[AudioEngine] Failed to register stream ${id}`, e);
    }
  }

  private setupChannelSplitter(id: string, sourceNode: AudioNode) {
    try {
      const splitter = this.context.createChannelSplitter(2);
      sourceNode.connect(splitter);
      this.channelSplitters.set(id, splitter);

      // Ch 1 (Left mono)
      const ch1Gain = this.context.createGain();
      const ch1Analyzer = this.context.createAnalyser();
      ch1Analyzer.fftSize = this.fftSize;
      ch1Analyzer.smoothingTimeConstant = 0.8;
      splitter.connect(ch1Analyzer, 0);
      splitter.connect(ch1Gain, 0); // Channel 0 = Left

      const ch1Id = `${id}__ch1_out`;
      this.channelGains.set(ch1Id, ch1Gain);
      this.analyzers.set(ch1Id, ch1Analyzer);
      this.initializeBus(ch1Id, `Ch 1 / L (${id})`);

      // Ch 2 (Right mono)
      const ch2Gain = this.context.createGain();
      const ch2Analyzer = this.context.createAnalyser();
      ch2Analyzer.fftSize = this.fftSize;
      ch2Analyzer.smoothingTimeConstant = 0.8;
      splitter.connect(ch2Analyzer, 1);
      splitter.connect(ch2Gain, 1); // Channel 1 = Right

      const ch2Id = `${id}__ch2_out`;
      this.channelGains.set(ch2Id, ch2Gain);
      this.analyzers.set(ch2Id, ch2Analyzer);
      this.initializeBus(ch2Id, `Ch 2 / R (${id})`);
    } catch (e) {
      console.warn(`[AudioEngine] Could not create channel splitter for ${id}:`, e);
    }
  }

  public unregisterMediaElement(id: string) {
    const source = this.sources.get(id);
    const analyzer = this.analyzers.get(id);
    const mGain = this.moduleGains.get(id);
    const lGain = this.layerGains.get(id);
    const stream = this.streams.get(id);

    if (source) source.disconnect();
    if (mGain) mGain.disconnect();
    if (analyzer) analyzer.disconnect();
    if (lGain) lGain.disconnect();

    const sGate = this.streamGates.get(id);
    if (sGate) {
      try { sGate.inputAnalyzer.disconnect(); } catch (e) {}
      try { sGate.gateGain.disconnect(); } catch (e) {}
      this.streamGates.delete(id);
    }

    const splitter = this.channelSplitters.get(id);
    if (splitter) {
      try { splitter.disconnect(); } catch (e) {}
      this.channelSplitters.delete(id);
    }

    const ch1Id = `${id}__ch1_out`;
    const ch1Gain = this.channelGains.get(ch1Id);
    if (ch1Gain) {
      try { ch1Gain.disconnect(); } catch (e) {}
      this.channelGains.delete(ch1Id);
    }
    const ch1Analyzer = this.analyzers.get(ch1Id);
    if (ch1Analyzer) {
      try { ch1Analyzer.disconnect(); } catch (e) {}
      this.analyzers.delete(ch1Id);
    }
    this.buses.delete(ch1Id);

    const ch2Id = `${id}__ch2_out`;
    const ch2Gain = this.channelGains.get(ch2Id);
    if (ch2Gain) {
      try { ch2Gain.disconnect(); } catch (e) {}
      this.channelGains.delete(ch2Id);
    }
    const ch2Analyzer = this.analyzers.get(ch2Id);
    if (ch2Analyzer) {
      try { ch2Analyzer.disconnect(); } catch (e) {}
      this.analyzers.delete(ch2Id);
    }
    this.buses.delete(ch2Id);

    if (stream) {
      try {
        stream.getTracks().forEach(track => track.stop());
      } catch (e) {
        console.error(`[AudioEngine] Error stopping stream tracks for ${id}`, e);
      }
      this.streams.delete(id);
    }

    this.sources.delete(id);
    this.moduleGains.delete(id);
    this.analyzers.delete(id);
    this.layerGains.delete(id);
    this.buses.delete(id);
  }

  /**
   * Main analysis loop called by the SignalDispatcher
   * (Uses runAnalysis helper below)
   */

  private getAverage(fft: Float32Array, start: number, end: number): number {
    let sum = 0;
    for (let i = start; i < end; i++) {
      sum += fft[i];
    }
    const avg = sum / (end - start);
    // Convert dB (-100 to 0) to linear (0 to 1) 
    // We use a higher floor (-70dB) and steeper curve for better modulation sensitivity
    const floor = -70;
    return Math.max(0, (avg - floor) / Math.abs(floor));
  }

  public getBusData(id: string): AudioBusData | undefined {
    return this.buses.get(id);
  }

  /**
   * Computes normalized [0..1] band-limited RMS energy across [minHz, maxHz]
   * using linear power averaging converted back to perceptual dB [-68..-8 dB].
   */
  public getBandEnergyHz(id: string, minHz: number, maxHz: number): number {
    const bus = this.buses.get(id);
    if (!bus || !bus.fft || (bus.peak === 0 && bus.rms === 0)) return 0;

    const sampleRate = this.getSampleRate();
    const binHz = sampleRate / this.fftSize;
    const startBin = Math.max(0, Math.floor(minHz / binHz));
    const endBin = Math.min(bus.fft.length, Math.max(startBin + 1, Math.ceil(maxHz / binHz)));
    const count = endBin - startBin;
    if (count <= 0) return 0;

    let powerSum = 0;
    for (let i = startBin; i < endBin; i++) {
      const db = Number.isFinite(bus.fft[i]) ? Math.max(-100, Math.min(0, bus.fft[i])) : -100;
      powerSum += Math.pow(10, db / 10);
    }

    const meanPower = Math.max(1e-10, powerSum / count);
    const avgDb = 10 * Math.log10(meanPower);
    const floorDb = -68;
    const ceilDb = -8;
    return Math.max(0, Math.min(1, (avgDb - floorDb) / (ceilDb - floorDb)));
  }

  /**
   * Computes log-frequency weighted spectral centroid [0..1] and normalized RMS energy [0..1]
   * within [minHz, maxHz]. Returns centroidNorm = 0.5 and energy = 0 when bus is silent or missing.
   */
  public getBandSpectralCentroidHz(id: string, minHz: number, maxHz: number): { centroidNorm: number; energy: number } {
    const bus = this.buses.get(id);
    if (!bus || !bus.fft || (bus.peak === 0 && bus.rms === 0)) {
      return { centroidNorm: 0.5, energy: 0 };
    }

    const sampleRate = this.getSampleRate();
    const binHz = sampleRate / this.fftSize;
    const safeMin = Math.max(20, minHz);
    const safeMax = Math.max(safeMin + 20, maxHz);
    const startBin = Math.max(1, Math.floor(safeMin / binHz));
    const endBin = Math.min(bus.fft.length, Math.max(startBin + 1, Math.ceil(safeMax / binHz)));
    const count = endBin - startBin;
    if (count <= 0) return { centroidNorm: 0.5, energy: 0 };

    const logMin = Math.log2(safeMin);
    const logSpan = Math.max(0.05, Math.log2(safeMax) - logMin);

    let powerSum = 0;
    let weightedLogSum = 0;
    for (let i = startBin; i < endBin; i++) {
      const db = Number.isFinite(bus.fft[i]) ? Math.max(-100, Math.min(0, bus.fft[i])) : -100;
      const p = Math.pow(10, db / 10);
      const hz = i * binHz;
      powerSum += p;
      weightedLogSum += p * Math.log2(Math.max(safeMin, hz));
    }

    const meanPower = Math.max(1e-10, powerSum / count);
    const avgDb = 10 * Math.log10(meanPower);
    const energy = Math.max(0, Math.min(1, (avgDb - (-68)) / ((-8) - (-68))));

    if (powerSum <= 1e-8) {
      return { centroidNorm: 0.5, energy };
    }

    const meanLogHz = weightedLogSum / powerSum;
    const centroidNorm = Math.max(0, Math.min(1, (meanLogHz - logMin) / logSpan));
    return { centroidNorm, energy };
  }

  /**
   * Lightweight rolling Inter-Onset Interval (IOI) tempo tracker on low-frequency flux.
   * Updates bus.bpm (65..175) and bus.confidence (0..1) cleanly without heavy CPU load.
   */
  public updateTempoEstimate(bus: AudioBusData, nowSec: number): void {
    let tracker = this.tempoTrackers.get(bus);
    if (!tracker) {
      tracker = {
        lowEma: bus.bands.bass,
        fluxEma: 0.04,
        lastOnsetSec: -10,
        onsets: [],
        wasRising: false
      };
      this.tempoTrackers.set(bus, tracker);
    }

    const lowEnergy = Math.max(bus.bands.bass, bus.bands.low * 0.9);
    const flux = Math.max(0, lowEnergy - tracker.lowEma);
    tracker.lowEma = tracker.lowEma + (lowEnergy > tracker.lowEma ? 0.35 : 0.08) * (lowEnergy - tracker.lowEma);
    tracker.fluxEma = tracker.fluxEma + 0.06 * (flux - tracker.fluxEma);

    const thresh = Math.max(0.055, tracker.fluxEma * 1.9);
    const isHit = flux > thresh && bus.rms > 0.015;
    if (isHit && !tracker.wasRising && (nowSec - tracker.lastOnsetSec) > 0.24) {
      tracker.lastOnsetSec = nowSec;
      tracker.onsets.push(nowSec);
      if (tracker.onsets.length > 16) {
        tracker.onsets.shift();
      }
      // Trim stale onsets older than 8s
      while (tracker.onsets.length > 0 && (nowSec - tracker.onsets[0]) > 8.0) {
        tracker.onsets.shift();
      }
    }
    tracker.wasRising = isHit;

    // Decay confidence gracefully if no beats detected for > 2.5s
    if (nowSec - tracker.lastOnsetSec > 2.5 || tracker.onsets.length < 4) {
      bus.confidence = Math.max(0, bus.confidence * 0.96);
      if (tracker.onsets.length < 4) return;
    }

    // Collect octave-folded BPM candidates (65..175 BPM) from consecutive & skip-1 IOIs
    const candidates: number[] = [];
    const n = tracker.onsets.length;
    for (let i = 1; i < n; i++) {
      const dt1 = tracker.onsets[i] - tracker.onsets[i - 1];
      if (dt1 >= 0.25 && dt1 <= 1.85) {
        let bpm = 60 / dt1;
        while (bpm < 65) bpm *= 2;
        while (bpm > 175) bpm *= 0.5;
        candidates.push(bpm);
      }
      if (i >= 2) {
        const dt2 = tracker.onsets[i] - tracker.onsets[i - 2];
        if (dt2 >= 0.34 && dt2 <= 1.85) {
          let bpm2 = 60 / dt2;
          while (bpm2 < 65) bpm2 *= 2;
          while (bpm2 > 175) bpm2 *= 0.5;
          candidates.push(bpm2);
        }
      }
    }

    if (candidates.length === 0) return;

    // Pick densest histogram cluster within +/-6% tolerance
    let bestClusterSum = 0;
    let bestClusterWeight = 0;
    for (let i = 0; i < candidates.length; i++) {
      const anchor = candidates[i];
      const tol = anchor * 0.06;
      let sum = 0;
      let wSum = 0;
      for (let j = 0; j < candidates.length; j++) {
        if (Math.abs(candidates[j] - anchor) <= tol) {
          // Slight bias toward natural musical mid-tempo range (95..138 BPM)
          const octBias = (candidates[j] >= 92 && candidates[j] <= 142) ? 1.15 : 1.0;
          sum += candidates[j] * octBias;
          wSum += octBias;
        }
      }
      if (wSum > bestClusterWeight) {
        bestClusterWeight = wSum;
        bestClusterSum = sum;
      }
    }

    if (bestClusterWeight > 0) {
      const targetBpm = bestClusterSum / bestClusterWeight;
      const conf = Math.min(1, bestClusterWeight / Math.max(4, candidates.length * 0.72));
      bus.bpm = bus.bpm + 0.18 * (targetBpm - bus.bpm);
      bus.confidence = Math.max(0, Math.min(1, bus.confidence + 0.12 * (conf - bus.confidence)));
    }
  }

  public getAllBuses(): AudioBusData[] {
    return Array.from(this.buses.values());
  }

  public setModuleMute(id: string, muted: boolean) {
    const gain = this.moduleGains.get(id);
    if (gain) {
      gain.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.01);
    }
    const ch1Gain = this.channelGains.get(`${id}__ch1_out`);
    if (ch1Gain) {
      ch1Gain.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.01);
    }
    const ch2Gain = this.channelGains.get(`${id}__ch2_out`);
    if (ch2Gain) {
      ch2Gain.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.01);
    }
  }

  public setModuleVolume(id: string, volume: number) {
    const vol = Math.max(0, volume);
    const gain = this.moduleGains.get(id);
    if (gain) {
      gain.gain.setTargetAtTime(vol, this.context.currentTime, 0.01);
    }
    const ch1Gain = this.channelGains.get(`${id}__ch1_out`);
    if (ch1Gain) {
      ch1Gain.gain.setTargetAtTime(vol, this.context.currentTime, 0.01);
    }
    const ch2Gain = this.channelGains.get(`${id}__ch2_out`);
    if (ch2Gain) {
      ch2Gain.gain.setTargetAtTime(vol, this.context.currentTime, 0.01);
    }
  }

  public setLayerMute(id: string, muted: boolean) {
    const gain = this.layerGains.get(id);
    if (gain) {
      gain.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.01);
    }
  }

  public setMasterMute(muted: boolean) {
    this._masterMuted = muted;
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.01);
  }

  public get masterMuted() { return this._masterMuted; }

  /**
   * Taps the master audio output into a MediaStream for video recording.
   */
  public createMasterAudioStream(): { stream: MediaStream; dispose: () => void } {
    const dest = this.context.createMediaStreamDestination();
    this.masterGain.connect(dest);
    return {
      stream: dest.stream,
      dispose: () => {
        try {
          this.masterGain.disconnect(dest);
        } catch {
          // Ignore if already disconnected
        }
      },
    };
  }

  /**
   * Creates or updates a processing chain for an AudioTransformer module
   */
  public updateTransformerNode(nodeId: string, params: {
    filterType: BiquadFilterType;
    filterFreq: number;
    filterQ: number;
    compThreshold: number;
    compRatio: number;
    outputGain: number;
    bypass: boolean;
  }) {
    let nodes = this.processingNodes.get(nodeId);
    
    if (!nodes) {
      const input = this.context.createGain();
      const filter = this.context.createBiquadFilter();
      const comp = this.context.createDynamicsCompressor();
      const dryGain = this.context.createGain();
      const wetGain = this.context.createGain();
      const output = this.context.createGain();
      const analyzer = this.context.createAnalyser();
      analyzer.fftSize = this.fftSize;

      // Chain Setup
      input.connect(dryGain);
      dryGain.connect(output);
      
      input.connect(wetGain);
      wetGain.connect(filter);
      filter.connect(comp);
      comp.connect(output);
      
      output.connect(analyzer);

      const bus: AudioBusData = {
        id: nodeId,
        name: `Transformer ${nodeId}`,
        peak: 0, rms: 0,
        fft: new Float32Array(this.fftSize / 2),
        waveform: new Float32Array(this.fftSize),
        onset: false, bpm: 120, confidence: 0,
        bands: { bass: 0, mid: 0, high: 0, low: 0, lowMid: 0, midGranular: 0, highMid: 0, highGranular: 0 }
      };

      nodes = { input, filter, comp, dryGain, wetGain, output, analyzer, bus };
      this.processingNodes.set(nodeId, nodes);
      this.buses.set(nodeId, bus);
    }

    // Update Params
    const now = this.context.currentTime;
    
    // Bypass Logic
    const dryVal = params.bypass ? 1.0 : 0.0;
    const wetVal = params.bypass ? 0.0 : 1.0;
    nodes.dryGain.gain.setTargetAtTime(dryVal, now, 0.02);
    nodes.wetGain.gain.setTargetAtTime(wetVal, now, 0.02);

    if (!params.bypass) {
      nodes.filter.type = params.filterType;
      nodes.filter.frequency.setTargetAtTime(params.filterFreq, now, 0.05);
      nodes.filter.Q.setTargetAtTime(params.filterQ, now, 0.05);
      nodes.comp.threshold.setTargetAtTime(params.compThreshold, now, 0.05);
      nodes.comp.ratio.setTargetAtTime(params.compRatio, now, 0.05);
    }

    nodes.output.gain.setTargetAtTime(params.outputGain, now, 0.05);
  }

  public updateModulatorNode(nodeId: string, params: {
    ringFreq: number;
    ringMix: number;
    octaveSub2: number;
    octaveSub1: number;
    octaveClean: number;
    octaveHigh1: number;
    octaveHigh2: number;
    bypass: boolean;
  }) {
    let nodes = this.modulatorNodes.get(nodeId);

    if (!nodes) {
      const input = this.context.createGain();
      const dryGain = this.context.createGain();
      const wetGain = this.context.createGain();
      const ringOsc = this.context.createOscillator();
      const ringMult = this.context.createGain();
      const ringMix = this.context.createGain();
      const octaveClean = this.context.createGain();
      const octaveHigh1 = this.context.createWaveShaper();
      const octaveHigh2 = this.context.createWaveShaper();
      const octaveHigh1Gain = this.context.createGain();
      const octaveHigh2Gain = this.context.createGain();
      const octaveSub1 = this.context.createGain();
      const octaveSub2 = this.context.createGain();
      const output = this.context.createGain();
      const analyzer = this.context.createAnalyser();
      analyzer.fftSize = this.fftSize;

      // Ring Mod Setup
      ringOsc.type = 'sine';
      ringOsc.start();
      ringMult.gain.value = 0;
      ringOsc.connect(ringMult.gain);
      
      // Octave Curves (Chebyshev Polynomials for harmonic generation)
      const n = 4096;
      const curve1 = new Float32Array(n); // +1 Octave (Rectification)
      for (let i = 0; i < n; i++) {
        const x = (i / (n-1)) * 2 - 1;
        curve1[i] = Math.abs(x) * 2 - 1; 
      }
      octaveHigh1.curve = curve1;
      
      const curve2 = new Float32Array(n); // +2 Octave
      for (let i = 0; i < n; i++) {
        const x = (i / (n-1)) * 2 - 1;
        const x2 = Math.abs(x) * 2 - 1;
        curve2[i] = Math.abs(x2) * 2 - 1;
      }
      octaveHigh2.curve = curve2;

      // Dry bypass chain
      input.connect(dryGain);
      dryGain.connect(output);

      // Wet chain
      input.connect(ringMult);
      ringMult.connect(ringMix);
      ringMix.connect(wetGain);

      input.connect(octaveClean);
      octaveClean.connect(wetGain);

      input.connect(octaveHigh1);
      octaveHigh1.connect(octaveHigh1Gain);
      octaveHigh1Gain.connect(wetGain);

      input.connect(octaveHigh2);
      octaveHigh2.connect(octaveHigh2Gain);
      octaveHigh2Gain.connect(wetGain);

      wetGain.connect(output);
      output.connect(analyzer);

      const bus: AudioBusData = {
        id: nodeId,
        name: `Modulator ${nodeId}`,
        peak: 0, rms: 0,
        fft: new Float32Array(this.fftSize / 2),
        waveform: new Float32Array(this.fftSize),
        onset: false, bpm: 120, confidence: 0,
        bands: { bass: 0, mid: 0, high: 0, low: 0, lowMid: 0, midGranular: 0, highMid: 0, highGranular: 0 }
      };

      nodes = { 
        input, dryGain, wetGain, ringOsc, ringMult, ringMix, octaveClean, 
        octaveHigh1, octaveHigh2, octaveHigh1Gain, octaveHigh2Gain,
        octaveSub1, octaveSub2, output, analyzer, bus 
      };
      this.modulatorNodes.set(nodeId, nodes);
      this.buses.set(nodeId, bus);
    }

    const now = this.context.currentTime;
    const dryVal = params.bypass ? 1.0 : 0.0;
    const wetVal = params.bypass ? 0.0 : 1.0;
    nodes.dryGain.gain.setTargetAtTime(dryVal, now, 0.02);
    nodes.wetGain.gain.setTargetAtTime(wetVal, now, 0.02);

    if (!params.bypass) {
      nodes.ringOsc.frequency.setTargetAtTime(params.ringFreq, now, 0.05);
      nodes.ringMix.gain.setTargetAtTime(params.ringMix, now, 0.05);
      nodes.octaveClean.gain.setTargetAtTime(params.octaveClean, now, 0.05);
      nodes.octaveHigh1Gain.gain.setTargetAtTime(params.octaveHigh1, now, 0.05);
      nodes.octaveHigh2Gain.gain.setTargetAtTime(params.octaveHigh2, now, 0.05);
    }
  }

  public connectModulator(nodeId: string, fromBusId: string) {
    const nodes = this.modulatorNodes.get(nodeId);
    if (!nodes) return;

    const current = this.activeModConnections.get(nodeId);
    if (current === fromBusId) return;

    const source = this.getBusOutput(fromBusId);
    if (!source) return;

    if (current) {
      const prevSource = this.getBusOutput(current);
      if (prevSource) prevSource.disconnect(nodes.input);
    }

    source.connect(nodes.input);
    this.activeModConnections.set(nodeId, fromBusId);
  }

  public setLayerAudioTarget(layerId: string, fromBusId: string | null) {
    const layerGain = this.layerGains.get(layerId);
    if (!layerGain) return;
    
    const current = this.activeLayerAudioTargets.get(layerId);
    if (current === fromBusId) return;

    // Disconnect current
    if (current === null || current === undefined) {
      // Default: Source -> LayerGain
      const sourceGain = this.moduleGains.get(layerId);
      if (sourceGain) {
        try { sourceGain.disconnect(layerGain); } catch(e) {}
      }
    } else {
      const prevOutput = this.getBusOutput(current);
      if (prevOutput) {
        try { prevOutput.disconnect(layerGain); } catch(e) {}
      }
    }

    // Connect new
    if (fromBusId === null) {
       const sourceGain = this.moduleGains.get(layerId);
       if (sourceGain) sourceGain.connect(layerGain);
       this.activeLayerAudioTargets.set(layerId, null);
    } else {
       const nextOutput = this.getBusOutput(fromBusId);
       if (nextOutput) {
         nextOutput.connect(layerGain);
         this.activeLayerAudioTargets.set(layerId, fromBusId);
       }
    }
  }

  public connectTransformer(nodeId: string, fromBusId: string) {
    const nodes = this.processingNodes.get(nodeId);
    if (!nodes) return;

    const current = this.activeConnections.get(nodeId);
    if (current === fromBusId) return;

    // Disconnect old
    if (current) {
      const oldOutput = this.getBusOutput(current);
      if (oldOutput) {
        try { oldOutput.disconnect(nodes.input); } catch(e) {}
      }
    }

    // Connect new
    const nextOutput = this.getBusOutput(fromBusId);
    if (nextOutput) {
      nextOutput.connect(nodes.input);
      this.activeConnections.set(nodeId, fromBusId);
    }
  }

  public updateGateNode(nodeId: string, params: {
    thresholdDb: number;
    bypass: boolean;
    releaseMs: number;
  }) {
    let nodes = this.gateNodes.get(nodeId);
    
    if (!nodes) {
      const input = this.context.createGain();
      const dryGain = this.context.createGain();
      const wetGain = this.context.createGain();
      const gateGain = this.context.createGain();
      const output = this.context.createGain();
      const inputAnalyzer = this.context.createAnalyser();
      inputAnalyzer.fftSize = this.fftSize;
      const outputAnalyzer = this.context.createAnalyser();
      outputAnalyzer.fftSize = this.fftSize;

      input.connect(dryGain);
      dryGain.connect(output);

      input.connect(wetGain);
      wetGain.connect(gateGain);
      gateGain.connect(output);

      input.connect(inputAnalyzer);
      output.connect(outputAnalyzer);

      const bus: AudioBusData = {
        id: nodeId,
        name: `Gate ${nodeId}`,
        peak: 0, rms: 0,
        fft: new Float32Array(this.fftSize / 2),
        waveform: new Float32Array(this.fftSize),
        onset: false, bpm: 120, confidence: 0,
        bands: { bass: 0, mid: 0, high: 0, low: 0, lowMid: 0, midGranular: 0, highMid: 0, highGranular: 0 }
      };

      nodes = { input, dryGain, wetGain, gateGain, output, inputAnalyzer, outputAnalyzer, bus, thresholdDb: params.thresholdDb, bypass: params.bypass, isOpen: true, releaseMs: params.releaseMs };
      this.gateNodes.set(nodeId, nodes);
      this.buses.set(nodeId, bus);
    }

    nodes.thresholdDb = params.thresholdDb;
    nodes.bypass = params.bypass;
    nodes.releaseMs = params.releaseMs;
  }

  public connectGate(nodeId: string, fromBusId: string) {
    const nodes = this.gateNodes.get(nodeId);
    if (!nodes) return;

    const current = this.activeConnections.get(nodeId);
    if (current === fromBusId) return;

    if (current) {
      const oldOutput = this.getBusOutput(current);
      if (oldOutput) {
        try { oldOutput.disconnect(nodes.input); } catch(e) {}
      }
    }

    const nextOutput = this.getBusOutput(fromBusId);
    if (nextOutput) {
      nextOutput.connect(nodes.input);
      this.activeConnections.set(nodeId, fromBusId);
    }
  }

  public getGateBus(nodeId: string): AudioBusData | undefined {
    return this.gateNodes.get(nodeId)?.bus;
  }

  public isGateOpen(nodeId: string): boolean {
    return this.gateNodes.get(nodeId)?.isOpen ?? true;
  }

  public updateStreamGate(id: string, params: { enabled: boolean; thresholdDb: number; mode: 'voice' | 'music' }) {
    this.pendingStreamGateConfigs.set(id, { ...params });
    const sGate = this.streamGates.get(id);
    if (sGate) {
      sGate.enabled = params.enabled;
      sGate.thresholdDb = params.thresholdDb;
      sGate.mode = params.mode;
    }
  }

  public isStreamGateOpen(id: string): boolean {
    return this.streamGates.get(id)?.isOpen ?? true;
  }

  private getBusOutput(id: string): AudioNode | undefined {
    if (id === 'master') return this.masterGain;
    return this.channelGains.get(id) || this.moduleGains.get(id) || this.processingNodes.get(id)?.output || this.modulatorNodes.get(id)?.output || this.gateNodes.get(id)?.output || this.layerGains.get(id);
  }

  public disconnectNode(nodeId: string) {
    const nodes = this.processingNodes.get(nodeId);
    if (nodes) {
      nodes.input.disconnect();
      nodes.filter.disconnect();
      nodes.comp.disconnect();
      nodes.dryGain.disconnect();
      nodes.wetGain.disconnect();
      nodes.output.disconnect();
      nodes.analyzer.disconnect();
      this.processingNodes.delete(nodeId);
      this.activeConnections.delete(nodeId);
    }

    const mNodes = this.modulatorNodes.get(nodeId);
    if (mNodes) {
      mNodes.input.disconnect();
      mNodes.dryGain.disconnect();
      mNodes.wetGain.disconnect();
      try { mNodes.ringOsc.stop(); } catch(e) {}
      mNodes.ringOsc.disconnect();
      mNodes.ringMult.disconnect();
      mNodes.ringMix.disconnect();
      mNodes.octaveClean.disconnect();
      mNodes.octaveHigh1Gain.disconnect();
      mNodes.octaveHigh2Gain.disconnect();
      mNodes.output.disconnect();
      mNodes.analyzer.disconnect();
      this.modulatorNodes.delete(nodeId);
      this.activeModConnections.delete(nodeId);
    }

    const gNodes = this.gateNodes.get(nodeId);
    if (gNodes) {
      gNodes.input.disconnect();
      gNodes.dryGain.disconnect();
      gNodes.wetGain.disconnect();
      gNodes.gateGain.disconnect();
      gNodes.output.disconnect();
      gNodes.inputAnalyzer.disconnect();
      gNodes.outputAnalyzer.disconnect();
      this.gateNodes.delete(nodeId);
      this.activeConnections.delete(nodeId);
      this.buses.delete(nodeId);
    }
  }

  public getTransformerBus(nodeId: string): AudioBusData | undefined {
    return this.processingNodes.get(nodeId)?.bus;
  }

  public getTransformerOutput(nodeId: string): AudioNode | undefined {
    return this.processingNodes.get(nodeId)?.output;
  }

  private measureAnalyzerRmsDb(analyzer: AnalyserNode): number {
    if (this.gateInputScratch.length !== this.fftSize) {
      this.gateInputScratch = new Float32Array(this.fftSize);
    }
    analyzer.getFloatTimeDomainData(this.gateInputScratch);
    let sumSq = 0;
    for (let i = 0; i < this.gateInputScratch.length; i++) {
      const v = this.gateInputScratch[i];
      sumSq += v * v;
    }
    const inputRms = Math.sqrt(sumSq / this.gateInputScratch.length);
    return inputRms > 0 ? 20 * Math.log10(inputRms) : -100;
  }

  public update() {
    this.streamGates.forEach((sGate) => {
      const now = this.context.currentTime;
      if (!sGate.enabled) {
        sGate.isOpen = true;
        sGate.gateGain.gain.setTargetAtTime(1.0, now, 0.015);
        return;
      }

      const rmsDb = this.measureAnalyzerRmsDb(sGate.inputAnalyzer);
      // Voice mode: crisp attack, tight release & hold to chop ambient noise between phrases.
      // Music mode: slightly faster transient catch with longer hold & gentler release for tails.
      const isMusic = sGate.mode === 'music';
      const attackSec = isMusic ? 0.005 : 0.008;
      const holdSec = isMusic ? 0.16 : 0.09;
      const releaseSec = isMusic ? 0.55 : 0.25;
      const closeDb = sGate.thresholdDb - 3;

      if (rmsDb >= sGate.thresholdDb) {
        sGate.isOpen = true;
        sGate.lastAboveSec = now;
        sGate.gateGain.gain.setTargetAtTime(1.0, now, attackSec);
      } else if (sGate.isOpen && (rmsDb >= closeDb || (now - sGate.lastAboveSec) < holdSec)) {
        // Hold phase + 3 dB hysteresis prevents chatter around threshold
        sGate.gateGain.gain.setTargetAtTime(1.0, now, attackSec);
      } else {
        sGate.isOpen = false;
        sGate.gateGain.gain.setTargetAtTime(0.0, now, releaseSec);
      }
    });

    this.analyzers.forEach((analyzer, id) => {
      const bus = this.buses.get(id);
      if (bus) this.runAnalysis(analyzer, bus);
    });

    this.processingNodes.forEach((nodes) => {
      this.runAnalysis(nodes.analyzer, nodes.bus);
    });

    this.modulatorNodes.forEach((nodes) => {
      this.runAnalysis(nodes.analyzer, nodes.bus);
    });

    this.gateNodes.forEach((nodes) => {
      // Analyze post-gate output for downstream audio/vocal trackers so muted gates report silence
      this.runAnalysis(nodes.outputAnalyzer, nodes.bus);

      const now = this.context.currentTime;
      if (nodes.bypass) {
        nodes.dryGain.gain.setTargetAtTime(1.0, now, 0.02);
        nodes.wetGain.gain.setTargetAtTime(0.0, now, 0.02);
        nodes.gateGain.gain.setTargetAtTime(1.0, now, 0.02);
        nodes.isOpen = true;
      } else {
        nodes.dryGain.gain.setTargetAtTime(0.0, now, 0.02);
        nodes.wetGain.gain.setTargetAtTime(1.0, now, 0.02);

        // Evaluate gate trigger threshold from pre-gate input so closed gates can still re-open
        const rmsDb = this.measureAnalyzerRmsDb(nodes.inputAnalyzer);
        if (rmsDb >= nodes.thresholdDb) {
          nodes.isOpen = true;
          nodes.gateGain.gain.setTargetAtTime(1.0, now, 0.01); // 10ms attack constant
        } else {
          nodes.isOpen = false;
          const releaseSec = Math.max(0.01, nodes.releaseMs / 1000.0);
          nodes.gateGain.gain.setTargetAtTime(0.0, now, releaseSec);
        }
      }
    });
  }

  private runAnalysis(analyzer: AnalyserNode, bus: AudioBusData) {
    analyzer.getFloatFrequencyData(bus.fft as any);
    analyzer.getFloatTimeDomainData(bus.waveform as any);

    let peak = 0;
    let sumSq = 0;
    for (let i = 0; i < bus.waveform.length; i++) {
      const val = Math.abs(bus.waveform[i]);
      if (val > peak) peak = val;
      sumSq += val * val;
    }
    bus.peak = peak;
    const instantaneousRms = Math.sqrt(sumSq / bus.waveform.length);
    // Apply temporal Exponential Moving Average (EMA) filter to prevent low-frequency ripples and jitter
    // If bus.rms is 0 (first frame or silence reset), initialize directly. Otherwise apply EMA with alpha = 0.15 (~110ms integration time).
    bus.rms = bus.rms === 0 ? instantaneousRms : bus.rms + 0.15 * (instantaneousRms - bus.rms);

    // Preserve equivalent Hz cutoffs across 1024/2048/etc. fftSizes
    const binScale = bus.fft.length / 512;
    const bandBin = (idx: number) => Math.min(bus.fft.length - 1, Math.round(idx * binScale));
    bus.bands = {
      bass: this.getAverage(bus.fft, 0, bandBin(6)),
      mid: this.getAverage(bus.fft, bandBin(6), bandBin(93)),
      high: this.getAverage(bus.fft, bandBin(93), bandBin(511)),
      low: this.getAverage(bus.fft, 0, bandBin(4)),
      lowMid: this.getAverage(bus.fft, bandBin(4), bandBin(12)),
      midGranular: this.getAverage(bus.fft, bandBin(12), bandBin(47)),
      highMid: this.getAverage(bus.fft, bandBin(47), bandBin(93)),
      highGranular: this.getAverage(bus.fft, bandBin(93), bandBin(511))
    };

    const prevOnset = bus.onset;
    bus.onset = bus.bands.bass > 0.4 && peak > 0.6 && !prevOnset;
    const nowSec = typeof performance !== 'undefined' ? performance.now() * 0.001 : Date.now() * 0.001;
    this.updateTempoEstimate(bus, nowSec);
  }

  public getPeakVolume(id: string): number {
    return this.buses.get(id)?.peak ?? 0;
  }

  private getAnalyzerForBus(busId: string): AnalyserNode | undefined {
    return (
      this.analyzers.get(busId) ||
      this.processingNodes.get(busId)?.analyzer ||
      this.modulatorNodes.get(busId)?.analyzer ||
      this.gateNodes.get(busId)?.outputAnalyzer
    );
  }

  public getAudioEnvelope(
    busId: string,
    attackMs: number,
    releaseMs: number,
    consumerKey = 'default',
    dtSec = 1 / 60
  ): number {
    const bus = this.buses.get(busId);
    const analyzer = this.getAnalyzerForBus(busId);
    if (!bus) return 0;
    if (!analyzer) return bus.rms;

    const cacheKey = `to_cv_${busId}::${consumerKey}`;
    let follower = this.envelopeFollowers.get(cacheKey);
    if (!follower) {
      follower = new EnvelopeFollower(this.context.sampleRate);
      this.envelopeFollowers.set(cacheKey, follower);
    }
    analyzer.getFloatTimeDomainData(bus.waveform as any);
    return follower.processFrame(bus.waveform, dtSec, attackMs, releaseMs);
  }

  public getSpeechFeatures(
    busId: string,
    attackMs: number,
    releaseMs: number,
    consumerKey = 'default',
    dtSec = 1 / 60,
    cadenceConfig?: SpeechCadenceConfig
  ) {
    const bus = this.buses.get(busId);
    const analyzer = this.getAnalyzerForBus(busId);
    if (!bus || !analyzer) return null;

    const cacheKey = `${busId}::${consumerKey}`;
    let follower = this.envelopeFollowers.get(cacheKey);
    if (!follower) {
      follower = new EnvelopeFollower(this.context.sampleRate);
      this.envelopeFollowers.set(cacheKey, follower);
    }

    analyzer.getFloatTimeDomainData(bus.waveform as any);
    const envelope = follower.processFrame(bus.waveform, dtSec, attackMs, releaseMs);

    let timbre = this.timbreExtractors.get(cacheKey);
    if (!timbre) {
      timbre = new SpectralTimbreExtractor(this.context.sampleRate);
      this.timbreExtractors.set(cacheKey, timbre);
    }
    analyzer.getFloatFrequencyData(bus.fft as any);
    const timbral = timbre.process(bus.fft);

    let cadenceTracker = this.cadenceTrackers.get(cacheKey);
    if (!cadenceTracker) {
      cadenceTracker = new SpeechCadenceTracker(this.context.sampleRate);
      this.cadenceTrackers.set(cacheKey, cadenceTracker);
    }
    const cadenceRes = cadenceTracker.process(bus.fft, envelope, dtSec, cadenceConfig);

    return {
      envelope,
      cadence: cadenceRes.cadence,
      syllableRateHz: cadenceRes.syllableRateHz,
      syllableOnset: cadenceRes.syllableOnset,
      inSpeech: cadenceRes.inSpeech,
      silenceDurationMs: cadenceRes.silenceDurationMs,
      breathPauseTrig: cadenceRes.breathPauseTrig,
      resumePhraseTrig: cadenceRes.resumePhraseTrig,
      caesuraTrig: cadenceRes.caesuraTrig,
      pauseTensionCv: cadenceRes.pauseTensionCv,
      timbral
    };
  }

  public getPitchFeatures(
    busId: string,
    minPitchHz: number,
    maxPitchHz: number,
    pitchRangeMode: 'voice' | 'music' = 'voice',
    consumerKey = 'default'
  ) {
    const bus = this.buses.get(busId);
    const analyzer = this.getAnalyzerForBus(busId);
    if (!bus || !analyzer) return null;

    const cacheKey = `${busId}::${consumerKey}`;
    let detector = this.pitchDetectors.get(cacheKey);
    if (!detector) {
      detector = new YinPitchDetector(this.context.sampleRate, minPitchHz, maxPitchHz);
      this.pitchDetectors.set(cacheKey, detector);
    } else {
      detector.setRange(minPitchHz, maxPitchHz);
    }

    analyzer.getFloatTimeDomainData(bus.waveform as any);
    const result = detector.getPitch(bus.waveform);
    const voiced = result.hz > 20;

    // Convert Hz to MIDI Pitch normalized (0.0 to 1.0); return 0 when unvoiced so consumers handle hold/decay explicitly
    let midiPitch = 0;
    if (voiced) {
      const midiNote = 12 * Math.log2(result.hz / 440) + 69;
      if (pitchRangeMode === 'music') {
        // Music range bounds: note 24 (C1, ~32.7Hz) to note 123 (D#9, ~9877.7Hz)
        midiPitch = Math.max(0, Math.min(1, (midiNote - 24) / 99));
      } else {
        // Human voice range bounds: note 36 (C2, ~65.4Hz) to note 84 (C6, ~1046.5Hz)
        midiPitch = Math.max(0, Math.min(1, (midiNote - 36) / 48));
      }
    }

    return {
      hz: result.hz,
      midi: midiPitch,
      confidence: result.confidence,
      voiced
    };
  }

  public getFormantFeatures(
    busId: string,
    profile: 'universal' | 'baritone_bass' | 'tenor_contralto_alto' | 'mezzo_soprano' = 'universal',
    consumerKey = 'default'
  ) {
    const bus = this.buses.get(busId);
    const analyzer = this.getAnalyzerForBus(busId);
    if (!bus || !analyzer) return null;

    const cacheKey = `${busId}::${consumerKey}`;
    let tracker = this.formantTrackers.get(cacheKey);
    if (!tracker) {
      tracker = new LpcFormantTracker(this.context.sampleRate);
      this.formantTrackers.set(cacheKey, tracker);
    }

    analyzer.getFloatTimeDomainData(bus.waveform as any);
    return tracker.getFormants(bus.waveform, profile);
  }
}
