import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // onnxruntime-node ships native binaries and phonemizer loads a WASM file
  // from disk; keep all three out of the server bundle.
  serverExternalPackages: [
    "@huggingface/transformers",
    "onnxruntime-node",
    "phonemizer",
  ],
  // Only attach the webpack symlink override on Windows FAT32 drives (flagged
  // by scripts/run-next.cjs) so Linux/Docker/NTFS builds use clean Turbopack.
  ...(process.env.NEXT_FAT32_SHIM === "1"
    ? {
        webpack: (config) => {
          config.resolve.symlinks = false;
          return config;
        },
      }
    : {}),
};

export default nextConfig;
