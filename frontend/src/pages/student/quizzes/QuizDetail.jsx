import { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { enterFullscreen, exitFullscreen } from '../../../utils/fullscreen';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { BarChart3 } from 'lucide-react';
import { getQuizDetail, startAttempt } from '../../../api/attempt.api';
import { formatDuration, formatDate, formatDateTime } from '../../../utils/formatters';
import Button from '../../../components/common/Button';
import { friendlyError } from '../../../utils/errors';
import { TAB_SWITCH_LIMIT } from '../../../utils/autoSubmit';
import PageHeader, { CARD, FIELD } from '../../../components/layout/PageHeader';

const levelName = (l) => (l ? l.charAt(0) + l.slice(1).toLowerCase() : null);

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

    if (isError) {
        return (
            <div className="flex flex-col gap-5">
                <PageHeader title="Quiz not available" subtitle="This quiz doesn't exist, or it isn't open to you." />
                <div><Button onClick={() => navigate('/student/quizzes')}>Back to quizzes</Button></div>
            </div>
        );
    }

    const status = quiz?.quizStatus;
    const blocked = ['UPCOMING', 'EXPIRED', 'MAX_ATTEMPTS_REACHED'].includes(status);
    const canStart = !!quiz && !blocked && !starting;
    const used = quiz?.attemptsUsed ?? 0;
    const timer = quiz?.timeLimitSeconds ? formatDuration(quiz.timeLimitSeconds) : null;

    const facts = [
        ['Questions', quiz?.questionCount ?? '—'],
        ['Time limit', timer ?? 'None'],
        ['Total marks', quiz?.totalMarks ?? '—'],
        ['Pass marks', quiz?.passMarks ?? '—'],
        ['Attempts', quiz?.maxAttempts > 0 ? `${used} of ${quiz.maxAttempts} used` : 'Unlimited'],
        ['Closes', quiz?.expiresAt ? formatDate(quiz.expiresAt) : 'No end date'],
    ];
    const rules = [
        ['Fullscreen.', 'The quiz opens in fullscreen and returns to it after a click or key press.'],
        [`Maximum of ${TAB_SWITCH_LIMIT} tab switches.`, `You get a warning each time. On switch ${TAB_SWITCH_LIMIT} the quiz submits itself and is flagged.`],
        ['Timed questions lock.', 'Some questions have their own limit. When it runs out the question locks, even if you come back to it.'],
        ['Answers save automatically.', 'You can flag questions and come back before you submit.'],
    ];
    if (Number(quiz?.negativeMarkingFactor) > 0) rules.push(['Wrong answers cost marks.', 'A wrong answer takes marks off, so skip a question if you are unsure.']);

    const ready = status === 'UPCOMING'
        ? { h: 'Not open yet', p: `Opens ${formatDateTime(quiz?.startsAt)}.${withinCountdown && countdown ? ` Starting in ${countdown}.` : ''}` }
        : status === 'EXPIRED' ? { h: 'This quiz has closed', p: `It closed on ${formatDate(quiz?.expiresAt)}.` }
            : status === 'MAX_ATTEMPTS_REACHED' ? { h: 'No attempts left', p: `You have used all ${quiz?.maxAttempts} attempts.` }
                : {
                    h: 'Ready to start?',
                    p: `This will be attempt ${used + 1}${quiz?.maxAttempts > 0 ? ` of ${quiz.maxAttempts}` : ''}. ${timer ? `The ${timer} timer starts as soon as you begin.` : 'There is no time limit.'}`,
                };

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title={isLoading ? 'Quiz' : quiz?.title}
                subtitle={[quiz?.categoryName, levelName(quiz?.difficulty), levelName(quiz?.quizType)].filter(Boolean).join(' · ') || ' '}>
                <nav aria-label="Breadcrumb" className="text-[13px]">
                    <Link to="/student/quizzes" className="font-semibold no-underline">Quizzes</Link>
                    <span className="mx-1.5 text-[var(--color-text-secondary)]" aria-hidden="true">/</span>
                    <span className="text-[var(--color-text-secondary)]">Quiz</span>
                </nav>
            </PageHeader>

            <div className="flex flex-wrap items-start gap-5">
                <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-5">
                    <section className={`${CARD} p-5 flex flex-col gap-4`}>
                        {isLoading ? <div className="skeleton h-10 rounded-md" /> : quiz?.description && <p className="text-[15px]">{quiz.description}</p>}
                        <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(96px, 100%), 1fr))' }}>
                            {facts.map(([label, value]) => (
                                <div key={label} className="rounded-[10px] bg-[var(--color-bg-muted)] px-3 py-2.5 flex flex-col gap-0.5">
                                    <span className="text-[13px] font-medium text-[var(--color-text-secondary)]">{label}</span>
                                    <span className="font-display text-lg font-semibold whitespace-nowrap">{value}</span>
                                </div>
                            ))}
                        </div>
                    </section>
                    <section className={`${CARD} p-5 flex flex-col gap-3`}>
                        <h2 className="text-lg">Rules for this quiz</h2>
                        <ul className="m-0 grid list-none gap-x-5 gap-y-2 p-0 lg:grid-cols-2">
                            {rules.map(([strong, rest], i) => (
                                <li key={strong} className="flex gap-3">
                                    <span aria-hidden="true" className="grid h-6 w-6 text-[13px] flex-none place-items-center rounded-lg bg-[var(--color-primary-soft)] font-semibold text-[var(--color-primary)]">{i + 1}</span>
                                    <span><strong className="font-semibold">{strong}</strong> {rest}</span>
                                </li>
                            ))}
                        </ul>
                    </section>
                </div>

                <aside className={`${CARD} flex min-w-0 flex-[1_1_320px] flex-col gap-4 p-5`}>
                    <div className="flex flex-col gap-1">
                        <h2 className="text-lg">{ready.h}</h2>
                        <p className="text-[var(--color-text-secondary)]">{ready.p}</p>
                    </div>
                    {requiresAccessCode && !blocked && (
                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="code" className="font-medium">Access code</label>
                            <input id="code" type="text" value={accessCode} autoComplete="off"
                                onChange={(e) => { setAccessCode(e.target.value); setAccessCodeError(''); }}
                                onKeyDown={(e) => { if (e.key === 'Enter' && canStart) handleStartQuiz(); }}
                                placeholder="Enter the code from your teacher" aria-invalid={accessCodeError ? true : undefined}
                                className={`${FIELD} !h-[46px] w-full`} />
                            <p className={`text-[13px] ${accessCodeError ? 'font-medium text-[var(--color-danger)]' : 'text-[var(--color-text-secondary)]'}`} role={accessCodeError ? 'alert' : undefined}>
                                {accessCodeError || 'This quiz needs a code before it opens.'}
                            </p>
                        </div>
                    )}
                    <Button size="lg" fullWidth loading={starting} disabled={!canStart} onClick={handleStartQuiz}>
                        {starting ? 'Starting…' : 'Start quiz'}
                    </Button>
                    {quiz?.showLeaderboard && (
                        <Link to={`/student/quizzes/${quizUuid}/leaderboard`}
                            className="flex h-12 items-center justify-center gap-2 rounded-[10px] border border-[var(--color-border-muted)] bg-[var(--color-bg-card)] font-semibold text-[var(--color-text-primary)] no-underline hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)]">
                            <BarChart3 size={18} strokeWidth={1.8} aria-hidden="true" /> Leaderboard
                        </Link>
                    )}
                    {quiz?.studentBestPercentage != null && used > 0 && (
                        <p className="border-t border-[var(--color-border-soft)] pt-3.5 text-[13px] text-[var(--color-text-secondary)]">
                            Your best so far: {Math.round(quiz.studentBestPercentage)}%{quiz.isPassed ? ', passed' : ''}.
                        </p>
                    )}
                </aside>
            </div>
        </div>
    );
}
