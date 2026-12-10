import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Maximize2 } from 'lucide-react';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import PageHeader, { CARD } from '../../../components/layout/PageHeader';
import { getPracticeQuiz, savePracticeScore, reportPracticeQuestion, aiErrorMessage } from '../../../api/ai.api';

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
const KEYS = 'ABCDEFGH';

/**
 * A private practice quiz. Move freely with Previous and Next; answers are
 * checked together at the end. Focus mode fills the screen like a real quiz,
 * without a timer or tab tracking: this is study, not an exam.
 */
export default function PracticeTake() {
    const { uuid } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { data, isLoading, isError, error } = useQuery({ queryKey: ['practice-quiz', uuid], queryFn: () => getPracticeQuiz(uuid), retry: false });
    const quiz = data?.data;
    const questions = useMemo(() => quiz?.questions ?? [], [quiz]);

    const [index, setIndex] = useState(0);
    const [answers, setAnswers] = useState({}); // question index -> chosen option indexes
    const [flags, setFlags] = useState({}); // question index -> flagged for review
    const [done, setDone] = useState(false);
    const [confirmFinish, setConfirmFinish] = useState(false);
    const [focus, setFocus] = useState(false);
    const [report, setReport] = useState(null);
    useEffect(() => { window.scrollTo(0, 0); }, [uuid]);

    /* ── Focus mode: full screen while it is on; leaving full screen ends it ── */
    const leaveFocus = useCallback(() => {
        setFocus(false);
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    }, []);
    const enterFocus = () => {
        setFocus(true);
        document.documentElement.requestFullscreen?.().catch(() => {});
    };
    useEffect(() => {
        const onChange = () => { if (!document.fullscreenElement) setFocus(false); };
        document.addEventListener('fullscreenchange', onChange);
        return () => document.removeEventListener('fullscreenchange', onChange);
    }, []);
    useEffect(() => () => { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); }, []);

    const sendReport = async () => {
        try {
            await reportPracticeQuestion(uuid, report.index, report.reason);
            toast.success('Thanks, the problem was reported.');
            setReport(null);
        } catch (err) {
            toast.error(aiErrorMessage(err, 'The report could not be sent.'));
        }
    };

    if (isLoading) return <div className="flex flex-col gap-5"><PageHeader title="Practice" /><div className="skeleton h-64 rounded-xl" /></div>;
    if (isError || !quiz || questions.length === 0) {
        return (
            <div className="flex flex-col gap-5">
                <PageHeader title="Practice" subtitle={aiErrorMessage(error, 'This practice quiz could not be found.')} />
                <div><Button variant="outline" onClick={() => navigate('/student/practice')}>Back to practice</Button></div>
            </div>
        );
    }

    const answered = (i) => (answers[i] ?? []).length > 0;
    const isRight = (i) => answered(i) && sameSet(answers[i], questions[i].correct ?? []);
    const answeredCount = questions.filter((_, i) => answered(i)).length;
    const right = questions.filter((_, i) => isRight(i)).length;
    const skipped = questions.length - answeredCount;
    const wrong = answeredCount - right;
    const pct = Math.round((right * 100) / questions.length);

    const q = questions[index];
    const multi = q.type === 'MULTI';
    const mine = answers[index] ?? [];
    const last = index === questions.length - 1;

    const choose = (oi) => setAnswers((cur) => {
        const now = cur[index] ?? [];
        return { ...cur, [index]: multi ? (now.includes(oi) ? now.filter((x) => x !== oi) : [...now, oi]) : [oi] };
    });
    const finish = async () => {
        setConfirmFinish(false);
        leaveFocus();
        setDone(true);
        window.scrollTo(0, 0);
        try {
            await savePracticeScore(uuid, right, questions.length);
            queryClient.invalidateQueries({ queryKey: ['practice-quizzes'] });
        } catch { /* saving the score is a convenience */ }
    };
    const askFinish = () => (skipped > 0 || flaggedCount > 0 ? setConfirmFinish(true) : finish());
    const retry = () => { setAnswers({}); setFlags({}); setIndex(0); setDone(false); };
    const flaggedCount = Object.values(flags).filter(Boolean).length;
    const clearAnswer = () => setAnswers((cur) => { const next = { ...cur }; delete next[index]; return next; });
    const optText = (qq, list) => list.map((i) => `${KEYS[i]}. ${qq.options[i]}`).join(', ');

    const header = (
        <header className="flex flex-col justify-center gap-0.5">
            <Link to="/student/practice" className="inline-flex min-h-[24px] items-center self-start font-medium no-underline">Back to practice</Link>
            <h1 className="truncate">{quiz.title}</h1>
            <p className="text-[var(--color-text-secondary)]">Practice quiz · does not count toward your scores</p>
        </header>
    );

    /* ── Results ── */
    if (done) {
        return (
            <div className="flex flex-col gap-5">
                {header}
                <section className={`${CARD} flex flex-wrap items-center justify-between gap-4 p-6`}>
                    <div className="flex items-center gap-5">
                        <span className="font-display text-[44px] font-semibold leading-none">{pct}%</span>
                        <div className="flex flex-col gap-0.5">
                            <span className="font-semibold">{right} correct, {wrong} wrong{skipped ? `, ${skipped} skipped` : ''}</span>
                            <span className="text-[var(--color-text-secondary)]">
                                {quiz.bestScore != null && pct < quiz.bestScore ? `Your best is ${quiz.bestScore}%.` : 'This is your best score so far.'}
                            </span>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <Button onClick={retry}>Retry this quiz</Button>
                        <Button variant="outline" onClick={() => navigate('/student/practice')}>Back to practice</Button>
                    </div>
                </section>

                <section className={`${CARD} overflow-hidden`}>
                    <h2 className="px-6 pb-3 pt-5 text-lg">Your answers</h2>
                    {questions.map((qq, i) => {
                        const ok = isRight(i);
                        const tone = !answered(i) ? 'text-[var(--color-text-secondary)]' : ok ? 'text-[var(--color-primary)]' : 'text-[var(--color-danger)]';
                        return (
                            <div key={i} className="grid grid-cols-[28px_1fr] gap-x-3 gap-y-1 border-t border-[var(--color-border-soft)] px-6 py-3.5">
                                <span className="font-semibold text-[var(--color-text-secondary)]">{i + 1}</span>
                                <div className="flex min-w-0 flex-col gap-1">
                                    <p className="font-semibold">{qq.question}</p>
                                    <p className={tone}>
                                        <span className="font-medium">Your answer: </span>
                                        {answered(i) ? optText(qq, answers[i]) : 'Skipped'}{answered(i) && (ok ? ' (correct)' : ' (wrong)')}
                                    </p>
                                    {!ok && <p className="text-[var(--color-primary-hover)]"><span className="font-medium">Correct answer: </span>{optText(qq, qq.correct ?? [])}</p>}
                                    {qq.explanation && <p className="text-[13px] text-[var(--color-slate)]">{qq.explanation}</p>}
                                    <button type="button" className="qm-link self-start text-[13px] text-[var(--color-text-secondary)]"
                                        onClick={() => setReport({ index: i, reason: '' })}>Report a problem with this question</button>
                                </div>
                            </div>
                        );
                    })}
                </section>
                {reportModal()}
            </div>
        );
    }

    /* ── Question card and round panel, shared by both views ── */
    const questionCard = (
        <section className={`${CARD} flex min-w-0 flex-[999_1_520px] flex-col gap-4 p-6`}>
            <div className="flex items-center gap-2.5">
                <span className="font-display text-lg font-semibold">Question {index + 1} of {questions.length}</span>
                <span className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--color-slate)]">{multi ? 'Multiple choice' : 'Single choice'}</span>
            </div>
            <p className="text-xl font-medium leading-[1.4]">{q.question}</p>
            {multi && <p className="-mt-2 text-[var(--color-text-secondary)]">Choose every answer that applies.</p>}

            <div className="flex flex-col gap-2" role={multi ? 'group' : 'radiogroup'} aria-label="Answers">
                {q.options.map((opt, oi) => {
                    const selected = mine.includes(oi);
                    return (
                        <button key={oi} type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={selected} onClick={() => choose(oi)}
                            className={`flex min-h-[52px] items-center gap-3.5 rounded-[10px] px-4 py-2 text-left text-base hover:border-[var(--color-primary)] ${selected ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]' : 'border-[var(--color-border)] bg-[var(--color-bg-card)]'}`}
                            style={{ borderWidth: 2, borderStyle: 'solid' }}>
                            <span aria-hidden="true" className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-[13px] font-semibold ${selected ? 'bg-[var(--color-primary)] text-white' : 'bg-[var(--color-bg-subtle)] text-[var(--color-slate)]'}`}>{KEYS[oi]}</span>
                            <span>{opt}</span>
                        </button>
                    );
                })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--color-border-soft)] pt-4">
                <button type="button" aria-pressed={!!flags[index]} onClick={() => setFlags((f) => ({ ...f, [index]: !f[index] }))}
                    className={`h-11 rounded-[10px] border px-4 font-semibold ${flags[index]
                        ? 'border-[#D9A441] bg-[var(--color-warning-soft)] text-[var(--color-amber-text)]'
                        : 'border-[var(--color-border-muted)] bg-[var(--color-bg-card)] hover:bg-[var(--color-bg-muted)]'}`}>
                    {flags[index] ? 'Flagged' : 'Flag for review'}
                </button>
                <Button variant="ghost" disabled={!answered(index)} onClick={clearAnswer}>Clear answer</Button>
            </div>
        </section>
    );

    const roundPanel = (
        <aside className={`${CARD} flex min-w-0 flex-[1_1_260px] flex-col gap-4 p-5`}>
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-base">Questions</h2>
                {!focus && <Button variant="outline" size="sm" icon={<Maximize2 size={14} />} onClick={enterFocus}>Focus mode</Button>}
            </div>
            <div className="grid grid-cols-5 gap-2">
                {questions.map((_, i) => (
                    <button key={i} type="button" onClick={() => setIndex(i)} aria-current={i === index ? 'true' : undefined}
                        aria-label={`Question ${i + 1}, ${answered(i) ? 'answered' : 'not answered'}${flags[i] ? ', flagged' : ''}`}
                        className={`h-10 rounded-[10px] font-semibold ${i === index ? 'border-2 border-[var(--color-ink)] bg-white' : flags[i] ? 'border border-[#D9A441] bg-[var(--color-warning-soft)] text-[var(--color-amber-text)]' : answered(i) ? 'border border-[var(--color-primary)] bg-[var(--color-primary)] text-white' : 'border border-[var(--color-border-muted)] bg-white hover:bg-[var(--color-bg-muted)]'}`}>
                        {i + 1}
                    </button>
                ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous</Button>
                <Button variant="dark" disabled={last} onClick={() => setIndex(index + 1)}>Next</Button>
            </div>
            <p className="text-[var(--color-text-secondary)]">{answeredCount} of {questions.length} answered{flaggedCount ? ` · ${flaggedCount} flagged` : ''}</p>
            <Button variant={last ? 'primary' : 'outline'} className="w-full" onClick={askFinish}>Finish and see results</Button>
        </aside>
    );

    function reportModal() {
        return (
            <Modal isOpen={!!report} onClose={() => setReport(null)} title="Report a problem" size="sm"
                footer={<>
                    <Button variant="ghost" onClick={() => setReport(null)}>Cancel</Button>
                    <Button onClick={sendReport}>Send report</Button>
                </>}>
                <label htmlFor="pq-report" className="mb-1.5 block font-medium">What is wrong with question {report ? report.index + 1 : ''}?</label>
                <textarea id="pq-report" rows={3} maxLength={1000} value={report?.reason ?? ''}
                    onChange={(e) => setReport((r) => ({ ...r, reason: e.target.value }))}
                    placeholder="For example: the marked answer is wrong, or two options are both correct"
                    className="w-full rounded-[10px] border border-[var(--color-border-muted)] px-3 py-2" />
            </Modal>
        );
    }

    const finishModal = (
        <Modal isOpen={confirmFinish} onClose={() => setConfirmFinish(false)} title="Finish this round?" size="sm"
            footer={<>
                <Button variant="outline" onClick={() => setConfirmFinish(false)}>Keep going</Button>
                <Button onClick={finish}>Finish</Button>
            </>}>
            <p>
                {skipped > 0 && <>{skipped} question{skipped === 1 ? ' is' : 's are'} not answered and count as wrong. </>}
                {flaggedCount > 0 && <>{flaggedCount} question{flaggedCount === 1 ? ' is' : 's are'} flagged for review.</>}
            </p>
        </Modal>
    );

    if (focus) {
        // Portalled to <body>: the page wrapper is animated with a transform,
        // which would otherwise shrink a fixed overlay to the content column.
        return createPortal(
            <div className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-[var(--color-bg-page)]">
                <header className="sticky top-0 z-10 border-b border-[var(--color-border)] bg-[var(--color-bg-card)]">
                    <div className="mx-auto flex w-full max-w-[1200px] items-center justify-between gap-3 px-4 py-3 md:px-8">
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <h1 className="truncate text-lg">{quiz.title}</h1>
                            <p className="text-[13px] text-[var(--color-text-secondary)]">Practice · question {index + 1} of {questions.length} · {answeredCount} answered</p>
                        </div>
                        <div className="flex flex-none gap-3">
                            <Button variant="outline" onClick={leaveFocus}>Exit focus</Button>
                            <Button onClick={askFinish}>Finish</Button>
                        </div>
                    </div>
                </header>
                <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-wrap items-start gap-6 px-4 pb-8 pt-6 md:px-8">
                    {questionCard}
                    {roundPanel}
                </div>
                {finishModal}
            </div>,
            document.body,
        );
    }

    return (
        <div className="flex flex-col gap-5">
            {header}
            <div className="flex flex-wrap items-start gap-6">
                {questionCard}
                {roundPanel}
            </div>
            {finishModal}
            {reportModal()}
        </div>
    );
}
