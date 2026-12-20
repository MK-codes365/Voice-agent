import os from "node:os";

/**
 * Picks an optimal ONNX Runtime CPU thread count for the current host:
 * 6 threads on a 6-core laptop (i5-11400H), 2 threads on a 2-vCPU cloud Space,
 * or an explicit override via ONNX_THREADS.
 */
export const getOnnxThreadCount = (): number => {
  const fromEnv = Number(process.env.ONNX_THREADS);
  if (Number.isFinite(fromEnv) && fromEnv >= 1) {
    return Math.floor(fromEnv);
  }
  const cpuCount = os.cpus().length || 2;
  return Math.min(6, Math.max(1, cpuCount));
};
