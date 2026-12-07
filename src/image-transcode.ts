import type { ImageFormatPreference } from "./types.ts";

export type SniffedImageExt = "jpg" | "png" | "webp" | "gif" | "avif" | "bin";

const JPEG_QUALITY = 0.92;
const WEBP_QUALITY = 0.92;

export function sniffImageExtFromBytes(bytes: Uint8Array): SniffedImageExt {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "gif";
  }
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === "avif" || brand === "avis") return "avif";
  }
  return "bin";
}

export async function sniffImageExtFromBlob(blob: Blob): Promise<SniffedImageExt> {
  const buf = await blob.slice(0, 16).arrayBuffer();
  return sniffImageExtFromBytes(new Uint8Array(buf));
}

export function needsImageTranscode(currentExt: string, pref: ImageFormatPreference): boolean {
  if (pref !== "jpg" && pref !== "webp") return false;
  const normalized = currentExt === "jpeg" ? "jpg" : currentExt;
  return normalized !== pref;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (out) => {
        if (!out || out.size === 0) {
          reject(new Error(`canvas.toBlob returned empty ${mime}`));
          return;
        }
        resolve(out);
      },
      mime,
      quality
    );
  });
}

function decodeViaImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image decode failed"));
    };
    img.src = url;
  });
}

export async function transcodeImageBlob(
  blob: Blob,
  target: "jpg" | "webp"
): Promise<{ blob: Blob; ext: "jpg" | "webp" }> {
  const mime = target === "jpg" ? "image/jpeg" : "image/webp";
  const quality = target === "jpg" ? JPEG_QUALITY : WEBP_QUALITY;

  let width = 0;
  let height = 0;
  let bitmap: ImageBitmap | null = null;
  let img: HTMLImageElement | null = null;

  if (typeof createImageBitmap === "function") {
    bitmap = await createImageBitmap(blob);
    width = bitmap.width;
    height = bitmap.height;
  } else {
    img = await decodeViaImageElement(blob);
    width = img.naturalWidth;
    height = img.naturalHeight;
  }

  if (!width || !height) {
    bitmap?.close();
    throw new Error("invalid image dimensions");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: target !== "jpg" });
  if (!ctx) {
    bitmap?.close();
    throw new Error("canvas 2d unavailable");
  }

  if (target === "jpg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage((bitmap ?? img) as CanvasImageSource, 0, 0);
  bitmap?.close();

  const out = await canvasToBlob(canvas, mime, quality);
  return { blob: out, ext: target };
}
