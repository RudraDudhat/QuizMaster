import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ChevronRight, CheckCircle2, XCircle, Flag, RotateCcw } from 'lucide-react';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import { AiTag, AI_ACCURACY_NOTE } from '../../../components/ai/AiBits';
import { getPracticeQuiz, savePracticeScore, reportPracticeQuestion, aiErrorMessage } from '../../../api/ai.api';

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Taking a private practice quiz: answer everything, check, see why.
 * No timer and no tab tracking; this is study, not an exam.
 */
export default function PracticeTake() {
    const { uuid } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { data, isLoading, isError, error } = useQuery({ queryKey: ['practice-quiz', uuid], queryFn: () => getPracticeQuiz(uuid), retry: false });
    const quiz = data?.data;
    const questions = useMemo(() => quiz?.questions ?? [], [quiz]);

    const [answers, setAnswers] = useState({});
    const [checked, setChecked] = useState(false);
    const [report, setReport] = useState(null); // { index, reason }
    useEffect(() => { window.scrollTo(0, 0); }, [uuid]);

    const pick = (qi, oi, multi) => {
        if (checked) return;
        setAnswers((cur) => {
            const prev = cur[qi] ?? [];
            const next = multi ? (prev.includes(oi) ? prev.filter((x) => x !== oi) : [...prev, oi]) : [oi];
            return { ...cur, [qi]: next };
        });
    };

    const score = questions.reduce((n, q, i) => n + (sameSet(answers[i] ?? [], q.correct ?? []) ? 1 : 0), 0);
    const answered = questions.filter((_, i) => (answers[i] ?? []).length > 0).length;

    const check = async () => {
        setChecked(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        try {
            await savePracticeScore(uuid, score, questions.length);
            queryClient.invalidateQueries({ queryKey: ['practice-quizzes'] });
        } catch { /* score saving is a convenience */ }
    };

    const retry = () => { setAnswers({}); setChecked(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };

    const sendReport = async () => {
        try {
            await reportPracticeQuestion(uuid, report.index, report.reason);
            toast.success('Thanks, the problem was reported.');
            setReport(null);
        } catch (err) {
            toast.error(aiErrorMessage(err, "Couldn't send the report."));
        }
    };

    if (isLoading) return <div className="skeleton h-64 rounded-2xl max-w-3xl mx-auto" />;
    if (isError || !quiz) {
        return (
            <div className="max-w-3xl mx-auto box-card bg-[var(--color-bg-card)] p-8 text-center space-y-3">
                <p className="font-semibold">{aiErrorMessage(error, "This practice quiz couldn't be found.")}</p>
                <Button variant="outline" onClick={() => navigate('/student/practice')}>Back to practice</Button>
            </div>
        );
    }

    const pct = questions.length ? Math.round((score * 100) / questions.length) : 0;

    return (
        <div className="max-w-3xl mx-auto space-y-5">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-[var(--color-text-secondary)] min-w-0">
                <button type="button" className="qm-link font-semibold text-[var(--color-primary)]" onClick={() => navigate('/student/practice')}>Practice</button>
                <ChevronRight size={14} aria-hidden="true" />
                <span aria-current="page" className="truncate font-medium text-[var(--color-text-primary)]">{quiz.title}</span>
            </nav>

            <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                    <div className="flex items-center gap-2 mb-1"><AiTag>Practice</AiTag></div>
                    <h1 className="text-2xl font-extrabold text-[var(--color-text-primary)]">{quiz.title}</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-1">{questions.length} questions. Private to you; doesn't count towards results.</p>
                </div>
            </div>

            {checked && (
                <div className="box-card bg-[var(--color-bg-card)] p-5 flex items-center gap-4 flex-wrap">
                    <div className="text-4xl font-black" style={{ color: pct >= 60 ? 'var(--color-success)' : 'var(--color-danger)' }}>{pct}%</div>
                    <div className="flex-1 min-w-[160px] text-sm">
                        <div className="font-bold text-[var(--color-text-primary)]">{score} of {questions.length} right</div>
                        <div className="text-[var(--color-text-secondary)]">Read the explanations below, then try again.</div>
                    </div>
                    <Button variant="outline" icon={<RotateCcw size={15} />} onClick={retry}>Try again</Button>
                </div>
            )}

            <ol className="space-y-4" style={{ listStyle: 'none', padding: 0 }}>
                {questions.map((q, qi) => {
                    const multi = q.type === 'MULTI';
                    const mine = answers[qi] ?? [];
                    const right = sameSet(mine, q.correct ?? []);
                    return (
                        <li key={qi} className="box-tile bg-[var(--color-bg-card)] p-4 sm:p-5">
                            <div className="flex items-start gap-3">
                                <span className="text-sm font-bold text-[var(--color-text-secondary)] w-6 text-right shrink-0 mt-0.5">{qi + 1}</span>
                                <div className="flex-1 min-w-0">
                                    <p className="font-semibold text-[var(--color-text-primary)] leading-relaxed">{q.question}</p>
                                    {multi && !checked && <p className="text-xs text-[var(--color-text-secondary)] mt-1">Select all that apply.</p>}
                                    <div className="mt-3 space-y-2" role={multi ? 'group' : 'radiogroup'} aria-label={`Question ${qi + 1} options`}>
                                        {q.options.map((opt, oi) => {
                                            const selected = mine.includes(oi);
                                            const isCorrect = (q.correct ?? []).includes(oi);
                                            let tone = selected ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]' : 'border-[var(--color-border-soft)] bg-[var(--color-bg-card)] hover:bg-[var(--color-bg-hover)]';
                                            if (checked && isCorrect) tone = 'border-[var(--color-success)] bg-[var(--color-success-soft)]';
                                            else if (checked && selected) tone = 'border-[var(--color-danger)] bg-[var(--color-danger-soft)]';
                                            return (
                                                <button key={oi} type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={selected}
                                                    disabled={checked} onClick={() => pick(qi, oi, multi)}
                                                    className={`w-full text-left flex items-center gap-3 rounded-xl border-2 px-4 py-2.5 text-sm transition-colors ${tone} ${checked ? 'cursor-default' : 'cursor-pointer'}`}>
                                                    <span className={`shrink-0 h-4 w-4 border-2 border-[var(--color-border)] ${multi ? 'rounded' : 'rounded-full'} ${selected ? 'bg-[var(--color-primary)]' : 'bg-white'}`} aria-hidden="true" />
                                                    <span className="flex-1">{opt}</span>
                                                    {checked && isCorrect && <CheckCircle2 size={16} className="text-[var(--color-success)]" aria-label="Correct answer" />}
                                                    {checked && selected && !isCorrect && <XCircle size={16} className="text-[var(--color-danger)]" aria-label="Your answer, wrong" />}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    {checked && (
                                        <div className="mt-3 text-sm">
                                            <p className="m-0 font-bold" style={{ color: right ? 'var(--color-success)' : 'var(--color-danger)' }}>{right ? 'Correct' : mine.length ? 'Not quite' : 'Skipped'}</p>
                                            {q.explanation && <p className="m-0 mt-1 text-[var(--color-text-primary)]">{q.explanation}</p>}
                                            <button type="button" className="qm-link mt-2 inline-flex items-center gap-1 text-xs text-[var(--color-text-secondary)]"
                                                onClick={() => setReport({ index: qi, reason: '' })}>
                                                <Flag size={12} aria-hidden="true" /> Report a problem
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </li>
                    );
                })}
            </ol>

            {!checked && (
                <div className="flex items-center justify-between gap-3 flex-wrap pb-6">
                    <span className="text-sm text-[var(--color-text-secondary)]">{answered} of {questions.length} answered</span>
                    <Button onClick={check}>Check answers</Button>
                </div>
            )}
            <p className="text-xs text-[var(--color-text-secondary)] pb-6">{AI_ACCURACY_NOTE}</p>

            <Modal isOpen={!!report} onClose={() => setReport(null)} title="Report a problem" size="sm"
                footer={<>
                    <Button variant="ghost" onClick={() => setReport(null)}>Cancel</Button>
                    <Button onClick={sendReport}>Send report</Button>
                </>}>
                <label htmlFor="pq-report" className="block text-sm font-semibold mb-1.5">What's wrong with question {report ? report.index + 1 : ''}?</label>
                <textarea id="pq-report" rows={3} maxLength={1000} value={report?.reason ?? ''}
                    onChange={(e) => setReport((r) => ({ ...r, reason: e.target.value }))}
                    placeholder="e.g. The marked answer is wrong, or two options are both correct"
                    className="w-full rounded-xl border-2 border-[var(--color-border)] px-3 py-2 text-sm" />
            </Modal>
        </div>
    );
}
