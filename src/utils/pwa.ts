interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function registerServiceWorker(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator))
    return;
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("./sw.js").catch(() => {
      // ignore registration errors in unsupported contexts
    });
  });
}

export function setupInstallPrompt(
  onInstallable: (triggerInstall: () => Promise<boolean>) => void,
): void {
  let deferredPrompt: BeforeInstallPromptEvent | null = null;
  window.addEventListener("beforeinstallprompt", (evt) => {
    evt.preventDefault();
    deferredPrompt = evt as BeforeInstallPromptEvent;
    onInstallable(async () => {
      if (!deferredPrompt) return false;
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      deferredPrompt = null;
      return outcome === "accepted";
    });
  });
}

export class WakeLockController {
  private sentinel: WakeLockSentinel | null = null;
  private active = false;

  constructor() {
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && this.active) {
          void this.acquire();
        }
      });
    }
  }

  async acquire(): Promise<void> {
    this.active = true;
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    try {
      this.sentinel = await navigator.wakeLock.request("screen");
    } catch {
      // wake lock may be rejected by battery saver or browser policy
    }
  }

  async release(): Promise<void> {
    this.active = false;
    if (!this.sentinel) return;
    try {
      await this.sentinel.release();
    } catch {
      // ignore release errors
    } finally {
      this.sentinel = null;
    }
  }
}
