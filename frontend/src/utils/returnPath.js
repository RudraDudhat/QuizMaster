// Remembers where a user was when they were sent to the login page, so they
// can be taken back there after logging in again.
//
// Stored in sessionStorage: it survives the full-page redirect to /login, is
// private to this browser tab, and disappears when the tab is closed.

import { ROLES } from './constants';

const RETURN_KEY = 'qm:returnTo';
const EXPIRED_KEY = 'qm:sessionExpired';
const SIGNED_OUT_KEY = 'qm:signedOut';
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

const storage = {
    get(key) { try { return sessionStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { sessionStorage.setItem(key, value); } catch { /* private mode */ } },
    remove(key) { try { sessionStorage.removeItem(key); } catch { /* private mode */ } },
};

export function defaultPathFor(role) {
    return role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN ? '/admin/dashboard' : '/student/dashboard';
}

/** Is this a page the given role may be sent back to? */
function isAllowedFor(path, role) {
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return false;
    if (role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN) return path.startsWith('/admin');
    if (role === ROLES.STUDENT) {
        // The quiz-taking screen needs data handed over by the quiz page; it
        // cannot be opened directly, so never return there.
        return path.startsWith('/student') && !path.startsWith('/student/quiz/');
    }
    return false;
}

/**
 * Remember the current page. `email` is the user who was on it, so a different
 * person logging in on the same tab is not sent to someone else's page.
 */
export function rememberReturnPath(path, email = null) {
    if (typeof path !== 'string' || !path.startsWith('/')) return;
    if (path === '/' || path.startsWith('/login') || path.startsWith('/register')
        || path.startsWith('/forgot-password') || path.startsWith('/reset-password')) return;
    storage.set(RETURN_KEY, JSON.stringify({ path, email, at: Date.now() }));
}

function readStored() {
    const raw = storage.get(RETURN_KEY);
    if (!raw) return null;
    try {
        const entry = JSON.parse(raw);
        if (!entry?.path || Date.now() - (entry.at ?? 0) > MAX_AGE_MS) return null;
        return entry;
    } catch {
        return null;
    }
}

/**
 * Where to send a user who has just logged in. `from` is the page a route
 * guard bounced them from, if any; otherwise the remembered page is used.
 * Falls back to the role's dashboard.
 */
export function peekLandingPath(role, email, from = null) {
    if (isAllowedFor(from, role)) return from;
    const entry = readStored();
    if (entry && isAllowedFor(entry.path, role)
        && (!entry.email || !email || entry.email.toLowerCase() === String(email).toLowerCase())) {
        return entry.path;
    }
    return defaultPathFor(role);
}

/** Same as peekLandingPath, and forgets the remembered page afterwards. */
export function consumeLandingPath(role, email, from = null) {
    const path = peekLandingPath(role, email, from);
    storage.remove(RETURN_KEY);
    storage.remove(SIGNED_OUT_KEY);
    return path;
}

/** Called when the session ends by itself (token expired and could not be refreshed). */
export function markSessionExpired(path, email) {
    rememberReturnPath(path, email);
    storage.set(EXPIRED_KEY, '1');
}

/** True once, on the login page, after a session expired. */
export function consumeSessionExpiredNotice() {
    const expired = storage.get(EXPIRED_KEY) === '1';
    storage.remove(EXPIRED_KEY);
    return expired;
}

/** Called when the user clicks Logout: a deliberate sign-out should not come back to this page. */
export function markSignedOut() {
    storage.remove(RETURN_KEY);
    storage.remove(EXPIRED_KEY);
    storage.set(SIGNED_OUT_KEY, '1');
}

/** Route guards use this: remember the page unless the user just signed out on purpose. */
export function loginRedirectState(location) {
    if (storage.get(SIGNED_OUT_KEY) === '1') return undefined;
    return { from: `${location.pathname}${location.search ?? ''}` };
}
