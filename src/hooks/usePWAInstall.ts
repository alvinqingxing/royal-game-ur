import { useSyncExternalStore } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallPlatform = 'ios' | 'android' | 'other';
export type InstallBrowser = 'safari' | 'chrome' | 'firefox' | 'edge' | 'samsung' | 'other';

export interface PlatformInfo {
  platform: InstallPlatform;
  browser: InstallBrowser;
  isIOS: boolean;
  isAndroid: boolean;
}

export function detectPlatformInfo(
  userAgent: string,
  navPlatform = '',
  maxTouchPoints = 0,
): PlatformInfo {
  const ua = userAgent.toLowerCase();
  const isIOS =
    /iphone|ipad|ipod/.test(ua) || (navPlatform === 'MacIntel' && maxTouchPoints > 1);
  const isAndroid = !isIOS && /android/.test(ua);

  let browser: InstallBrowser = 'other';
  if (/samsungbrowser/.test(ua)) {
    browser = 'samsung';
  } else if (/edg(?:a|ios|\/)/i.test(ua)) {
    browser = 'edge';
  } else if (/firefox|fxios/.test(ua)) {
    browser = 'firefox';
  } else if (/crios|chrome|chromium/.test(ua)) {
    browser = 'chrome';
  } else if (/safari/.test(ua)) {
    browser = 'safari';
  }

  return {
    platform: isIOS ? 'ios' : isAndroid ? 'android' : 'other',
    browser,
    isIOS,
    isAndroid,
  };
}

export function isRunningStandalone(win: Pick<Window, 'matchMedia' | 'navigator'>): boolean {
  const matchStandalone =
    typeof win.matchMedia === 'function' &&
    (win.matchMedia('(display-mode: standalone)').matches ||
      win.matchMedia('(display-mode: minimal-ui)').matches ||
      win.matchMedia('(display-mode: fullscreen)').matches);
  const navStandalone =
    (win.navigator as unknown as { standalone?: boolean } | undefined)?.standalone === true;
  return matchStandalone || navStandalone;
}

interface PWAInstallStoreState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  platformInfo: PlatformInfo;
}

const DEFAULT_PLATFORM_INFO: PlatformInfo = {
  platform: 'other',
  browser: 'other',
  isIOS: false,
  isAndroid: false,
};

let storeState: PWAInstallStoreState = {
  deferredPrompt: null,
  isInstalled: false,
  platformInfo: DEFAULT_PLATFORM_INFO,
};

const listeners = new Set<() => void>();
let initialized = false;

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function updateStore(patch: Partial<PWAInstallStoreState>) {
  storeState = { ...storeState, ...patch };
  emitChange();
}

export function initPWAInstallCapture(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  storeState = {
    deferredPrompt: storeState.deferredPrompt,
    isInstalled: isRunningStandalone(window),
    platformInfo: detectPlatformInfo(
      window.navigator.userAgent ?? '',
      window.navigator.platform ?? '',
      window.navigator.maxTouchPoints ?? 0,
    ),
  };

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    updateStore({ deferredPrompt: e as BeforeInstallPromptEvent });
  });

  window.addEventListener('appinstalled', () => {
    updateStore({ isInstalled: true, deferredPrompt: null });
  });

  if (typeof window.matchMedia === 'function') {
    const queries = [
      window.matchMedia('(display-mode: standalone)'),
      window.matchMedia('(display-mode: minimal-ui)'),
      window.matchMedia('(display-mode: fullscreen)'),
    ];
    const handleDisplayModeChange = () => {
      const standalone = isRunningStandalone(window);
      if (standalone !== storeState.isInstalled) {
        updateStore({
          isInstalled: standalone,
          deferredPrompt: standalone ? null : storeState.deferredPrompt,
        });
      }
    };
    for (const mq of queries) {
      mq.addEventListener?.('change', handleDisplayModeChange);
    }
  }
}

// Capture beforeinstallprompt eagerly as soon as this module is loaded in the browser
if (typeof window !== 'undefined') {
  initPWAInstallCapture();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PWAInstallStoreState {
  return storeState;
}

const SERVER_SNAPSHOT: PWAInstallStoreState = {
  deferredPrompt: null,
  isInstalled: false,
  platformInfo: DEFAULT_PLATFORM_INFO,
};

function getServerSnapshot(): PWAInstallStoreState {
  return SERVER_SNAPSHOT;
}

async function triggerInstall(): Promise<boolean> {
  const promptEvent = storeState.deferredPrompt;
  if (!promptEvent) return false;

  // Each BeforeInstallPromptEvent can only be prompted once
  updateStore({ deferredPrompt: null });
  try {
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      updateStore({ isInstalled: true, deferredPrompt: null });
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function usePWAInstall() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return {
    isInstallable: Boolean(state.deferredPrompt),
    isInstalled: state.isInstalled,
    isIOS: state.platformInfo.isIOS,
    isAndroid: state.platformInfo.isAndroid,
    platform: state.platformInfo.platform,
    browser: state.platformInfo.browser,
    install: triggerInstall,
  };
}
