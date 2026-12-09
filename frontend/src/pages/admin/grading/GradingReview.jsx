import { useState } from 'react';
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { AlertTriangle, MonitorX, Sparkles } from 'lucide-react';
import { getAttemptForGrading, gradeEssayAnswer } from '../../../api/grading.api';
import { suggestEssayGrade, aiErrorMessage } from '../../../api/ai.api';
import { autoSubmitText } from '../../../utils/autoSubmit';
import { formatDateTime, formatDuration } from '../../../utils/formatters';
import Button from '../../../components/common/Button';
import { CARD, CHIP, CHIP_TONE, FIELD } from '../../../components/layout/PageHeader';
import { friendlyError } from '../../../utils/errors';

const words = (text) => (text ? text.trim().split(/\s+/).filter(Boolean).length : 0);
const isEssayPending = (q) => q.questionType === 'ESSAY' && q.isCorrect == null && !q.isSkipped;

/** Outcome chip words and colours, shared by both views. */
function outcomeOf(q) {
    if (q.isSkipped) return ['Skipped', CHIP_TONE.grey];
    if (isEssayPending(q)) return ['To mark', CHIP_TONE.amber];
    if (q.questionType === 'ESSAY') return ['Graded', CHIP_TONE.mint];
    return q.isCorrect ? ['Correct', CHIP_TONE.mint] : ['Wrong', CHIP_TONE.red];
}

/** What the student answered and what was right, as short text for a table cell. */
function answerText(q) {
    const opts = [...(q.options ?? [])].sort((a, b) => (a.optionOrder ?? 0) - (b.optionOrder ?? 0));
    const picked = q.studentSelectedOptionUuids ?? [];
    const right = q.correctOptionUuids ?? [];
    const names = (ids) => opts.filter((o) => ids.includes(o.uuid)).map((o) => o.optionText).join(', ');
    switch (q.questionType) {
        case 'ESSAY':
            return { mine: q.textAnswer ? `Essay, ${words(q.textAnswer)} words` : '', correct: 'Marked by hand' };
        case 'SHORT_ANSWER':
        case 'FILL_IN_THE_BLANK':
            return { mine: q.textAnswer ?? '', correct: q.correctAnswerText ?? names(right) ?? '' };
        case 'ORDERING':
            return { mine: q.isSkipped ? '' : 'Order given', correct: `${opts.length} items in order` };
        case 'MATCH_THE_FOLLOWING':
            return { mine: q.isSkipped ? '' : 'Pairs given', correct: `${opts.filter((o) => o.matchPairKey).length} pairs` };
        default:
            return { mine: names(picked), correct: names(opts.filter((o) => o.isCorrect).map((o) => o.uuid).concat(right)) };
    }
}

