import { notifyAuthRequired } from "./httpCore";

/** Fetch a blob so download works for images rather than navigating away on iPad. */
export async function downloadImage(url: string, name: string): Promise<void> {
  const response = await fetch(url, { credentials: "same-origin" });
  if (response.status === 401) {
    notifyAuthRequired();
    throw new Error("登录状态已过期，请重新登录");
  }
  if (!response.ok) throw new Error(`原图下载失败 (${response.status})`);
  const blob = await response.blob();
  const extension = blob.type.includes("jpeg") ? "jpg" : blob.type.includes("webp") ? "webp" : "png";
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `${name}.${extension}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
}
