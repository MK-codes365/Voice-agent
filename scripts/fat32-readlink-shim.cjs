/* eslint-disable @typescript-eslint/no-require-imports */
// On Windows FAT32 drives, libuv maps ERROR_INVALID_FUNCTION from readlink()
// to EISDIR instead of EINVAL. POSIX readlink() only returns EINVAL for
// non-symlinks (files and directories alike), which webpack / Next.js expect.
const fs = require("node:fs");

const normalizeErr = (err) => {
  if (err && err.code === "EISDIR") {
    err.code = "EINVAL";
    err.message = err.message.replace(/^EISDIR:/, "EINVAL:");
  }
  return err;
};

const origReadlinkSync = fs.readlinkSync;
fs.readlinkSync = function readlinkSyncPatched(...args) {
  try {
    return origReadlinkSync.apply(this, args);
  } catch (err) {
    throw normalizeErr(err);
  }
};

const origReadlink = fs.readlink;
fs.readlink = function readlinkPatched(...args) {
  const cbIndex = args.length - 1;
  const cb = args[cbIndex];
  if (typeof cb === "function") {
    args[cbIndex] = function wrappedCb(err, linkString) {
      return cb.call(this, err ? normalizeErr(err) : err, linkString);
    };
  }
  return origReadlink.apply(this, args);
};

if (fs.promises && fs.promises.readlink) {
  const origPromisesReadlink = fs.promises.readlink;
  fs.promises.readlink = async function readlinkPromisesPatched(...args) {
    try {
      return await origPromisesReadlink.apply(this, args);
    } catch (err) {
      throw normalizeErr(err);
    }
  };
}
