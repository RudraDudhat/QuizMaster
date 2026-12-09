import { useEffect } from 'react';
import { Link, useParams, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { getAttemptResult } from '../../../api/attempt.api';
import { getStudentLeaderboard } from '../../../api/leaderboard.api';
import StudySummary from '../../../components/ai/StudySummary';
import { autoSubmitText } from '../../../utils/autoSubmit';
import { exitFullscreen } from '../../../utils/fullscreen';
import { formatDuration, formatDateTime } from '../../../utils/formatters';
import Button from '../../../components/common/Button';
import PageHeader, { CARD } from '../../../components/layout/PageHeader';

const num = (v) => (v == null ? '—' : Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 }));
const OUTLINE_LINK = 'inline-flex h-11 items-center rounded-[10px] border border-[var(--color-border-muted)] bg-[var(--color-bg-card)] px-[18px] font-semibold text-[var(--color-text-primary)] no-underline hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)]';

function Tile({ label, value }) {
    return (
        <div className={`${CARD} p-4 flex flex-col gap-1`}>
            <span className="text-[13px] font-medium text-[var(--color-text-secondary)]">{label}</span>
            <span className="font-display text-[28px] font-semibold leading-tight">{value}</span>
        </div>
    );
}

function Row({ label, value, red, last }) {
    return (
        <div className={`flex justify-between gap-4 py-3 ${last ? '' : 'border-b border-[var(--color-border-soft)]'}`}>
            <dt className="text-[var(--color-text-secondary)]">{label}</dt>
            <dd className={`m-0 font-semibold ${red ? 'text-[var(--color-danger)]' : ''}`}>{value}</dd>
        </div>
    );
}

export default function AttemptResult() {
    const { attemptUuid } = useParams();
    const location = useLocation();
    const navigate = useNavigate();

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

    // Arriving from a quiz: leave full screen and start at the top.
    useEffect(() => { exitFullscreen(); window.scrollTo(0, 0); }, [attemptUuid]);

    if (isLoading && !result) {
        return (
            <div className="flex flex-col gap-6">
                <PageHeader title="Result" subtitle=" " />
                <div className={`${CARD} skeleton h-56`} />
                <div className={`${CARD} skeleton h-24`} />
            </div>
        );
    }
    if (isError && !result) {
        return (
            <div className="flex flex-col gap-6">
                <PageHeader title="Result" subtitle="This result could not be loaded." />
                <div><Button onClick={() => navigate('/student/history')}>Back to history</Button></div>
            </div>
        );
    }

    const pendingCount = result?.pendingReviewCount ?? 0;
    const pending = pendingCount > 0;
    const passed = !pending && result?.isPassed;
    const notice = autoSubmitText(autoReason, { tabSwitches: result?.tabSwitchCount });
    const deduction = Number(result?.negativeMarksDeducted ?? 0);
    const wrong = result?.wrongCount ?? 0;

    return (
        <div className="flex flex-col gap-6">
            <PageHeader title={result?.quizTitle ?? 'Result'}
                subtitle={`Attempt ${result?.attemptNumber ?? 1}${result?.submittedAt ? `, submitted ${formatDateTime(result.submittedAt)}` : ''}`}>
                <nav aria-label="Breadcrumb" className="text-[13px]">
                    <Link to="/student/history" className="font-semibold no-underline">History</Link>
                    <span className="mx-1.5 text-[var(--color-text-secondary)]" aria-hidden="true">/</span>
                    <span className="text-[var(--color-text-secondary)]">Result</span>
                </nav>
            </PageHeader>

            {notice && (
                <div role="status" className="flex items-start gap-3 rounded-xl border border-[var(--color-red-line)] bg-[var(--color-danger-soft)] px-[18px] py-3.5 text-[var(--color-red-text)]">
                    <AlertTriangle size={20} strokeWidth={1.8} className="mt-px flex-none" aria-hidden="true" />
                    <p>{notice}</p>
                </div>
            )}

            <div className="flex flex-wrap items-stretch gap-6">
                <section className={`${CARD} flex-[2_1_480px] min-w-0 p-7 flex flex-wrap items-center gap-8`}>
                    {pending ? (
                        <div className="flex flex-col gap-2.5">
                            <span className="self-start rounded-lg bg-[var(--color-warning-soft)] px-3.5 py-1.5 font-semibold text-[var(--color-amber-text)]">Awaiting grade</span>
                            <span className="font-display text-[34px] font-semibold leading-[1.1] tracking-[-0.02em]">
                                {pendingCount === 1 ? '1 essay is' : `${pendingCount} essays are`} still being marked
                            </span>
                            <p className="max-w-[520px] text-[15px] text-[var(--color-text-secondary)]">
                                Your score, pass or fail, and rank appear once your teacher has marked {pendingCount === 1 ? 'it' : 'them'}. We will notify you when everything is graded.
                            </p>
                        </div>
                    ) : (
                        <>
                            <div className="flex flex-col gap-2">
                                <span className="font-medium text-[var(--color-text-secondary)]">Your score</span>
                                <span className="font-display text-[72px] font-semibold leading-none tracking-[-0.03em]">{num(result?.percentage ?? 0)}%</span>
                                <span className={`self-start rounded-lg px-3.5 py-1.5 font-semibold ${passed
                                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                                    : 'bg-[var(--color-danger-soft)] text-[var(--color-red-text)]'}`}>{passed ? 'Passed' : 'Failed'}</span>
                            </div>
                            <dl className="m-0 flex flex-[1_1_260px] flex-col">
                                <Row label="Marks" value={`${num(result?.marksObtained)} of ${num(result?.totalMarksPossible)}`} />
                                <Row label="Pass marks" value={num(result?.passMarks)} last={result?.positiveMarks == null && deduction === 0} />
                                {result?.positiveMarks != null && <Row label="Earned from correct answers" value={num(result.positiveMarks)} last={deduction === 0} />}
                                {deduction > 0 && <Row label={`Deduction for ${wrong} wrong answer${wrong === 1 ? '' : 's'}`} value={`-${num(deduction)}`} red last />}
                            </dl>
                        </>
                    )}
                </section>
                {!pending && board?.you && (
                    <section className="flex flex-[1_1_280px] min-w-0 flex-col justify-center gap-2.5 rounded-xl bg-[var(--color-ink)] p-7 text-white">
                        <span className="font-medium text-[#C9D1DA]">Your rank</span>
                        <span className="font-display text-[40px] font-semibold leading-[1.1] tracking-[-0.02em]">You're #{board.you.rank} of {board.totalParticipants}</span>
                        <Link to={`/student/quizzes/${result.quizUuid}/leaderboard`} className="inline-flex min-h-[44px] items-center self-start font-semibold text-white hover:text-white">View leaderboard</Link>
                    </section>
                )}
            </div>

            {!pending && (
                <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))' }}>
                    <Tile label="Correct" value={result?.correctCount ?? 0} />
                    <Tile label="Wrong" value={wrong} />
                    <Tile label="Skipped" value={result?.skippedCount ?? 0} />
                    <Tile label="Time taken" value={result?.timeTakenSeconds != null ? formatDuration(result.timeTakenSeconds) : '—'} />
                </div>
            )}

            {!pending && result && (
                <StudySummary attemptUuid={attemptUuid} hasMisses={wrong + (result.skippedCount ?? 0) > 0}
                    reviewLink={<Link to={`/student/results/${attemptUuid}/review`} className={OUTLINE_LINK}>Review answers</Link>} />
            )}
            {pending && (
                <div><Link to="/student/quizzes" className={OUTLINE_LINK}>Back to quizzes</Link></div>
            )}
        </div>
    );
}
