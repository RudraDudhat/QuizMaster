/**
 * Full screen for quiz taking. Browsers only allow entering full screen
 * from a click or key press, so enterFullscreen() must be called directly
 * inside a click handler (before any await).
 */
export function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
}

export function enterFullscreen() {
    if (isFullscreen()) return Promise.resolve();
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) return Promise.resolve();
    try {
        return Promise.resolve(req.call(el)).catch(() => {});
    } catch {
        return Promise.resolve();
    }
}

export function exitFullscreen() {
    if (!isFullscreen()) return Promise.resolve();
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    try {
        return Promise.resolve(exit?.call(document)).catch(() => {});
    } catch {
        return Promise.resolve();
    }
}
