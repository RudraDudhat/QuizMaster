import { memo, useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';

/**
 * Per-question countdown badge.
 *
 * Mount it with `key={questionUuid}` so it restarts for every question.
 * Like CountdownTimer, it owns its own ticking state so the question
 * components do not re-render every second.
 */
function QuestionCountdown({ seconds, onExpire }) {
    const [remaining, setRemaining] = useState(seconds);

    const onExpireRef = useRef(onExpire);
    useEffect(() => {
        onExpireRef.current = onExpire;
    }, [onExpire]);

    useEffect(() => {
        const startedAt = Date.now();
        let fired = false;
        const id = setInterval(() => {
            const left = Math.max(0, seconds - Math.floor((Date.now() - startedAt) / 1000));
            setRemaining(left);
            if (left <= 0 && !fired) {
                fired = true;
                clearInterval(id);
                onExpireRef.current?.();
            }
        }, 1000);
        return () => clearInterval(id);
    }, [seconds]);

    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 20, background: 'var(--color-warning-soft)', color: 'var(--color-warning)', fontSize: 12, fontWeight: 600 }}>
            <Clock size={12} />
            {remaining}s
        </div>
    );
}

export default memo(QuestionCountdown);
