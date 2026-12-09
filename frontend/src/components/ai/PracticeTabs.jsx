import { Link } from 'react-router-dom';

const TABS = [
    { key: 'quizzes', label: 'Practice quizzes', to: '/student/practice' },
    { key: 'study', label: 'Study from notes', to: '/student/practice/study' },
];

/** Switches between the two halves of Practice: AI quizzes and studying from notes. */
export default function PracticeTabs({ active }) {
    return (
        <nav aria-label="Practice tabs" className="flex gap-6 border-b border-[var(--color-border)]">
            {TABS.map((t) => (
                <Link key={t.key} to={t.to} aria-current={active === t.key ? 'page' : undefined}
                    className={`-mb-px flex min-h-[44px] items-center border-b-2 no-underline ${active === t.key
                        ? 'border-[var(--color-primary)] font-semibold text-[var(--color-text-primary)] hover:text-[var(--color-text-primary)]'
                        : 'border-transparent font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'}`}>
                    {t.label}
                </Link>
            ))}
        </nav>
    );
}
