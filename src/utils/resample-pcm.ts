/**
 * Resamples mono Float32 PCM from `sourceSampleRate` to `targetSampleRate`
 * using linear interpolation and encodes it as little-endian Int16 PCM bytes.
 */
export const resampleFloat32ToInt16 = (
  input: Float32Array,
  sourceSampleRate: number,
  targetSampleRate = 16000,
): Int16Array => {
  if (input.length === 0) {
    return new Int16Array(0);
  }

  const ratio = sourceSampleRate / targetSampleRate;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const output = new Int16Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const srcIndex = i * ratio;
    const low = Math.floor(srcIndex);
    const high = Math.min(low + 1, input.length - 1);
    const frac = srcIndex - low;
    const sample = input[low] * (1 - frac) + input[high] * frac;
    const clamped = Math.max(-1, Math.min(1, sample));
    output[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }

  return output;
};

export const concatInt16Arrays = (chunks: Int16Array[]): Int16Array => {
  let total = 0;
  for (const chunk of chunks) {
    total += chunk.length;
  }
  const merged = new Int16Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
};

export const int16ToBase64 = (samples: Int16Array): string => {
  const bytes = new Uint8Array(
    samples.buffer,
    samples.byteOffset,
    samples.byteLength,
  );
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};
