import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useEngineStore } from '../store';
import {
  SensorEngine,
  computePerspectiveProximity,
  proximityToImageY,
  mapVelocityToCV
} from '../../sensor/SensorEngine';
import { getOpticalSensorPorts } from '../../components/NodeGraph/portDefs';
import { SignalDispatcher } from '../SignalDispatcher';
import { createDefaultEffect } from '../moduleFactory';
import { LayerState, OpticalSensorEffect, SensorZoneConfig } from '../types';

vi.mock('../AudioEngine', () => ({
  AudioEngine: {
    getInstance: () => ({
      context: { currentTime: 0 },
      resume: vi.fn(),
      registerMediaElement: vi.fn(),
      registerStream: vi.fn(),
      unregisterMediaElement: vi.fn(),
      setModuleMute: vi.fn(),
      setLayerMute: vi.fn(),
      setMasterMute: vi.fn(),
      setLayerAudioTarget: vi.fn(),
      connectTransformer: vi.fn(),
      connectModulator: vi.fn(),
      disconnectNode: vi.fn(),
      updateTransformerNode: vi.fn(),
      updateModulatorNode: vi.fn(),
      getTransformerBus: vi.fn(),
      getTransformerOutput: vi.fn(),
      getBusData: vi.fn(),
      getAllBuses: vi.fn(() => []),
      getPeakVolume: vi.fn(() => 0.5),
      update: vi.fn()
    })
  }
}));

