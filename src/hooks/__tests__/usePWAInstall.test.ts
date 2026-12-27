import { describe, expect, it } from 'vitest';
import { detectPlatformInfo, isRunningStandalone } from '../usePWAInstall';

describe('detectPlatformInfo', () => {
  it('detects iPhone Safari', () => {
    const info = detectPlatformInfo(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
      'iPhone',
      5,
    );
    expect(info).toEqual({
      platform: 'ios',
      browser: 'safari',
      isIOS: true,
      isAndroid: false,
    });
  });

  it('detects iPhone Chrome', () => {
    const info = detectPlatformInfo(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1',
      'iPhone',
      5,
    );
    expect(info).toEqual({
      platform: 'ios',
      browser: 'chrome',
      isIOS: true,
      isAndroid: false,
    });
  });

  it('detects iPadOS 13+ reporting Macintosh user agent with touch points', () => {
    const info = detectPlatformInfo(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
      'MacIntel',
      5,
    );
    expect(info).toEqual({
      platform: 'ios',
      browser: 'safari',
      isIOS: true,
      isAndroid: false,
    });
  });

  it('does not misclassify desktop macOS Safari as iOS', () => {
    const info = detectPlatformInfo(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
      'MacIntel',
      0,
    );
    expect(info).toEqual({
      platform: 'other',
      browser: 'safari',
      isIOS: false,
      isAndroid: false,
    });
  });

  it('detects Android Chrome, Firefox, Edge, and Samsung Internet', () => {
    expect(
      detectPlatformInfo(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
      ),
    ).toEqual({ platform: 'android', browser: 'chrome', isIOS: false, isAndroid: true });

    expect(
      detectPlatformInfo(
        'Mozilla/5.0 (Android 14; Mobile; rv:125.0) Gecko/125.0 Firefox/125.0',
      ),
    ).toEqual({ platform: 'android', browser: 'firefox', isIOS: false, isAndroid: true });

    expect(
      detectPlatformInfo(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36 EdgA/124.0.2478.62',
      ),
    ).toEqual({ platform: 'android', browser: 'edge', isIOS: false, isAndroid: true });

    expect(
      detectPlatformInfo(
        'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
      ),
    ).toEqual({ platform: 'android', browser: 'samsung', isIOS: false, isAndroid: true });
  });
});

describe('isRunningStandalone', () => {
  const makeWin = (matchedQuery: string | null, iosStandalone = false) =>
    ({
      matchMedia: (q: string) => ({ matches: q === matchedQuery }) as MediaQueryList,
      navigator: { standalone: iosStandalone } as unknown as Navigator,
    }) as Pick<Window, 'matchMedia' | 'navigator'>;

  it('returns true for standalone, minimal-ui, fullscreen, or iOS navigator.standalone', () => {
    expect(isRunningStandalone(makeWin('(display-mode: standalone)'))).toBe(true);
    expect(isRunningStandalone(makeWin('(display-mode: minimal-ui)'))).toBe(true);
    expect(isRunningStandalone(makeWin('(display-mode: fullscreen)'))).toBe(true);
    expect(isRunningStandalone(makeWin(null, true))).toBe(true);
  });

  it('returns false when running in a standard browser tab', () => {
    expect(isRunningStandalone(makeWin(null, false))).toBe(false);
  });
});
