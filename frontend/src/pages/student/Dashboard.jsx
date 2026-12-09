import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import useAuth from '../../hooks/useAuth';
import { getStudentDashboard } from '../../api/attempt.api';
import { formatDuration, formatDate } from '../../utils/formatters';
import Button from '../../components/common/Button';

function greeting(name) {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return `Good morning, ${name}`;
    if (h >= 12 && h < 18) return `Good afternoon, ${name}`;
    return `Good evening, ${name}`;
}

const pct = (v) => (v == null ? '—' : `${Math.round(v)}%`);

/** One number with its label. `amber` marks the two game stats (XP, streak). */
function StatTile({ label, value, amber = false, loading }) {
    return (
        <div className={`rounded-xl border p-4 flex flex-col gap-1 ${amber
            ? 'bg-[var(--color-warning-soft)] border-[var(--color-amber-line)] text-[var(--color-amber-text)]'
            : 'bg-[var(--color-bg-card)] border-[var(--color-border)]'}`}>
            <span className={`text-[13px] font-medium ${amber ? '' : 'text-[var(--color-text-secondary)]'}`}>{label}</span>
            {loading
                ? <span className="skeleton h-8 w-16 rounded-md" />
                : <span className="font-display text-[28px] font-semibold leading-tight">{value}</span>}
        </div>
    );
}

function Panel({ title, link, children }) {
    return (
        <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] px-5 pt-5 pb-2 flex flex-col">
            <div className="flex items-center justify-between gap-3 pb-2">
                <h2 className="text-lg">{title}</h2>
                {link && (
                    <Link to={link.to} className="inline-flex items-center min-h-[44px] font-semibold no-underline">{link.label}</Link>
                )}
            </div>
            {children}
        </section>
    );
}

const ROW = 'flex items-center justify-between gap-4 py-3.5 border-t border-[var(--color-border-soft)]';
const RowsSkeleton = ({ n }) => Array.from({ length: n }).map((_, i) => (
    <div key={i} className={ROW}><span className="skeleton h-10 w-full rounded-md" /></div>
));

