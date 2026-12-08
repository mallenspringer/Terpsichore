import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  VideoRecorder,
  selectSupportedMimeType,
  isFormatSupported,
  getExtensionForMimeType,
} from '../VideoRecorder';

describe('VideoRecorder', () => {
  const originalMediaRecorder = globalThis.MediaRecorder;
  const originalMediaStream = globalThis.MediaStream;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.MediaRecorder = originalMediaRecorder;
    globalThis.MediaStream = originalMediaStream;
  });

  it('selects supported mimeType and resolves extension', () => {
    (globalThis as any).MediaRecorder = {
      isTypeSupported: vi.fn((type: string) => type === 'video/webm;codecs=vp9'),
    };
    expect(selectSupportedMimeType()).toBe('video/webm;codecs=vp9');
    expect(isFormatSupported('webm', true)).toBe(true);
    expect(isFormatSupported('mp4', true)).toBe(false);
    // Requesting mp4 when unsupported gracefully falls back to supported webm
    expect(selectSupportedMimeType(undefined, 'mp4', true)).toBe('video/webm;codecs=vp9');
    expect(getExtensionForMimeType('video/webm;codecs=vp9')).toBe('webm');
    expect(getExtensionForMimeType('video/mp4;codecs=avc1')).toBe('mp4');
  });

  it('prefers H.264 + AAC for mp4 format when supported (and H.264-only without audio)', () => {
    (globalThis as any).MediaRecorder = {
      isTypeSupported: vi.fn((type: string) =>
        [
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/mp4;codecs=avc1.42E01E',
          'video/webm;codecs=vp9,opus',
        ].includes(type)
      ),
    };
    expect(isFormatSupported('mp4', true)).toBe(true);
    expect(selectSupportedMimeType(undefined, 'mp4', true)).toBe('video/mp4;codecs=avc1.42E01E,mp4a.40.2');
    expect(selectSupportedMimeType(undefined, 'mp4', false)).toBe('video/mp4;codecs=avc1.42E01E');
    expect(selectSupportedMimeType(undefined, 'webm', true)).toBe('video/webm;codecs=vp9,opus');
  });

  it('captures canvas stream at stated resolution, records chunks, and stops cleanly', async () => {
    const videoTrackStop = vi.fn();
    const audioTrackStop = vi.fn();
    const fakeVideoTrack = { kind: 'video', stop: videoTrackStop } as unknown as MediaStreamTrack;
    const fakeAudioTrack = { kind: 'audio', stop: audioTrackStop } as unknown as MediaStreamTrack;

    const fakeCanvasStream = {
      getVideoTracks: () => [fakeVideoTrack],
      getTracks: () => [fakeVideoTrack],
    } as unknown as MediaStream;

    const fakeAudioStream = {
      getAudioTracks: () => [fakeAudioTrack],
      getTracks: () => [fakeAudioTrack],
    } as unknown as MediaStream;

    const fakeCanvas = {
      width: 1920,
      height: 1080,
      captureStream: vi.fn(() => fakeCanvasStream),
    } as unknown as HTMLCanvasElement;

    (globalThis as any).MediaStream = class MockMediaStream {
      tracks: MediaStreamTrack[];
      constructor(tracks: MediaStreamTrack[]) {
        this.tracks = tracks;
      }
      getTracks() {
        return this.tracks;
      }
    };

    let createdRecorder: any = null;
    class MockMediaRecorder {
      static isTypeSupported = vi.fn(() => true);
      state: 'inactive' | 'recording' = 'inactive';
      mimeType = 'video/webm;codecs=vp9,opus';
      ondataavailable: ((e: BlobEvent) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: ((e: Event) => void) | null = null;
      stream: MediaStream;
      options: MediaRecorderOptions;

      constructor(stream: MediaStream, options: MediaRecorderOptions) {
        this.stream = stream;
        this.options = options;
        createdRecorder = this;
      }
      start = vi.fn(() => {
        this.state = 'recording';
      });
      stop = vi.fn(() => {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['chunk1'], { type: this.mimeType }) } as BlobEvent);
        this.onstop?.();
      });
    }
    (globalThis as any).MediaRecorder = MockMediaRecorder;

    const recorder = new VideoRecorder();
    recorder.start(fakeCanvas, { fps: 60, bitrateMbps: 20, audioStream: fakeAudioStream });

    expect(fakeCanvas.captureStream).toHaveBeenCalledWith(60);
    expect(recorder.isRecording()).toBe(true);
    expect(createdRecorder.options.videoBitsPerSecond).toBe(20_000_000);

    const result = await recorder.stop();
    expect(recorder.isRecording()).toBe(false);
    expect(result.extension).toBe('webm');
    expect(result.blob.size).toBeGreaterThan(0);
    expect(videoTrackStop).toHaveBeenCalledTimes(1);
    expect(audioTrackStop).toHaveBeenCalledTimes(1);
  });
});
