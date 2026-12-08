import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, CheckCircle, TrendingUp, Award, ChevronRight, Users, Target, Check, X, Hourglass } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { getStudentDashboard } from '../../api/attempt.api';
import { formatPercentage, formatDuration, formatDate } from '../../utils/formatters';
import Card from '../../components/ui/Card';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';

// ─── Greeting helper ─────────────────────────────────────
function getGreeting(name) {
    const h = new Date().getHours();
    if (h >= 6  && h < 12) return `Good morning, ${name}! ☀️`;
    if (h >= 12 && h < 18) return `Good afternoon, ${name}! 👋`;
    if (h >= 18)            return `Good evening, ${name}! 🌙`;
    return `Hey, ${name}! 🦉`;
}

// Shared look for the rows inside the dashboard list cards.
const ROW_CLASS = 'w-full flex items-center gap-3 text-left rounded-xl bg-[var(--color-bg-card)] border-2 border-[var(--color-border)] shadow-[2px_2px_0_var(--color-border)] px-3 py-2.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--color-border)] transition-all cursor-pointer';

// ─── Stat card ────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars -- `Icon` is the destructured rename used as <Icon /> in JSX
function StatCard({ icon: Icon, label, value, iconBg, iconColor, sub, loading, toneClass = '', onClick }) {
    if (loading) return (
        <Card padding="md" shadow="sm">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="skeleton" style={{ width: 42, height: 42, borderRadius: 10, flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                    <div className="skeleton" style={{ height: 24, width: '55%', marginBottom: 8 }} />
                    <div className="skeleton" style={{ height: 12, width: '70%' }} />
                </div>
            </div>
        </Card>
    );
    return (
        // Only cards that lead somewhere lift on hover and can be clicked.
        <Card
            padding="sm" shadow="sm"
            onClick={onClick}
            ariaLabel={onClick ? `${label}: ${value}. Open my history` : undefined}
            className={`${toneClass} h-full focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]`}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon size={19} style={{ color: iconColor }} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-text-primary)', lineHeight: 1.15, whiteSpace: 'nowrap' }}>{value}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 3 }}>{label}</div>
                    {sub}
                </div>
            </div>
        </Card>
    );
}

// ─── Mini progress bar ────────────────────────────────────
function MiniBar({ value }) {
    const pct = Math.min(100, Math.max(0, value ?? 0));
    const color = pct >= 70 ? 'var(--color-success)' : pct >= 50 ? 'var(--color-warning)' : 'var(--color-danger)';
    return (
        <div style={{ width: '100%', height: 4, background: 'var(--color-border-muted)', borderRadius: 9999, overflow: 'hidden', marginTop: 6 }}>
            <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 9999, transition: 'width 0.7s ease' }} />
        </div>
    );
}