export default function StudentDashboard() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { data: response, isLoading } = useQuery({ queryKey: ['student-dashboard'], queryFn: getStudentDashboard, staleTime: 60_000 });
    const d = response?.data;
    const [nowMs] = useState(() => Date.now());

    const upcoming = d?.upcomingQuizzes ?? [];
    const recent = d?.recentAttempts ?? [];
    const groups = d?.myGroups ?? [];
    const streak = d?.currentStreak ?? 0;
    const taken = d?.totalQuizzesTaken ?? 0;

    const subtitle = isLoading ? ' '
        : upcoming.length > 0 ? `${upcoming.length === 1 ? 'One quiz is' : `${upcoming.length} quizzes are`} waiting for you.`
            : taken === 0 ? 'Take your first quiz to get started.'
                : 'You are all caught up.';

    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-col justify-center gap-1">
                <h1 className="text-[26px]">{greeting((user?.fullName ?? 'there').split(' ')[0])}</h1>
                <p className="text-[var(--color-text-secondary)]">{subtitle}</p>
            </header>

            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))' }}>
                <StatTile amber label="XP" value={(d?.xpPoints ?? 0).toLocaleString()} loading={isLoading} />
                <StatTile amber label="Streak" value={`${streak} day${streak === 1 ? '' : 's'}`} loading={isLoading} />
                <StatTile label="Attempts" value={taken} loading={isLoading} />
                <StatTile label="Passed" value={d?.totalQuizzesPassed ?? 0} loading={isLoading} />
                <StatTile label="Pass rate" value={pct(d?.passRate)} loading={isLoading} />
                <StatTile label="Average" value={pct(d?.averageScore)} loading={isLoading} />
                <StatTile label="Best score" value={pct(d?.bestScore)} loading={isLoading} />
            </div>

            <div className="grid gap-6 items-start" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))' }}>
                <Panel title="Upcoming quizzes" link={{ to: '/student/quizzes', label: 'Browse all' }}>
                    {isLoading ? <RowsSkeleton n={3} /> : upcoming.length === 0 ? (
                        <p className={`${ROW} text-[var(--color-text-secondary)]`}>No quizzes are waiting. New ones show up here when your teacher publishes them.</p>
                    ) : upcoming.slice(0, 4).map((q) => {
                        const closesSoon = q.expiresAt && new Date(q.expiresAt) - nowMs < 86_400_000;
                        const meta = [
                            q.categoryName,
                            `${q.questionCount ?? 0} questions`,
                            q.timeLimitSeconds ? formatDuration(q.timeLimitSeconds) : 'No time limit',
                        ].filter(Boolean).join(' · ');
                        return (
                            <div key={q.uuid} className={ROW}>
                                <div className="flex min-w-0 flex-col gap-0.5">
                                    <span className="text-[15px] font-semibold truncate">{q.title}</span>
                                    <span className="text-[var(--color-text-secondary)] truncate">{meta}</span>
                                    {q.expiresAt && (
                                        <span className={`text-[13px] ${closesSoon ? 'font-semibold text-[var(--color-danger)]' : 'text-[var(--color-text-secondary)]'}`}>
                                            {closesSoon ? 'Closes today' : `Closes ${formatDate(q.expiresAt)}`}
                                        </span>
                                    )}
                                </div>
                                <Button onClick={() => navigate(`/student/quizzes/${q.uuid}`)} aria-label={`Start ${q.title}`} className="flex-none">Start</Button>
                            </div>
                        );
                    })}
                </Panel>

                <Panel title="Recent attempts" link={{ to: '/student/history', label: 'Full history' }}>
                    {isLoading ? <RowsSkeleton n={4} /> : recent.length === 0 ? (
                        <p className={`${ROW} text-[var(--color-text-secondary)]`}>Your results appear here after your first quiz.</p>
                    ) : recent.slice(0, 5).map((a) => {
                        const pending = a.hasPendingReview;
                        const chip = pending
                            ? { text: 'Awaiting grade', cls: 'bg-[var(--color-warning-soft)] text-[var(--color-amber-text)]' }
                            : a.isPassed
                                ? { text: 'Passed', cls: 'bg-[var(--color-primary-soft)] text-[var(--color-primary-hover)]' }
                                : { text: 'Failed', cls: 'bg-[var(--color-danger-soft)] text-[var(--color-red-text)]' };
                        return (
                            <Link key={a.attemptUuid} to={`/student/results/${a.attemptUuid}`}
                                className={`${ROW} qm-row no-underline text-[var(--color-text-primary)] hover:text-[var(--color-text-primary)] -mx-5 px-5`}>
                                <span className="flex min-w-0 flex-col gap-0.5">
                                    <span className="text-[15px] font-semibold truncate">{a.quizTitle}</span>
                                    <span className="text-[13px] text-[var(--color-text-secondary)]">
                                        {a.submittedAt ? formatDate(a.submittedAt) : `Attempt ${a.attemptNumber ?? ''}`}
                                        {a.status === 'AUTO_SUBMITTED' && ', submitted for you'}
                                    </span>
                                </span>
                                <span className="flex flex-none items-center gap-3">
                                    {!pending && <span className="font-display text-lg font-semibold">{Math.round(a.percentage ?? 0)}%</span>}
                                    <span className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${chip.cls}`}>{chip.text}</span>
                                </span>
                            </Link>
                        );
                    })}
                </Panel>
            </div>

            <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-5 flex flex-col gap-3.5">
                <h2 className="text-lg">Your groups</h2>
                {isLoading ? <span className="skeleton h-9 w-64 rounded-md" /> : d?.groupsError ? (
                    <p className="text-[var(--color-danger)]">{d.groupsError}</p>
                ) : groups.length === 0 ? (
                    <p className="text-[var(--color-text-secondary)]">You're not in a group yet. Your teacher adds you to one.</p>
                ) : (
                    <div className="flex flex-wrap gap-2.5">
                        {groups.map((g) => (
                            <Link key={g.groupUuid} to={`/student/quizzes?group=${encodeURIComponent(g.groupUuid)}`}
                                title={`Browse quizzes for ${g.name}`}
                                className="rounded-lg bg-[var(--color-bg-subtle)] px-3.5 py-2 font-medium text-[var(--color-slate)] no-underline hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-primary-hover)]">
                                {g.name}{g.memberCount != null && ` · ${g.memberCount} students`}
                            </Link>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