describe('Sensor System', () => {
  beforeEach(() => {
    useEngineStore.setState({
      sensorSystem: {
        deviceId: '',
        enabled: true,
        mirror: true,
        sensors: []
      }
    });
  });

  describe('Store Actions', () => {
    it('initializes with default state', () => {
      const state = useEngineStore.getState();
      expect(state.sensorSystem).toBeDefined();
      expect(state.sensorSystem?.deviceId).toBe('');
      expect(state.sensorSystem?.enabled).toBe(true);
      expect(state.sensorSystem?.mirror).toBe(true);
      expect(state.sensorSystem?.sensors).toEqual([]);
    });

    it('sets device id, enabled toggle, and mirror toggle', () => {
      useEngineStore.getState().setSensorSystemDevice('cam_xyz');
      expect(useEngineStore.getState().sensorSystem?.deviceId).toBe('cam_xyz');

      useEngineStore.getState().setSensorSystemEnabled(false);
      expect(useEngineStore.getState().sensorSystem?.enabled).toBe(false);

      expect(useEngineStore.getState().sensorSystem?.mirror).toBe(true);
      useEngineStore.getState().setSensorSystemMirror(false);
      expect(useEngineStore.getState().sensorSystem?.mirror).toBe(false);
    });

    it('adds, updates, reorders, and removes sensor zones', () => {
      const zone1: SensorZoneConfig = {
        id: 'zone_1',
        name: 'Zone A',
        type: 'rect',
        algorithm: 'motion',
        color: '#00e5ff',
        enabled: true,
        x: 0.1,
        y: 0.1,
        width: 0.2,
        height: 0.2,
        sensitivity: 0.5,
        threshold: 0.3,
        smoothing: 0.2
      };

      const zone2: SensorZoneConfig = {
        id: 'zone_2',
        name: 'Line B',
        type: 'line',
        algorithm: 'motion',
        color: '#ff007f',
        enabled: true,
        x1: 0.2,
        y1: 0.5,
        x2: 0.8,
        y2: 0.5,
        sensitivity: 0.6,
        threshold: 0.25,
        smoothing: 0.1,
        lineDirection: 'a_to_b'
      };

      useEngineStore.getState().addSensorZone(zone1);
      useEngineStore.getState().addSensorZone(zone2);

      let sensors = useEngineStore.getState().sensorSystem?.sensors || [];
      expect(sensors.length).toBe(2);
      expect(sensors[0].name).toBe('Zone A');
      expect(sensors[1].name).toBe('Line B');

      // Update
      useEngineStore.getState().updateSensorZone('zone_1', { name: 'Front Stage', sensitivity: 0.8 });
      sensors = useEngineStore.getState().sensorSystem?.sensors || [];
      expect(sensors[0].name).toBe('Front Stage');
      expect(sensors[0].sensitivity).toBe(0.8);

      // Reorder
      useEngineStore.getState().reorderSensorZones(0, 1);
      sensors = useEngineStore.getState().sensorSystem?.sensors || [];
      expect(sensors[0].id).toBe('zone_2');
      expect(sensors[1].id).toBe('zone_1');

      // Remove
      useEngineStore.getState().removeSensorZone('zone_2');
      sensors = useEngineStore.getState().sensorSystem?.sensors || [];
      expect(sensors.length).toBe(1);
      expect(sensors[0].id).toBe('zone_1');
    });
  });

  describe('Module Factory & Dispatcher Integration', () => {
    it('creates default OpticalSensor effect node', () => {
      const node = createDefaultEffect('OpticalSensor', 'opt_1') as OpticalSensorEffect;
      expect(node.type).toBe('OpticalSensor');
      expect(node.id).toBe('opt_1');
      expect(node.gain).toBe(1.0);
      expect(node.threshold).toBe(0.3);
    });

    it('dispatches optical sensor signals to node graph ports', () => {
      const engine = SensorEngine.getInstance();
      const allSignals = engine.getAllSignals();

      // Mock sensor engine output for zone_motion
      allSignals.set('zone_motion', {
        motion: 0.7,
        rawMotion: 0.75,
        gate: 1.0,
        trig: 1.0,
        r: 0.8,
        g: 0.4,
        b: 0.2,
        hue: 0.05,
        sat: 0.75,
        luma: 0.5,
      });

      const optNode: OpticalSensorEffect = {
        id: 'opt_node',
        type: 'OpticalSensor',
        sensorId: 'zone_motion',
        gain: 1.2,
        threshold: 0.4
      };

      const testLayer: LayerState = {
        id: 'layer_test',
        name: 'Test Layer',
        source: { type: 'None' } as any,
        effects: [optNode],
        modulators: {},
        opacity: 1.0,
        blendMode: 'normal',
        graph: { edges: [] },
        signalValues: {}
      };

      useEngineStore.setState({
        layers: {
          'layer_test': testLayer
        },
        layerOrder: ['layer_test'],
        activeLayerId: 'layer_test'
      });

      const dispatcher = SignalDispatcher.getInstance();
      dispatcher.compileLayer(testLayer);
      dispatcher.execute(true);

      const sigs = dispatcher.getLatestSignals('layer_test');
      expect(sigs['opt_node.motion_out']).toBeCloseTo(0.84, 2); // 0.7 * 1.2
      expect(sigs['opt_node.gate_out']).toBe(1.0);
      expect(sigs['opt_node.trig_out']).toBe(1.0);
      expect(sigs['opt_node.r_out']).toBe(0.8);
      expect(sigs['opt_node.g_out']).toBe(0.4);
      expect(sigs['opt_node.b_out']).toBe(0.2);
      expect(sigs['opt_node.hue_cv']).toBe(0.05);
      expect(sigs['opt_node.sat_cv']).toBe(0.75);
      expect(sigs['opt_node.luma_cv']).toBe(0.5);
      expect(sigs['opt_node.palette_out']).toBe(1.0);
    });
  });

  describe('Sensor Analysis Algorithms', () => {
    it('processes motion differencing and chrominance averaging on frames', () => {
      const engine = SensorEngine.getInstance();
      const state = useEngineStore.getState();

      const rectZone: SensorZoneConfig = {
        id: 'rect_test',
        name: 'Rect Zone',
        type: 'rect',
        algorithm: 'chrominance',
        color: '#ffe600',
        enabled: true,
        x: 0.0,
        y: 0.0,
        width: 1.0,
        height: 1.0,
        sensitivity: 0.5,
        threshold: 0.2,
        smoothing: 0.0
      };

      state.addSensorZone(rectZone);

      const w = 320;
      const h = 180;
      const totalPixels = w * h;
      const curr = new Uint8ClampedArray(totalPixels * 4);
      const prev = new Uint8ClampedArray(totalPixels * 4);

      // Fill current with bright yellow (R=255, G=230, B=0) and prev with black
      for (let i = 0; i < totalPixels * 4; i += 4) {
        curr[i] = 255;
        curr[i + 1] = 230;
        curr[i + 2] = 0;
        curr[i + 3] = 255;
      }

      const out = {
        motion: 0,
        rawMotion: 0,
        gate: 0,
        trig: 0,
        r: 0,
        g: 0,
        b: 0,
        hue: 0,
        sat: 0,
        luma: 0
      };

      (engine as any).processRectSensor(rectZone, curr, prev, w, h, out, performance.now());

      expect(out.r).toBeCloseTo(1.0, 2);
      expect(out.g).toBeCloseTo(0.9, 1);
      expect(out.b).toBe(0.0);
      expect(out.luma).toBeGreaterThan(0.5);
      expect(out.gate).toBe(1.0); // luma >= 0.2 threshold
      expect(out.motion).toBeGreaterThan(0.5); // diff from black
    });

    it('detects directional line crossing', () => {
      const engine = SensorEngine.getInstance();
      const lineZone: SensorZoneConfig = {
        id: 'line_dir_test',
        name: 'Tripwire',
        type: 'line',
        algorithm: 'motion',
        color: '#00e5ff',
        enabled: true,
        x1: 0.1,
        y1: 0.5,
        x2: 0.9,
        y2: 0.5,
        sensitivity: 0.5,
        threshold: 0.2,
        smoothing: 0.0,
        lineDirection: 'a_to_b'
      };

      const w = 320;
      const h = 180;
      const totalPixels = w * h;
      const curr = new Uint8ClampedArray(totalPixels * 4);
      const prev = new Uint8ClampedArray(totalPixels * 4);

      const out = {
        motion: 0,
        rawMotion: 0,
        gate: 0,
        trig: 0,
        r: 0,
        g: 0,
        b: 0,
        hue: 0,
        sat: 0,
        luma: 0
      };

      // Mock tracker state with strip A crossed first then B
      (engine as any).lineTrackers.set('line_dir_test', {
        sideAActive: true,
        sideBActive: false,
        timeA: 1000,
        timeB: 0,
        lastCrossTime: 0
      });

      // Now B activates at 1100 (deltaT = +100ms > 0, matching a_to_b)
      // Fill pixels along strip A and B with high motion
      for (let i = 0; i < totalPixels * 4; i += 4) {
        curr[i] = 255;
        curr[i + 1] = 255;
        curr[i + 2] = 255;
        curr[i + 3] = 255;
      }

      (engine as any).processLineSensor(lineZone, curr, prev, w, h, out, 1100);

      expect(out.gate).toBe(1.0);
      expect(out.trig).toBe(1.0);
    });
  });

  describe('Proximity Sensor & 3-Line Perspective Homography', () => {
    it('linearizes perspective foreshortening using 3-line cross-ratio', () => {
      // Suppose Far is at y=0.2, Mid (50% IRL) is at y=0.4 (foreshortened toward Far), Near is at y=0.8
      const farY = 0.2;
      const midY = 0.4;
      const nearY = 0.8;

      expect(computePerspectiveProximity(0.2, farY, midY, nearY)).toBeCloseTo(0.0, 5);
      expect(computePerspectiveProximity(0.4, farY, midY, nearY)).toBeCloseTo(0.5, 5);
      expect(computePerspectiveProximity(0.8, farY, midY, nearY)).toBeCloseTo(1.0, 5);

      // Halfway in pixels (y=0.5) is actually CLOSER than 50% IRL because Mid (50% IRL) is at y=0.4
      const pAtPixelMid = computePerspectiveProximity(0.5, farY, midY, nearY);
      expect(pAtPixelMid).toBeGreaterThan(0.5);
      expect(pAtPixelMid).toBeLessThan(1.0);

      // Inverse round-trip check
      for (const p of [0, 0.25, 0.5, 0.75, 1.0]) {
        const y = proximityToImageY(p, farY, midY, nearY);
        expect(computePerspectiveProximity(y, farY, midY, nearY)).toBeCloseTo(p, 4);
      }
    });

    it('tracks the closest person, respects holdLastValue, and fires directional threshold triggers', () => {
      const engine = SensorEngine.getInstance();
      const w = 320;
      const h = 180;
      const totalBytes = w * h * 4;
      const bg = new Uint8ClampedArray(totalBytes); // solid dark background (0,0,0)

      const paintBand = (buf: Uint8ClampedArray, yStartNorm: number, yEndNorm: number) => {
        const y0 = Math.floor(yStartNorm * h);
        const y1 = Math.floor(yEndNorm * h);
        for (let y = y0; y < y1; y++) {
          for (let x = 80; x < 240; x++) {
            const idx = (y * w + x) * 4;
            buf[idx] = 220;
            buf[idx + 1] = 220;
            buf[idx + 2] = 220;
            buf[idx + 3] = 255;
          }
        }
      };

      const proxZone: SensorZoneConfig = {
        id: 'prox_test_1',
        name: 'Stage Corridor',
        type: 'proximity',
        algorithm: 'proximity',
        color: '#00e5ff',
        enabled: true,
        x: 0.1,
        y: 0.1,
        width: 0.8,
        height: 0.8,
        farY: 0.1,
        midY: 0.35,
        nearY: 0.9,
        proximityTrackMode: 'closest',
        holdLastValue: false,
        proximityThresholds: [
          { id: 't1', name: 'T1', y: 0.35, direction: 'approaching' }, // 50% IRL
          { id: 't2', name: 'T2', y: 0.35, direction: 'receding' }     // 50% IRL
        ],
        sensitivity: 0.5,
        threshold: 0.3,
        smoothing: 0.0
      };

      const out = {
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
        detectedY: -1,
        thresholdTrigs: [0, 0, 0, 0]
      };

      // Frame 1: Empty room -> initializes threshold sides as 'far', proximity = 0
      const frameEmpty = new Uint8ClampedArray(totalBytes);
      (engine as any).processProximitySensor(proxZone, frameEmpty, bg, w, h, out, 1000);
      expect(out.gate).toBe(0);
      expect(out.proximity).toBe(0);

      // Frame 2: Two people — one far (y=0.15..0.25), one near (y=0.55..0.75)
      // Closest mode should lock onto y~0.75 (past midY=0.35 -> proximity > 0.5)
      const frameTwoPeople = new Uint8ClampedArray(totalBytes);
      paintBand(frameTwoPeople, 0.15, 0.25);
      paintBand(frameTwoPeople, 0.55, 0.75);
      (engine as any).processProximitySensor(proxZone, frameTwoPeople, bg, w, h, out, 1400);

      expect(out.gate).toBe(1.0);
      expect(out.proximity).toBeGreaterThan(0.75);
      expect(out.thresholdTrigs[0]).toBe(1.0); // T1 (approaching) fired!
      expect(out.thresholdTrigs[1]).toBe(0.0); // T2 (receding) did NOT fire!
      expect(out.trig).toBe(1.0);

      // Frame 3: Person backs up to far (y=0.12..0.20) -> crosses 50% IRL receding
      const frameFar = new Uint8ClampedArray(totalBytes);
      paintBand(frameFar, 0.12, 0.20);
      (engine as any).processProximitySensor(proxZone, frameFar, bg, w, h, out, 1800);

      expect(out.proximity).toBeLessThan(0.35);
      expect(out.thresholdTrigs[0]).toBe(0.0); // T1 expired & approaching only
      expect(out.thresholdTrigs[1]).toBe(1.0); // T2 (receding) fired!

      // Frame 4: Empty room with holdLastValue = false -> drops to 0
      (engine as any).processProximitySensor(proxZone, frameEmpty, bg, w, h, out, 2200);
      expect(out.gate).toBe(0);
      expect(out.proximity).toBe(0);

      // Frame 5 & 6: Detect near, then empty with holdLastValue = true -> holds value
      const holdZone: SensorZoneConfig = { ...proxZone, id: 'prox_hold', holdLastValue: true };
      (engine as any).processProximitySensor(holdZone, frameTwoPeople, bg, w, h, out, 2600);
      const heldProx = out.proximity;
      expect(heldProx).toBeGreaterThan(0.75);

      (engine as any).processProximitySensor(holdZone, frameEmpty, bg, w, h, out, 3000);
      expect(out.gate).toBe(0);
      expect(out.proximity).toBeCloseTo(heldProx, 4);
    });

    it('dispatches prox_out and t1_trig..t4_trig in SignalDispatcher', () => {
      const engine = SensorEngine.getInstance();
      const proxCfg: SensorZoneConfig = {
        id: 'zone_prox_dispatch',
        name: 'Prox Dispatch',
        type: 'proximity',
        algorithm: 'proximity',
        color: '#00e5ff',
        enabled: true,
        x: 0.1,
        y: 0.1,
        width: 0.8,
        height: 0.8,
        farY: 0.1,
        midY: 0.35,
        nearY: 0.9,
        sensitivity: 0.5,
        threshold: 0.3,
        smoothing: 0.2
      };
      useEngineStore.getState().addSensorZone(proxCfg);

      engine.getAllSignals().set('zone_prox_dispatch', {
        motion: 0.12,
        rawMotion: 0.12,
        gate: 1.0,
        trig: 1.0,
        r: 0,
        g: 0,
        b: 0,
        hue: 0,
        sat: 0,
        luma: 0,
        proximity: 0.65,
        rawProximity: 0.65,
        velocity: -0.45,
        rawVelocity: -0.5,
        detectedY: 0.6,
        thresholdTrigs: [0, 1.0, 0, 1.0]
      });

      const optNode: OpticalSensorEffect = {
        id: 'opt_prox',
        type: 'OpticalSensor',
        sensorId: 'zone_prox_dispatch',
        gain: 1.0,
        threshold: 0.5
      };

      const testLayer: LayerState = {
        id: 'layer_prox',
        name: 'Prox Layer',
        source: { type: 'None' } as any,
        effects: [optNode],
        modulators: {},
        opacity: 1.0,
        blendMode: 'normal',
        graph: { edges: [] },
        signalValues: {}
      };

      useEngineStore.setState({
        layers: { layer_prox: testLayer },
        layerOrder: ['layer_prox'],
        activeLayerId: 'layer_prox'
      });

      const dispatcher = SignalDispatcher.getInstance();
      dispatcher.compileLayer(testLayer);
      dispatcher.execute(true);

      const sigs = dispatcher.getLatestSignals('layer_prox');
      expect(sigs['opt_prox.prox_out']).toBeCloseTo(0.65, 3);
      expect(sigs['opt_prox.vel_out']).toBeCloseTo(-0.45, 3);
      expect(sigs['opt_prox.gate_out']).toBe(1.0); // corridor presence, not motion >= threshold
      expect(sigs['opt_prox.t1_trig']).toBe(0.0);
      expect(sigs['opt_prox.t2_trig']).toBe(1.0);
      expect(sigs['opt_prox.t3_trig']).toBe(0.0);
      expect(sigs['opt_prox.t4_trig']).toBe(1.0);
    });

    it('maps velocity through floor deadzone and ceiling saturation', () => {
      // Floor = 0.1, Ceiling = 1.1 -> span = 1.0
      expect(mapVelocityToCV(0.05, 0.1, 1.1)).toBe(0);
      expect(mapVelocityToCV(-0.09, 0.1, 1.1)).toBe(0);
      expect(mapVelocityToCV(0.6, 0.1, 1.1)).toBeCloseTo(0.5, 5);
      expect(mapVelocityToCV(-0.6, 0.1, 1.1)).toBeCloseTo(-0.5, 5);
      expect(mapVelocityToCV(2.5, 0.1, 1.1)).toBe(1.0);
      expect(mapVelocityToCV(-2.5, 0.1, 1.1)).toBe(-1.0);
    });

    it('generates dynamic OpticalSensor output ports per sensor type and threshold count', () => {
      // Unassigned -> motion_out, gate_out, trig_out
      expect(getOpticalSensorPorts(undefined).map(p => p.id)).toEqual(['motion_out', 'gate_out', 'trig_out']);

      // Chrominance -> color + palette + gate/trig (no motion/prox/vel)
      const chromaPorts = getOpticalSensorPorts({
        id: 'c1', name: 'Color', type: 'rect', algorithm: 'chrominance',
        color: '#fff', enabled: true, sensitivity: 0.5, threshold: 0.3, smoothing: 0.2
      }).map(p => p.id);
      expect(chromaPorts).toContain('hue_cv');
      expect(chromaPorts).toContain('palette_out');
      expect(chromaPorts).not.toContain('prox_out');
      expect(chromaPorts).not.toContain('vel_out');

      // Proximity with 1 threshold line -> prox_out, vel_out, gate_out, t1_trig ONLY
      const prox1 = getOpticalSensorPorts({
        id: 'p1', name: 'Prox 1', type: 'proximity', algorithm: 'proximity',
        color: '#0ff', enabled: true, sensitivity: 0.5, threshold: 0.3, smoothing: 0.2,
        proximityThresholds: [{ id: 'a', name: 'T1', y: 0.5, direction: 'both' }]
      }).map(p => p.id);
      expect(prox1).toEqual(['prox_out', 'vel_out', 'gate_out', 't1_trig']);

      // Proximity with 3 threshold lines -> t1..t3 only
      const prox3 = getOpticalSensorPorts({
        id: 'p3', name: 'Prox 3', type: 'proximity', algorithm: 'proximity',
        color: '#0ff', enabled: true, sensitivity: 0.5, threshold: 0.3, smoothing: 0.2,
        proximityThresholds: [
          { id: 'a', name: 'T1', y: 0.3, direction: 'both' },
          { id: 'b', name: 'T2', y: 0.5, direction: 'approaching' },
          { id: 'c', name: 'T3', y: 0.7, direction: 'receding' }
        ]
      }).map(p => p.id);
      expect(prox3).toEqual(['prox_out', 'vel_out', 'gate_out', 't1_trig', 't2_trig', 't3_trig']);
    });
  });
});
