import { memo, useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';

/**
 * Per-question countdown badge.
 *
 * Counts down to `deadline` (local ms). The deadline is fixed when the
 * question is first opened, so leaving and coming back does not restart
 * it. Mount with `key={questionUuid}`. It owns its own ticking state so
 * the question components do not re-render every second.
 */
function QuestionCountdown({ deadline, onExpire }) {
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

    const urgent = remaining <= 3;
    return (
        <div role="timer" aria-label={`${remaining} seconds left for this question`}
            style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 20, background: urgent ? 'var(--color-danger-soft)' : 'var(--color-warning-soft)', color: urgent ? 'var(--color-danger)' : 'var(--color-warning)', fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
            <Clock size={12} aria-hidden="true" />
            {remaining}s
        </div>
    );
}

export default memo(QuestionCountdown);
