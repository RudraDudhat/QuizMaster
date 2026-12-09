import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { enterFullscreen, exitFullscreen } from '../../../utils/fullscreen';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
    ChevronRight, Lock, CheckCircle, Clock, Trophy, AlertTriangle, HelpCircle, Timer, Target, Shuffle, Eye, RefreshCw,
} from 'lucide-react';
import { getQuizDetail, startAttempt } from '../../../api/attempt.api';
import { formatPercentage, formatDuration, formatDate, formatDateTime } from '../../../utils/formatters';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import EmptyState from '../../../components/common/EmptyState';
import Modal from '../../../components/common/Modal';
import Input from '../../../components/common/Input';
import { friendlyError } from '../../../utils/errors';

// ─── Difficulty badge variant ─────────────────────────────
const diffVariant = (d) => d === 'EASY' ? 'success' : d === 'HARD' ? 'danger' : 'warning';
const typeVariant = (t) => t === 'EXAM' ? 'danger' : t === 'PRACTICE' ? 'info' : 'default';

// ─── Countdown hook ───────────────────────────────────────
function useCountdown(target) {
    const [left, setLeft] = useState(null);
    useEffect(() => {
        if (!target) return;
        const tick = () => {
            const ms = new Date(target) - Date.now();
            setLeft(ms > 0 ? ms : 0);
        };
        tick();
        const id = setInterval(tick, 1000);
        return () => clearInterval(id);
    }, [target]);
    if (left === null) return null;
    const s = Math.floor(left / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
}

// ─── Info box ─────────────────────────────────────────────
function InfoBox({ icon, label, value, tint }) {
    return (
        <div className="box-card" style={{ background: 'var(--color-bg-card)', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 38, height: 38, background: tint, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {icon}
            </div>
            <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', fontWeight: 500 }}>{label}</div>
                <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-text-primary)', marginTop: 1 }}>{value}</div>
            </div>
        </div>
    );
}

// ─── Skeleton ─────────────────────────────────────────────
function Skeleton({ h = 16, w = '100%', mt = 0 }) {
    return <div className="skeleton" style={{ height: h, width: w, borderRadius: 8, marginTop: mt }} />;
}

// ════════════════════════════════════════════════════════
export default function QuizDetail() {
    const navigate = useNavigate();
    const { quizUuid } = useParams();

    const [accessCode, setAccessCode]     = useState('');
    const [accessCodeError, setAccessCodeError] = useState('');
    const [starting, setStarting]         = useState(false);
    const [confirmOpen, setConfirmOpen]   = useState(false);

    const { data: response, isLoading, isError } = useQuery({
        queryKey: ['student-quiz-detail', quizUuid],
        queryFn:  () => getQuizDetail(quizUuid),
        staleTime: 30_000,
    });
    const quiz = response?.data;
    const requiresAccessCode = Boolean(quiz?.requiresAccessCode ?? quiz?.accessCode);

    // Countdown (for UPCOMING quizzes)
    const countdown = useCountdown(
        quiz?.quizStatus === 'UPCOMING' && quiz?.startsAt ? quiz.startsAt : null
    );
    const withinCountdown = quiz?.startsAt &&
        (new Date(quiz.startsAt) - Date.now()) < 86_400_000;

    // ── Start: check the access code, then ask for confirmation ──
    // Starting uses an attempt and the timer runs from that moment, so the
    // student confirms first.
    const requestStart = () => {
        if (requiresAccessCode && !accessCode.trim()) {
            setAccessCodeError('Access code is required to start this quiz.');
            return;
        }
        setConfirmOpen(true);
    };

    const handleStartQuiz = async () => {
        const trimmedAccessCode = accessCode.trim();

        if (requiresAccessCode && !trimmedAccessCode) {
            setAccessCodeError('Access code is required to start this quiz.');
            return;
        }

        // Must run inside the click, before any await, or the browser refuses.
        enterFullscreen();
        setStarting(true);
        setAccessCodeError('');
        try {
            const result = await startAttempt(quizUuid, { accessCode: trimmedAccessCode });
            setConfirmOpen(false);
            const attemptUuid = result.data.attemptUuid;
            navigate(`/student/quiz/${attemptUuid}`, { state: { attemptData: result.data } });
        } catch (error) {
            exitFullscreen();
            const msg = friendlyError(error, '');
            if (msg.toLowerCase().includes('access code')) {
                setAccessCodeError('Invalid access code. Please try again.');
            } else if (msg.toLowerCase().includes('max attempts')) {
                toast.error('You have used all your attempts for this quiz.');
            } else if (msg.toLowerCase().includes('cooldown')) {
                toast.error('Please wait before retrying this quiz.');
            } else {
                toast.error(friendlyError(error, "Couldn't start the quiz. Try again."));
            }
            setConfirmOpen(false);
        } finally {
            setStarting(false);
        }
    };

    // ── Error state ───────────────────────────────────────
    if (isError) {
        return (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
                <Card padding="lg" shadow="md" className="">
                    <div style={{ textAlign: 'center', padding: '20px 40px' }}>
                        <Lock size={48} style={{ color: 'var(--color-danger)', margin: '0 auto 16px' }} />
                        <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-text-primary)', margin: '0 0 8px' }}>Quiz Not Available</h2>
                        <p style={{ fontSize: 14, color: 'var(--color-text-secondary)', margin: '0 0 20px' }}>
                            This quiz doesn't exist or you don't have access to it.
                        </p>
                        <Button variant="primary" onClick={() => navigate('/student/quizzes')}>Back to Quizzes</Button>
                    </div>
                </Card>
            </div>
        );
    }

    // ── Start card status ─────────────────────────────────
    const status = quiz?.quizStatus;
    const canStart = !['UPCOMING', 'EXPIRED', 'MAX_ATTEMPTS_REACHED'].includes(status)
        && (!requiresAccessCode || accessCode.trim().length > 0)
        && !starting;

    const statusSection = (() => {
        if (status === 'AVAILABLE') return (
            <div style={{ textAlign: 'center', padding: '12px 0 16px' }}>
                <CheckCircle size={40} style={{ color: 'var(--color-success)', margin: '0 auto 8px' }} />
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-text-primary)' }}>Ready to Start</div>
                <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginTop: 4 }}>Good luck!</div>
            </div>
        );
        if (status === 'UPCOMING') return (
            <div style={{ textAlign: 'center', padding: '12px 0 16px' }}>
                <Clock size={40} style={{ color: 'var(--color-info)', margin: '0 auto 8px' }} />
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)' }}>
                    Starts on {formatDateTime(quiz?.startsAt)}
                </div>
                {withinCountdown && countdown && (
                    <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-primary)', marginTop: 8, fontVariantNumeric: 'tabular-nums', letterSpacing: '0.05em' }}>
                        Starting in {countdown}
                    </div>
                )}
            </div>
        );
        if (status === 'EXPIRED') return (
            <div style={{ textAlign: 'center', padding: '12px 0 16px' }}>
                <Lock size={40} style={{ color: 'var(--color-text-secondary)', margin: '0 auto 8px' }} />
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)' }}>This quiz has expired</div>
                <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginTop: 4 }}>
                    Expired on {formatDate(quiz?.expiresAt)}
                </div>
            </div>
        );
        if (status === 'COMPLETED' || quiz?.isPassed) return (
            <div style={{ textAlign: 'center', padding: '12px 0 16px' }}>
                <Trophy size={40} style={{ color: 'var(--color-warning)', margin: '0 auto 8px' }} />
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-text-primary)' }}>Quiz Completed! 🏆</div>
                <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginTop: 4 }}>
                    Best score: {formatPercentage(quiz?.studentBestPercentage)}
                </div>
            </div>
        );
        if (status === 'MAX_ATTEMPTS_REACHED') return (
            <div style={{ textAlign: 'center', padding: '12px 0 16px' }}>
                <Lock size={40} style={{ color: 'var(--color-danger)', margin: '0 auto 8px' }} />
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)' }}>No attempts remaining</div>
                <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginTop: 4 }}>
                    You have used all {quiz?.maxAttempts} attempts
                </div>
            </div>
        );
        return null;
    })();

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>

            {/* BREADCRUMB */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--color-text-secondary)', minWidth: 0 }}>
                <button className="qm-link" onClick={() => navigate('/student/quizzes')}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary)', fontWeight: 600, padding: 0, fontSize: 13 }}>
                    Quizzes
                </button>
                <ChevronRight size={14} />
                <span style={{ color: 'var(--color-text-primary)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                    {isLoading ? '...' : quiz?.title}
                </span>
            </div>

            {/* MAIN LAYOUT */}
            <div className="quiz-detail-layout" style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>

                {/* ── LEFT — Quiz Details ── */}
                <div style={{ flex: '1 1 60%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>

                    {/* Header card */}
                    <Card padding="lg" shadow="sm">
                        {isLoading ? (
                            <div>
                                <Skeleton h={22} w="40%" />
                                <Skeleton h={32} w="85%" mt={14} />
                                <Skeleton h={15} w="95%" mt={10} />
                                <Skeleton h={15} w="70%" mt={6} />
                            </div>
                        ) : (
                            <>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                                    <Badge variant={diffVariant(quiz?.difficulty)} size="sm">{quiz?.difficulty}</Badge>
                                    <Badge variant={typeVariant(quiz?.quizType)} size="sm">{quiz?.quizType}</Badge>
                                    {quiz?.categoryName && (
                                        <Badge variant="default" size="sm">{quiz.categoryName}</Badge>
                                    )}
                                </div>
                                <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--color-text-primary)', margin: '0 0 12px', lineHeight: 1.2 }}>
                                    {quiz?.title}
                                </h1>
                                {quiz?.description && (
                                    <p style={{ fontSize: 14, color: 'var(--color-text-secondary)', lineHeight: 1.7, margin: 0 }}>
                                        {quiz.description}
                                    </p>
                                )}
                            </>
                        )}
                    </Card>

                    {/* Info grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16 }}>
                        {isLoading ? (
                            [...Array(4)].map((_, i) => <Skeleton key={i} h={68} />)
                        ) : (
                            <>
                                <InfoBox icon={<HelpCircle size={16} style={{ color: 'var(--color-primary)' }} />} label="Questions" tint="var(--color-primary-light)" value={quiz?.questionCount ?? '—'} />
                                <InfoBox icon={<Timer size={16} style={{ color: 'var(--color-warning)' }} />}  label="Time Limit" tint="var(--color-warning-soft)" value={quiz?.timeLimitSeconds ? formatDuration(quiz.timeLimitSeconds) : 'No limit'} />
                                <InfoBox icon={<Target size={16} style={{ color: 'var(--color-success)' }} />} label="Total Marks" tint="var(--color-success-soft)" value={quiz?.totalMarks ?? '—'} />
                                <InfoBox icon={<CheckCircle size={16} style={{ color: 'var(--color-danger)' }} />} label="Pass Marks" tint="var(--color-danger-soft)" value={quiz?.passMarks ?? '—'} />
                            </>
                        )}
                    </div>

                    {/* Before you start: only what is specific to this quiz */}
                    <Card padding="lg" shadow="sm">
                        <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-text-primary)', margin: '0 0 14px' }}>Before you start</h3>
                        {isLoading ? (
                            [...Array(4)].map((_, i) => <Skeleton key={i} h={12} mt={10} />)
                        ) : (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                                {[
                                    quiz?.timeLimitSeconds
                                        ? { icon: <Timer size={16} />, tint: 'var(--color-warning-soft)', color: 'var(--color-warning)', text: `${formatDuration(quiz.timeLimitSeconds)} to finish. It submits by itself when time is up.` }
                                        : { icon: <Timer size={16} />, tint: 'var(--color-warning-soft)', color: 'var(--color-warning)', text: 'No time limit.' },
                                    { icon: <RefreshCw size={16} />, tint: 'var(--color-primary-light)', color: 'var(--color-primary)', text: quiz?.maxAttempts > 0 ? `${quiz.maxAttempts} attempt${quiz.maxAttempts === 1 ? '' : 's'} allowed.` : 'Unlimited attempts.' },
                                    quiz?.shuffleQuestions && { icon: <Shuffle size={16} />, tint: 'var(--color-info-soft)', color: 'var(--color-info)', text: 'Questions come in a different order each time.' },
                                    Number(quiz?.negativeMarkingFactor) > 0 && { icon: <AlertTriangle size={16} />, tint: 'var(--color-danger-soft)', color: 'var(--color-danger)', text: 'Wrong answers lose marks. Skip if unsure.' },
                                    quiz?.showCorrectAnswers && { icon: <Eye size={16} />, tint: 'var(--color-success-soft)', color: 'var(--color-success)', text: 'Correct answers are shown after you submit.' },
                                ].filter(Boolean).map((r) => (
                                    <div key={r.text} className="box-inset" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', background: 'var(--color-bg-muted)' }}>
                                        <span aria-hidden="true" style={{ width: 32, height: 32, borderRadius: 10, background: r.tint, color: r.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{r.icon}</span>
                                        <span style={{ fontSize: 13, color: 'var(--color-text-primary)', lineHeight: 1.45 }}>{r.text}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </Card>

                    {/* Your attempts */}
                    {!isLoading && (quiz?.attemptsUsed ?? 0) > 0 && (
                        <Card padding="lg" shadow="sm">
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
                                <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-text-primary)', margin: 0 }}>Your attempts</h3>
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                    {quiz?.showLeaderboard && (
                                        <Button variant="outline" size="sm" icon={<Trophy size={14} />} onClick={() => navigate(`/student/quizzes/${quizUuid}/leaderboard`)}>Leaderboard</Button>
                                    )}
                                    <Button variant="outline" size="sm" onClick={() => navigate('/student/history')}>See all attempts</Button>
                                </div>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
                                {[
                                    { label: 'Used', value: quiz.maxAttempts > 0 ? `${quiz.attemptsUsed} of ${quiz.maxAttempts}` : String(quiz.attemptsUsed) },
                                    { label: 'Best score', value: quiz.studentBestPercentage != null ? formatPercentage(quiz.studentBestPercentage) : 'Awaiting grade' },
                                    { label: 'Result', value: quiz.isPassed ? 'Passed' : 'Not passed yet', color: quiz.isPassed ? 'var(--color-success)' : 'var(--color-text-secondary)' },
                                ].map((t) => (
                                    <div key={t.label} className="box-tile" style={{ background: 'var(--color-bg-card)', padding: '10px 12px', minWidth: 0 }}>
                                        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t.label}</div>
                                        <div style={{ fontSize: 16, fontWeight: 700, color: t.color ?? 'var(--color-text-primary)', marginTop: 2 }}>{t.value}</div>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}
                </div>

                {/* ── RIGHT — Start Card (sticky) ── */}
                <div className="quiz-detail-sidebar" style={{ flex: '0 0 320px', minWidth: 280, position: 'sticky', top: 88 }}>
                    <Card padding="lg" shadow="md">

                        {/* Status section */}
                        {isLoading ? (
                            <div style={{ textAlign: 'center', padding: '12px 0 16px' }}>
                                <Skeleton h={40} w={40} />
                                <Skeleton h={18} w="60%" mt={10} />
                                <Skeleton h={13} w="40%" mt={8} />
                            </div>
                        ) : statusSection}

                        {/* Divider */}
                        <div style={{ height: 1, background: 'var(--color-border)', margin: '4px 0 16px' }} />

                        {/* Attempts counter */}
                        {isLoading ? (
                            <Skeleton h={14} w="70%" />
                        ) : (
                            <div style={{ marginBottom: 16 }}>
                                <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginBottom: 6 }}>
                                    {quiz?.attemptsRemaining === 0
                                        ? `All ${quiz?.maxAttempts} attempts used`
                                        : <>Attempt {(quiz?.attemptsUsed ?? 0) + 1} of {quiz?.maxAttempts ? quiz.maxAttempts : '∞'}</>}
                                </div>
                                {(quiz?.maxAttempts ?? 0) > 0 && (
                                    <div style={{ width: '100%', height: 6, background: 'var(--color-border-soft)', borderRadius: 9999, overflow: 'hidden' }}>
                                        <div style={{
                                            width: `${Math.min(100, ((quiz?.attemptsUsed ?? 0) / quiz.maxAttempts) * 100)}%`,
                                            height: '100%',
                                            background: quiz?.attemptsRemaining === 0 ? 'var(--color-danger)' : 'var(--color-primary)',
                                            borderRadius: 9999, transition: 'width 0.5s ease',
                                        }} />
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Access code */}
                        {!isLoading && requiresAccessCode && (
                            <div style={{ marginBottom: 16 }}>
                                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)', marginBottom: 8 }}>
                                    🔒 Access Code Required
                                </div>
                                <Input
                                    name="accessCode"
                                    placeholder="Enter access code"
                                    value={accessCode}
                                    onChange={e => { setAccessCode(e.target.value); setAccessCodeError(''); }}
                                    error={accessCodeError || undefined}
                                    className="font-mono"
                                    aria-label="Access code"
                                />
                            </div>
                        )}

                        {/* Start button */}
                        {isLoading ? (
                            <Skeleton h={44} />
                        ) : (
                            <>
                                <Button
                                    variant="primary" size="lg" fullWidth
                                    disabled={!canStart}
                                    loading={starting}
                                    onClick={requestStart}
                                >
                                    {starting ? 'Starting…' : 'Start Quiz'}
                                </Button>
                                {!canStart && !starting && (
                                    <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 8, textAlign: 'center' }}>
                                        {status === 'UPCOMING' && "Quiz hasn't started yet"}
                                        {status === 'EXPIRED'  && "This quiz has expired"}
                                        {status === 'MAX_ATTEMPTS_REACHED' && "No attempts remaining"}
                                        {status === 'AVAILABLE' && requiresAccessCode && accessCode.trim().length === 0 && 'Enter access code to start'}
                                    </p>
                                )}
                            </>
                        )}

                    </Card>
                </div>
            </div>

            {/* ── Start confirmation ── */}
            <Modal
                isOpen={confirmOpen}
                onClose={() => { if (!starting) setConfirmOpen(false); }}
                title="Start this quiz?"
                size="sm"
                footer={(
                    <>
                        <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={starting}>Not yet</Button>
                        <Button variant="primary" loading={starting} onClick={handleStartQuiz}>Start anyway</Button>
                    </>
                )}
            >
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 14 }}>
                    <AlertTriangle size={22} style={{ color: 'var(--color-warning)', flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                    <p style={{ margin: 0, fontSize: 14, color: 'var(--color-text-primary)', lineHeight: 1.6 }}>
                        Once you start, <strong>{quiz?.title}</strong> can't be paused.
                    </p>
                </div>
                <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                    <li>
                        {quiz?.timeLimitSeconds
                            ? <>The timer starts now and runs for <strong>{formatDuration(quiz.timeLimitSeconds)}</strong>, even if you leave the page.</>
                            : 'There is no time limit, but the attempt stays open until you submit.'}
                    </li>
                    {quiz?.timeLimitSeconds ? <li>Your answers are submitted automatically when time runs out.</li> : null}
                    <li>The quiz opens in full screen. Stay on the quiz tab: leaving it 3 times submits your quiz.</li>
                    {quiz?.maxAttempts > 0 && (
                        <li>
                            This uses attempt <strong>{(quiz?.attemptsUsed ?? 0) + 1} of {quiz.maxAttempts}</strong>
                            {quiz.attemptsRemaining === 1 ? ' — your last one.' : '.'}
                        </li>
                    )}
                    <li>Switching tabs or windows during the quiz is recorded.</li>
                </ul>
            </Modal>
        </div>
    );
}