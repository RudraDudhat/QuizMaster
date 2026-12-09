import { useState, useEffect } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
    Trophy, CheckCircle2, XCircle, Clock, AlertCircle, AlertTriangle, X, ArrowRight, RotateCcw, List, ChevronRight, Hourglass,
} from 'lucide-react';
import { getAttemptResult } from '../../../api/attempt.api';
import { getStudentLeaderboard } from '../../../api/leaderboard.api';
import StudySummary from '../../../components/ai/StudySummary';
import { autoSubmitText } from '../../../utils/autoSubmit';
import { exitFullscreen } from '../../../utils/fullscreen';
import { formatScore, formatDuration, formatDateTime } from '../../../utils/formatters';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';

function Shimmer({ h = 20, rounded = 8 }) {
    return (
        <div style={{
            height: h, borderRadius: rounded,
            background: 'linear-gradient(90deg,var(--color-skeleton-1) 25%,var(--color-skeleton-2) 50%,var(--color-skeleton-1) 75%)',
            backgroundSize: '200% 100%', animation: 'shimmer 1.4s infinite',
        }} />
    );
}

// Why the attempt was handed in without the student pressing Submit. Comes
// from the server, so it still shows when the result is opened later from
// History; right after submitting, the redirect state fills the gap.
function AutoSubmitNotice({ reason, tabSwitches }) {
    const text = autoSubmitText(reason, { tabSwitches });
    if (!text) return null;
    return (
        <div role="status" className="box-status" style={{ borderColor: 'var(--color-warning)', background: 'var(--color-warning-soft)', padding: '12px 16px', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <AlertTriangle size={18} style={{ color: 'var(--color-warning)', flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--color-text-primary)' }}>{text}</span>
        </div>
    );
}

// Same breadcrumb as the quiz page ("Quizzes > title"): results live under
// History in the nav, so the way back is History. Browser Back right after a
// quiz would return to the finished quiz, so it isn't relied on.
function Breadcrumb({ title, onHistory }) {
    return (
        <nav aria-label="Breadcrumb" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--color-text-secondary)', minWidth: 0 }}>
            <button type="button" className="qm-link" onClick={onHistory}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary)', fontWeight: 600, padding: 0, fontSize: 13 }}>
                History
            </button>
            <ChevronRight size={14} aria-hidden="true" />
            <span aria-current="page" style={{ color: 'var(--color-text-primary)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{title || 'Result'}</span>
        </nav>
    );
}

export default function AttemptResult() {
    const { attemptUuid } = useParams();
    const location = useLocation();
    const navigate = useNavigate();

    const [iconReady, setIconReady] = useState(false);

    // Always hit the full result endpoint — the submit-time response (passed
    // via location.state on redirect) doesn't include pendingReviewCount,
    // so relying on it would bypass the "awaiting review" gate. Refetch on
    // mount so newly-graded essays are reflected immediately.
    const { data: response, isLoading, isError } = useQuery({
        queryKey: ['attempt-result', attemptUuid],
        queryFn: () => getAttemptResult(attemptUuid),
        staleTime: 0,
        refetchOnWindowFocus: true,
    });

    const result = response?.data;
    // Only quizzes with "Show leaderboard" on answer this; otherwise the
    // card simply doesn't appear.
    const { data: boardRes } = useQuery({
        queryKey: ['student-leaderboard', result?.quizUuid],
        queryFn: () => getStudentLeaderboard(result.quizUuid),
        enabled: !!result?.quizUuid && !(result?.pendingReviewCount > 0),
        retry: false,
        staleTime: 30_000,
    });
    const board = boardRes?.data;
    const autoReason = result?.autoSubmitReason
        ?? location.state?.autoSubmitReason
        ?? (location.state?.autoSubmitted ? 'TIME_LIMIT' : null);
    const autoNotice = <AutoSubmitNotice reason={autoReason} tabSwitches={result?.tabSwitchCount} />;

    // Arriving from a quiz: leave full screen and start at the top.
    useEffect(() => { exitFullscreen(); window.scrollTo(0, 0); }, [attemptUuid]);

    useEffect(() => {
        const t = setTimeout(() => setIconReady(true), 100);
        return () => clearTimeout(t);
    }, []);

    if (isLoading && !result) {
        return (
            <div style={{ background: 'var(--color-bg-page)', padding: '24px 16px' }}>
                <style>{`@keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}`}</style>
                <div style={{ maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
                    <Shimmer h={280} rounded={20} />
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
                        {[...Array(6)].map((_, i) => <Shimmer key={i} h={100} rounded={14} />)}
                    </div>
                    <Shimmer h={160} rounded={16} />
                    <Shimmer h={100} rounded={16} />
                </div>
            </div>
        );
    }

    if (isError && !result) {
        return (
            <div style={{ minHeight: '60vh', background: 'var(--color-bg-page)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
                <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
                    <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--color-danger-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <AlertCircle size={32} style={{ color: 'var(--color-danger)' }} />
                    </div>
                    <h2 style={{ fontSize: 20, fontWeight: 700 }}>Failed to load result</h2>
                    <Button onClick={() => navigate('/student/quizzes')}>Back to Quizzes</Button>
                </div>
            </div>
        );
    }

    const pendingReviewCount = result?.pendingReviewCount ?? 0;
    const isPending = pendingReviewCount > 0;
    const isPassed = !isPending && result?.isPassed;
    const pct = result?.percentage ?? 0;
    const totalQ = (result?.correctCount ?? 0) + (result?.wrongCount ?? 0) + (result?.skippedCount ?? 0);

    // Pending screen: while any essay is awaiting an admin's grade we hide
    // ALL result detail (score, breakdown, performance bars) and only show
    // the "awaiting review" notice. Keeps students from acting on partial
    // numbers and prevents the "Keep Trying / 0%" failure state from being
    // shown when essays haven't been graded yet.
    if (isPending) {
        return (
            <div style={{ background: 'var(--color-bg-page)', paddingBottom: 24 }}>
                <style>{`
                    @keyframes popIn{0%{opacity:0;transform:scale(0.3)}70%{transform:scale(1.1)}100%{opacity:1;transform:scale(1)}}
                `}</style>
                <div style={{ maxWidth: 640, margin: '0 auto', padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <Breadcrumb title={result?.quizTitle} onHistory={() => navigate('/student/history')} />
                    {autoNotice}
                    <div className="box-card" style={{ background: 'var(--color-bg-card)', borderRadius: 24, border: '3px solid var(--color-border)', boxShadow: '6px 6px 0 var(--color-border)', padding: 'clamp(32px,6vw,56px) clamp(20px,5vw,40px)', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
                        <div style={{ position: 'absolute', top: -50, right: -50, width: 180, height: 180, borderRadius: '50%', background: 'rgba(99,102,241,0.06)', pointerEvents: 'none' }} />
                        <div style={{ position: 'absolute', bottom: -40, left: -40, width: 140, height: 140, borderRadius: '50%', background: 'rgba(99,102,241,0.04)', pointerEvents: 'none' }} />
                        <div style={{ display: 'inline-flex', marginBottom: 24, animation: iconReady ? 'popIn 0.6s cubic-bezier(0.34,1.56,0.64,1)' : 'none', opacity: iconReady ? 1 : 0 }}>
                            <div style={{ width: 88, height: 88, borderRadius: '50%', background: 'var(--color-primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 0 14px rgba(99,102,241,0.1)' }}>
                                <Hourglass size={42} style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
                            </div>
                        </div>
                        <h1 style={{ fontSize: 'clamp(22px,4.5vw,30px)', fontWeight: 800, color: 'var(--color-primary)', marginBottom: 8 }}>
                            Awaiting instructor review
                        </h1>
                        <p style={{ fontSize: 15, color: 'var(--color-text-secondary)', fontWeight: 500, marginBottom: 24, maxWidth: 460, marginLeft: 'auto', marginRight: 'auto', lineHeight: 1.6 }}>
                            {pendingReviewCount === 1
                                ? "Your essay answer is being graded. Your final score and a full breakdown will appear here once your instructor finishes the review."
                                : `${pendingReviewCount} of your essay answers are being graded. Your final score and a full breakdown will appear here once your instructor finishes the review.`}
                        </p>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, padding: '10px 18px', borderRadius: 999, background: 'var(--color-primary-light)', border: '2px solid var(--color-primary)', color: 'var(--color-primary)', fontWeight: 700, fontSize: 14 }}>
                            <Hourglass size={16} aria-hidden="true" />
                            {pendingReviewCount} pending review{pendingReviewCount === 1 ? '' : 's'}
                        </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                        <Button variant="outline" icon={<RotateCcw size={15} />} onClick={() => window.location.reload()}>
                            Check again
                        </Button>
                        <Button variant="outline" icon={<ArrowRight size={15} />} onClick={() => navigate('/student/quizzes')}>
                            Browse other quizzes
                        </Button>
                        <Button variant="ghost" icon={<ChevronRight size={15} />} onClick={() => navigate('/student/history')}>
                            My history
                        </Button>
                    </div>
                </div>
            </div>
        );
    }
    const tone = isPassed ? 'var(--color-success)' : 'var(--color-danger)';
    const deducted = Number(result?.negativeMarksDeducted ?? 0);
    const tiles = [
        { label: 'Correct', value: result?.correctCount ?? 0, color: 'var(--color-success)' },
        { label: 'Wrong', value: result?.wrongCount ?? 0, color: 'var(--color-danger)' },
        { label: 'Skipped', value: result?.skippedCount ?? 0, color: 'var(--color-text-secondary)' },
        { label: 'Time taken', value: formatDuration(result?.timeTakenSeconds) || '—', color: 'var(--color-text-primary)' },
    ];

    return (
        <div style={{ background: 'var(--color-bg-page)', paddingBottom: 24 }}>

            <div style={{ maxWidth: 720, margin: '0 auto', padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                <Breadcrumb title={result?.quizTitle} onHistory={() => navigate('/student/history')} />
                {autoNotice}

                {/* ── Summary: everything the student came to see ── */}
                <div className="box-card" style={{ background: 'var(--color-bg-card)', padding: 'clamp(18px,3vw,26px)' }}>
                    {isLoading ? (
                        <><Shimmer h={18} /><div style={{ height: 14 }} /><Shimmer h={56} /></>
                    ) : (
                        <>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 800, color: tone }}>
                                    {isPassed ? <CheckCircle2 size={18} aria-hidden="true" /> : <XCircle size={18} aria-hidden="true" />}
                                    {isPassed ? 'You passed' : 'Not passed this time'}
                                </span>
                            </div>
                            <h1 style={{ fontSize: 'clamp(18px,3vw,22px)', fontWeight: 800, color: 'var(--color-text-primary)', margin: 0, lineHeight: 1.3 }}>
                                {result?.quizTitle}
                            </h1>
                            <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', margin: '4px 0 0' }}>
                                {result?.attemptNumber ? `Attempt ${result.attemptNumber}, ` : ''}submitted {formatDateTime(result?.submittedAt)}
                            </p>

                            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginTop: 14 }}>
                                <div style={{ fontSize: 'clamp(44px,8vw,60px)', fontWeight: 900, lineHeight: 1, color: tone, letterSpacing: '-1.5px', fontVariantNumeric: 'tabular-nums' }}>
                                    {Number(pct).toFixed(2)}%
                                </div>
                                <div className="text-left sm:text-right" style={{ fontSize: 14, color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                                    <div><strong style={{ color: 'var(--color-text-primary)', fontSize: 18 }}>{formatScore(result?.marksObtained, result?.totalMarksPossible)}</strong> marks</div>
                                    {result?.passMarks != null && <div>{result.passMarks} needed to pass</div>}
                                </div>
                            </div>
                            {deducted > 0 && (
                                <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', margin: '14px 0 0' }}>
                                    {deducted} mark{deducted === 1 ? ' was' : 's were'} taken off for wrong answers.
                                </p>
                            )}
                        </>
                    )}
                </div>

                {/* ── Four numbers ── */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {tiles.map((t) => (
                        <div key={t.label} className="box-tile" style={{ background: 'var(--color-bg-card)', padding: '12px 14px' }}>
                            <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t.label}</div>
                            <div style={{ fontSize: 20, fontWeight: 800, color: t.color, marginTop: 2 }}>{isLoading ? '…' : t.value}</div>
                        </div>
                    ))}
                </div>

                {/* ── Leaderboard ── */}
                {board?.you && (
                    <div className="box-tile" style={{ background: 'var(--color-bg-card)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        <Trophy size={18} aria-hidden="true" style={{ color: 'var(--color-warning)', flexShrink: 0 }} />
                        <span style={{ flex: 1, minWidth: 180, fontSize: 14, color: 'var(--color-text-primary)' }}>
                            You're <strong>#{board.you.rank}</strong> of {board.totalParticipants} on the leaderboard
                        </span>
                        <Button variant="outline" size="sm" onClick={() => navigate(`/student/quizzes/${result.quizUuid}/leaderboard`)}>
                            View leaderboard
                        </Button>
                    </div>
                )}

                {/* ── AI study help ── */}
                {!isLoading && result && (
                    <StudySummary
                        attemptUuid={attemptUuid}
                        hasMisses={(result.wrongCount ?? 0) + (result.skippedCount ?? 0) > 0}
                    />
                )}

                {/* ── What next ── */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, paddingTop: 4 }}>
                    <Button variant="primary" icon={<List size={15} />} onClick={() => navigate(`/student/results/${attemptUuid}/review`)}>
                        Review answers
                    </Button>
                    {!isPassed && result?.quizUuid && (
                        <Button variant="outline" icon={<RotateCcw size={15} />} onClick={() => navigate(`/student/quizzes/${result.quizUuid}`)}>
                            Try again
                        </Button>
                    )}
                    <Button variant="ghost" onClick={() => navigate('/student/quizzes')}>
                        Back to quizzes
                    </Button>
                </div>
            </div>
        </div>
    );
}
