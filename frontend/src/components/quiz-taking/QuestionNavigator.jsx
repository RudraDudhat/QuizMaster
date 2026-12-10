import { memo } from 'react';
import { getNavState } from './answerState';

const CELL = {
    current: { background: '#FFFFFF', color: 'var(--color-ink)', border: '2px solid var(--color-ink)' },
    answered_flagged: { background: 'var(--color-warning-soft)', color: 'var(--color-amber-text)', border: '1px solid #D9A441' },
    flagged: { background: 'var(--color-warning-soft)', color: 'var(--color-amber-text)', border: '1px solid #D9A441' },
    answered: { background: 'var(--color-primary)', color: '#FFFFFF', border: '1px solid var(--color-primary)' },
    locked: { background: 'var(--color-bg-subtle)', color: 'var(--color-text-secondary)', border: '1px dashed #7C8794' },
    empty: { background: '#FFFFFF', color: 'var(--color-ink)', border: '1px solid var(--color-border-muted)' },
};
const WORD = { current: 'current', answered_flagged: 'answered, flagged', flagged: 'flagged', answered: 'answered', locked: 'locked', empty: 'not answered' };
const LEGEND = [['answered', 'Answered'], ['current', 'Current'], ['flagged', 'Flagged'], ['locked', 'Locked'], ['empty', 'Not answered']];

// Memoised per button: in a 100-question quiz, answering one question
// re-renders one button instead of all 100.
const NavButton = memo(function NavButton({ idx, state, onSelect }) {
    return (
        <button type="button" onClick={() => onSelect(idx)}
            aria-label={`Question ${idx + 1}, ${WORD[state]}`}
            aria-current={state === 'current' ? 'true' : undefined}
            style={{ height: 44, borderRadius: 10, fontWeight: 600, cursor: 'pointer', ...CELL[state] }}>
            {idx + 1}
        </button>
    );
});

/** The question grid beside the quiz: jump to a question and see what is left. */
function QuestionNavigator({ questions, answers, currentIndex, answeredCount, flaggedCount, lockedKeys, onSelect, children }) {
    const lockedCount = lockedKeys?.size ?? 0;
    return (
        <aside className="qt-navigator flex min-w-0 flex-[1_1_300px] flex-col gap-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-[22px]">
            <div className="flex flex-col gap-0.5">
                <h2 className="text-base">Questions</h2>
                <p className="text-[13px] text-[var(--color-text-secondary)]">
                    {answeredCount} answered · {flaggedCount} flagged{lockedCount > 0 && ` · ${lockedCount} locked`}
                </p>
            </div>
            <div className={`grid grid-cols-5 gap-2 ${questions.length > 25 ? 'max-h-[232px] overflow-y-auto pr-1' : ''}`}>
                {questions.map((q, idx) => {
                    let state = getNavState(answers, questions, idx, currentIndex);
                    if (state !== 'current' && lockedKeys?.has(q.quizQuestionUuid)) state = 'locked';
                    return <NavButton key={q.quizQuestionUuid ?? idx} idx={idx} state={state} onSelect={onSelect} />;
                })}
            </div>
            {children}
            <ul className="m-0 grid list-none grid-cols-2 gap-2.5 border-t border-[var(--color-border-soft)] p-0 pt-3.5 text-[13px] text-[var(--color-slate)]">
                {LEGEND.map(([state, label]) => (
                    <li key={state} className="flex items-center gap-2">
                        <span aria-hidden="true" className="h-4 w-4 flex-none rounded-[5px]" style={{ background: CELL[state].background, border: CELL[state].border }} />
                        {label}
                    </li>
                ))}
            </ul>
            {lockedCount > 0 && <p className="text-[13px] text-[var(--color-text-secondary)]">A locked question ran out of time. You can read it, but not change it.</p>}
        </aside>
    );
}

export default memo(QuestionNavigator);
