import { memo, useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';

function formatTimeLeft(secs) {
    if (secs === null || secs === undefined) return '--:--';
    const s = Math.max(0, Math.floor(secs));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const ss = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (h > 0) return `${pad(h)}:${pad(m)}:${pad(ss)}`;
    return `${pad(m)}:${pad(ss)}`;
}

function secondsUntil(deadlineMs) {
    return Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
}

/**
 * Global quiz countdown.
 *
 * The ticking state lives here, not in QuizTaking, so the once-a-second
 * update re-renders only this small component instead of the question,
 * the answer inputs and the navigator.
 *
 * Time is recomputed from the server-issued deadline on every tick rather
 * than decremented, so a throttled background tab cannot drift.
 */
function CountdownTimer({ deadlineAt, onExpire }) {
    const deadlineMs = deadlineAt ? new Date(deadlineAt).getTime() : null;
    const [timeLeft, setTimeLeft] = useState(() =>
        deadlineMs === null ? null : secondsUntil(deadlineMs)
    );

    const onExpireRef = useRef(onExpire);
    useEffect(() => {
        onExpireRef.current = onExpire;
    }, [onExpire]);

    useEffect(() => {
        if (deadlineMs === null) return undefined;
        let fired = false;
        const id = setInterval(() => {
            const secs = secondsUntil(deadlineMs);
            setTimeLeft(secs);
            if (secs <= 0 && !fired) {
                fired = true;
                clearInterval(id);
                onExpireRef.current?.();
            }
        }, 1000);
        return () => clearInterval(id);
    }, [deadlineMs]);

    const color = timeLeft === null ? 'var(--color-text-secondary)'
        : timeLeft > 60 ? 'var(--color-text-primary)'
        : timeLeft > 30 ? 'var(--color-warning)'
        : 'var(--color-danger)';
    const animation = timeLeft !== null && timeLeft <= 10 ? 'shake 0.5s infinite'
        : timeLeft !== null && timeLeft <= 30 ? 'pulse 1s infinite' : 'none';

    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <Clock size={16} style={{ color }} />
            {timeLeft !== null ? (
                <span
                    role="timer"
                    style={{ fontFamily: 'monospace', fontSize: 20, fontWeight: 700, color, animation, letterSpacing: '0.05em' }}
                >
                    {formatTimeLeft(timeLeft)}
                </span>
            ) : (
                <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>No time limit</span>
            )}
        </div>
    );
}

export default memo(CountdownTimer);
