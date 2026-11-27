/**
 * Full screen during a test. Browsers allow entering full screen only from a click, and some
 * (iPhone Safari) don't support it for pages at all — there the test runs without it.
 */
export const canFullscreen = (): boolean => typeof document !== "undefined" && !!document.fullscreenEnabled && !!document.documentElement.requestFullscreen;

export const inFullscreen = (): boolean => typeof document !== "undefined" && !!document.fullscreenElement;

/** Call straight from a click handler (before any await). Resolves to whether full screen is on. */
export function enterFullscreen(): Promise<boolean> {
  if (!canFullscreen()) return Promise.resolve(false);
  if (inFullscreen()) return Promise.resolve(true);
  return document.documentElement
    .requestFullscreen({ navigationUI: "hide" })
    .then(() => true)
    .catch(() => false);
}

export function exitFullscreen(): void {
  if (inFullscreen()) void document.exitFullscreen().catch(() => undefined);
}
