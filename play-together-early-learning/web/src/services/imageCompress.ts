/**
 * Client-side image compression before uploading private family photos via /api/media/upload.
 * Keeps uploads fast and well below the backend 5MB limit.
 */

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export async function compressPhotoForUpload(
  file: File,
  options: { maxEdge?: number; quality?: number } = {},
): Promise<Blob> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error("仅支持 JPG、PNG 或 WebP 格式的照片");
  }
  const maxEdge = options.maxEdge ?? 1600;
  const quality = options.quality ?? 0.82;

  if (typeof createImageBitmap !== "function" || typeof document === "undefined") {
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error("照片超过 5MB，请压缩后再试");
    }
    return file;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    if (scale === 1 && file.size <= 1.2 * 1024 * 1024) {
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    const outType = file.type === "image/png" ? "image/png" : "image/jpeg";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((res) => resolve(res), outType, outType === "image/jpeg" ? quality : undefined),
    );
    if (!blob) return file;
    if (blob.size > MAX_UPLOAD_BYTES) {
      const jpegRetry = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((res) => resolve(res), "image/jpeg", 0.72),
      );
      if (jpegRetry && jpegRetry.size <= MAX_UPLOAD_BYTES) return jpegRetry;
      throw new Error("照片压缩后仍超过 5MB，请换一张小一点的照片");
    }
    return blob;
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes("照片")) throw err;
    if (file.size <= MAX_UPLOAD_BYTES) return file;
    throw new Error("照片读取或压缩失败，请更换图片再试");
  } finally {
    bitmap?.close();
  }
}
