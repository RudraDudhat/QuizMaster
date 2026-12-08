import { memo } from 'react';
import { X } from 'lucide-react';
import { getNavState } from './answerState';

const NAV_COLORS = {
    current:          { bg: 'var(--color-primary)', color: 'var(--color-text-inverse)', border: 'var(--color-primary)' },
    answered_flagged: { bg: 'var(--color-warning)', color: 'var(--color-text-inverse)', border: 'var(--color-warning)' },
    answered:         { bg: 'var(--color-success)', color: 'var(--color-text-inverse)', border: 'var(--color-success)' },
    flagged:          { bg: 'var(--color-warning-soft)', color: 'var(--color-warning)', border: 'var(--color-warning)' },
    empty:            { bg: 'var(--color-bg-card)', color: 'var(--color-text-subtle)', border: 'var(--color-border-soft)' },
};

// Built once: one style object per state, shared by every button.
const NAV_BTN_STYLES = Object.fromEntries(
    Object.entries(NAV_COLORS).map(([state, c]) => [state, {
        width: 40, height: 40, borderRadius: 10, cursor: 'pointer',
        border: `2px solid ${c.border}`, background: c.bg,
        color: c.color, fontSize: 13, fontWeight: 600,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all 0.15s',
    }])
);

const LEGEND = [
    { color: 'var(--color-success)', label: 'Answered' },
    { color: 'var(--color-primary)', label: 'Current' },
    { color: 'var(--color-warning)', label: 'Flagged' },
    { color: 'var(--color-border-soft)', label: 'Not answered' },
];

// Memoised per button: in a 100-question quiz, answering one question
// re-renders one button instead of all 100.
const NavButton = memo(function NavButton({ idx, state, onSelect }) {
    return (
        <button className={state === 'current' ? undefined : 'qm-icon-btn'}
            onClick={() => onSelect(idx)}
            aria-label={`Question ${idx + 1}`}
            aria-current={state === 'current' ? 'true' : undefined}
            style={NAV_BTN_STYLES[state] ?? NAV_BTN_STYLES.empty}
        >
            {idx + 1}
        </button>
    );
});

function QuestionNavigator({ questions, answers, currentIndex, answeredCount, flaggedCount, onSelect, onClose }) {
    const stats = [
        { label: 'Answered',  val: answeredCount,                    color: 'var(--color-success)' },
        { label: 'Flagged',   val: flaggedCount,                     color: 'var(--color-warning)' },
        { label: 'Remaining', val: questions.length - answeredCount, color: 'var(--color-text-subtle)' },
    ];

    return (
        <div className="qt-navigator" style={{ width: 300, background: 'var(--color-bg-card)', borderLeft: '1px solid var(--color-border-soft)', overflowY: 'auto', padding: '20px', flexShrink: 0, boxShadow: '-4px 0 12px rgba(0,0,0,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>Question Navigator</h3>
                <button className="qm-icon-btn rounded-full" onClick={onClose} aria-label="Close navigator" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-subtle)' }}>
                    <X size={16} />
                </button>
            </div>

            {/* Stats */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 18 }}>
                {stats.map(({ label, val, color }) => (
                    <div key={label} style={{ textAlign: 'center', padding: '8px 4px', background: 'var(--color-bg-muted)', borderRadius: 8, border: '1px solid var(--color-border-soft)' }}>
                        <div style={{ fontSize: 18, fontWeight: 700, color }}>{val}</div>
                        <div style={{ fontSize: 10, color: 'var(--color-text-secondary)', fontWeight: 500 }}>{label}</div>
                    </div>
                ))}
            </div>

            {/* Legend */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16, fontSize: 11, color: 'var(--color-text-secondary)' }}>
                {LEGEND.map(({ color, label }) => (
                    <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <div style={{ width: 12, height: 12, borderRadius: 3, background: color, border: color === 'var(--color-border-soft)' ? '1px solid var(--color-border-muted)' : 'none' }} />
                        {label}
                    </div>
                ))}
            </div>

            {/* Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
                {questions.map((q, idx) => (
                    <NavButton
                        key={q.quizQuestionUuid ?? idx}
                        idx={idx}
                        state={getNavState(answers, questions, idx, currentIndex)}
                        onSelect={onSelect}
                    />
                ))}
            </div>
        </div>
    );
}

export default memo(QuestionNavigator);
