export type RecordingContainerFormat = 'mp4' | 'webm';

export interface VideoRecorderOptions {
  fps?: number;
  bitrateMbps?: number;
  audioStream?: MediaStream | null;
  mimeType?: string;
  format?: RecordingContainerFormat;
}

export interface RecordedVideoResult {
  blob: Blob;
  mimeType: string;
  extension: string;
  durationMs: number;
}

const MP4_MIME_TYPES_AUDIO = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4;codecs=avc1',
  'video/mp4',
];

const MP4_MIME_TYPES_VIDEO_ONLY = [
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4;codecs=avc1.640028',
  'video/mp4;codecs=avc1',
  'video/mp4',
];

const WEBM_MIME_TYPES_AUDIO = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=h264,opus',
  'video/webm;codecs=h264',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp8',
  'video/webm',
];

const WEBM_MIME_TYPES_VIDEO_ONLY = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=h264',
  'video/webm;codecs=vp8',
  'video/webm',
];

function getCandidatesForFormat(format: RecordingContainerFormat, includeAudio: boolean): string[] {
  if (format === 'mp4') {
    return includeAudio ? MP4_MIME_TYPES_AUDIO : MP4_MIME_TYPES_VIDEO_ONLY;
  }
  return includeAudio ? WEBM_MIME_TYPES_AUDIO : WEBM_MIME_TYPES_VIDEO_ONLY;
}

/**
 * Returns true if the current browser/WebView MediaRecorder supports the given container format.
 */
export function isFormatSupported(format: RecordingContainerFormat, includeAudio = true): boolean {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return format === 'webm';
  }
  return getCandidatesForFormat(format, includeAudio).some(c => MediaRecorder.isTypeSupported(c));
}

/**
 * Selects the best supported MediaRecorder MIME type in the current runtime.
 */
export function selectSupportedMimeType(
  preferred?: string,
  format?: RecordingContainerFormat,
  includeAudio = true
): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return format === 'mp4' ? 'video/mp4' : 'video/webm';
  }
  if (preferred && MediaRecorder.isTypeSupported(preferred)) {
    return preferred;
  }

  const primaryFormat: RecordingContainerFormat = format ?? 'webm';
  const fallbackFormat: RecordingContainerFormat = primaryFormat === 'mp4' ? 'webm' : 'mp4';
  const candidates = [
    ...getCandidatesForFormat(primaryFormat, includeAudio),
    ...getCandidatesForFormat(fallbackFormat, includeAudio),
  ];

  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return 'video/webm';
}

export function getExtensionForMimeType(mimeType: string): string {
  return mimeType.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
}

/**
 * Captures a live HTMLCanvasElement at its backing pixel resolution (not CSS display size)
 * alongside an optional Web Audio MediaStream, encoding to a downloadable video Blob.
 */
export class VideoRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private activeStreams: MediaStream[] = [];
  private startedAtMs = 0;
  private activeMimeType = 'video/webm';
  private stopPromise: Promise<RecordedVideoResult> | null = null;

  public isRecording(): boolean {
    return this.recorder !== null && this.recorder.state === 'recording';
  }

  public start(canvas: HTMLCanvasElement, options: VideoRecorderOptions = {}): void {
    if (this.isRecording()) {
      throw new Error('Recording is already in progress.');
    }
    if (typeof canvas.captureStream !== 'function') {
      throw new Error('Canvas captureStream is not supported in this environment.');
    }

    const fps = options.fps ?? 60;
    const bitrateMbps = options.bitrateMbps ?? 20;
    const hasAudio = Boolean(options.audioStream && options.audioStream.getAudioTracks().length > 0);
    const mimeType = selectSupportedMimeType(options.mimeType, options.format, hasAudio);

    const canvasStream = canvas.captureStream(fps);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    this.activeStreams = [canvasStream];

    if (options.audioStream) {
      const audioTracks = options.audioStream.getAudioTracks();
      tracks.push(...audioTracks);
      this.activeStreams.push(options.audioStream);
    }

    const combinedStream = new MediaStream(tracks);
    this.chunks = [];
    this.activeMimeType = mimeType;
    this.startedAtMs = performance.now();

    const recorderOptions: MediaRecorderOptions = {
      mimeType,
      videoBitsPerSecond: Math.max(1, bitrateMbps) * 1_000_000,
    };

    const recorder = new MediaRecorder(combinedStream, recorderOptions);
    this.recorder = recorder;

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.stopPromise = new Promise<RecordedVideoResult>((resolve, reject) => {
      recorder.onstop = () => {
        const durationMs = Math.max(0, performance.now() - this.startedAtMs);
        const finalMime = recorder.mimeType || this.activeMimeType;
        const blob = new Blob(this.chunks, { type: finalMime });
        this.cleanup();
        resolve({
          blob,
          mimeType: finalMime,
          extension: getExtensionForMimeType(finalMime),
          durationMs,
        });
      };

      recorder.onerror = (event: Event) => {
        this.cleanup();
        reject(new Error(`MediaRecorder error: ${String((event as any)?.error?.message || event.type)}`));
      };
    });

    recorder.start(1000);
  }

  public async stop(): Promise<RecordedVideoResult> {
    if (!this.recorder || !this.stopPromise) {
      throw new Error('No active recording to stop.');
    }
    const promise = this.stopPromise;
    if (this.recorder.state !== 'inactive') {
      this.recorder.stop();
    }
    return promise;
  }

  private cleanup(): void {
    for (const stream of this.activeStreams) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
    this.activeStreams = [];
    this.recorder = null;
    this.chunks = [];
    this.stopPromise = null;
  }
}

/**
 * Triggers a browser/WebView file download for a recorded video Blob.
 */
export function triggerVideoDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
