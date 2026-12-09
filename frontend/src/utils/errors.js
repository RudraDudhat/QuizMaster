/**
 * Turn any failed request into a message a person can act on.
 *
 * Server messages are shown only when they read like plain sentences for
 * people (e.g. "Invalid access code", "You've reached today's AI limit").
 * Anything technical (status codes, exception text, ids, service names,
 * config names, commands) is replaced by the caller's plain fallback.
 */

// Signs that a message was written for developers, not people.
const TECHNICAL = [
    /exception|stack ?trace|null(pointer)?|undefined|NaN/i,
    /\b(sql|jdbc|hibernate|jpa|constraint|column|relation|duplicate key|syntax)\b/i,
    /\b(java|spring|feign|kafka|redis|eureka|gateway|docker|compose|localhost|endpoint|microservice|service unavailable)\b/i,
    /\b[a-z-]+-service\b/i,              // ai-service, quiz-service
    /\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/,     // ENV_VARS, ENUM_VALUES (GEMINI_API_KEY, IN_PROGRESS)
    /\b(status|code)\s*[:=]?\s*\d{3}\b/i, // "status: 500", "code 404"
    /\b[45]\d\d\b/,                       // bare HTTP status codes
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i, // UUIDs
    /https?:\/\/|\.env\b|\{|\}|=>|::|\(\)/,
    /\b(uuid|id|dto|api|json|token)\b/i,
];

const looksTechnical = (msg) => TECHNICAL.some((re) => re.test(msg));

// Server messages worth showing must be short, plain sentences.
const isPlain = (msg) =>
    typeof msg === 'string' && msg.trim().length > 3 && msg.length <= 220 && !looksTechnical(msg);

/**
 * @param err      the thrown error (axios or other)
 * @param fallback what to say if the server's message isn't fit to show,
 *                 phrased for the action, e.g. "Couldn't save the quiz. Try again."
 */
export function friendlyError(err, fallback = 'Something went wrong. Try again.') {
    const res = err?.response;
    if (!res) {
        // No answer at all: offline, server down, timed out.
        if (err?.code === 'ECONNABORTED') return 'This is taking too long. Check your connection and try again.';
        return "Can't connect right now. Check your internet connection and try again.";
    }
    const status = res.status;
    const msg = res.data?.message;

    if (status === 401) return 'Your session has ended. Sign in again to continue.';
    if (status === 403) return isPlain(msg) ? msg : "You don't have permission to do that.";
    if (status === 413) return 'That file is too large. Try a smaller one.';
    if (status === 429) return isPlain(msg) ? msg : 'Too many tries in a short time. Wait a minute and try again.';
    if (status >= 500) {
        // 502-504: something behind the scenes is down or slow; never show details.
        if (status === 503 && isPlain(msg) && !/set up|key|model/i.test(msg)) return msg;
        return fallback;
    }
    // 400, 404, 409, 422 ... : show the server's words only when they're plain.
    return isPlain(msg) ? msg : fallback;
}
