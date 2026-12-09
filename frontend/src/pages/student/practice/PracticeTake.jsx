import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import PageHeader, { CARD } from '../../../components/layout/PageHeader';
import { AI_ACCURACY_NOTE } from '../../../components/ai/AiBits';
import { getPracticeQuiz, savePracticeScore, reportPracticeQuestion, aiErrorMessage } from '../../../api/ai.api';

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
const KEYS = 'ABCDEFGH';

/**
 * A private practice quiz, one question at a time. Each answer is checked as
 * soon as it is chosen. No timer and no tab tracking: this is study, not an exam.
 */
export default function PracticeTake() {
    const { uuid } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { data, isLoading, isError, error } = useQuery({ queryKey: ['practice-quiz', uuid], queryFn: () => getPracticeQuiz(uuid), retry: false });
    const quiz = data?.data;
    const questions = useMemo(() => quiz?.questions ?? [], [quiz]);

    const [index, setIndex] = useState(0);
    const [answers, setAnswers] = useState({});   // question index -> chosen option indexes
    const [checkedAt, setCheckedAt] = useState({}); // question index -> true once checked
    const [done, setDone] = useState(false);
    const [report, setReport] = useState(null);
    useEffect(() => { window.scrollTo(0, 0); }, [uuid]);

    const outcome = (i) => (checkedAt[i] ? (sameSet(answers[i] ?? [], questions[i].correct ?? []) ? 'right' : 'wrong') : null);
    const right = questions.filter((_, i) => outcome(i) === 'right').length;
    const wrong = questions.filter((_, i) => outcome(i) === 'wrong').length;
    const left = questions.length - right - wrong;

    const sendReport = async () => {
        try {
            await reportPracticeQuestion(uuid, report.index, report.reason);
            toast.success('Thanks, the problem was reported.');
            setReport(null);
        } catch (err) {
            toast.error(aiErrorMessage(err, 'The report could not be sent.'));
        }
    };

    if (isLoading) return <div className="flex flex-col gap-6"><PageHeader title="Practice" /><div className="skeleton h-64 rounded-xl" /></div>;
    if (isError || !quiz || questions.length === 0) {
        return (
            <div className="flex flex-col gap-6">
                <PageHeader title="Practice" subtitle={aiErrorMessage(error, 'This practice quiz could not be found.')} />
                <div><Button variant="outline" onClick={() => navigate('/student/practice')}>Back to practice</Button></div>
            </div>
        );
    }

    const q = questions[index];
    const multi = q.type === 'MULTI';
    const mine = answers[index] ?? [];
    const checked = !!checkedAt[index];
    const isRight = outcome(index) === 'right';
    const last = index === questions.length - 1;

    const choose = (oi) => {
        if (checked) return;
        if (multi) {
            setAnswers((cur) => ({ ...cur, [index]: mine.includes(oi) ? mine.filter((x) => x !== oi) : [...mine, oi] }));
        } else {
            setAnswers((cur) => ({ ...cur, [index]: [oi] }));
            setCheckedAt((cur) => ({ ...cur, [index]: true }));
        }
    };
    const finish = async () => {
        setDone(true);
        try {
            await savePracticeScore(uuid, right, questions.length);
            queryClient.invalidateQueries({ queryKey: ['practice-quizzes'] });
        } catch { /* saving the score is a convenience */ }
    };
    const retry = () => { setAnswers({}); setCheckedAt({}); setIndex(0); setDone(false); };
    const pct = Math.round((right * 100) / questions.length);

    const header = (
        <header className="flex flex-col justify-center gap-1">
            <Link to="/student/practice" className="inline-flex min-h-[28px] items-center self-start font-medium no-underline">Back to practice</Link>
            <h1 className="truncate">{quiz.title}</h1>
            <p className="text-[var(--color-text-secondary)]">Practice quiz · does not count toward your scores</p>
        </header>
    );

    if (done) {
        return (
            <div className="flex flex-col gap-6">
                {header}
                <section className={`${CARD} flex max-w-[640px] flex-col gap-4 p-7`}>
                    <h2 className="text-lg">Round finished</h2>
                    <p className="font-display text-[44px] font-semibold leading-none">{pct}%</p>
                    <p>{right} correct, {wrong} wrong out of {questions.length}.</p>
                    <div className="flex flex-wrap gap-3 border-t border-[var(--color-border-soft)] pt-[18px]">
                        <Button onClick={retry}>Retry this quiz</Button>
                        <Button variant="outline" onClick={() => navigate('/student/practice')}>Back to practice</Button>
                    </div>
                </section>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6">
            {header}

            <div className="flex flex-wrap items-start gap-6">
                <section className={`${CARD} flex min-w-0 flex-[999_1_520px] flex-col gap-5 p-7`}>
                    <div className="flex items-center gap-2.5">
                        <span className="font-display text-lg font-semibold">Question {index + 1} of {questions.length}</span>
                        <span className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--color-slate)]">{multi ? 'Multiple choice' : 'Single choice'}</span>
                    </div>
                    <p className="text-xl font-medium leading-[1.4]">{q.question}</p>
                    {multi && !checked && <p className="-mt-2 text-[var(--color-text-secondary)]">Choose every answer that applies, then check.</p>}

                    <div className="flex flex-col gap-2.5" role={multi ? 'group' : 'radiogroup'} aria-label="Answers">
                        {q.options.map((opt, oi) => {
                            const selected = mine.includes(oi);
                            const correct = (q.correct ?? []).includes(oi);
                            let box = 'border-[var(--color-border)] bg-[var(--color-bg-card)]';
                            let badge = 'bg-[var(--color-bg-subtle)] text-[var(--color-slate)]';
                            let tag = '';
                            if (checked && correct) { box = 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-hover)]'; badge = 'bg-[var(--color-primary)] text-white'; tag = 'Correct answer'; }
                            else if (checked && selected) { box = 'border-[var(--color-danger)] bg-[var(--color-danger-soft)] text-[var(--color-red-text)]'; badge = 'bg-[var(--color-danger)] text-white'; tag = 'Your answer'; }
                            else if (selected) { box = 'border-[var(--color-primary)] bg-[var(--color-primary-light)]'; badge = 'bg-[var(--color-primary)] text-white'; }
                            return (
                                <button key={oi} type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={selected} aria-disabled={checked}
                                    onClick={() => choose(oi)}
                                    className={`flex min-h-[56px] items-center justify-between gap-3.5 rounded-[10px] px-4 py-2.5 text-left text-base ${box} ${checked ? 'cursor-default' : 'hover:border-[var(--color-primary)]'}`}
                                    style={{ borderWidth: 2, borderStyle: 'solid' }}>
                                    <span className="flex items-center gap-3.5">
                                        <span aria-hidden="true" className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-[13px] font-semibold ${badge}`}>{KEYS[oi]}</span>
                                        <span>{opt}</span>
                                    </span>
                                    {tag && <span className="whitespace-nowrap text-[13px] font-semibold">{tag}</span>}
                                </button>
                            );
                        })}
                    </div>

                    {checked && (
                        <div className="flex flex-col gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg-page)] p-4" role="status">
                            <h2 className="text-[15px]">{isRight ? 'Correct. Here is why' : 'Not quite. Here is why'}</h2>
                            <p className="text-[15px]">{q.explanation || 'No explanation was written for this question.'}</p>
                            <button type="button" className="qm-link self-start text-[13px] text-[var(--color-text-secondary)]"
                                onClick={() => setReport({ index, reason: '' })}>Report a problem with this question</button>
                        </div>
                    )}

                    <div className="flex justify-end gap-3 border-t border-[var(--color-border-soft)] pt-[18px]">
                        {multi && !checked ? (
                            <Button variant="dark" disabled={mine.length === 0} onClick={() => setCheckedAt((cur) => ({ ...cur, [index]: true }))}>Check answer</Button>
                        ) : (
                            <Button variant="dark" disabled={!checked} onClick={() => (last ? finish() : setIndex(index + 1))}>
                                {last ? 'Finish' : 'Next question'}
                            </Button>
                        )}
                    </div>
                </section>

                <aside className={`${CARD} flex min-w-0 flex-[1_1_260px] flex-col gap-4 p-[22px]`}>
                    <h2 className="text-base">This round</h2>
                    <div aria-hidden="true" className="grid gap-1" style={{ gridTemplateColumns: `repeat(${questions.length}, minmax(0, 1fr))` }}>
                        {questions.map((_, i) => (
                            <span key={i} className="h-2 rounded" style={{ background: outcome(i) === 'right' ? 'var(--color-primary)' : outcome(i) === 'wrong' ? 'var(--color-danger)' : 'var(--color-border)' }} />
                        ))}
                    </div>
                    <p>{right} correct, {wrong} wrong, {left} to go</p>
                    <div className="flex justify-between gap-3 border-t border-[var(--color-border-soft)] pt-3.5">
                        <span className="text-[var(--color-text-secondary)]">Your best score</span>
                        <span className="font-semibold">{quiz.bestScore != null ? `${quiz.bestScore}%` : 'Not yet'}</span>
                    </div>
                    <p className="text-[13px] text-[var(--color-text-secondary)]">
                        Each answer is checked as soon as you choose it. You can retry the whole quiz at the end. {AI_ACCURACY_NOTE}
                    </p>
                </aside>
            </div>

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
        </div>
    );
}
