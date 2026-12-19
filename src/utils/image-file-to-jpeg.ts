const MAX_DIMENSION = 1024;

/**
 * Re-encodes any browser-decodable image (PNG, HEIC on Safari, etc.) as a
 * JPEG blob, downscaled to at most MAX_DIMENSION on the longest side.
 * Throws if the browser cannot decode the file (e.g. HEIC on Chrome).
 */
export const imageFileToJpeg = async (file: File): Promise<Blob> => {
  const bitmap = await createImageBitmap(file);

  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);

  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Could not create canvas context");
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("JPEG encoding failed")),
      "image/jpeg",
      0.9,
    );
  });
};
