import { AudioEngine } from '../state/AudioEngine';

export interface DecodedWaveform {
  peaks: Float32Array;
  durationSec: number;
  url: string;
}

const waveformCache = new Map<string, DecodedWaveform>();

/**
 * Fetches and decodes an audio URL into downsampled normalized peak buckets [0..1]
 * for fast timeline waveform rendering. Results are cached by URL.
 */
export async function extractAudioWaveform(
  url: string,
  bucketCount = 800
): Promise<DecodedWaveform> {
  const cacheKey = `${url}::${bucketCount}`;
  const cached = waveformCache.get(cacheKey);
  if (cached) return cached;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch audio (${response.status})`);
  }
  const arrayBuffer = await response.arrayBuffer();
  const audioCtx = AudioEngine.getInstance().context;
  const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));

  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;
  const totalSamples = ch0.length;
  const samplesPerBucket = Math.max(1, Math.floor(totalSamples / bucketCount));
  const peaks = new Float32Array(bucketCount);

  for (let b = 0; b < bucketCount; b++) {
    const start = b * samplesPerBucket;
    const end = Math.min(totalSamples, start + samplesPerBucket);
    let maxAmp = 0;
    // Stride to keep decode fast on long tracks
    const stride = Math.max(1, Math.floor((end - start) / 64));
    for (let i = start; i < end; i += stride) {
      const s0 = Math.abs(ch0[i]);
      const s1 = ch1 ? Math.abs(ch1[i]) : 0;
      const amp = s0 > s1 ? s0 : s1;
      if (amp > maxAmp) maxAmp = amp;
    }
    peaks[b] = Math.min(1, maxAmp);
  }

  const result: DecodedWaveform = {
    peaks,
    durationSec: audioBuffer.duration,
    url,
  };
  waveformCache.set(cacheKey, result);
  return result;
}
