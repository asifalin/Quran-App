import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

declare global {
  interface Window {
    __deferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

let globalPrompt: BeforeInstallPromptEvent | null =
  typeof window !== "undefined" ? window.__deferredInstallPrompt ?? null : null;
let globalListenersAttached = false;
const subscribers = new Set<(prompt: BeforeInstallPromptEvent | null) => void>();

function notifySubscribers(nextPrompt: BeforeInstallPromptEvent | null) {
  globalPrompt = nextPrompt;
  if (typeof window !== "undefined") {
    window.__deferredInstallPrompt = nextPrompt;
  }
  subscribers.forEach((cb) => cb(nextPrompt));
}

function attachGlobalPWAListeners() {
  if (globalListenersAttached || typeof window === "undefined") return;
  globalListenersAttached = true;

  if (window.__deferredInstallPrompt) {
    globalPrompt = window.__deferredInstallPrompt;
  }

  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    notifySubscribers(e as BeforeInstallPromptEvent);
  });

  window.addEventListener("pwa-prompt-ready", () => {
    if (window.__deferredInstallPrompt) {
      notifySubscribers(window.__deferredInstallPrompt);
    }
  });

  window.addEventListener("appinstalled", () => {
    notifySubscribers(null);
  });
}

export function usePWAInstall() {
  attachGlobalPWAListeners();

  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() => globalPrompt);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    if (window.__deferredInstallPrompt && !globalPrompt) {
      globalPrompt = window.__deferredInstallPrompt;
    }
    setDeferredPrompt(globalPrompt);

    const handlePromptUpdate = (nextPrompt: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(nextPrompt);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    subscribers.add(handlePromptUpdate);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      subscribers.delete(handlePromptUpdate);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const install = async () => {
    const activePrompt = deferredPrompt ?? globalPrompt ?? window.__deferredInstallPrompt;
    if (!activePrompt) return false;
    await activePrompt.prompt();
    const { outcome } = await activePrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
      notifySubscribers(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}
