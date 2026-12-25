export const PWA_USER_DATA_CACHE_NAME = "family-user-data-v1";
export const CLEAR_USER_CACHES_MESSAGE = { type: "CLEAR_USER_CACHES" } as const;

export function registerServiceWorker(): void {
  try {
    const meta = import.meta as ImportMeta & { env?: { PROD?: boolean } };
    if (!meta.env?.PROD) return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    if (!sw || typeof sw.register !== "function") return;
    void sw.register("/sw.js").catch(() => undefined);
  } catch {
    // Gracefully degrade when Service Worker registration is unavailable.
  }
}

export async function clearPwaUserCaches(): Promise<void> {
  try {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      const sw = navigator.serviceWorker;
      sw?.controller?.postMessage(CLEAR_USER_CACHES_MESSAGE);
      if (sw && typeof sw.getRegistration === "function") {
        const reg = await sw.getRegistration().catch(() => undefined);
        reg?.active?.postMessage(CLEAR_USER_CACHES_MESSAGE);
      }
    }
  } catch {
    // Ignore SW messaging failures and fall back to direct Cache Storage deletion.
  }

  try {
    if (typeof caches !== "undefined" && typeof caches.delete === "function") {
      await caches.delete(PWA_USER_DATA_CACHE_NAME);
    }
  } catch {
    // Ignore Cache Storage errors in restricted or non-browser environments.
  }
}