// ════════════════════════════════════════════════════════
export default function StudentDashboard() {
    const navigate = useNavigate();
    const { user } = useAuth();

    const { data: response, isLoading } = useQuery({
        queryKey: ['student-dashboard'],
        queryFn: getStudentDashboard,
        staleTime: 60_000,
    });
    const dashboard = response?.data;

    const streak = dashboard?.currentStreak ?? 0;
    const isOnFire = streak >= 7;

    // Capture "now" once per mount via a lazy state initialiser — Date.now()
    // in render (or in useMemo) violates the React purity rule.
    const [nowMs] = useState(() => Date.now());

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

            {/* ── WELCOME HEADER ── */}
            <Card padding="lg" shadow="sm" className="bg-[var(--color-primary)] text-[var(--color-text-inverse)]">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
                    {/* Left */}
                    <div>
                        <h1 style={{ fontSize: 26, fontWeight: 900, color: 'var(--color-text-inverse)', margin: 0 }}>
                            {getGreeting((user?.fullName ?? 'there').split(' ')[0])}
                        </h1>
                        <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.85)', marginTop: 6 }}>
                            {isLoading
                                ? '...'
                                : (dashboard?.totalQuizzesTaken ?? 0) === 0
                                    ? "Welcome! Take your first quiz to get started."
                                    : `You've completed ${dashboard.totalQuizzesTaken} quizzes. Keep it up!`
                            }
                        </p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
                            <button
                                type="button"
                                onClick={() => navigate('/student/quizzes')}
                                className="inline-flex items-center gap-2 rounded-full bg-[var(--color-bg-card)] text-[var(--color-text-primary)] font-bold text-sm px-5 py-2.5 border-2 border-[var(--color-border)] shadow-[3px_3px_0_var(--color-border)] hover:-translate-y-0.5 transition-transform"
                            >
                                <BookOpen size={16} aria-hidden="true" /> Browse quizzes
                            </button>
                            <button
                                type="button"
                                onClick={() => navigate('/student/history')}
                                className="inline-flex items-center gap-2 rounded-full text-[var(--color-text-inverse)] font-semibold text-sm px-5 py-2.5 border-2 border-white/60 hover:bg-white/10 transition-colors"
                            >
                                My results <ChevronRight size={15} aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                    {/* Right — XP & Streak */}
                    <div style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6,
                        padding: '12px 18px', borderRadius: 14,
                        background: 'var(--color-bg-card)',
                        border: '2px solid var(--color-border)',
                        boxShadow: '3px 3px 0 var(--color-border)',
                        transition: 'all 0.3s',
                    }}>
                        {isLoading
                            ? <div className="skeleton" style={{ width: 80, height: 32 }} />
                            : <>
                                <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--color-text-primary)' }}>
                                    🔥 {dashboard?.xpPoints ?? 0} XP
                                </div>
                                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                                    ⚡ {streak} day streak
                                </div>
                                {isOnFire && <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-primary)', letterSpacing: '0.04em' }}>🏆 On fire!</div>}
                            </>
                        }
                    </div>
                </div>
            </Card>

            {/* ── STATS CARDS ── */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                <StatCard loading={isLoading} icon={BookOpen}     label="Total attempts"   value={dashboard?.totalQuizzesTaken  ?? 0}  onClick={() => navigate('/student/history')} iconBg="var(--color-primary-light)" iconColor="var(--color-primary)" toneClass="bg-[var(--color-block-blue)]" />
                <StatCard loading={isLoading} icon={CheckCircle}  label="Passed quizzes"   value={dashboard?.totalQuizzesPassed ?? 0}  onClick={() => navigate('/student/history')} iconBg="var(--color-success-soft)" iconColor="var(--color-success)" toneClass="bg-[var(--color-block-green)]" />
                <StatCard loading={isLoading} icon={Target}       label="Pass rate"
                    value={`${(dashboard?.passRate ?? 0).toFixed(1)}%`}
                    iconBg="var(--color-success-soft)" iconColor="var(--color-success)"
                    sub={!isLoading && <MiniBar value={dashboard?.passRate} />}
                    toneClass="bg-[var(--color-block-cream)]"
                />
                <StatCard loading={isLoading} icon={TrendingUp}   label="Avg score"
                    value={formatPercentage(dashboard?.averageScore)}
                    iconBg="var(--color-warning-soft)" iconColor="var(--color-warning)"
                    sub={!isLoading && <MiniBar value={dashboard?.averageScore} />}
                    toneClass="bg-[var(--color-block-amber)]"
                />
                <StatCard loading={isLoading} icon={Award}        label="Personal best"    value={formatPercentage(dashboard?.bestScore)} iconBg="var(--color-danger-soft)" iconColor="var(--color-danger)" toneClass="bg-[var(--color-block-purple)]" />
            </div>

            {/* ── YOUR GROUPS ── */}
            <Card padding="lg" shadow="sm" className="bg-[var(--color-block-mint)]">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Users size={18} aria-hidden="true" style={{ color: 'var(--color-primary)' }} />
                        <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)', margin: 0 }}>Your groups</h3>
                    </div>
                    {(dashboard?.myGroups?.length ?? 0) > 0 && (
                        <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                            {dashboard.myGroups.length} group{dashboard.myGroups.length === 1 ? '' : 's'}
                        </span>
                    )}
                </div>

                {isLoading ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="skeleton" style={{ height: 64, borderRadius: 12 }} />
                        ))}
                    </div>
                ) : dashboard?.groupsError ? (
                    <div role="alert" style={{ padding: '16px', borderRadius: 12, border: '2px solid var(--color-danger)', background: 'var(--color-bg-card)', textAlign: 'center' }}>
                        <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-danger)', margin: '0 0 4px' }}>Couldn't load your groups</p>
                        <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', margin: 0 }}>{dashboard.groupsError}</p>
                    </div>
                ) : (dashboard?.myGroups ?? []).length === 0 ? (
                    <div style={{
                        padding: '20px 16px',
                        borderRadius: 12,
                        border: '2px dashed var(--color-border-soft)',
                        background: 'var(--color-bg-card)',
                        textAlign: 'center',
                    }}>
                        <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-primary)', margin: '0 0 4px' }}>
                            You're not in any groups yet
                        </p>
                        <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', margin: 0 }}>
                            An admin will add you to a class to assign group-specific quizzes.
                        </p>
                    </div>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                        {dashboard.myGroups.slice(0, 6).map((g) => (
                            <button
                                key={g.groupUuid}
                                onClick={() => navigate(`/student/quizzes?group=${encodeURIComponent(g.groupUuid)}`)}
                                title={`Browse quizzes assigned to ${g.name}`}
                                style={{
                                    textAlign: 'left',
                                    padding: '12px 14px',
                                    borderRadius: 12,
                                    border: '2px solid var(--color-border)',
                                    background: 'var(--color-bg-card)',
                                    boxShadow: '2px 2px 0 var(--color-border)',
                                    cursor: 'pointer',
                                    transition: 'transform 0.15s, box-shadow 0.15s',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 12,
                                    minWidth: 0,
                                }}
                                onMouseEnter={(e) => {
                                    e.currentTarget.style.transform = 'translate(-1px, -1px)';
                                    e.currentTarget.style.boxShadow = '3px 3px 0 var(--color-border)';
                                }}
                                onMouseLeave={(e) => {
                                    e.currentTarget.style.transform = 'translate(0, 0)';
                                    e.currentTarget.style.boxShadow = '2px 2px 0 var(--color-border)';
                                }}
                            >
                                <div style={{
                                    width: 38,
                                    height: 38,
                                    borderRadius: 10,
                                    background: 'var(--color-primary-light)',
                                    color: 'var(--color-primary)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                    border: '2px solid var(--color-border)',
                                }}>
                                    <Users size={16} aria-hidden="true" />
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{
                                        fontWeight: 700,
                                        fontSize: 14,
                                        color: 'var(--color-text-primary)',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                    }}>
                                        {g.name}
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginTop: 2 }}>
                                        {(g.memberCount ?? 0)} member{g.memberCount === 1 ? '' : 's'}
                                        {(g.quizCount ?? 0) > 0 && (
                                            <> &middot; {g.quizCount} quiz{g.quizCount === 1 ? '' : 'zes'}</>
                                        )}
                                    </div>
                                </div>
                            </button>
                        ))}
                    </div>
                )}
            </Card>

            {/* ── TWO COLUMN: Recent + Upcoming ── */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-5">

                {/* LEFT — Recent Attempts */}
                <Card padding="lg" shadow="sm" className="bg-[var(--color-block-sky)] order-2 lg:order-1">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                        <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)', margin: 0 }}>Recent Attempts</h3>
                        <button onClick={() => navigate('/student/history')}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary)', fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 2 }}>
                            View all <ChevronRight size={14} />
                        </button>
                    </div>

                    {isLoading ? (
                        Array.from({ length: 4 }).map((_, i) => (
                            <div key={i} style={{ display: 'flex', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--color-border-soft)' }}>
                                <div style={{ flex: 1 }}>
                                    <div className="skeleton" style={{ height: 14, width: '70%', marginBottom: 8 }} />
                                    <div className="skeleton" style={{ height: 11, width: '40%' }} />
                                </div>
                                <div className="skeleton" style={{ width: 44, height: 22 }} />
                            </div>
                        ))
                    ) : (dashboard?.recentAttempts ?? []).length === 0 ? (
                        <EmptyState
                            icon={<BookOpen size={36} />}
                            title="No attempts yet"
                            description="Take your first quiz!"
                            action={{ label: 'Browse Quizzes', onClick: () => navigate('/student/quizzes') }}
                        />
                    ) : (
                        <div className="flex flex-col gap-2">
                            {(dashboard.recentAttempts).slice(0, 5).map((a, i) => {
                                const pending = a.hasPendingReview;
                                const tone = pending ? 'var(--color-primary)' : a.isPassed ? 'var(--color-success)' : 'var(--color-danger)';
                                const soft = pending ? 'var(--color-primary-light)' : a.isPassed ? 'var(--color-success-soft)' : 'var(--color-danger-soft)';
                                const ResultIcon = pending ? Hourglass : a.isPassed ? Check : X;
                                const meta = [
                                    a.attemptNumber != null ? `Attempt #${a.attemptNumber}` : null,
                                    a.timeTakenSeconds != null ? formatDuration(a.timeTakenSeconds) : null,
                                    a.status === 'AUTO_SUBMITTED' ? 'Auto-submitted' : null,
                                ].filter(Boolean).join(' · ');
                                return (
                                    <button
                                        key={a.attemptUuid ?? i}
                                        type="button"
                                        onClick={() => navigate(`/student/results/${a.attemptUuid}`)}
                                        className={ROW_CLASS}
                                    >
                                        <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 10, background: soft, color: tone, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                            <ResultIcon size={16} strokeWidth={3} />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-sm font-semibold text-[var(--color-text-primary)] truncate">{a.quizTitle}</span>
                                            <span className="block text-xs text-[var(--color-text-secondary)] truncate">{meta}</span>
                                        </span>
                                        <span className="text-right flex-shrink-0">
                                            <span className="block text-base font-extrabold leading-tight" style={{ color: tone }}>
                                                {pending ? 'Pending' : `${(a.percentage ?? 0).toFixed(0)}%`}
                                            </span>
                                            <span className="block text-[11px] text-[var(--color-text-secondary)]">
                                                {pending ? 'Awaiting grade' : a.isPassed ? 'Passed' : 'Failed'}
                                            </span>
                                        </span>
                                        <ChevronRight size={16} aria-hidden="true" className="flex-shrink-0 text-[var(--color-text-secondary)]" />
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </Card>

                {/* RIGHT — Upcoming Quizzes */}
                <Card padding="lg" shadow="sm" className="bg-[var(--color-block-mint)] order-1 lg:order-2">
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 16 }}>
                        <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)', margin: 0 }}>Upcoming Quizzes</h3>
                        <button onClick={() => navigate('/student/quizzes')}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary)', fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 2 }}>
                            Browse all <ChevronRight size={14} />
                        </button>
                    </div>

                    {isLoading ? (
                        Array.from({ length: 3 }).map((_, i) => (
                            <div key={i} style={{ padding: '12px 0', borderBottom: '1px solid var(--color-border-soft)' }}>
                                <div className="skeleton" style={{ height: 14, width: '75%', marginBottom: 8 }} />
                                <div className="skeleton" style={{ height: 11, width: '55%', marginBottom: 8 }} />
                                <div className="skeleton" style={{ height: 11, width: '40%' }} />
                            </div>
                        ))
                    ) : (dashboard?.upcomingQuizzes ?? []).length === 0 ? (
                        <EmptyState
                            icon={<BookOpen size={36} />}
                            title="No upcoming quizzes"
                            description="Check back for new quizzes"
                            action={{ label: 'Browse All Quizzes', onClick: () => navigate('/student/quizzes') }}
                        />
                    ) : (
                        <div className="flex flex-col gap-2">
                            {(dashboard.upcomingQuizzes).slice(0, 4).map((quiz, i) => {
                                const expiresMs  = quiz.expiresAt ? new Date(quiz.expiresAt) - nowMs : null;
                                const soonExpiry = expiresMs !== null && expiresMs < 86_400_000;
                                const dot = quiz.difficulty === 'EASY' ? 'var(--color-success)' : quiz.difficulty === 'HARD' || quiz.difficulty === 'EXPERT' ? 'var(--color-danger)' : 'var(--color-warning)';
                                const level = quiz.difficulty ? quiz.difficulty.charAt(0) + quiz.difficulty.slice(1).toLowerCase() : null;
                                const meta = [
                                    level,
                                    `${quiz.questionCount ?? 0} questions`,
                                    quiz.timeLimitSeconds ? formatDuration(quiz.timeLimitSeconds) : 'No time limit',
                                ].filter(Boolean).join(' · ');
                                return (
                                    <button
                                        key={quiz.uuid ?? i}
                                        type="button"
                                        onClick={() => navigate(`/student/quizzes/${quiz.uuid}`)}
                                        className={ROW_CLASS}
                                    >
                                        <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 9999, background: dot, flexShrink: 0, marginLeft: 2 }} />
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-sm font-semibold text-[var(--color-text-primary)] truncate">{quiz.title}</span>
                                            <span className="block text-xs text-[var(--color-text-secondary)] truncate">{meta}</span>
                                            {quiz.expiresAt && (
                                                <span className="block text-[11px] mt-0.5" style={{ color: soonExpiry ? 'var(--color-danger)' : 'var(--color-text-secondary)', fontWeight: soonExpiry ? 700 : 400 }}>
                                                    {soonExpiry ? 'Closes today' : `Open until ${formatDate(quiz.expiresAt)}`}
                                                </span>
                                            )}
                                        </span>
                                        <span className="flex-shrink-0 inline-flex items-center gap-1 rounded-full bg-[var(--color-primary)] text-[var(--color-text-inverse)] text-xs font-bold px-3.5 py-1.5 border-2 border-[var(--color-border)]">
                                            Start <ChevronRight size={13} aria-hidden="true" />
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </Card>
            </div>
        </div>
    );
}