/** The grading form for one essay: question, answer, AI suggestion, marks and feedback. */
function EssayCard({ attemptUuid, q, number, onGraded }) {
    const queryClient = useQueryClient();
    const [marks, setMarks] = useState(q.marksAwarded != null ? String(q.marksAwarded) : '');
    const [note, setNote] = useState('');
    const [ai, setAi] = useState(null);
    const [aiLoading, setAiLoading] = useState(false);
    const pending = isEssayPending(q);

    const askAi = async () => {
        setAiLoading(true);
        try {
            const res = await suggestEssayGrade({ questionText: q.questionText, maxMarks: Number(q.marks), guide: q.explanation || '', answer: q.textAnswer || '' });
            if (res?.data) setAi(res.data);
        } catch (err) {
            toast.error(aiErrorMessage(err));
        } finally {
            setAiLoading(false);
        }
    };

    const gradeMut = useMutation({
        mutationFn: (payload) => gradeEssayAnswer(attemptUuid, q.questionUuid, payload),
        onSuccess: (_res, vars) => {
            toast.success('Grade saved');
            queryClient.invalidateQueries({ queryKey: ['admin-grading-attempt', attemptUuid] });
            queryClient.invalidateQueries({ queryKey: ['admin-grading-pending'] });
            if (vars.next) onGraded?.();
        },
        onError: (err) => toast.error(friendlyError(err, 'The grade could not be saved. Try again.')),
    });

    const save = (next) => {
        const value = Number(marks);
        if (marks === '' || Number.isNaN(value) || value < 0) { toast.error('Enter the marks, 0 or more.'); return; }
        if (value > q.marks) { toast.error(`This question is out of ${q.marks} marks.`); return; }
        // A mark of at least half counts as a correct answer in results.
        gradeMut.mutate({ marksAwarded: value, isCorrect: value >= q.marks / 2, note: note.trim() || null, next });
    };

    return (
        <div className="flex flex-col gap-4">
            <section className={`${CARD} flex flex-col gap-3 p-6`}>
                <p className="text-[13px] text-[var(--color-text-secondary)]">Question {number} · {q.marks} marks</p>
                <h2 className="text-lg">{q.questionText}</h2>
                <div className="flex flex-col gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg-page)] p-4">
                    <span className="text-xs font-semibold text-[var(--color-text-secondary)]">Student's answer · {words(q.textAnswer)} words</span>
                    {q.textAnswer
                        ? <p className="whitespace-pre-wrap leading-[1.6]">{q.textAnswer}</p>
                        : <p className="text-[var(--color-text-secondary)]">The student left this question blank.</p>}
                </div>
            </section>

            <section className={`${CARD} flex flex-col gap-4 p-6`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-lg">Your grade{!pending && <span className={`${CHIP} ${CHIP_TONE.mint} ml-2 align-middle`}>Graded</span>}</h2>
                    <Button variant="outlinePrimary" icon={<Sparkles size={16} />} loading={aiLoading} disabled={!q.textAnswer} onClick={askAi}>
                        {aiLoading ? 'Reading the answer…' : 'Suggest a grade with AI'}
                    </Button>
                </div>

                {ai && (
                    <div className="flex flex-col gap-2 rounded-[10px] border border-[var(--color-mint-line)] bg-[var(--color-primary-soft)] p-4 text-[var(--color-primary-hover)]" role="status">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="font-semibold">AI suggestion: {ai.suggestedMarks} of {q.marks} marks</span>
                            <Button onClick={() => { setMarks(String(ai.suggestedMarks)); if (ai.note) setNote(ai.note); }}>Use {ai.suggestedMarks} marks</Button>
                        </div>
                        {ai.reasoning && <p className="whitespace-pre-wrap text-[var(--color-text-primary)]">{ai.reasoning}</p>}
                        <p className="text-[13px]">A suggestion only. The grade is yours to set.</p>
                    </div>
                )}

                <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor={`marks-${q.questionUuid}`} className="font-medium">Marks (out of {q.marks})</label>
                        <input id={`marks-${q.questionUuid}`} type="number" min={0} max={q.marks} step="0.5" value={marks}
                            onChange={(e) => setMarks(e.target.value)} className={`${FIELD} w-full`} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor={`note-${q.questionUuid}`} className="font-medium">Feedback for the student</label>
                        <textarea id={`note-${q.questionUuid}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)}
                            placeholder="Optional. The student sees this in their answer review."
                            className="w-full rounded-[10px] border border-[var(--color-border-muted)] bg-[var(--color-bg-card)] px-3.5 py-2.5" />
                    </div>
                </div>

                <div className="flex flex-wrap justify-end gap-3">
                    <Button variant="outline" disabled={gradeMut.isPending} onClick={() => save(false)}>Save grade</Button>
                    <Button loading={gradeMut.isPending} onClick={() => save(true)}>Save and mark next</Button>
                </div>
            </section>
        </div>
    );
}

export default function GradingReview() {
    const { attemptUuid } = useParams();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    // Opened from an attempts table (/admin/attempts/…) the page only shows
    // what the student answered. Grading lives under /admin/grading/….
    const readOnly = pathname.startsWith('/admin/attempts');
    const [essayIndex, setEssayIndex] = useState(0);
    const [openRow, setOpenRow] = useState(null);

    const { data: response, isLoading, isError } = useQuery({
        queryKey: ['admin-grading-attempt', attemptUuid],
        queryFn: () => getAttemptForGrading(attemptUuid),
        staleTime: 0,
    });

    const review = response?.data;
    const all = review?.questions ?? [];
    const numbered = all.map((q, i) => ({ q, n: i + 1 }));
    const essays = numbered.filter(({ q }) => q.questionType === 'ESSAY' && !q.isSkipped);
    const pendingCount = essays.filter(({ q }) => isEssayPending(q)).length;
    const backTo = readOnly ? null : '/admin/grading';
    const back = (
        backTo
            ? <Link to={backTo} className="inline-flex min-h-[28px] items-center self-start font-medium no-underline">Back to grading</Link>
            : <button type="button" onClick={() => navigate(-1)} className="qm-link inline-flex min-h-[28px] items-center self-start font-medium text-[var(--color-primary)]">Back</button>
    );

    if (isLoading) {
        return <div className="flex flex-col gap-6"><header className="flex flex-col gap-1">{back}<h1>Attempt</h1></header><div className="skeleton h-64 rounded-xl" /></div>;
    }
    if (isError || !review) {
        return (
            <div className="flex flex-col gap-6">
                <header className="flex flex-col gap-1">{back}<h1>Attempt</h1><p className="text-[var(--color-text-secondary)]">This attempt could not be loaded.</p></header>
            </div>
        );
    }

    const who = review.studentName || review.studentEmail || 'Student';
    const autoNote = autoSubmitText(review.autoSubmitReason, { admin: true, tabSwitches: review.tabSwitchCount });

    /* ── Marking view ── */
    if (!readOnly && essays.length > 0) {
        const current = essays[Math.min(essayIndex, essays.length - 1)];
        const rest = numbered.filter(({ q }) => q.questionUuid !== current.q.questionUuid);
        const next = () => {
            const later = essays.findIndex(({ q }, i) => i > essayIndex && isEssayPending(q));
            const any = essays.findIndex(({ q }, i) => i !== essayIndex && isEssayPending(q));
            if (later !== -1) setEssayIndex(later);
            else if (any !== -1) setEssayIndex(any);
            else navigate('/admin/grading');
        };
        return (
            <div className="flex flex-col gap-6">
                <header className="flex flex-col justify-center gap-1">
                    {back}
                    <h1>Mark essay</h1>
                    <p className="truncate text-[var(--color-text-secondary)]">
                        {who} · {review.quizTitle} · Question {current.n} of {all.length} · Essay {Math.min(essayIndex, essays.length - 1) + 1} of {essays.length}
                        {pendingCount > 0 ? ` · ${pendingCount} to mark` : ' · all marked'}
                    </p>
                </header>

                <div className="flex flex-wrap items-start gap-6">
                    <div className="min-w-0 flex-[999_1_520px]">
                        <EssayCard key={current.q.questionUuid} attemptUuid={attemptUuid} q={current.q} number={current.n} onGraded={next} />
                    </div>

                    <aside className={`${CARD} flex min-w-0 flex-[1_1_300px] flex-col p-[22px]`}>
                        <h2 className="text-base">Rest of this attempt</h2>
                        <p className="pb-2 text-[13px] text-[var(--color-text-secondary)]">
                            Read-only.{review.tabSwitchCount > 0 && ` Tab switches: ${review.tabSwitchCount}.`}{review.autoSubmitReason ? ' Auto-submitted.' : ''}
                        </p>
                        {rest.map(({ q, n }) => {
                            const [label, tone] = outcomeOf(q);
                            const a = answerText(q);
                            const isEssay = q.questionType === 'ESSAY' && !q.isSkipped;
                            const body = (
                                <>
                                    <span className="flex min-w-0 flex-col">
                                        <span className="truncate font-medium">{n}. {q.questionText}</span>
                                        <span className="truncate text-[13px] text-[var(--color-text-secondary)]">{q.isSkipped ? 'No answer' : isEssay ? a.mine : `Answered: ${a.mine || '—'}`}</span>
                                    </span>
                                    <span className={`${CHIP} ${tone} flex-none`}>{label}</span>
                                </>
                            );
                            return isEssay ? (
                                <button key={q.questionUuid} type="button" onClick={() => setEssayIndex(essays.findIndex((e) => e.q.questionUuid === q.questionUuid))}
                                    className="qm-row -mx-[22px] flex items-center justify-between gap-3 border-t border-[var(--color-border-soft)] px-[22px] py-2.5 text-left">{body}</button>
                            ) : (
                                <div key={q.questionUuid} className="flex items-center justify-between gap-3 border-t border-[var(--color-border-soft)] py-2.5">{body}</div>
                            );
                        })}
                        <Link to={`/admin/attempts/${attemptUuid}`} className="mt-2 inline-flex min-h-[44px] items-center border-t border-[var(--color-border-soft)] font-semibold no-underline">Open the full attempt</Link>
                    </aside>
                </div>
            </div>
        );
    }

    /* ── Read-only attempt view ── */
    const COLS = '44px minmax(0, 2fr) minmax(0, 1.3fr) minmax(0, 1.3fr) 110px 80px';
    const pct = review.percentage ?? (review.marksObtained != null && review.totalMarksPossible ? (review.marksObtained * 100) / review.totalMarksPossible : null);
    const stat = (label, value) => (
        <div className={`${CARD} flex flex-col gap-2 p-5`}>
            <span className="font-medium text-[var(--color-text-secondary)]">{label}</span>
            <span className="font-display text-[26px] font-semibold leading-none">{value}</span>
        </div>
    );
    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-col justify-center gap-1">
                {back}
                <h1 className="flex flex-wrap items-center gap-3">
                    <span className="truncate">{who}{review.attemptNumber ? `: attempt ${review.attemptNumber}` : ''}</span>
                    <span className={`${CHIP} ${CHIP_TONE.grey} font-sans`}>Read-only</span>
                </h1>
                <p className="truncate text-[var(--color-text-secondary)]">
                    {review.quizTitle}{review.submittedAt ? ` · submitted ${formatDateTime(review.submittedAt)}` : ''}
                </p>
            </header>

            {(autoNote || review.tabSwitchCount > 0 || pendingCount > 0) && (
                <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))' }}>
                    {autoNote && (
                        <div role="status" className="flex items-start gap-3 rounded-xl border border-[var(--color-red-line)] bg-[var(--color-danger-soft)] px-4 py-3.5 text-[var(--color-red-text)]">
                            <AlertTriangle size={20} className="mt-0.5 flex-none" aria-hidden="true" />
                            <p><strong className="font-semibold">Auto-submitted.</strong> {autoNote}</p>
                        </div>
                    )}
                    {review.tabSwitchCount > 0 && (
                        <div role="status" className="flex items-start gap-3 rounded-xl border border-[var(--color-amber-line)] bg-[var(--color-warning-soft)] px-4 py-3.5 text-[var(--color-amber-text)]">
                            <MonitorX size={20} className="mt-0.5 flex-none" aria-hidden="true" />
                            <p><strong className="font-semibold">{review.tabSwitchCount} tab switch{review.tabSwitchCount === 1 ? '' : 'es'}.</strong> The student left the quiz tab during this attempt.</p>
                        </div>
                    )}
                    {pendingCount > 0 && (
                        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-amber-line)] bg-[var(--color-warning-soft)] px-4 py-3 text-[var(--color-amber-text)]">
                            <p><strong className="font-semibold">{pendingCount} essay{pendingCount === 1 ? '' : 's'} to mark.</strong> The result is not final yet.</p>
                            <Button variant="outline" onClick={() => navigate(`/admin/grading/${attemptUuid}`)}>Mark now</Button>
                        </div>
                    )}
                </div>
            )}

            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))' }}>
                {stat('Score', pct != null ? `${Math.round(pct)}%` : '—')}
                {stat('Marks', review.marksObtained != null ? `${review.marksObtained} of ${review.totalMarksPossible ?? '—'}` : '—')}
                {stat('Result', pendingCount > 0 ? 'Awaiting grade' : review.isPassed == null ? '—' : review.isPassed ? 'Passed' : 'Failed')}
                {stat('Time taken', review.timeTakenSeconds != null ? formatDuration(review.timeTakenSeconds) : '—')}
            </div>

            <section className={`${CARD} overflow-hidden`}>
                <h2 className="px-5 pb-3 pt-5 text-lg">Answers</h2>
                {all.length === 0 ? <p className="border-t border-[var(--color-border)] px-5 py-4 text-[var(--color-text-secondary)]">This attempt has no answers.</p> : (
                    <div className="overflow-x-auto">
                        <div className="min-w-[820px]" role="table" aria-label="Answers">
                            <div role="row" className="grid items-center gap-4 border-y border-[var(--color-border)] px-5 py-3 text-xs font-semibold text-[var(--color-text-secondary)]" style={{ gridTemplateColumns: COLS }}>
                                <span>No.</span><span>Question</span><span>Student's answer</span><span>Correct answer</span><span>Outcome</span><span className="text-right">Marks</span>
                            </div>
                            {numbered.map(({ q, n }) => {
                                const [label, tone] = outcomeOf(q);
                                const a = answerText(q);
                                const good = !q.isSkipped && (q.isCorrect || (q.questionType === 'ESSAY' && q.isCorrect == null));
                                const isEssay = q.questionType === 'ESSAY' && !!q.textAnswer;
                                const m = q.marksAwarded;
                                return (
                                    <div key={q.questionUuid} className="border-b border-[var(--color-border-soft)] last:border-b-0">
                                        <div role="row" className="grid min-h-[56px] items-center gap-4 px-5 py-2.5" style={{ gridTemplateColumns: COLS }}>
                                            <span className="text-[var(--color-text-secondary)]">{n}</span>
                                            <span>{q.questionText}</span>
                                            {q.isSkipped || !a.mine ? <span className="text-[var(--color-text-secondary)]">No answer</span> : isEssay ? (
                                                <button type="button" aria-expanded={openRow === q.questionUuid} onClick={() => setOpenRow((c) => (c === q.questionUuid ? null : q.questionUuid))}
                                                    className="qm-link text-left font-medium text-[var(--color-primary)]">{a.mine}</button>
                                            ) : <span className={`font-medium ${good ? 'text-[var(--color-primary)]' : 'text-[var(--color-danger)]'}`}>{a.mine}</span>}
                                            <span className="text-[var(--color-slate)]">{a.correct || '—'}</span>
                                            <span><span className={`${CHIP} ${tone}`}>{label}</span></span>
                                            <span className="text-right font-semibold">
                                                {isEssayPending(q) ? '—' : q.questionType === 'ESSAY' ? `${m ?? 0} of ${q.marks}` : m > 0 ? `+${m}` : m ?? 0}
                                            </span>
                                        </div>
                                        {openRow === q.questionUuid && (
                                            <p className="mx-5 mb-4 whitespace-pre-wrap rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg-page)] p-4 leading-[1.6]">{q.textAnswer}</p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
