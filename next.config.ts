import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // onnxruntime-node ships native binaries and phonemizer loads a WASM file
  // from disk; keep all three out of the server bundle.
  serverExternalPackages: [
    "@huggingface/transformers",
    "onnxruntime-node",
    "phonemizer",
  ],
  // G: is FAT32, where Node's fs.readlink throws EISDIR instead of EINVAL.
  webpack: (config) => {
    config.resolve.symlinks = false;
    return config;
  },
};

export default nextConfig;
