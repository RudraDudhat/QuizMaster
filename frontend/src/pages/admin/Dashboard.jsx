import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getAdminDashboard } from '../../api/analytics.api';
import { formatDate } from '../../utils/formatters';
import Button from '../../components/common/Button';
import PageHeader, { CARD } from '../../components/layout/PageHeader';

const n = (v) => (v == null ? '—' : Number(v).toLocaleString());
const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');

function Stat({ label, value, note }) {
    return (
        <div className={`${CARD} px-5 py-4 flex flex-col gap-1.5`}>
            <span className="font-medium text-[var(--color-text-secondary)]">{label}</span>
            <span className="font-display text-[28px] font-semibold leading-none">{value}</span>
            <span className="text-[var(--color-text-secondary)]">{note}</span>
        </div>
    );
}

function Mini({ label, value, tone = '' }) {
    return (
        <div className={`rounded-[10px] px-3 py-2.5 flex flex-col ${tone || 'bg-[var(--color-bg-muted)]'}`}>
            <span className="text-[13px] font-medium opacity-90">{label}</span>
            <span className="font-display text-xl font-semibold">{value}</span>
        </div>
    );
}

export default function AdminDashboard() {
    const navigate = useNavigate();
    const { data: response, isLoading, isError, refetch } = useQuery({ queryKey: ['admin-dashboard'], queryFn: getAdminDashboard, staleTime: 60_000 });
    const d = response?.data;

    if (isError) {
        return (
            <div className="flex flex-col gap-5">
                <PageHeader title="Dashboard" subtitle="The dashboard could not be loaded." />
                <div><Button onClick={() => refetch()}>Try again</Button></div>
            </div>
        );
    }

    const top = (d?.topQuizzes ?? []).slice(0, 5);
    const maxAttempts = Math.max(1, ...top.map((q) => q.attemptCount ?? q.totalAttempts ?? 0));
    const recent = (d?.recentAttempts ?? []).slice(0, 3);
    const auto = recent.filter((a) => a.status === 'AUTO_SUBMITTED').length;
    const pending = recent.filter((a) => a.hasPendingReview).length;
    const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Dashboard" subtitle={`${today}${pending ? ` · ${pending} recent attempt${pending === 1 ? ' is' : 's are'} waiting to be marked.` : ''}`} />

            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))' }}>
                {isLoading ? Array.from({ length: 4 }).map((_, i) => <div key={i} className={`${CARD} skeleton h-[124px]`} />) : (
                    <>
                        <Stat label="Students" value={n(d?.totalStudents)} note="Registered" />
                        <Stat label="Quizzes" value={n(d?.totalQuizzes)} note={`${n(d?.activeQuizzes)} published`} />
                        <Stat label="Attempts" value={n(d?.totalAttempts)} note="All time" />
                        <Stat label="Pass rate" value={d?.platformPassRate != null ? `${Math.round(d.platformPassRate)}%` : '—'} note="Of submitted attempts" />
                    </>
                )}
            </div>

            <div className="flex flex-wrap items-stretch gap-5">
                <section className={`${CARD} flex min-w-0 flex-[3_1_480px] flex-col justify-between gap-4 p-5`}>
                    <div className="flex items-center justify-between gap-3">
                        <h2 className="text-lg">Top quizzes by attempts</h2>
                        <Link to="/admin/analytics" className="inline-flex min-h-[44px] items-center font-semibold no-underline">Open analytics</Link>
                    </div>
                    {isLoading ? <div className="skeleton h-48 rounded-md" /> : top.length === 0 ? (
                        <p className="text-[var(--color-text-secondary)]">No attempts yet. Quizzes appear here once students start taking them.</p>
                    ) : top.map((q) => {
                        const attempts = q.attemptCount ?? q.totalAttempts ?? 0;
                        return (
                            <Link key={q.quizUuid ?? q.uuid ?? q.title} to={`/admin/analytics?tab=quizzes&quiz=${q.quizUuid ?? q.uuid}`}
                                className="flex flex-col gap-2 text-[var(--color-text-primary)] no-underline hover:text-[var(--color-text-primary)]">
                                <span className="flex items-baseline justify-between gap-4">
                                    <span className="truncate font-semibold">{q.title ?? q.quizTitle}</span>
                                    <span className="flex-none text-[var(--color-text-secondary)]">
                                        {n(attempts)} attempts{q.passRate != null && ` · ${Math.round(q.passRate)}% pass rate`}
                                    </span>
                                </span>
                                <span className="h-2 overflow-hidden rounded-full bg-[var(--color-bg-subtle)]">
                                    <span className="block h-full rounded-full bg-[var(--color-primary)]" style={{ width: `${Math.max(4, (attempts / maxAttempts) * 100)}%` }} />
                                </span>
                            </Link>
                        );
                    })}
                </section>

                <section className={`${CARD} flex min-w-0 flex-[2_1_360px] flex-col gap-3 p-5`}>
                    <h2 className="text-lg">Today's activity</h2>
                    <div className="grid grid-cols-2 gap-3">
                        <Mini label="Attempts today" value={n(d?.attemptsToday)} />
                        <Mini label="Published quizzes" value={n(d?.activeQuizzes)} />
                        <Mini label="Auto-submitted" value={auto} tone="bg-[var(--color-danger-soft)] text-[var(--color-red-text)]" />
                        <Mini label="Awaiting grade" value={pending} tone="bg-[var(--color-warning-soft)] text-[var(--color-amber-text)]" />
                    </div>
                    <div className="flex flex-col">
                        {isLoading ? <div className="skeleton h-40 rounded-md" /> : recent.length === 0 ? (
                            <p className="border-t border-[var(--color-border-soft)] pt-3.5 text-[var(--color-text-secondary)]">Nothing yet today.</p>
                        ) : recent.map((a) => {
                            const what = a.hasPendingReview ? `Submitted ${a.quizTitle} · awaiting grade`
                                : `${a.isPassed ? 'Passed' : 'Failed'} ${a.quizTitle} with ${Math.round(a.percentage ?? 0)}%${a.status === 'AUTO_SUBMITTED' ? ' · auto-submitted' : ''}`;
                            return (
                                <button key={a.attemptUuid} type="button" onClick={() => navigate(`/admin/attempts/${a.attemptUuid}`)}
                                    className="qm-row -mx-5 flex flex-col gap-0.5 border-t border-[var(--color-border-soft)] px-5 py-2.5 text-left">
                                    <span className="flex items-baseline justify-between gap-3">
                                        <span className="truncate font-semibold">{a.studentName ?? a.studentEmail}</span>
                                        <span className="flex-none text-[13px] text-[var(--color-text-secondary)]">{clock(a.submittedAt) || formatDate(a.startedAt)}</span>
                                    </span>
                                    <span className="truncate text-[var(--color-text-secondary)]">{what}</span>
                                </button>
                            );
                        })}
                    </div>
                </section>
            </div>
        </div>
    );
}
