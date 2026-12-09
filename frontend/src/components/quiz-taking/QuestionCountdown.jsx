import { memo, useEffect, useRef, useState } from 'react';

/**
 * Per-question countdown badge.
 *
 * Counts down to `deadline` (local ms). The deadline is fixed when the
 * question is first opened, so leaving and coming back does not restart
 * it. Mount with `key={questionUuid}`. It owns its own ticking state so
 * the question components do not re-render every second.
 */
function QuestionCountdown({ deadline, onExpire, total }) {
    const left = () => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const [remaining, setRemaining] = useState(left);

    const onExpireRef = useRef(onExpire);
    useEffect(() => {
        onExpireRef.current = onExpire;
    }, [onExpire]);

    useEffect(() => {
        let fired = false;
        // First tick after 250 ms (not synchronously) so React's dev double
        // mount can't fire onExpire twice.
        const id = setInterval(() => {
            const l = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
            setRemaining(l);
            if (l <= 0 && !fired) {
                fired = true;
                clearInterval(id);
                onExpireRef.current?.();
            }
        }, 250);
        return () => clearInterval(id);
    }, [deadline]);

    const urgent = remaining <= 5;
    const tone = urgent ? 'var(--color-danger)' : 'var(--color-warning)';
    const text = urgent ? 'var(--color-red-text)' : 'var(--color-amber-text)';
    const clock = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
    return (
        <div role="timer" aria-label={`${remaining} seconds left for this question`}
            style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: total ? 220 : undefined }}>
            {total > 0 && (
                <div aria-hidden="true" style={{ flex: 1, height: 6, borderRadius: 3, background: 'var(--color-bg-subtle)', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, (remaining / total) * 100)}%`, height: 6, background: tone }} />
                </div>
            )}
            <span style={{ color: text, fontWeight: 600, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{clock} for this question</span>
        </div>
    );
}

export default memo(QuestionCountdown);
