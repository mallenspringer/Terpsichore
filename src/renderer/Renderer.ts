import { useEngineStore } from '../state/store';
import { useTimelineStore } from '../state/timelineStore';
import { MediaManager } from './MediaManager';
import { SimulationPipeline } from './SimulationPipeline';
import { ShapeGeneratorWGSL } from './shaders/ShapeGenerator';
import { FullscreenQuadWGSL } from './shaders/FullscreenQuad';
import { LayerCompositeWGSL, LAYER_BLEND_MODE_INDEX } from './shaders/LayerComposite';
import { evaluateLayerVisibility } from '../utils/layerCulling';
import { Transform2DWGSL } from './shaders/Transform2D';
import { ColorAdjustWGSL } from './shaders/ColorAdjust';
import { ColorRGBWGSL } from './shaders/ColorRGB';
import { LumaKeyWGSL } from './shaders/LumaKey';
import { SimpleFeedbackWGSL } from './shaders/SimpleFeedback';
import { ImageVideoSourceWGSL, VideoSourceWGSL } from './shaders/ImageVideoSource';
import { ImageCueSourceWGSL } from './shaders/ImageCueSource';
import { ImageCueManager } from './ImageCueManager';
import { TextCueRenderer } from './TextCueRenderer';
import { TextMakerRenderer } from './TextMakerRenderer';
import { TextMakerStage1WGSL, TextMakerStage2WGSL } from './shaders/TextMaker';
import { BlackoutRenderer } from './BlackoutRenderer';
import { BlackoutWordsWGSL, BlackoutCompositeWGSL } from './shaders/Blackout';
import {
  evaluateWordTargetConcealment,
  hashBlackoutWord,
  MAX_BLACKOUT_WORDS,
} from '../utils/blackoutUtils';
import { AudioEngine } from '../state/AudioEngine';
import { GLYPH_TEMPLATE_PACKS } from '../state/moduleFactory';
import { LumaSplitterWGSL } from './shaders/LumaSplitter';
import { SpawnWGSL, SpawnVertexWGSL } from './shaders/Spawn';
import { NoiseSourceVertexWGSL, NoiseSourceFragmentWGSL, ColorNoiseFragmentWGSL } from './shaders/NoiseSource';
import { InverterWGSL } from './shaders/Inverter';
import { VideoMixerWGSL } from './shaders/VideoMixer';
import { TriggeredGateWGSL } from './shaders/TriggeredGate';
import { PatternWGSL } from './shaders/Pattern';
import { KaleidoscopeWGSL } from './shaders/Kaleidoscope';
import { OscilloscopeWGSL } from './shaders/Oscilloscope';
import { SpectralSplitterWGSL } from './shaders/SpectralSplitter';
import { WaterfallSpectrogramWGSL } from './shaders/WaterfallSpectrogram';
import { PixelProcessorFragmentWGSL } from './shaders/PixelProcessor';
import { SpokenWordVisualizerWGSL } from './shaders/SpokenWordVisualizer';
import { KeyMixerWGSL } from './shaders/KeyMixer';
import { VideoMathWGSL } from './shaders/VideoMath';
import { UVDisplaceWGSL } from './shaders/UVDisplace';
import { CanvasBackgroundWGSL } from './shaders/CanvasBackground';
import { AlphaAdjustWGSL } from './shaders/AlphaAdjust';
import { ParticleComputeWGSL, ParticleRenderWGSL } from './shaders/ParticleCloud';
import {
  GrassComputeWGSL,
  GrassDustComputeWGSL,
  GrassRenderWGSL,
  GrassTuftRenderWGSL,
  GrassDustRenderWGSL
} from './shaders/GrassField';
import {
  GRASS_BASS_WIND_RANGE,
  GRASS_HF_PRUNE_RANGE,
  resolveGrowthBandHz
} from '../utils/grassFieldUtils';
import { ArabesqueRenderWGSL } from './shaders/Arabesque';
import {
  ArabesqueSimulation,
  MAX_ARABESQUE_SEGMENTS,
  ARABESQUE_SEGMENT_FLOATS,
  ARABESQUE_SEGMENT_BYTES
} from './ArabesqueSimulation';
import {
  ARABESQUE_BASS_SURGE_RANGE,
  ARABESQUE_HF_BRANCH_RANGE,
  resolveArabesqueCurlBandHz
} from '../utils/arabesqueUtils';
import { LumaBandsWGSL } from './shaders/LumaBands';
import { ChromaBandsWGSL } from './shaders/ChromaBands';
import { GlyphMapWGSL } from './shaders/GlyphMap';
import { OutlineWGSL } from './shaders/Outline';
import { RasterSynthEncodeWGSL, RasterSynthDecodeWGSL } from './shaders/RasterSynth';
import { TubeYokeRasterWGSL, TubeYokeRuttWGSL } from './shaders/TubeYoke';
import { CircuitBendWGSL } from './shaders/CircuitBend';
import { BadAnalogWGSL } from './shaders/BadAnalog';
import { DataMoshWGSL } from './shaders/DataMosh';
import { VideoFeedbackWGSL } from './shaders/VideoFeedback';
import { GeoLoomBgWGSL, GeoLoomLinesWGSL } from './shaders/GeoLoom';
import { GeoLoomSimulation, GEOLOOM_GRID_W, GEOLOOM_GRID_H } from './GeoLoomSimulation';
import { LatticeLoomSimulation } from './LatticeLoomSimulation';
import { stampSegmentColors, type SharedGeomData } from './GeometryBus';
import { HyperFoldWGSL } from './shaders/HyperFold';
import { PixelEcologyWGSL } from './shaders/PixelEcology';
import { PixelEcologySimulation, PE_GRID_W, PE_GRID_H } from './PixelEcologySimulation';
import { getPixelEcologyPreset } from './pixelEcologyPresets';
import { WaveTankSimWGSL, WaveTankRenderWGSL, WAVETANK_SIM_W, WAVETANK_SIM_H } from './shaders/WaveTank';
import { TuringLabSimWGSL, TuringLabRenderWGSL, TURING_SIM_W, TURING_SIM_H } from './shaders/TuringLab';
import { OpArtEngineWGSL } from './shaders/OpArtEngine';
import { TopoStreamWGSL } from './shaders/TopoStream';
import { GlyphMapRenderer } from './GlyphMapRenderer';
import { DEFAULT_LUMA_PALETTE, DEFAULT_CHROMA_PALETTE } from '../state/moduleFactory';
import { DATAMOSH_DEFAULTS, computeFrameRetention } from '../utils/dataMoshUtils';

import { PORT_DEFS } from '../components/NodeGraph/portDefs';
import { SignalDispatcher } from '../state/SignalDispatcher';
import {
  ShapeGeneratorSource, Transform2DEffect, ColorAdjustEffect, LumaKeyEffect,
  SimpleFeedbackEffect, ColorRGBEffect, LumaSplitterEffect, VideoMixerEffect,
  KeyMixerEffect, VideoMathEffect, UVDisplaceEffect, CanvasBackgroundEffect,
  AlphaAdjustEffect, ParticleCloudEffect, ColorPaletteEffect, GrassFieldEffect, ArabesqueEffect,
  NoiseVideoSource, ColorNoiseSource, InverterEffect, PixelProcessorEffect,
  PatternEffect, KaleidoscopeEffect, SampleAndHoldEffect, OscilloscopeEffect, SpectralSplitterEffect, WaterfallSpectrogramEffect,
  SpokenWordVisualizerEffect, PoetrySequencerEffect, BlackoutPoetryEffect,
  LayerState, AnySource, GraphEdge, ImageCueSource, TextCueSource, TextMakerEffect, LumaBandsEffect, ChromaBandsEffect, GlyphMapEffect, OutlineEffect, RasterSynthEffect, TubeYokeEffect, CircuitBendEffect, BadAnalogEffect, DataMoshEffect, FeedbackProEffect, GeoLoomEffect, LatticeLoomEffect, HyperFoldEffect, PixelEcologyEffect, WaveTankEffect, TuringLabEffect, OpArtEngineEffect, TopoStreamEffect
} from '../state/types';

export class Renderer {
  private canvas: HTMLCanvasElement;
  private device!: GPUDevice;
  private context!: GPUCanvasContext;
  private format!: GPUTextureFormat;

  private masterFBO!: GPUTexture;
  private masterCompositeFBO!: GPUTexture;
  private layerFBO_A!: GPUTexture;
  private layerFBO_B!: GPUTexture;
  private layerCompositePipeline!: GPURenderPipeline;
  private layerCompositeUniformBuffers: Map<string, GPUBuffer> = new Map();

  private prevFrameFBOs: Record<string, GPUTexture> = {};
  public mediaManager: MediaManager = new MediaManager();
  public simulationPipeline: SimulationPipeline = new SimulationPipeline();
  public get isSeeking() { return this.mediaManager.isSeeking; }
  public set isSeeking(val: Record<string, boolean>) { this.mediaManager.isSeeking = val; }


  private shapePipeline!: GPURenderPipeline;
  private mediaPipeline!: GPURenderPipeline;
  private transformPipeline!: GPURenderPipeline;
  private spawnPipeline!: GPURenderPipeline;
  private noiseSourcePipeline!: GPURenderPipeline;
  private colorAdjustPipeline!: GPURenderPipeline;
  private lumaKeyPipeline!: GPURenderPipeline;
  private colorRGBPipeline!: GPURenderPipeline;
  private feedbackPipeline!: GPURenderPipeline;
  private videoPipeline!: GPURenderPipeline;
  private lumaSplitPipeline!: GPURenderPipeline;
  private lumaAnalysisPipeline!: GPURenderPipeline;
  private lumaAnalysisTexture!: GPUTexture;
  private blitPipeline!: GPURenderPipeline;
  private inverterPipeline!: GPURenderPipeline;
  private triggeredGatePipeline!: GPURenderPipeline;
  private videoMixerPipeline!: GPURenderPipeline;
  private patternPipeline!: GPURenderPipeline;
  private kaleidoscopePipeline!: GPURenderPipeline;
  private oscilloscopePipeline!: GPURenderPipeline;
  private spectralSplitterPipeline!: GPURenderPipeline;
  private waterfallPipeline!: GPURenderPipeline;
  private waterfallHistory: Map<string, { texture: GPUTexture; head: number; stepAccumulator: number }> = new Map();
  private repeatSampler!: GPUSampler;
  private pixelProcessorPipeline!: GPURenderPipeline;
  private colorNoisePipeline!: GPURenderPipeline;
  private spokenWordPipeline!: GPURenderPipeline;
  private keyMixerPipeline!: GPURenderPipeline;
  private videoMathPipeline!: GPURenderPipeline;
  private uvDisplacePipeline!: GPURenderPipeline;
  private canvasBackgroundPipeline!: GPURenderPipeline;
  private alphaAdjustPipeline!: GPURenderPipeline;
  private particleComputePipeline!: GPUComputePipeline;
  private particleRenderAdditivePipeline!: GPURenderPipeline;
  private particleRenderAlphaPipeline!: GPURenderPipeline;
  private particlePingPong: Map<string, number> = new Map();
  private particleInitDone: Set<string> = new Set();
  private particleLastTime: Map<string, number> = new Map();
  private grassComputePipeline!: GPUComputePipeline;
  private grassDustComputePipeline!: GPUComputePipeline;
  private grassRenderPipeline!: GPURenderPipeline;
  private grassTuftRenderPipeline!: GPURenderPipeline;
  private grassDustRenderPipeline!: GPURenderPipeline;
  private grassPingPong: Map<string, number> = new Map();
  private grassGrowthAccum: Map<string, number> = new Map();
  private grassLastTime: Map<string, number> = new Map();
  private grassWindPhase: Map<string, number> = new Map();
  private grassTuftCooldown: Map<string, number> = new Map();
  private grassDepthTextures: Map<string, GPUTexture> = new Map();
  private grassBandEnv: Map<string, number> = new Map();
  private grassHfBaseline: Map<string, number> = new Map();
  private grassPruneCooldown: Map<string, number> = new Map();

  private arabesqueRenderPipeline!: GPURenderPipeline;
  private arabesqueSims: Map<string, ArabesqueSimulation> = new Map();
  private arabesqueLastTime: Map<string, number> = new Map();
  private arabesqueStaging: Float32Array = new Float32Array(MAX_ARABESQUE_SEGMENTS * ARABESQUE_SEGMENT_FLOATS);
  private spokenWordPhases: Map<string, { phase: number; lastTime: number }> = new Map();

  // Isolated layouts to prevent 'Minimum Binding Size' collisions
  private effectLayouts: Map<string, GPUBindGroupLayout> = new Map();

  public mediaTextures: Record<string, GPUTexture> = {};
  private imageCuePipeline!: GPURenderPipeline;
  private cueTexturesCurrent: Record<string, GPUTexture> = {};
  private cueTexturesPrev: Record<string, GPUTexture> = {};
  private cueLastBitmapCurrent: Record<string, ImageBitmap> = {};
  private cueLastBitmapPrev: Record<string, ImageBitmap> = {};
  private textCueTextures: Record<string, GPUTexture> = {};
  private textMakerStage1Pipeline!: GPURenderPipeline;
  private textMakerStage2Pipeline!: GPURenderPipeline;
  private blackoutWordsPipeline!: GPURenderPipeline;
  private blackoutCompositePipeline!: GPURenderPipeline;
  private blackoutAtlasTex: Record<string, GPUTexture> = {};
  private blackoutWordRuntime = new Map<string, { conceal: Float32Array; lastTime: number; lastTextGen: number }>();
  private lumaBandsPipeline!: GPURenderPipeline;
  private chromaBandsPipeline!: GPURenderPipeline;
  private glyphMapPipeline!: GPURenderPipeline;
  private outlinePipeline!: GPURenderPipeline;
  private rasterSynthEncodePipeline!: GPURenderPipeline;
  private rasterSynthDecodePipeline!: GPURenderPipeline;
  private rasterSynthWireTex: Record<string, GPUTexture> = {};
  private rasterSynthResetTime: Record<string, number> = {};
  private rasterSynthLastResetTrig: Record<string, number> = {};
  private rasterSynthLastSyncTs: Record<string, number> = {};
  private tubeYokeRasterPipeline!: GPURenderPipeline;
  private tubeYokeRuttPipeline!: GPURenderPipeline;
  private tubeYokeDegaussStart: Record<string, number> = {};
  private tubeYokeLastDegaussTs: Record<string, number> = {};
  private tubeYokeLastDegaussTrig: Record<string, number> = {};
  private circuitBendPipeline!: GPURenderPipeline;
  private circuitBendBurstStart: Record<string, number> = {};
  private circuitBendLastBurstTs: Record<string, number> = {};
  private circuitBendLastBurstTrig: Record<string, number> = {};
  private badAnalogPipeline!: GPURenderPipeline;
  private badAnalogHistory: Record<string, GPUTexture> = {};
  private geoLoomBgPipeline!: GPURenderPipeline;
  private geoLoomLinesPipeline!: GPURenderPipeline;
  private geoLoomSims: Record<string, GeoLoomSimulation> = {};
  private geoLoomCellTex: Record<string, GPUTexture> = {};
  private geoLoomInstanceBufs: Record<string, GPUBuffer> = {};
  private geoLoomLastTime: Record<string, number> = {};
  private geoLoomLastSeedTs: Record<string, number> = {};
  private geoLoomLastClearTs: Record<string, number> = {};
  private geoLoomLastSeedTrig: Record<string, number> = {};
  private geoLoomLastClearTrig: Record<string, number> = {};
  private geoLoomUploadedCount: Record<string, number> = {};
  private geoLoomLastResetCount: Record<string, number> = {};
  private geoLoomLastCellVer: Record<string, number> = {};
  private geoLoomScratchBuf = new Float32Array(40000 * 12);
  private geoLoomUpLineTex: Record<string, GPUTexture> = {};
  private geoLoomLastColorKey: Record<string, string> = {};
  private geoLoomStampedCount: Record<string, number> = {};
  private geometryBus: Record<string, SharedGeomData> = {};
  private latticeLoomSims: Record<string, LatticeLoomSimulation> = {};
  private latticeLoomLastTime: Record<string, number> = {};
  private latticeLoomLastStepTs: Record<string, number> = {};
  private latticeLoomLastClearTs: Record<string, number> = {};
  private latticeLoomLastStepTrig: Record<string, number> = {};
  private latticeLoomLastClearTrig: Record<string, number> = {};
  private hyperFoldPipeline!: GPURenderPipeline;
  private hyperFoldLastTime: Record<string, number> = {};
  private hyperFoldZoomPhase: Record<string, number> = {};
  private hyperFoldRotPhase: Record<string, number> = {};
  private hyperFoldPulseEnv: Record<string, number> = {};
  private hyperFoldLastPulseTs: Record<string, number> = {};
  private hyperFoldLastResetTs: Record<string, number> = {};
  private hyperFoldLastPulseTrig: Record<string, number> = {};
  private hyperFoldLastResetTrig: Record<string, number> = {};
  private pixelEcologyPipeline!: GPURenderPipeline;
  private pixelEcologySims: Record<string, PixelEcologySimulation> = {};
  private pixelEcologyTex: Record<string, GPUTexture> = {};
  private pixelEcologyLastTexVer: Record<string, number> = {};
  private pixelEcologyLastTime: Record<string, number> = {};
  private pixelEcologyLastSeedTs: Record<string, number> = {};
  private pixelEcologyLastMutateTs: Record<string, number> = {};
  private pixelEcologyLastClearTs: Record<string, number> = {};
  private pixelEcologyLastSeedTrig: Record<string, number> = {};
  private pixelEcologyLastMutateTrig: Record<string, number> = {};
  private pixelEcologyLastClearTrig: Record<string, number> = {};
  private waveTankSimPipeline!: GPURenderPipeline;
  private waveTankRenderPipeline!: GPURenderPipeline;
  private waveTankTexA: Record<string, GPUTexture> = {};
  private waveTankTexB: Record<string, GPUTexture> = {};
  private waveTankPingPong: Record<string, boolean> = {};
  private waveTankInitialized: Record<string, boolean> = {};
  private waveTankLastTime: Record<string, number> = {};
  private waveTankDropEnv: Record<string, number> = {};
  private waveTankLastDropTs: Record<string, number> = {};
  private waveTankLastClearTs: Record<string, number> = {};
  private waveTankLastDropTrig: Record<string, number> = {};
  private waveTankLastClearTrig: Record<string, number> = {};
  private turingLabSimPipeline!: GPURenderPipeline;
  private turingLabRenderPipeline!: GPURenderPipeline;
  private turingTexA: Record<string, GPUTexture> = {};
  private turingTexB: Record<string, GPUTexture> = {};
  private turingPingPong: Record<string, boolean> = {};
  private turingInitialized: Record<string, boolean> = {};
  private turingLastTime: Record<string, number> = {};
  private turingSeedEnv: Record<string, number> = {};
  private turingLastSeedTs: Record<string, number> = {};
  private turingLastClearTs: Record<string, number> = {};
  private turingLastSeedTrig: Record<string, number> = {};
  private turingLastClearTrig: Record<string, number> = {};
  private opArtPipeline!: GPURenderPipeline;
  private opArtLastTime: Record<string, number> = {};
  private opArtPhase: Record<string, number> = {};
  private opArtStepOffset: Record<string, number> = {};
  private opArtInvertToggle: Record<string, boolean> = {};
  private opArtLastStepTs: Record<string, number> = {};
  private opArtLastInvertTs: Record<string, number> = {};
  private opArtLastStepTrig: Record<string, number> = {};
  private opArtLastInvertTrig: Record<string, number> = {};
  private topoStreamPipeline!: GPURenderPipeline;
  private topoLastTime: Record<string, number> = {};
  private topoPhase: Record<string, number> = {};
  private topoSeedOffset: Record<string, number> = {};
  private topoPulseEnv: Record<string, number> = {};
  private topoLastReseedTs: Record<string, number> = {};
  private topoLastPulseTs: Record<string, number> = {};
  private topoLastReseedTrig: Record<string, number> = {};
  private topoLastPulseTrig: Record<string, number> = {};
  private dataMoshPipeline!: GPURenderPipeline;
  private dataMoshHistoryA: Record<string, GPUTexture> = {};
  private dataMoshHistoryB: Record<string, GPUTexture> = {};
  private dataMoshPrevInput: Record<string, GPUTexture> = {};
  private dataMoshPingPong: Record<string, boolean> = {};
  private dataMoshInitialized: Record<string, boolean> = {};
  private dataMoshLastKeyframeTime: Record<string, number> = {};
  private dataMoshLastManualTrig: Record<string, number> = {};
  private dataMoshLastCVTrig: Record<string, number> = {};
  private dataMoshLastTime: Record<string, number> = {};
  private dataMoshBiasAccum: Record<string, { x: number; y: number }> = {};
  private feedbackProPipeline!: GPURenderPipeline;
  private fpHistoryA: Record<string, GPUTexture> = {};
  private fpHistoryB: Record<string, GPUTexture> = {};
  private fpPingPong: Record<string, boolean> = {};
  private fpLastClear: Record<string, number> = {};
  private fpLastClearCV: Record<string, number> = {};
  private fpFrozenTex: Record<string, GPUTexture> = {};
  private fpWasFrozen: Record<string, boolean> = {};
  private fpInitialized: Record<string, boolean> = {};
  private glyphMapAtlasTex: GPUTexture | null = null;
  private textMakerCurrGlyphTex: Record<string, GPUTexture> = {};
  private textMakerPrevGlyphTex: Record<string, GPUTexture> = {};
  private textMakerRuntime = new Map<string, {
    currentText: string;
    prevText: string;
    lastStepTime: number;
    stepCount: number;
    lastSeenExtStep: number;
    lastManualTrig: number;
    lastWipeTrig: number;
    scrollAccum: number;
    lastTimeSec: number;
    hadExternalText: boolean;
  }>();
  private nodeTextures: Map<string, GPUTexture> = new Map();
  private analysisReadbackBuffers: Map<string, GPUBuffer> = new Map();
  private analysisWeightBuffers: Map<string, GPUBuffer> = new Map();
  private uniformBuffers: Map<string, GPUBuffer> = new Map();
  private storageBuffers: Map<string, GPUBuffer> = new Map();
  private analysisBusy: Set<string> = new Set();
  public latestLumaValues: Record<string, number> = {};

  private sampler!: GPUSampler;
  private blankTexture!: GPUTexture;

  private externalCanvas: HTMLCanvasElement | null = null;
  private externalContext: GPUCanvasContext | null = null;
  private animationHost: Window | null = null;

  public setAnimationHost(host: Window | null): void {
    if (this.animationHost === host) return;

    if (this.animationFrameId) {
      try {
        if (this.animationHost && !this.animationHost.closed && typeof this.animationHost.cancelAnimationFrame === 'function') {
          this.animationHost.cancelAnimationFrame(this.animationFrameId);
        } else if (typeof window.cancelAnimationFrame === 'function') {
          window.cancelAnimationFrame(this.animationFrameId);
        }
      } catch (e) {}
      this.animationFrameId = 0;
    }

    this.animationHost = host;

    if (this.isRunning) {
      const sched = (this.animationHost && !this.animationHost.closed) ? this.animationHost : window;
      this.animationFrameId = sched.requestAnimationFrame(this.renderLoop);
    }
  }

  public setExternalCanvas(canvas: HTMLCanvasElement | null): boolean {
    if (!canvas) {
      this.externalCanvas = null;
      this.externalContext = null;
      this.setAnimationHost(null);
      return true;
    }

    try {
      const ctx = canvas.getContext('webgpu') as GPUCanvasContext | null;
      if (!ctx) {
        console.warn('[Renderer] External canvas does not support webgpu context');
        this.externalCanvas = null;
        this.externalContext = null;
        return false;
      }
      ctx.configure({
        device: this.device,
        format: this.format,
        alphaMode: 'premultiplied'
      });
      this.externalCanvas = canvas;
      this.externalContext = ctx;
      console.log('[Renderer] External WebGPU canvas configured for zero-copy native presentation');
      return true;
    } catch (err) {
      console.warn('[Renderer] Could not configure external WebGPU canvas with device:', err);
      this.externalCanvas = null;
      this.externalContext = null;
      return false;
    }
  }

  private isRunning = false;
  private _isDestroyed = false;
  private animationFrameId: number = 0;
  public startTime = performance.now();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  public async initialize() {
    if (!navigator.gpu) throw new Error("WebGPU not supported on this browser.");
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) throw new Error("No appropriate WebGPU adapter found.");

    this.device = await adapter.requestDevice();
    this.context = this.canvas.getContext('webgpu') as GPUCanvasContext;
    this.format = navigator.gpu.getPreferredCanvasFormat();

    this.context.configure({ device: this.device, format: this.format, alphaMode: 'premultiplied' });

    this.device.lost.then((info) => {
      console.warn(`WebGPU device was lost: ${info.message}`);
      if (info.reason !== 'destroyed') {
        // Attempt recovery or notify user
        this.initialize();
      }
    });

    this.sampler = this.device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.repeatSampler = this.device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      addressModeU: 'clamp-to-edge',
      addressModeV: 'repeat'
    });

    this.blankTexture = this.device.createTexture({
      size: [1, 1],
      format: this.format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
    });
    this.nodeTextures.set('__dummy__', this.blankTexture);

    this.setupRenderTargets();
    this.setupPipelines();

    if (this._isDestroyed) return;

    this.isRunning = true;
    this.startTime = performance.now();
    this.renderLoop();
  }

  public resize(width: number, height: number) {
    this.canvas.width = width;
    this.canvas.height = height;
    if (this.device) this.setupRenderTargets();
  }

  private setupRenderTargets() {
    if (this.masterFBO) this.masterFBO.destroy();
    if (this.masterCompositeFBO) this.masterCompositeFBO.destroy();
    if (this.layerFBO_A) this.layerFBO_A.destroy();
    if (this.layerFBO_B) this.layerFBO_B.destroy();
    this.storageBuffers.forEach(b => b.destroy());
    this.storageBuffers.clear();

    const size = { width: this.canvas.width, height: this.canvas.height };
    const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC;

    this.masterFBO = this.device.createTexture({ size, format: this.format, usage });
    this.masterCompositeFBO = this.device.createTexture({ size, format: this.format, usage });
    this.layerFBO_A = this.device.createTexture({ size, format: this.format, usage });
    this.layerFBO_B = this.device.createTexture({ size, format: this.format, usage });

    Object.values(this.prevFrameFBOs).forEach(fbo => fbo.destroy());
    this.prevFrameFBOs = {};
    Object.values(this.dataMoshHistoryA).forEach(t => t.destroy());
    Object.values(this.dataMoshHistoryB).forEach(t => t.destroy());
    Object.values(this.dataMoshPrevInput).forEach(t => t.destroy());
    this.dataMoshHistoryA = {};
    this.dataMoshHistoryB = {};
    this.dataMoshPrevInput = {};
    this.dataMoshInitialized = {};
    this.dataMoshLastTime = {};
    this.dataMoshBiasAccum = {};
    Object.values(this.fpHistoryA).forEach(t => t.destroy());
    Object.values(this.fpHistoryB).forEach(t => t.destroy());
    Object.values(this.fpFrozenTex).forEach(t => t.destroy());
    this.fpHistoryA = {};
    this.fpHistoryB = {};
    this.fpFrozenTex = {};
    this.fpWasFrozen = {};
    this.fpInitialized = {};
    Object.values(this.rasterSynthWireTex).forEach(t => t.destroy());
    this.rasterSynthWireTex = {};
    Object.values(this.badAnalogHistory).forEach(t => t.destroy());
    this.badAnalogHistory = {};
    Object.values(this.geoLoomCellTex).forEach(t => t.destroy());
    this.geoLoomCellTex = {};
    Object.values(this.geoLoomInstanceBufs).forEach(b => b.destroy());
    this.geoLoomInstanceBufs = {};
    Object.values(this.geoLoomUpLineTex).forEach(t => t.destroy());
    this.geoLoomUpLineTex = {};
    Object.values(this.pixelEcologyTex).forEach(t => t.destroy());
    this.pixelEcologyTex = {};
    this.pixelEcologyLastTexVer = {};
    Object.values(this.waveTankTexA).forEach(t => t.destroy());
    Object.values(this.waveTankTexB).forEach(t => t.destroy());
    this.waveTankTexA = {};
    this.waveTankTexB = {};
    this.waveTankInitialized = {};
    Object.values(this.turingTexA).forEach(t => t.destroy());
    Object.values(this.turingTexB).forEach(t => t.destroy());
    this.turingTexA = {};
    this.turingTexB = {};
    this.turingInitialized = {};
    this.geoLoomUploadedCount = {};
    this.geoLoomLastResetCount = {};
    this.geoLoomLastCellVer = {};
    this.geoLoomLastColorKey = {};
    this.geoLoomStampedCount = {};
    this.grassDepthTextures.forEach(t => t.destroy());
    this.grassDepthTextures.clear();
  }

  private getPrevFrameFBO(layerId: string) {
    if (!this.prevFrameFBOs[layerId]) {
      this.prevFrameFBOs[layerId] = this.device.createTexture({
        size: { width: this.canvas.width, height: this.canvas.height },
        format: this.format,
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC
      });
    }
    return this.prevFrameFBOs[layerId];
  }


  private renderSpawn(layer: LayerState, nodeId: string, inputTex: GPUTexture, target: GPUTexture, timeSec: number, commandEncoder: GPUCommandEncoder) {
    const stateKey = `${layer.id}.${nodeId}`;
    const width = target.width;
    const height = target.height;
    const aspect = width / height;

    const { instanceData, count } = this.simulationPipeline.computeInstanceData(
      layer,
      nodeId,
      timeSec,
      width,
      height,
      this.getEffectiveParam.bind(this)
    );

    // 1. Clear Target
    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: target.createView(),
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: 'clear',
        storeOp: 'store'
      }]
    });

    if (count > 0) {
      pass.setPipeline(this.spawnPipeline);

      const storageBuffer = this.getStorageBuffer(`${stateKey}.instances`, instanceData.byteLength);
      this.device.queue.writeBuffer(storageBuffer, 0, instanceData as any);

      const globalUniforms = this.getUniformBuffer(`${stateKey}.globals`, 16);
      this.device.queue.writeBuffer(globalUniforms, 0, new Float32Array([aspect, 0, 0, 0]));

      const bindGroup = this.device.createBindGroup({
        layout: this.spawnPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: storageBuffer } },
          { binding: 1, resource: { buffer: globalUniforms } },
          { binding: 2, resource: (inputTex ?? this.blankTexture).createView() },
          { binding: 3, resource: this.sampler }
        ]
      });

      pass.setBindGroup(0, bindGroup);
      pass.draw(3, count);
    }

    pass.end();
  }

  private setupPipelines() {
    const layout = 'auto';
    const vertex = { module: this.device.createShaderModule({ code: FullscreenQuadWGSL }), entryPoint: 'vs_main' };
    const targets = [{ format: this.format }];
    const primitive = { topology: 'triangle-list' as GPUPrimitiveTopology };

    this.shapePipeline = this.device.createRenderPipeline({ layout, vertex, fragment: { module: this.device.createShaderModule({ code: ShapeGeneratorWGSL }), entryPoint: 'fs_main', targets }, primitive });
    this.mediaPipeline = this.device.createRenderPipeline({ layout, vertex, fragment: { module: this.device.createShaderModule({ code: ImageVideoSourceWGSL }), entryPoint: 'fs_main', targets }, primitive });
    this.imageCuePipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: ImageCueSourceWGSL }),
        entryPoint: 'fs_main',
        targets: [{
          format: this.format,
          blend: {
            color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
            alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }
          }
        }]
      },
      primitive
    });
    this.transformPipeline = this.device.createRenderPipeline({ layout, vertex, fragment: { module: this.device.createShaderModule({ code: Transform2DWGSL }), entryPoint: 'fs_main', targets }, primitive });
    this.colorAdjustPipeline = this.device.createRenderPipeline({ layout, vertex, fragment: { module: this.device.createShaderModule({ code: ColorAdjustWGSL }), entryPoint: 'fs_main', targets }, primitive });
    this.lumaKeyPipeline = this.device.createRenderPipeline({ layout, vertex, fragment: { module: this.device.createShaderModule({ code: LumaKeyWGSL }), entryPoint: 'fs_main', targets }, primitive });
    this.colorRGBPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({
        bindGroupLayouts: [
          this.device.createBindGroupLayout({
            entries: [
              { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
              { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
              { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              { binding: 5, visibility: GPUShaderStage.FRAGMENT, texture: {} }
            ]
          })
        ]
      }),
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: ColorRGBWGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format },
          { format: this.format },
          { format: this.format },
        ]
      },
      primitive
    });
    this.effectLayouts.set('ColorRGB', this.colorRGBPipeline.getBindGroupLayout(0));
    this.feedbackPipeline = this.device.createRenderPipeline({ layout, vertex, fragment: { module: this.device.createShaderModule({ code: SimpleFeedbackWGSL }), entryPoint: 'fs_main', targets }, primitive });

    this.videoPipeline = this.device.createRenderPipeline({
      layout, vertex,
      fragment: { module: this.device.createShaderModule({ code: VideoSourceWGSL }), entryPoint: 'fs_video', targets },
      primitive
    });

    this.blitPipeline = this.device.createRenderPipeline({
      layout, vertex,
      fragment: {
        module: this.device.createShaderModule({
          code: `@group(0) @binding(0) var srcTex: texture_2d<f32>; @group(0) @binding(1) var smp: sampler; @fragment fn fs_main(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> { return textureSample(srcTex, smp, uv); }`
        }),
        entryPoint: 'fs_main',
        targets: [{ format: this.format, blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } } }],
      },
      primitive,
    });

    this.layerCompositePipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({
        bindGroupLayouts: [
          this.device.createBindGroupLayout({
            entries: [
              { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
              { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
            ],
          }),
        ],
      }),
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: LayerCompositeWGSL }),
        entryPoint: 'fs_main',
        targets: [{ format: this.format }],
      },
      primitive,
    });

    this.triggeredGatePipeline = this.device.createRenderPipeline({
      layout, vertex,
      fragment: { module: this.device.createShaderModule({ code: TriggeredGateWGSL }), entryPoint: 'fs_main', targets },
      primitive
    });

    this.videoMixerPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({
        bindGroupLayouts: [
          this.device.createBindGroupLayout({
            entries: [
              { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
              { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              { binding: 5, visibility: GPUShaderStage.FRAGMENT, sampler: {} }
            ]
          })
        ]
      }),
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: VideoMixerWGSL }),
        entryPoint: 'fs_main',
        targets: [{ format: this.format }]
      },
      primitive
    });




    this.lumaSplitPipeline = this.device.createRenderPipeline({
      layout, vertex,
      fragment: {
        module: this.device.createShaderModule({ code: LumaSplitterWGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format }, // composite
          { format: this.format }, // low
          { format: this.format }, // mid
          { format: this.format }, // high
        ]
      },
      primitive
    });
    this.effectLayouts.set('LumaSplitter', this.lumaSplitPipeline.getBindGroupLayout(0));

    this.lumaAnalysisPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({
        bindGroupLayouts: [
          this.device.createBindGroupLayout({
            entries: [
              { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
              { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} }
            ]
          })
        ]
      }),
      vertex,
      fragment: {
        module: this.device.createShaderModule({
          code: `
            @group(0) @binding(0) var<uniform> weights: vec4<f32>;
            @group(0) @binding(1) var src: texture_2d<f32>; 
            @group(0) @binding(2) var smp: sampler; 
            @fragment fn fs_main(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> { 
              let c = textureSample(src, smp, vec2<f32>(0.5, 0.5));
              let val = dot(c.rgb, weights.rgb);
              return vec4<f32>(val, val, val, 1.0);
            }
          `
        }),
        entryPoint: 'fs_main',
        targets: [{ format: this.format }]
      },
      primitive
    });

    this.lumaAnalysisTexture = this.device.createTexture({ size: [1, 1, 1], format: this.format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.TEXTURE_BINDING });


    this.noiseSourcePipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({
        bindGroupLayouts: [
          this.device.createBindGroupLayout({
            entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }]
          })
        ]
      }),
      vertex: {
        module: this.device.createShaderModule({ code: NoiseSourceVertexWGSL }),
        entryPoint: 'vs_main'
      },
      fragment: {
        module: this.device.createShaderModule({ code: NoiseSourceFragmentWGSL }),
        entryPoint: 'fs_main',
        targets: [{ format: this.format }]
      },
      primitive: { topology: 'triangle-list' }
    });

    this.spawnPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({
        bindGroupLayouts: [
          this.device.createBindGroupLayout({
            entries: [
              { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
              { binding: 1, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
              { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: {} }
            ]
          })
        ]
      }),
      vertex: {
        module: this.device.createShaderModule({ code: SpawnVertexWGSL }),
        entryPoint: 'vs_main'
      },
      fragment: {
        module: this.device.createShaderModule({ code: SpawnWGSL }),
        entryPoint: 'fs_main',
        targets: [{
          format: this.format,
          blend: {
            color: { operation: 'add', srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
            alpha: { operation: 'add', srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
          }
        }]
      },
      primitive
    });
    this.inverterPipeline = this.device.createRenderPipeline({ layout, vertex, fragment: { module: this.device.createShaderModule({ code: InverterWGSL }), entryPoint: 'fs_main', targets }, primitive });
    this.patternPipeline = this.device.createRenderPipeline({ layout, vertex, fragment: { module: this.device.createShaderModule({ code: PatternWGSL }), entryPoint: 'fs_main', targets }, primitive });
    this.kaleidoscopePipeline = this.device.createRenderPipeline({ layout, vertex, fragment: { module: this.device.createShaderModule({ code: KaleidoscopeWGSL }), entryPoint: 'fs_main', targets }, primitive });

    this.pixelProcessorPipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex,
      fragment: { module: this.device.createShaderModule({ code: PixelProcessorFragmentWGSL }), entryPoint: 'fs_main', targets },
      primitive
    });
    this.effectLayouts.set('PixelProcessor', this.pixelProcessorPipeline.getBindGroupLayout(0));

    // Capture auto-generated layouts
    this.effectLayouts.set('Transform2D', this.transformPipeline.getBindGroupLayout(0));
    this.effectLayouts.set('ColorAdjust', this.colorAdjustPipeline.getBindGroupLayout(0));
    this.effectLayouts.set('LumaKey', this.lumaKeyPipeline.getBindGroupLayout(0));
    this.effectLayouts.set('Inverter', this.inverterPipeline.getBindGroupLayout(0));
    this.effectLayouts.set('Pattern', this.patternPipeline.getBindGroupLayout(0));
    this.effectLayouts.set('Kaleidoscope', this.kaleidoscopePipeline.getBindGroupLayout(0));
    this.effectLayouts.set('SimpleFeedback', this.feedbackPipeline.getBindGroupLayout(0));
    this.effectLayouts.set('TriggeredGate', this.triggeredGatePipeline.getBindGroupLayout(0));
    this.effectLayouts.set('VideoMixer', this.videoMixerPipeline.getBindGroupLayout(0));
    this.effectLayouts.set('LumaSplitter', this.lumaSplitPipeline.getBindGroupLayout(0));

    this.oscilloscopePipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({
        bindGroupLayouts: [
          this.device.createBindGroupLayout({
            entries: [
              { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
              { binding: 1, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } }
            ]
          })
        ]
      }),
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: OscilloscopeWGSL }),
        entryPoint: 'fs_main',
        targets: [{ format: this.format }]
      },
      primitive
    });
    this.effectLayouts.set('Oscilloscope', this.oscilloscopePipeline.getBindGroupLayout(0));

    this.spectralSplitterPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({
        bindGroupLayouts: [
          this.device.createBindGroupLayout({
            entries: [
              { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
              { binding: 1, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } }
            ]
          })
        ]
      }),
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: SpectralSplitterWGSL }),
        entryPoint: 'fs_main',
        targets: [{ format: this.format }]
      },
      primitive
    });
    this.effectLayouts.set('SpectralSplitter', this.spectralSplitterPipeline.getBindGroupLayout(0));

    this.waterfallPipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: WaterfallSpectrogramWGSL }),
        entryPoint: 'fs_main',
        targets: [{ format: this.format }]
      },
      primitive
    });
    this.effectLayouts.set('WaterfallSpectrogram', this.waterfallPipeline.getBindGroupLayout(0));

    this.colorNoisePipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: this.device.createShaderModule({ code: NoiseSourceVertexWGSL }), entryPoint: 'vs_main' },
      fragment: {
        module: this.device.createShaderModule({ code: ColorNoiseFragmentWGSL }),
        entryPoint: 'fs_main',
        targets: [{ format: this.format }]
      },
      primitive
    });

    this.spokenWordPipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: SpokenWordVisualizerWGSL }),
        entryPoint: 'fs_main',
        targets
      },
      primitive
    });
    this.effectLayouts.set('SpokenWordVisualizer', this.spokenWordPipeline.getBindGroupLayout(0));

    this.keyMixerPipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: KeyMixerWGSL }),
        entryPoint: 'fs_main',
        targets
      },
      primitive
    });
    this.effectLayouts.set('KeyMixer', this.keyMixerPipeline.getBindGroupLayout(0));

    this.videoMathPipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: VideoMathWGSL }),
        entryPoint: 'fs_main',
        targets
      },
      primitive
    });
    this.effectLayouts.set('VideoMath', this.videoMathPipeline.getBindGroupLayout(0));

    this.uvDisplacePipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: UVDisplaceWGSL }),
        entryPoint: 'fs_main',
        targets
      },
      primitive
    });
    this.effectLayouts.set('UVDisplace', this.uvDisplacePipeline.getBindGroupLayout(0));

    this.canvasBackgroundPipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: CanvasBackgroundWGSL }),
        entryPoint: 'fs_main',
        targets
      },
      primitive
    });
    this.effectLayouts.set('CanvasBackground', this.canvasBackgroundPipeline.getBindGroupLayout(0));

    this.alphaAdjustPipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: AlphaAdjustWGSL }),
        entryPoint: 'fs_main',
        targets
      },
      primitive
    });
    this.effectLayouts.set('AlphaAdjust', this.alphaAdjustPipeline.getBindGroupLayout(0));

    this.particleComputePipeline = this.device.createComputePipeline({
      layout: 'auto',
      compute: {
        module: this.device.createShaderModule({ code: ParticleComputeWGSL }),
        entryPoint: 'cs_main'
      }
    });

    this.particleRenderAdditivePipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: this.device.createShaderModule({ code: ParticleRenderWGSL }),
        entryPoint: 'vs_main'
      },
      fragment: {
        module: this.device.createShaderModule({ code: ParticleRenderWGSL }),
        entryPoint: 'fs_main',
        targets: [{
          format: this.format,
          blend: {
            color: { operation: 'add', srcFactor: 'src-alpha', dstFactor: 'one' },
            alpha: { operation: 'add', srcFactor: 'one', dstFactor: 'one' }
          }
        }]
      },
      primitive
    });

    this.particleRenderAlphaPipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: this.device.createShaderModule({ code: ParticleRenderWGSL }),
        entryPoint: 'vs_main'
      },
      fragment: {
        module: this.device.createShaderModule({ code: ParticleRenderWGSL }),
        entryPoint: 'fs_main',
        targets: [{
          format: this.format,
          blend: {
            color: { operation: 'add', srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
            alpha: { operation: 'add', srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
          }
        }]
      },
      primitive
    });

    this.textMakerStage1Pipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: TextMakerStage1WGSL }),
        entryPoint: 'fs_main',
        targets: [{ format: this.format }]
      },
      primitive
    });

    this.textMakerStage2Pipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: TextMakerStage2WGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format }
        ]
      },
      primitive
    });

    const blackoutWordsLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: {} }
      ]
    });
    const blackoutWordsMod = this.device.createShaderModule({ code: BlackoutWordsWGSL });
    this.blackoutWordsPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [blackoutWordsLayout] }),
      vertex: { module: blackoutWordsMod, entryPoint: 'vs_main' },
      fragment: {
        module: blackoutWordsMod,
        entryPoint: 'fs_main',
        targets: [{
          format: this.format,
          blend: {
            color: { srcFactor: 'one', dstFactor: 'one', operation: 'max' },
            alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'max' }
          }
        }]
      },
      primitive: { topology: 'triangle-list' }
    });

    const blackoutCompLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: {} }
      ]
    });
    const blackoutCompMod = this.device.createShaderModule({ code: BlackoutCompositeWGSL });
    this.blackoutCompositePipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [blackoutCompLayout] }),
      vertex: { module: blackoutCompMod, entryPoint: 'vs_main' },
      fragment: {
        module: blackoutCompMod,
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format }
        ]
      },
      primitive
    });

    this.lumaBandsPipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: LumaBandsWGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format }
        ]
      },
      primitive
    });
    this.effectLayouts.set('LumaBands', this.lumaBandsPipeline.getBindGroupLayout(0));
    this.chromaBandsPipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: ChromaBandsWGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format }
        ]
      },
      primitive
    });
    this.effectLayouts.set('ChromaBands', this.chromaBandsPipeline.getBindGroupLayout(0));
    const glyphMapBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        { binding: 4, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
        { binding: 5, visibility: GPUShaderStage.FRAGMENT, sampler: {} }
      ]
    });

    this.glyphMapPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({
        bindGroupLayouts: [glyphMapBindGroupLayout]
      }),
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: GlyphMapWGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format }
        ]
      },
      primitive
    });
    this.effectLayouts.set('GlyphMap', glyphMapBindGroupLayout);

    this.outlinePipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: OutlineWGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format }
        ]
      },
      primitive
    });
    this.effectLayouts.set('Outline', this.outlinePipeline.getBindGroupLayout(0));

    const rasterSynthEncodeBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
        { binding: 4, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
      ]
    });
    this.rasterSynthEncodePipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [rasterSynthEncodeBindGroupLayout] }),
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: RasterSynthEncodeWGSL }),
        entryPoint: 'fs_main',
        targets: [{ format: 'rgba16float' }]
      },
      primitive
    });
    this.effectLayouts.set('RasterSynthEncode', rasterSynthEncodeBindGroupLayout);

    const rasterSynthDecodeBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ]
    });
    this.rasterSynthDecodePipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [rasterSynthDecodeBindGroupLayout] }),
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: RasterSynthDecodeWGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format }
        ]
      },
      primitive
    });
    this.effectLayouts.set('RasterSynthDecode', rasterSynthDecodeBindGroupLayout);

    const tubeYokeBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 2, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 3, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ]
    });
    const tubeYokePipelineLayout = this.device.createPipelineLayout({ bindGroupLayouts: [tubeYokeBindGroupLayout] });
    this.tubeYokeRasterPipeline = this.device.createRenderPipeline({
      layout: tubeYokePipelineLayout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: TubeYokeRasterWGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format }
        ]
      },
      primitive
    });
    const ruttShaderModule = this.device.createShaderModule({ code: TubeYokeRuttWGSL });
    const additiveBlend: GPUBlendState = {
      color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
      alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'max' }
    };
    this.tubeYokeRuttPipeline = this.device.createRenderPipeline({
      layout: tubeYokePipelineLayout,
      vertex: { module: ruttShaderModule, entryPoint: 'vs_main' },
      fragment: {
        module: ruttShaderModule,
        entryPoint: 'fs_main',
        targets: [
          { format: this.format, blend: additiveBlend },
          { format: this.format, blend: additiveBlend }
        ]
      },
      primitive: { topology: 'triangle-list' }
    });
    this.effectLayouts.set('TubeYoke', tubeYokeBindGroupLayout);

    this.circuitBendPipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: CircuitBendWGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format }
        ]
      },
      primitive
    });
    this.effectLayouts.set('CircuitBend', this.circuitBendPipeline.getBindGroupLayout(0));

    const geoLoomBgBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ]
    });
    this.geoLoomBgPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [geoLoomBgBindGroupLayout] }),
      vertex: {
        module: this.device.createShaderModule({ code: GeoLoomBgWGSL }),
        entryPoint: 'vs_main'
      },
      fragment: {
        module: this.device.createShaderModule({ code: GeoLoomBgWGSL }),
        entryPoint: 'fs_main',
        targets: [{ format: this.format }]
      },
      primitive: { topology: 'triangle-list' }
    });
    this.effectLayouts.set('GeoLoomBg', geoLoomBgBindGroupLayout);

    const geoLoomLinesBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
      ]
    });
    const geoLoomLinesModule = this.device.createShaderModule({ code: GeoLoomLinesWGSL });
    this.geoLoomLinesPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [geoLoomLinesBindGroupLayout] }),
      vertex: {
        module: geoLoomLinesModule,
        entryPoint: 'vs_main',
        buffers: [{
          arrayStride: 48,
          stepMode: 'instance',
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x4' },
            { shaderLocation: 1, offset: 16, format: 'float32x4' },
            { shaderLocation: 2, offset: 32, format: 'float32x4' },
          ]
        }]
      },
      fragment: {
        module: geoLoomLinesModule,
        entryPoint: 'fs_main',
        targets: [{
          format: this.format,
          blend: {
            color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
            alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
          }
        }]
      },
      primitive: { topology: 'triangle-list' }
    });
    this.effectLayouts.set('GeoLoomLines', geoLoomLinesBindGroupLayout);

    const hyperFoldBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ]
    });
    const hyperFoldModule = this.device.createShaderModule({ code: HyperFoldWGSL });
    this.hyperFoldPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [hyperFoldBindGroupLayout] }),
      vertex: { module: hyperFoldModule, entryPoint: 'vs_main' },
      fragment: {
        module: hyperFoldModule,
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format },
        ]
      },
      primitive: { topology: 'triangle-list' }
    });
    this.effectLayouts.set('HyperFold', hyperFoldBindGroupLayout);

    const pixelEcologyBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ]
    });
    const pixelEcologyModule = this.device.createShaderModule({ code: PixelEcologyWGSL });
    this.pixelEcologyPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [pixelEcologyBindGroupLayout] }),
      vertex: { module: pixelEcologyModule, entryPoint: 'vs_main' },
      fragment: {
        module: pixelEcologyModule,
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format },
        ]
      },
      primitive: { topology: 'triangle-list' }
    });
    this.effectLayouts.set('PixelEcology', pixelEcologyBindGroupLayout);

    const waveTankBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ]
    });
    const waveTankSimModule = this.device.createShaderModule({ code: WaveTankSimWGSL });
    this.waveTankSimPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [waveTankBindGroupLayout] }),
      vertex: { module: waveTankSimModule, entryPoint: 'vs_main' },
      fragment: {
        module: waveTankSimModule,
        entryPoint: 'fs_main',
        targets: [{ format: 'rgba16float' }]
      },
      primitive: { topology: 'triangle-list' }
    });
    const waveTankRenderModule = this.device.createShaderModule({ code: WaveTankRenderWGSL });
    this.waveTankRenderPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [waveTankBindGroupLayout] }),
      vertex: { module: waveTankRenderModule, entryPoint: 'vs_main' },
      fragment: {
        module: waveTankRenderModule,
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format },
        ]
      },
      primitive: { topology: 'triangle-list' }
    });
    this.effectLayouts.set('WaveTank', waveTankBindGroupLayout);

    const turingLabBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ]
    });
    const turingSimModule = this.device.createShaderModule({ code: TuringLabSimWGSL });
    this.turingLabSimPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [turingLabBindGroupLayout] }),
      vertex: { module: turingSimModule, entryPoint: 'vs_main' },
      fragment: {
        module: turingSimModule,
        entryPoint: 'fs_main',
        targets: [{ format: 'rgba16float' }]
      },
      primitive: { topology: 'triangle-list' }
    });
    const turingRenderModule = this.device.createShaderModule({ code: TuringLabRenderWGSL });
    this.turingLabRenderPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [turingLabBindGroupLayout] }),
      vertex: { module: turingRenderModule, entryPoint: 'vs_main' },
      fragment: {
        module: turingRenderModule,
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format },
        ]
      },
      primitive: { topology: 'triangle-list' }
    });
    this.effectLayouts.set('TuringLab', turingLabBindGroupLayout);

    const opArtBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ]
    });
    const opArtModule = this.device.createShaderModule({ code: OpArtEngineWGSL });
    this.opArtPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [opArtBindGroupLayout] }),
      vertex: { module: opArtModule, entryPoint: 'vs_main' },
      fragment: {
        module: opArtModule,
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format },
        ]
      },
      primitive: { topology: 'triangle-list' }
    });
    this.effectLayouts.set('OpArtEngine', opArtBindGroupLayout);

    const topoStreamBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ]
    });
    const topoModule = this.device.createShaderModule({ code: TopoStreamWGSL });
    this.topoStreamPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [topoStreamBindGroupLayout] }),
      vertex: { module: topoModule, entryPoint: 'vs_main' },
      fragment: {
        module: topoModule,
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format },
        ]
      },
      primitive: { topology: 'triangle-list' }
    });
    this.effectLayouts.set('TopoStream', topoStreamBindGroupLayout);

    const badAnalogBindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
        { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
      ]
    });
    this.badAnalogPipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [badAnalogBindGroupLayout] }),
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: BadAnalogWGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format }
        ]
      },
      primitive
    });
    this.effectLayouts.set('BadAnalog', badAnalogBindGroupLayout);

    this.dataMoshPipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: DataMoshWGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format }
        ]
      },
      primitive
    });
    this.effectLayouts.set('DataMosh', this.dataMoshPipeline.getBindGroupLayout(0));

    this.feedbackProPipeline = this.device.createRenderPipeline({
      layout,
      vertex,
      fragment: {
        module: this.device.createShaderModule({ code: VideoFeedbackWGSL }),
        entryPoint: 'fs_main',
        targets: [
          { format: this.format },
          { format: this.format }
        ]
      },
      primitive
    });
    this.effectLayouts.set('FeedbackPro', this.feedbackProPipeline.getBindGroupLayout(0));



    this.grassComputePipeline = this.device.createComputePipeline({
      layout: 'auto',
      compute: {
        module: this.device.createShaderModule({ code: GrassComputeWGSL }),
        entryPoint: 'cs_main'
      }
    });

    this.grassDustComputePipeline = this.device.createComputePipeline({
      layout: 'auto',
      compute: {
        module: this.device.createShaderModule({ code: GrassDustComputeWGSL }),
        entryPoint: 'cs_dust'
      }
    });

    const grassRenderModule = this.device.createShaderModule({ code: GrassRenderWGSL });
    this.grassRenderPipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: grassRenderModule,
        entryPoint: 'vs_main'
      },
      fragment: {
        module: grassRenderModule,
        entryPoint: 'fs_main',
        targets: [{
          format: this.format,
          blend: {
            color: { operation: 'add', srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
            alpha: { operation: 'add', srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
          }
        }]
      },
      primitive: {
        topology: 'triangle-list',
        cullMode: 'none'
      },
      depthStencil: {
        format: 'depth24plus',
        depthWriteEnabled: true,
        depthCompare: 'less'
      }
    });

    const grassTuftModule = this.device.createShaderModule({ code: GrassTuftRenderWGSL });
    this.grassTuftRenderPipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: grassTuftModule,
        entryPoint: 'vs_main'
      },
      fragment: {
        module: grassTuftModule,
        entryPoint: 'fs_main',
        targets: [{
          format: this.format,
          blend: {
            color: { operation: 'add', srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
            alpha: { operation: 'add', srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
          }
        }]
      },
      primitive: {
        topology: 'triangle-list',
        cullMode: 'none'
      },
      depthStencil: {
        format: 'depth24plus',
        depthWriteEnabled: true,
        depthCompare: 'less'
      }
    });

    const grassDustModule = this.device.createShaderModule({ code: GrassDustRenderWGSL });
    this.grassDustRenderPipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: grassDustModule,
        entryPoint: 'vs_main'
      },
      fragment: {
        module: grassDustModule,
        entryPoint: 'fs_main',
        targets: [{
          format: this.format,
          blend: {
            color: { operation: 'add', srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
            alpha: { operation: 'add', srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
          }
        }]
      },
      primitive: {
        topology: 'triangle-list',
        cullMode: 'none'
      },
      depthStencil: {
        format: 'depth24plus',
        depthWriteEnabled: false,
        depthCompare: 'less'
      }
    });

    const arabesqueModule = this.device.createShaderModule({ code: ArabesqueRenderWGSL });
    this.arabesqueRenderPipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: arabesqueModule,
        entryPoint: 'vs_main'
      },
      fragment: {
        module: arabesqueModule,
        entryPoint: 'fs_main',
        targets: [{
          format: this.format,
          blend: {
            color: { operation: 'add', srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
            alpha: { operation: 'add', srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
          }
        }]
      },
      primitive: {
        topology: 'triangle-list',
        cullMode: 'none'
      }
    });
  }

  private storageBufferGenerations = new Map<string, number>();
  private glyphGridUploadedGenerations = new Map<string, number>();

  private getStorageBuffer(key: string, size: number): GPUBuffer {
    let buf = this.storageBuffers.get(key);
    if (!buf || buf.size < size) {
      if (buf) buf.destroy();
      buf = this.device.createBuffer({
        size: Math.ceil(size / 256) * 256,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
      });
      this.storageBuffers.set(key, buf);
      this.storageBufferGenerations.set(key, (this.storageBufferGenerations.get(key) || 0) + 1);
    }
    return buf;
  }

  public getMediaElement(key: string): HTMLVideoElement | HTMLAudioElement | null {
    return this.mediaManager.getMediaElement(key);
  }

  public getMediaProgress(key: string): { currentTime: number, duration: number } {
    return this.mediaManager.getMediaProgress(key);
  }

  private manageMediaSource(key: string, source: any): HTMLVideoElement | ImageBitmap | null {
    return this.mediaManager.manageMediaSource(key, source);
  }

  private getEffectiveParam(layer: LayerState, nodeId: string, paramId: string, baseValue: number, _timeSec: number): number {
    let base = baseValue;

    // Timeline Automation & Live Override (Read/Write DAW semantics)
    const timelineVal = useTimelineStore.getState().resolveParamValue(layer.id, nodeId, paramId);
    if (timelineVal !== null) {
      base = timelineVal;
    }

    let midiOverride = SignalDispatcher.getInstance().getMidiOverride(layer.id, nodeId, paramId);
    if (midiOverride === null && paramId.endsWith('_cv')) {
      const bare = paramId === 'scale_x_cv' ? 'scaleX' : (paramId === 'scale_y_cv' ? 'scaleY' : paramId.replace(/_cv$/, ''));
      midiOverride = SignalDispatcher.getInstance().getMidiOverride(layer.id, nodeId, bare);
    }

    if (midiOverride !== null) {
      base = midiOverride;
    } else if (paramId === 'scaleY') {
      const isLinked = layer.linkedScales?.[nodeId] ?? true;
      const effect = layer.effects.find(e => e.id === nodeId);
      if (effect?.type === 'Transform2D' && isLinked) {
        const xOverride = SignalDispatcher.getInstance().getMidiOverride(layer.id, nodeId, 'scaleX');
        if (xOverride !== null) base = xOverride;
      }
    } else if (paramId === 'scale_y_cv') {
      const effect = layer.effects.find(e => e.id === nodeId) as any;
      const isLinked = effect?.linkScale ?? (layer.linkedScales?.[nodeId] ?? true);
      if (effect?.type === 'WaterfallSpectrogram' && isLinked) {
        const xOverride = SignalDispatcher.getInstance().getMidiOverride(layer.id, nodeId, 'scale_x_cv') ??
                          SignalDispatcher.getInstance().getMidiOverride(layer.id, nodeId, 'scaleX');
        if (xOverride !== null) base = xOverride;
      }
    }

    let finalValue = base;

    // Resolve modulation via the signalValues calculated by the SignalDispatcher
    const edges = layer.graph?.edges || [];
    let foundEdge = edges.find(e => e.toNodeId === nodeId && e.toPort === paramId);

    // Special Case: Linked Scales for Transform2D
    if (paramId === 'scaleY' && !foundEdge) {
      const isLinked = layer.linkedScales?.[nodeId] ?? true;
      const effect = layer.effects.find(e => e.id === nodeId);
      if (effect?.type === 'Transform2D' && isLinked) {
        foundEdge = edges.find(e => e.toNodeId === nodeId && e.toPort === 'scaleX');
      }
    }
    // Special Case: Linked Scales for WaterfallSpectrogram
    if (paramId === 'scale_y_cv' && !foundEdge) {
      const effect = layer.effects.find(e => e.id === nodeId) as any;
      const isLinked = effect?.linkScale ?? (layer.linkedScales?.[nodeId] ?? true);
      if (effect?.type === 'WaterfallSpectrogram' && isLinked) {
        foundEdge = edges.find(e => e.toNodeId === nodeId && e.toPort === 'scale_x_cv');
      }
    }

    if (foundEdge) {
      // Look up the pre-calculated signal value from the dispatcher (bypasses store commit interval)
      const inputSignalKey = `${nodeId}.${foundEdge.toPort}`;
      const latestSignals = SignalDispatcher.getInstance().getLatestSignals(layer.id);
      const modVal = latestSignals[inputSignalKey] ?? 0;
      finalValue += modVal;
    }

    return finalValue;
  }

  private isNodeActiveInLayer(layer: LayerState, nodeId: string): boolean {
    if (nodeId === 'source') return layer.source.type !== 'None';
    if (nodeId === '__output__') return true;
    if (layer.effects.some(e => e.id === nodeId)) return true;
    if (layer.modulators && nodeId in layer.modulators) return true;
    return false;
  }

  private sortNodes(layer: LayerState): string[] {
    const nodes = [
      ...(layer.source.type !== 'None' ? ['source'] : []),
      ...layer.effects.map(e => e.id as string),
      ...Object.keys(layer.modulators || {}),
      '__output__'
    ];
    const validNodeSet = new Set(nodes);
    const edges = layer.graph?.edges || [];
    const sorted: string[] = [];
    const visited = new Set<string>();
    const temp = new Set<string>();

    const visit = (id: string) => {
      if (!validNodeSet.has(id)) return;
      if (temp.has(id)) return; // Cycle
      if (visited.has(id)) return;
      temp.add(id);

      edges.filter(e => e.toNodeId === id && validNodeSet.has(e.fromNodeId)).forEach(e => visit(e.fromNodeId));

      temp.delete(id);
      visited.add(id);
      sorted.push(id);
    };

    nodes.forEach(id => visit(id));
    return sorted;
  }

  private resolveTextureKey(nodeId: string, portId?: string, layerId?: string): string {
    const scopedNode = (nodeId === 'source' && layerId) ? `${layerId}.source` : nodeId;
    return portId && portId !== 'video_out' && portId !== 'video_out_0' ? `${scopedNode}.${portId}` : scopedNode;
  }

  private getTextureForNode(nodeId: string, portId?: string, layerId?: string): GPUTexture | null {
    const key = this.resolveTextureKey(nodeId, portId, layerId);
    return this.nodeTextures.get(key) || null;
  }

  private getConnectedInputTexture(layer: LayerState, nodeId: string, portId: string): GPUTexture | null {
    const matches = (layer.graph?.edges || []).filter(
      e => e.toNodeId === nodeId && e.toPort === portId && this.isNodeActiveInLayer(layer, e.fromNodeId)
    );
    const edge = matches.find(e => !e.isAuto) || matches[0];
    if (edge) {
      return this.getTextureForNode(edge.fromNodeId, edge.fromPort, layer.id);
    }
    return null;
  }

  private ensureTexture(nodeId: string, portId?: string, layerId?: string): GPUTexture {
    const key = this.resolveTextureKey(nodeId, portId, layerId);
    const existing = this.nodeTextures.get(key);
    if (!existing || existing.width !== this.canvas.width || existing.height !== this.canvas.height) {
      if (existing && existing !== this.blankTexture) {
        existing.destroy();
      }
      this.nodeTextures.set(key, this.device.createTexture({
        size: [this.canvas.width, this.canvas.height],
        format: this.format,
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST
      }));
    }
    return this.nodeTextures.get(key)!;
  }

  private isScopedKeyActive(
    key: string,
    activeNodeIds: Set<string>,
    activeSourceLayerIds: Set<string>,
    layers: Record<string, LayerState>
  ): boolean {
    if (key === '__dummy__') return true;
    const parts = key.split('.');
    const p0 = parts[0];
    if (p0 in layers) {
      if (parts[1] === 'source') return activeSourceLayerIds.has(p0);
      if (parts.length >= 2 && (parts[1].startsWith('effect_') || parts[1].startsWith('mod_'))) {
        return activeNodeIds.has(parts[1]);
      }
      return true;
    }
    return activeNodeIds.has(p0);
  }

  private pruneInactiveResources(activeNodeIds: Set<string>, layers: Record<string, LayerState>) {
    const activeSourceLayerIds = new Set<string>();
    Object.entries(layers).forEach(([lid, layer]) => {
      if (layer.source.type !== 'None') activeSourceLayerIds.add(lid);
    });

    const isKeyActive = (key: string) =>
      this.isScopedKeyActive(key, activeNodeIds, activeSourceLayerIds, layers);

    // 1. Prune node output textures (including removed effects & cleared layer sources)
    for (const [key, tex] of this.nodeTextures.entries()) {
      if (key === '__dummy__') continue;
      if (!isKeyActive(key)) {
        if (tex !== this.blankTexture) tex.destroy();
        this.nodeTextures.delete(key);
      }
    }

    // 2. Prune per-node / per-layer uniform buffers
    for (const [key, buf] of this.uniformBuffers.entries()) {
      if (!isKeyActive(key)) {
        buf.destroy();
        this.uniformBuffers.delete(key);
      }
    }

    // 3. Prune uploaded image media textures
    for (const key of Object.keys(this.mediaTextures)) {
      const layer = layers[key];
      const keep = layer
        ? (layer.source.type === 'ImageFile' || layer.source.type === 'ImageLoader')
        : activeNodeIds.has(key);
      if (!keep) {
        this.mediaTextures[key]?.destroy();
        delete this.mediaTextures[key];
      }
    }

    // 4. Prune layer-scoped composite buffers & prevFrameFBOs for deleted layers
    for (const [lid, buf] of this.layerCompositeUniformBuffers.entries()) {
      if (!(lid in layers)) {
        buf.destroy();
        this.layerCompositeUniformBuffers.delete(lid);
      }
    }
    for (const lid of Object.keys(this.prevFrameFBOs)) {
      if (!(lid in layers)) {
        this.prevFrameFBOs[lid]?.destroy();
        delete this.prevFrameFBOs[lid];
      }
    }

    // 5. Prune feedback / datamosh / cue / text / blackout per-node caches
    const pruneTexRecord = (rec: Record<string, GPUTexture>) => {
      for (const k of Object.keys(rec)) {
        if (!isKeyActive(k)) {
          rec[k]?.destroy();
          delete rec[k];
        }
      }
    };
    const pruneAnyRecord = (rec: Record<string, any>) => {
      for (const k of Object.keys(rec)) {
        if (!isKeyActive(k)) delete rec[k];
      }
    };

    pruneTexRecord(this.cueTexturesCurrent);
    pruneTexRecord(this.cueTexturesPrev);
    pruneAnyRecord(this.cueLastBitmapCurrent);
    pruneAnyRecord(this.cueLastBitmapPrev);
    pruneTexRecord(this.textCueTextures);
    pruneTexRecord(this.textMakerCurrGlyphTex);
    pruneTexRecord(this.textMakerPrevGlyphTex);
    pruneTexRecord(this.blackoutAtlasTex);
    pruneTexRecord(this.dataMoshHistoryA);
    pruneTexRecord(this.dataMoshHistoryB);
    pruneTexRecord(this.dataMoshPrevInput);
    pruneAnyRecord(this.dataMoshPingPong);
    pruneAnyRecord(this.dataMoshInitialized);
    pruneAnyRecord(this.dataMoshLastKeyframeTime);
    pruneAnyRecord(this.dataMoshLastManualTrig);
    pruneAnyRecord(this.dataMoshLastCVTrig);
    pruneAnyRecord(this.dataMoshLastTime);
    pruneAnyRecord(this.dataMoshBiasAccum);
    pruneTexRecord(this.fpHistoryA);
    pruneTexRecord(this.fpHistoryB);
    pruneTexRecord(this.fpFrozenTex);
    pruneTexRecord(this.rasterSynthWireTex);
    pruneTexRecord(this.badAnalogHistory);
    pruneAnyRecord(this.fpPingPong);
    pruneAnyRecord(this.fpLastClear);
    pruneAnyRecord(this.fpLastClearCV);
    pruneAnyRecord(this.fpWasFrozen);
    pruneAnyRecord(this.fpInitialized);
    pruneAnyRecord(this.rasterSynthResetTime);
    pruneAnyRecord(this.rasterSynthLastResetTrig);
    pruneAnyRecord(this.rasterSynthLastSyncTs);
    pruneAnyRecord(this.tubeYokeDegaussStart);
    pruneAnyRecord(this.tubeYokeLastDegaussTs);
    pruneAnyRecord(this.tubeYokeLastDegaussTrig);
    pruneAnyRecord(this.circuitBendBurstStart);
    pruneAnyRecord(this.circuitBendLastBurstTs);
    pruneAnyRecord(this.circuitBendLastBurstTrig);
    pruneTexRecord(this.geoLoomCellTex);
    pruneTexRecord(this.geoLoomUpLineTex);
    for (const k of Object.keys(this.geoLoomInstanceBufs)) {
      if (!isKeyActive(k)) {
        this.geoLoomInstanceBufs[k].destroy();
        delete this.geoLoomInstanceBufs[k];
      }
    }
    pruneAnyRecord(this.geoLoomSims);
    pruneAnyRecord(this.geoLoomLastTime);
    pruneAnyRecord(this.geoLoomLastSeedTs);
    pruneAnyRecord(this.geoLoomLastClearTs);
    pruneAnyRecord(this.geoLoomLastSeedTrig);
    pruneAnyRecord(this.geoLoomLastClearTrig);
    pruneAnyRecord(this.geoLoomUploadedCount);
    pruneAnyRecord(this.geoLoomLastResetCount);
    pruneAnyRecord(this.geoLoomLastCellVer);
    pruneAnyRecord(this.geoLoomLastColorKey);
    pruneAnyRecord(this.geoLoomStampedCount);
    pruneAnyRecord(this.geometryBus);
    pruneAnyRecord(this.latticeLoomSims);
    pruneAnyRecord(this.latticeLoomLastTime);
    pruneAnyRecord(this.latticeLoomLastStepTs);
    pruneAnyRecord(this.latticeLoomLastClearTs);
    pruneAnyRecord(this.latticeLoomLastStepTrig);
    pruneAnyRecord(this.latticeLoomLastClearTrig);
    pruneAnyRecord(this.hyperFoldLastTime);
    pruneAnyRecord(this.hyperFoldZoomPhase);
    pruneAnyRecord(this.hyperFoldRotPhase);
    pruneAnyRecord(this.hyperFoldPulseEnv);
    pruneAnyRecord(this.hyperFoldLastPulseTs);
    pruneAnyRecord(this.hyperFoldLastResetTs);
    pruneAnyRecord(this.hyperFoldLastPulseTrig);
    pruneAnyRecord(this.hyperFoldLastResetTrig);
    pruneTexRecord(this.pixelEcologyTex);
    pruneAnyRecord(this.pixelEcologySims);
    pruneAnyRecord(this.pixelEcologyLastTexVer);
    pruneAnyRecord(this.pixelEcologyLastTime);
    pruneAnyRecord(this.pixelEcologyLastSeedTs);
    pruneAnyRecord(this.pixelEcologyLastMutateTs);
    pruneAnyRecord(this.pixelEcologyLastClearTs);
    pruneAnyRecord(this.pixelEcologyLastSeedTrig);
    pruneAnyRecord(this.pixelEcologyLastMutateTrig);
    pruneAnyRecord(this.pixelEcologyLastClearTrig);
    pruneTexRecord(this.waveTankTexA);
    pruneTexRecord(this.waveTankTexB);
    pruneAnyRecord(this.waveTankPingPong);
    pruneAnyRecord(this.waveTankInitialized);
    pruneAnyRecord(this.waveTankLastTime);
    pruneAnyRecord(this.waveTankDropEnv);
    pruneAnyRecord(this.waveTankLastDropTs);
    pruneAnyRecord(this.waveTankLastClearTs);
    pruneAnyRecord(this.waveTankLastDropTrig);
    pruneAnyRecord(this.waveTankLastClearTrig);
    pruneTexRecord(this.turingTexA);
    pruneTexRecord(this.turingTexB);
    pruneAnyRecord(this.turingPingPong);
    pruneAnyRecord(this.turingInitialized);
    pruneAnyRecord(this.turingLastTime);
    pruneAnyRecord(this.turingSeedEnv);
    pruneAnyRecord(this.turingLastSeedTs);
    pruneAnyRecord(this.turingLastClearTs);
    pruneAnyRecord(this.turingLastSeedTrig);
    pruneAnyRecord(this.turingLastClearTrig);
    pruneAnyRecord(this.opArtLastTime);
    pruneAnyRecord(this.opArtPhase);
    pruneAnyRecord(this.opArtStepOffset);
    pruneAnyRecord(this.opArtInvertToggle);
    pruneAnyRecord(this.opArtLastStepTs);
    pruneAnyRecord(this.opArtLastInvertTs);
    pruneAnyRecord(this.opArtLastStepTrig);
    pruneAnyRecord(this.opArtLastInvertTrig);
    pruneAnyRecord(this.topoLastTime);
    pruneAnyRecord(this.topoPhase);
    pruneAnyRecord(this.topoSeedOffset);
    pruneAnyRecord(this.topoPulseEnv);
    pruneAnyRecord(this.topoLastReseedTs);
    pruneAnyRecord(this.topoLastPulseTs);
    pruneAnyRecord(this.topoLastReseedTrig);
    pruneAnyRecord(this.topoLastPulseTrig);

    for (const k of this.textMakerRuntime.keys()) {
      if (!isKeyActive(k)) this.textMakerRuntime.delete(k);
    }
    for (const k of this.blackoutWordRuntime.keys()) {
      if (!isKeyActive(k)) this.blackoutWordRuntime.delete(k);
    }

    // 6. Prune analysis buffers for deleted effect nodes (skip while mapped/busy)
    for (const [k, buf] of this.analysisReadbackBuffers.entries()) {
      const nodeKey = k.split('.')[0];
      if (nodeKey !== 'source' && !activeNodeIds.has(nodeKey) && !this.analysisBusy.has(k)) {
        buf.destroy();
        this.analysisReadbackBuffers.delete(k);
        delete this.latestLumaValues[k];
      }
    }
    for (const [k, buf] of this.analysisWeightBuffers.entries()) {
      const nodeKey = k.split('.')[0];
      if (nodeKey !== 'source' && !activeNodeIds.has(nodeKey)) {
        buf.destroy();
        this.analysisWeightBuffers.delete(k);
      }
    }
  }

  private getUniformBuffer(key: string, size: number): GPUBuffer {
    let buf = this.uniformBuffers.get(key);
    if (!buf || buf.size < size) {
      if (buf) buf.destroy();
      buf = this.device.createBuffer({
        size: Math.max(size, 16), // Min 16 bytes for WebGPU alignment
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
      });
      this.uniformBuffers.set(key, buf);
    }
    return buf;
  }

  private renderLoop = () => {
    if (!this.isRunning) return;
    this.render();
    const sched = (this.animationHost && !this.animationHost.closed) ? this.animationHost : window;
    this.animationFrameId = sched.requestAnimationFrame(this.renderLoop);
  }

  private frameCount = 0;
  private shLiveStates = new Map<string, boolean>();
  private patternMirrorStates = new Map<string, { x: boolean, y: boolean }>();
  private lastTriggerVals = new Map<string, number>();

  private accumulatedTimeSec = 0;
  private lastRenderRealTime = performance.now();
  private lastResetSignal = 0;

  private render() {
    const state = useEngineStore.getState();
    const commandEncoder = this.device.createCommandEncoder();

    const now = performance.now();
    const deltaSec = (now - this.lastRenderRealTime) / 1000.0;
    this.lastRenderRealTime = now;

    // Handle Reset
    this.mediaManager.handleReset(state.globalResetSignal, state.layers);
    if (state.globalResetSignal !== this.lastResetSignal) {
      this.lastResetSignal = state.globalResetSignal;
      this.accumulatedTimeSec = 0;
    }

    if (!state.isGlobalPaused) {
      this.accumulatedTimeSec += deltaSec;
      useTimelineStore.getState().tickPlayback(deltaSec);
    }
    this.mediaManager.handlePause(state.isGlobalPaused);

    const timeSec = this.accumulatedTimeSec;
    this.frameCount++;

    // --- SIGNAL ENGINE SYNC ---
    SignalDispatcher.getInstance().execute();

    const tlState = useTimelineStore.getState();
    const effectiveOpacities: Record<string, number> = {};
    for (const [id, layer] of Object.entries(state.layers)) {
      effectiveOpacities[id] = tlState.resolveLayerEffectiveOpacity(id, layer.opacity ?? 1);
    }

    const visibilityPlan = evaluateLayerVisibility(
      state.layers,
      state.layerOrder,
      state.interLayerEdges,
      effectiveOpacities
    );
    const orderedLayers = visibilityPlan.renderLayersBottomToTop;

    // --- RENDER & LOGIC PASS ---
    orderedLayers.forEach(layer => {
      this.simulationPipeline.update(
        layer,
        timeSec,
        this.canvas.width,
        this.canvas.height,
        this.getEffectiveParam.bind(this)
      );
    });

    // Check for canvas resize
    if (this.masterFBO && (this.masterFBO.width !== this.canvas.width || this.masterFBO.height !== this.canvas.height)) {
      this.setupRenderTargets();
    }

    const masterPass = commandEncoder.beginRenderPass({
      colorAttachments: [{ view: this.masterFBO.createView(), clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1.0 }, loadOp: 'clear', storeOp: 'store' }],
    });
    masterPass.end();

    // Render CanvasBackground backdrop behind all layers if present
    for (const layer of orderedLayers) {
      const bgEffect = layer.effects.find(e => e.type === 'CanvasBackground') as CanvasBackgroundEffect | undefined;
      if (bgEffect) {
        this.renderCanvasBackground(layer, bgEffect.id, bgEffect, this.masterFBO, timeSec, commandEncoder);
        break;
      }
    }

    // Cleanup video/audio for nodes (layers or effects) that no longer exist
    const activeNodeIds = new Set<string>();
    Object.entries(state.layers).forEach(([lid, layer]) => {
      activeNodeIds.add(lid);
      layer.effects.forEach(ef => { if (ef.id) activeNodeIds.add(ef.id); });
    });


    this.mediaManager.cleanupInactive(activeNodeIds, state.layers);
    this.pruneInactiveResources(activeNodeIds, state.layers);

    // Ensure VideoFile / VideoURL / AudioFile media elements still initialize and report
    // timeline metadata (duration, currentTime, loop flags) even when their layer is GPU-culled.
    const renderedLayerIds = new Set(orderedLayers.map(l => l.id));
    Object.entries(state.layers).forEach(([lid, layer]) => {
      if (renderedLayerIds.has(lid)) return;
      const isEditingActive = lid === state.activeLayerId;
      if (['VideoFile', 'VideoURL', 'AudioFile'].includes(layer.source.type)) {
        this.manageMediaSource(lid, {
          ...layer.source,
          _layerAudioMuted: layer.audioMuted || !isEditingActive,
          ...(isEditingActive ? {} : { playState: 'pause' }),
        } as any);
      }
      layer.effects.forEach(ef => {
        if (ef.id && ['VideoFile', 'VideoURL', 'AudioFile'].includes(ef.type)) {
          this.manageMediaSource(ef.id, {
            ...ef,
            _layerAudioMuted: layer.audioMuted || !isEditingActive,
            ...(isEditingActive ? {} : { playState: 'pause' }),
          } as any);
        }
      });
    });

    const pendingReadbacks: { buf: GPUBuffer; key: string }[] = [];

    orderedLayers.forEach(layer => {
      const sortedNodeIds = this.sortNodes(layer);

      sortedNodeIds.forEach(nodeId => {
        if (nodeId === '__output__') return;

        if (nodeId === 'source') {
          const target = this.ensureTexture('source', undefined, layer.id);
          const pass = commandEncoder.beginRenderPass({
            colorAttachments: [{ view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }]
          });

          if (layer.source.type === 'ShapeGenerator') {
            const src = layer.source as ShapeGeneratorSource;
            const uniformBuffer = this.getUniformBuffer(`${layer.id}.source.uniforms`, 80);
            const buf = new ArrayBuffer(80);

            const shapeTypeMap: Record<string, number> = { rectangle: 0, ellipse: 1, polygon: 2 };
            const u32 = new Uint32Array(buf);
            u32[0] = shapeTypeMap[src.shapeType] || 0;
            u32[1] = src.strokeMode === 'hollow' ? 1 : 0;

            const f32 = new Float32Array(buf);
            f32[2] = src.strokeThreshold ?? 0.1;
            f32[3] = Math.max(0, Math.min(1, this.getEffectiveParam(layer, 'source', 'morph', src.morph ?? 0, timeSec)));

            const fillR = Math.max(0, Math.min(1, this.getEffectiveParam(layer, 'source', 'fill_r', src.fillColor[0], timeSec)));
            const fillG = Math.max(0, Math.min(1, this.getEffectiveParam(layer, 'source', 'fill_g', src.fillColor[1], timeSec)));
            const fillB = Math.max(0, Math.min(1, this.getEffectiveParam(layer, 'source', 'fill_b', src.fillColor[2], timeSec)));
            const fillA = Math.max(0, Math.min(1, this.getEffectiveParam(layer, 'source', 'fill_a', src.fillColor[3], timeSec)));
            f32.set([fillR, fillG, fillB, fillA], 4); // index 4..7

            f32[8] = this.getEffectiveParam(layer, 'source', 'edgeSoftness', src.edgeSoftness, timeSec);

            const rawSidesSig = this.getEffectiveParam(layer, 'source', 'sides', 0, timeSec);
            const mappedSidesSig = Math.sign(rawSidesSig) * Math.pow(Math.abs(rawSidesSig), 2) * 29;
            f32[9] = Math.max(3, (src.sides ?? 3) + mappedSidesSig);

            f32[10] = this.getEffectiveParam(layer, 'source', 'roundness', src.roundness ?? 0, timeSec);
            f32[11] = this.getEffectiveParam(layer, 'source', 'convexity', src.convexity ?? 0, timeSec);

            const rotModVal = this.getEffectiveParam(layer, 'source', 'rotation', 0, timeSec);
            f32[12] = (src.rotation ?? 0) + rotModVal * 360.0;

            f32[13] = this.getEffectiveParam(layer, 'source', 'strokeWidth', src.strokeWidth ?? 0, timeSec);
            f32[14] = this.canvas.width / this.canvas.height;
            f32[15] = this.getEffectiveParam(layer, 'source', 'scale', src.scale ?? 1, timeSec);

            f32[16] = this.getEffectiveParam(layer, 'source', 'x', src.x ?? 0, timeSec);
            f32[17] = this.getEffectiveParam(layer, 'source', 'y', src.y ?? 0, timeSec);

            this.device.queue.writeBuffer(uniformBuffer, 0, buf);
            const bindGroup = this.device.createBindGroup({ layout: this.shapePipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uniformBuffer } }] });
            pass.setPipeline(this.shapePipeline); pass.setBindGroup(0, bindGroup); pass.draw(3);
          } else if (layer.source.type === 'NoiseSource') {
            pass.end(); // We close the generic pass and let renderNoiseSource handle its own pass
            this.renderNoiseSource(layer, 'source', target, timeSec, commandEncoder);
            return; // We skip the rest of the source block
          } else if (layer.source.type === 'ColorNoise') {
            pass.end();
            this.renderColorNoise(layer, 'source', target, timeSec, commandEncoder);
            return;
          } else if (layer.source.type === 'TextCue') {
            pass.end();
            this.renderTextCueSource(layer, 'source', target, commandEncoder);
            return;
          } else if (layer.source.type === 'ImageCue') {
            pass.end();
            this.renderImageCueSource(layer, 'source', target, timeSec, commandEncoder);
            return;
          } else {
            const media = this.manageMediaSource(layer.id, { ...layer.source, _layerAudioMuted: layer.audioMuted });
            if (media) {
              const width = (media as any).videoWidth || (media as any).width || 0;
              const height = (media as any).videoHeight || (media as any).height || 0;
              if (width > 0 && height > 0) {
                const uniformBuffer = this.getUniformBuffer(`${layer.id}.source.media_uniforms`, 16);
                const fitMap: Record<string, number> = { cover: 0, contain: 1, fill: 2 };
                const isMirrored = Boolean((layer.source as any).mirror);
                const f32 = new Float32Array([fitMap[(layer.source as any).objectFit] ?? 0, width / height, this.canvas.width / this.canvas.height, isMirrored ? 1 : 0]);
                this.device.queue.writeBuffer(uniformBuffer, 0, f32);

                if (media instanceof HTMLVideoElement && media.readyState >= 2) {
                  try {
                    const videoTex = this.device.importExternalTexture({ source: media });
                    const bindGroup = this.device.createBindGroup({ layout: this.videoPipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uniformBuffer } }, { binding: 1, resource: videoTex }, { binding: 2, resource: this.sampler }] });
                    pass.setPipeline(this.videoPipeline); pass.setBindGroup(0, bindGroup); pass.draw(3);
                  } catch (e) { }
                } else if (!(media instanceof HTMLVideoElement)) {
                  let mediaTex = this.mediaTextures[layer.id];
                  if (!mediaTex || mediaTex.width !== width || mediaTex.height !== height) {
                    if (mediaTex) mediaTex.destroy();
                    mediaTex = this.device.createTexture({ size: [width, height, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
                    this.mediaTextures[layer.id] = mediaTex;
                  }
                  this.device.queue.copyExternalImageToTexture({ source: media as any }, { texture: mediaTex }, [width, height]);
                  const bindGroup = this.device.createBindGroup({ layout: this.mediaPipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uniformBuffer } }, { binding: 1, resource: mediaTex.createView() }, { binding: 2, resource: this.sampler }] });
                  pass.setPipeline(this.mediaPipeline); pass.setBindGroup(0, bindGroup); pass.draw(3);
                }
              }
            }
          }
          pass.end();
        } else {
          const effect = layer.effects.find(e => e.id === nodeId);
          if (!effect) return;

          // Category A: Generators (Sources or Visualizers that don't REQUIRE an input texture)
          if (['ShapeGenerator', 'VideoFile', 'VideoURL', 'WebcamCapture', 'ImageFile', 'ImageLoader', 'NoiseSource', 'ColorNoise', 'ImageCue', 'TextCue', 'TextMaker', 'BlackoutPoetry', 'SpectralSplitter', 'Oscilloscope', 'WaterfallSpectrogram', 'SpokenWordVisualizer', 'ParticleCloud', 'GrassField', 'Arabesque', 'RasterSynth', 'TubeYoke', 'GeoLoom', 'LatticeLoom', 'HyperFold', 'PixelEcology', 'WaveTank', 'TuringLab', 'OpArtEngine', 'TopoStream'].includes(effect.type)) {
            const genTarget = this.ensureTexture(nodeId, 'video_out');
            if (effect.type === 'GeoLoom') {
              this.renderGeoLoom(layer, nodeId, effect as GeoLoomEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'LatticeLoom') {
              this.renderLatticeLoom(layer, nodeId, effect as LatticeLoomEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'HyperFold') {
              this.renderHyperFold(layer, nodeId, effect as HyperFoldEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'PixelEcology') {
              this.renderPixelEcology(layer, nodeId, effect as PixelEcologyEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'WaveTank') {
              this.renderWaveTank(layer, nodeId, effect as WaveTankEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'TuringLab') {
              this.renderTuringLab(layer, nodeId, effect as TuringLabEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'OpArtEngine') {
              this.renderOpArtEngine(layer, nodeId, effect as OpArtEngineEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'TopoStream') {
              this.renderTopoStream(layer, nodeId, effect as TopoStreamEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'RasterSynth') {
              this.renderRasterSynth(layer, nodeId, effect as RasterSynthEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'TubeYoke') {
              this.renderTubeYoke(layer, nodeId, effect as TubeYokeEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'TextCue') {
              this.renderTextCueSource(layer, nodeId, genTarget, commandEncoder);
              return;
            } else if (effect.type === 'TextMaker') {
              this.renderTextMaker(layer, nodeId, effect as TextMakerEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'BlackoutPoetry') {
              this.renderBlackoutPoetry(layer, nodeId, effect as BlackoutPoetryEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'ImageCue') {
              this.renderImageCueSource(layer, nodeId, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'ShapeGenerator') {
              this.renderShapeSource(layer, nodeId, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'ParticleCloud') {
              this.renderParticleCloud(layer, nodeId, effect as ParticleCloudEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'GrassField') {
              this.renderGrassField(layer, nodeId, effect as GrassFieldEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'Arabesque') {
              this.renderArabesque(layer, nodeId, effect as ArabesqueEffect, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'SpokenWordVisualizer') {
              this.renderSpokenWordVisualizer(layer, nodeId, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'NoiseSource') {
              this.renderNoiseSource(layer, nodeId, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'ColorNoise') {
              this.renderColorNoise(layer, nodeId, genTarget, timeSec, commandEncoder);
              return;
            } else if (effect.type === 'SpectralSplitter' || effect.type === 'Oscilloscope' || effect.type === 'WaterfallSpectrogram') {
              // Fall through to the specialized render blocks below
            } else {
              this.renderVideoEffect(layer, nodeId, effect as any, genTarget, commandEncoder);
              return;
            }
          }

          const incomingEdges = (layer.graph?.edges || []).filter(e =>
            e.toNodeId === nodeId &&
            (e.signalType === 'video' || e.toPort === 'sig_in') &&
            this.isNodeActiveInLayer(layer, e.fromNodeId)
          );
          const pickEdge = (pred: (e: GraphEdge) => boolean) =>
            incomingEdges.find(e => !e.isAuto && pred(e)) || incomingEdges.find(pred);
          const primaryEdge = pickEdge(e => e.toPort === 'video_in' || e.toPort === 'sig_in')
            || pickEdge(e => e.toPort !== 'map_in' && e.toPort !== 'uv_distort_in')
            || incomingEdges.find(e => !e.isAuto)
            || incomingEdges[0];
          let inputTex = primaryEdge
            ? this.getTextureForNode(primaryEdge.fromNodeId, primaryEdge.fromPort, layer.id)
            : this.nodeTextures.get('__dummy__');

          // Fallback to dummy if still null for any reason
          if (!inputTex) inputTex = this.nodeTextures.get('__dummy__')!;

          // Only skip if we are NOT an audio visualizer AND we have no valid input (redundant now but safe)
          if (!inputTex && effect.type !== 'SpectralSplitter' && effect.type !== 'Oscilloscope' && effect.type !== 'WaterfallSpectrogram') return;

          const tex = inputTex!; // Local non-null reference for TS safety

          const targetPort = effect.type === 'TriggeredGate' ? 'sig_out' : 'video_out';
          const target = this.ensureTexture(nodeId, targetPort);
          let pipeline: GPURenderPipeline | null = null;
          let entries: GPUBindGroupEntry[] = [];

          if (effect.type === 'ColorRGB') {
            pipeline = this.colorRGBPipeline;
            const ef = effect as ColorRGBEffect;

            const hasV = incomingEdges.some(e => e.toPort === 'video_in');
            const hasR = incomingEdges.some(e => e.toPort === 'r_in');
            const hasG = incomingEdges.some(e => e.toPort === 'g_in');
            const hasB = incomingEdges.some(e => e.toPort === 'b_in');
            const hasAnyInput = hasV || hasR || hasG || hasB;

            const mapVal = (v: number, mode: string) => hasAnyInput ? (mode === 'mult' ? v * 2.0 : (v - 0.5) * 2.0) : v;

            const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 64);
            const buf = new ArrayBuffer(64);
            const f32 = new Float32Array(buf);
            const u32 = new Uint32Array(buf);

            f32[0] = this.getEffectiveParam(layer, ef.id, 'r_cv', mapVal(ef.r, ef.rMode), timeSec);
            f32[1] = this.getEffectiveParam(layer, ef.id, 'g_cv', mapVal(ef.g, ef.gMode), timeSec);
            f32[2] = this.getEffectiveParam(layer, ef.id, 'b_cv', mapVal(ef.b, ef.bMode), timeSec);

            u32[3] = hasV ? 1 : 0;
            u32[4] = hasR ? 1 : 0;
            u32[5] = hasG ? 1 : 0;
            u32[6] = hasB ? 1 : 0;

            u32[7] = ef.rMode === 'mult' ? 1 : 0;
            u32[8] = ef.gMode === 'mult' ? 1 : 0;
            u32[9] = ef.bMode === 'mult' ? 1 : 0;

            u32[10] = ef.rInputMode === 'luma' ? 1 : 0;
            u32[11] = ef.gInputMode === 'luma' ? 1 : 0;
            u32[12] = ef.bInputMode === 'luma' ? 1 : 0;

            this.device.queue.writeBuffer(uniformBuffer, 0, buf);

            const rIn = this.getConnectedInputTexture(layer, nodeId, 'r_in')?.createView() ?? inputTex.createView();
            const gIn = this.getConnectedInputTexture(layer, nodeId, 'g_in')?.createView() ?? inputTex.createView();
            const bIn = this.getConnectedInputTexture(layer, nodeId, 'b_in')?.createView() ?? inputTex.createView();

            entries = [
              { binding: 0, resource: { buffer: uniformBuffer } },
              { binding: 1, resource: tex.createView() },
              { binding: 2, resource: this.sampler },
              { binding: 3, resource: rIn },
              { binding: 4, resource: gIn },
              { binding: 5, resource: bIn },
            ];

            const rTex = this.ensureTexture(nodeId, 'r_out');
            const gTex = this.ensureTexture(nodeId, 'g_out');
            const bTex = this.ensureTexture(nodeId, 'b_out');

            const pass = commandEncoder.beginRenderPass({
              colorAttachments: [
                { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                { view: rTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                { view: gTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                { view: bTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
              ]
            });
            const layout = this.effectLayouts.get(effect.type) || pipeline.getBindGroupLayout(0);
            const bg = this.device.createBindGroup({ layout, entries });
            pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
          } else if (effect.type === 'Oscilloscope') {
            pipeline = this.oscilloscopePipeline;
            const ef = effect as OscilloscopeEffect;

            // 1. Find connected bus (same logic as ModuleNode)
            const edge = layer?.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
            let busId = 'master';
            if (edge) {
              const sourceEffect = layer?.effects.find(e => e.id === edge.fromNodeId);
              if (sourceEffect?.type === 'AudioSource') {
                busId = (sourceEffect as any).busId || 'master';
              } else if (edge.fromNodeId === 'source' || sourceEffect?.type === 'VideoFile' || sourceEffect?.type === 'VideoURL' || sourceEffect?.type === 'AudioFile' || sourceEffect?.type === 'AudioInput' || sourceEffect?.type === 'SystemAudio' || sourceEffect?.type === 'AudioTransformer' || sourceEffect?.type === 'AudioToCV') {
                const baseId = edge.fromNodeId === 'source' ? layer.id : edge.fromNodeId;
                busId = (edge.fromPort === 'ch1_out' || edge.fromPort === 'ch2_out') ? `${baseId}__${edge.fromPort}` : baseId;
              }
            }

            const busData = AudioEngine.getInstance().getBusData(busId);
            const waveform = busData ? busData.waveform : new Float32Array(2048);

            // 2. Upload waveform to storage buffer
            const storageBuffer = this.getStorageBuffer(`${nodeId}.waveform`, waveform.byteLength);
            this.device.queue.writeBuffer(storageBuffer, 0, waveform as any);

            // 3. Upload uniforms & palette
            const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
            const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 256);
            const f32 = new Float32Array(64);
            f32[0] = this.getEffectiveParam(layer, ef.id, 'triggerLevel', ef.triggerLevel, timeSec);
            f32[1] = this.getEffectiveParam(layer, ef.id, 'timeScale', ef.timeScale, timeSec);
            f32[2] = this.canvas.width / this.canvas.height;
            f32[3] = ef.isFrozen ? 1.0 : 0.0;
            f32[4] = (ef.showScaffold ?? false) ? 1.0 : 0.0;
            f32[5] = ef.colorMode === 'span' ? 1.0 : (ef.colorMode === 'frequency' ? 2.0 : 0.0);
            f32[6] = this.getEffectiveParam(layer, ef.id, 'gain_cv', ef.gain ?? 2.0, timeSec);
            f32[7] = pal ? 1.0 : 0.0;
            f32[8] = pal ? pal.count : 0.0;
            f32[9] = pal ? pal.interpolation : 0.0;
            f32[10] = 0;
            f32[11] = 0;

            const tc = ef.traceColor || [0.0, 1.0, 0.25, 1.0];
            f32[12] = tc[0];
            f32[13] = tc[1];
            f32[14] = tc[2];
            f32[15] = tc[3] ?? 1.0;

            if (pal) {
              for (let i = 0; i < 8; i++) {
                f32[16 + i * 4 + 0] = pal.colors[i][0];
                f32[16 + i * 4 + 1] = pal.colors[i][1];
                f32[16 + i * 4 + 2] = pal.colors[i][2];
                f32[16 + i * 4 + 3] = pal.colors[i][3];
              }
              for (let i = 0; i < 8; i++) {
                f32[48 + i] = pal.positions[i];
              }
            }

            this.device.queue.writeBuffer(uniformBuffer, 0, f32);

            entries = [
              { binding: 0, resource: { buffer: uniformBuffer } },
              { binding: 1, resource: { buffer: storageBuffer } }
            ];

            const pass = commandEncoder.beginRenderPass({
              colorAttachments: [{ view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }]
            });
            const layout = this.effectLayouts.get(effect.type) || pipeline.getBindGroupLayout(0);
            const bg = this.device.createBindGroup({ layout, entries });
            pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
            pipeline = null; // Prevent redundant common pass
          } else if (effect.type === 'SpectralSplitter') {
            pipeline = this.spectralSplitterPipeline;
            const ef = effect as SpectralSplitterEffect;
            const edge = layer?.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
            let busId = ef.busId || 'master';

            if (edge) {
              const sourceEffect = layer?.effects.find(e => e.id === edge.fromNodeId);
              if (sourceEffect?.type === 'AudioSource') busId = (sourceEffect as any).busId;
              else if (edge.fromNodeId === 'source' || sourceEffect?.type === 'VideoFile' || sourceEffect?.type === 'VideoURL' || sourceEffect?.type === 'AudioFile' || sourceEffect?.type === 'AudioInput' || sourceEffect?.type === 'SystemAudio' || sourceEffect?.type === 'AudioTransformer' || sourceEffect?.type === 'AudioToCV') {
                const baseId = edge.fromNodeId === 'source' ? layer.id : edge.fromNodeId;
                busId = (edge.fromPort === 'ch1_out' || edge.fromPort === 'ch2_out') ? `${baseId}__${edge.fromPort}` : baseId;
              }
            }

            let busData = AudioEngine.getInstance().getBusData(busId);
            // Fallback to manual bus selection if patched bus is not found
            if (!busData) {
              busData = AudioEngine.getInstance().getBusData(ef.busId || 'master');
            }

            const fft = busData ? busData.fft : new Float32Array(1024);

            const storageBuffer = this.getStorageBuffer(`${nodeId}.fft`, fft.byteLength);
            this.device.queue.writeBuffer(storageBuffer, 0, fft as any);

            const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
            const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 256);
            const f32 = new Float32Array(64);
            f32[0] = this.getEffectiveParam(layer, ef.id, 'sensitivity', ef.sensitivity, timeSec);
            f32[1] = this.getEffectiveParam(layer, ef.id, 'smoothing', ef.smoothing, timeSec);
            f32[2] = this.canvas.width / this.canvas.height;
            f32[3] = timeSec;

            // bands_1 (vec4)
            f32[4] = busData?.bands?.low ?? 0;
            f32[5] = busData?.bands?.lowMid ?? 0;
            f32[6] = busData?.bands?.midGranular ?? 0;
            f32[7] = busData?.bands?.highMid ?? 0;

            // bands_2 (vec4)
            f32[8] = busData?.bands?.highGranular ?? 0;
            f32[9] = 0;
            f32[10] = 0;
            f32[11] = 0;

            // flags & settings
            f32[12] = (ef.showScaffold ?? false) ? 1.0 : 0.0;
            f32[13] = ef.colorMode === 'amplitude' ? 1.0 : 0.0;
            f32[14] = this.getEffectiveParam(layer, ef.id, 'gain_cv', ef.gain ?? 2.0, timeSec);
            f32[15] = pal ? 1.0 : 0.0;

            f32[16] = pal ? pal.count : 0.0;
            f32[17] = pal ? pal.interpolation : 0.0;
            f32[18] = 0;
            f32[19] = 0;

            const bc = ef.barColor || [0.1, 0.7, 0.8, 1.0];
            f32[20] = bc[0];
            f32[21] = bc[1];
            f32[22] = bc[2];
            f32[23] = bc[3] ?? 1.0;

            if (pal) {
              for (let i = 0; i < 8; i++) {
                f32[24 + i * 4 + 0] = pal.colors[i][0];
                f32[24 + i * 4 + 1] = pal.colors[i][1];
                f32[24 + i * 4 + 2] = pal.colors[i][2];
                f32[24 + i * 4 + 3] = pal.colors[i][3];
              }
              for (let i = 0; i < 8; i++) {
                f32[56 + i] = pal.positions[i];
              }
            }

            this.device.queue.writeBuffer(uniformBuffer, 0, f32);

            entries = [
              { binding: 0, resource: { buffer: uniformBuffer } },
              { binding: 1, resource: { buffer: storageBuffer } }
            ];

            const pass = commandEncoder.beginRenderPass({
              colorAttachments: [{ view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }]
            });
            const layout = this.effectLayouts.get(effect.type) || pipeline.getBindGroupLayout(0);
            const bg = this.device.createBindGroup({ layout, entries });
            pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
            pipeline = null;
          } else if (effect.type === 'WaterfallSpectrogram') {
            pipeline = this.waterfallPipeline;
            const ef = effect as WaterfallSpectrogramEffect;
            const edge = layer?.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
            let busId = ef.busId || 'master';

            if (edge) {
              const sourceEffect = layer?.effects.find(e => e.id === edge.fromNodeId);
              if (sourceEffect?.type === 'AudioSource') busId = (sourceEffect as any).busId;
              else if (edge.fromNodeId === 'source' || sourceEffect?.type === 'VideoFile' || sourceEffect?.type === 'VideoURL' || sourceEffect?.type === 'AudioFile' || sourceEffect?.type === 'AudioInput' || sourceEffect?.type === 'SystemAudio' || sourceEffect?.type === 'AudioTransformer' || sourceEffect?.type === 'AudioToCV') {
                const baseId = edge.fromNodeId === 'source' ? layer.id : edge.fromNodeId;
                busId = (edge.fromPort === 'ch1_out' || edge.fromPort === 'ch2_out') ? `${baseId}__${edge.fromPort}` : baseId;
              }
            }

            let busData = AudioEngine.getInstance().getBusData(busId);
            if (!busData) {
              busData = AudioEngine.getInstance().getBusData(ef.busId || 'master');
            }

            const speed = Math.max(0.05, this.getEffectiveParam(layer, ef.id, 'speed_cv', ef.speed ?? 1.0, timeSec));

            // Ensure history texture (256x128 rgba8unorm ring buffer)
            let hist = this.waterfallHistory.get(nodeId);
            if (!hist) {
              const tex = this.device.createTexture({
                size: { width: 256, height: 128 },
                format: 'rgba8unorm',
                usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
              });
              hist = { texture: tex, head: 0, stepAccumulator: 0 };
              this.waterfallHistory.set(nodeId, hist);
            }

            hist.stepAccumulator = (hist.stepAccumulator ?? 0) + speed;
            const steps = Math.min(8, Math.floor(hist.stepAccumulator));
            hist.stepAccumulator -= steps;

            if (steps > 0) {
              // Write latest FFT slice to ring buffer
              const fft = busData ? busData.fft : null;
              const rowData = new Uint8Array(256 * 4);
              if (fft && fft.length > 0) {
                const sampleRate = AudioEngine.getInstance().getSampleRate();
                const nyquist = sampleRate / 2;
                const minFreq = 30; // 30 Hz (sub bass)
                const maxFreq = 16000; // 16 kHz (sparkle / highs)
                for (let i = 0; i < 256; i++) {
                  const t = i / 255;
                  const targetFreq = minFreq * Math.pow(maxFreq / minFreq, t);
                  const fftIdx = Math.max(0, Math.min(fft.length - 1, Math.floor((targetFreq / nyquist) * fft.length)));
                  const db = fft[fftIdx] ?? -100;
                  const norm = Math.max(0, Math.min(1, (db + 75) / 75));
                  const b = Math.round(norm * 255);
                  rowData[i * 4 + 0] = b;
                  rowData[i * 4 + 1] = b;
                  rowData[i * 4 + 2] = b;
                  rowData[i * 4 + 3] = 255;
                }
              }
              for (let s = 0; s < steps; s++) {
                this.device.queue.writeTexture(
                  { texture: hist.texture, origin: { x: 0, y: hist.head, z: 0 } },
                  rowData,
                  { bytesPerRow: 256 * 4 },
                  { width: 256, height: 1 }
                );
                hist.head = (hist.head + 1) % 128;
              }
            }

            const currentHeadNorm = (hist.head + hist.stepAccumulator) / 128.0;

            const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
            const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 256);
            const f32 = new Float32Array(64);
            f32[0] = this.getEffectiveParam(layer, ef.id, 'tilt_cv', ef.tilt ?? 0.5, timeSec);
            f32[1] = this.getEffectiveParam(layer, ef.id, 'gain_cv', ef.gain ?? 2.0, timeSec);
            f32[2] = speed;
            f32[3] = currentHeadNorm;

            // colorMode: 0 = topographic, 1 = decay, 2 = transient, 3 = frequency
            const cmMap = { topographic: 0, decay: 1, transient: 2, frequency: 3 };
            f32[4] = cmMap[ef.colorMode || 'topographic'] ?? 0;
            f32[5] = ef.flowDirection === 'back-to-front' ? 1.0 : 0.0;
            f32[6] = ef.renderStyle === 'lines' ? 1.0 : 0.0;
            f32[7] = (ef.showScaffold ?? false) ? 1.0 : 0.0;

            f32[8] = this.canvas.width / this.canvas.height;
            f32[9] = timeSec;
            f32[10] = pal ? 1.0 : 0.0;
            f32[11] = pal ? pal.count : 0.0;

            f32[12] = pal ? pal.interpolation : 0.0;
            f32[13] = Math.max(0.05, this.getEffectiveParam(layer, ef.id, 'scale_x_cv', ef.scaleX ?? 1.0, timeSec));
            f32[14] = Math.max(0.05, this.getEffectiveParam(layer, ef.id, 'scale_y_cv', ef.scaleY ?? 1.0, timeSec));
            f32[15] = 0;

            const lc = ef.lineColor || [0.0, 1.0, 0.4, 1.0];
            f32[16] = lc[0];
            f32[17] = lc[1];
            f32[18] = lc[2];
            f32[19] = lc[3] ?? 1.0;

            if (pal) {
              for (let i = 0; i < 8; i++) {
                f32[20 + i * 4 + 0] = pal.colors[i][0];
                f32[20 + i * 4 + 1] = pal.colors[i][1];
                f32[20 + i * 4 + 2] = pal.colors[i][2];
                f32[20 + i * 4 + 3] = pal.colors[i][3];
              }
              for (let i = 0; i < 8; i++) {
                f32[52 + i] = pal.positions[i];
              }
            }

            this.device.queue.writeBuffer(uniformBuffer, 0, f32);

            entries = [
              { binding: 0, resource: { buffer: uniformBuffer } },
              { binding: 1, resource: hist.texture.createView() },
              { binding: 2, resource: this.repeatSampler }
            ];

            const pass = commandEncoder.beginRenderPass({
              colorAttachments: [{ view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }]
            });
            const layout = this.effectLayouts.get(effect.type) || pipeline.getBindGroupLayout(0);
            const bg = this.device.createBindGroup({ layout, entries });
            pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
            pipeline = null;
          } else if (effect.type === 'LumaSplitter') {
            pipeline = this.lumaSplitPipeline;
            const ef = effect as LumaSplitterEffect;
            const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 16);
            this.device.queue.writeBuffer(uniformBuffer, 0, new Float32Array([
              this.getEffectiveParam(layer, ef.id, 'threshold1', ef.threshold1, timeSec),
              this.getEffectiveParam(layer, ef.id, 'threshold2', ef.threshold2, timeSec),
              this.getEffectiveParam(layer, ef.id, 'softness', ef.softness, timeSec),
              0
            ]));
            entries = [{ binding: 0, resource: { buffer: uniformBuffer } }, { binding: 1, resource: tex.createView() }, { binding: 2, resource: this.sampler }];

            const lowTex = this.ensureTexture(nodeId, 'low_out'); const midTex = this.ensureTexture(nodeId, 'mid_out'); const highTex = this.ensureTexture(nodeId, 'high_out');
            const pass = commandEncoder.beginRenderPass({
              colorAttachments: [
                { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                { view: lowTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                { view: midTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                { view: highTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
              ]
            });
            const layout = this.effectLayouts.get(effect.type) || pipeline.getBindGroupLayout(0);
            const bg = this.device.createBindGroup({ layout, entries });
                        pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
            pipeline = null;
          } else if (effect.type === 'LumaBands') {
              pipeline = this.lumaBandsPipeline;
              const ef = effect as LumaBandsEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 208);
              const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');

              const f32 = new Float32Array(52);
              const bandCount = Math.max(2, Math.min(8, ef.bands ? ef.bands.length : 2));
              const smoothing = Math.max(0, Math.min(1, this.getEffectiveParam(layer, ef.id, 'smooth_cv', ef.spatialSmoothing ?? 0.35, timeSec)));
              const feather = Math.max(0, Math.min(1, ef.feather ?? 0.0));
              const threshCV = this.getEffectiveParam(layer, ef.id, 'threshold_cv', 0, timeSec);
              const aspect = target.width / Math.max(1, target.height);

              // params0: [bandCount, spatialSmoothing, feather, thresholdCV]
              f32[0] = bandCount;
              f32[1] = smoothing;
              f32[2] = feather;
              f32[3] = threshCV;

              // params1: [outlineEnabled, outlineWidth, outlineOpacity, aspect]
              const baseWidth = ef.outlineWidth ?? 2.0;
              const outlineWidth = Math.max(0.0, Math.min(8.0, this.getEffectiveParam(layer, ef.id, 'width_cv', baseWidth, timeSec)));
              f32[4] = ef.outlineEnabled !== false ? 1.0 : 0.0;
              f32[5] = outlineWidth;
              f32[6] = ef.outlineOpacity ?? 1.0;
              f32[7] = aspect;

              // outlineColor: rgba
              const outCol = ef.outlineColor ?? [0, 0, 0, 1];
              f32[8] = outCol[0];
              f32[9] = outCol[1];
              f32[10] = outCol[2];
              f32[11] = outCol[3] ?? 1.0;

              // thresholds0 (bands 0..3) & thresholds1 (bands 4..7)
              for (let i = 0; i < 8; i++) {
                let t = 1.0;
                if (ef.bands && i < ef.bands.length) {
                  t = (ef.bands[i].threshold ?? 255) / 255.0;
                }
                const offset = (i < 4) ? (12 + i) : (16 + (i - 4));
                f32[offset] = Math.max(0, Math.min(1, t));
              }

              // band colors 0..7
              for (let i = 0; i < 8; i++) {
                let c = DEFAULT_LUMA_PALETTE[i];
                if (pal && ef.usePaletteIn !== false && pal.colors.length > 0) {
                  const pc = pal.colors[i % pal.colors.length];
                  c = [pc[0], pc[1], pc[2], pc[3] ?? 1.0];
                } else if (ef.bands && i < ef.bands.length && ef.bands[i].color) {
                  c = ef.bands[i].color;
                }
                const base = 20 + i * 4;
                f32[base] = c[0];
                f32[base + 1] = c[1];
                f32[base + 2] = c[2];
                f32[base + 3] = c[3] ?? 1.0;
              }

              this.device.queue.writeBuffer(uniformBuffer, 0, f32);
              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: tex.createView() },
                { binding: 2, resource: this.sampler }
              ];

              const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
              const matteTex = this.ensureTexture(nodeId, 'matte_out');
              const pass = commandEncoder.beginRenderPass({
                colorAttachments: [
                  { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                  { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' }
                ]
              });
              const layout = this.effectLayouts.get(effect.type) || pipeline.getBindGroupLayout(0);
              const bg = this.device.createBindGroup({ layout, entries });
              pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
            pipeline = null;
          } else if (effect.type === 'GlyphMap') {
              pipeline = this.glyphMapPipeline;
              const ef = effect as GlyphMapEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 384);

              // 1. Upstream bands detection (via video_in OR bands_in)
              let upstreamBandEffect: any = null;
              const videoInEdge = layer?.graph?.edges?.find(e => e.toNodeId === nodeId && e.toPort === 'video_in');
              if (videoInEdge) {
                const fe = layer.effects.find(e => e.id === videoInEdge.fromNodeId);
                if (fe && (fe.type === 'LumaBands' || fe.type === 'ChromaBands')) {
                  upstreamBandEffect = fe;
                }
              }
              const bandsEdge = layer?.graph?.edges?.find(e => e.toNodeId === nodeId && e.toPort === 'bands_in');
              if (bandsEdge) {
                const fe = layer.effects.find(e => e.id === bandsEdge.fromNodeId);
                if (fe) upstreamBandEffect = fe;
              }

              const hasBandsIn = !!upstreamBandEffect;
              let bandsInTex = this.blankTexture;
              if (upstreamBandEffect) {
                bandsInTex = this.nodeTextures.get(`${upstreamBandEffect.id}.matte_out`) || this.blankTexture;
              }

              // Connect to palette_in if wired
              const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');

              // 2. Text Source detection (TextCue via text_in or layer source)
              const textEdge = layer?.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'text_in');
              let textCueSrc: TextCueSource | null = null;
              let poetrySeqSrc: PoetrySequencerEffect | null = null;
              if (textEdge) {
                if (textEdge.fromNodeId === 'source' && layer.source.type === 'TextCue') {
                  textCueSrc = layer.source as TextCueSource;
                } else {
                  const fe = layer.effects.find(e => e.id === textEdge.fromNodeId);
                  if (fe && fe.type === 'TextCue') textCueSrc = fe as unknown as TextCueSource;
                  else if (fe && fe.type === 'PoetrySequencer') poetrySeqSrc = fe as PoetrySequencerEffect;
                }
              } else if (layer.source.type === 'TextCue') {
                textCueSrc = layer.source as TextCueSource;
              }

              const poetryRt = poetrySeqSrc
                ? SignalDispatcher.getInstance().getPoetrySequencerRuntime(layer.id, poetrySeqSrc.id)
                : null;

              // Extract 8 layer strings:
              const layerStrings: string[] = [];
              const templatePack = GLYPH_TEMPLATE_PACKS[ef.templatePack ?? 'density'] || GLYPH_TEMPLATE_PACKS.density;

              for (let i = 0; i < 8; i++) {
                let s = '';
                // 1. Text Bank or Poetry Sequencer input (takes precedence when connected, unless user explicitly selected manual)
                if (poetrySeqSrc && ef.sourceMode !== 'manual') {
                  if (poetryRt && poetryRt.tokens.length > 0) {
                    const tokIdx = (poetryRt.currentStepIndex + i) % poetryRt.tokens.length;
                    s = poetryRt.tokens[tokIdx]?.text || poetryRt.currentText || '';
                  } else {
                    s = poetrySeqSrc.currentText || '';
                  }
                } else if (textCueSrc && ef.sourceMode !== 'manual') {
                  const b = textCueSrc.banks?.[textCueSrc.activeBankIndex ?? 0];
                  s = b?.cards?.[i]?.text || '';
                }

                // 2. If no text bank string, check per-layer custom string override
                if (!s) {
                  const custom = ef.bands?.[i]?.glyphText;
                  if (custom !== undefined && custom !== null && custom.length > 0) {
                    s = custom;
                  } else {
                    // 3. Fall back to active template pack character
                    s = templatePack[i % templatePack.length] || ' ';
                  }
                }
                if (!s) s = ' ';
                layerStrings.push(s);
              }

              // 3. Style detection (TextMaker via style_in)
              const styleEdge = layer?.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'style_in');
              let textMakerSrc: TextMakerEffect | null = null;
              if (styleEdge) {
                const fe = layer.effects.find(e => e.id === styleEdge.fromNodeId);
                if (fe && fe.type === 'TextMaker') textMakerSrc = fe as TextMakerEffect;
              }

              const activeFont = textMakerSrc ? textMakerSrc.fontFamily : (ef.fontFamily || 'VT323');
              const activeWeight = ef.fontWeight || 'normal';
              const textRgba = textMakerSrc?.textColor ? `rgba(${Math.round(textMakerSrc.textColor[0]*255)},${Math.round(textMakerSrc.textColor[1]*255)},${Math.round(textMakerSrc.textColor[2]*255)},${textMakerSrc.textColor[3] ?? 1})` : undefined;
              const shadowRgba = textMakerSrc?.shadowColor ? `rgba(${Math.round(textMakerSrc.shadowColor[0]*255)},${Math.round(textMakerSrc.shadowColor[1]*255)},${Math.round(textMakerSrc.shadowColor[2]*255)},${textMakerSrc.shadowColor[3] ?? 1})` : undefined;
              const activeGlowColor = textRgba || ef.textGlowColor || '#00ff66';
              const activeGlowRadius = textMakerSrc ? (textMakerSrc.outlineEnabled ? 2 : 0) : (ef.textGlowRadius ?? 0);
              const activeShadowColor = shadowRgba || ef.textShadowColor || 'transparent';

              // 4. Font Atlas Texture
              const atlasObj = GlyphMapRenderer.getInstance().getOrCreateAtlas(
                activeFont,
                activeWeight,
                activeGlowColor,
                activeGlowRadius,
                activeShadowColor
              );

              if (!this.glyphMapAtlasTex || atlasObj.dirty) {
                if (this.glyphMapAtlasTex) this.glyphMapAtlasTex.destroy();
                this.glyphMapAtlasTex = this.device.createTexture({
                  size: [1024, 1024],
                  format: 'rgba8unorm',
                  usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
                });
                this.device.queue.copyExternalImageToTexture(
                  { source: atlasObj.canvas },
                  { texture: this.glyphMapAtlasTex },
                  [1024, 1024]
                );
              }

              // 5. Grid Dimensions & Kinetic Scroll
              const baseCell = ef.cellSize ?? 16;
              const cellSize = Math.max(6, Math.min(64, this.getEffectiveParam(layer, ef.id, 'cell_cv', baseCell, timeSec)));
              const gridCols = Math.max(1, Math.floor(target.width / cellSize));
              const gridRows = Math.max(1, Math.floor(target.height / cellSize));

              let scrollX = 0;
              let scrollY = 0;
              if (ef.autoScroll) {
                const baseSpeed = ef.scrollSpeed ?? 1.0;
                const spd = Math.max(0.1, this.getEffectiveParam(layer, ef.id, 'scroll_cv', baseSpeed, timeSec));
                const dist = timeSec * spd * 8.0;
                if (ef.scrollDirection === 'left') scrollX = -dist;
                else if (ef.scrollDirection === 'right') scrollX = dist;
                else if (ef.scrollDirection === 'up') scrollY = -dist;
                else if (ef.scrollDirection === 'down') scrollY = dist;
              }

              // 6. Build and upload Grid Storage Buffer (memoized & cached)
              const { buffer: gridData, dirty: gridDirty } = GlyphMapRenderer.getInstance().getOrCreateLayerGrid(
                nodeId,
                layerStrings,
                ef.wrapMode ?? 'raw_char',
                gridCols,
                gridRows
              );
              const storageBufKey = `${nodeId}.grid_storage`;
              const storageBuf = this.getStorageBuffer(storageBufKey, gridData.byteLength);
              const currentGen = this.storageBufferGenerations.get(storageBufKey) || 0;
              const lastGen = this.glyphGridUploadedGenerations.get(nodeId);

              if (gridDirty || lastGen !== currentGen) {
                this.device.queue.writeBuffer(storageBuf, 0, gridData as any);
                this.glyphGridUploadedGenerations.set(nodeId, currentGen);
              }

              // 7. Uniforms Float32Array(96)
              const f32 = new Float32Array(96);
              const bandCount = upstreamBandEffect?.bands?.length ?? Math.max(2, Math.min(8, ef.bands ? ef.bands.length : 2));
              const mapModeVal = hasBandsIn ? 2.0 : (ef.mapMode === 'chroma' ? 1.0 : 0.0);
              const smoothing = Math.max(0, Math.min(1, ef.spatialSmoothing ?? 0.2));

              // params0: [bandCount, mapMode, spatialSmoothing, cellSize]
              f32[0] = bandCount;
              f32[1] = mapModeVal;
              f32[2] = smoothing;
              f32[3] = cellSize;

              // params1: [colorMode, bgMode, dimmedVideoOpacity, aspect]
              let colorModeVal = 0;
              if (ef.colorMode === 'source_video') colorModeVal = 1;
              else if (ef.colorMode === 'matrix_green') colorModeVal = 2;
              else if (ef.colorMode === 'amber_crt') colorModeVal = 3;
              else if (ef.colorMode === 'monochrome') colorModeVal = 4;
              else if (ef.colorMode === 'inherit_style') colorModeVal = 5;
              else if (ef.colorMode === 'invert_video') colorModeVal = 6;

              // bgMode: 0 = video (100% full superimposed), 1 = black, 2 = video_dimmed, 3 = transparent
              let bgModeVal = 0;
              if (ef.bgMode === 'black') bgModeVal = 1;
              else if (ef.bgMode === 'video_dimmed') bgModeVal = 2;
              else if (ef.bgMode === 'transparent') bgModeVal = 3;
              else if (ef.bgMode === 'video') bgModeVal = 0;

              f32[4] = colorModeVal;
              f32[5] = bgModeVal;
              f32[6] = ef.dimmedVideoOpacity ?? 0.2;
              f32[7] = target.width / Math.max(1, target.height);

              // params2: [chromaGate, chromaSensitivity, hueShift, unused]
              f32[8] = Math.max(0, Math.min(0.5, ef.chromaGate ?? 0.02));
              f32[9] = Math.max(0.1, Math.min(10.0, ef.chromaSensitivity ?? 1.5));
              f32[10] = (ef.hueShift ?? 0) / 360.0;
              f32[11] = 0;

              // params3: [gridCols, gridRows, scrollX, scrollY]
              f32[12] = gridCols;
              f32[13] = gridRows;
              f32[14] = scrollX;
              f32[15] = scrollY;

              // Outline settings (inherit from upstream band module if present)
              let outlineEnabled = ef.outlineEnabled === true;
              let outlineWidth = ef.outlineWidth ?? 2.0;
              let outlineOpacity = ef.outlineOpacity ?? 1.0;
              let outlineColor = ef.outlineColor || [0, 0, 0, 1];

              if (upstreamBandEffect) {
                outlineEnabled = upstreamBandEffect.outlineEnabled !== false;
                outlineWidth = upstreamBandEffect.outlineWidth ?? outlineWidth;
                outlineOpacity = upstreamBandEffect.outlineOpacity ?? outlineOpacity;
                outlineColor = upstreamBandEffect.outlineColor || outlineColor;
              }

              const baseWidth = outlineWidth;
              const widthMod = this.getEffectiveParam(layer, ef.id, 'width_cv', baseWidth, timeSec);
              outlineWidth = Math.max(0.0, Math.min(8.0, widthMod));

              // params4: [outlineEnabled, outlineWidth, outlineOpacity, timeSec]
              f32[16] = outlineEnabled ? 1.0 : 0.0;
              f32[17] = outlineWidth;
              f32[18] = outlineOpacity;
              f32[19] = timeSec;

              // outlineColor: RGBA (offset 20..23)
              f32[20] = outlineColor[0];
              f32[21] = outlineColor[1];
              f32[22] = outlineColor[2];
              f32[23] = outlineColor[3] ?? 1.0;

              // monochromeColor: RGBA (offset 24..27)
              let monoCol: [number, number, number, number] = [0.95, 0.95, 0.95, 1.0];
              if (ef.colorMode === 'inherit_style' && textMakerSrc?.textColor) {
                monoCol = [textMakerSrc.textColor[0], textMakerSrc.textColor[1], textMakerSrc.textColor[2], textMakerSrc.textColor[3] ?? 1.0];
              }
              f32[24] = monoCol[0]; f32[25] = monoCol[1]; f32[26] = monoCol[2]; f32[27] = monoCol[3];

              // thresholds0 (28..31) & thresholds1 (32..35)
              for (let i = 0; i < 8; i++) {
                let t = 1.0;
                if (ef.bands && i < ef.bands.length) {
                  const rawThresh = ef.bands[i].threshold ?? 255;
                  t = ef.mapMode === 'chroma' ? (rawThresh / 360.0) : (rawThresh / 255.0);
                }
                const offset = (i < 4) ? (28 + i) : (32 + (i - 4));
                f32[offset] = Math.max(0, Math.min(1, t));
              }

              // band colors 0..7 (offset 36..67)
              for (let i = 0; i < 8; i++) {
                let c = [0.2, 0.8, 0.4, 1.0];
                if (pal && ef.usePaletteIn !== false && pal.colors.length > 0) {
                  const pc = pal.colors[i % pal.colors.length];
                  c = [pc[0], pc[1], pc[2], pc[3] ?? 1.0];
                } else if (ef.bands && i < ef.bands.length && ef.bands[i].color) {
                  c = ef.bands[i].color;
                }
                const base = 36 + i * 4;
                f32[base] = c[0]; f32[base + 1] = c[1]; f32[base + 2] = c[2]; f32[base + 3] = c[3] ?? 1.0;
              }

              this.device.queue.writeBuffer(uniformBuffer, 0, f32);

              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: tex.createView() },
                { binding: 2, resource: bandsInTex.createView() },
                { binding: 3, resource: this.glyphMapAtlasTex.createView() },
                { binding: 4, resource: { buffer: storageBuf } },
                { binding: 5, resource: this.sampler }
              ];

              const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
              const matteTex = this.ensureTexture(nodeId, 'matte_out');
              const pass = commandEncoder.beginRenderPass({
                colorAttachments: [
                  { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                  { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' }
                ]
              });
              const layout = this.effectLayouts.get(effect.type) || pipeline.getBindGroupLayout(0);
              const bg = this.device.createBindGroup({ layout, entries });
              pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
              pipeline = null;
          } else if (effect.type === 'ChromaBands') {
              pipeline = this.chromaBandsPipeline;
              const ef = effect as ChromaBandsEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 256);
              const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');

              const f32 = new Float32Array(64);
              const bandCount = Math.max(2, Math.min(8, ef.bands ? ef.bands.length : 2));
              const smoothing = Math.max(0, Math.min(1, this.getEffectiveParam(layer, ef.id, 'smooth_cv', ef.spatialSmoothing ?? 0.35, timeSec)));
              const chromaGate = Math.max(0, Math.min(0.5, ef.chromaGate ?? 0.02));
              
              const manualHue = (ef.hueShift ?? 0) / 360.0;
              const hueMod = this.getEffectiveParam(layer, ef.id, 'hue_cv', 0, timeSec);
              const aspect = target.width / Math.max(1, target.height);

              // params0: [bandCount, spatialSmoothing, chromaGate, totalHueShift]
              f32[0] = bandCount;
              f32[1] = smoothing;
              f32[2] = chromaGate;
              f32[3] = manualHue + hueMod;

              // params1: [outlineEnabled, outlineWidth, outlineOpacity, aspect]
              const baseWidth = ef.outlineWidth ?? 2.0;
              const outlineWidth = Math.max(0.0, Math.min(8.0, this.getEffectiveParam(layer, ef.id, 'width_cv', baseWidth, timeSec)));
              f32[4] = ef.outlineEnabled !== false ? 1.0 : 0.0;
              f32[5] = outlineWidth;
              f32[6] = ef.outlineOpacity ?? 1.0;
              f32[7] = aspect;

              // params2: [chromaSensitivity, gateMode, unused, unused]
              const baseSens = ef.chromaSensitivity ?? 1.5;
              const sensMod = this.getEffectiveParam(layer, ef.id, 'sens_cv', 0, timeSec);
              f32[8] = Math.max(0.1, Math.min(10.0, baseSens + sensMod));
              f32[9] = ef.gateMode === 'neutral_color' ? 1.0 : 0.0;
              f32[10] = 0.0;
              f32[11] = 0.0;

              // outlineColor: rgba
              const outCol = ef.outlineColor ?? [0, 0, 0, 1];
              f32[12] = outCol[0];
              f32[13] = outCol[1];
              f32[14] = outCol[2];
              f32[15] = outCol[3] ?? 1.0;

              // thresholds0 (bands 0..3) & thresholds1 (bands 4..7) normalized to 0.0..1.0 (from 360 deg)
              for (let i = 0; i < 8; i++) {
                let t = 1.0;
                if (ef.bands && i < ef.bands.length) {
                  t = (ef.bands[i].threshold ?? 360) / 360.0;
                }
                const offset = (i < 4) ? (16 + i) : (20 + (i - 4));
                f32[offset] = Math.max(0, Math.min(1, t));
              }

              // band colors 0..7
              for (let i = 0; i < 8; i++) {
                let c = DEFAULT_CHROMA_PALETTE[i];
                if (pal && ef.usePaletteIn !== false && pal.colors.length > 0) {
                  const pc = pal.colors[i % pal.colors.length];
                  c = [pc[0], pc[1], pc[2], pc[3] ?? 1.0];
                } else if (ef.bands && i < ef.bands.length && ef.bands[i].color) {
                  c = ef.bands[i].color;
                }
                const base = 24 + i * 4;
                f32[base] = c[0];
                f32[base + 1] = c[1];
                f32[base + 2] = c[2];
                f32[base + 3] = c[3] ?? 1.0;
              }

              this.device.queue.writeBuffer(uniformBuffer, 0, f32);
              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: tex.createView() },
                { binding: 2, resource: this.sampler }
              ];

              const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
              const matteTex = this.ensureTexture(nodeId, 'matte_out');
              const pass = commandEncoder.beginRenderPass({
                colorAttachments: [
                  { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                  { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' }
                ]
              });
              const layout = this.effectLayouts.get(effect.type) || pipeline.getBindGroupLayout(0);
              const bg = this.device.createBindGroup({ layout, entries });
              pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
              pipeline = null;
          } else if (effect.type === 'Outline') {
              pipeline = this.outlinePipeline;
              const ef = effect as OutlineEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 256);
              const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');

              const f32 = new Float32Array(64);

              let edgeModeVal = 0; // luma_bands
              if (ef.edgeMode === 'chroma_bands') edgeModeVal = 1;
              else if (ef.edgeMode === 'focus_peaking') edgeModeVal = 2;
              else if (ef.edgeMode === 'manga_dog') edgeModeVal = 3;
              else if (ef.edgeMode === 'analog_diff') edgeModeVal = 4;

              const bandCount = Math.max(2, Math.min(8, ef.bandCount ?? 4));
              const baseWidth = ef.lineWidth ?? 2.0;
              const lineWidth = Math.max(0.5, Math.min(16.0, this.getEffectiveParam(layer, ef.id, 'width_cv', baseWidth, timeSec)));
              const lineOpacity = Math.max(0, Math.min(1.0, ef.lineOpacity ?? 1.0));

              // params0: [edgeMode, bandCount, lineWidth, lineOpacity]
              f32[0] = edgeModeVal;
              f32[1] = bandCount;
              f32[2] = lineWidth;
              f32[3] = lineOpacity;

              let bgModeVal = 0; // over_video_ink
              if (ef.bgMode === 'over_video_neon') bgModeVal = 1;
              else if (ef.bgMode === 'lines_transparent') bgModeVal = 2;
              else if (ef.bgMode === 'lines_black') bgModeVal = 3;

              let colorModeVal = 0; // custom
              if (ef.colorMode === 'palette_in') colorModeVal = 1;
              else if (ef.colorMode === 'sample_video') colorModeVal = 2;

              const baseThresh = ef.threshold ?? 0.25;
              const threshold = Math.max(0.01, Math.min(1.0, this.getEffectiveParam(layer, ef.id, 'thresh_cv', baseThresh, timeSec)));
              const aspect = target.width / Math.max(1, target.height);

              // params1: [bgMode, colorMode, threshold, aspect]
              f32[4] = bgModeVal;
              f32[5] = colorModeVal;
              f32[6] = threshold;
              f32[7] = aspect;

              const smoothing = Math.max(0, Math.min(1.0, this.getEffectiveParam(layer, ef.id, 'smooth_cv', ef.spatialSmoothing ?? 0.2, timeSec)));
              const analogDirVal = ef.analogDirection === 'vertical' ? 1.0 : 0.0;

              // params2: [timeSec, spatialSmoothing, analogDirection, pulseActive]
              f32[8] = timeSec;
              f32[9] = smoothing;
              f32[10] = analogDirVal;
              f32[11] = ef.pulseActive ? 1.0 : 0.0;

              // params3: [pulseAmount, pulseSpeed, pulseFreq, pulseMode]
              const basePulseAmount = ef.pulseAmount ?? 1.5;
              const pulseAmount = Math.max(0.0, Math.min(6.0, this.getEffectiveParam(layer, ef.id, 'pulse_cv', basePulseAmount, timeSec)));
              const basePulseSpeed = ef.pulseSpeed ?? 1.0;
              const pulseSpeed = this.getEffectiveParam(layer, ef.id, 'pulse_speed_cv', basePulseSpeed, timeSec);
              const pulseFreq = Math.max(0.2, Math.min(20.0, ef.pulseFreq ?? 3.0));
              const pulseModeMap: Record<string, number> = { local_edge: 0, contour: 1, radial: 2, horizontal: 3, vertical: 4 };
              const pulseModeVal = pulseModeMap[ef.pulseMode ?? 'local_edge'] ?? 0;

              f32[12] = pulseAmount;
              f32[13] = pulseSpeed;
              f32[14] = pulseFreq;
              f32[15] = pulseModeVal;

              // lineColor: RGBA (offset 16..19)
              const lc = ef.lineColor || [0, 0, 0, 1];
              f32[16] = lc[0]; f32[17] = lc[1]; f32[18] = lc[2]; f32[19] = lc[3] ?? 1.0;

              // 8 Palette Colors (offset 20..51)
              for (let i = 0; i < 8; i++) {
                let c = DEFAULT_LUMA_PALETTE[i];
                if (pal && ef.usePaletteIn !== false && pal.colors.length > 0) {
                  const pc = pal.colors[i % pal.colors.length];
                  c = [pc[0], pc[1], pc[2], pc[3] ?? 1.0];
                }
                const base = 20 + i * 4;
                f32[base] = c[0]; f32[base + 1] = c[1]; f32[base + 2] = c[2]; f32[base + 3] = c[3] ?? 1.0;
              }

              this.device.queue.writeBuffer(uniformBuffer, 0, f32);
              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: tex.createView() },
                { binding: 2, resource: this.sampler }
              ];

              const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
              const matteTex = this.ensureTexture(nodeId, 'matte_out');
              const pass = commandEncoder.beginRenderPass({
                colorAttachments: [
                  { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                  { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' }
                ]
              });
              const layout = this.effectLayouts.get(effect.type) || pipeline.getBindGroupLayout(0);
              const bg = this.device.createBindGroup({ layout, entries });
              pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
              pipeline = null;
          } else if (effect.type === 'CircuitBend') {
              pipeline = this.circuitBendPipeline;
              const ef = effect as CircuitBendEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 112);
              const f32 = new Float32Array(28);

              const texAIn = this.getConnectedInputTexture(layer, nodeId, 'a_in');
              const texBIn = this.getConnectedInputTexture(layer, nodeId, 'b_in');
              const hasA = texAIn ? 1.0 : 0.0;
              const hasB = texBIn ? 1.0 : 0.0;

              // Burst trigger envelope
              const burstTs = ef.bendBurstTrigger ?? 0;
              const prevBurstTs = this.circuitBendLastBurstTs[nodeId] ?? 0;
              if (burstTs > prevBurstTs) {
                this.circuitBendLastBurstTs[nodeId] = burstTs;
                this.circuitBendBurstStart[nodeId] = timeSec;
              }
              const trigVal = this.getEffectiveParam(layer, nodeId, 'bend_trig', 0.0, timeSec);
              const prevTrig = this.circuitBendLastBurstTrig[nodeId] ?? 0.0;
              if (trigVal > 0.5 && prevTrig <= 0.5) {
                this.circuitBendBurstStart[nodeId] = timeSec;
              }
              this.circuitBendLastBurstTrig[nodeId] = trigVal;
              const burstStart = this.circuitBendBurstStart[nodeId];
              const burstAge = burstStart !== undefined ? Math.max(0.0, timeSec - burstStart) : 99.0;
              const burstEnv = burstAge < 0.8 ? Math.exp(-burstAge * 5.5) : 0.0;

              // CV Modulations
              const dirtyMix = Math.max(0.0, Math.min(1.0, this.getEffectiveParam(layer, nodeId, 'mix_cv', ef.dirtyMix ?? 0.5, timeSec)));
              const voltageStarve = Math.max(0.0, Math.min(1.5, this.getEffectiveParam(layer, nodeId, 'starve_cv', ef.voltageStarve ?? 0.0, timeSec)));
              const enhancerGain = Math.max(0.0, Math.min(2.5, this.getEffectiveParam(layer, nodeId, 'overdrive_cv', ef.enhancerGain ?? 0.25, timeSec)));
              const glitchCv = Math.max(0.0, Math.min(1.0, this.getEffectiveParam(layer, nodeId, 'glitch_cv', 0.0, timeSec)));

              const aspect = target.width / Math.max(1, target.height);

              // params0: [hasA, hasB, aspect, timeSec]
              f32[0] = hasA;
              f32[1] = hasB;
              f32[2] = aspect;
              f32[3] = timeSec;

              // params1: [dirtyMix, syncFight, bDriftSpeed, diodeClip]
              f32[4] = dirtyMix;
              f32[5] = ef.syncFight ?? 0.55;
              f32[6] = ef.bDriftSpeed ?? 0.35;
              f32[7] = ef.diodeClip ?? 0.35;

              // params2: [voltageStarve, enhancerGain, cometSmear, burstEnv]
              f32[8] = voltageStarve;
              f32[9] = enhancerGain;
              f32[10] = ef.cometSmear ?? 0.15;
              f32[11] = burstEnv;

              // params3: [bendSyncStarve, bendDcClamp, bendChromaKill, bendLumaInvert]
              f32[12] = ef.bendSyncStarve ? 1.0 : 0.0;
              f32[13] = ef.bendDcClamp ? 1.0 : 0.0;
              f32[14] = ef.bendChromaKill ? 1.0 : 0.0;
              f32[15] = ef.bendLumaInvert ? 1.0 : 0.0;

              // params4: [bendBusShort, glitchCv, texWidth, texHeight]
              f32[16] = ef.bendBusShort ? 1.0 : 0.0;
              f32[17] = glitchCv;
              f32[18] = target.width;
              f32[19] = target.height;

              this.device.queue.writeBuffer(uniformBuffer, 0, f32);
              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: (texAIn ?? this.blankTexture).createView() },
                { binding: 2, resource: (texBIn ?? this.blankTexture).createView() },
                { binding: 3, resource: this.sampler }
              ];

              const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
              const matteTex = this.ensureTexture(nodeId, 'matte_out');
              const pass = commandEncoder.beginRenderPass({
                colorAttachments: [
                  { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                  { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' }
                ]
              });
              const cbLayout = this.effectLayouts.get('CircuitBend') || pipeline.getBindGroupLayout(0);
              const bg = this.device.createBindGroup({ layout: cbLayout, entries });
              pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
              pipeline = null;
          } else if (effect.type === 'BadAnalog') {
              pipeline = this.badAnalogPipeline;
              const ef = effect as BadAnalogEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 112);
              const f32 = new Float32Array(28);

              // Display mode map: crt=0, vector=1, monochrome=2, matrix_lcd=3
              const dispMap: Record<string, number> = { crt: 0, vector: 1, monochrome: 2, matrix_lcd: 3 };
              const targetMap: Record<string, number> = { canvas: 0, upstream_bounded: 1 };
              const phosMap: Record<string, number> = { p1_green: 0, p3_amber: 1, p4_white: 2 };

              const displayModeVal = dispMap[ef.displayMode] ?? 0;
              const processTargetVal = targetMap[ef.processTarget] ?? 0;
              const phosphorTypeVal = phosMap[ef.phosphorType] ?? 0;

              const maskTex = this.getConnectedInputTexture(layer, nodeId, 'mask_in');
              const hasMaskVal = maskTex ? 1.0 : 0.0;
              const aspect = target.width / Math.max(1, target.height);

              // CV Modulations
              const baseJitter = ef.jitter ?? 0.08;
              const jitterVal = Math.max(0.0, Math.min(2.0, this.getEffectiveParam(layer, ef.id, 'jitter_cv', baseJitter, timeSec)));

              const baseTracking = ef.vhsTracking ?? 0.0;
              const trackingVal = Math.max(0.0, Math.min(2.0, this.getEffectiveParam(layer, ef.id, 'tracking_cv', baseTracking, timeSec)));

              const baseBleed = ef.chromaBleed ?? 0.35;
              const bleedVal = Math.max(0.0, Math.min(2.0, this.getEffectiveParam(layer, ef.id, 'bleed_cv', baseBleed, timeSec)));

              const glitchTrigVal = Math.max(0.0, Math.min(1.0, this.getEffectiveParam(layer, ef.id, 'glitch_trig', 0.0, timeSec)));

              const persistenceVal = Math.max(0.0, Math.min(0.95, ef.persistence ?? 0.0));
              const interlaceBobVal = Math.max(0.0, Math.min(1.0, ef.interlaceBob ?? 0.0));
              const rfGhostVal = Math.max(0.0, Math.min(1.0, ef.rfGhost ?? 0.0));

              // Lazy-allocate phosphor history ONLY when persistence > 0.001
              let prevTex: GPUTexture | null = null;
              if (persistenceVal > 0.001) {
                prevTex = this.badAnalogHistory[nodeId];
                if (!prevTex || prevTex.width !== target.width || prevTex.height !== target.height) {
                  if (prevTex) prevTex.destroy();
                  prevTex = this.device.createTexture({
                    size: [target.width, target.height],
                    format: this.format,
                    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
                  });
                  this.badAnalogHistory[nodeId] = prevTex;
                }
              } else if (this.badAnalogHistory[nodeId]) {
                this.badAnalogHistory[nodeId].destroy();
                delete this.badAnalogHistory[nodeId];
              }

              // params0: [displayMode, processTarget, phosphorType, timeSec]
              f32[0] = displayModeVal;
              f32[1] = processTargetVal;
              f32[2] = phosphorTypeVal;
              f32[3] = timeSec;

              // params1: [aspect, hasMask, curvature, vignette]
              f32[4] = aspect;
              f32[5] = hasMaskVal;
              f32[6] = ef.curvature ?? 0.15;
              f32[7] = ef.vignette ?? 0.25;

              // params2: [scanlines, scanlineCount, phosphorMask, maskBrightness]
              f32[8] = ef.scanlines ?? 0.5;
              f32[9] = ef.scanlineCount ?? 240.0;
              f32[10] = ef.phosphorMask ?? 0.35;
              f32[11] = ef.maskBrightness ?? 1.15;

              // params3: [chromaBleed, jitter, vhsTracking, headSwitching]
              f32[12] = bleedVal;
              f32[13] = jitterVal;
              f32[14] = trackingVal;
              f32[15] = ef.headSwitching ?? 0.0;

              // params4: [humBar, humBarSpeed, noiseSnow, lumaSag]
              f32[16] = ef.humBar ?? 0.0;
              f32[17] = ef.humBarSpeed ?? 0.5;
              f32[18] = ef.noiseSnow ?? 0.05;
              f32[19] = ef.lumaSag ?? 0.0;

              // params5: [vectorGlow, vectorIntensity, glitchTrig, 0.0]
              f32[20] = ef.vectorGlow ?? 0.6;
              f32[21] = ef.vectorIntensity ?? 1.5;
              f32[22] = glitchTrigVal;
              f32[23] = 0.0;

              // params6: [persistence, interlaceBob, rfGhost, fieldParity]
              f32[24] = persistenceVal;
              f32[25] = interlaceBobVal;
              f32[26] = rfGhostVal;
              f32[27] = this.frameCount & 1;

              this.device.queue.writeBuffer(uniformBuffer, 0, f32);
              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: tex.createView() },
                { binding: 2, resource: maskTex ? maskTex.createView() : this.blankTexture.createView() },
                { binding: 3, resource: this.sampler },
                { binding: 4, resource: (prevTex ?? this.blankTexture).createView() }
              ];

              const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
              const matteTex = this.ensureTexture(nodeId, 'matte_out');
              const pass = commandEncoder.beginRenderPass({
                colorAttachments: [
                  { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                  { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' }
                ]
              });
              const baLayout = this.effectLayouts.get('BadAnalog') || pipeline.getBindGroupLayout(0);
              const bg = this.device.createBindGroup({ layout: baLayout, entries });
              pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
              if (prevTex) {
                commandEncoder.copyTextureToTexture({ texture: target }, { texture: prevTex }, [target.width, target.height, 1]);
              }
              pipeline = null;
          } else if (effect.type === 'DataMosh') {
              pipeline = this.dataMoshPipeline;
              const ef = effect as DataMoshEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 64);
              const f32 = new Float32Array(16);

              const targetMap: Record<string, number> = { canvas: 0, upstream_bounded: 1 };
              const processTargetVal = targetMap[ef.processTarget] ?? 0;

              // Ping-pong and previous input textures
              const width = target.width;
              const height = target.height;
              let historyA = this.dataMoshHistoryA[nodeId];
              let historyB = this.dataMoshHistoryB[nodeId];
              let prevInput = this.dataMoshPrevInput[nodeId];

              if (!historyA || historyA.width !== width || historyA.height !== height) {
                if (historyA) historyA.destroy();
                if (historyB) historyB.destroy();
                if (prevInput) prevInput.destroy();
                const texDesc: GPUTextureDescriptor = {
                  size: [width, height],
                  format: this.format,
                  usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST
                };
                historyA = this.device.createTexture(texDesc);
                historyB = this.device.createTexture(texDesc);
                prevInput = this.device.createTexture(texDesc);
                this.dataMoshHistoryA[nodeId] = historyA;
                this.dataMoshHistoryB[nodeId] = historyB;
                this.dataMoshPrevInput[nodeId] = prevInput;
                this.dataMoshPingPong[nodeId] = false;
                this.dataMoshInitialized[nodeId] = false;
              }

              const useB = this.dataMoshPingPong[nodeId] ?? false;
              const historyReadTex = useB ? historyB : historyA;
              const historyWriteTex = useB ? historyA : historyB;

              // Frame delta time for frame-rate-independent decay & bias drift
              const prevTime = this.dataMoshLastTime[nodeId];
              let dt = 0.0;
              let wasTransportReset = false;
              if (prevTime !== undefined) {
                if (timeSec < prevTime) {
                  wasTransportReset = true;
                } else {
                  dt = Math.min(0.1, Math.max(0.0, timeSec - prevTime));
                }
              }
              this.dataMoshLastTime[nodeId] = timeSec;

              // Keyframe detection
              let isKeyframe = 0.0;
              if (!this.dataMoshInitialized[nodeId] || wasTransportReset) {
                isKeyframe = 1.0;
                this.dataMoshInitialized[nodeId] = true;
                this.dataMoshLastKeyframeTime[nodeId] = timeSec;
              }

              // Manual UI trigger
              const manualTrig = ef.manualKeyframeTrigger ?? 0;
              const lastManual = this.dataMoshLastManualTrig[nodeId] ?? 0;
              if (manualTrig > 0 && manualTrig !== lastManual) {
                isKeyframe = 1.0;
                this.dataMoshLastManualTrig[nodeId] = manualTrig;
                this.dataMoshLastKeyframeTime[nodeId] = timeSec;
              }

              // CV Trigger (I-Frame Trig)
              const rawCVTrig = this.getEffectiveParam(layer, ef.id, 'keyframe_trig', 0.0, timeSec);
              const lastCV = this.dataMoshLastCVTrig[nodeId] ?? 0;
              if (rawCVTrig > 0.5 && lastCV <= 0.5) {
                isKeyframe = 1.0;
                this.dataMoshLastKeyframeTime[nodeId] = timeSec;
              }
              this.dataMoshLastCVTrig[nodeId] = rawCVTrig;

              // Periodic mode
              if (ef.keyframeMode === 'periodic') {
                const rate = Math.max(0.02, Math.min(20.0, ef.keyframeRate ?? DATAMOSH_DEFAULTS.keyframeRate));
                const interval = 1.0 / rate;
                const lastKeyTime = this.dataMoshLastKeyframeTime[nodeId] ?? timeSec;
                if (timeSec - lastKeyTime >= interval) {
                  isKeyframe = 1.0;
                  this.dataMoshLastKeyframeTime[nodeId] = timeSec;
                }
              }

              // CV Modulations
              const baseGain = ef.vectorGain ?? DATAMOSH_DEFAULTS.vectorGain;
              const vectorGainVal = Math.max(0.0, Math.min(5.0, this.getEffectiveParam(layer, ef.id, 'mosh_cv', baseGain, timeSec)));

              const baseBlock = ef.macroblockSize ?? DATAMOSH_DEFAULTS.macroblockSize;
              const macroblockSizeVal = Math.max(1.0, Math.min(64.0, this.getEffectiveParam(layer, ef.id, 'block_size_cv', baseBlock, timeSec)));

              const baseBiasX = ef.biasX ?? DATAMOSH_DEFAULTS.biasX;
              const biasXVal = Math.max(-2.0, Math.min(2.0, this.getEffectiveParam(layer, ef.id, 'bias_x_cv', baseBiasX, timeSec)));

              const baseBiasY = ef.biasY ?? DATAMOSH_DEFAULTS.biasY;
              const biasYVal = Math.max(-2.0, Math.min(2.0, this.getEffectiveParam(layer, ef.id, 'bias_y_cv', baseBiasY, timeSec)));

              // Accumulate sub-pixel directional bias into crisp integer texel steps
              const biasAccum = this.dataMoshBiasAccum[nodeId] ?? { x: 0, y: 0 };
              if (isKeyframe > 0.5) {
                biasAccum.x = 0;
                biasAccum.y = 0;
              } else if (dt > 0) {
                biasAccum.x += biasXVal * width * 0.35 * dt;
                biasAccum.y += -biasYVal * height * 0.35 * dt;
              }
              const biasStepX = Math.trunc(biasAccum.x);
              const biasStepY = Math.trunc(biasAccum.y);
              biasAccum.x -= biasStepX;
              biasAccum.y -= biasStepY;
              this.dataMoshBiasAccum[nodeId] = biasAccum;

              const decayVal = ef.decay ?? DATAMOSH_DEFAULTS.decay;
              const frameRetentionVal = computeFrameRetention(decayVal, dt);

              const maskTex = this.getConnectedInputTexture(layer, nodeId, 'mask_in');
              const hasMaskVal = maskTex ? 1.0 : 0.0;
              const aspect = target.width / Math.max(1, target.height);

              // params0: [processTarget, vectorGain, frameRetention, threshold]
              f32[0] = processTargetVal;
              f32[1] = vectorGainVal;
              f32[2] = frameRetentionVal;
              f32[3] = ef.threshold ?? DATAMOSH_DEFAULTS.threshold;

              // params1: [macroblockSize, chromaBleed, biasStepX, biasStepY]
              f32[4] = macroblockSizeVal;
              f32[5] = ef.chromaBleed ?? DATAMOSH_DEFAULTS.chromaBleed;
              f32[6] = biasStepX;
              f32[7] = biasStepY;

              // params2: [noiseGlitch, isKeyframe, hasMask, timeSec]
              f32[8] = ef.noiseGlitch ?? DATAMOSH_DEFAULTS.noiseGlitch;
              f32[9] = isKeyframe;
              f32[10] = hasMaskVal;
              f32[11] = timeSec;

              // params3: [aspect, refreshThreshold, motionCutMode, motionThreshold]
              f32[12] = aspect;
              f32[13] = ef.refreshThreshold ?? DATAMOSH_DEFAULTS.refreshThreshold;
              f32[14] = ef.keyframeMode === 'motion_thresh' ? 1.0 : 0.0;
              f32[15] = ef.motionThreshold ?? DATAMOSH_DEFAULTS.motionThreshold;

              this.device.queue.writeBuffer(uniformBuffer, 0, f32);

              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: tex.createView() },
                { binding: 2, resource: prevInput.createView() },
                { binding: 3, resource: historyReadTex.createView() },
                { binding: 4, resource: maskTex ? maskTex.createView() : this.blankTexture.createView() },
                { binding: 5, resource: this.sampler }
              ];

              const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
              const matteTex = this.ensureTexture(nodeId, 'matte_out');
              const pass = commandEncoder.beginRenderPass({
                colorAttachments: [
                  { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                  { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' }
                ]
              });
              const layout = this.effectLayouts.get(effect.type) || pipeline.getBindGroupLayout(0);
              const bg = this.device.createBindGroup({ layout, entries });
              pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();

              // Copy output into persistent accumulation history for next frame
              if (target.width === historyWriteTex.width && target.height === historyWriteTex.height) {
                commandEncoder.copyTextureToTexture(
                  { texture: target },
                  { texture: historyWriteTex },
                  [width, height, 1]
                );
              }

              // Copy current input texture into prevInput for optical flow vector calculation
              if (tex !== this.blankTexture && (tex.usage & GPUTextureUsage.COPY_SRC) && tex.width === prevInput.width && tex.height === prevInput.height) {
                commandEncoder.copyTextureToTexture(
                  { texture: tex },
                  { texture: prevInput },
                  [width, height, 1]
                );
              }

              // Toggle ping-pong
              this.dataMoshPingPong[nodeId] = !useB;
              pipeline = null;
          } else if (effect.type === 'FeedbackPro') {
              pipeline = this.feedbackProPipeline;
              const ef = effect as FeedbackProEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 96);
              const f32 = new Float32Array(24);

              const width = target.width;
              const height = target.height;
              let historyA = this.fpHistoryA[nodeId];
              let historyB = this.fpHistoryB[nodeId];

              if (!historyA || historyA.width !== width || historyA.height !== height) {
                if (historyA) historyA.destroy();
                if (historyB) historyB.destroy();
                const texDesc: GPUTextureDescriptor = {
                  size: [width, height],
                  format: this.format,
                  usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST
                };
                historyA = this.device.createTexture(texDesc);
                historyB = this.device.createTexture(texDesc);
                this.fpHistoryA[nodeId] = historyA;
                this.fpHistoryB[nodeId] = historyB;
                this.fpPingPong[nodeId] = false;
              }

              const useB = this.fpPingPong[nodeId] ?? false;
              const historyReadTex = useB ? historyB : historyA;
              const historyWriteTex = useB ? historyA : historyB;

              // Clear Buffer handling (UI Button or CV Trigger)
              const manualClear = ef.clearTrigger ?? 0;
              const lastClear = this.fpLastClear[nodeId] ?? 0;
              const clearCV = this.getEffectiveParam(layer, ef.id, 'clear_trig', 0.0, timeSec);
              const lastClearCV = this.fpLastClearCV[nodeId] ?? 0;

              let shouldClear = false;
              if (manualClear > 0 && manualClear !== lastClear) {
                shouldClear = true;
                this.fpLastClear[nodeId] = manualClear;
              }
              if (clearCV > 0.5 && lastClearCV <= 0.5) {
                shouldClear = true;
              }
              this.fpLastClearCV[nodeId] = clearCV;

              if (shouldClear) {
                const clearPass = commandEncoder.beginRenderPass({
                  colorAttachments: [{
                    view: historyReadTex.createView(),
                    clearValue: { r: 0, g: 0, b: 0, a: 0 },
                    loadOp: 'clear',
                    storeOp: 'store'
                  }]
                });
                clearPass.end();
              }

              // Freeze Gate / Button handling
              const freezeCV = this.getEffectiveParam(layer, ef.id, 'freeze_gate', 0.0, timeSec);
              const isFrozen = !!(ef.frozen || freezeCV > 0.5);

              if (isFrozen) {
                let frozenTex = this.fpFrozenTex[nodeId];
                if (!frozenTex || frozenTex.width !== width || frozenTex.height !== height) {
                  if (frozenTex) frozenTex.destroy();
                  frozenTex = this.device.createTexture({
                    size: [width, height],
                    format: this.format,
                    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST
                  });
                  this.fpFrozenTex[nodeId] = frozenTex;
                }

                const wasFrozen = this.fpWasFrozen[nodeId] ?? false;
                if (!wasFrozen) {
                  // Rising edge of freeze: capture the current valid live output frame into frozen buffer
                  const srcTex = (this.fpInitialized[nodeId] && target.width === width && target.height === height)
                    ? target
                    : tex;
                  commandEncoder.copyTextureToTexture(
                    { texture: srcTex },
                    { texture: frozenTex },
                    [width, height, 1]
                  );
                }
                this.fpWasFrozen[nodeId] = true;

                // Blit/copy frozen frame directly into target so output holds the frozen frame
                commandEncoder.copyTextureToTexture(
                  { texture: frozenTex },
                  { texture: target },
                  [width, height, 1]
                );

                // Matte out handling if connected
                const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
                if (isMatteConnected) {
                  const matteTex = this.ensureTexture(nodeId, 'matte_out');
                  const mattePass = commandEncoder.beginRenderPass({
                    colorAttachments: [{
                      view: matteTex.createView(),
                      clearValue: { r: 1, g: 1, b: 1, a: 1 },
                      loadOp: 'clear',
                      storeOp: 'store'
                    }]
                  });
                  mattePass.end();
                }

                // Keep historyWriteTex refreshed with the frozen frame so when un-freezing, feedback resumes seamlessly
                if (historyWriteTex.width === width && historyWriteTex.height === height) {
                  commandEncoder.copyTextureToTexture(
                    { texture: frozenTex },
                    { texture: historyWriteTex },
                    [width, height, 1]
                  );
                }

                pipeline = null;
                return;
              }

              this.fpWasFrozen[nodeId] = false;

              // CV Modulations
              const baseGain = ef.gain ?? 0.95;
              const gainVal = Math.max(0.0, Math.min(1.5, this.getEffectiveParam(layer, ef.id, 'gain_cv', baseGain, timeSec)));

              const baseZoom = ef.zoom ?? 1.02;
              const zoomVal = Math.max(0.5, Math.min(2.0, this.getEffectiveParam(layer, ef.id, 'zoom_cv', baseZoom, timeSec)));

              const baseRotDeg = ef.rotation ?? 0.5;
              const rotDegVal = this.getEffectiveParam(layer, ef.id, 'rotation_cv', baseRotDeg, timeSec);
              const rotRadVal = rotDegVal * (Math.PI / 180.0);

              const baseLumaWarp = ef.lumaWarp ?? 0.2;
              const lumaWarpVal = Math.max(-2.0, Math.min(2.0, this.getEffectiveParam(layer, ef.id, 'luma_warp_cv', baseLumaWarp, timeSec)));

              const blendModes: Record<string, number> = { normal: 0, add: 1, screen: 2, difference: 3, max: 4 };
              const blendModeVal = blendModes[ef.blendMode || 'screen'] ?? 2;
              const processTargetVal = (ef.processTarget === 'upstream_bounded') ? 1.0 : 0.0;

              const maskTex = this.getConnectedInputTexture(layer, nodeId, 'mask_in');
              const hasMaskVal = maskTex ? 1.0 : 0.0;
              const aspect = target.width / Math.max(1, target.height);

              // params0: [gain, zoom, rotationRad, twist]
              f32[0] = gainVal;
              f32[1] = zoomVal;
              f32[2] = rotRadVal;
              f32[3] = ef.twist ?? 0.0;

              // params1: [driftX, driftY, pivotX, pivotY]
              f32[4] = ef.driftX ?? 0.0;
              f32[5] = ef.driftY ?? 0.0;
              f32[6] = ef.pivotX ?? 0.5;
              f32[7] = ef.pivotY ?? 0.5;

              // params2: [lumaWarp, lumaTwist, rgbDispersion, hueShiftRad]
              f32[8] = lumaWarpVal;
              f32[9] = ef.lumaTwist ?? 0.0;
              f32[10] = ef.rgbDispersion ?? 0.005;
              f32[11] = ((ef.hueShift ?? 0.0) % 360.0) * (Math.PI / 180.0);

              // params3: [softKnee, edgeRollOff, blendMode, processTarget]
              f32[12] = ef.softKnee ?? 0.4;
              f32[13] = ef.edgeRollOff ?? 0.3;
              f32[14] = blendModeVal;
              f32[15] = processTargetVal;

              // params4: [isFrozen, hasMask, aspect, timeSec]
              f32[16] = isFrozen ? 1.0 : 0.0;
              f32[17] = hasMaskVal;
              f32[18] = aspect;
              f32[19] = timeSec;

              // params5: [edgeMode (0=clamp, 1=wrap, 2=mirror), tunnelWarp, pivotOrbit, pivotOrbitSpeed]
              const edgeModes: Record<string, number> = { clamp: 0, wrap: 1, mirror: 2 };
              const edgeModeVal = edgeModes[ef.edgeMode || 'clamp'] ?? 0;
              f32[20] = edgeModeVal;
              f32[21] = Math.max(0.0, Math.min(1.0, ef.tunnelWarp ?? 0.0));
              f32[22] = Math.max(0.0, Math.min(0.5, ef.pivotOrbit ?? 0.0));
              f32[23] = Math.max(0.0, Math.min(3.0, ef.pivotOrbitSpeed ?? 0.5));

              this.device.queue.writeBuffer(uniformBuffer, 0, f32);

              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: tex.createView() },
                { binding: 2, resource: historyReadTex.createView() },
                { binding: 3, resource: maskTex ? maskTex.createView() : this.blankTexture.createView() },
                { binding: 4, resource: this.sampler }
              ];

              const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
              const matteTex = this.ensureTexture(nodeId, 'matte_out');
              const pass = commandEncoder.beginRenderPass({
                colorAttachments: [
                  { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
                  { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' }
                ]
              });
              const layout = this.effectLayouts.get(effect.type) || pipeline.getBindGroupLayout(0);
              const bg = this.device.createBindGroup({ layout, entries });
              pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();

              // Copy output to historyWriteTex for next frame recursion
              if (target.width === historyWriteTex.width && target.height === historyWriteTex.height) {
                commandEncoder.copyTextureToTexture(
                  { texture: target },
                  { texture: historyWriteTex },
                  [width, height, 1]
                );
              }

              // Toggle ping-pong
              this.fpPingPong[nodeId] = !useB;
              this.fpInitialized[nodeId] = true;
              pipeline = null;
          } else {
            if (effect.type === 'Transform2D') {
              pipeline = this.transformPipeline;
              const ef = effect as Transform2DEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 32);
              this.device.queue.writeBuffer(uniformBuffer, 0, new Float32Array([
                this.getEffectiveParam(layer, ef.id, 'translateX', ef.translateX, timeSec),
                this.getEffectiveParam(layer, ef.id, 'translateY', ef.translateY, timeSec),
                this.getEffectiveParam(layer, ef.id, 'scaleX', ef.scaleX, timeSec),
                this.getEffectiveParam(layer, ef.id, 'scaleY', ef.scaleY, timeSec),
                this.getEffectiveParam(layer, ef.id, 'rotation', ef.rotation, timeSec), // already rad in eff state
                this.getEffectiveParam(layer, ef.id, 'spin', ef.spin ?? 0, timeSec),
                timeSec,
                this.canvas.width / this.canvas.height
              ]));
              entries = [{ binding: 0, resource: { buffer: uniformBuffer } }, { binding: 1, resource: tex.createView() }, { binding: 2, resource: this.sampler }];
            } else if (effect.type === 'Spawn') {
              this.renderSpawn(layer, nodeId, inputTex, target, timeSec, commandEncoder);
              return; // Done
            } else if (effect.type === 'ColorAdjust') {
              pipeline = this.colorAdjustPipeline;
              const ef = effect as ColorAdjustEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 32);
              const buf = new ArrayBuffer(32);
              new Float32Array(buf).set([this.getEffectiveParam(layer, ef.id, 'contrast', ef.contrast, timeSec), this.getEffectiveParam(layer, ef.id, 'saturation', ef.saturation, timeSec), this.getEffectiveParam(layer, ef.id, 'brightness', ef.brightness, timeSec)]);
              new Uint32Array(buf)[4] = ef.invert ? 1 : 0;
              this.device.queue.writeBuffer(uniformBuffer, 0, buf);
              entries = [{ binding: 0, resource: { buffer: uniformBuffer } }, { binding: 1, resource: tex.createView() }, { binding: 2, resource: this.sampler }];
            } else if (effect.type === 'LumaKey') {
              pipeline = this.lumaKeyPipeline;
              const ef = effect as LumaKeyEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 16);
              const buf = new ArrayBuffer(16);
              new Float32Array(buf).set([this.getEffectiveParam(layer, ef.id, 'threshold', ef.threshold, timeSec), this.getEffectiveParam(layer, ef.id, 'tolerance', ef.tolerance, timeSec)]);
              new Uint32Array(buf)[2] = ef.invertKey ? 1 : 0;
              this.device.queue.writeBuffer(uniformBuffer, 0, buf);
              entries = [{ binding: 0, resource: { buffer: uniformBuffer } }, { binding: 1, resource: tex.createView() }, { binding: 2, resource: this.sampler }];
            } else if (effect.type === 'Inverter') {
              pipeline = this.inverterPipeline;
              const ef = effect as InverterEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 16);
              const videoModeIdx = ef.videoMode === 'luma' ? 1.0 : (ef.videoMode === 'chroma' ? 2.0 : 0.0);
              const mixVal = Math.max(0, Math.min(1, this.getEffectiveParam(layer, ef.id, 'mix', ef.mix, timeSec)));
              this.device.queue.writeBuffer(uniformBuffer, 0, new Float32Array([
                mixVal,
                videoModeIdx,
                ef.active ? 1.0 : 0.0,
                0
              ]));
              entries = [{ binding: 0, resource: { buffer: uniformBuffer } }, { binding: 1, resource: tex.createView() }, { binding: 2, resource: this.sampler }];
            } else if (effect.type === 'SimpleFeedback') {
              pipeline = this.feedbackPipeline;
              const ef = effect as SimpleFeedbackEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 16);
              this.device.queue.writeBuffer(uniformBuffer, 0, new Float32Array([
                this.getEffectiveParam(layer, ef.id, 'feedbackAmount', ef.feedbackAmount, timeSec),
                this.getEffectiveParam(layer, ef.id, 'zoom', ef.zoom, timeSec),
                this.getEffectiveParam(layer, ef.id, 'angle', ef.angle, timeSec),
                0
              ]));
              const fbTex = this.getFeedbackTexture(layer.id);
              entries = [{ binding: 0, resource: { buffer: uniformBuffer } }, { binding: 1, resource: tex.createView() }, { binding: 2, resource: fbTex.createView() }, { binding: 3, resource: this.sampler }];
            } else if (effect.type === 'TriggeredGate') {
              pipeline = this.triggeredGatePipeline;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 16); // Only 1 f32 (padded to 16 for alignment)
              const gateOpen = SignalDispatcher.getInstance().getGateState(layer.id, nodeId);
              this.device.queue.writeBuffer(uniformBuffer, 0, new Float32Array([
                gateOpen ? 1.0 : 0.0, 0, 0, 0
              ]));
              entries = [{ binding: 0, resource: { buffer: uniformBuffer } }, { binding: 1, resource: tex.createView() }, { binding: 2, resource: this.sampler }];
            } else if (effect.type === 'Pattern') {
              pipeline = this.patternPipeline;
              const ef = effect as PatternEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 64);
              const buf = new ArrayBuffer(64);
              const f32 = new Float32Array(buf);
              const u32 = new Uint32Array(buf);

              const applyLogScale = (manual: number, mod: number) => {
                if (mod > 0) return manual * Math.pow(32 / manual, mod);
                if (mod < 0) return manual * Math.pow(manual, mod);
                return manual;
              };

              const latestSignals = SignalDispatcher.getInstance().getLatestSignals(layer.id);

              const rawCountX = latestSignals[`${nodeId}.countX`] ?? 0;
              const rawCountY = latestSignals[`${nodeId}.countY`] ?? 0;
              const countMod = ef.syncCount ? (rawCountX + rawCountY) : 0;
              f32[0] = applyLogScale(ef.countX, ef.syncCount ? countMod : rawCountX);
              f32[1] = applyLogScale(ef.countY, ef.syncCount ? countMod : rawCountY);

              const rawSpX = latestSignals[`${nodeId}.spacingX`] ?? 0;
              const rawSpY = latestSignals[`${nodeId}.spacingY`] ?? 0;
              const spModX = ef.syncSpacing ? (rawSpX + rawSpY) : rawSpX;
              const spModY = ef.syncSpacing ? (rawSpX + rawSpY) : rawSpY;
              f32[2] = ef.spacingX + spModX;
              f32[3] = ef.spacingY + spModY;

              const rawOffX = latestSignals[`${nodeId}.offsetX`] ?? 0;
              const rawOffY = latestSignals[`${nodeId}.offsetY`] ?? 0;
              const offModX = ef.syncOffset ? (rawOffX + rawOffY) : rawOffX;
              const offModY = ef.syncOffset ? (rawOffX + rawOffY) : rawOffX;
              f32[4] = ef.offsetX + offModX;
              f32[5] = ef.offsetY + offModY;

              // Handle Mirror Triggers
              let mState = this.patternMirrorStates.get(nodeId);
              if (!mState) {
                mState = { x: ef.alternateMirrorX, y: ef.alternateMirrorY };
                this.patternMirrorStates.set(nodeId, mState);
              }

              const settingsX = layer.inputSettings?.[`${nodeId}.mirror_trig_x`];
              const isLatchX = settingsX?.latch !== false;
              const trigX = latestSignals[`${nodeId}.mirror_trig_x`] ?? 0;
              const lastX = this.lastTriggerVals.get(`${nodeId}.mirror_trig_x`) ?? 0;
              if (isLatchX) {
                if (trigX > 0.5 && lastX <= 0.5) mState.x = !mState.x;
              } else {
                mState.x = trigX > 0.5 ? !ef.alternateMirrorX : ef.alternateMirrorX;
              }
              this.lastTriggerVals.set(`${nodeId}.mirror_trig_x`, trigX);

              const settingsY = layer.inputSettings?.[`${nodeId}.mirror_trig_y`];
              const isLatchY = settingsY?.latch !== false;
              const trigY = latestSignals[`${nodeId}.mirror_trig_y`] ?? 0;
              const lastY = this.lastTriggerVals.get(`${nodeId}.mirror_trig_y`) ?? 0;
              if (isLatchY) {
                if (trigY > 0.5 && lastY <= 0.5) mState.y = !mState.y;
              } else {
                mState.y = trigY > 0.5 ? !ef.alternateMirrorY : ef.alternateMirrorY;
              }
              this.lastTriggerVals.set(`${nodeId}.mirror_trig_y`, trigY);

              u32[6] = mState.x ? 1 : 0;
              u32[7] = mState.y ? 1 : 0;

              // Radial & Jitter Engine extensions
              u32[8] = ef.mode === 'radial' ? 1 : 0;
              f32[9] = this.getEffectiveParam(layer, nodeId, 'rings_cv', ef.radialRings ?? 4, timeSec);
              f32[10] = ef.radialSegments ?? 8;
              f32[11] = this.getEffectiveParam(layer, nodeId, 'rotation_cv', ef.tileRotation ?? 0, timeSec);
              f32[12] = this.getEffectiveParam(layer, nodeId, 'jitter_cv', ef.jitter ?? 0, timeSec);
              f32[13] = 0.0;
              f32[14] = 0.0;
              f32[15] = 0.0;

              this.device.queue.writeBuffer(uniformBuffer, 0, buf);
              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: this.sampler },
                { binding: 2, resource: tex.createView() }
              ];
            } else if (effect.type === 'UVDisplace') {
              pipeline = this.uvDisplacePipeline;
              const ef = effect as UVDisplaceEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 32);
              const buf = new ArrayBuffer(32);
              const f32 = new Float32Array(buf);
              const u32 = new Uint32Array(buf);

              const modAmount = this.getEffectiveParam(layer, nodeId, 'amount_cv', ef.amount ?? 0.2, timeSec);
              const ax = (ef.amountX ?? 1.0) * modAmount;
              const ay = (ef.amountY ?? 1.0) * modAmount;
              f32[0] = ax;
              f32[1] = ay;

              const modeMap: Record<string, number> = { cartesian: 0, radial: 1, luma: 2 };
              const wrapMap: Record<string, number> = { clamp: 0, wrap: 1, mirror: 2, soft_wrap: 3 };
              const polarityMap: Record<string, number> = { bipolar: 0, unipolar: 1 };

              u32[2] = modeMap[ef.mode] ?? 0;
              u32[3] = wrapMap[ef.wrapMode] ?? 0;
              u32[4] = polarityMap[ef.polarity ?? 'bipolar'] ?? 0;

              // Default edgeFalloff to 0.1 for clamp mode to prevent edge streaks; 0.0 for wrap/mirror
              const defaultFalloff = (ef.wrapMode === 'clamp' || !ef.wrapMode) ? 0.1 : 0.0;
              f32[5] = ef.edgeFalloff !== undefined ? ef.edgeFalloff : defaultFalloff;
              f32[6] = 0.12; // soft wrap crossfade overlap width
              f32[7] = 0.0;  // padding

              this.device.queue.writeBuffer(uniformBuffer, 0, buf);

              const mapTex = this.getConnectedInputTexture(layer, nodeId, 'map_in') ?? this.blankTexture;

              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: this.sampler },
                { binding: 2, resource: tex.createView() },
                { binding: 3, resource: mapTex.createView() }
              ];
            } else if (effect.type === 'Kaleidoscope') {
              pipeline = this.kaleidoscopePipeline;
              const ef = effect as KaleidoscopeEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 32);

              const latestSignals = SignalDispatcher.getInstance().getLatestSignals(layer.id);
              const rawAngleMod = latestSignals[`${nodeId}.angle`] ?? 0;
              const angle = ef.angle + rawAngleMod * 360.0;

              const rawCountMod = latestSignals[`${nodeId}.segments`] ?? 0;
              const manualCount = ef.segments;
              let finalCount = manualCount;
              if (rawCountMod > 0) {
                finalCount = manualCount * Math.pow(32 / manualCount, rawCountMod);
              } else if (rawCountMod < 0) {
                finalCount = manualCount * Math.pow(manualCount, rawCountMod);
              }

              const modZoom = this.getEffectiveParam(layer, ef.id, 'zoom', ef.zoom, timeSec);

              this.device.queue.writeBuffer(uniformBuffer, 0, new Float32Array([
                finalCount,
                angle,
                modZoom,
                ef.center[0],
                ef.center[1],
                0, 0, 0
              ]));
              entries = [{ binding: 0, resource: { buffer: uniformBuffer } }, { binding: 1, resource: this.sampler }, { binding: 2, resource: tex.createView() }];
            } else if (effect.type === 'SampleAndHold') {
              const sh = effect as SampleAndHoldEffect;
              const latestSignals = SignalDispatcher.getInstance().getLatestSignals(layer.id);
              const trigger = latestSignals[`${nodeId}.trigger`] ?? 0;
              const lastTrig = this.lastTriggerVals.get(`${nodeId}.trigger`) ?? 0;

              const currentManualTime = sh.manualTriggerTime ?? 0;
              const lastManualTime = this.lastTriggerVals.get(`${nodeId}.manualTrigger`) ?? 0;
              const isManualRising = currentManualTime > lastManualTime;
              this.lastTriggerVals.set(`${nodeId}.manualTrigger`, currentManualTime);

              const isRising = (trigger > 0.5 && lastTrig <= 0.5) || isManualRising;
              this.lastTriggerVals.set(`${nodeId}.trigger`, trigger);

              const heldTex = this.ensureTexture(nodeId, 'held');

              // Handle modes
              let live = this.shLiveStates.get(nodeId);
              if (live === undefined) {
                live = sh.isLive;
                this.shLiveStates.set(nodeId, live);
              }
              if (sh.isLive !== live) {
                live = sh.isLive;
                this.shLiveStates.set(nodeId, live);
              }

              const toggleTrig = latestSignals[`${nodeId}.live_toggle`] ?? 0;
              const lastToggle = this.lastTriggerVals.get(`${nodeId}.live_toggle`) ?? 0;
              const isToggleRising = toggleTrig > 0.5 && lastToggle <= 0.5;
              this.lastTriggerVals.set(`${nodeId}.live_toggle`, toggleTrig);

              if (isToggleRising) {
                live = !live;
                this.shLiveStates.set(nodeId, live);
                // If flipping to Hold, capture current frame
                if (!live) {
                  commandEncoder.copyTextureToTexture(
                    { texture: inputTex },
                    { texture: heldTex },
                    [this.canvas.width, this.canvas.height]
                  );
                }
              }

              if (isRising) {
                if (sh.triggerMode === 'freeze_toggle') {
                  live = !live;
                  this.shLiveStates.set(nodeId, live);
                  if (!live) {
                    commandEncoder.copyTextureToTexture(
                      { texture: inputTex },
                      { texture: heldTex },
                      [this.canvas.width, this.canvas.height]
                    );
                  }
                } else if (sh.triggerMode === 'sample_show') {
                  live = false;
                  this.shLiveStates.set(nodeId, live);
                  commandEncoder.copyTextureToTexture(
                    { texture: inputTex },
                    { texture: heldTex },
                    [this.canvas.width, this.canvas.height]
                  );
                } else { // sample_only
                  commandEncoder.copyTextureToTexture(
                    { texture: inputTex },
                    { texture: heldTex },
                    [this.canvas.width, this.canvas.height]
                  );
                }
              }

              pipeline = this.blitPipeline;
              const displayTex = live ? inputTex : heldTex;
              entries = [{ binding: 0, resource: displayTex.createView() }, { binding: 1, resource: this.sampler }];
            } else if (effect.type === 'VideoMixer') {
              pipeline = this.videoMixerPipeline;
              const ef = effect as VideoMixerEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 64);
              const modeMap: Record<string, number> = { normal: 0, add: 1, screen: 2, mult: 3 };

              const f32 = new Float32Array(16);
              f32[0] = this.getEffectiveParam(layer, ef.id, 'v1_cv', ef.v1, timeSec);
              f32[1] = this.getEffectiveParam(layer, ef.id, 'v2_cv', ef.v2, timeSec);
              f32[2] = this.getEffectiveParam(layer, ef.id, 'v3_cv', ef.v3, timeSec);
              f32[3] = this.getEffectiveParam(layer, ef.id, 'v4_cv', ef.v4, timeSec);

              f32[4] = this.getEffectiveParam(layer, ef.id, 'v1_alpha_cv', ef.v1Alpha ?? 1.0, timeSec);
              f32[5] = this.getEffectiveParam(layer, ef.id, 'v2_alpha_cv', ef.v2Alpha ?? 1.0, timeSec);
              f32[6] = this.getEffectiveParam(layer, ef.id, 'v3_alpha_cv', ef.v3Alpha ?? 1.0, timeSec);
              f32[7] = this.getEffectiveParam(layer, ef.id, 'v4_alpha_cv', ef.v4Alpha ?? 1.0, timeSec);

              const u32 = new Uint32Array(f32.buffer);
              u32[8] = modeMap[ef.v1Mode] || 0;
              u32[9] = modeMap[ef.v2Mode] || 0;
              u32[10] = modeMap[ef.v3Mode] || 0;
              u32[11] = modeMap[ef.v4Mode] || 0;

              f32[12] = this.getEffectiveParam(layer, ef.id, 'master_cv', ef.masterGain, timeSec);
              f32[13] = this.getEffectiveParam(layer, ef.id, 'crossfader', ef.crossfader ?? 0.5, timeSec);
              u32[14] = ef.crossfadeEnabled ? 1 : 0;
              f32[15] = 0.0; // padding

              this.device.queue.writeBuffer(uniformBuffer, 0, f32);

              const v1 = this.getConnectedInputTexture(layer, nodeId, 'v1_in')?.createView() ?? this.blankTexture.createView();
              const v2 = this.getConnectedInputTexture(layer, nodeId, 'v2_in')?.createView() ?? this.blankTexture.createView();
              const v3 = this.getConnectedInputTexture(layer, nodeId, 'v3_in')?.createView() ?? this.blankTexture.createView();
              const v4 = this.getConnectedInputTexture(layer, nodeId, 'v4_in')?.createView() ?? this.blankTexture.createView();

              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: v1 },
                { binding: 2, resource: v2 },
                { binding: 3, resource: v3 },
                { binding: 4, resource: v4 },
                { binding: 5, resource: this.sampler }
              ];
            } else if (effect.type === 'KeyMixer') {
              pipeline = this.keyMixerPipeline;
              const ef = effect as KeyMixerEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 48);
              const f32 = new Float32Array(12);
              const u32 = new Uint32Array(f32.buffer);

              const modeMap: Record<string, number> = { luma: 0, chroma: 1 };
              const blendMap: Record<string, number> = { normal: 0, add: 1, screen: 2, mult: 3 };
              const outMap: Record<string, number> = { composite: 0, matte: 1, keyedFg: 2 };

              u32[0] = modeMap[ef.mode] ?? 1;
              f32[1] = this.getEffectiveParam(layer, nodeId, 'threshold_cv', ef.threshold ?? 0.4, timeSec);
              f32[2] = this.getEffectiveParam(layer, nodeId, 'tolerance_cv', ef.tolerance ?? 0.2, timeSec);
              f32[3] = this.getEffectiveParam(layer, nodeId, 'spill_cv', ef.spillSuppression ?? 0.5, timeSec);
              f32[4] = ef.keyColorR ?? 0.0;
              f32[5] = ef.keyColorG ?? 1.0;
              f32[6] = ef.keyColorB ?? 0.0;
              u32[7] = ef.invertMask ? 1 : 0;
              u32[8] = blendMap[ef.blendMode] ?? 0;
              f32[9] = ef.masterGain ?? 1.0;
              u32[10] = outMap[ef.outputMode] ?? 0;
              f32[11] = 0.0;

              this.device.queue.writeBuffer(uniformBuffer, 0, f32);

              const bg = this.getConnectedInputTexture(layer, nodeId, 'bg_in')?.createView() ?? this.blankTexture.createView();
              const fg = this.getConnectedInputTexture(layer, nodeId, 'fg_in')?.createView() ?? inputTex.createView();

              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: bg },
                { binding: 2, resource: fg },
                { binding: 3, resource: this.sampler }
              ];
            } else if (effect.type === 'VideoMath') {
              pipeline = this.videoMathPipeline;
              const ef = effect as VideoMathEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 32);
              const f32 = new Float32Array(8);
              const u32 = new Uint32Array(f32.buffer);

              const opMap: Record<string, number> = {
                add: 0, subtract: 1, multiply: 2, min: 3, max: 4, difference: 5, screen: 6, divide: 7, average: 8
              };

              u32[0] = opMap[ef.operation] ?? 0;
              f32[1] = this.getEffectiveParam(layer, nodeId, 'gain_a_cv', ef.gainA ?? 1.0, timeSec);
              f32[2] = this.getEffectiveParam(layer, nodeId, 'gain_b_cv', ef.gainB ?? 1.0, timeSec);
              f32[3] = this.getEffectiveParam(layer, nodeId, 'offset_cv', ef.offset ?? 0.0, timeSec);
              u32[4] = ef.clampOutput ? 1 : 0;
              f32[5] = ef.masterGain ?? 1.0;
              f32[6] = 0.0;
              f32[7] = 0.0;

              this.device.queue.writeBuffer(uniformBuffer, 0, f32);

              const a = this.getConnectedInputTexture(layer, nodeId, 'a_in')?.createView() ?? inputTex.createView();
              const b = this.getConnectedInputTexture(layer, nodeId, 'b_in')?.createView() ?? this.blankTexture.createView();

              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: a },
                { binding: 2, resource: b },
                { binding: 3, resource: this.sampler }
              ];
            } else if (effect.type === 'PixelProcessor') {
              pipeline = this.pixelProcessorPipeline;
              const ef = effect as PixelProcessorEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 64);
              const f32 = new Float32Array(16);
              const u32 = new Uint32Array(f32.buffer);

              u32[0] = ef.posterizeActive ? 1 : 0;
              f32[1] = this.getEffectiveParam(layer, nodeId, 'posterize_cv', ef.posterizeLevels, timeSec);
              u32[2] = ef.thresholdActive ? 1 : 0;
              f32[3] = this.getEffectiveParam(layer, nodeId, 'threshold_cv', ef.thresholdValue, timeSec);
              f32[4] = ef.thresholdSoftness;
              u32[5] = ef.edgeActive ? 1 : 0;
              f32[6] = this.getEffectiveParam(layer, nodeId, 'edge_amount_cv', ef.edgeAmount, timeSec);
              f32[7] = ef.edgeThreshold;
              u32[8] = (ef.bypass || this.getSignalValue(layer, nodeId, 'bypass_trig', 0) > 0.5) ? 1 : 0;

              this.device.queue.writeBuffer(uniformBuffer, 0, f32);
              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: tex.createView() },
                { binding: 2, resource: this.sampler }
              ];
            } else if (effect.type === 'AudioFile' || effect.type === 'AudioInput' || effect.type === 'SystemAudio') {
              this.manageMediaSource(nodeId, { ...effect, _layerAudioMuted: layer.audioMuted } as any);
            } else if (effect.type === 'CanvasBackground') {
              const ef = effect as CanvasBackgroundEffect;
              const outTex = this.ensureTexture(nodeId, 'video_out');
              this.renderCanvasBackground(layer, nodeId, ef, outTex, timeSec, commandEncoder);
              pipeline = null;
            } else if (effect.type === 'AlphaAdjust') {
              pipeline = this.alphaAdjustPipeline;
              const ef = effect as AlphaAdjustEffect;
              const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 16);

              let rawAmount = this.getEffectiveParam(layer, nodeId, 'amount_cv', ef.amount ?? 1.0, timeSec);
              if (ef.invertAmount) {
                rawAmount = 1.0 - rawAmount;
              }
              const finalAmount = Math.max(0.0, Math.min(1.0, rawAmount));

              const isLatch = ef.bypassMode === 'latch';
              const trig = this.getSignalValue(layer, nodeId, 'bypass_trig', 0);
              const lastTrig = this.lastTriggerVals.get(`${nodeId}.bypass_trig`) ?? 0;
              let bypassLatched = this.lastTriggerVals.get(`${nodeId}.bypass_latched`) ?? (ef.bypass ? 1 : 0);
              if (isLatch) {
                if (trig > 0.5 && lastTrig <= 0.5) {
                  bypassLatched = bypassLatched > 0.5 ? 0 : 1;
                  this.lastTriggerVals.set(`${nodeId}.bypass_latched`, bypassLatched);
                }
              } else {
                bypassLatched = (trig > 0.5 || ef.bypass) ? 1 : 0;
              }
              this.lastTriggerVals.set(`${nodeId}.bypass_trig`, trig);
              const isBypassed = isLatch ? (bypassLatched > 0.5 || ef.bypass) : (trig > 0.5 || ef.bypass);

              this.device.queue.writeBuffer(uniformBuffer, 0, new Float32Array([
                finalAmount,
                isBypassed ? 1.0 : 0.0,
                0.0,
                0.0
              ]));

              entries = [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: tex.createView() },
                { binding: 2, resource: this.sampler }
              ];
            }

            if (pipeline) {
              const pass = commandEncoder.beginRenderPass({ colorAttachments: [{ view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }] });
              const layout = this.effectLayouts.get(effect.type) || pipeline.getBindGroupLayout(0);
              const bg = this.device.createBindGroup({ layout, entries });
              pass.setPipeline(pipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
            }
          }
        }
      });

      const outEdges = (layer.graph?.edges || []).filter(e =>
        e.toNodeId === '__output__' &&
        (e.signalType === 'video' || e.signalType === 'generic') &&
        this.isNodeActiveInLayer(layer, e.fromNodeId)
      );
      const selectedOutEdge = outEdges.find(e => !e.isAuto) || outEdges[0];
      if (selectedOutEdge) {
        const lastTex = this.getTextureForNode(selectedOutEdge.fromNodeId, selectedOutEdge.fromPort, layer.id);
        if (lastTex) {
          commandEncoder.copyTextureToTexture({ texture: lastTex }, { texture: this.getPrevFrameFBO(layer.id) }, [this.canvas.width, this.canvas.height, 1]);
          const layerVis = visibilityPlan.byId[layer.id];
          const masterBlackout = Boolean(state.masterBus?.blackout);
          const masterOpacity = state.masterBus?.masterOpacity ?? 1.0;
          const compositeOpacity = masterBlackout ? 0 : (layerVis?.effectiveOpacity ?? layer.opacity ?? 1.0) * masterOpacity;

          if (layerVis?.shouldComposite && compositeOpacity > 0.0001) {
            let compBuf = this.layerCompositeUniformBuffers.get(layer.id);
            if (!compBuf) {
              compBuf = this.device.createBuffer({
                size: 16,
                usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
              });
              this.layerCompositeUniformBuffers.set(layer.id, compBuf);
            }
            const uniformData = new ArrayBuffer(16);
            new Float32Array(uniformData, 0, 1)[0] = compositeOpacity;
            new Uint32Array(uniformData, 4, 1)[0] = LAYER_BLEND_MODE_INDEX[layer.blendMode || 'normal'] ?? 0;
            this.device.queue.writeBuffer(compBuf, 0, uniformData);

            const pass = commandEncoder.beginRenderPass({
              colorAttachments: [{
                view: this.masterCompositeFBO.createView(),
                clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1.0 },
                loadOp: 'clear',
                storeOp: 'store',
              }],
            });
            const bg = this.device.createBindGroup({
              layout: this.layerCompositePipeline.getBindGroupLayout(0),
              entries: [
                { binding: 0, resource: { buffer: compBuf } },
                { binding: 1, resource: this.masterFBO.createView() },
                { binding: 2, resource: lastTex.createView() },
                { binding: 3, resource: this.sampler },
              ],
            });
            pass.setPipeline(this.layerCompositePipeline);
            pass.setBindGroup(0, bg);
            pass.draw(3);
            pass.end();

            // Ping-pong swap so masterFBO always holds the latest composite
            const prevMaster = this.masterFBO;
            this.masterFBO = this.masterCompositeFBO;
            this.masterCompositeFBO = prevMaster;
          }
        }
      }

      const vToMEdges = (layer.graph?.edges || []).filter(edge => {
        // Find the source port's definition
        const fromEffect = layer.effects.find(e => e.id === edge.fromNodeId);
        const fromType = (edge.fromNodeId === 'source') ? layer.source.type : (fromEffect ? fromEffect.type : edge.fromNodeId.split('_')[0]);
        const fromPortDef = (PORT_DEFS[fromType] || []).find(p => p.id === edge.fromPort);

        // Find the target port's definition
        const targetEffect = layer.effects.find(e => e.id === edge.toNodeId);
        const targetType = (edge.toNodeId === '__output__') ? '__OUTPUT__' : (targetEffect ? targetEffect.type : edge.toNodeId.split('_')[0]);
        const targetPortDef = (PORT_DEFS[targetType] || []).find(p => p.id === edge.toPort);

        // Only perform GPU analysis if the source is a video signal and the target is a modulation input
        const isVideoSrc = fromPortDef?.signalType === 'video' || fromPortDef?.signalType === 'red' || fromPortDef?.signalType === 'green' || fromPortDef?.signalType === 'blue';
        const isModTarget = targetPortDef?.signalType === 'modulation';

        return isVideoSrc && isModTarget;
      });

      vToMEdges.forEach(edge => {
        if (!this.isNodeActiveInLayer(layer, edge.fromNodeId)) return;
        const srcTex = this.getTextureForNode(edge.fromNodeId, edge.fromPort, layer.id);
        const analysisKey = `${edge.fromNodeId}.${edge.fromPort}`;

        // Skip if buffer is currently being mapped by CPU
        if (this.analysisBusy.has(analysisKey)) return;

        if (srcTex) {
          let readbackBuf = this.analysisReadbackBuffers.get(analysisKey);
          if (!readbackBuf) {
            readbackBuf = this.device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
            this.analysisReadbackBuffers.set(analysisKey, readbackBuf);
          }

          let weightBuf = this.analysisWeightBuffers.get(analysisKey);
          if (!weightBuf) {
            weightBuf = this.device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
            this.analysisWeightBuffers.set(analysisKey, weightBuf);
          }

          const pass = commandEncoder.beginRenderPass({ colorAttachments: [{ view: this.lumaAnalysisTexture.createView(), clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }] });
          let weights = [0.299, 0.587, 0.114, 0];
          if (edge.fromPort === 'r_out') weights = [1, 0, 0, 0];
          else if (edge.fromPort === 'g_out') weights = [0, 1, 0, 0];
          else if (edge.fromPort === 'b_out') weights = [0, 0, 1, 0];

          this.device.queue.writeBuffer(weightBuf, 0, new Float32Array(weights));
          const bg = this.device.createBindGroup({ layout: this.lumaAnalysisPipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: weightBuf } }, { binding: 1, resource: srcTex.createView() }, { binding: 2, resource: this.sampler }] });
          pass.setPipeline(this.lumaAnalysisPipeline); pass.setBindGroup(0, bg); pass.draw(3); pass.end();

          commandEncoder.copyTextureToBuffer({ texture: this.lumaAnalysisTexture }, { buffer: readbackBuf }, [1, 1]);

          this.analysisBusy.add(analysisKey);
          pendingReadbacks.push({ buf: readbackBuf, key: analysisKey });
        }
      });
    });

    const finalBlitBindGroup = this.device.createBindGroup({
      layout: this.blitPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: this.masterFBO.createView() },
        { binding: 1, resource: this.sampler }
      ]
    });

    if (this.externalContext && this.externalCanvas) {
      // Priority 1: External Show Output (Projector / Secondary Device)
      // Rendered directly from masterFBO and submitted to GPU queue immediately with highest priority.
      try {
        const extCanvasPass = commandEncoder.beginRenderPass({
          colorAttachments: [{
            view: this.externalContext.getCurrentTexture().createView(),
            clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1.0 },
            loadOp: 'clear',
            storeOp: 'store'
          }]
        });
        extCanvasPass.setPipeline(this.blitPipeline);
        extCanvasPass.setBindGroup(0, finalBlitBindGroup);
        extCanvasPass.draw(3);
        extCanvasPass.end();
      } catch (err) {
        // External canvas may be resizing or detached
      }

      this.device.queue.submit([commandEncoder.finish()]);

      // Priority 2: Workspace Preview
      // Rendered on an independent command buffer so DXGI presentation locks between monitors
      // are completely decoupled. The workspace preview never stalls the external show output.
      try {
        const previewEncoder = this.device.createCommandEncoder();
        const canvasPass = previewEncoder.beginRenderPass({
          colorAttachments: [{
            view: this.context.getCurrentTexture().createView(),
            clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1.0 },
            loadOp: 'clear',
            storeOp: 'store'
          }]
        });
        canvasPass.setPipeline(this.blitPipeline);
        canvasPass.setBindGroup(0, finalBlitBindGroup);
        canvasPass.draw(3);
        canvasPass.end();
        this.device.queue.submit([previewEncoder.finish()]);
      } catch (err) {
        // Main canvas error or resizing
      }
    } else {
      // Standard Single-Display Presentation
      const canvasPass = commandEncoder.beginRenderPass({
        colorAttachments: [{
          view: this.context.getCurrentTexture().createView(),
          clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1.0 },
          loadOp: 'clear',
          storeOp: 'store'
        }]
      });
      canvasPass.setPipeline(this.blitPipeline);
      canvasPass.setBindGroup(0, finalBlitBindGroup);
      canvasPass.draw(3);
      canvasPass.end();

      this.device.queue.submit([commandEncoder.finish()]);
    }

    // Defer mapAsync until AFTER queue submission to prevent GPU pipeline stall
    pendingReadbacks.forEach(({ buf, key }) => {
      buf.mapAsync(GPUMapMode.READ).then(() => {
        if (this._isDestroyed) return;
        const data = new Float32Array(buf.getMappedRange());
        this.latestLumaValues[key] = data[0];
        buf.unmap();
        this.analysisBusy.delete(key);
      }).catch(() => {
        this.analysisBusy.delete(key);
      });
    });
  }

  public destroy() {
    this._isDestroyed = true;
    this.isRunning = false;
    this.externalCanvas = null;
    this.externalContext = null;
    if (this.animationHost && !this.animationHost.closed && typeof this.animationHost.cancelAnimationFrame === 'function') {
      try { this.animationHost.cancelAnimationFrame(this.animationFrameId); } catch (e) {}
    } else if (typeof cancelAnimationFrame === 'function') {
      try { cancelAnimationFrame(this.animationFrameId); } catch (e) {}
    }
    this.animationHost = null;
    if (this.masterFBO) this.masterFBO.destroy();
    if (this.layerFBO_A) this.layerFBO_A.destroy();
    if (this.layerFBO_B) this.layerFBO_B.destroy();
    if (this.blankTexture) this.blankTexture.destroy();
    Object.values(this.prevFrameFBOs).forEach(fbo => fbo.destroy());
    Object.values(this.dataMoshHistoryA).forEach(t => t.destroy());
    Object.values(this.dataMoshHistoryB).forEach(t => t.destroy());
    Object.values(this.dataMoshPrevInput).forEach(t => t.destroy());
    this.dataMoshHistoryA = {};
    this.dataMoshHistoryB = {};
    this.dataMoshPrevInput = {};
    this.dataMoshInitialized = {};
    this.dataMoshLastTime = {};
    this.dataMoshBiasAccum = {};
    Object.values(this.fpHistoryA).forEach(t => t.destroy());
    Object.values(this.fpHistoryB).forEach(t => t.destroy());
    Object.values(this.fpFrozenTex).forEach(t => t.destroy());
    this.fpHistoryA = {};
    this.fpHistoryB = {};
    this.fpFrozenTex = {};
    this.fpWasFrozen = {};
    this.fpInitialized = {};
    this.mediaManager.dispose();
    this.simulationPipeline.reset();
    this.analysisReadbackBuffers.forEach(buf => buf.destroy());
    this.analysisReadbackBuffers.clear();
    this.analysisWeightBuffers.clear();
    this.waterfallHistory.forEach(h => h.texture.destroy());
    this.waterfallHistory.clear();
    this.grassDepthTextures.forEach(t => t.destroy());
    this.grassDepthTextures.clear();
    this.grassPingPong.clear();
    this.grassGrowthAccum.clear();
    this.grassLastTime.clear();
    this.grassWindPhase.clear();
    this.grassTuftCooldown.clear();
    this.grassBandEnv.clear();
    this.grassHfBaseline.clear();
    this.grassPruneCooldown.clear();
    this.arabesqueSims.clear();
    this.arabesqueLastTime.clear();
  }

  private renderShapeSource(layer: LayerState, nodeId: string, target: GPUTexture, timeSec: number, commandEncoder: GPUCommandEncoder) {
    const src = (nodeId === 'source' ? layer.source : layer.effects.find(e => e.id === nodeId)) as ShapeGeneratorSource;
    if (!src) return;

    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [{ view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }]
    });

    const uniformBuffer = this.getUniformBuffer(`${layer.id}.${nodeId}.uniforms`, 80);
    const buf = new ArrayBuffer(80);

    const shapeTypeMap: Record<string, number> = { rectangle: 0, ellipse: 1, polygon: 2 };
    const u32 = new Uint32Array(buf);
    u32[0] = shapeTypeMap[src.shapeType] || 0;
    u32[1] = src.strokeMode === 'hollow' ? 1 : 0;

    const f32 = new Float32Array(buf);
    f32[2] = src.strokeThreshold ?? 0.1;
    f32[3] = Math.max(0, Math.min(1, this.getEffectiveParam(layer, nodeId, 'morph', src.morph ?? 0, timeSec)));

    let baseColor = src.fillColor ?? [1, 1, 1, 1];
    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
    if (pal && pal.colors.length > 0) {
      baseColor = [pal.colors[0][0], pal.colors[0][1], pal.colors[0][2], pal.colors[0][3] ?? 1.0];
    }

    const fillR = Math.max(0, Math.min(1, this.getEffectiveParam(layer, nodeId, 'fill_r', baseColor[0], timeSec)));
    const fillG = Math.max(0, Math.min(1, this.getEffectiveParam(layer, nodeId, 'fill_g', baseColor[1], timeSec)));
    const fillB = Math.max(0, Math.min(1, this.getEffectiveParam(layer, nodeId, 'fill_b', baseColor[2], timeSec)));
    const fillA = Math.max(0, Math.min(1, this.getEffectiveParam(layer, nodeId, 'fill_a', baseColor[3], timeSec)));
    f32.set([fillR, fillG, fillB, fillA], 4); // index 4..7

    f32[8] = this.getEffectiveParam(layer, nodeId, 'edgeSoftness', src.edgeSoftness, timeSec);
    const rawSidesSig = this.getEffectiveParam(layer, nodeId, 'sides', 0, timeSec);
    const mappedSidesSig = Math.sign(rawSidesSig) * Math.pow(Math.abs(rawSidesSig), 2) * 29;
    f32[9] = Math.max(3, (src.sides ?? 3) + mappedSidesSig);

    f32[10] = this.getEffectiveParam(layer, nodeId, 'roundness', src.roundness ?? 0, timeSec);
    f32[11] = this.getEffectiveParam(layer, nodeId, 'convexity', src.convexity ?? 0, timeSec);

    const rotModVal = this.getEffectiveParam(layer, nodeId, 'rotation', 0, timeSec);
    f32[12] = (src.rotation ?? 0) + rotModVal * 360.0;

    f32[13] = this.getEffectiveParam(layer, nodeId, 'strokeWidth', src.strokeWidth ?? 0, timeSec);
    f32[14] = this.canvas.width / this.canvas.height;
    f32[15] = this.getEffectiveParam(layer, nodeId, 'scale', src.scale ?? 1, timeSec);

    f32[16] = this.getEffectiveParam(layer, nodeId, 'x', src.x ?? 0, timeSec);
    f32[17] = this.getEffectiveParam(layer, nodeId, 'y', src.y ?? 0, timeSec);

    this.device.queue.writeBuffer(uniformBuffer, 0, buf);
    const bindGroup = this.device.createBindGroup({ layout: this.shapePipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uniformBuffer } }] });
    pass.setPipeline(this.shapePipeline); pass.setBindGroup(0, bindGroup); pass.draw(3);
    pass.end();
  }


  private renderVideoEffect(layer: LayerState, nodeId: string, source: AnySource, target: GPUTexture, commandEncoder: GPUCommandEncoder) {
    const media = this.manageMediaSource(nodeId, { ...source, _layerAudioMuted: layer.audioMuted } as any);
    const width = media ? ((media as any).videoWidth || (media as any).width || 0) : 0;
    const height = media ? ((media as any).videoHeight || (media as any).height || 0) : 0;

    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [{ view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }]
    });

    if (!media || width <= 0 || height <= 0) {
      pass.end();
      return;
    }

    const uniformBuffer = this.getUniformBuffer(`${layer.id}.${nodeId}.media_uniforms`, 16);
    const fitMap: Record<string, number> = { cover: 0, contain: 1, fill: 2 };
    const isMirrored = Boolean((source as any).mirror);
    const f32 = new Float32Array([fitMap[(source as any).objectFit] ?? 0, width / height, this.canvas.width / this.canvas.height, isMirrored ? 1 : 0]);
    this.device.queue.writeBuffer(uniformBuffer, 0, f32);

    if (media instanceof HTMLVideoElement && media.readyState >= 2) {
      try {
        const videoTex = this.device.importExternalTexture({ source: media });
        const bindGroup = this.device.createBindGroup({ layout: this.videoPipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uniformBuffer } }, { binding: 1, resource: videoTex }, { binding: 2, resource: this.sampler }] });
        pass.setPipeline(this.videoPipeline); pass.setBindGroup(0, bindGroup); pass.draw(3);
      } catch (e) { }
    } else if (media instanceof ImageBitmap) {
      let mediaTex = this.mediaTextures[nodeId];
      if (!mediaTex || mediaTex.width !== width || mediaTex.height !== height) {
        if (mediaTex) mediaTex.destroy();
        mediaTex = this.device.createTexture({ size: [width, height], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
        this.mediaTextures[nodeId] = mediaTex;
      }
      this.device.queue.copyExternalImageToTexture({ source: media }, { texture: mediaTex }, [width, height]);
      const bindGroup = this.device.createBindGroup({ layout: this.mediaPipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uniformBuffer } }, { binding: 1, resource: mediaTex.createView() }, { binding: 2, resource: this.sampler }] });
      pass.setPipeline(this.mediaPipeline); pass.setBindGroup(0, bindGroup); pass.draw(3);
    }
    pass.end();
  }

  private renderImageCueSource(layer: LayerState, nodeId: string, target: GPUTexture, _timeSec: number, commandEncoder: GPUCommandEncoder) {
    const src = (nodeId === 'source' ? layer.source : layer.effects.find(e => e.id === nodeId)) as ImageCueSource;
    if (!src) return;

    // Determine current and prev image URLs
    let currentUrl = src.currentImageUrl;
    if (!currentUrl) {
      if (src.playbackMode === 'directory') {
        currentUrl = src.files?.[src.activeDirIndex ?? 0];
      } else {
        const activeBank = src.banks?.[src.activeBankIndex ?? 0];
        if (activeBank && activeBank.images && activeBank.images.length > 0) {
          currentUrl = activeBank.images[activeBank.activeImageIndex ?? 0];
        }
      }
    }

    const mgr = ImageCueManager.getInstance();
    const bmpCurr = mgr.getBitmap(currentUrl);

    // If a transition is active and prevImageUrl exists, fetch it
    const prevUrl = src.prevImageUrl;
    const bmpPrev = (src.transitionType !== 'cut' && prevUrl) ? mgr.getBitmap(prevUrl) : null;

    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: target.createView(),
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: 'clear',
        storeOp: 'store'
      }]
    });

    const texKey = `${layer.id}.${nodeId}`;
    let texCurr = this.cueTexturesCurrent[texKey];
    if (!bmpCurr && !texCurr) {
      pass.end();
      return;
    }
    const wCurr = bmpCurr ? bmpCurr.width : texCurr.width;
    const hCurr = bmpCurr ? bmpCurr.height : texCurr.height;
    if (bmpCurr) {
      if (!texCurr || texCurr.width !== wCurr || texCurr.height !== hCurr) {
        if (texCurr) texCurr.destroy();
        texCurr = this.device.createTexture({
          size: [wCurr, hCurr],
          format: 'rgba8unorm',
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
        });
        this.cueTexturesCurrent[texKey] = texCurr;
        this.cueLastBitmapCurrent[texKey] = undefined as any;
      }
      if (this.cueLastBitmapCurrent[texKey] !== bmpCurr) {
        this.device.queue.copyExternalImageToTexture({ source: bmpCurr }, { texture: texCurr }, [wCurr, hCurr]);
        this.cueLastBitmapCurrent[texKey] = bmpCurr;
      }
    }
    /* unused block start:
      pass.end();
      return;
    }

    // (wCurr handled above)
    // (hCurr handled above)

    // Ensure current texture
    const texKey = `${layer.id}.${nodeId}`;
    let texCurr = this.cueTexturesCurrent[texKey];
    if (!texCurr || texCurr.width !== wCurr || texCurr.height !== hCurr) {
      if (texCurr) texCurr.destroy();
      texCurr = this.device.createTexture({
        size: [wCurr, hCurr],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
      });
      this.cueTexturesCurrent[texKey] = texCurr;
    }
    unused block end */

    // Ensure prev texture
    let texPrev = this.cueTexturesPrev[texKey];
    let wPrev = wCurr;
    let hPrev = hCurr;

    if (bmpPrev) {
      wPrev = bmpPrev.width;
      hPrev = bmpPrev.height;
      if (!texPrev || texPrev.width !== wPrev || texPrev.height !== hPrev) {
        if (texPrev) texPrev.destroy();
        texPrev = this.device.createTexture({
          size: [wPrev, hPrev],
          format: 'rgba8unorm',
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
        });
        this.cueTexturesPrev[texKey] = texPrev;
      }
      if (this.cueLastBitmapPrev[texKey] !== bmpPrev) {
        this.device.queue.copyExternalImageToTexture({ source: bmpPrev }, { texture: texPrev }, [wPrev, hPrev]);
        this.cueLastBitmapPrev[texKey] = bmpPrev;
      }
    } else {
      texPrev = texCurr;
    }

    // Transition progress
    let p = 1.0;
    if (src.transitionType !== 'cut' && src.transitionStartTime) {
      const elapsed = (Date.now() - src.transitionStartTime) / 1000;
      p = Math.min(1.0, elapsed / Math.max(0.001, src.transitionDuration || 0.5));
    }

    const fitMap: Record<string, number> = { fill: 0, cover: 1, contain: 2, center: 3 };
    const transMap: Record<string, number> = { cut: 0, crossfade: 1, fade_black: 2 };

    const uniformBuffer = this.getUniformBuffer(`${layer.id}.${nodeId}.cue_uniforms`, 32);
    const u32 = new Uint32Array(8);
    const f32 = new Float32Array(u32.buffer);

    u32[0] = fitMap[src.objectFit ?? 'fill'] ?? 0;
    u32[1] = transMap[src.transitionType ?? 'cut'] ?? 0;
    f32[2] = p;
    f32[3] = this.canvas.width / this.canvas.height;
    f32[4] = wCurr / hCurr;
    f32[5] = wPrev / hPrev;
    f32[6] = this.canvas.width / wCurr;
    f32[7] = this.canvas.width / wPrev;
    // f32[6..7] set above

    this.device.queue.writeBuffer(uniformBuffer, 0, u32.buffer);

    const bindGroup = this.device.createBindGroup({
      layout: this.imageCuePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer } },
        { binding: 1, resource: texCurr.createView() },
        { binding: 2, resource: texPrev.createView() },
        { binding: 3, resource: this.sampler }
      ]
    });

    pass.setPipeline(this.imageCuePipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3);
    pass.end();
  }

  private renderTextCueSource(layer: LayerState, nodeId: string, target: GPUTexture, commandEncoder: GPUCommandEncoder) {
    const src = (nodeId === 'source' ? layer.source : layer.effects.find(e => e.id === nodeId)) as TextCueSource;
    if (!src) return;

    let activeText = src.currentText;
    if (!activeText) {
      const activeBank = src.banks?.[src.activeBankIndex ?? 0];
      activeText = activeBank?.cards?.[activeBank?.activeCardIndex ?? 0]?.text ?? '';
    }

    const texKey = `${layer.id}.${nodeId}`;
    const w = Math.max(64, this.canvas.width || 1280);
    const h = Math.max(64, this.canvas.height || 720);
    const { canvas: textCanvas, dirty } = TextCueRenderer.getInstance().renderToCanvas(
      texKey,
      activeText || '',
      w,
      h,
      src.parseMarkdown !== false
    );

    let gpuTex = this.textCueTextures[texKey];
    let needsUpload = dirty;
    if (!gpuTex || gpuTex.width !== w || gpuTex.height !== h) {
      if (gpuTex) gpuTex.destroy();
      gpuTex = this.device.createTexture({
        size: [w, h],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
      });
      this.textCueTextures[texKey] = gpuTex;
      needsUpload = true;
    }

    if (needsUpload) {
      this.device.queue.copyExternalImageToTexture({ source: textCanvas }, { texture: gpuTex }, [w, h]);
    }

    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: target.createView(),
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: 'clear',
        storeOp: 'store'
      }]
    });

    const bindGroup = this.device.createBindGroup({
      layout: this.blitPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: gpuTex.createView() },
        { binding: 1, resource: this.sampler }
      ]
    });

    pass.setPipeline(this.blitPipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3);
    pass.end();
  }

  public getConnectedTextSource(layer: LayerState, nodeId: string, portName: string = 'text_in'): any {
    const edge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === portName);
    if (!edge) return null;
    if (edge.fromNodeId === 'source' && layer.source.type === 'TextCue') {
      const src = layer.source as TextCueSource;
      const activeBank = src.banks?.[src.activeBankIndex ?? 0];
      const resolvedText = (src.currentText && src.currentText.length > 0)
        ? src.currentText
        : (activeBank?.cards?.[activeBank?.activeCardIndex ?? 0]?.text ?? '');
      return { ...src, currentText: resolvedText };
    }
    const effect = layer.effects.find(e => e.id === edge.fromNodeId);
    if (!effect) return null;
    if (effect.type === 'TextCue') {
      const src = effect as TextCueSource;
      const activeBank = src.banks?.[src.activeBankIndex ?? 0];
      const resolvedText = (src.currentText && src.currentText.length > 0)
        ? src.currentText
        : (activeBank?.cards?.[activeBank?.activeCardIndex ?? 0]?.text ?? '');
      return { ...src, currentText: resolvedText };
    }
    if (effect.type === 'PoetrySequencer') {
      const ps = effect as PoetrySequencerEffect;
      const rt = SignalDispatcher.getInstance().getPoetrySequencerRuntime(layer.id, ps.id);
      return {
        ...ps,
        currentText: rt?.currentText ?? ps.currentText ?? '',
        prevText: rt?.prevText ?? '',
        stepCount: rt?.stepCount ?? ps.stepCount ?? 0,
      };
    }
    if (effect.type === 'BlackoutPoetry') {
      const bp = effect as BlackoutPoetryEffect;
      return {
        ...bp,
        currentText: bp.localText ?? '',
        stepCount: bp.seed ?? 1,
      };
    }
    if (effect.type === 'TextMaker') {
      const tm = effect as TextMakerEffect;
      const rt = this.textMakerRuntime.get(`${layer.id}.${tm.id}`);
      const durMs = Math.max(50, (tm.transitionDuration ?? 0.6) * 1000);
      const transitionProgress =
        tm.transitionMode === 'cut' || !rt?.lastStepTime
          ? 1.0
          : Math.min(1.0, (Date.now() - rt.lastStepTime) / durMs);
      return {
        ...tm,
        currentText: rt?.currentText ?? tm.localText ?? '',
        prevText: rt?.prevText ?? '',
        lastStepTime: rt?.lastStepTime ?? 0,
        stepCount: rt?.stepCount ?? 0,
        transitionMode: tm.transitionMode,
        transitionDuration: tm.transitionDuration,
        transitionProgress,
        styleRecipe: {
          fontFamily: tm.fontFamily,
          fontSize: tm.fontSize,
          stretchMode: tm.stretchMode,
          textAlign: tm.textAlign,
          letterSpacing: tm.letterSpacing,
          lineHeight: tm.lineHeight,
          allCaps: tm.allCaps,
          headerOverrideEnabled: tm.headerOverrideEnabled,
          headerScale: tm.headerScale,
          headerColor: tm.headerColor,
          textColor: tm.textColor,
          textColorB: tm.textColorB,
          colorFillMode: tm.colorFillMode,
          gradientDirection: tm.gradientDirection,
          colorCycleSpeed: tm.colorCycleSpeed,
          outlineEnabled: tm.outlineEnabled,
          outlineWidth: tm.outlineWidth,
          outlineColor: tm.outlineColor,
          shadowEnabled: tm.shadowEnabled,
          shadowAmount: tm.shadowAmount,
          shadowAngle: tm.shadowAngle,
          shadowColor: tm.shadowColor,
          extrudeEnabled: tm.extrudeEnabled,
          extrudeAmount: tm.extrudeAmount,
          extrudeAngle: tm.extrudeAngle,
          extrudeColor: tm.extrudeColor,
          glowEnabled: tm.glowEnabled,
          glowAmount: tm.glowAmount,
          glowColor: tm.glowMatchTextColor ? (tm.textColor || [1.0, 1.0, 1.0, 1.0]) : (tm.glowColor || [0.2, 0.7, 1.0, 1.0]),
          glowMatchTextColor: tm.glowMatchTextColor
        },
        stylizedTexture: this.getTextureForNode(tm.id, 'text_out')
      };
    }
    return null;
  }

  private renderTextMaker(
    layer: LayerState,
    nodeId: string,
    ef: TextMakerEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    const texKey = `${layer.id}.${nodeId}`;
    const extSource = this.getConnectedTextSource(layer, nodeId, 'text_in');
    const hasExt = extSource !== null;
    const incomingText: string = hasExt ? (extSource.currentText ?? '') : (ef.localText ?? '');
    const extStepCount: number = extSource?.stepCount ?? 0;

    let rt = this.textMakerRuntime.get(texKey);
    if (!rt) {
      rt = {
        currentText: incomingText,
        prevText: '',
        lastStepTime: 0,
        stepCount: 0,
        lastSeenExtStep: extStepCount,
        lastManualTrig: ef.manualTriggerTime ?? 0,
        lastWipeTrig: 0,
        scrollAccum: 0,
        lastTimeSec: timeSec,
        hadExternalText: hasExt
      };
      this.textMakerRuntime.set(texKey, rt);
    }

    const dt = Math.max(0, Math.min(0.1, timeSec - rt.lastTimeSec));
    rt.lastTimeSec = timeSec;
    rt.scrollAccum = (((rt.scrollAccum + dt * (ef.scrollSpeed ?? 0.4) * 0.25) % 1.0) + 1.0) % 1.0;

    const latestSignals = SignalDispatcher.getInstance().getLatestSignals(layer.id);
    const wipeTrigVal = latestSignals[`${nodeId}.wipe_trig`] ?? 0;
    const isWipeRising = wipeTrigVal > 0.5 && rt.lastWipeTrig <= 0.5;
    rt.lastWipeTrig = wipeTrigVal;

    const curManualTrig = ef.manualTriggerTime ?? 0;
    const isManualRising = curManualTrig > rt.lastManualTrig;
    rt.lastManualTrig = curManualTrig;

    if (hasExt !== rt.hadExternalText) {
      // Immediately override default localText when an external text source is connected or disconnected
      rt.hadExternalText = hasExt;
      rt.currentText = incomingText;
      rt.prevText = incomingText;
      rt.lastStepTime = 0;
      rt.lastSeenExtStep = extStepCount;
    } else if (incomingText !== rt.currentText || extStepCount !== rt.lastSeenExtStep) {
      rt.prevText = rt.currentText;
      rt.currentText = incomingText;
      rt.lastStepTime = Date.now();
      rt.stepCount += 1;
      rt.lastSeenExtStep = extStepCount;
    } else if (isWipeRising || isManualRising) {
      rt.lastStepTime = Date.now();
      rt.stepCount += 1;
      rt.scrollAccum = 0;
    }

    const durMs = Math.max(50, (ef.transitionDuration ?? 0.6) * 1000);
    const transitionProgress =
      ef.transitionMode === 'cut' || rt.lastStepTime === 0
        ? 1.0
        : Math.min(1.0, (Date.now() - rt.lastStepTime) / durMs);

    const w = Math.max(64, this.canvas.width || 1280);
    const h = Math.max(64, this.canvas.height || 720);

    const parseMarkdown = (ef.parseMarkdown !== false) && (extSource?.parseMarkdown !== false);
    const currGlyph = TextMakerRenderer.getInstance().renderGlyphMask(
      `${texKey}.curr`,
      rt.currentText,
      ef,
      w,
      h,
      transitionProgress,
      parseMarkdown
    );
    const prevGlyph = TextMakerRenderer.getInstance().renderGlyphMask(
      `${texKey}.prev`,
      rt.prevText,
      ef,
      w,
      h,
      1.0,
      parseMarkdown
    );

    let currGpuTex = this.textMakerCurrGlyphTex[texKey];
    let needCurrUpload = currGlyph.dirty;
    if (!currGpuTex || currGpuTex.width !== w || currGpuTex.height !== h) {
      if (currGpuTex) currGpuTex.destroy();
      currGpuTex = this.device.createTexture({
        size: [w, h],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
      });
      this.textMakerCurrGlyphTex[texKey] = currGpuTex;
      needCurrUpload = true;
    }
    if (needCurrUpload) {
      this.device.queue.copyExternalImageToTexture({ source: currGlyph.canvas }, { texture: currGpuTex }, [w, h]);
    }

    let prevGpuTex = this.textMakerPrevGlyphTex[texKey];
    let needPrevUpload = prevGlyph.dirty;
    if (!prevGpuTex || prevGpuTex.width !== w || prevGpuTex.height !== h) {
      if (prevGpuTex) prevGpuTex.destroy();
      prevGpuTex = this.device.createTexture({
        size: [w, h],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
      });
      this.textMakerPrevGlyphTex[texKey] = prevGpuTex;
      needPrevUpload = true;
    }
    if (needPrevUpload) {
      this.device.queue.copyExternalImageToTexture({ source: prevGlyph.canvas }, { texture: prevGpuTex }, [w, h]);
    }

    // ── STAGE 1: Render Stationary Stylized Plate (text_out) ──
    const plateTex = this.ensureTexture(nodeId, 'text_out');
    const s1 = new Float32Array(64);

    const transMap: Record<string, number> = {
      cut: 0,
      crossfade: 1,
      fade_out_in: 2,
      typewriter: 3,
      wipe_lr: 4,
      venetian: 5,
      slide_up: 6
    };
    const fillMap: Record<string, number> = {
      solid: 0,
      gradient: 1,
      color_cycle: 2,
      line_step: 3
    };
    const gradDirMap: Record<string, number> = {
      line_vertical: 0,
      block_vertical: 1,
      horizontal: 2
    };

    const aspect = w / h;
    const modGlow = Math.max(0, Math.min(1.5, this.getEffectiveParam(layer, nodeId, 'glow_cv', ef.glowAmount ?? 0.4, timeSec)));
    const modShadow = Math.max(0, Math.min(1.5, this.getEffectiveParam(layer, nodeId, 'shadow_cv', ef.shadowAmount ?? 0.45, timeSec)));
    const modExtrude = Math.max(0, Math.min(1.5, this.getEffectiveParam(layer, nodeId, 'extrude_cv', ef.extrudeAmount ?? 0.35, timeSec)));
    const modColorCv = this.getEffectiveParam(layer, nodeId, 'color_cv', 0.0, timeSec);
    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');

    // params0: [aspect, timeSec, transitionMode, transitionProgress]
    s1[0] = aspect;
    s1[1] = timeSec;
    s1[2] = transMap[ef.transitionMode ?? 'crossfade'] ?? 1;
    s1[3] = transitionProgress;

    // params1: [colorFillMode, gradientDir, colorCycleSpeed, colorCv]
    s1[4] = fillMap[ef.colorFillMode ?? 'solid'] ?? 0;
    s1[5] = gradDirMap[ef.gradientDirection ?? 'line_vertical'] ?? 0;
    s1[6] = ef.colorCycleSpeed ?? 0.5;
    s1[7] = modColorCv;

    // params2: [headerOverrideEnabled, headerSplitV, startV, lineStepV]
    s1[8] = (ef.headerOverrideEnabled || currGlyph.metrics.hasTopHeading) ? 1.0 : 0.0;
    s1[9] = currGlyph.metrics.headerSplitV;
    s1[10] = currGlyph.metrics.startV;
    s1[11] = currGlyph.metrics.lineStepV;

    // bounds: [minU, minV, maxU, maxV]
    s1.set(currGlyph.metrics.bounds, 12);

    // edgeFlags: [outlineEnabled, outlineWidth, shadowEnabled, shadowAmount]
    s1[16] = ef.outlineEnabled !== false ? 1.0 : 0.0;
    s1[17] = ef.outlineWidth ?? 0.25;
    s1[18] = ef.shadowEnabled !== false ? 1.0 : 0.0;
    s1[19] = modShadow;

    // edgeParams: [shadowAngleRad, extrudeEnabled, extrudeAmount, extrudeAngleRad]
    s1[20] = ((ef.shadowAngle ?? 135) * Math.PI) / 180.0;
    s1[21] = ef.extrudeEnabled ? 1.0 : 0.0;
    s1[22] = modExtrude;
    s1[23] = ((ef.extrudeAngle ?? 135) * Math.PI) / 180.0;

    // glowParams: [glowEnabled, glowAmount, useCustomPalette, palCount]
    s1[24] = ef.glowEnabled ? 1.0 : 0.0;
    s1[25] = modGlow;
    s1[26] = pal ? 1.0 : 0.0;
    s1[27] = pal ? pal.count : 0.0;

    // palMeta: [palInterpolation, lineCount, paletteReverse, 0]
    const interpOverrideMap: Record<string, number> = { linear: 0, step: 1, smooth: 2 };
    const effectiveInterp =
      ef.paletteInterpOverride && ef.paletteInterpOverride !== 'auto'
        ? (interpOverrideMap[ef.paletteInterpOverride] ?? 0)
        : (pal ? pal.interpolation : 0.0);
    s1[28] = effectiveInterp;
    s1[29] = currGlyph.metrics.lineCount;
    s1[30] = ef.paletteReverse ? 1.0 : 0.0;
    s1[31] = 0.0;

    s1.set(ef.textColor || [1, 1, 1, 1], 32);
    s1.set(ef.textColorB || [0.35, 0.75, 1, 1], 36);
    s1.set(ef.headerColor || [1, 0.85, 0.1, 1], 40);
    s1.set(ef.outlineColor || [0.05, 0.05, 0.08, 1], 44);
    s1.set(ef.shadowColor || [0, 0, 0, 0.85], 48);
    s1.set(ef.extrudeColor || [0.15, 0.25, 0.55, 1], 52);
    const effectiveGlow = ef.glowMatchTextColor ? (ef.textColor || [1, 1, 1, 1]) : (ef.glowColor || [0.2, 0.7, 1, 1]);
    s1.set(effectiveGlow, 56);

    // 60 base floats + 32 palColors + 8 palPositions + 4 cycleParams = 104 floats (416 bytes)
    const stage1FullBuf = this.getUniformBuffer(`${texKey}.stage1_full_uniforms`, 416);
    const s1Full = new Float32Array(104);
    s1Full.set(s1.subarray(0, 60), 0);

    if (pal) {
      for (let i = 0; i < 8; i++) {
        s1Full[60 + i * 4 + 0] = pal.colors[i][0];
        s1Full[60 + i * 4 + 1] = pal.colors[i][1];
        s1Full[60 + i * 4 + 2] = pal.colors[i][2];
        s1Full[60 + i * 4 + 3] = pal.colors[i][3];
      }
      for (let i = 0; i < 8; i++) {
        s1Full[92 + i] = pal.positions[i];
      }
    }

    const cyclePatternMap: Record<string, number> = {
      uniform: 0,
      vertical_up: 1,
      vertical_down: 2,
      horizontal_lr: 3,
      horizontal_rl: 4,
      per_line: 5,
      diagonal: 6
    };
    const cycleBlendMap: Record<string, number> = {
      smooth: 0,
      step: 1,
      ping_pong: 2
    };
    // cycleParams: [cyclePattern, cycleBlend, cycleSpread, paletteOffset]
    s1Full[100] = cyclePatternMap[ef.colorCyclePattern ?? 'uniform'] ?? 0;
    s1Full[101] = cycleBlendMap[ef.colorCycleBlend ?? 'smooth'] ?? 0;
    s1Full[102] = ef.colorCycleSpread ?? 0.35;
    s1Full[103] = ef.paletteOffset ?? 0.0;

    this.device.queue.writeBuffer(stage1FullBuf, 0, s1Full);

    const pass1 = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: plateTex.createView(),
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: 'clear',
        storeOp: 'store'
      }]
    });
    const bg1 = this.device.createBindGroup({
      layout: this.textMakerStage1Pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: stage1FullBuf } },
        { binding: 1, resource: currGpuTex.createView() },
        { binding: 2, resource: prevGpuTex.createView() },
        { binding: 3, resource: this.sampler }
      ]
    });
    pass1.setPipeline(this.textMakerStage1Pipeline);
    pass1.setBindGroup(0, bg1);
    pass1.draw(3);
    pass1.end();

    // ── STAGE 2: Layout Motion + Backdrop + Genlock/Internal BG + Analog CRT FX ──
    const matteTex = this.ensureTexture(nodeId, 'matte_out');
    const stage2Buf = this.getUniformBuffer(`${texKey}.stage2_uniforms`, 192);
    const s2 = new Float32Array(44);

    const layoutMap: Record<string, number> = {
      page: 0,
      lower_third: 1,
      roll: 2,
      crawl: 3
    };
    const backdropMap: Record<string, number> = {
      none: 0,
      tight_box: 1,
      full_banner: 2,
      line_strips: 3
    };
    const bgMap: Record<string, number> = {
      transparent: 0,
      solid: 1,
      gradient: 2,
      color_bars: 3
    };

    const zone = ef.snapZone ?? 4;
    const zoneCol = (zone % 3) - 1; // -1, 0, +1
    const zoneRow = Math.floor(zone / 3) - 1; // -1, 0, +1
    const snapX = zoneCol * 0.48;
    const snapY = zoneRow * 0.52;

    const modPosX = snapX + this.getEffectiveParam(layer, nodeId, 'pos_x_cv', ef.posX ?? 0.0, timeSec);
    const modPosY = snapY + this.getEffectiveParam(layer, nodeId, 'pos_y_cv', ef.posY ?? 0.0, timeSec);

    const videoInTex = this.getConnectedInputTexture(layer, nodeId, 'video_in');

    // layoutParams: [layoutMode, posX, posY, scrollOffset]
    s2[0] = layoutMap[ef.layoutMode ?? 'page'] ?? 0;
    s2[1] = modPosX;
    s2[2] = modPosY;
    s2[3] = rt.scrollAccum;

    // bounds: [minU, minV, maxU, maxV]
    s2.set(currGlyph.metrics.bounds, 4);

    // lineMetrics: [startV, lineStepV, lineCount, backdropMode]
    s2[8] = currGlyph.metrics.startV;
    s2[9] = currGlyph.metrics.lineStepV;
    s2[10] = currGlyph.metrics.lineCount;
    s2[11] = backdropMap[ef.backdropMode ?? 'none'] ?? 0;

    s2.set(ef.backdropColor || [0.05, 0.1, 0.35, 0.85], 12);
    s2.set(ef.backdropBorderColor || [1.0, 0.85, 0.1, 1.0], 16);

    // bgParams: [backdropBorderWidth, bgMode, hasVideoIn, aspect]
    s2[20] = ef.backdropBorderWidth ?? 0.3;
    s2[21] = bgMap[ef.bgMode ?? 'transparent'] ?? 0;
    s2[22] = videoInTex ? 1.0 : 0.0;
    s2[23] = aspect;

    s2.set(ef.bgColorA || [0.06, 0.08, 0.22, 1.0], 24);
    s2.set(ef.bgColorB || [0.02, 0.02, 0.06, 1.0], 28);

    // analogFlags: [analogFxMode (0=off, 1=on/all, 2=text_only), pixelateEnabled, chromaBleedEnabled, scanlinesEnabled]
    const fxMode = ef.analogFxMode ?? (ef.analogFxMaster === false ? 'off' : 'on');
    let fxModeVal = 1.0;
    if (fxMode === 'off') {
      fxModeVal = 0.0;
    } else if (fxMode === 'text_only') {
      fxModeVal = 2.0;
    } else {
      fxModeVal = 1.0;
    }
    s2[32] = fxModeVal;
    s2[33] = ef.pixelateEnabled !== false ? 1.0 : 0.0;
    s2[34] = ef.chromaBleedEnabled !== false ? 1.0 : 0.0;
    s2[35] = ef.scanlinesEnabled !== false ? 1.0 : 0.0;

    // analogAmounts: [pixelateAmount, chromaBleedAmount, scanlinesAmount, jitterAmount]
    s2[36] = ef.pixelateAmount ?? 0.3;
    s2[37] = ef.chromaBleedAmount ?? 0.35;
    s2[38] = ef.scanlinesAmount ?? 0.25;
    s2[39] = ef.jitterAmount ?? 0.2;

    // analogExtra: [jitterEnabled, noiseEnabled, noiseAmount, timeSec]
    s2[40] = ef.jitterEnabled ? 1.0 : 0.0;
    s2[41] = ef.noiseEnabled ? 1.0 : 0.0;
    s2[42] = ef.noiseAmount ?? 0.15;
    s2[43] = timeSec;

    this.device.queue.writeBuffer(stage2Buf, 0, s2);

    const pass2 = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: target.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          loadOp: 'clear',
          storeOp: 'store'
        },
        {
          view: matteTex.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store'
        }
      ]
    });
    const bg2 = this.device.createBindGroup({
      layout: this.textMakerStage2Pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: stage2Buf } },
        { binding: 1, resource: plateTex.createView() },
        { binding: 2, resource: (videoInTex ?? this.blankTexture).createView() },
        { binding: 3, resource: this.sampler }
      ]
    });
    pass2.setPipeline(this.textMakerStage2Pipeline);
    pass2.setBindGroup(0, bg2);
    pass2.draw(3);
    pass2.end();
  }

  private renderNoiseSource(layer: LayerState, nodeId: string, target: GPUTexture, timeSec: number, commandEncoder: GPUCommandEncoder) {
    const src = (nodeId === 'source' ? layer.source : layer.effects.find(e => e.id === nodeId)) as NoiseVideoSource;
    if (!src) return;

    const noiseTypeMap: Record<string, number> = { white: 0, perlin: 1, simplex: 2, ridged: 3, billow: 4, worley: 5, voronoi: 6, warped: 7, fbm: 1 };
    const uniformBuffer = this.getUniformBuffer(`${layer.id}.${nodeId}.noise_uniforms`, 256);
    const f32 = new Float32Array(64);

    f32[0] = this.getEffectiveParam(layer, nodeId, 'scale_cv', src.scale ?? 2.0, timeSec);
    f32[1] = this.getEffectiveParam(layer, nodeId, 'evolution_cv', src.evolution ?? 1.0, timeSec);
    f32[2] = this.getEffectiveParam(layer, nodeId, 'octaves_cv', src.octaves ?? 4, timeSec);
    f32[3] = this.getEffectiveParam(layer, nodeId, 'persistence_cv', src.persistence ?? 0.5, timeSec);
    f32[4] = this.getEffectiveParam(layer, nodeId, 'seed_cv', src.seed ?? 123, timeSec);
    f32[5] = this.getEffectiveParam(layer, nodeId, 'brightness_cv', src.brightness ?? 0, timeSec);
    f32[6] = this.getEffectiveParam(layer, nodeId, 'contrast_cv', src.contrast ?? 1, timeSec);
    f32[7] = timeSec * (src.flowSpeed ?? 1.0);

    const u32 = new Uint32Array(f32.buffer);
    u32[8] = noiseTypeMap[src.noiseType] ?? 0;
    u32[9] = src.autoAnimate ? 1 : 0;
    u32[10] = 0; // usePalette: 0 (grayscale noise)
    f32[11] = this.canvas.width / this.canvas.height;
    u32[12] = 0; // paletteCount
    u32[13] = 0; // interpolation
    f32[14] = 0; // pad0
    f32[15] = 0; // pad1

    this.device.queue.writeBuffer(uniformBuffer, 0, f32);

    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [{ view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }]
    });

    const bindGroup = this.device.createBindGroup({ layout: this.noiseSourcePipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uniformBuffer } }] });
    pass.setPipeline(this.noiseSourcePipeline); pass.setBindGroup(0, bindGroup); pass.draw(3);
    pass.end();
  }

  private rgbToHsl(r: number, g: number, b: number): [number, number, number] {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
        case g: h = ((b - r) / d + 2) / 6; break;
        case b: h = ((r - g) / d + 4) / 6; break;
      }
    }
    return [h, s, l];
  }

  private hslToRgb(h: number, s: number, l: number): [number, number, number] {
    if (s === 0) return [l, l, l];
    const hue2rgb = (p: number, q: number, t: number) => {
      let tNorm = t;
      if (tNorm < 0) tNorm += 1;
      if (tNorm > 1) tNorm -= 1;
      if (tNorm < 1 / 6) return p + (q - p) * 6 * tNorm;
      if (tNorm < 1 / 2) return q;
      if (tNorm < 2 / 3) return p + (q - p) * (2 / 3 - tNorm) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)];
  }

  private getConnectedPalette(layer: LayerState, nodeId: string, portName: string = 'palette_in'): {
    colors: number[][];
    positions: number[];
    count: number;
    interpolation: number;
  } | null {
    const edge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === portName);
    if (!edge) return null;
    const fromEffect = layer.effects.find(e => e.id === edge.fromNodeId);
    if (fromEffect && fromEffect.type === 'OpticalSensor') {
      const sigs = SignalDispatcher.getInstance().getLatestSignals(layer.id);
      const r = sigs[`${fromEffect.id}.r_out`] ?? 1.0;
      const g = sigs[`${fromEffect.id}.g_out`] ?? 1.0;
      const b = sigs[`${fromEffect.id}.b_out`] ?? 1.0;
      const colors = [[r, g, b, 1.0], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1]];
      const positions = new Array(8).fill(0);
      return { colors, positions, count: 1, interpolation: 0 };
    }
    const paletteEffect = fromEffect as ColorPaletteEffect | undefined;
    if (!paletteEffect || paletteEffect.type !== 'ColorPalette' || !paletteEffect.colors || paletteEffect.colors.length === 0) {
      return null;
    }
    const sigs = SignalDispatcher.getInstance().getLatestSignals(layer.id);

    // 1. If connection comes from a discrete color channel port (e.g. col_1_out .. col_8_out), return only that single color
    if (edge.fromPort && edge.fromPort.startsWith('col_')) {
      const slotNum = edge.fromPort.replace('col_', '').replace('_out', '');
      const singleStop = paletteEffect.colors.find(c => c.id === `c_${slotNum}`) ?? paletteEffect.colors[parseInt(slotNum, 10) - 1];
      if (singleStop && singleStop.active) {
        const col = [...singleStop.color];
        const cvVal = sigs[`${paletteEffect.id}.col_${slotNum}_cv`] ?? 0;
        if (cvVal !== 0) {
          const [h, s, l] = this.rgbToHsl(col[0], col[1], col[2]);
          const effectiveS = s < 0.1 ? 0.85 : s;
          const newH = ((h + cvVal * 0.5) % 1.0 + 1.0) % 1.0;
          const [modR, modG, modB] = this.hslToRgb(newH, effectiveS, l);
          col[0] = modR;
          col[1] = modG;
          col[2] = modB;
        }
        const colors = [col, [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1]];
        const positions = new Array(8).fill(0);
        return {
          colors,
          positions,
          count: 1, // Only this single color channel
          interpolation: 0
        };
      }
      return null;
    }

    // 2. Otherwise it's palette_out: return the full composite multi-stop gradient ramp
    const activeStops = paletteEffect.colors.filter(c => c.active);
    if (activeStops.length === 0) return null;

    const count = Math.min(8, activeStops.length);
    const colors: number[][] = [];

    const cycleVal = sigs[`${paletteEffect.id}.cycle_cv`] ?? 0;
    const spreadVal = sigs[`${paletteEffect.id}.spread_cv`] ?? 0;

    for (let i = 0; i < 8; i++) {
      if (i < count) {
        const stop = activeStops[i];
        const col = [...stop.color];
        const slotNum = stop.id.replace('c_', '');
        const cvVal = sigs[`${paletteEffect.id}.col_${slotNum}_cv`] ?? 0;
        if (cvVal !== 0) {
          const [h, s, l] = this.rgbToHsl(col[0], col[1], col[2]);
          const effectiveS = s < 0.1 ? 0.85 : s; // ensure hue sweep visibility on achromatic colors
          // cvVal swings hue across the spectrum while preserving luminance and saturation
          const newH = ((h + cvVal * 0.5) % 1.0 + 1.0) % 1.0;
          const [modR, modG, modB] = this.hslToRgb(newH, effectiveS, l);
          col[0] = modR;
          col[1] = modG;
          col[2] = modB;
        }
        colors.push(col);
      } else {
        colors.push([0, 0, 0, 1]);
      }
    }

    const positions = calculatePalettePositions(activeStops, spreadVal);

    // Apply cycle rotation to positions
    if (cycleVal !== 0) {
      for (let i = 0; i < count; i++) {
        positions[i] = ((positions[i] + cycleVal) % 1.0 + 1.0) % 1.0;
      }
      const paired = [];
      for (let i = 0; i < count; i++) {
        paired.push({ color: colors[i], pos: positions[i] });
      }
      paired.sort((a, b) => a.pos - b.pos);
      for (let i = 0; i < count; i++) {
        colors[i] = paired[i].color;
        positions[i] = paired[i].pos;
      }
    }

    const interpMap: Record<string, number> = { linear: 0, stepped: 1, smooth: 2 };
    const interpolation = interpMap[paletteEffect.interpolation ?? 'linear'] ?? 0;

    return { colors, positions, count, interpolation };
  }

  private renderRasterSynth(
    layer: LayerState,
    nodeId: string,
    ef: RasterSynthEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 336);

    const videoInTex = this.getConnectedInputTexture(layer, nodeId, 'video_in');
    const modVideoInTex = this.getConnectedInputTexture(layer, nodeId, 'mod_video_in');

    // Resolve optional audio_in bus (same bus resolution as Oscilloscope)
    const audioEdge = layer?.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
    let hasAudio = false;
    let waveform = new Float32Array(2048);
    if (audioEdge) {
      let busId = 'master';
      const sourceEffect = layer?.effects.find(e => e.id === audioEdge.fromNodeId);
      if (sourceEffect?.type === 'AudioSource') {
        busId = (sourceEffect as any).busId || 'master';
      } else if (
        audioEdge.fromNodeId === 'source' ||
        sourceEffect?.type === 'VideoFile' ||
        sourceEffect?.type === 'VideoURL' ||
        sourceEffect?.type === 'AudioFile' ||
        sourceEffect?.type === 'AudioInput' ||
        sourceEffect?.type === 'SystemAudio' ||
        sourceEffect?.type === 'AudioTransformer' ||
        sourceEffect?.type === 'AudioToCV'
      ) {
        const baseId = audioEdge.fromNodeId === 'source' ? layer.id : audioEdge.fromNodeId;
        busId = (audioEdge.fromPort === 'ch1_out' || audioEdge.fromPort === 'ch2_out')
          ? `${baseId}__${audioEdge.fromPort}`
          : baseId;
      }
      const busData = AudioEngine.getInstance().getBusData(busId);
      if (busData && busData.waveform) {
        waveform = busData.waveform;
        hasAudio = true;
      }
    }
    const audioStorageBuffer = this.getStorageBuffer(`${nodeId}.raster_audio`, waveform.byteLength);
    this.device.queue.writeBuffer(audioStorageBuffer, 0, waveform as any);

    // Handle sync_reset_trig (both CV trigger edge & UI button timestamp)
    const syncTs = ef.syncResetTrigger ?? 0;
    const prevSyncTs = this.rasterSynthLastSyncTs[nodeId] ?? 0;
    if (syncTs > prevSyncTs) {
      this.rasterSynthLastSyncTs[nodeId] = syncTs;
      this.rasterSynthResetTime[nodeId] = timeSec;
    }
    const resetTrigVal = this.getEffectiveParam(layer, nodeId, 'sync_reset_trig', 0.0, timeSec);
    const prevResetTrig = this.rasterSynthLastResetTrig[nodeId] ?? 0.0;
    if (resetTrigVal > 0.5 && prevResetTrig <= 0.5) {
      this.rasterSynthResetTime[nodeId] = timeSec;
    }
    this.rasterSynthLastResetTrig[nodeId] = resetTrigVal;
    const effectiveTime = Math.max(0.0, timeSec - (this.rasterSynthResetTime[nodeId] ?? 0.0));

    // Mode & enum mappings
    const inputModeMap: Record<string, number> = {
      auto: 0, standalone: 1, fm_mod: 2, sync_bend: 3, colorize: 4, ring_mod: 5
    };
    const colorStdMap: Record<string, number> = {
      ntsc: 0, pal: 1, rgb_matrix: 2, monochrome: 3
    };
    const rampMap: Record<string, number> = {
      h_v: 0, radial: 1, diamond: 2, parabolic: 3, bars: 4
    };
    const waveMap: Record<string, number> = {
      sine: 0, tri: 1, saw: 2, square: 3, staircase: 4
    };

    const aspect = target.width / Math.max(1, target.height);

    // Evaluate CV modulations
    const oscAFreq = Math.max(0.1, this.getEffectiveParam(layer, nodeId, 'h_freq_cv', ef.oscAFreq ?? 4.0, timeSec));
    const oscBFreq = Math.max(0.1, this.getEffectiveParam(layer, nodeId, 'v_freq_cv', ef.oscBFreq ?? 3.0, timeSec));
    const fmAmount = Math.max(0.0, this.getEffectiveParam(layer, nodeId, 'fm_cv', ef.fmAmount ?? 0.45, timeSec));
    const wavefold = Math.max(0.0, this.getEffectiveParam(layer, nodeId, 'fold_cv', ef.wavefold ?? 0.6, timeSec));
    const colorburstPhaseDeg = this.getEffectiveParam(layer, nodeId, 'phase_cv', ef.colorburstPhase ?? 0.0, timeSec);
    const syncCrush = Math.max(0.0, this.getEffectiveParam(layer, nodeId, 'sync_crush_cv', ef.syncCrush ?? 0.0, timeSec));

    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');

    const f32 = new Float32Array(84);
    // params0: [inputMode, colorStandard, hasVideoIn, hasModVideoIn]
    f32[0] = inputModeMap[ef.inputMode ?? 'auto'] ?? 0;
    f32[1] = colorStdMap[ef.colorStandard ?? 'ntsc'] ?? 0;
    f32[2] = videoInTex ? 1.0 : 0.0;
    f32[3] = modVideoInTex ? 1.0 : 0.0;

    // params1: [aspect, timeSec, hasAudio, phaseLock]
    f32[4] = aspect;
    f32[5] = effectiveTime;
    f32[6] = hasAudio ? 1.0 : 0.0;
    f32[7] = (ef.phaseLock ?? true) ? 1.0 : 0.0;

    // params2: [hSyncDetune, vSyncDetune, vBlankBar, syncCrush]
    f32[8] = ef.hSyncDetune ?? 0.0;
    f32[9] = ef.vSyncDetune ?? 0.0;
    f32[10] = ef.vBlankBar ?? 0.12;
    f32[11] = syncCrush;

    // params3: [lineSlip, rampMode, oscAWave, oscBWave]
    f32[12] = ef.lineSlip ?? 0.0;
    f32[13] = rampMap[ef.rampMode ?? 'h_v'] ?? 0;
    f32[14] = waveMap[ef.oscAWave ?? 'sine'] ?? 0;
    f32[15] = waveMap[ef.oscBWave ?? 'tri'] ?? 1;

    // params4: [oscAFreq, oscAAngleRad, oscASpeed, oscBFreq]
    f32[16] = oscAFreq;
    f32[17] = ((ef.oscAAngle ?? 0) * Math.PI) / 180.0;
    f32[18] = ef.oscASpeed ?? 0.35;
    f32[19] = oscBFreq;

    // params5: [oscBAngleRad, oscBSpeed, fmAmount, oscMix]
    f32[20] = ((ef.oscBAngle ?? 90) * Math.PI) / 180.0;
    f32[21] = ef.oscBSpeed ?? -0.2;
    f32[22] = fmAmount;
    f32[23] = ef.oscMix ?? 0.5;

    // params6: [comparatorThresh, comparatorSoftness, wavefold, wavefoldSymmetry]
    f32[24] = ef.comparatorThresh ?? 0.0;
    f32[25] = ef.comparatorSoftness ?? 0.08;
    f32[26] = wavefold;
    f32[27] = ef.wavefoldSymmetry ?? 0.0;

    // params7: [subcarrierFreq, colorburstPhaseRad, colorburstDrift, crossColor]
    f32[28] = ef.subcarrierFreq ?? 64.0;
    f32[29] = (colorburstPhaseDeg * Math.PI) / 180.0;
    f32[30] = ef.colorburstDrift ?? 0.15;
    f32[31] = ef.crossColor ?? 0.35;

    // params8: [chromaBandwidth, saturation, audioInject, usePalette]
    f32[32] = ef.chromaBandwidth ?? 0.65;
    f32[33] = ef.saturation ?? 1.2;
    f32[34] = ef.audioInject ?? 0.4;
    f32[35] = pal ? 1.0 : 0.0;

    // params9: [paletteCount, paletteInterp, texWidth, texHeight]
    f32[36] = pal ? pal.count : 0;
    f32[37] = pal ? pal.interpolation : 0;
    f32[38] = target.width;
    f32[39] = target.height;

    // params10: [wireInject, carrierDetune, 0, 0]
    f32[40] = ef.wireInject ?? 0.0;
    f32[41] = ef.carrierDetune ?? 0.0;
    f32[42] = 0.0;
    f32[43] = 0.0;

    if (pal) {
      for (let i = 0; i < 8; i++) {
        f32[44 + i * 4 + 0] = pal.colors[i][0];
        f32[44 + i * 4 + 1] = pal.colors[i][1];
        f32[44 + i * 4 + 2] = pal.colors[i][2];
        f32[44 + i * 4 + 3] = pal.colors[i][3];
        f32[76 + i] = pal.positions[i];
      }
    }

    this.device.queue.writeBuffer(uniformBuffer, 0, f32);

    // Ensure intermediate 1D baseband composite wire texture (rgba16float)
    let wireTex = this.rasterSynthWireTex[nodeId];
    if (!wireTex || wireTex.width !== target.width || wireTex.height !== target.height) {
      if (wireTex) wireTex.destroy();
      wireTex = this.device.createTexture({
        size: [target.width, target.height],
        format: 'rgba16float',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING
      });
      this.rasterSynthWireTex[nodeId] = wireTex;
    }

    // Pass 1: Composite Encoder + Analog Wire Manipulation -> wireTex
    const encodeLayout = this.effectLayouts.get('RasterSynthEncode') || this.rasterSynthEncodePipeline.getBindGroupLayout(0);
    const encodeBg = this.device.createBindGroup({
      layout: encodeLayout,
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer } },
        { binding: 1, resource: (videoInTex ?? this.blankTexture).createView() },
        { binding: 2, resource: (modVideoInTex ?? this.blankTexture).createView() },
        { binding: 3, resource: this.sampler },
        { binding: 4, resource: { buffer: audioStorageBuffer } },
      ]
    });
    const pass1 = commandEncoder.beginRenderPass({
      colorAttachments: [
        { view: wireTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }
      ]
    });
    pass1.setPipeline(this.rasterSynthEncodePipeline);
    pass1.setBindGroup(0, encodeBg);
    pass1.draw(3);
    pass1.end();

    // Pass 2: Quadrature NTSC/PAL Demodulator -> video_out + matte_out
    const decodeLayout = this.effectLayouts.get('RasterSynthDecode') || this.rasterSynthDecodePipeline.getBindGroupLayout(0);
    const decodeBg = this.device.createBindGroup({
      layout: decodeLayout,
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer } },
        { binding: 1, resource: wireTex.createView() },
        { binding: 2, resource: this.sampler },
      ]
    });
    const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
    const matteTex = this.ensureTexture(nodeId, 'matte_out');
    const pass2 = commandEncoder.beginRenderPass({
      colorAttachments: [
        { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
        { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' }
      ]
    });
    pass2.setPipeline(this.rasterSynthDecodePipeline);
    pass2.setBindGroup(0, decodeBg);
    pass2.draw(3);
    pass2.end();
  }

  private renderTubeYoke(
    layer: LayerState,
    nodeId: string,
    ef: TubeYokeEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 416);

    const videoInTex = this.getConnectedInputTexture(layer, nodeId, 'video_in');
    const displaceTex = this.getConnectedInputTexture(layer, nodeId, 'displace_in');

    // Resolve optional audio_in bus and downsample into 64 floats inside the uniform buffer
    const audioEdge = layer?.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
    let hasAudio = false;
    let waveform: Float32Array | null = null;
    if (audioEdge) {
      let busId = 'master';
      const sourceEffect = layer?.effects.find(e => e.id === audioEdge.fromNodeId);
      if (sourceEffect?.type === 'AudioSource') {
        busId = (sourceEffect as any).busId || 'master';
      } else if (
        audioEdge.fromNodeId === 'source' ||
        sourceEffect?.type === 'VideoFile' ||
        sourceEffect?.type === 'VideoURL' ||
        sourceEffect?.type === 'AudioFile' ||
        sourceEffect?.type === 'AudioInput' ||
        sourceEffect?.type === 'SystemAudio' ||
        sourceEffect?.type === 'AudioTransformer' ||
        sourceEffect?.type === 'AudioToCV'
      ) {
        const baseId = audioEdge.fromNodeId === 'source' ? layer.id : audioEdge.fromNodeId;
        busId = (audioEdge.fromPort === 'ch1_out' || audioEdge.fromPort === 'ch2_out')
          ? `${baseId}__${audioEdge.fromPort}`
          : baseId;
      }
      const busData = AudioEngine.getInstance().getBusData(busId);
      if (busData && busData.waveform) {
        waveform = busData.waveform;
        hasAudio = true;
      }
    }

    // Handle degauss_trig (UI button timestamp & CV trigger rising edge)
    const degTs = ef.degaussTrigger ?? 0;
    const prevDegTs = this.tubeYokeLastDegaussTs[nodeId] ?? 0;
    if (degTs > prevDegTs) {
      this.tubeYokeLastDegaussTs[nodeId] = degTs;
      this.tubeYokeDegaussStart[nodeId] = timeSec;
    }
    const degTrigVal = this.getEffectiveParam(layer, nodeId, 'degauss_trig', 0.0, timeSec);
    const prevDegTrig = this.tubeYokeLastDegaussTrig[nodeId] ?? 0.0;
    if (degTrigVal > 0.5 && prevDegTrig <= 0.5) {
      this.tubeYokeDegaussStart[nodeId] = timeSec;
    }
    this.tubeYokeLastDegaussTrig[nodeId] = degTrigVal;
    const degStart = this.tubeYokeDegaussStart[nodeId];
    const degaussAgeSec = degStart !== undefined ? Math.max(0.0, timeSec - degStart) : 99.0;

    // Mode mapping: 0=yoke_raster, 1=rutt_etra, 2=lissajous
    const modeMap: Record<string, number> = {
      yoke_raster: 0,
      rutt_etra: 1,
      lissajous: 2,
    };
    const modeNum = modeMap[ef.mode ?? 'yoke_raster'] ?? 0;

    // CV modulations
    const ruttDepth = this.getEffectiveParam(layer, nodeId, 'rutt_depth_cv', ef.ruttDepth ?? 0.55, timeSec);
    const collapseCv = Math.max(0.0, Math.min(1.0, this.getEffectiveParam(layer, nodeId, 'collapse_cv', 0.0, timeSec)));
    const rawYokeH = Math.max(0.015, this.getEffectiveParam(layer, nodeId, 'yoke_h_cv', ef.yokeHSize ?? 1.0, timeSec));
    const rawYokeV = Math.max(0.015, this.getEffectiveParam(layer, nodeId, 'yoke_v_cv', ef.yokeVSize ?? 1.0, timeSec));
    const yokeHSize = rawYokeH * (1.0 - collapseCv * 0.96);
    const yokeVSize = rawYokeV * (1.0 - collapseCv * 0.96);

    const m1X = Math.max(0.0, Math.min(1.0, this.getEffectiveParam(layer, nodeId, 'magnet_x_cv', ef.magnet1X ?? 0.5, timeSec)));
    const m1Y = Math.max(0.0, Math.min(1.0, this.getEffectiveParam(layer, nodeId, 'magnet_y_cv', ef.magnet1Y ?? 0.5, timeSec)));
    const m1Str = ef.magnet1Enabled !== false
      ? this.getEffectiveParam(layer, nodeId, 'magnet_str_cv', ef.magnet1Strength ?? 0.0, timeSec)
      : 0.0;
    const m2Str = ef.magnet2Enabled ? (ef.magnet2Strength ?? 0.0) : 0.0;

    const aspect = target.width / Math.max(1, target.height);
    const scanlineCount = Math.max(24, Math.min(200, Math.round(ef.scanlineCount ?? 96)));

    const f32 = new Float32Array(104);
    // params0: [mode, hasVideoIn, hasDisplaceIn, hasAudio]
    f32[0] = modeNum;
    f32[1] = videoInTex ? 1.0 : 0.0;
    f32[2] = displaceTex ? 1.0 : 0.0;
    f32[3] = hasAudio ? 1.0 : 0.0;

    // params1: [aspect, timeSec, degaussAgeSec, degaussStrength]
    f32[4] = aspect;
    f32[5] = timeSec;
    f32[6] = degaussAgeSec;
    f32[7] = ef.degaussStrength ?? 0.85;

    // params2: [ruttDepth, scanlineCount, beamThickness, beamIntensity]
    f32[8] = ruttDepth;
    f32[9] = scanlineCount;
    f32[10] = ef.beamThickness ?? 1.0;
    f32[11] = ef.beamIntensity ?? 1.35;

    // params3: [pitchRad, yawRad, rollRad, zoom]
    f32[12] = ((ef.pitch ?? 28) * Math.PI) / 180.0;
    f32[13] = ((ef.yaw ?? -12) * Math.PI) / 180.0;
    f32[14] = ((ef.roll ?? 0) * Math.PI) / 180.0;
    f32[15] = ef.zoom ?? 1.0;

    // params4: [yokeHSize, yokeVSize, yokeRotateRad, keystone]
    f32[16] = yokeHSize;
    f32[17] = yokeVSize;
    f32[18] = ((ef.yokeRotate ?? 0) * Math.PI) / 180.0;
    f32[19] = ef.keystone ?? 0.0;

    // params5: [pincushion, coilCrosstalk, audioYokeH, audioYokeV]
    f32[20] = ef.pincushion ?? 0.0;
    f32[21] = ef.coilCrosstalk ?? 0.0;
    f32[22] = ef.audioYokeH ?? 0.35;
    f32[23] = ef.audioYokeV ?? 0.35;

    // params6: [convergence, purityShift, verticalLinesFlag, 0]
    f32[24] = ef.convergence ?? 0.15;
    f32[25] = ef.purityShift ?? 1.0;
    f32[26] = ef.verticalLines ? 1.0 : 0.0;
    f32[27] = 0.0;

    // params7: [magnet1X, magnet1Y, magnet1Strength, magnet1Radius]
    f32[28] = m1X;
    f32[29] = m1Y;
    f32[30] = m1Str;
    f32[31] = ef.magnet1Radius ?? 0.35;

    // params8: [magnet2X, magnet2Y, magnet2Strength, magnet2Radius]
    f32[32] = ef.magnet2X ?? 0.72;
    f32[33] = ef.magnet2Y ?? 0.38;
    f32[34] = m2Str;
    f32[35] = ef.magnet2Radius ?? 0.3;

    // params9: [texWidth, texHeight, 0, 0]
    f32[36] = target.width;
    f32[37] = target.height;
    f32[38] = 0.0;
    f32[39] = 0.0;

    // Pack 64 downsampled audio waveform samples at indices 40..103
    if (waveform && waveform.length > 0) {
      const step = waveform.length / 64;
      for (let i = 0; i < 64; i++) {
        const idx = Math.min(waveform.length - 1, Math.floor(i * step));
        f32[40 + i] = waveform[idx];
      }
    }

    this.device.queue.writeBuffer(uniformBuffer, 0, f32);

    const layout = this.effectLayouts.get('TubeYoke') || this.tubeYokeRasterPipeline.getBindGroupLayout(0);
    const bg = this.device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer } },
        { binding: 1, resource: (videoInTex ?? this.blankTexture).createView() },
        { binding: 2, resource: (displaceTex ?? this.blankTexture).createView() },
        { binding: 3, resource: this.sampler },
      ]
    });

    const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
    const matteTex = this.ensureTexture(nodeId, 'matte_out');

    if (modeNum === 1) {
      // Rutt-Etra 3D Scanline Synthesizer (opaque black glass + additive phosphor ribbons)
      const totalLines = ef.verticalLines ? scanlineCount * 2 : scanlineCount;
      const pass = commandEncoder.beginRenderPass({
        colorAttachments: [
          { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' },
          { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' }
        ]
      });
      pass.setPipeline(this.tubeYokeRuttPipeline);
      pass.setBindGroup(0, bg);
      pass.draw(160 * 6, totalLines);
      pass.end();
    } else {
      // Continuous CRT Yoke / Lissajous Raster
      const pass = commandEncoder.beginRenderPass({
        colorAttachments: [
          { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
          { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' }
        ]
      });
      pass.setPipeline(this.tubeYokeRasterPipeline);
      pass.setBindGroup(0, bg);
      pass.draw(3);
      pass.end();
    }
  }

  private renderColorNoise(layer: LayerState, nodeId: string, target: GPUTexture, timeSec: number, commandEncoder: GPUCommandEncoder) {
    const source = (nodeId === 'source') ? layer.source as ColorNoiseSource : layer.effects.find(e => e.id === nodeId) as any as ColorNoiseSource;
    const pipeline = this.colorNoisePipeline;
    const uniformBuffer = this.getUniformBuffer(`${nodeId}.uniforms`, 256);

    const noiseTypeMap: Record<string, number> = { white: 0, perlin: 1, simplex: 2, ridged: 3, billow: 4, worley: 5, voronoi: 6, warped: 7 };

    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
    const f32 = new Float32Array(64);
    f32[0] = this.getEffectiveParam(layer, nodeId, 'scale_cv', source.scale, timeSec);
    f32[1] = this.getEffectiveParam(layer, nodeId, 'evolution_cv', source.evolution, timeSec);
    f32[2] = this.getEffectiveParam(layer, nodeId, 'octaves_cv', source.octaves, timeSec);
    f32[3] = this.getEffectiveParam(layer, nodeId, 'persistence_cv', source.persistence, timeSec);
    f32[4] = this.getEffectiveParam(layer, nodeId, 'seed_cv', source.seed, timeSec);
    f32[5] = this.getEffectiveParam(layer, nodeId, 'brightness_cv', source.brightness, timeSec);
    f32[6] = this.getEffectiveParam(layer, nodeId, 'contrast_cv', source.contrast, timeSec);
    f32[7] = timeSec * source.flowSpeed;

    const u32 = new Uint32Array(f32.buffer);
    u32[8] = noiseTypeMap[source.noiseType] || 0;
    u32[9] = source.autoAnimate ? 1 : 0;
    u32[10] = pal ? 1 : 0; // usePalette: 0 = default procedural RGB noise, 1 = custom palette
    f32[11] = this.canvas.width / this.canvas.height;
    u32[12] = pal ? pal.count : 0;
    u32[13] = pal ? pal.interpolation : 0;
    f32[14] = 0;
    f32[15] = 0;

    if (pal) {
      for (let i = 0; i < 8; i++) {
        f32[16 + i * 4 + 0] = pal.colors[i][0];
        f32[16 + i * 4 + 1] = pal.colors[i][1];
        f32[16 + i * 4 + 2] = pal.colors[i][2];
        f32[16 + i * 4 + 3] = pal.colors[i][3];
      }
      for (let i = 0; i < 8; i++) {
        f32[48 + i] = pal.positions[i];
      }
    }

    this.device.queue.writeBuffer(uniformBuffer, 0, f32);

    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: target.createView(),
        clearValue: { r: 0, g: 0, b: 0, a: 1 },
        loadOp: 'clear',
        storeOp: 'store'
      }]
    });

    const bindGroup = this.device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniformBuffer } }]
    });

    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3);
    pass.end();
  }

  private getSignalValue(layer: LayerState, nodeId: string, portId: string, defaultValue: number): number {
    const signals = SignalDispatcher.getInstance().getLatestSignals(layer.id);
    return signals[`${nodeId}.${portId}`] ?? defaultValue;
  }

  private renderCanvasBackground(
    layer: LayerState,
    nodeId: string,
    ef: CanvasBackgroundEffect,
    target: GPUTexture,
    _timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    const uniformBuffer = this.getUniformBuffer(`${layer.id}.${nodeId}.bg_uniforms`, 288);
    const buf = new ArrayBuffer(288);
    const f32 = new Float32Array(buf);
    const u32 = new Uint32Array(buf);

    f32.set(ef.colorA, 0);
    f32.set(ef.colorB, 4);
    f32.set(ef.colorC, 8);

    const modeMap: Record<string, number> = { solid: 0, linear: 1, radial: 2 };
    u32[12] = modeMap[ef.mode] ?? 1;
    u32[13] = ef.useThreeColors ? 1 : 0;

    const angleMod = this.getSignalValue(layer, nodeId, 'angle_cv', 0);
    const totalAngleDeg = (ef.angle ?? 0) + angleMod * 360.0;
    const angleRad = (totalAngleDeg * Math.PI) / 180.0;
    f32[14] = angleRad;

    const spreadMod = this.getSignalValue(layer, nodeId, 'spread_cv', 0);
    const spread = Math.max(0.01, Math.min(0.99, (ef.spread ?? 0.5) + spreadMod * 0.49));
    f32[15] = spread;

    f32[16] = ef.radialCenterX ?? 0.5;
    f32[17] = ef.radialCenterY ?? 0.5;
    f32[18] = Math.max(0.001, ef.radialRadius ?? 0.7);

    const lumaModSig = this.getSignalValue(layer, nodeId, 'luma_cv', 0);
    const totalLuma = Math.max(-1.0, Math.min(1.0, (ef.luma ?? 0) + lumaModSig));
    f32[19] = totalLuma;

    const chromaModSig = this.getSignalValue(layer, nodeId, 'chroma_cv', 0);
    const totalChroma = Math.max(-1.0, Math.min(1.0, (ef.chroma ?? 0) + chromaModSig));
    f32[20] = totalChroma;

    f32[21] = this.canvas.width / this.canvas.height;

    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
    u32[22] = pal ? 1 : 0; // useCustomPalette
    u32[23] = pal ? pal.count : 0;
    u32[24] = pal ? pal.interpolation : 0;
    f32[25] = 0;
    f32[26] = 0;
    f32[27] = 0;

    if (pal) {
      for (let i = 0; i < 8; i++) {
        f32[28 + i * 4 + 0] = pal.colors[i][0];
        f32[28 + i * 4 + 1] = pal.colors[i][1];
        f32[28 + i * 4 + 2] = pal.colors[i][2];
        f32[28 + i * 4 + 3] = pal.colors[i][3];
      }
      for (let i = 0; i < 8; i++) {
        f32[60 + i] = pal.positions[i];
      }
    }

    this.device.queue.writeBuffer(uniformBuffer, 0, buf);

    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: target.createView(),
        clearValue: { r: 0, g: 0, b: 0, a: 1 },
        loadOp: 'clear',
        storeOp: 'store'
      }]
    });

    const bindGroup = this.device.createBindGroup({
      layout: this.canvasBackgroundPipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniformBuffer } }]
    });

    pass.setPipeline(this.canvasBackgroundPipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3);
    pass.end();
  }

  private renderSpokenWordVisualizer(layer: LayerState, nodeId: string, target: GPUTexture, timeSec: number, commandEncoder: GPUCommandEncoder) {
    const ef = layer.effects.find(e => e.id === nodeId) as SpokenWordVisualizerEffect;
    if (!ef) return;

    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [{ view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }]
    });

    const uniformBuffer = this.getUniformBuffer(`${layer.id}.${nodeId}.spoken_uniforms`, 64);
    const buf = new ArrayBuffer(64);
    const u32 = new Uint32Array(buf);
    const f32 = new Float32Array(buf);

    const modeMap: Record<string, number> = { Constellation: 0, FlowingRibbon: 1, RadialWaterfall: 2 };
    const palMap: Record<string, number> = { vibrant: 0, neon: 1, cyber: 1, warm: 2, fire: 2, monochrome: 3 };

    const sigs = SignalDispatcher.getInstance().getLatestSignals(layer.id);
    const cadence = Math.max(0, Math.min(1, sigs[`${nodeId}.cadence_out`] ?? 0));
    const phaseKey = `${layer.id}.${nodeId}`;
    const pState = this.spokenWordPhases.get(phaseKey) ?? { phase: 0, lastTime: timeSec };
    const dt = timeSec >= pState.lastTime ? Math.min(0.1, timeSec - pState.lastTime) : 0;
    pState.phase += dt * (1.0 + cadence * 1.2);
    pState.lastTime = timeSec;
    this.spokenWordPhases.set(phaseKey, pState);

    u32[0] = modeMap[ef.renderMode] ?? 0;
    f32[1] = this.canvas.width / this.canvas.height;
    f32[2] = pState.phase;

    f32[3] = sigs[`${nodeId}.envelope_out`] ?? 0;
    f32[4] = cadence;
    f32[5] = sigs[`${nodeId}.timbre_brightness`] ?? 0;
    f32[6] = sigs[`${nodeId}.timbre_flatness`] ?? 0;
    f32[7] = sigs[`${nodeId}.pitch_hz`] ?? 0;
    f32[8] = sigs[`${nodeId}.pitch_midi`] ?? 0.5;
    f32[9] = sigs[`${nodeId}.stability`] ?? 0;
    f32[10] = sigs[`${nodeId}.formant_f1`] ?? 500;
    f32[11] = sigs[`${nodeId}.formant_f2`] ?? 1500;
    f32[12] = sigs[`${nodeId}.vowel_x`] ?? 0.5;
    f32[13] = sigs[`${nodeId}.vowel_y`] ?? 0.5;
    f32[14] = sigs[`${nodeId}.onset_pulse`] ?? 0;
    u32[15] = palMap[ef.colorPalette?.toLowerCase()] ?? 0;

    this.device.queue.writeBuffer(uniformBuffer, 0, buf);
    const bindGroup = this.device.createBindGroup({
      layout: this.spokenWordPipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniformBuffer } }]
    });

    pass.setPipeline(this.spokenWordPipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3);
    pass.end();
  }

  private getFeedbackTexture(layerId: string): GPUTexture {
    return this.getPrevFrameFBO(layerId);
  }

  private renderParticleCloud(
    layer: LayerState,
    nodeId: string,
    ef: ParticleCloudEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    const count = Math.max(100, Math.min(100000, Math.floor(ef.particleCount || 20000)));
    const bufferSize = count * 32; // 32 bytes per Particle struct (8 floats)
    const bufKeyA = `${layer.id}.${nodeId}.particles_a`;
    const bufKeyB = `${layer.id}.${nodeId}.particles_b`;

    const bufferA = this.getStorageBuffer(bufKeyA, bufferSize);
    const bufferB = this.getStorageBuffer(bufKeyB, bufferSize);

    // Initialize particles on first run or if count changed
    const initKey = `${layer.id}.${nodeId}.${count}`;
    if (!this.particleInitDone.has(initKey)) {
      const initialData = new Float32Array(count * 8);
      const rad = ef.emitterRadius || 0.1;
      for (let i = 0; i < count; i++) {
        const base = i * 8;
        const angle = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * rad;
        initialData[base + 0] = (ef.emitterX || 0) + Math.cos(angle) * r;
        initialData[base + 1] = (ef.emitterY || 0) + Math.sin(angle) * r;
        const speed = (0.2 + Math.random() * 0.5) * (ef.speed || 0.8);
        initialData[base + 2] = Math.cos(angle) * speed;
        initialData[base + 3] = Math.sin(angle) * speed;
        const maxL = Math.max(0.5, (ef.lifetime || 3.0) * (0.6 + 0.8 * Math.random()));
        initialData[base + 4] = maxL * Math.random();
        initialData[base + 5] = maxL;
        initialData[base + 6] = 0.5 + Math.random() * 0.8;
        initialData[base + 7] = Math.random();
      }
      this.device.queue.writeBuffer(bufferA, 0, initialData);
      this.device.queue.writeBuffer(bufferB, 0, initialData);
      this.particleInitDone.add(initKey);
      this.particlePingPong.set(nodeId, 0);
    }

    // Ping-pong buffer selection
    const curPing = this.particlePingPong.get(nodeId) ?? 0;
    const inBuf = curPing === 0 ? bufferA : bufferB;
    const outBuf = curPing === 0 ? bufferB : bufferA;
    this.particlePingPong.set(nodeId, 1 - curPing);

    // Timing
    const prevTime = this.particleLastTime.get(nodeId) ?? timeSec;
    const dt = Math.min(0.066, Math.max(0.001, timeSec - prevTime));
    this.particleLastTime.set(nodeId, timeSec);

    // Signals & Triggers
    const latestSignals = SignalDispatcher.getInstance().getLatestSignals(layer.id);
    const trigVal = latestSignals[`${nodeId}.trigger_in`] ?? 0;
    const lastTrig = this.lastTriggerVals.get(`${nodeId}.trigger_in`) ?? 0;
    const curManualBurst = ef.burstTriggerTime ?? 0;
    const lastManualBurst = this.lastTriggerVals.get(`${nodeId}.manualBurst`) ?? 0;
    const isBurstRising = (trigVal > 0.5 && lastTrig <= 0.5) || (curManualBurst > lastManualBurst);
    this.lastTriggerVals.set(`${nodeId}.trigger_in`, trigVal);
    this.lastTriggerVals.set(`${nodeId}.manualBurst`, curManualBurst);

    const resetVal = latestSignals[`${nodeId}.reset_in`] ?? 0;
    const curManualReset = ef.resetTriggerTime ?? 0;
    const lastManualReset = this.lastTriggerVals.get(`${nodeId}.manualReset`) ?? 0;
    const isResetRising = (resetVal > 0.5) || (curManualReset > lastManualReset);
    this.lastTriggerVals.set(`${nodeId}.manualReset`, curManualReset);

    if (isResetRising) {
      this.particleInitDone.delete(initKey);
    }

    // Audio reactivity
    let audioBass = 0.0;
    if (ef.audioReactivity !== false) {
      const edge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
      let busId = 'master';
      if (edge) {
        const sourceEffect = layer.effects.find(e => e.id === edge.fromNodeId);
        if (sourceEffect?.type === 'AudioSource') busId = (sourceEffect as any).busId || 'master';
        else if (edge.fromNodeId === 'source' || sourceEffect?.type === 'VideoFile' || sourceEffect?.type === 'AudioFile' || sourceEffect?.type === 'AudioInput' || sourceEffect?.type === 'SystemAudio') {
          const baseId = edge.fromNodeId === 'source' ? layer.id : edge.fromNodeId;
          busId = (edge.fromPort === 'ch1_out' || edge.fromPort === 'ch2_out') ? `${baseId}__${edge.fromPort}` : baseId;
        }
      }
      const busData = AudioEngine.getInstance().getBusData(busId);
      if (busData) {
        audioBass = (busData.bands?.bass || busData.peak || 0) * (ef.audioSensitivity ?? 1.0);
      }
    }

    // Effective modulated params
    const modSpeed = this.getEffectiveParam(layer, nodeId, 'speed_cv', ef.speed ?? 0.8, timeSec);
    const modTurb = this.getEffectiveParam(layer, nodeId, 'turbulence_cv', ef.turbulence ?? 1.0, timeSec);
    const modPointSize = this.getEffectiveParam(layer, nodeId, 'size_cv', ef.pointSize ?? 4.0, timeSec);
    const modGrav = this.getEffectiveParam(layer, nodeId, 'gravity_cv', ef.gravityY ?? 0.0, timeSec);
    const colorMod = this.getEffectiveParam(layer, nodeId, 'color_cv', 0, timeSec);

    const emitterShapeMap: Record<string, number> = { point: 0, ring: 1, disc: 2, line: 3 };
    const paletteMap: Record<string, number> = { neon: 0, fire: 1, aurora: 2, electric: 3, starlight: 4, spectrum: 5 };

    const aspect = target.width / target.height;

    // 1. Write Compute Uniforms
    const computeUniformBuffer = this.getUniformBuffer(`${nodeId}.compute_uniforms`, 64);
    this.device.queue.writeBuffer(computeUniformBuffer, 0, new Float32Array([
      dt,
      timeSec,
      modSpeed,
      ef.spread ?? 0.5,
      modTurb,
      ef.noiseFreq ?? 1.2,
      count,
      emitterShapeMap[ef.emitterShape ?? 'point'] ?? 0,
      ef.emitterRadius ?? 0.1,
      ef.emitterX ?? 0.0,
      ef.emitterY ?? 0.0,
      ef.gravityX ?? 0.0,
      modGrav,
      isBurstRising ? 1.0 : 0.0,
      audioBass,
      aspect
    ]));

    // 2. Compute Pass
    const computeBindGroup = this.device.createBindGroup({
      layout: this.particleComputePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: computeUniformBuffer } },
        { binding: 1, resource: { buffer: inBuf } },
        { binding: 2, resource: { buffer: outBuf } }
      ]
    });

    const computePass = commandEncoder.beginComputePass();
    computePass.setPipeline(this.particleComputePipeline);
    computePass.setBindGroup(0, computeBindGroup);
    computePass.dispatchWorkgroups(Math.ceil(count / 64));
    computePass.end();

    // 3. Render Pass
    const renderUniformBuffer = this.getUniformBuffer(`${nodeId}.render_uniforms`, 256);
    const basePaletteIdx = paletteMap[ef.colorPalette ?? 'neon'] ?? 0;
    const finalPaletteIdx = (basePaletteIdx + colorMod * 6.0 + 60.0) % 6.0;

    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
    const renderF32 = new Float32Array(64);
    renderF32[0] = aspect;
    renderF32[1] = finalPaletteIdx;
    renderF32[2] = modPointSize;
    renderF32[3] = 1.0;
    renderF32[4] = pal ? 1.0 : 0.0; // useCustomPalette
    renderF32[5] = pal ? pal.count : 0.0;
    renderF32[6] = pal ? pal.interpolation : 0.0;
    renderF32[7] = 0.0;

    if (pal) {
      for (let i = 0; i < 8; i++) {
        renderF32[8 + i * 4 + 0] = pal.colors[i][0];
        renderF32[8 + i * 4 + 1] = pal.colors[i][1];
        renderF32[8 + i * 4 + 2] = pal.colors[i][2];
        renderF32[8 + i * 4 + 3] = pal.colors[i][3];
      }
      for (let i = 0; i < 8; i++) {
        renderF32[40 + i] = pal.positions[i];
      }
    }

    this.device.queue.writeBuffer(renderUniformBuffer, 0, renderF32);

    const renderPipeline = ef.blendMode === 'alpha' ? this.particleRenderAlphaPipeline : this.particleRenderAdditivePipeline;

    const renderBindGroup = this.device.createBindGroup({
      layout: renderPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: renderUniformBuffer } },
        { binding: 1, resource: { buffer: outBuf } }
      ]
    });

    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: target.createView(),
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: 'clear',
        storeOp: 'store'
      }]
    });

    pass.setPipeline(renderPipeline);
    pass.setBindGroup(0, renderBindGroup);
    pass.draw(6, count);
    pass.end();
  }

  private renderGrassField(
    layer: LayerState,
    nodeId: string,
    ef: GrassFieldEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    const prevTime = this.grassLastTime.get(nodeId) ?? timeSec;
    const dt = Math.min(0.1, Math.max(0.001, timeSec - prevTime));
    this.grassLastTime.set(nodeId, timeSec);

    const totalBlades = 16384;
    const bladeByteSize = 80;
    const bufferSize = totalBlades * bladeByteSize;

    const ping = this.grassPingPong.get(nodeId) ?? 0;
    const inBufKey = `${nodeId}.grass_v3_buf_${ping}`;
    const outBufKey = `${nodeId}.grass_v3_buf_${1 - ping}`;
    const inBuf = this.getStorageBuffer(inBufKey, bufferSize);
    const outBuf = this.getStorageBuffer(outBufKey, bufferSize);
    this.grassPingPong.set(nodeId, 1 - ping);

    const dustCount = 2048;
    const dustByteSize = 48;
    const dustBuf = this.getStorageBuffer(`${nodeId}.grass_dust_buf`, dustCount * dustByteSize);

    // 1. Audio Connection & DSP Extraction
    const audioEngine = AudioEngine.getInstance();
    const { isAudioConnected, busId, busData } = this.resolveConnectedAudioBus(layer, nodeId);

    const audioRms = busData?.rms ?? 0;
    const audioPeak = busData?.peak ?? 0;
    const busBass = busData?.bands?.bass ?? 0;
    const audioOnset = busData?.onset ?? false;

    // Band-limited RMS envelope for organic growth & germination rate
    const { minHz: growthMinHz, maxHz: growthMaxHz } = resolveGrowthBandHz(ef.growthBandPreset, ef.growthBandTune);
    const bandGain = Math.max(0.1, Math.min(4.0, ef.growthBandGain ?? 1.0));
    const rawBandEnergy = isAudioConnected ? audioEngine.getBandEnergyHz(busId, growthMinHz, growthMaxHz) : 0;
    const drivenBand = Math.min(1.0, rawBandEnergy * bandGain);
    const prevBandEnv = this.grassBandEnv.get(nodeId) ?? 0.0;
    const envCoeff = drivenBand > prevBandEnv ? (1.0 - Math.exp(-dt * 10.0)) : (1.0 - Math.exp(-dt * 2.2));
    const bandEnv = prevBandEnv + (drivenBand - prevBandEnv) * envCoeff;
    this.grassBandEnv.set(nodeId, bandEnv);

    // Sub-bass & bass energy for wind gusts
    const bassBandEnergy = isAudioConnected
      ? audioEngine.getBandEnergyHz(busId, GRASS_BASS_WIND_RANGE.minHz, GRASS_BASS_WIND_RANGE.maxHz)
      : 0;
    const audioBass = Math.max(bassBandEnergy, busBass * 0.85);

    // Leaky energy accumulator scaled cleanly by band RMS envelope
    let accum = this.grassGrowthAccum.get(nodeId) ?? 0.0;
    const growthRate = Math.max(0.01, ef.growthRate ?? 1.0);
    const gateThreshold = 0.025;
    const isBandActive = isAudioConnected && (bandEnv > gateThreshold || audioRms > 0.03);

    if (isAudioConnected) {
      if (bandEnv > gateThreshold) {
        const chargeSpeed = 0.42 * growthRate;
        accum = Math.min(1.0, accum + (0.18 + 0.82 * bandEnv) * chargeSpeed * dt);
      } else {
        const baseLifetime = Math.max(2.0, ef.lifetimeDuration ?? 10.0);
        const decaySpeed = (ef.timerDecayEnabled !== false) ? (1.0 / baseLifetime) : 0.06;
        accum = Math.max(0.0, accum - decaySpeed * dt);
      }
      this.grassGrowthAccum.set(nodeId, accum);
    }

    // Pitch for Growth Mode C
    let pitchVal = 0.5;
    if (isAudioConnected && busData) {
      const pitchFeat = audioEngine.getPitchFeatures(busId, 40, 2000, 'music');
      if (pitchFeat && pitchFeat.confidence > 0.35) {
        pitchVal = pitchFeat.midi;
      }
    }

    // Curvature Normal (Spectral Centroid / Brightness)
    let centroidNorm = 0.4;
    if (isAudioConnected && busData) {
      const speechFeat = audioEngine.getSpeechFeatures(busId, 20, 80);
      centroidNorm = speechFeat?.timbral?.centroid ?? 0.4;
    }
    if (ef.invertCurvature) {
      centroidNorm = 1.0 - centroidNorm;
    }

    // High-Frequency Spectral Flux Prune (cymbals / crisp transients vs silence drop)
    const hfEnergy = isAudioConnected
      ? audioEngine.getBandEnergyHz(busId, GRASS_HF_PRUNE_RANGE.minHz, GRASS_HF_PRUNE_RANGE.maxHz)
      : 0;
    const prevHfBase = this.grassHfBaseline.get(nodeId) ?? hfEnergy;
    const hfBase = prevHfBase + (hfEnergy - prevHfBase) * (1.0 - Math.exp(-dt * 3.5));
    this.grassHfBaseline.set(nodeId, hfBase);
    const hfFlux = Math.max(0.0, hfEnergy - hfBase);

    let audioPruneTrigger = false;
    const lastPruneTime = this.grassPruneCooldown.get(nodeId) ?? -10.0;
    const pruneThresh = ef.pruneThreshold ?? 0.7;
    if (isAudioConnected && busData && ef.gatedPruneEnabled) {
      if (ef.pruneAudioMode === 'silence_dissolve') {
        audioPruneTrigger = audioRms < 0.02 && pruneThresh > 0.5 && (timeSec - lastPruneTime > 0.4);
      } else if (timeSec - lastPruneTime > 0.18) {
        const fluxGate = Math.max(0.055, pruneThresh * 0.30);
        audioPruneTrigger = (hfFlux > fluxGate) || (hfEnergy > pruneThresh && audioOnset);
      }
    }

    // 2. Normalling Break-Jacks (CV Overrides)
    const baseGrowth = ef.growth ?? 0.8;
    const growthEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'growth_cv');
    const isDriven = !!(growthEdge || isAudioConnected);
    let targetGrowth = baseGrowth;
    let birthRate = (0.9 + baseGrowth * 1.6) * growthRate;

    if (growthEdge) {
      targetGrowth = this.getEffectiveParam(layer, nodeId, 'growth_cv', baseGrowth, timeSec);
      birthRate = (0.12 + Math.max(0.0, targetGrowth) * 2.8) * growthRate;
    } else if (isAudioConnected) {
      if (ef.growthAudioMode === 'pitch') {
        targetGrowth = baseGrowth * (isBandActive ? (0.2 + Math.min(1.0, pitchVal) * 0.8) : 0.0);
        birthRate = (isBandActive ? (0.16 + bandEnv * 2.8) : 0.02) * growthRate;
      } else {
        targetGrowth = baseGrowth * Math.max(accum, bandEnv * 0.85);
        birthRate = (bandEnv > gateThreshold ? (0.14 + bandEnv * 3.2) : 0.02) * growthRate;
      }
    }

    const modGrowth = Math.max(0.0, Math.min(1.0, targetGrowth));
    const modTilt = Math.max(0.0, Math.min(1.0, this.getEffectiveParam(layer, nodeId, 'tilt_cv', ef.tilt ?? 0.5, timeSec)));

    const baseWindSpeed = ef.windSpeed ?? 1.5;
    const bassGust = (isAudioConnected && ef.bassCoupling) ? Math.min(2.2, audioBass * 2.6) : 0.0;
    const curPhase = this.grassWindPhase.get(nodeId) ?? 0.0;
    const nextPhase = (curPhase + dt * baseWindSpeed * (1.0 + bassGust * 0.7)) % (Math.PI * 2000.0);
    this.grassWindPhase.set(nodeId, nextPhase);

    // Slowly meandering 2D breeze heading
    const windAngle = Math.sin(timeSec * 0.13) * 0.68 + Math.cos(timeSec * 0.047) * 0.32;
    const windDirX = Math.cos(windAngle);
    const windDirZ = Math.sin(windAngle);

    const windEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'wind_cv');
    const modWind = windEdge
      ? this.getEffectiveParam(layer, nodeId, 'wind_cv', ef.windStrength ?? 1.0, timeSec)
      : (isAudioConnected && ef.bassCoupling ? (ef.windStrength ?? 1.0) * (1.0 + bassGust) : (ef.windStrength ?? 1.0));

    const modDensity = Math.max(0.1, Math.min(1.0, this.getEffectiveParam(layer, nodeId, 'density_cv', ef.density ?? 0.6, timeSec)));

    const bendEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'bend_cv');
    const bendAudioDelta = (centroidNorm - 0.4) * 0.8;
    const modBend = bendEdge
      ? this.getEffectiveParam(layer, nodeId, 'bend_cv', ef.bend ?? 0.2, timeSec)
      : (isAudioConnected ? Math.max(-1.0, Math.min(1.0, (ef.bend ?? 0.2) + bendAudioDelta)) : (ef.bend ?? 0.2));

    const modFatness = Math.max(0.05, Math.min(2.5, this.getEffectiveParam(layer, nodeId, 'fatness_cv', ef.fatness ?? 1.0, timeSec)));

    // Prune Resolution (without resetting surviving field's growth accumulator)
    const pruneEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'prune_in');
    let pruneActive = false;
    let pruneCutRatio = 0.35;
    if (pruneEdge) {
      const latestSignals = SignalDispatcher.getInstance().getLatestSignals(layer.id);
      const sig = latestSignals[`${nodeId}.prune_in`] ?? 0;
      if (sig > pruneThresh) {
        pruneActive = true;
        pruneCutRatio = Math.min(1.0, (sig - pruneThresh) / Math.max(0.01, 1.0 - pruneThresh));
      }
    } else if (audioPruneTrigger) {
      pruneActive = true;
      pruneCutRatio = Math.min(0.65, 0.28 + hfFlux * 1.1);
      this.grassPruneCooldown.set(nodeId, timeSec);
    }

    // Tuft Trigger: detect rising edge for beats / triggers
    const tuftEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'tuft_trig');
    const latestSignals = SignalDispatcher.getInstance().getLatestSignals(layer.id);
    const trigVal = latestSignals[`${nodeId}.tuft_trig`] ?? 0;
    const lastTrig = this.lastTriggerVals.get(`${nodeId}.tuft_trig`) ?? 0;
    const curManualTuft = ef.tuftTriggerTime ?? 0;
    const lastManualTuft = this.lastTriggerVals.get(`${nodeId}.manualTuft`) ?? 0;
    const isManualRising = curManualTuft > lastManualTuft;
    const isCvRising = tuftEdge ? (trigVal > 0.5 && lastTrig <= 0.5) : false;
    this.lastTriggerVals.set(`${nodeId}.tuft_trig`, trigVal);
    this.lastTriggerVals.set(`${nodeId}.manualTuft`, curManualTuft);

    // Audio beat / onset rising edge with 180ms refractory period to avoid rapid jitter
    let audioBeatTrigger = false;
    if (isAudioConnected && busData) {
      const tuftThresh = ef.tuftThreshold ?? 0.35;
      const beatHit = audioOnset || (audioPeak > tuftThresh);
      const lastBeatTime = this.grassTuftCooldown.get(nodeId) ?? 0;
      if (beatHit && (timeSec - lastBeatTime > 0.18)) {
        audioBeatTrigger = true;
        this.grassTuftCooldown.set(nodeId, timeSec);
      }
    }

    const tuftTriggerActive = isManualRising || isCvRising || audioBeatTrigger;

    const tuftStyleMap: Record<string, number> = {
      purpletop: 1,
      wildflowers: 1,
      poppies: 2,
      dandelions: 3,
      kelp: 4,
      wheat: 5
    };

    const removalStyleMap: Record<string, number> = {
      cut: 0,
      dissolve: 1,
      shrink: 2
    };
    const removalStyleVal = removalStyleMap[ef.removalStyle ?? 'dissolve'] ?? 1;

    // 3. Dispatch Blade Compute Pass & Dust Compute Pass (separate passes for barrier visibility)
    const computeUniformBuffer = this.getUniformBuffer(`${nodeId}.grass_compute_uniforms`, 96);
    this.device.queue.writeBuffer(computeUniformBuffer, 0, new Float32Array([
      dt,
      timeSec,
      modGrowth,
      modDensity,
      modBend,
      modFatness,
      baseWindSpeed,
      modWind,
      ef.timerDecayEnabled !== false ? 1.0 : 0.0,
      ef.lifetimeDuration ?? 10.0,
      pruneActive ? 1.0 : 0.0,
      pruneCutRatio,
      removalStyleVal,
      tuftTriggerActive ? 1.0 : 0.0,
      tuftStyleMap[ef.tuftStyle ?? 'purpletop'] ?? 1,
      ef.tuftChance ?? 0.05,
      ef.tuftBurstAmount ?? 25,
      totalBlades,
      growthRate,
      nextPhase,
      birthRate,
      isDriven ? 1.0 : 0.0,
      windDirX,
      windDirZ
    ]));

    const computeBindGroup = this.device.createBindGroup({
      layout: this.grassComputePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: computeUniformBuffer } },
        { binding: 1, resource: { buffer: inBuf } },
        { binding: 2, resource: { buffer: outBuf } }
      ]
    });

    const computePass = commandEncoder.beginComputePass();
    computePass.setPipeline(this.grassComputePipeline);
    computePass.setBindGroup(0, computeBindGroup);
    computePass.dispatchWorkgroups(Math.ceil(totalBlades / 64));
    computePass.end();

    const dustComputeBindGroup = this.device.createBindGroup({
      layout: this.grassDustComputePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: computeUniformBuffer } },
        { binding: 1, resource: { buffer: outBuf } },
        { binding: 2, resource: { buffer: dustBuf } }
      ]
    });

    const dustPass = commandEncoder.beginComputePass();
    dustPass.setPipeline(this.grassDustComputePipeline);
    dustPass.setBindGroup(0, dustComputeBindGroup);
    dustPass.dispatchWorkgroups(Math.ceil(dustCount / 64));
    dustPass.end();

    // 4. Dispatch Unified Depth-Buffered 3D Render Pass (Blades + Ground, Tufts, Dissolve Dust)
    const renderUniformBuffer = this.getUniformBuffer(`${nodeId}.grass_render_uniforms`, 256);
    const presetMap: Record<string, number> = {
      meadow: 0,
      bioluminescent: 1,
      golden: 2,
      neon: 3
    };

    const showSky = ef.showSky === true;
    const showGround = ef.showGround !== false;

    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
    const aspect = target.width / target.height;
    const renderF32 = new Float32Array(64);
    renderF32[0] = aspect;
    renderF32[1] = timeSec;
    renderF32[2] = modTilt;
    renderF32[3] = ef.zoom ?? 1.0;
    renderF32[4] = ef.horizonY ?? 0.0;
    renderF32[5] = baseWindSpeed;
    renderF32[6] = modWind;
    renderF32[7] = presetMap[ef.colorPreset ?? 'meadow'] ?? 0;
    renderF32[8] = pal ? 1.0 : 0.0;
    renderF32[9] = pal ? pal.count : 0.0;
    renderF32[10] = pal ? pal.interpolation : 0.0;
    renderF32[11] = showSky ? 1.0 : 0.0;
    renderF32[12] = showGround ? 1.0 : 0.0;
    renderF32[13] = windDirX;
    renderF32[14] = windDirZ;
    renderF32[15] = 0.0;

    if (pal) {
      for (let i = 0; i < 8; i++) {
        renderF32[16 + i * 4 + 0] = pal.colors[i][0];
        renderF32[16 + i * 4 + 1] = pal.colors[i][1];
        renderF32[16 + i * 4 + 2] = pal.colors[i][2];
        renderF32[16 + i * 4 + 3] = pal.colors[i][3];
      }
      for (let i = 0; i < 8; i++) {
        renderF32[48 + i] = pal.positions[i];
      }
    }

    this.device.queue.writeBuffer(renderUniformBuffer, 0, renderF32);

    let depthTex = this.grassDepthTextures.get(nodeId);
    if (!depthTex || depthTex.width !== target.width || depthTex.height !== target.height) {
      depthTex?.destroy();
      depthTex = this.device.createTexture({
        size: { width: target.width, height: target.height },
        format: 'depth24plus',
        usage: GPUTextureUsage.RENDER_ATTACHMENT
      });
      this.grassDepthTextures.set(nodeId, depthTex);
    }

    const renderBindGroup = this.device.createBindGroup({
      layout: this.grassRenderPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: renderUniformBuffer } },
        { binding: 1, resource: { buffer: outBuf } }
      ]
    });

    const tuftBindGroup = this.device.createBindGroup({
      layout: this.grassTuftRenderPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: renderUniformBuffer } },
        { binding: 1, resource: { buffer: outBuf } }
      ]
    });

    const dustBindGroup = this.device.createBindGroup({
      layout: this.grassDustRenderPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: renderUniformBuffer } },
        { binding: 1, resource: { buffer: dustBuf } }
      ]
    });

    let clearColor = { r: 0.0, g: 0.0, b: 0.0, a: 0.0 };
    if (showSky) {
      const preset = ef.colorPreset ?? 'meadow';
      clearColor = { r: 0.05, g: 0.10, b: 0.16, a: 1.0 };
      if (preset === 'bioluminescent') {
        clearColor = { r: 0.02, g: 0.04, b: 0.09, a: 1.0 };
      } else if (preset === 'golden') {
        clearColor = { r: 0.18, g: 0.12, b: 0.08, a: 1.0 };
      } else if (preset === 'neon') {
        clearColor = { r: 0.10, g: 0.02, b: 0.16, a: 1.0 };
      }
    }

    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: target.createView(),
        clearValue: clearColor,
        loadOp: 'clear',
        storeOp: 'store'
      }],
      depthStencilAttachment: {
        view: depthTex.createView(),
        depthClearValue: 1.0,
        depthLoadOp: 'clear',
        depthStoreOp: 'discard'
      }
    });

    pass.setPipeline(this.grassRenderPipeline);
    pass.setBindGroup(0, renderBindGroup);
    pass.draw(24, totalBlades);

    pass.setPipeline(this.grassTuftRenderPipeline);
    pass.setBindGroup(0, tuftBindGroup);
    pass.draw(6, totalBlades);

    pass.setPipeline(this.grassDustRenderPipeline);
    pass.setBindGroup(0, dustBindGroup);
    pass.draw(6, dustCount);

    pass.end();
  }

  private resolveConnectedAudioBus(layer: LayerState, nodeId: string): {
    isAudioConnected: boolean;
    busId: string;
    busData: any;
  } {
    const audioEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
    if (!audioEdge) {
      return { isAudioConnected: false, busId: 'master', busData: undefined };
    }

    const audioEngine = AudioEngine.getInstance();
    const sourceEffect = layer.effects.find(e => e.id === audioEdge.fromNodeId);
    let busId = 'master';
    if (sourceEffect?.type === 'AudioSource') {
      busId = (sourceEffect as any).busId || 'master';
    } else if (
      audioEdge.fromNodeId === 'source' ||
      sourceEffect?.type === 'VideoFile' ||
      sourceEffect?.type === 'VideoURL' ||
      sourceEffect?.type === 'AudioFile' ||
      sourceEffect?.type === 'AudioInput' ||
      sourceEffect?.type === 'SystemAudio' ||
      sourceEffect?.type === 'AudioTransformer' ||
      sourceEffect?.type === 'AudioToCV'
    ) {
      const baseId = audioEdge.fromNodeId === 'source' ? layer.id : audioEdge.fromNodeId;
      busId = (audioEdge.fromPort === 'ch1_out' || audioEdge.fromPort === 'ch2_out')
        ? `${baseId}__${audioEdge.fromPort}`
        : baseId;
    } else {
      busId = audioEdge.fromNodeId;
    }

    const busData = audioEngine.getBusData(busId)
      || audioEngine.getBusData(layer.id)
      || audioEngine.getBusData('master');

    return { isAudioConnected: true, busId, busData };
  }

  private renderBlackoutPoetry(
    layer: LayerState,
    nodeId: string,
    ef: BlackoutPoetryEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    const texKey = `${layer.id}.${nodeId}`;
    const extSource = this.getConnectedTextSource(layer, nodeId, 'text_in');
    const rawText: string = extSource !== null ? (extSource.currentText ?? '') : (ef.localText ?? '');

    const w = Math.max(128, this.canvas.width || 1280);
    const h = Math.max(128, this.canvas.height || 720);
    const aspect = w / h;

    const styleMap: Record<string, number> = {
      fade: 0,
      dissolve: 1,
      whiteout_glow: 2,
      spotlight_negative: 3,
      sharpie_zine: 4,
      classified_redact: 5,
      cutup_collage: 6,
      acid_erasure: 7,
      signal_censor: 8,
    };
    const styleId = styleMap[ef.stylePreset ?? 'sharpie_zine'] ?? 4;

    const dsp = SignalDispatcher.getInstance();
    const dspRt = dsp.getBlackoutRuntime(layer.id, nodeId);
    const baseCursorX = dsp.getMidiOverride(layer.id, nodeId, 'cursorX') ?? ef.cursorX ?? 0.5;
    const baseCursorY = dsp.getMidiOverride(layer.id, nodeId, 'cursorY') ?? ef.cursorY ?? 0.5;
    const densityCvTrim = this.getSignalValue(layer, nodeId, 'density_cv', 0);
    const rampActive = (ef.rampMode ?? 'off') !== 'off' && dspRt !== null;
    const modDensity = rampActive
      ? Math.max(0, Math.min(1, dspRt.progressiveDensity + densityCvTrim))
      : Math.max(0, Math.min(1, this.getEffectiveParam(layer, nodeId, 'density_cv', ef.density ?? 0.62, timeSec)));
    const modCursorX = Math.max(0, Math.min(1, this.getEffectiveParam(layer, nodeId, 'cursor_x_cv', baseCursorX, timeSec)));
    const modCursorY = Math.max(0, Math.min(1, this.getEffectiveParam(layer, nodeId, 'cursor_y_cv', baseCursorY, timeSec)));
    const modRadius = Math.max(0.05, Math.min(1.3, this.getEffectiveParam(layer, nodeId, 'radius_cv', ef.radius ?? 0.35, timeSec)));
    const modJitter = Math.max(0, Math.min(1.5, this.getEffectiveParam(layer, nodeId, 'jitter_cv', 0, timeSec)));
    const modFontSize = Math.max(18, Math.min(96, this.getEffectiveParam(layer, nodeId, 'fontSize' as any, ef.fontSize ?? 40, timeSec)));

    const atlasLayout = BlackoutRenderer.getInstance().buildWordAtlasAndLayout(texKey, rawText, {
      punctuationMode: ef.punctuationMode ?? 'attached',
      fontFamily: ef.fontFamily ?? 'typewriter',
      fontSize: modFontSize,
      lineHeight: ef.lineHeight ?? 1.45,
      layoutMode: ef.layoutMode ?? 'editorial',
      width: w,
      height: h,
      seed: ef.seed ?? 1,
    });

    let atlasTex = this.blackoutAtlasTex[texKey];
    let needAtlasUpload = atlasLayout.dirty;
    if (!atlasTex || atlasTex.width !== atlasLayout.atlasW || atlasTex.height !== atlasLayout.atlasH) {
      if (atlasTex) atlasTex.destroy();
      atlasTex = this.device.createTexture({
        size: [atlasLayout.atlasW, atlasLayout.atlasH],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      });
      this.blackoutAtlasTex[texKey] = atlasTex;
      needAtlasUpload = true;
    }
    if (needAtlasUpload) {
      this.device.queue.copyExternalImageToTexture(
        { source: atlasLayout.canvas },
        { texture: atlasTex },
        [atlasLayout.atlasW, atlasLayout.atlasH]
      );
    }

    let rt = this.blackoutWordRuntime.get(texKey);
    const curTextGen = dspRt?.textGeneration ?? 0;
    if (!rt) {
      rt = { conceal: new Float32Array(MAX_BLACKOUT_WORDS), lastTime: timeSec, lastTextGen: curTextGen };
      this.blackoutWordRuntime.set(texKey, rt);
    }
    if (rt.lastTextGen !== curTextGen) {
      rt.conceal.fill(0);
      rt.lastTextGen = curTextGen;
    }
    const dt = Math.max(0.001, Math.min(0.08, timeSec - rt.lastTime));
    rt.lastTime = timeSec;

    const dispatcher = SignalDispatcher.getInstance();
    const flashAmount = dspRt?.flashEnvelope ?? 0;

    const placements = atlasLayout.placements;
    const wordCount = Math.min(MAX_BLACKOUT_WORDS, placements.length);
    const wordDurMs = dspRt?.wordDurationMs ?? (ef.wordDurationMs ?? 400);
    const wordDurSec = Math.max(0.015, wordDurMs / 1000);
    const maxStep = Math.min(1.0, dt / wordDurSec);

    let survivorCount = 0;
    const evalParams = {
      selectionMode: ef.selectionMode ?? 'entropy',
      density: modDensity,
      seed: ef.seed ?? 1,
      lengthBias: ef.lengthBias ?? 0.25,
      softness: ef.softness ?? 0.25,
      invertMask: !!ef.invertMask,
      ignorePins: !!ef.ignorePins,
      cursorX: modCursorX,
      cursorY: modCursorY,
      radius: modRadius,
      flashAmount,
    };

    for (let i = 0; i < wordCount; i++) {
      const pl = placements[i];
      const tgt = evaluateWordTargetConcealment(pl.token, pl.cx, pl.cy, wordCount, evalParams);
      const diff = tgt - rt.conceal[i];
      if (Math.abs(diff) <= maxStep) {
        rt.conceal[i] = tgt;
      } else {
        rt.conceal[i] += Math.sign(diff) * maxStep;
      }
      if (rt.conceal[i] < 0.5) survivorCount += 1;
    }
    dispatcher.reportBlackoutStats(layer.id, nodeId, survivorCount, wordCount);

    // Pack GPU WordInstance buffer (12 floats per word)
    const instanceBufSize = Math.max(48, MAX_BLACKOUT_WORDS * 48);
    const instBuf = this.getStorageBuffer(`${texKey}.blackout_instances`, instanceBufSize);
    const instData = new Float32Array(Math.max(12, wordCount * 12));
    for (let i = 0; i < wordCount; i++) {
      const pl = placements[i];
      const cVal = rt.conceal[i];
      const seedHash = hashBlackoutWord(i, ef.seed ?? 1, pl.token.text);
      const base = i * 12;
      instData[base + 0] = pl.x;
      instData[base + 1] = pl.y;
      instData[base + 2] = pl.w;
      instData[base + 3] = pl.h;
      instData[base + 4] = pl.u0;
      instData[base + 5] = pl.v0;
      instData[base + 6] = pl.u1;
      instData[base + 7] = pl.v1;
      instData[base + 8] = cVal;
      instData[base + 9] = seedHash;
      instData[base + 10] = styleId === 6 ? (seedHash - 0.5) * 0.14 : styleId === 4 ? (seedHash - 0.5) * 0.04 : 0;
      const bridgeRight =
        (styleId === 4 || styleId === 5 || styleId === 6) &&
        pl.sameLineAsNext &&
        cVal > 0.35 &&
        i + 1 < wordCount &&
        rt.conceal[i + 1] > 0.35
          ? pl.gapToNextNorm
          : 0;
      instData[base + 11] = bridgeRight;
    }
    if (wordCount > 0) {
      this.device.queue.writeBuffer(instBuf, 0, instData);
    }

    // Pass 1: Render instanced per-word semantic RGBA plate
    const plateTex = this.ensureTexture(nodeId, 'blackout_plate');
    const wordsUniformBuf = this.getUniformBuffer(`${texKey}.blackout_words_u`, 32);
    const wu = new Float32Array(8);
    wu[0] = aspect;
    wu[1] = timeSec;
    wu[2] = styleId;
    wu[3] = ef.styleIntensity ?? 0.6;
    wu[4] = ef.softness ?? 0.25;
    wu[5] = modJitter;
    this.device.queue.writeBuffer(wordsUniformBuf, 0, wu);

    const pass1 = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: plateTex.createView(),
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: 'clear',
        storeOp: 'store',
      }],
    });
    if (wordCount > 0) {
      const bg1 = this.device.createBindGroup({
        layout: this.blackoutWordsPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: wordsUniformBuf } },
          { binding: 1, resource: { buffer: instBuf } },
          { binding: 2, resource: atlasTex.createView() },
          { binding: 3, resource: this.sampler },
        ],
      });
      pass1.setPipeline(this.blackoutWordsPipeline);
      pass1.setBindGroup(0, bg1);
      pass1.draw(6, wordCount);
    }
    pass1.end();

    // Pass 2: Fullscreen style bloom / paper grain / video_in composite + MRT matte_out
    const matteTex = this.ensureTexture(nodeId, 'matte_out');
    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
    const videoInTex = this.getConnectedInputTexture(layer, nodeId, 'video_in');

    const compBuf = this.getUniformBuffer(`${texKey}.blackout_comp_u`, 288);
    const cu = new Float32Array(68);
    cu[0] = styleId;
    cu[1] = ef.styleIntensity ?? 0.6;
    cu[2] = ef.transparentBg
      ? 0.0
      : Math.max(0, Math.min(1, this.getEffectiveParam(layer, nodeId, 'paperOpacity' as any, ef.paperOpacity ?? 0.92, timeSec)));
    cu[3] = timeSec;

    cu[4] = videoInTex ? 1.0 : 0.0;
    cu[5] = (ef.matteTarget ?? 'surviving') === 'redaction' ? 1.0 : 0.0;
    cu[6] = aspect;
    cu[7] = modJitter;

    cu[8] = pal ? 1.0 : 0.0;
    cu[9] = pal ? pal.count : 0.0;
    cu[10] = pal ? pal.interpolation : 0.0;
    cu[11] = ef.invertMask ? 1.0 : 0.0;

    cu.set(ef.paperColor || [0.94, 0.91, 0.84, 1.0], 12);
    cu.set(ef.textColor || [0.09, 0.09, 0.11, 1.0], 16);
    cu.set(ef.barColor || [0.05, 0.05, 0.06, 1.0], 20);
    cu.set(ef.accentColor || [0.96, 0.82, 0.24, 1.0], 24);

    if (pal) {
      for (let i = 0; i < 8; i++) {
        cu[28 + i * 4 + 0] = pal.colors[i][0];
        cu[28 + i * 4 + 1] = pal.colors[i][1];
        cu[28 + i * 4 + 2] = pal.colors[i][2];
        cu[28 + i * 4 + 3] = pal.colors[i][3];
      }
      for (let i = 0; i < 8; i++) {
        cu[60 + i] = pal.positions[i];
      }
    }
    this.device.queue.writeBuffer(compBuf, 0, cu);

    const pass2 = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: target.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          loadOp: 'clear',
          storeOp: 'store',
        },
        {
          view: matteTex.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    const bg2 = this.device.createBindGroup({
      layout: this.blackoutCompositePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: compBuf } },
        { binding: 1, resource: plateTex.createView() },
        { binding: 2, resource: (videoInTex || this.blankTexture).createView() },
        { binding: 3, resource: this.sampler },
      ],
    });
    pass2.setPipeline(this.blackoutCompositePipeline);
    pass2.setBindGroup(0, bg2);
    pass2.draw(3);
    pass2.end();
  }

  private renderArabesque(
    layer: LayerState,
    nodeId: string,
    ef: ArabesqueEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    const prevTime = this.arabesqueLastTime.get(nodeId) ?? timeSec;
    const dt = Math.min(0.08, Math.max(0.001, timeSec - prevTime));
    this.arabesqueLastTime.set(nodeId, timeSec);

    let sim = this.arabesqueSims.get(nodeId);
    if (!sim) {
      sim = new ArabesqueSimulation();
      this.arabesqueSims.set(nodeId, sim);
    }

    const audioEngine = AudioEngine.getInstance();
    const { isAudioConnected, busId, busData } = this.resolveConnectedAudioBus(layer, nodeId);

    const { minHz: curlMinHz, maxHz: curlMaxHz } = resolveArabesqueCurlBandHz(ef.curlBandPreset, ef.curlBandTune);
    const bandGain = Math.max(0.2, Math.min(3.5, ef.curlBandGain ?? 1.0));
    const melodic = isAudioConnected
      ? audioEngine.getBandSpectralCentroidHz(busId, curlMinHz, curlMaxHz)
      : { centroidNorm: 0.5, energy: 0 };
    const melodicCentroid = Math.max(0, Math.min(1, melodic.centroidNorm * (0.65 + 0.35 * bandGain)));
    const melodicEnergy = Math.min(1, melodic.energy * bandGain);

    const bassEnergy = isAudioConnected
      ? Math.max(
          audioEngine.getBandEnergyHz(busId, ARABESQUE_BASS_SURGE_RANGE.minHz, ARABESQUE_BASS_SURGE_RANGE.maxHz),
          (busData?.bands?.bass ?? 0) * 0.85
        )
      : 0;

    const hfEnergy = isAudioConnected
      ? audioEngine.getBandEnergyHz(busId, ARABESQUE_HF_BRANCH_RANGE.minHz, ARABESQUE_HF_BRANCH_RANGE.maxHz)
      : 0;

    // CV Break-Jack Overrides (undefined when unpatched so audio normalling applies)
    const edges = layer.graph?.edges ?? [];
    const sigs = SignalDispatcher.getInstance().getLatestSignals(layer.id);
    const readCv = (port: string): number | undefined =>
      edges.some(e => e.toNodeId === nodeId && e.toPort === port)
        ? (sigs[`${nodeId}.${port}`] ?? 0)
        : undefined;

    const trigVal = readCv('seed_trig') ?? 0;
    const lastTrig = this.lastTriggerVals.get(`${nodeId}.seed_trig`) ?? 0;
    const curManualTrig = ef.seedTriggerTime ?? 0;
    const lastManualTrig = this.lastTriggerVals.get(`${nodeId}.manualSeed`) ?? 0;
    const seedTrigRising = (trigVal > 0.5 && lastTrig <= 0.5) || (curManualTrig > lastManualTrig);
    this.lastTriggerVals.set(`${nodeId}.seed_trig`, trigVal);
    this.lastTriggerVals.set(`${nodeId}.manualSeed`, curManualTrig);

    const aspect = target.width / Math.max(1, target.height);

    sim.step(ef, {
      dt,
      timeSec,
      aspect,
      isAudioConnected,
      audioRms: busData?.rms ?? 0,
      bpm: busData?.bpm ?? 120,
      bpmConfidence: busData?.confidence ?? 0,
      bassEnergy,
      melodicCentroid,
      melodicEnergy,
      hfEnergy,
      growthCv: readCv('growth_cv'),
      curlCv: readCv('curl_cv'),
      branchCv: readCv('branch_cv'),
      widthCv: readCv('width_cv'),
      seedsCv: readCv('seeds_cv'),
      pruneIn: readCv('prune_in'),
      seedTrigRising
    });

    const segBuf = this.getStorageBuffer(`${nodeId}.arabesque_segs`, MAX_ARABESQUE_SEGMENTS * ARABESQUE_SEGMENT_BYTES);
    const activeCount = sim.writeGpuBuffer(this.arabesqueStaging, ef);

    if (activeCount > 0) {
      this.device.queue.writeBuffer(
        segBuf,
        0,
        this.arabesqueStaging.subarray(0, activeCount * ARABESQUE_SEGMENT_FLOATS) as unknown as BufferSource
      );
    }

    const uniformBuf = this.getUniformBuffer(`${nodeId}.arabesque_uniforms`, 192);
    const presetMap: Record<string, number> = {
      gold_leaf: 0,
      obsidian_ink: 1,
      crimson_damask: 2,
      bioluminescent: 3
    };
    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
    const uF32 = new Float32Array(48);
    uF32[0] = aspect;
    uF32[1] = timeSec;
    uF32[2] = ef.ornateTips !== false ? 1.0 : 0.0;
    uF32[3] = presetMap[ef.colorPreset ?? 'gold_leaf'] ?? 0;
    uF32[4] = pal ? 1.0 : 0.0;
    uF32[5] = pal ? pal.count : 0.0;
    uF32[6] = pal ? pal.interpolation : 0.0;
    uF32[7] = 0.0;

    if (pal) {
      for (let i = 0; i < 8; i++) {
        uF32[8 + i * 4 + 0] = pal.colors[i][0];
        uF32[8 + i * 4 + 1] = pal.colors[i][1];
        uF32[8 + i * 4 + 2] = pal.colors[i][2];
        uF32[8 + i * 4 + 3] = pal.colors[i][3];
      }
      for (let i = 0; i < 8; i++) {
        uF32[40 + i] = pal.positions[i];
      }
    }

    this.device.queue.writeBuffer(uniformBuf, 0, uF32);

    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: target.createView(),
        clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 0.0 },
        loadOp: 'clear',
        storeOp: 'store'
      }]
    });

    if (activeCount > 0) {
      const bindGroup = this.device.createBindGroup({
        layout: this.arabesqueRenderPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: uniformBuf } },
          { binding: 1, resource: { buffer: segBuf } }
        ]
      });
      pass.setPipeline(this.arabesqueRenderPipeline);
      pass.setBindGroup(0, bindGroup);
      pass.draw(6, activeCount);
    }

    pass.end();
  }

  private parseHexRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
    const clean = (hex || '').replace('#', '');
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return [r / 255, g / 255, b / 255];
      }
    }
    return fallback;
  }

  private renderGeoLoom(
    layer: LayerState,
    nodeId: string,
    ef: GeoLoomEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    let sim = this.geoLoomSims[nodeId];
    if (!sim) {
      let hash = 1;
      for (let i = 0; i < nodeId.length; i++) {
        hash = (hash * 31 + nodeId.charCodeAt(i)) | 0;
      }
      sim = new GeoLoomSimulation(Math.abs(hash) + 1);
      this.geoLoomSims[nodeId] = sim;
    }

    sim.setWaitForTrigger(Boolean(ef.waitForTrigger));

    const prevTime = this.geoLoomLastTime[nodeId] ?? timeSec;
    const dt = Math.max(0.001, Math.min(0.05, timeSec - prevTime));
    this.geoLoomLastTime[nodeId] = timeSec;

    // Handle clearTrigger & clear_trig
    const clearTs = ef.clearTrigger ?? 0;
    const prevClearTs = this.geoLoomLastClearTs[nodeId] ?? 0;
    if (clearTs > prevClearTs) {
      this.geoLoomLastClearTs[nodeId] = clearTs;
      sim.clear();
    }
    const clearTrigVal = this.getEffectiveParam(layer, nodeId, 'clear_trig', 0.0, timeSec);
    const prevClearTrig = this.geoLoomLastClearTrig[nodeId] ?? 0.0;
    if (clearTrigVal > 0.5 && prevClearTrig <= 0.5) {
      sim.clear();
    }
    this.geoLoomLastClearTrig[nodeId] = clearTrigVal;

    // Handle seedTrigger & grow_trig
    const seedCv = this.getEffectiveParam(layer, nodeId, 'seed_cv', 0.0, timeSec);
    const seedTs = ef.seedTrigger ?? 0;
    const prevSeedTs = this.geoLoomLastSeedTs[nodeId] ?? 0;
    if (seedTs > prevSeedTs) {
      this.geoLoomLastSeedTs[nodeId] = seedTs;
      sim.trigger(ef.preset, ef.seedCount, ef.angleStep, seedCv);
    }
    const growTrigVal = this.getEffectiveParam(layer, nodeId, 'grow_trig', 0.0, timeSec);
    const prevSeedTrig = this.geoLoomLastSeedTrig[nodeId] ?? 0.0;
    if (growTrigVal > 0.5 && prevSeedTrig <= 0.5) {
      sim.trigger(ef.preset, Math.max(1, Math.round(ef.seedCount * 0.5)), ef.angleStep, seedCv);
    }
    this.geoLoomLastSeedTrig[nodeId] = growTrigVal;

    // Upstream geometry sync (geom_in) via shared geometryBus
    const geomEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'geom_in');
    const upstreamGeom = geomEdge ? this.geometryBus[geomEdge.fromNodeId] ?? null : null;

    // Audio reactivity (optional audio_in or master fallback when preset !== 'off')
    let audioEnergy = 0;
    let audioTransient = 0;
    let audioSpectrumHue = 0;
    if (ef.audioPreset && ef.audioPreset !== 'off') {
      let busId = 'master';
      const audioEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
      if (audioEdge) {
        const srcEff = layer.effects.find(e => e.id === audioEdge.fromNodeId);
        if (srcEff?.type === 'AudioSource') {
          busId = (srcEff as any).busId || 'master';
        } else {
          const baseId = audioEdge.fromNodeId === 'source' ? layer.id : audioEdge.fromNodeId;
          busId = (audioEdge.fromPort === 'ch1_out' || audioEdge.fromPort === 'ch2_out')
            ? `${baseId}__${audioEdge.fromPort}`
            : baseId;
        }
      }
      const busData = AudioEngine.getInstance().getBusData(busId);
      if (busData) {
        const sens = ef.audioSensitivity ?? 1.0;
        const bass = (busData.bands?.bass ?? 0) * sens;
        const peak = (busData.peak ?? 0) * sens;
        if (ef.audioPreset === 'kick_burst') {
          audioEnergy = bass * 1.6;
          if (bass > 0.72 && (this.geoLoomLastSeedTrig[nodeId] ?? 0) <= 0.5) {
            audioTransient = 0.8;
          }
        } else if (ef.audioPreset === 'bass_speed') {
          audioEnergy = bass * 1.4;
        } else if (ef.audioPreset === 'spectrum_hue') {
          audioEnergy = peak * 0.6;
          audioSpectrumHue = Math.min(1, ((busData.bands?.mid ?? 0) * 0.6 + (busData.bands?.high ?? 0) * 0.4) * sens);
        } else if (ef.audioPreset === 'transient_branch') {
          audioEnergy = peak * 0.8;
          audioTransient = Math.min(1, (busData.bands?.high ?? 0) * sens * 1.5);
        }
      }
    }

    const growthSpeed = Math.max(0.05, this.getEffectiveParam(layer, nodeId, 'growthSpeed', ef.growthSpeed ?? 1.5, timeSec) + this.getSignalValue(layer, nodeId, 'speed_cv', 0) * 4.0);
    const lineWidth = Math.max(0.5, Math.min(20, this.getEffectiveParam(layer, nodeId, 'lineWidth', ef.lineWidth ?? 2.0, timeSec) + this.getSignalValue(layer, nodeId, 'width_cv', 0) * 6.0));

    sim.step(dt, {
      preset: ef.preset,
      seedCount: ef.seedCount ?? 6,
      growthSpeed,
      branchProb: ef.branchProb ?? 0.25,
      angleStep: ef.angleStep ?? 45,
      maxSegments: ef.maxSegments ?? 1200,
      collisionMode: ef.collisionMode ?? 'stop',
      fillMode: ef.fillMode ?? 'continuous',
      holdDuration: ef.holdDuration ?? 2.0,
      paused: Boolean(ef.paused),
      seedCv,
      audioEnergy,
      audioTransient,
      audioSpectrumHue,
    }, upstreamGeom);

    this.renderLoomPasses(layer, nodeId, sim, {
      bgColor: ef.bgColor,
      bgOpacity: ef.bgOpacity ?? 0.0,
      lineColor: ef.lineColor,
      defaultLineRgb: [0.0, 0.94, 1.0],
      lineColorMode: ef.lineColorMode ?? 'palette',
      lineBlendMode: ef.lineBlendMode ?? 'over',
      modScope: ef.modScope ?? 'live',
      lineWidth,
      glow: ef.glow ?? 0.35,
      junctionDots: ef.junctionDots ?? 0.5,
      negSpaceMode: ef.negSpaceMode ?? 'solid_palette',
      negSpaceOpacity: ef.negSpaceOpacity ?? 0.35,
      negSpaceShift: ef.negSpaceShift ?? 0.0,
      videoBlend: ef.videoBlend ?? 0.5,
      hasUpstream: Boolean(upstreamGeom),
      upstreamMaxWidthPx: upstreamGeom?.maxLineWidthPx ?? 0,
      allowIncrementalUpload: true,
    }, target, timeSec, commandEncoder);
  }

  private renderLatticeLoom(
    layer: LayerState,
    nodeId: string,
    ef: LatticeLoomEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    let sim = this.latticeLoomSims[nodeId];
    if (!sim) {
      let hash = 1;
      for (let i = 0; i < nodeId.length; i++) {
        hash = (hash * 37 + nodeId.charCodeAt(i)) | 0;
      }
      sim = new LatticeLoomSimulation(Math.abs(hash) + 1);
      this.latticeLoomSims[nodeId] = sim;
    }

    sim.setWaitForTrigger(Boolean(ef.waitForTrigger));

    const prevTime = this.latticeLoomLastTime[nodeId] ?? timeSec;
    const dt = Math.max(0.001, Math.min(0.05, timeSec - prevTime));
    this.latticeLoomLastTime[nodeId] = timeSec;

    // Handle clearTrigger & clear_trig
    const clearTs = ef.clearTrigger ?? 0;
    const prevClearTs = this.latticeLoomLastClearTs[nodeId] ?? 0;
    if (clearTs > prevClearTs) {
      this.latticeLoomLastClearTs[nodeId] = clearTs;
      sim.clear();
    }
    const clearTrigVal = this.getEffectiveParam(layer, nodeId, 'clear_trig', 0.0, timeSec);
    const prevClearTrig = this.latticeLoomLastClearTrig[nodeId] ?? 0.0;
    if (clearTrigVal > 0.5 && prevClearTrig <= 0.5) {
      sim.clear();
    }
    this.latticeLoomLastClearTrig[nodeId] = clearTrigVal;

    // Handle stepTrigger & step_trig
    const stepTs = ef.stepTrigger ?? 0;
    const prevStepTs = this.latticeLoomLastStepTs[nodeId] ?? 0;
    if (stepTs > prevStepTs) {
      this.latticeLoomLastStepTs[nodeId] = stepTs;
      sim.triggerStep();
    }
    const stepTrigVal = this.getEffectiveParam(layer, nodeId, 'step_trig', 0.0, timeSec);
    const prevStepTrig = this.latticeLoomLastStepTrig[nodeId] ?? 0.0;
    if (stepTrigVal > 0.5 && prevStepTrig <= 0.5) {
      sim.triggerStep();
    }
    this.latticeLoomLastStepTrig[nodeId] = stepTrigVal;

    // Upstream geometry sync (geom_in) via shared geometryBus
    const geomEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'geom_in');
    const upstreamGeom = geomEdge ? this.geometryBus[geomEdge.fromNodeId] ?? null : null;

    // Audio reactivity
    let audioEnergy = 0;
    let audioTransient = 0;
    let audioSpectrumHue = 0;
    if (ef.audioPreset && ef.audioPreset !== 'off') {
      let busId = 'master';
      const audioEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
      if (audioEdge) {
        const srcEff = layer.effects.find(e => e.id === audioEdge.fromNodeId);
        if (srcEff?.type === 'AudioSource') {
          busId = (srcEff as any).busId || 'master';
        } else {
          const baseId = audioEdge.fromNodeId === 'source' ? layer.id : audioEdge.fromNodeId;
          busId = (audioEdge.fromPort === 'ch1_out' || audioEdge.fromPort === 'ch2_out')
            ? `${baseId}__${audioEdge.fromPort}`
            : baseId;
        }
      }
      const busData = AudioEngine.getInstance().getBusData(busId);
      if (busData) {
        const sens = ef.audioSensitivity ?? 1.0;
        const bass = (busData.bands?.bass ?? 0) * sens;
        const peak = (busData.peak ?? 0) * sens;
        if (ef.audioPreset === 'kick_burst') {
          audioEnergy = bass * 1.5;
          if (bass > 0.72) audioTransient = 0.85;
        } else if (ef.audioPreset === 'bass_speed') {
          audioEnergy = bass * 1.4;
        } else if (ef.audioPreset === 'spectrum_hue') {
          audioEnergy = peak * 0.6;
          audioSpectrumHue = Math.min(1, ((busData.bands?.mid ?? 0) * 0.6 + (busData.bands?.high ?? 0) * 0.4) * sens);
        } else if (ef.audioPreset === 'transient_branch') {
          audioEnergy = peak * 0.8;
          audioTransient = Math.min(1, (busData.bands?.high ?? 0) * sens * 1.5);
        }
      }
    }

    const growthSpeed = Math.max(0.05, this.getEffectiveParam(layer, nodeId, 'growthSpeed', ef.growthSpeed ?? 1.8, timeSec) + this.getSignalValue(layer, nodeId, 'speed_cv', 0) * 4.0);
    const cellScale = Math.max(0.03, Math.min(0.28, this.getEffectiveParam(layer, nodeId, 'cellScale', ef.cellScale ?? 0.09, timeSec) + this.getSignalValue(layer, nodeId, 'scale_cv', 0) * 0.14));
    const gridAngle = this.getEffectiveParam(layer, nodeId, 'gridAngle', ef.gridAngle ?? 0, timeSec) + this.getSignalValue(layer, nodeId, 'angle_cv', 0) * 180.0;
    const lineWidth = Math.max(0.5, Math.min(20, this.getEffectiveParam(layer, nodeId, 'lineWidth', ef.lineWidth ?? 2.0, timeSec) + this.getSignalValue(layer, nodeId, 'width_cv', 0) * 6.0));
    const aspect = target.width / Math.max(1, target.height);

    sim.step(dt, {
      topology: ef.topology ?? 'diamond',
      growthPattern: ef.growthPattern ?? 'ripple',
      symmetry: ef.symmetry ?? 'none',
      lifecycle: ef.lifecycle ?? 'fill_hold',
      geomInMode: ef.geomInMode ?? 'intersect',
      trussBrace: ef.trussBrace ?? 'x_brace',
      cellScale,
      gridAngle,
      rhombusSkew: ef.rhombusSkew ?? 60,
      sweepAngle: ef.sweepAngle ?? 0,
      seedCount: ef.seedCount ?? 1,
      growthSpeed,
      fillCap: ef.fillCap ?? 1.0,
      holdDuration: ef.holdDuration ?? 2.0,
      paused: Boolean(ef.paused),
      modScope: ef.modScope ?? 'live',
      aspect,
      audioEnergy,
      audioTransient,
      audioSpectrumHue,
    }, upstreamGeom);

    this.renderLoomPasses(layer, nodeId, sim, {
      bgColor: ef.bgColor,
      bgOpacity: ef.bgOpacity ?? 0.0,
      lineColor: ef.lineColor,
      defaultLineRgb: [0.22, 0.96, 0.78],
      lineColorMode: ef.lineColorMode ?? 'palette',
      lineBlendMode: ef.lineBlendMode ?? 'over',
      modScope: ef.modScope ?? 'live',
      lineWidth,
      glow: ef.glow ?? 0.35,
      junctionDots: ef.vertexDots ?? 0.4,
      negSpaceMode: ef.negSpaceMode ?? 'solid_palette',
      negSpaceOpacity: ef.negSpaceOpacity ?? 0.38,
      negSpaceShift: ef.negSpaceShift ?? 0.0,
      videoBlend: ef.videoBlend ?? 0.5,
      hasUpstream: Boolean(upstreamGeom),
      upstreamMaxWidthPx: upstreamGeom?.maxLineWidthPx ?? 0,
      allowIncrementalUpload: false,
    }, target, timeSec, commandEncoder);
  }

  private renderLoomPasses(
    layer: LayerState,
    nodeId: string,
    sim: GeoLoomSimulation | LatticeLoomSimulation,
    opts: {
      bgColor: string;
      bgOpacity: number;
      lineColor: string;
      defaultLineRgb: [number, number, number];
      lineColorMode: string;
      lineBlendMode: string;
      modScope: string;
      lineWidth: number;
      glow: number;
      junctionDots: number;
      negSpaceMode: string;
      negSpaceOpacity: number;
      negSpaceShift: number;
      videoBlend: number;
      hasUpstream: boolean;
      upstreamMaxWidthPx: number;
      allowIncrementalUpload: boolean;
    },
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
    const lineRgb = this.parseHexRgb(opts.lineColor, opts.defaultLineRgb);

    // Build a concise key for this loom's own line-color & width configuration
    let palKey = 'none';
    if (pal) {
      palKey = `${pal.count}:` + pal.colors.slice(0, Math.min(8, pal.count))
        .map(c => `${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)}`)
        .join(';');
    }
    const colorKey = `${opts.lineColorMode}|${opts.lineColor}|${palKey}|${Math.round(opts.lineWidth * 20)}`;
    const colorChanged = this.geoLoomLastColorKey[nodeId] !== colorKey;
    const prevStamped = this.geoLoomStampedCount[nodeId] ?? 0;

    // Stamp ONLY this loom's ownSegments (upstream segments keep their own loom's resolved RGB & widthPx!)
    const lockOnStamp = opts.modScope === 'bake';
    if (lockOnStamp) {
      // In Bake on Emit mode, stamp unlocked/frontier segments (leaving baked locked segments untouched)
      stampSegmentColors(sim.ownSegments, 0, opts.lineColorMode, lineRgb, pal, opts.lineWidth, true);
    } else if (!opts.allowIncrementalUpload || colorChanged || sim.ownSegments.length < prevStamped) {
      stampSegmentColors(sim.ownSegments, 0, opts.lineColorMode, lineRgb, pal, opts.lineWidth, false);
    } else if (sim.ownSegments.length > prevStamped) {
      stampSegmentColors(sim.ownSegments, prevStamped, opts.lineColorMode, lineRgb, pal, opts.lineWidth, false);
    }
    this.geoLoomLastColorKey[nodeId] = colorKey;
    this.geoLoomStampedCount[nodeId] = sim.ownSegments.length;

    // Publish combined geometry AFTER stamping ownSegments so downstream looms inherit true colors & max width
    const prevPublishedMax = this.geometryBus[nodeId]?.maxLineWidthPx ?? 0;
    const publishedMaxWidth = lockOnStamp
      ? Math.max(prevPublishedMax, opts.lineWidth, opts.upstreamMaxWidthPx)
      : Math.max(opts.lineWidth, opts.upstreamMaxWidthPx);
    this.geometryBus[nodeId] = sim.getGeomOutData(publishedMaxWidth);

    // Armed & waiting for initial trigger: add nothing to the canvas
    if (!sim.triggered && sim.combinedSegments.length === 0) {
      const clearPass = commandEncoder.beginRenderPass({
        colorAttachments: [{
          view: target.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          loadOp: 'clear',
          storeOp: 'store'
        }]
      });
      clearPass.end();
      const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
      if (isMatteConnected) {
        const matteTex = this.ensureTexture(nodeId, 'matte_out');
        commandEncoder.copyTextureToTexture(
          { texture: target },
          { texture: matteTex },
          { width: target.width, height: target.height }
        );
      }
      return;
    }

    // Ensure cellMap texture & lazily upload RGBA8 cell map when version changes
    let cellTex = this.geoLoomCellTex[nodeId];
    if (!cellTex || cellTex.width !== GEOLOOM_GRID_W || cellTex.height !== GEOLOOM_GRID_H) {
      if (cellTex) cellTex.destroy();
      cellTex = this.device.createTexture({
        size: [GEOLOOM_GRID_W, GEOLOOM_GRID_H, 1],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      });
      this.geoLoomCellTex[nodeId] = cellTex;
      this.geoLoomLastCellVer[nodeId] = -1;
    }
    if (this.geoLoomLastCellVer[nodeId] !== sim.cellMapVersion) {
      this.device.queue.writeTexture(
        { texture: cellTex },
        sim.cellMapRGBA,
        { bytesPerRow: GEOLOOM_GRID_W * 4 },
        { width: GEOLOOM_GRID_W, height: GEOLOOM_GRID_H, depthOrArrayLayers: 1 }
      );
      this.geoLoomLastCellVer[nodeId] = sim.cellMapVersion;
    }

    // Pack uniforms (256 bytes)
    const uniformBuf = this.getUniformBuffer(`${nodeId}.geoloom_uniforms`, 256);
    const uF32 = new Float32Array(64);
    const bgRgb = this.parseHexRgb(opts.bgColor, [0.024, 0.031, 0.059]);
    const negModeMap: Record<string, number> = {
      none: 0, solid_palette: 1, gradient: 2, luma_matte: 3, video_stained: 4
    };
    const lineColorMap: Record<string, number> = {
      solid: 0, palette: 1, age: 2, angle: 3, upstream_video: 4
    };
    const lineBlendMap: Record<string, number> = {
      over: 0, mix: 1, screen: 2, add: 3, difference: 4
    };
    const blendModeIdx = lineBlendMap[opts.lineBlendMode] ?? 0;

    uF32[0] = bgRgb[0];
    uF32[1] = bgRgb[1];
    uF32[2] = bgRgb[2];
    uF32[3] = opts.bgOpacity;

    uF32[4] = lineRgb[0];
    uF32[5] = lineRgb[1];
    uF32[6] = lineRgb[2];
    // For own draw in intersection blend modes, pass upstreamMaxWidthPx so intersection nodes size to max(upW, ownW).
    // For normal draw (blendMode == 0), set to 0 so every segment draws at its exact independent widthPx.
    uF32[7] = blendModeIdx > 0 ? opts.upstreamMaxWidthPx : 0.0;

    uF32[8] = negModeMap[opts.negSpaceMode] ?? 1;
    uF32[9] = opts.negSpaceOpacity;
    uF32[10] = opts.negSpaceShift;
    uF32[11] = GEOLOOM_GRID_W;

    uF32[12] = GEOLOOM_GRID_H;
    uF32[13] = opts.glow;
    uF32[14] = opts.junctionDots;
    uF32[15] = lineColorMap[opts.lineColorMode] ?? 1;

    const videoInTex = this.getConnectedInputTexture(layer, nodeId, 'video_in');
    uF32[16] = videoInTex ? 1.0 : 0.0;
    uF32[17] = opts.videoBlend;
    uF32[18] = blendModeIdx;
    uF32[19] = timeSec;

    uF32[20] = target.width;
    uF32[21] = target.height;
    uF32[22] = pal ? 1.0 : 0.0;
    uF32[23] = pal ? pal.count : 0.0;

    if (pal) {
      for (let i = 0; i < Math.min(8, pal.colors.length); i++) {
        const c = pal.colors[i];
        uF32[24 + i * 4] = c[0];
        uF32[24 + i * 4 + 1] = c[1];
        uF32[24 + i * 4 + 2] = c[2];
        uF32[24 + i * 4 + 3] = c[3] ?? 1.0;
      }
    }
    this.device.queue.writeBuffer(uniformBuf, 0, uF32);

    const safeVideoTex = videoInTex || this.blankTexture;

    // Pass 1: Background + Sub-Texel Anti-Aliased Enclosed Cell Shading
    const bgLayout = this.effectLayouts.get('GeoLoomBg') || this.geoLoomBgPipeline.getBindGroupLayout(0);
    const bgBindGroup = this.device.createBindGroup({
      layout: bgLayout,
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: safeVideoTex.createView() },
        { binding: 2, resource: cellTex.createView() },
        { binding: 3, resource: this.sampler },
      ]
    });
    const pass1 = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: target.createView(),
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: 'clear',
        storeOp: 'store'
      }]
    });
    pass1.setPipeline(this.geoLoomBgPipeline);
    pass1.setBindGroup(0, bgBindGroup);
    pass1.draw(3);
    pass1.end();

    // Pass 2: Instanced Line Segments (48 bytes/instance, up to 40,000 segments)
    const maxInstances = 40000;
    const instByteSize = maxInstances * 48;
    let instBuf = this.geoLoomInstanceBufs[nodeId];
    if (!instBuf || instBuf.size < instByteSize) {
      if (instBuf) instBuf.destroy();
      instBuf = this.device.createBuffer({
        size: instByteSize,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      });
      this.geoLoomInstanceBufs[nodeId] = instBuf;
      this.geoLoomUploadedCount[nodeId] = 0;
      this.geoLoomLastResetCount[nodeId] = -1;
    }

    const totalAvailable = sim.combinedSegments.length;
    const instCount = Math.min(maxInstances, totalAvailable);
    const prevUploaded = this.geoLoomUploadedCount[nodeId] ?? 0;
    const canIncremental =
      opts.allowIncrementalUpload &&
      !opts.hasUpstream &&
      !colorChanged &&
      (this.geoLoomLastResetCount[nodeId] ?? -1) === sim.resetCount &&
      instCount >= prevUploaded &&
      totalAvailable <= maxInstances;

    if (instCount > 0) {
      if (canIncremental) {
        const delta = instCount - prevUploaded;
        if (delta > 0) {
          const packed = sim.packSegmentRange(this.geoLoomScratchBuf, prevUploaded, delta);
          this.device.queue.writeBuffer(instBuf, prevUploaded * 48, this.geoLoomScratchBuf, 0, packed * 12);
        }
      } else {
        const startIdx = Math.max(0, totalAvailable - instCount);
        const packed = sim.packSegmentRange(this.geoLoomScratchBuf, startIdx, instCount);
        this.device.queue.writeBuffer(instBuf, 0, this.geoLoomScratchBuf, 0, packed * 12);
      }
      this.geoLoomUploadedCount[nodeId] = instCount;
      this.geoLoomLastResetCount[nodeId] = sim.resetCount;

      const linesLayout = this.effectLayouts.get('GeoLoomLines') || this.geoLoomLinesPipeline.getBindGroupLayout(0);
      const upstreamCount = Math.min(instCount, sim.upstreamSegmentCount);
      const ownCount = Math.max(0, instCount - upstreamCount);

      if (blendModeIdx > 0 && upstreamCount > 0 && ownCount > 0) {
        // Two-slice pixel-exact intersection mixing:
        // 1) Render upstream segments into geoLoomUpLineTex (blendMode=0)
        // 2) Render upstream segments onto target (blendMode=0)
        // 3) Render own segments onto target sampling geoLoomUpLineTex (blendMode=1..4)
        let upTex = this.geoLoomUpLineTex[nodeId];
        if (!upTex || upTex.width !== target.width || upTex.height !== target.height) {
          if (upTex) upTex.destroy();
          upTex = this.device.createTexture({
            size: [target.width, target.height, 1],
            format: this.format,
            usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
          });
          this.geoLoomUpLineTex[nodeId] = upTex;
        }

        // Mask uniform buffer: expand upstream mask width to max(upW, ownW) so thin upstream x thick downstream
        // also forms a full max(upW, ownW) intersection node!
        const maskUniformBuf = this.getUniformBuffer(`${nodeId}.geoloom_mask_uniforms`, 256);
        const maskF32 = new Float32Array(uF32);
        maskF32[7] = opts.lineWidth; // minMaskWidthPx = ownLineWidth
        maskF32[18] = 0; // blendMode = over
        this.device.queue.writeBuffer(maskUniformBuf, 0, maskF32);

        const maskBindGroup = this.device.createBindGroup({
          layout: linesLayout,
          entries: [
            { binding: 0, resource: { buffer: maskUniformBuf } },
            { binding: 1, resource: safeVideoTex.createView() },
            { binding: 2, resource: this.sampler },
            { binding: 3, resource: this.blankTexture.createView() },
          ]
        });

        const passUpMask = commandEncoder.beginRenderPass({
          colorAttachments: [{
            view: upTex.createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 0 },
            loadOp: 'clear',
            storeOp: 'store'
          }]
        });
        passUpMask.setPipeline(this.geoLoomLinesPipeline);
        passUpMask.setBindGroup(0, maskBindGroup);
        passUpMask.setVertexBuffer(0, instBuf);
        passUpMask.draw(6, upstreamCount, 0, 0);
        passUpMask.end();

        // Visual upstream uniform buffer: draw upstream segments on target at their exact independent widthPx (uF32[7] = 0)
        const upUniformBuf = this.getUniformBuffer(`${nodeId}.geoloom_up_uniforms`, 256);
        const upF32 = new Float32Array(uF32);
        upF32[7] = 0.0;
        upF32[18] = 0; // blendMode = over for upstream slice
        this.device.queue.writeBuffer(upUniformBuf, 0, upF32);

        const upBindGroup = this.device.createBindGroup({
          layout: linesLayout,
          entries: [
            { binding: 0, resource: { buffer: upUniformBuf } },
            { binding: 1, resource: safeVideoTex.createView() },
            { binding: 2, resource: this.sampler },
            { binding: 3, resource: this.blankTexture.createView() },
          ]
        });

        const ownBindGroup = this.device.createBindGroup({
          layout: linesLayout,
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: safeVideoTex.createView() },
            { binding: 2, resource: this.sampler },
            { binding: 3, resource: upTex.createView() },
          ]
        });

        const pass2 = commandEncoder.beginRenderPass({
          colorAttachments: [{
            view: target.createView(),
            loadOp: 'load',
            storeOp: 'store'
          }]
        });
        pass2.setPipeline(this.geoLoomLinesPipeline);
        pass2.setBindGroup(0, upBindGroup);
        pass2.setVertexBuffer(0, instBuf);
        pass2.draw(6, upstreamCount, 0, 0);
        pass2.setBindGroup(0, ownBindGroup);
        pass2.draw(6, ownCount, 0, upstreamCount);
        pass2.end();
      } else {
        // Fast single-draw path (Z-order stack or standalone loom)
        const baseUniformBuf = blendModeIdx > 0
          ? (() => {
              const b = this.getUniformBuffer(`${nodeId}.geoloom_up_uniforms`, 256);
              const f = new Float32Array(uF32);
              f[7] = 0.0;
              f[18] = 0;
              this.device.queue.writeBuffer(b, 0, f);
              return b;
            })()
          : uniformBuf;
        const linesBindGroup = this.device.createBindGroup({
          layout: linesLayout,
          entries: [
            { binding: 0, resource: { buffer: baseUniformBuf } },
            { binding: 1, resource: safeVideoTex.createView() },
            { binding: 2, resource: this.sampler },
            { binding: 3, resource: this.blankTexture.createView() },
          ]
        });
        const pass2 = commandEncoder.beginRenderPass({
          colorAttachments: [{
            view: target.createView(),
            loadOp: 'load',
            storeOp: 'store'
          }]
        });
        pass2.setPipeline(this.geoLoomLinesPipeline);
        pass2.setBindGroup(0, linesBindGroup);
        pass2.setVertexBuffer(0, instBuf);
        pass2.draw(6, instCount);
        pass2.end();
      }
    }

    // Copy to matte_out if connected
    const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
    if (isMatteConnected) {
      const matteTex = this.ensureTexture(nodeId, 'matte_out');
      commandEncoder.copyTextureToTexture(
        { texture: target },
        { texture: matteTex },
        { width: target.width, height: target.height }
      );
    }
  }

  private renderHyperFold(
    layer: LayerState,
    nodeId: string,
    ef: HyperFoldEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    const prevTime = this.hyperFoldLastTime[nodeId] ?? timeSec;
    const dt = Math.max(0.001, Math.min(0.05, timeSec - prevTime));
    this.hyperFoldLastTime[nodeId] = timeSec;

    // Reset trigger
    const resetTs = ef.resetTrigger ?? 0;
    const prevResetTs = this.hyperFoldLastResetTs[nodeId] ?? 0;
    if (resetTs > prevResetTs) {
      this.hyperFoldLastResetTs[nodeId] = resetTs;
      this.hyperFoldZoomPhase[nodeId] = 0;
      this.hyperFoldRotPhase[nodeId] = 0;
    }
    const resetTrigVal = this.getEffectiveParam(layer, nodeId, 'reset_trig', 0.0, timeSec);
    const prevResetTrig = this.hyperFoldLastResetTrig[nodeId] ?? 0.0;
    if (resetTrigVal > 0.5 && prevResetTrig <= 0.5) {
      this.hyperFoldZoomPhase[nodeId] = 0;
      this.hyperFoldRotPhase[nodeId] = 0;
    }
    this.hyperFoldLastResetTrig[nodeId] = resetTrigVal;

    // Pulse trigger + decay envelope
    let pulseEnv = (this.hyperFoldPulseEnv[nodeId] ?? 0) * Math.exp(-dt * 6.0);
    const pulseTs = ef.pulseTrigger ?? 0;
    const prevPulseTs = this.hyperFoldLastPulseTs[nodeId] ?? 0;
    if (pulseTs > prevPulseTs) {
      this.hyperFoldLastPulseTs[nodeId] = pulseTs;
      pulseEnv = 1.0;
    }
    const pulseTrigVal = this.getEffectiveParam(layer, nodeId, 'pulse_trig', 0.0, timeSec);
    const prevPulseTrig = this.hyperFoldLastPulseTrig[nodeId] ?? 0.0;
    if (pulseTrigVal > 0.5 && prevPulseTrig <= 0.5) {
      pulseEnv = 1.0;
    }
    this.hyperFoldLastPulseTrig[nodeId] = pulseTrigVal;

    // Audio reactivity
    let audioZoomBoost = 0;
    let audioFoldBoost = 0;
    let audioMorphBoost = 0;
    let invertFlag = 0;
    if (ef.audioPreset && ef.audioPreset !== 'off') {
      let busId = 'master';
      const audioEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
      if (audioEdge) {
        const srcEff = layer.effects.find(e => e.id === audioEdge.fromNodeId);
        if (srcEff?.type === 'AudioSource') {
          busId = (srcEff as any).busId || 'master';
        } else {
          const baseId = audioEdge.fromNodeId === 'source' ? layer.id : audioEdge.fromNodeId;
          busId = (audioEdge.fromPort === 'ch1_out' || audioEdge.fromPort === 'ch2_out')
            ? `${baseId}__${audioEdge.fromPort}`
            : baseId;
        }
      }
      const busData = AudioEngine.getInstance().getBusData(busId);
      if (busData) {
        const sens = ef.audioSensitivity ?? 1.0;
        const bass = (busData.bands?.bass ?? 0) * sens;
        const mid = (busData.bands?.mid ?? 0) * sens;
        const high = (busData.bands?.high ?? 0) * sens;
        if (ef.audioPreset === 'bass_zoom') {
          audioZoomBoost = bass * 2.2;
          pulseEnv = Math.max(pulseEnv, Math.min(1, bass * 0.7));
        } else if (ef.audioPreset === 'mid_fold') {
          audioFoldBoost = mid * 45.0;
        } else if (ef.audioPreset === 'high_morph') {
          audioMorphBoost = high * 0.45;
        } else if (ef.audioPreset === 'kick_invert') {
          if (bass > 0.75) {
            invertFlag = 1;
            pulseEnv = 1.0;
          }
        }
      }
    }
    this.hyperFoldPulseEnv[nodeId] = pulseEnv;

    const zoomSpeed = this.getEffectiveParam(layer, nodeId, 'zoomSpeed', ef.zoomSpeed ?? 0.45, timeSec)
      + this.getSignalValue(layer, nodeId, 'zoom_cv', 0) * 2.0
      + audioZoomBoost;
    const rotSpeed = this.getEffectiveParam(layer, nodeId, 'rotationSpeed', ef.rotationSpeed ?? 0.12, timeSec)
      + this.getSignalValue(layer, nodeId, 'rot_cv', 0) * 1.5;

    if (!ef.paused) {
      this.hyperFoldZoomPhase[nodeId] = (this.hyperFoldZoomPhase[nodeId] ?? 0) + zoomSpeed * dt;
      this.hyperFoldRotPhase[nodeId] = (this.hyperFoldRotPhase[nodeId] ?? 0) + rotSpeed * dt;
    }

    const zoomPhase = this.hyperFoldZoomPhase[nodeId] ?? 0;
    const rotPhase = this.hyperFoldRotPhase[nodeId] ?? 0;
    const zoomScale = Math.max(0.2, this.getEffectiveParam(layer, nodeId, 'zoomScale', ef.zoomScale ?? 1.0, timeSec));
    const foldDeg = this.getEffectiveParam(layer, nodeId, 'foldAngle', ef.foldAngle ?? 32, timeSec)
      + this.getSignalValue(layer, nodeId, 'fold_cv', 0) * 90.0
      + audioFoldBoost;
    const morph = Math.max(0, Math.min(1, this.getEffectiveParam(layer, nodeId, 'morph', ef.morph ?? 0.45, timeSec)
      + this.getSignalValue(layer, nodeId, 'morph_cv', 0) * 0.8
      + audioMorphBoost));
    const paletteShift = this.getEffectiveParam(layer, nodeId, 'paletteShift', ef.paletteShift ?? 0.0, timeSec)
      + this.getSignalValue(layer, nodeId, 'shift_cv', 0);

    const presetMap: Record<string, number> = {
      julia_orbit: 0,
      hyperbolic_tiling: 1,
      kaleido_ifs: 2,
      voronoi_dual: 3,
      mandelbulb_slice: 4,
    };
    const colorMap: Record<string, number> = {
      palette_smooth: 0,
      orbit_trap: 1,
      edge_wire: 2,
      depth_shade: 3,
      video_trap: 4,
    };

    const uniformBuf = this.getUniformBuffer(`${nodeId}.hyperfold_uniforms`, 256);
    const uF32 = new Float32Array(64);
    const videoInTex = this.getConnectedInputTexture(layer, nodeId, 'video_in');
    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
    const aspect = target.width / Math.max(1, target.height);

    uF32[0] = presetMap[ef.preset] ?? 2;
    uF32[1] = colorMap[ef.colorMode] ?? 0;
    uF32[2] = zoomPhase;
    uF32[3] = zoomScale;

    uF32[4] = ef.symmetryOrder ?? 6;
    uF32[5] = ef.iterations ?? 8;
    uF32[6] = (foldDeg * Math.PI) / 180.0;
    uF32[7] = morph;

    uF32[8] = ef.warpAmount ?? 0.15;
    uF32[9] = rotPhase;
    uF32[10] = ef.tiltX ?? 0.0;
    uF32[11] = ef.tiltY ?? 0.0;

    uF32[12] = ef.depthFog ?? 0.35;
    uF32[13] = paletteShift;
    uF32[14] = ef.paletteCycles ?? 2.0;
    uF32[15] = ef.edgeGlow ?? 0.45;

    uF32[16] = ef.contrast ?? 1.15;
    uF32[17] = ef.bgOpacity ?? 1.0;
    uF32[18] = videoInTex ? 1.0 : 0.0;
    uF32[19] = ef.videoMix ?? 0.65;

    uF32[20] = target.width;
    uF32[21] = target.height;
    uF32[22] = pal ? 1.0 : 0.0;
    uF32[23] = pal ? pal.count : 0.0;

    uF32[24] = pulseEnv;
    uF32[25] = invertFlag;
    uF32[26] = timeSec;
    uF32[27] = aspect;

    if (pal) {
      for (let i = 0; i < Math.min(8, pal.colors.length); i++) {
        const c = pal.colors[i];
        uF32[28 + i * 4] = c[0];
        uF32[28 + i * 4 + 1] = c[1];
        uF32[28 + i * 4 + 2] = c[2];
        uF32[28 + i * 4 + 3] = c[3] ?? 1.0;
      }
    }

    const outlineRgb = this.parseHexRgb(ef.outlineColor || '#000000', [0, 0, 0]);
    uF32[60] = outlineRgb[0];
    uF32[61] = outlineRgb[1];
    uF32[62] = outlineRgb[2];
    uF32[63] = ef.outlineEnabled ? (ef.outlineWidth ?? 1.5) : 0.0;

    this.device.queue.writeBuffer(uniformBuf, 0, uF32);

    const layout = this.effectLayouts.get('HyperFold') || this.hyperFoldPipeline.getBindGroupLayout(0);
    const safeVideoTex = videoInTex || this.blankTexture;
    const bindGroup = this.device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: safeVideoTex.createView() },
        { binding: 2, resource: this.sampler },
      ]
    });

    const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
    const matteTex = this.ensureTexture(nodeId, 'matte_out');
    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [
        { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
        { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' },
      ]
    });
    pass.setPipeline(this.hyperFoldPipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3);
    pass.end();
  }

  private renderPixelEcology(
    layer: LayerState,
    nodeId: string,
    ef: PixelEcologyEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    let sim = this.pixelEcologySims[nodeId];
    if (!sim) {
      let hash = 1;
      for (let i = 0; i < nodeId.length; i++) {
        hash = (hash * 41 + nodeId.charCodeAt(i)) | 0;
      }
      sim = new PixelEcologySimulation(Math.abs(hash) + 1);
      this.pixelEcologySims[nodeId] = sim;
    }

    const prevTime = this.pixelEcologyLastTime[nodeId] ?? timeSec;
    const dt = Math.max(0.001, Math.min(0.05, timeSec - prevTime));
    this.pixelEcologyLastTime[nodeId] = timeSec;

    const fallbackPreset = getPixelEcologyPreset(ef.preset || 'predator_prey');
    const species = ef.species?.length === 6 ? ef.species : fallbackPreset.species;
    const matrix = ef.matrix?.length === 6 ? ef.matrix : fallbackPreset.matrix;
    const layout = ef.emitterLayout || 'scatter';
    const seedDensity = ef.seedDensity ?? 0.14;

    // Handle clearTrigger & clear_trig
    const clearTs = ef.clearTrigger ?? 0;
    const prevClearTs = this.pixelEcologyLastClearTs[nodeId] ?? 0;
    if (clearTs > prevClearTs) {
      this.pixelEcologyLastClearTs[nodeId] = clearTs;
      sim.clear();
      sim.seedBurst(layout, species, seedDensity);
    }
    const clearTrigVal = this.getEffectiveParam(layer, nodeId, 'clear_trig', 0.0, timeSec);
    const prevClearTrig = this.pixelEcologyLastClearTrig[nodeId] ?? 0.0;
    if (clearTrigVal > 0.5 && prevClearTrig <= 0.5) {
      sim.clear();
      sim.seedBurst(layout, species, seedDensity);
    }
    this.pixelEcologyLastClearTrig[nodeId] = clearTrigVal;

    // Handle seedTrigger & seed_trig
    const seedTs = ef.seedTrigger ?? 0;
    const prevSeedTs = this.pixelEcologyLastSeedTs[nodeId] ?? 0;
    if (seedTs > prevSeedTs) {
      this.pixelEcologyLastSeedTs[nodeId] = seedTs;
      sim.seedBurst(layout, species, seedDensity * 0.5);
    }
    const seedTrigVal = this.getEffectiveParam(layer, nodeId, 'seed_trig', 0.0, timeSec);
    const prevSeedTrig = this.pixelEcologyLastSeedTrig[nodeId] ?? 0.0;
    if (seedTrigVal > 0.5 && prevSeedTrig <= 0.5) {
      sim.seedBurst(layout, species, seedDensity * 0.5);
    }
    this.pixelEcologyLastSeedTrig[nodeId] = seedTrigVal;

    // Handle mutateTrigger & mutate_trig
    const mutateTs = ef.mutateTrigger ?? 0;
    const prevMutateTs = this.pixelEcologyLastMutateTs[nodeId] ?? 0;
    if (mutateTs > prevMutateTs) {
      this.pixelEcologyLastMutateTs[nodeId] = mutateTs;
      sim.mutateWave(species, 0.22);
    }
    const mutateTrigVal = this.getEffectiveParam(layer, nodeId, 'mutate_trig', 0.0, timeSec);
    const prevMutateTrig = this.pixelEcologyLastMutateTrig[nodeId] ?? 0.0;
    if (mutateTrigVal > 0.5 && prevMutateTrig <= 0.5) {
      sim.mutateWave(species, 0.22);
    }
    this.pixelEcologyLastMutateTrig[nodeId] = mutateTrigVal;

    // Audio reactivity
    let audioEnergy = 0;
    let audioMutateBoost = 0;
    if (ef.audioPreset && ef.audioPreset !== 'off') {
      let busId = 'master';
      const audioEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
      if (audioEdge) {
        const srcEff = layer.effects.find(e => e.id === audioEdge.fromNodeId);
        if (srcEff?.type === 'AudioSource') {
          busId = (srcEff as any).busId || 'master';
        } else {
          const baseId = audioEdge.fromNodeId === 'source' ? layer.id : audioEdge.fromNodeId;
          busId = (audioEdge.fromPort === 'ch1_out' || audioEdge.fromPort === 'ch2_out')
            ? `${baseId}__${audioEdge.fromPort}`
            : baseId;
        }
      }
      const busData = AudioEngine.getInstance().getBusData(busId);
      if (busData) {
        const sens = ef.audioSensitivity ?? 1.0;
        const bass = (busData.bands?.bass ?? 0) * sens;
        const high = (busData.bands?.high ?? 0) * sens;
        if (ef.audioPreset === 'bass_speed') {
          audioEnergy = bass * 1.6;
        } else if (ef.audioPreset === 'high_mutate') {
          audioMutateBoost = high * 0.05;
        } else if (ef.audioPreset === 'kick_spawn' && bass > 0.72) {
          sim.seedBurst(layout, species, 0.02);
        } else if (ef.audioPreset === 'spectrum_seed' && (busData.peak ?? 0) * sens > 0.65) {
          sim.mutateWave(species, 0.04);
        }
      }
    }

    const simSpeed = Math.max(0.05, this.getEffectiveParam(layer, nodeId, 'simSpeed', ef.simSpeed ?? 1.2, timeSec) + this.getSignalValue(layer, nodeId, 'speed_cv', 0) * 2.5);
    const emitIntensity = Math.max(0, Math.min(1, this.getEffectiveParam(layer, nodeId, 'emitIntensity', ef.emitIntensity ?? 0.35, timeSec) + this.getSignalValue(layer, nodeId, 'emit_cv', 0) * 0.65));
    const mutationRate = Math.max(0, Math.min(0.2, this.getEffectiveParam(layer, nodeId, 'mutationRate', ef.mutationRate ?? 0.005, timeSec) + this.getSignalValue(layer, nodeId, 'mutate_cv', 0) * 0.04));

    sim.step(dt, {
      species,
      matrix,
      simSpeed,
      seedDensity,
      emitIntensity,
      mutationRate,
      boundaryMode: ef.boundaryMode || 'wrap',
      emitterLayout: layout,
      paused: Boolean(ef.paused),
      audioEnergy,
      audioMutateBoost,
    });

    // Ensure stateTex & lazily upload when sim.version increments
    let stateTex = this.pixelEcologyTex[nodeId];
    if (!stateTex) {
      stateTex = this.device.createTexture({
        size: [PE_GRID_W, PE_GRID_H, 1],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      });
      this.pixelEcologyTex[nodeId] = stateTex;
      this.pixelEcologyLastTexVer[nodeId] = -1;
    }
    if (this.pixelEcologyLastTexVer[nodeId] !== sim.version) {
      this.device.queue.writeTexture(
        { texture: stateTex },
        sim.rgbaOut,
        { bytesPerRow: PE_GRID_W * 4 },
        { width: PE_GRID_W, height: PE_GRID_H, depthOrArrayLayers: 1 }
      );
      this.pixelEcologyLastTexVer[nodeId] = sim.version;
    }

    // Pack uniforms (160 bytes = 40 floats: 4 header vec4 + 6 species vec4)
    const uniformBuf = this.getUniformBuffer(`${nodeId}.pixelecology_uniforms`, 160);
    const uF32 = new Float32Array(40);
    const bgRgb = this.parseHexRgb(ef.bgColor, [0.024, 0.031, 0.059]);
    const styleMap: Record<string, number> = { crisp: 0, rounded: 1, glow_dot: 2, soft_bio: 3 };
    const vidModeMap: Record<string, number> = { off: 0, backdrop: 1, tint: 2, luma_mask: 3 };
    const videoInTex = this.getConnectedInputTexture(layer, nodeId, 'video_in');

    uF32[0] = bgRgb[0];
    uF32[1] = bgRgb[1];
    uF32[2] = bgRgb[2];
    uF32[3] = ef.bgOpacity ?? 0.0;

    uF32[4] = PE_GRID_W;
    uF32[5] = PE_GRID_H;
    uF32[6] = styleMap[ef.pixelStyle] ?? 1;
    uF32[7] = ef.glow ?? 0.35;

    uF32[8] = ef.reactionFlash ?? 0.65;
    uF32[9] = vidModeMap[ef.videoMode] ?? 1;
    uF32[10] = videoInTex ? 1.0 : 0.0;
    uF32[11] = ef.videoMix ?? 0.5;

    uF32[12] = target.width;
    uF32[13] = target.height;

    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');
    for (let i = 0; i < 6; i++) {
      let rgb: [number, number, number];
      if (pal && pal.count > 0 && pal.colors.length > 0) {
        const c = pal.colors[i % Math.min(8, pal.count)];
        rgb = [c[0], c[1], c[2]];
      } else {
        rgb = this.parseHexRgb(species[i]?.color || '#ffffff', [1, 1, 1]);
      }
      uF32[16 + i * 4] = rgb[0];
      uF32[16 + i * 4 + 1] = rgb[1];
      uF32[16 + i * 4 + 2] = rgb[2];
      uF32[16 + i * 4 + 3] = 1.0;
    }
    this.device.queue.writeBuffer(uniformBuf, 0, uF32);

    const layoutBg = this.effectLayouts.get('PixelEcology') || this.pixelEcologyPipeline.getBindGroupLayout(0);
    const safeVideoTex = videoInTex || this.blankTexture;
    const bindGroup = this.device.createBindGroup({
      layout: layoutBg,
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: stateTex.createView() },
        { binding: 2, resource: safeVideoTex.createView() },
        { binding: 3, resource: this.sampler },
      ]
    });

    const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
    const matteTex = this.ensureTexture(nodeId, 'matte_out');
    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [
        { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
        { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' },
      ]
    });
    pass.setPipeline(this.pixelEcologyPipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3);
    pass.end();
  }

  private renderWaveTank(
    layer: LayerState,
    nodeId: string,
    ef: WaveTankEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    let texA = this.waveTankTexA[nodeId];
    let texB = this.waveTankTexB[nodeId];
    if (!texA || !texB) {
      if (texA) texA.destroy();
      if (texB) texB.destroy();
      const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
      texA = this.device.createTexture({ size: [WAVETANK_SIM_W, WAVETANK_SIM_H, 1], format: 'rgba16float', usage });
      texB = this.device.createTexture({ size: [WAVETANK_SIM_W, WAVETANK_SIM_H, 1], format: 'rgba16float', usage });
      this.waveTankTexA[nodeId] = texA;
      this.waveTankTexB[nodeId] = texB;
      this.waveTankInitialized[nodeId] = false;
    }

    const prevTime = this.waveTankLastTime[nodeId] ?? timeSec;
    const dt = Math.max(0.001, Math.min(0.05, timeSec - prevTime));
    this.waveTankLastTime[nodeId] = timeSec;

    // Clear on first init or clear trigger
    let doClear = !this.waveTankInitialized[nodeId];
    const clearTs = ef.clearTrigger ?? 0;
    const prevClearTs = this.waveTankLastClearTs[nodeId] ?? 0;
    if (clearTs > prevClearTs) {
      this.waveTankLastClearTs[nodeId] = clearTs;
      doClear = true;
    }
    const clearTrigVal = this.getEffectiveParam(layer, nodeId, 'clear_trig', 0.0, timeSec);
    const prevClearTrig = this.waveTankLastClearTrig[nodeId] ?? 0.0;
    if (clearTrigVal > 0.5 && prevClearTrig <= 0.5) {
      doClear = true;
    }
    this.waveTankLastClearTrig[nodeId] = clearTrigVal;

    if (doClear) {
      for (const tex of [texA, texB]) {
        const cp = commandEncoder.beginRenderPass({
          colorAttachments: [{ view: tex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }]
        });
        cp.end();
      }
      this.waveTankInitialized[nodeId] = true;
    }

    // Drop splash envelope
    let dropEnv = (this.waveTankDropEnv[nodeId] ?? 0) * Math.exp(-dt * 12.0);
    const dropTs = ef.dropTrigger ?? 0;
    const prevDropTs = this.waveTankLastDropTs[nodeId] ?? 0;
    if (dropTs > prevDropTs) {
      this.waveTankLastDropTs[nodeId] = dropTs;
      dropEnv = 1.0;
    }
    const dropTrigVal = this.getEffectiveParam(layer, nodeId, 'drop_trig', 0.0, timeSec);
    const prevDropTrig = this.waveTankLastDropTrig[nodeId] ?? 0.0;
    if (dropTrigVal > 0.5 && prevDropTrig <= 0.5) {
      dropEnv = 1.0;
    }
    this.waveTankLastDropTrig[nodeId] = dropTrigVal;

    // Audio reactivity
    const audioBands = new Float32Array(8);
    let freqBoost = 0;
    let modeNBoost = 0;
    if (ef.audioPreset && ef.audioPreset !== 'off') {
      let busId = 'master';
      const audioEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
      if (audioEdge) {
        const srcEff = layer.effects.find(e => e.id === audioEdge.fromNodeId);
        if (srcEff?.type === 'AudioSource') {
          busId = (srcEff as any).busId || 'master';
        } else {
          const baseId = audioEdge.fromNodeId === 'source' ? layer.id : audioEdge.fromNodeId;
          busId = (audioEdge.fromPort === 'ch1_out' || audioEdge.fromPort === 'ch2_out')
            ? `${baseId}__${audioEdge.fromPort}`
            : baseId;
        }
      }
      const busData = AudioEngine.getInstance().getBusData(busId);
      if (busData) {
        const sens = ef.audioSensitivity ?? 1.0;
        const bass = (busData.bands?.bass ?? 0) * sens;
        const mid = (busData.bands?.mid ?? 0) * sens;
        const high = (busData.bands?.high ?? 0) * sens;
        if (ef.audioPreset === 'harmonic_fft') {
          const fft = busData.fft;
          if (fft && fft.length >= 8) {
            const stride = Math.max(1, Math.floor(fft.length / 8));
            for (let b = 0; b < 8; b++) {
              audioBands[b] = Math.min(2, (fft[b * stride] ?? 0) * sens * 2.0);
            }
          } else {
            audioBands[0] = bass;
            audioBands[1] = bass;
            audioBands[2] = mid;
            audioBands[3] = mid;
            audioBands[4] = high;
            audioBands[5] = high;
          }
        } else if (ef.audioPreset === 'bass_drop') {
          if (bass > 0.72) dropEnv = 1.0;
          audioBands.fill(bass * 0.6);
        } else if (ef.audioPreset === 'freq_track') {
          freqBoost = (mid * 6.0 + high * 8.0);
        } else if (ef.audioPreset === 'chladni_morph') {
          modeNBoost = Math.round(mid * 3.0);
        }
      }
    }
    this.waveTankDropEnv[nodeId] = dropEnv;

    const modeMap: Record<string, number> = {
      ripple_tank: 0, chladni_plate: 1, cymatics_dish: 2, caustic_pool: 3, interference_array: 4
    };
    const renderModeMap: Record<string, number> = {
      caustics: 0, crests: 1, chladni_sand: 2, phase_rainbow: 3, normal_chrome: 4
    };
    const layoutMap: Record<string, number> = {
      ring: 0, grid: 1, dipole: 2, line: 3, center: 4
    };
    const boundaryMap: Record<string, number> = { reflect: 0, absorb: 1, wrap: 2 };
    const vidModeMap: Record<string, number> = {
      off: 0, refract: 1, obstacle_reflect: 2, obstacle_absorb: 3, excite: 4
    };

    const frequency = Math.max(0.2, this.getEffectiveParam(layer, nodeId, 'frequency', ef.frequency ?? 5.0, timeSec)
      + this.getSignalValue(layer, nodeId, 'freq_cv', 0) * 10.0
      + freqBoost);
    const damping = Math.max(0.85, Math.min(0.999, this.getEffectiveParam(layer, nodeId, 'damping', ef.damping ?? 0.988, timeSec)
      - this.getSignalValue(layer, nodeId, 'damp_cv', 0) * 0.06));
    const amplitude = Math.max(0.05, this.getEffectiveParam(layer, nodeId, 'amplitude', ef.amplitude ?? 1.0, timeSec)
      + this.getSignalValue(layer, nodeId, 'amp_cv', 0) * 1.2);
    const modeN = Math.max(1, Math.min(12, Math.round(this.getEffectiveParam(layer, nodeId, 'modeN', ef.modeN ?? 3, timeSec)
      + this.getSignalValue(layer, nodeId, 'mode_cv', 0) * 6.0
      + modeNBoost)));

    const uniformBuf = this.getUniformBuffer(`${nodeId}.wavetank_uniforms`, 256);
    const uF32 = new Float32Array(64);
    const bgRgb = this.parseHexRgb(ef.bgColor, [0.02, 0.039, 0.078]);
    const videoInTex = this.getConnectedInputTexture(layer, nodeId, 'video_in');
    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');

    uF32[0] = modeMap[ef.mode] ?? 0;
    uF32[1] = renderModeMap[ef.renderMode] ?? 0;
    uF32[2] = layoutMap[ef.emitterLayout] ?? 0;
    uF32[3] = boundaryMap[ef.boundaryMode] ?? 0;

    uF32[4] = ef.emitterCount ?? 4;
    uF32[5] = frequency;
    uF32[6] = ef.waveSpeed ?? 0.55;
    uF32[7] = damping;

    uF32[8] = amplitude;
    uF32[9] = ef.phaseSpread ?? 0.0;
    uF32[10] = modeN;
    uF32[11] = ef.modeM ?? 5;

    uF32[12] = ef.refraction ?? 0.45;
    uF32[13] = ef.specular ?? 0.55;
    uF32[14] = ef.paletteShift ?? 0.0;
    uF32[15] = ef.bgOpacity ?? 1.0;

    uF32[16] = bgRgb[0];
    uF32[17] = bgRgb[1];
    uF32[18] = bgRgb[2];
    uF32[19] = dropEnv;

    uF32[20] = vidModeMap[ef.videoMode] ?? 1;
    uF32[21] = videoInTex ? 1.0 : 0.0;
    uF32[22] = ef.videoMix ?? 0.65;
    uF32[23] = timeSec;

    uF32[24] = WAVETANK_SIM_W;
    uF32[25] = WAVETANK_SIM_H;
    uF32[26] = pal ? 1.0 : 0.0;
    uF32[27] = pal ? Math.min(7, pal.count) : 0.0;

    for (let b = 0; b < 4; b++) {
      uF32[28 + b] = audioBands[b];
      uF32[32 + b] = audioBands[4 + b];
    }

    if (pal) {
      for (let i = 0; i < Math.min(7, pal.colors.length); i++) {
        const c = pal.colors[i];
        uF32[36 + i * 4] = c[0];
        uF32[36 + i * 4 + 1] = c[1];
        uF32[36 + i * 4 + 2] = c[2];
        uF32[36 + i * 4 + 3] = c[3] ?? 1.0;
      }
    }
    this.device.queue.writeBuffer(uniformBuf, 0, uF32);

    const layoutBg = this.effectLayouts.get('WaveTank') || this.waveTankSimPipeline.getBindGroupLayout(0);
    const safeVideoTex = videoInTex || this.blankTexture;
    let pp = Boolean(this.waveTankPingPong[nodeId]);

    // Step 1: 2 ping-pong PDE sub-steps per frame (when unpaused)
    if (!ef.paused) {
      for (let step = 0; step < 2; step++) {
        const srcTex = pp ? texB : texA;
        const dstTex = pp ? texA : texB;
        const simBg = this.device.createBindGroup({
          layout: layoutBg,
          entries: [
            { binding: 0, resource: { buffer: uniformBuf } },
            { binding: 1, resource: srcTex.createView() },
            { binding: 2, resource: safeVideoTex.createView() },
            { binding: 3, resource: this.sampler },
          ]
        });
        const simPass = commandEncoder.beginRenderPass({
          colorAttachments: [{ view: dstTex.createView(), loadOp: 'clear', clearValue: { r: 0, g: 0, b: 0, a: 0 }, storeOp: 'store' }]
        });
        simPass.setPipeline(this.waveTankSimPipeline);
        simPass.setBindGroup(0, simBg);
        simPass.draw(3);
        simPass.end();
        pp = !pp;
      }
      this.waveTankPingPong[nodeId] = pp;
    }

    // Step 2: Render final caustics/chladni/cymatics to video_out + matte_out
    const latestWaveTex = pp ? texB : texA;
    const renderBg = this.device.createBindGroup({
      layout: layoutBg,
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: latestWaveTex.createView() },
        { binding: 2, resource: safeVideoTex.createView() },
        { binding: 3, resource: this.sampler },
      ]
    });
    const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
    const matteTex = this.ensureTexture(nodeId, 'matte_out');
    const outPass = commandEncoder.beginRenderPass({
      colorAttachments: [
        { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
        { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' },
      ]
    });
    outPass.setPipeline(this.waveTankRenderPipeline);
    outPass.setBindGroup(0, renderBg);
    outPass.draw(3);
    outPass.end();
  }

  private renderTuringLab(
    layer: LayerState,
    nodeId: string,
    ef: TuringLabEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    let texA = this.turingTexA[nodeId];
    let texB = this.turingTexB[nodeId];
    if (!texA || !texB) {
      if (texA) texA.destroy();
      if (texB) texB.destroy();
      const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
      texA = this.device.createTexture({ size: [TURING_SIM_W, TURING_SIM_H, 1], format: 'rgba16float', usage });
      texB = this.device.createTexture({ size: [TURING_SIM_W, TURING_SIM_H, 1], format: 'rgba16float', usage });
      this.turingTexA[nodeId] = texA;
      this.turingTexB[nodeId] = texB;
      this.turingInitialized[nodeId] = false;
    }

    const prevTime = this.turingLastTime[nodeId] ?? timeSec;
    const dt = Math.max(0.001, Math.min(0.05, timeSec - prevTime));
    this.turingLastTime[nodeId] = timeSec;

    // Clear / reseed trigger
    let doInit = !this.turingInitialized[nodeId];
    const clearTs = ef.clearTrigger ?? 0;
    const prevClearTs = this.turingLastClearTs[nodeId] ?? 0;
    if (clearTs > prevClearTs) {
      this.turingLastClearTs[nodeId] = clearTs;
      doInit = true;
    }
    const clearTrigVal = this.getEffectiveParam(layer, nodeId, 'clear_trig', 0.0, timeSec);
    const prevClearTrig = this.turingLastClearTrig[nodeId] ?? 0.0;
    if (clearTrigVal > 0.5 && prevClearTrig <= 0.5) {
      doInit = true;
    }
    this.turingLastClearTrig[nodeId] = clearTrigVal;

    // Seed droplet impulse
    let seedEnv = (this.turingSeedEnv[nodeId] ?? 0) * Math.exp(-dt * 10.0);
    const seedTs = ef.seedTrigger ?? 0;
    const prevSeedTs = this.turingLastSeedTs[nodeId] ?? 0;
    if (seedTs > prevSeedTs) {
      this.turingLastSeedTs[nodeId] = seedTs;
      seedEnv = 1.0;
    }
    const seedTrigVal = this.getEffectiveParam(layer, nodeId, 'seed_trig', 0.0, timeSec);
    const prevSeedTrig = this.turingLastSeedTrig[nodeId] ?? 0.0;
    if (seedTrigVal > 0.5 && prevSeedTrig <= 0.5) {
      seedEnv = 1.0;
    }
    this.turingLastSeedTrig[nodeId] = seedTrigVal;

    // Audio reactivity
    let feedBoost = 0;
    let killBoost = 0;
    let anisoBoost = 0;
    if (ef.audioPreset && ef.audioPreset !== 'off') {
      let busId = 'master';
      const audioEdge = layer.graph?.edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
      if (audioEdge) {
        const srcEff = layer.effects.find(e => e.id === audioEdge.fromNodeId);
        if (srcEff?.type === 'AudioSource') {
          busId = (srcEff as any).busId || 'master';
        } else {
          const baseId = audioEdge.fromNodeId === 'source' ? layer.id : audioEdge.fromNodeId;
          busId = (audioEdge.fromPort === 'ch1_out' || audioEdge.fromPort === 'ch2_out')
            ? `${baseId}__${audioEdge.fromPort}`
            : baseId;
        }
      }
      const busData = AudioEngine.getInstance().getBusData(busId);
      if (busData) {
        const sens = ef.audioSensitivity ?? 1.0;
        const bass = (busData.bands?.bass ?? 0) * sens;
        const mid = (busData.bands?.mid ?? 0) * sens;
        const high = (busData.bands?.high ?? 0) * sens;
        if (ef.audioPreset === 'kick_seed' && bass > 0.72) {
          seedEnv = 1.0;
        } else if (ef.audioPreset === 'bass_feed') {
          feedBoost = bass * 0.015;
        } else if (ef.audioPreset === 'mid_aniso') {
          anisoBoost = mid * 0.65;
        } else if (ef.audioPreset === 'high_kill') {
          killBoost = high * 0.01;
        }
      }
    }
    this.turingSeedEnv[nodeId] = seedEnv;

    const feedRate = Math.max(0.008, Math.min(0.11, this.getEffectiveParam(layer, nodeId, 'feedRate', ef.feedRate ?? 0.0545, timeSec)
      + this.getSignalValue(layer, nodeId, 'feed_cv', 0) * 0.025
      + feedBoost));
    const killRate = Math.max(0.025, Math.min(0.085, this.getEffectiveParam(layer, nodeId, 'killRate', ef.killRate ?? 0.0620, timeSec)
      + this.getSignalValue(layer, nodeId, 'kill_cv', 0) * 0.015
      + killBoost));
    const anisotropy = Math.max(0, Math.min(0.95, this.getEffectiveParam(layer, nodeId, 'anisotropy', ef.anisotropy ?? 0.0, timeSec)
      + this.getSignalValue(layer, nodeId, 'aniso_cv', 0) * 0.65
      + anisoBoost));
    const flowAngleDeg = this.getEffectiveParam(layer, nodeId, 'flowAngle', ef.flowAngle ?? 0, timeSec)
      + this.getSignalValue(layer, nodeId, 'angle_cv', 0) * 180.0;

    const seedPatMap: Record<string, number> = { center_ring: 0, scatter: 1, grid: 2, cross: 3 };
    const renderModeMap: Record<string, number> = {
      bio_shaded: 0, contour_ink: 1, gradient_map: 2, neon_veins: 3, video_morph: 4
    };
    const vidModeMap: Record<string, number> = {
      off: 0, nutrient_seed: 1, edge_guide: 2, composite: 3
    };

    const uniformBuf = this.getUniformBuffer(`${nodeId}.turing_uniforms`, 256);
    const uF32 = new Float32Array(64);
    const bgRgb = this.parseHexRgb(ef.bgColor, [0.024, 0.035, 0.071]);
    const videoInTex = this.getConnectedInputTexture(layer, nodeId, 'video_in');
    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');

    uF32[0] = feedRate;
    uF32[1] = killRate;
    uF32[2] = ef.diffA ?? 1.0;
    uF32[3] = ef.diffB ?? 0.42;

    uF32[4] = anisotropy;
    uF32[5] = (flowAngleDeg * Math.PI) / 180.0;
    uF32[6] = ef.dualScale ?? 0.2;
    uF32[7] = 1.0; // stable dtStep for Gray-Scott PDE

    uF32[8] = 0.0; // initFlag = 0 for normal sim & render
    uF32[9] = seedPatMap[ef.seedPattern] ?? 0;
    uF32[10] = seedEnv;
    uF32[11] = renderModeMap[ef.renderMode] ?? 0;

    uF32[12] = ef.relief ?? 0.55;
    uF32[13] = ef.paletteShift ?? 0.0;
    uF32[14] = ef.contrast ?? 1.2;
    uF32[15] = ef.bgOpacity ?? 0.0;

    uF32[16] = bgRgb[0];
    uF32[17] = bgRgb[1];
    uF32[18] = bgRgb[2];
    uF32[19] = timeSec;

    uF32[20] = vidModeMap[ef.videoMode] ?? 1;
    uF32[21] = videoInTex ? 1.0 : 0.0;
    uF32[22] = ef.videoMix ?? 0.55;
    uF32[23] = TURING_SIM_W;

    uF32[24] = TURING_SIM_H;
    uF32[25] = pal ? 1.0 : 0.0;
    uF32[26] = pal ? pal.count : 0.0;
    uF32[27] = 0.0;

    if (pal) {
      for (let i = 0; i < Math.min(8, pal.colors.length); i++) {
        const c = pal.colors[i];
        uF32[28 + i * 4] = c[0];
        uF32[28 + i * 4 + 1] = c[1];
        uF32[28 + i * 4 + 2] = c[2];
        uF32[28 + i * 4 + 3] = c[3] ?? 1.0;
      }
    }
    this.device.queue.writeBuffer(uniformBuf, 0, uF32);

    const layoutBg = this.effectLayouts.get('TuringLab') || this.turingLabSimPipeline.getBindGroupLayout(0);
    const safeVideoTex = videoInTex || this.blankTexture;
    let pp = Boolean(this.turingPingPong[nodeId]);

    // Optional GPU init / reseed pass using separate initUniformBuf so sim steps aren't overwritten
    if (doInit) {
      const initBuf = this.getUniformBuffer(`${nodeId}.turing_init_uniforms`, 256);
      const initF32 = new Float32Array(uF32);
      initF32[8] = 1.0;
      this.device.queue.writeBuffer(initBuf, 0, initF32);

      const srcTex = pp ? texB : texA;
      const dstTex = pp ? texA : texB;
      const initBg = this.device.createBindGroup({
        layout: layoutBg,
        entries: [
          { binding: 0, resource: { buffer: initBuf } },
          { binding: 1, resource: srcTex.createView() },
          { binding: 2, resource: safeVideoTex.createView() },
          { binding: 3, resource: this.sampler },
        ]
      });
      const initPass = commandEncoder.beginRenderPass({
        colorAttachments: [{ view: dstTex.createView(), loadOp: 'clear', clearValue: { r: 1, g: 0, b: 0, a: 1 }, storeOp: 'store' }]
      });
      initPass.setPipeline(this.turingLabSimPipeline);
      initPass.setBindGroup(0, initBg);
      initPass.draw(3);
      initPass.end();
      pp = !pp;
      this.turingPingPong[nodeId] = pp;
      this.turingInitialized[nodeId] = true;
    }

    // Ping-pong reaction-diffusion PDE sub-steps
    const subSteps = ef.paused ? 0 : Math.max(1, Math.min(10, Math.round(ef.simSpeed ?? 6)));
    for (let step = 0; step < subSteps; step++) {
      const srcTex = pp ? texB : texA;
      const dstTex = pp ? texA : texB;
      const simBg = this.device.createBindGroup({
        layout: layoutBg,
        entries: [
          { binding: 0, resource: { buffer: uniformBuf } },
          { binding: 1, resource: srcTex.createView() },
          { binding: 2, resource: safeVideoTex.createView() },
          { binding: 3, resource: this.sampler },
        ]
      });
      const simPass = commandEncoder.beginRenderPass({
        colorAttachments: [{ view: dstTex.createView(), loadOp: 'clear', clearValue: { r: 1, g: 0, b: 0, a: 1 }, storeOp: 'store' }]
      });
      simPass.setPipeline(this.turingLabSimPipeline);
      simPass.setBindGroup(0, simBg);
      simPass.draw(3);
      simPass.end();
      pp = !pp;
    }
    this.turingPingPong[nodeId] = pp;

    // Render final organic pattern -> video_out + matte_out
    const latestTex = pp ? texB : texA;
    const renderBg = this.device.createBindGroup({
      layout: layoutBg,
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: latestTex.createView() },
        { binding: 2, resource: safeVideoTex.createView() },
        { binding: 3, resource: this.sampler },
      ]
    });
    const isMatteConnected = (layer.graph?.edges || []).some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
    const matteTex = this.ensureTexture(nodeId, 'matte_out');
    const outPass = commandEncoder.beginRenderPass({
      colorAttachments: [
        { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
        { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' },
      ]
    });
    outPass.setPipeline(this.turingLabRenderPipeline);
    outPass.setBindGroup(0, renderBg);
    outPass.draw(3);
    outPass.end();
  }

  private renderOpArtEngine(
    layer: LayerState,
    nodeId: string,
    ef: OpArtEngineEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    if (!this.opArtPipeline) return;

    const prevTime = this.opArtLastTime[nodeId] ?? timeSec;
    const dt = Math.max(0.0, Math.min(0.1, timeSec - prevTime));
    this.opArtLastTime[nodeId] = timeSec;

    const edges = layer.graph?.edges || [];

    // Audio reactivity via AudioEngine bus resolution
    let audioEnv = 0.0;
    if (ef.audioPreset && ef.audioPreset !== 'off') {
      let busId = 'master';
      const audioEdge = edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
      if (audioEdge) {
        const srcEff = layer.effects.find(e => e.id === audioEdge.fromNodeId);
        if (srcEff?.type === 'AudioSource') {
          busId = (srcEff as any).busId || 'master';
        } else {
          const baseId = audioEdge.fromNodeId === 'source' ? layer.id : audioEdge.fromNodeId;
          busId = (audioEdge.fromPort === 'ch1_out' || audioEdge.fromPort === 'ch2_out')
            ? `${baseId}__${audioEdge.fromPort}`
            : baseId;
        }
      }
      const busData = AudioEngine.getInstance().getBusData(busId);
      if (busData) {
        const sens = ef.audioSensitivity ?? 1.0;
        audioEnv = Math.max(0.0, ((busData.bands?.bass ?? 0) * 0.6 + (busData.bands?.mid ?? 0) * 0.4) * sens);
      }
    }

    const freqCv = this.getSignalValue(layer, nodeId, 'freq_cv', -1);
    const angleCv = this.getSignalValue(layer, nodeId, 'angle_cv', -1);
    const warpCv = this.getSignalValue(layer, nodeId, 'warp_cv', -1);
    const phaseCv = this.getSignalValue(layer, nodeId, 'phase_cv', 0);
    const stepTrigVal = this.getEffectiveParam(layer, nodeId, 'step_trig', 0.0, timeSec);
    const invertTrigVal = this.getEffectiveParam(layer, nodeId, 'invert_trig', 0.0, timeSec);

    // Rising edge handling for step_trig & invert_trig (UI button or CV trigger)
    const stepTs = ef.stepTrigger ?? 0;
    const prevStepTs = this.opArtLastStepTs[nodeId] ?? 0;
    this.opArtLastStepTs[nodeId] = stepTs;
    const prevStepTrig = this.opArtLastStepTrig[nodeId] ?? 0.0;
    this.opArtLastStepTrig[nodeId] = stepTrigVal;
    if ((stepTs > 0 && stepTs !== prevStepTs) || (stepTrigVal > 0.5 && prevStepTrig <= 0.5)) {
      this.opArtStepOffset[nodeId] = (this.opArtStepOffset[nodeId] ?? 0.0) + 0.5;
    }

    const invertTs = ef.invertTrigger ?? 0;
    const prevInvertTs = this.opArtLastInvertTs[nodeId] ?? 0;
    this.opArtLastInvertTs[nodeId] = invertTs;
    const prevInvertTrig = this.opArtLastInvertTrig[nodeId] ?? 0.0;
    this.opArtLastInvertTrig[nodeId] = invertTrigVal;
    if ((invertTs > 0 && invertTs !== prevInvertTs) || (invertTrigVal > 0.5 && prevInvertTrig <= 0.5)) {
      this.opArtInvertToggle[nodeId] = !(this.opArtInvertToggle[nodeId] ?? false);
    }

    let driftSpeed = this.getEffectiveParam(layer, nodeId, 'driftSpeed', ef.driftSpeed ?? 0.35, timeSec);
    if (ef.audioPreset === 'drift') {
      driftSpeed += audioEnv * 1.4;
    }
    const nextPhase = (this.opArtPhase[nodeId] ?? 0.0) + dt * driftSpeed;
    this.opArtPhase[nodeId] = nextPhase;

    let phase = nextPhase + phaseCv * 2.0;
    if (ef.audioPreset === 'strobe_phase') {
      phase += Math.floor(audioEnv * 4.0) * 0.5;
    }

    const baseFreq = this.getEffectiveParam(layer, nodeId, 'frequency', ef.frequency ?? 18.0, timeSec);
    const freq = Math.max(1.0, baseFreq * (freqCv >= 0 ? 0.4 + freqCv * 1.6 : 1.0));
    const freqRatio = Math.max(0.2, this.getEffectiveParam(layer, nodeId, 'freqRatio', ef.freqRatio ?? 1.06, timeSec));
    const baseAngle = this.getEffectiveParam(layer, nodeId, 'angleDeg', ef.angleDeg ?? 15.0, timeSec);
    const angleRad = (baseAngle + (angleCv >= 0 ? (angleCv - 0.5) * 180.0 : 0.0)) * (Math.PI / 180.0);
    const angleDeltaRad = this.getEffectiveParam(layer, nodeId, 'angleDelta', ef.angleDelta ?? 7.0, timeSec) * (Math.PI / 180.0);
    const duty = Math.max(0.04, Math.min(0.96, this.getEffectiveParam(layer, nodeId, 'dutyCycle', ef.dutyCycle ?? 0.5, timeSec)));
    const softness = Math.max(0.0, Math.min(1.0, this.getEffectiveParam(layer, nodeId, 'edgeSoftness', ef.edgeSoftness ?? 0.08, timeSec)));
    const baseWarp = this.getEffectiveParam(layer, nodeId, 'warpAmount', ef.warpAmount ?? 0.35, timeSec);
    let warpAmount = Math.max(0.0, Math.min(2.0, baseWarp + (warpCv >= 0 ? (warpCv - 0.5) * 1.0 : 0.0)));
    if (ef.audioPreset === 'warp_pulse') {
      warpAmount += audioEnv * 0.65;
    }
    const warpFreq = Math.max(0.5, this.getEffectiveParam(layer, nodeId, 'warpFreq', ef.warpFreq ?? 2.5, timeSec));

    const modeMap: Record<string, number> = {
      moire_linear: 0,
      moire_radial: 1,
      riley_ribbons: 2,
      vasarely_sphere: 3,
      spiral_vortex: 4,
      hex_illusion: 5,
    };
    const combineMap: Record<string, number> = {
      xor: 0,
      multiply: 1,
      difference: 2,
      add: 3,
      min: 4,
    };
    const schemeMap: Record<string, number> = {
      bw: 0,
      complement: 1,
      riley_pop: 2,
      chromostereo: 3,
      palette: 4,
      mono_alpha: 5,
    };
    const videoModeMap: Record<string, number> = {
      off: 0,
      phase_mod: 1,
      warp_field: 2,
      luma_duty: 3,
      invert_mask: 4,
    };

    const videoInTex = this.getConnectedInputTexture(layer, nodeId, 'video_in');
    const safeVideoTex = videoInTex || this.blankTexture;
    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');

    const cA = this.parseHexRgb(ef.colorA, [0.97, 0.97, 0.95]);
    const cB = this.parseHexRgb(ef.colorB, [0.05, 0.05, 0.06]);
    const cAcc = this.parseHexRgb(ef.accentColor, [1.0, 0.16, 0.43]);

    const aspect = target.width / Math.max(1, target.height);
    const invertFlag = Boolean(ef.invert) !== Boolean(this.opArtInvertToggle[nodeId]) ? 1.0 : 0.0;

    const uniforms = new Float32Array(64);
    uniforms[0] = target.width;
    uniforms[1] = target.height;
    uniforms[2] = aspect;
    uniforms[3] = timeSec;

    uniforms[4] = freq;
    uniforms[5] = freqRatio;
    uniforms[6] = angleRad;
    uniforms[7] = angleDeltaRad;

    uniforms[8] = duty;
    uniforms[9] = softness;
    uniforms[10] = warpAmount;
    uniforms[11] = warpFreq;

    uniforms[12] = phase;
    uniforms[13] = modeMap[ef.mode] ?? 0;
    uniforms[14] = combineMap[ef.combineOp] ?? 0;
    uniforms[15] = schemeMap[ef.colorScheme] ?? 0;

    uniforms[16] = videoModeMap[ef.videoMode] ?? 0;
    uniforms[17] = ef.videoMix ?? 0.65;
    uniforms[18] = videoInTex ? 1.0 : 0.0;
    uniforms[19] = invertFlag;

    uniforms[20] = audioEnv;
    uniforms[21] = ef.bgOpacity ?? 1.0;
    uniforms[22] = pal ? 1.0 : 0.0;
    uniforms[23] = this.opArtStepOffset[nodeId] ?? 0.0;

    uniforms[24] = cA[0]; uniforms[25] = cA[1]; uniforms[26] = cA[2]; uniforms[27] = 1.0;
    uniforms[28] = cB[0]; uniforms[29] = cB[1]; uniforms[30] = cB[2]; uniforms[31] = 1.0;
    uniforms[32] = cAcc[0]; uniforms[33] = cAcc[1]; uniforms[34] = cAcc[2]; uniforms[35] = 1.0;

    for (let i = 0; i < 5; i++) {
      const c = pal && pal.colors.length > 0
        ? pal.colors[Math.min(i, pal.colors.length - 1)]
        : cA;
      const base = 36 + i * 4;
      uniforms[base] = c[0];
      uniforms[base + 1] = c[1];
      uniforms[base + 2] = c[2];
      uniforms[base + 3] = 1.0;
    }

    const uniformBuf = this.getUniformBuffer(`${nodeId}.opart_uniforms`, 256);
    this.device.queue.writeBuffer(uniformBuf, 0, uniforms);

    const layoutBg = this.effectLayouts.get('OpArtEngine') || this.opArtPipeline.getBindGroupLayout(0);
    const bg = this.device.createBindGroup({
      layout: layoutBg,
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: safeVideoTex.createView() },
        { binding: 2, resource: this.sampler },
      ]
    });

    const isMatteConnected = edges.some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
    const matteTex = this.ensureTexture(nodeId, 'matte_out');
    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [
        { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
        { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' },
      ]
    });
    pass.setPipeline(this.opArtPipeline);
    pass.setBindGroup(0, bg);
    pass.draw(3);
    pass.end();
  }

  private renderTopoStream(
    layer: LayerState,
    nodeId: string,
    ef: TopoStreamEffect,
    target: GPUTexture,
    timeSec: number,
    commandEncoder: GPUCommandEncoder
  ) {
    if (!this.topoStreamPipeline) return;

    const prevTime = this.topoLastTime[nodeId] ?? timeSec;
    const dt = Math.max(0.0, Math.min(0.1, timeSec - prevTime));
    this.topoLastTime[nodeId] = timeSec;

    const edges = layer.graph?.edges || [];

    // Audio reactivity
    let audioEnv = 0.0;
    if (ef.audioPreset && ef.audioPreset !== 'off') {
      let busId = 'master';
      const audioEdge = edges.find(e => e.toNodeId === nodeId && e.toPort === 'audio_in');
      if (audioEdge) {
        const srcEff = layer.effects.find(e => e.id === audioEdge.fromNodeId);
        if (srcEff?.type === 'AudioSource') {
          busId = (srcEff as any).busId || 'master';
        } else {
          const baseId = audioEdge.fromNodeId === 'source' ? layer.id : audioEdge.fromNodeId;
          busId = (audioEdge.fromPort === 'ch1_out' || audioEdge.fromPort === 'ch2_out')
            ? `${baseId}__${audioEdge.fromPort}`
            : baseId;
        }
      }
      const busData = AudioEngine.getInstance().getBusData(busId);
      if (busData) {
        const sens = ef.audioSensitivity ?? 1.0;
        audioEnv = Math.max(0.0, ((busData.bands?.bass ?? 0) * 0.6 + (busData.bands?.mid ?? 0) * 0.4) * sens);
      }
    }

    const curlCv = this.getSignalValue(layer, nodeId, 'curl_cv', -1);
    const scaleCv = this.getSignalValue(layer, nodeId, 'scale_cv', -1);
    const speedCv = this.getSignalValue(layer, nodeId, 'speed_cv', -1);
    const contourCv = this.getSignalValue(layer, nodeId, 'contour_cv', -1);
    const reseedTrigVal = this.getEffectiveParam(layer, nodeId, 'reseed_trig', 0.0, timeSec);
    const pulseTrigVal = this.getEffectiveParam(layer, nodeId, 'pulse_trig', 0.0, timeSec);

    const reseedTs = ef.reseedTrigger ?? 0;
    const prevReseedTs = this.topoLastReseedTs[nodeId] ?? 0;
    this.topoLastReseedTs[nodeId] = reseedTs;
    const prevReseedTrig = this.topoLastReseedTrig[nodeId] ?? 0.0;
    this.topoLastReseedTrig[nodeId] = reseedTrigVal;
    if ((reseedTs > 0 && reseedTs !== prevReseedTs) || (reseedTrigVal > 0.5 && prevReseedTrig <= 0.5)) {
      this.topoSeedOffset[nodeId] = (this.topoSeedOffset[nodeId] ?? 0.0) + 1.37;
    }

    let pulseEnv = (this.topoPulseEnv[nodeId] ?? 0.0) * Math.exp(-dt * 4.5);
    const pulseTs = ef.pulseTrigger ?? 0;
    const prevPulseTs = this.topoLastPulseTs[nodeId] ?? 0;
    this.topoLastPulseTs[nodeId] = pulseTs;
    const prevPulseTrig = this.topoLastPulseTrig[nodeId] ?? 0.0;
    this.topoLastPulseTrig[nodeId] = pulseTrigVal;
    if ((pulseTs > 0 && pulseTs !== prevPulseTs) || (pulseTrigVal > 0.5 && prevPulseTrig <= 0.5)) {
      pulseEnv = 1.0;
    }
    if (ef.audioPreset === 'flow_pulse') {
      pulseEnv = Math.max(pulseEnv, Math.min(1.5, audioEnv));
    }
    this.topoPulseEnv[nodeId] = pulseEnv;

    let flowSpeed = this.getEffectiveParam(layer, nodeId, 'flowSpeed', ef.flowSpeed ?? 0.65, timeSec);
    if (speedCv >= 0) {
      flowSpeed *= (0.2 + speedCv * 1.8);
    }
    if (ef.audioPreset === 'flow_pulse') {
      flowSpeed += audioEnv * 0.9;
    }
    const phase = (this.topoPhase[nodeId] ?? 0.0) + dt * flowSpeed;
    this.topoPhase[nodeId] = phase;

    const baseScale = this.getEffectiveParam(layer, nodeId, 'scale', ef.scale ?? 3.2, timeSec);
    const scale = Math.max(0.4, baseScale * (scaleCv >= 0 ? 0.5 + scaleCv * 1.5 : 1.0));

    let curlStrength = this.getEffectiveParam(layer, nodeId, 'curlStrength', ef.curlStrength ?? 1.1, timeSec);
    if (curlCv >= 0) {
      curlStrength *= (0.2 + curlCv * 1.8);
    }
    if (ef.audioPreset === 'curl_surge') {
      curlStrength += audioEnv * 1.1;
    }

    const octaves = Math.max(1, Math.min(5, Math.round(this.getEffectiveParam(layer, nodeId, 'octaves', ef.octaves ?? 3, timeSec))));
    const streamDensity = Math.max(2.0, this.getEffectiveParam(layer, nodeId, 'streamDensity', ef.streamDensity ?? 18.0, timeSec));
    const streamLength = Math.max(0.1, Math.min(1.5, this.getEffectiveParam(layer, nodeId, 'streamLength', ef.streamLength ?? 0.65, timeSec)));
    let contourLevels = Math.max(2.0, this.getEffectiveParam(layer, nodeId, 'contourLevels', ef.contourLevels ?? 12.0, timeSec));
    if (contourCv >= 0) {
      contourLevels = Math.max(2.0, contourLevels * (0.4 + contourCv * 1.6));
    }
    if (ef.audioPreset === 'contour_shift') {
      contourLevels += audioEnv * 6.0;
    }
    const lineWidth = Math.max(0.3, Math.min(3.0, this.getEffectiveParam(layer, nodeId, 'lineWidth', ef.lineWidth ?? 1.1, timeSec)));
    const contrast = Math.max(0.4, this.getEffectiveParam(layer, nodeId, 'contrast', ef.contrast ?? 1.25, timeSec));

    const fieldModeMap: Record<string, number> = {
      curl_turbulence: 0,
      dipole_vortex: 1,
      saddle_node: 2,
      harmonic_terrain: 3,
      magnetic_ribbons: 4,
    };
    const renderStyleMap: Record<string, number> = {
      streamlines: 0,
      topo_contours: 1,
      hybrid_map: 2,
      vector_ribbons: 3,
    };
    const colorModeMap: Record<string, number> = {
      topo_atlas: 0,
      neon_flow: 1,
      ink_paper: 2,
      angle_spectrum: 3,
      palette: 4,
    };
    const videoModeMap: Record<string, number> = {
      off: 0,
      luma_terrain: 1,
      grad_steer: 2,
      color_flow: 3,
      mask_stream: 4,
    };

    const videoInTex = this.getConnectedInputTexture(layer, nodeId, 'video_in');
    const safeVideoTex = videoInTex || this.blankTexture;
    const pal = this.getConnectedPalette(layer, nodeId, 'palette_in');

    const lineRgb = this.parseHexRgb(ef.lineColor, [0.22, 0.74, 0.97]);
    const bgRgb = this.parseHexRgb(ef.bgColor, [0.03, 0.04, 0.08]);
    const aspect = target.width / Math.max(1, target.height);

    const uniforms = new Float32Array(64);
    uniforms[0] = target.width;
    uniforms[1] = target.height;
    uniforms[2] = aspect;
    uniforms[3] = timeSec;

    uniforms[4] = scale;
    uniforms[5] = curlStrength;
    uniforms[6] = octaves;
    uniforms[7] = phase;

    uniforms[8] = streamDensity;
    uniforms[9] = streamLength;
    uniforms[10] = contourLevels;
    uniforms[11] = lineWidth;

    uniforms[12] = fieldModeMap[ef.fieldMode] ?? 0;
    uniforms[13] = renderStyleMap[ef.renderStyle] ?? 2;
    uniforms[14] = colorModeMap[ef.colorMode] ?? 0;
    uniforms[15] = contrast;

    uniforms[16] = videoModeMap[ef.videoMode] ?? 1;
    uniforms[17] = ef.videoMix ?? 0.65;
    uniforms[18] = videoInTex ? 1.0 : 0.0;
    uniforms[19] = pulseEnv;

    uniforms[20] = ef.bgOpacity ?? 0.0;
    uniforms[21] = pal ? 1.0 : 0.0;
    uniforms[22] = this.topoSeedOffset[nodeId] ?? 0.0;
    uniforms[23] = audioEnv;

    uniforms[24] = lineRgb[0]; uniforms[25] = lineRgb[1]; uniforms[26] = lineRgb[2]; uniforms[27] = 1.0;
    uniforms[28] = bgRgb[0]; uniforms[29] = bgRgb[1]; uniforms[30] = bgRgb[2]; uniforms[31] = 1.0;

    for (let i = 0; i < 5; i++) {
      const c = pal && pal.colors.length > 0
        ? pal.colors[Math.min(i, pal.colors.length - 1)]
        : lineRgb;
      const base = 32 + i * 4;
      uniforms[base] = c[0];
      uniforms[base + 1] = c[1];
      uniforms[base + 2] = c[2];
      uniforms[base + 3] = 1.0;
    }

    const uniformBuf = this.getUniformBuffer(`${nodeId}.topostream_uniforms`, 256);
    this.device.queue.writeBuffer(uniformBuf, 0, uniforms);

    const layoutBg = this.effectLayouts.get('TopoStream') || this.topoStreamPipeline.getBindGroupLayout(0);
    const bg = this.device.createBindGroup({
      layout: layoutBg,
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: safeVideoTex.createView() },
        { binding: 2, resource: this.sampler },
      ]
    });

    const isMatteConnected = edges.some(c => c.fromNodeId === nodeId && c.fromPort === 'matte_out');
    const matteTex = this.ensureTexture(nodeId, 'matte_out');
    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [
        { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' },
        { view: matteTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: isMatteConnected ? 'store' : 'discard' },
      ]
    });
    pass.setPipeline(this.topoStreamPipeline);
    pass.setBindGroup(0, bg);
    pass.draw(3);
    pass.end();
  }
}

export function calculatePalettePositions(
  activeStops: { weight?: number; active?: boolean }[],
  spreadVal: number = 0
): number[] {
  const count = Math.min(8, activeStops.length);
  const positions: number[] = new Array(8).fill(0);
  if (count <= 1) {
    positions[0] = 0.0;
    return positions;
  }
  let totalWeightSpan = 0;
  for (let i = 0; i < count; i++) {
    totalWeightSpan += Math.max(0.01, activeStops[i].weight || 1.0);
  }
  positions[0] = 0.0;
  let accumulated = 0;
  const spreadMultiplier = Math.pow(2.0, spreadVal * 2.0);
  for (let i = 0; i < count - 1; i++) {
    accumulated += Math.max(0.01, activeStops[i].weight || 1.0);
    let pos = accumulated / totalWeightSpan;
    if (spreadVal !== 0) {
      pos = Math.pow(pos, spreadMultiplier);
    }
    positions[i + 1] = pos;
  }
  return positions;
}

