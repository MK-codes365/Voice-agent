/* eslint-disable @typescript-eslint/no-require-imports */
// Cross-platform Next.js launcher.
// On Windows FAT32 drives, fs.readlink() throws EISDIR instead of EINVAL and
// Turbopack junction creation fails with os error 1. When detected, this
// enables the readlink shim and runs Next.js with --webpack automatically;
// on NTFS/macOS/Linux it launches standard Next.js untouched.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const detectFat32ReadlinkBug = () => {
  try {
    fs.readlinkSync(__filename);
    return false;
  } catch (err) {
    return err && err.code === "EISDIR";
  }
};

const args = process.argv.slice(2);
const command = args[0];
const needsShim = detectFat32ReadlinkBug();

if (needsShim && (command === "dev" || command === "build")) {
  if (!args.includes("--webpack")) {
    args.push("--webpack");
  }
}

const env = { ...process.env };
if (needsShim) {
  const shimPath = path
    .resolve(__dirname, "fat32-readlink-shim.cjs")
    .replace(/\\/g, "/");
  const flag = `--require "${shimPath}"`;
  env.NODE_OPTIONS = env.NODE_OPTIONS ? `${env.NODE_OPTIONS} ${flag}` : flag;
  env.NEXT_FAT32_SHIM = "1";
}

const nextBin = require.resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, ...args], {
  stdio: "inherit",
  env,
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
