import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FileText, Upload, X, CheckCircle2, Circle } from 'lucide-react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import { AiTag, AI_ACCURACY_NOTE } from '../../../components/ai/AiBits';
import { generateQuestions, aiErrorMessage } from '../../../api/ai.api';
import { createQuestion } from '../../../api/question.api';
import { addQuestionToQuiz } from '../../../api/quizQuestion.api';
import { formatDuration } from '../../../utils/formatters';

const TYPE_CHOICES = [
    { value: 'MCQ_SINGLE', label: 'Single choice' },
    { value: 'MCQ_MULTI', label: 'Multiple choice' },
    { value: 'TRUE_FALSE', label: 'True or false' },
    { value: 'SHORT_ANSWER', label: 'Short answer' },
    { value: 'ESSAY', label: 'Essay' },
    { value: 'FILL_IN_THE_BLANK', label: 'Fill in the blank' },
    { value: 'ORDERING', label: 'Put in order' },
    { value: 'MATCH_THE_FOLLOWING', label: 'Match the pairs' },
    { value: 'CODE_SNIPPET', label: 'Code' },
];
const TYPE_LABEL = Object.fromEntries(TYPE_CHOICES.map((t) => [t.value, t.label]));

/** Turn an AI draft into the Question Bank's create payload. */
function toPayload(q) {
    const payload = {
        questionText: q.questionText,
        questionType: q.questionType,
        difficulty: ['EASY', 'MEDIUM', 'HARD'].includes(q.difficulty) ? q.difficulty : 'MEDIUM',
        defaultMarks: q.questionType === 'ESSAY' ? 5 : 1,
        negativeMarks: 0,
        explanation: q.explanation || undefined,
        hintText: q.hint || undefined,
        tagUuids: [],
    };
    const options = (q.options ?? []).map((o, i) => ({ optionText: o.text, isCorrect: !!o.isCorrect, optionOrder: i + 1 }));
    if (q.questionType === 'TRUE_FALSE') {
        const t = options.find((o) => o.optionText === 'True')?.isCorrect;
        payload.options = [
            { optionText: 'True', isCorrect: !!t, optionOrder: 1 },
            { optionText: 'False', isCorrect: !t, optionOrder: 2 },
        ];
        payload.correctAnswer = t ? 'True' : 'False';
    } else if (q.questionType === 'SHORT_ANSWER' || q.questionType === 'FILL_IN_THE_BLANK') {
        payload.options = [];
        payload.correctAnswer = q.correctAnswer;
    } else if (q.questionType === 'ORDERING') {
        payload.options = options.map((o) => ({ ...o, isCorrect: true }));
    } else if (q.questionType === 'MATCH_THE_FOLLOWING') {
        const pairs = q.pairs ?? [];
        payload.options = [
            ...pairs.map((p, i) => ({ optionText: p.left, isCorrect: false, optionOrder: i })),
            ...pairs.map((p, i) => ({ optionText: p.right, isCorrect: true, optionOrder: i })),
        ];
    } else if (q.questionType === 'CODE_SNIPPET') {
        payload.codeContent = q.code;
        payload.codeLanguage = q.codeLanguage || undefined;
        payload.options = options;
        payload.correctAnswer = options.find((o) => o.isCorrect)?.optionText;
    } else if (q.questionType === 'ESSAY') {
        payload.options = [];
    } else {
        payload.options = options;
        payload.correctAnswer = options.filter((o) => o.isCorrect).map((o) => o.optionText).join(' | ') || undefined;
    }
    return payload;
}

/**
 * Admin question generator (A1). The AI only drafts: nothing reaches the
 * Question Bank until the admin ticks the drafts they want and adds them.
 */
const LEVELS = ['EASY', 'MEDIUM', 'HARD'];
const LEVEL_LABEL = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' };

/** Everything the quiz already says, so the admin doesn't type it again. */
function quizContext(quiz, focus) {
    const lines = [`Quiz title: ${quiz.title}`];
    if (quiz.categoryName) lines.push(`Subject: ${quiz.categoryName}`);
    if (quiz.tags?.length) lines.push(`Topics: ${[...quiz.tags].join(', ')}`);
    if (quiz.description) lines.push(`About the quiz: ${quiz.description}`);
    if (quiz.instructions) lines.push(`Instructions given to students: ${quiz.instructions}`);
    if (quiz.quizType) lines.push(`Quiz type: ${quiz.quizType}`);
    if (quiz.difficulty) lines.push(`Quiz difficulty: ${quiz.difficulty}`);
    if (quiz.timeLimitSeconds) lines.push(`Whole quiz time limit: ${Math.round(quiz.timeLimitSeconds / 60)} minutes`);
    if (quiz.passMarks) lines.push(`Pass mark: ${quiz.passMarks}`);
    if (focus) lines.push(`Focus on: ${focus}`);
    return lines.join('\n');
}

/**
 * With `quiz`, drafts are built from that quiz's details and added straight
 * to it (and to the Question Bank) once the admin approves them.
 */
const round2 = (n) => Math.round(n * 100) / 100;

export default function AiGenerateModal({ isOpen, onClose, onAdded, quiz, startOrder = 0, existingMarks = 0, usedSeconds = 0 }) {
    const forQuiz = !!quiz;
    const [totalMarks, setTotalMarks] = useState(10);
    const [timed, setTimed] = useState(true);
    // Time left in the quiz's overall limit for these new questions
    const plannedLeft = quiz?.plannedQuestions ? quiz.plannedQuestions - startOrder : 0;
    const marksLeft = quiz?.plannedMarks ? round2(Number(quiz.plannedMarks) - existingMarks) : 0;
    const usePlan = forQuiz && plannedLeft >= 1 && marksLeft >= plannedLeft * 0.5;
    const timeBudget = quiz?.timeLimitSeconds ? Math.max(0, quiz.timeLimitSeconds - usedSeconds) : null;
    const [topic, setTopic] = useState('');
    const [file, setFile] = useState(null);
    const [count, setCount] = useState(5);
    const [difficulty, setDifficulty] = useState('MEDIUM');
    const [types, setTypes] = useState(['MCQ_SINGLE']);
    const [loading, setLoading] = useState(false);
    const [drafts, setDrafts] = useState(null);
    const [picked, setPicked] = useState(new Set());
    const [saving, setSaving] = useState(false);
    const fileRef = useRef(null);

    useEffect(() => {
        if (!isOpen) {
            setTopic(''); setFile(null); setCount(5); setDifficulty('MEDIUM'); setTypes(['MCQ_SINGLE']);
            setDrafts(null); setPicked(new Set()); setLoading(false); setSaving(false);
            setTotalMarks(10); setTimed(true);
        } else if (quiz) {
            if (LEVELS.includes(quiz.difficulty)) setDifficulty(quiz.difficulty);
            if (usePlan) { setCount(Math.min(20, plannedLeft)); setTotalMarks(marksLeft); }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- read the plan once when the window opens
    }, [isOpen, quiz]);

    const toggleType = (t) => setTypes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
    const setDraft = (i, key, value) => setDrafts((cur) => cur.map((q, j) => (j === i ? { ...q, [key]: value } : q)));
    const chosenDrafts = (drafts ?? []).filter((_, i) => picked.has(i));
    const pickedMarks = round2(chosenDrafts.reduce((a, q) => a + (q.marks || 0), 0));
    const pickedSeconds = chosenDrafts.reduce((a, q) => a + (q.seconds || 0), 0);
    const overTime = timed && timeBudget !== null && pickedSeconds > timeBudget;
    const togglePick = (i) => setPicked((cur) => {
        const next = new Set(cur);
        if (next.has(i)) next.delete(i); else next.add(i);
        return next;
    });

    const generate = async () => {
        if (!forQuiz && !topic.trim() && !file) { toast.error('Describe a topic or upload material first.'); return; }
        if (types.length === 0) { toast.error('Pick at least one question type.'); return; }
        if (forQuiz && !(totalMarks >= count * 0.5)) { toast.error(`Give at least ${count * 0.5} marks for ${count} questions (half a mark each).`); return; }
        if (forQuiz && timed && timeBudget !== null && timeBudget < count * 10) { toast.error("There isn't enough time left in this quiz. Raise the quiz's time limit, or plan fewer questions."); return; }
        setLoading(true);
        try {
            const res = await generateQuestions({
                topic: forQuiz ? quizContext(quiz, topic.trim()) : topic.trim(), count, difficulty, types, file,
                ...(forQuiz ? { totalMarks, perQuestionTime: timed, timeBudgetSeconds: timed ? timeBudget : null } : {}),
            });
            const qs = res?.data?.questions ?? [];
            setDrafts(qs);
            setPicked(new Set(qs.map((_, i) => i)));
            if (qs.length < count) toast(`${qs.length} of ${count} drafts passed the quality checks.`);
        } catch (err) {
            toast.error(aiErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const addSelected = async () => {
        const chosen = (drafts ?? []).filter((_, i) => picked.has(i));
        if (chosen.length === 0) return;
        setSaving(true);
        let ok = 0;
        for (const q of chosen) {
            try {
                const payload = toPayload(q);
                if (q.marks > 0) payload.defaultMarks = q.marks;
                const created = await createQuestion(payload);
                if (forQuiz) {
                    await addQuestionToQuiz(quiz.uuid, {
                        questionUuid: created?.data?.uuid,
                        marks: payload.defaultMarks,
                        negativeMarks: 0,
                        displayOrder: startOrder + ok + 1,
                        perQuestionSecs: timed && q.seconds > 0 ? q.seconds : null,
                        isInPool: true,
                    });
                }
                ok += 1;
            } catch { /* counted below */ }
        }
        setSaving(false);
        const where = forQuiz ? 'the quiz' : 'the Question Bank';
        if (ok > 0) toast.success(`Added ${ok} question${ok === 1 ? '' : 's'} to ${where}.`);
        if (ok < chosen.length) toast.error(`${chosen.length - ok} couldn't be added. Open them in the editor to fix.`);
        onAdded?.();
        onClose();
    };

    const footer = drafts ? (
        <>
            <Button variant="ghost" onClick={() => setDrafts(null)} disabled={saving}>Back</Button>
            <Button onClick={addSelected} loading={saving} disabled={picked.size === 0}>
                Add {picked.size} to {forQuiz ? 'quiz' : 'Question Bank'}
            </Button>
        </>
    ) : (
        <>
            <Button variant="ghost" onClick={onClose} disabled={loading}>Cancel</Button>
            <Button onClick={generate} loading={loading}>{loading ? 'Drafting questions…' : 'Draft questions'}</Button>
        </>
    );

    return (
        <Modal isOpen={isOpen} onClose={loading || saving ? () => {} : onClose} title="Generate questions with AI" size="xl" footer={footer}>
            {!drafts ? (
                <div className="space-y-5">
                    {forQuiz ? (
                        <>
                            <div className="rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-muted)] px-4 py-3">
                                <p className="text-xs font-semibold text-[var(--color-text-secondary)]">Questions will match this quiz</p>
                                <p className="mt-0.5 font-bold text-[var(--color-text-primary)]">{quiz.title}</p>
                                {(quiz.categoryName || quiz.tags?.length > 0) && (
                                    <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
                                        {[quiz.categoryName, ...(quiz.tags ?? [])].filter(Boolean).join(', ')}
                                    </p>
                                )}
                                {quiz.description && <p className="mt-1 text-sm text-[var(--color-text-secondary)] line-clamp-2">{quiz.description}</p>}
                                <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
                                    {count} question{count === 1 ? '' : 's'}, {round2(totalMarks)} marks, {LEVEL_LABEL[difficulty] ?? difficulty}
                                </p>
                                <p className="text-xs text-[var(--color-text-secondary)]">
                                    The AI shares the marks by effort and sets a time for each question
                                    {timeBudget !== null ? `, all within the ${formatDuration(timeBudget)} left in the quiz.` : '.'}
                                </p>
                            </div>
                            <div>
                                <label htmlFor="ai-topic" className="block text-sm font-semibold text-[var(--color-text-primary)] mb-1.5">Anything to focus on? (optional)</label>
                                <textarea id="ai-topic" rows={2} value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={2000}
                                    placeholder="e.g. Only chapters 3 and 4, with more real-world examples"
                                    className="w-full rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-4 py-3 text-sm" />
                            </div>
                        </>
                    ) : (
                        <div>
                            <label htmlFor="ai-topic" className="block text-sm font-semibold text-[var(--color-text-primary)] mb-1.5">What should the questions cover?</label>
                            <textarea id="ai-topic" rows={3} value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={4000}
                                placeholder="e.g. Photosynthesis for grade 9: light and dark reactions, chlorophyll, inputs and outputs"
                                className="w-full rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-4 py-3 text-sm" />
                        </div>
                    )}

                    <div>
                        <span className="block text-sm font-semibold text-[var(--color-text-primary)] mb-1.5">Study material (optional)</span>
                        {file ? (
                            <div className="flex items-center gap-3 rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-muted)] px-4 py-3">
                                <FileText size={18} aria-hidden="true" />
                                <span className="flex-1 truncate text-sm font-medium">{file.name}</span>
                                <button type="button" className="qm-icon-btn rounded-full p-1" aria-label="Remove file" onClick={() => setFile(null)}><X size={16} /></button>
                            </div>
                        ) : (
                            <button type="button" onClick={() => fileRef.current?.click()}
                                className="qm-tile flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--color-border)] px-4 py-5 text-sm font-semibold text-[var(--color-text-secondary)]">
                                <Upload size={16} aria-hidden="true" /> Upload a PDF, .txt or .md (up to 15 MB)
                            </button>
                        )}
                        <input ref={fileRef} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" className="hidden"
                            onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
                        <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">With material attached, questions come only from it and show where they came from. The file is read once and not stored.</p>
                    </div>

                    {forQuiz ? (!usePlan && (
                        <div>
                            <p className="mb-3 text-sm text-[var(--color-text-secondary)]">
                                {quiz.plannedQuestions
                                    ? `This quiz already has its ${quiz.plannedQuestions} planned questions. Choose how many more to add.`
                                    : 'This quiz has no planned question count or marks. Choose them here, or set them in the quiz settings.'}
                            </p>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <label htmlFor="ai-count" className="block text-sm font-semibold mb-1.5">Questions</label>
                                    <input id="ai-count" type="number" min={1} max={20} value={count}
                                        onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                                        className="w-full rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-4 py-2.5 text-sm" />
                                </div>
                                <div>
                                    <label htmlFor="ai-marks" className="block text-sm font-semibold mb-1.5">Total marks</label>
                                    <input id="ai-marks" type="number" min={0.5} max={1000} step={0.5} value={totalMarks}
                                        onChange={(e) => setTotalMarks(Math.max(0, Math.min(1000, Number(e.target.value) || 0)))}
                                        className="w-full rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-4 py-2.5 text-sm" />
                                </div>
                            </div>
                        </div>
                    )) : (
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label htmlFor="ai-count" className="block text-sm font-semibold mb-1.5">How many</label>
                                <input id="ai-count" type="number" min={1} max={20} value={count}
                                    onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                                    className="w-full rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-4 py-2.5 text-sm" />
                            </div>
                            <div>
                                <label htmlFor="ai-diff" className="block text-sm font-semibold mb-1.5">Difficulty</label>
                                <select id="ai-diff" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="w-full rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-4 py-2.5 text-sm">
                                    <option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
                                </select>
                            </div>
                        </div>
                    )}

                    <fieldset>
                        <legend className="mb-0.5 block font-semibold">Which question types?</legend>
                        <p className="mb-2 text-[13px] text-[var(--color-text-secondary)]">{types.length} of {TYPE_CHOICES.length} selected</p>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {TYPE_CHOICES.map((t) => {
                                const on = types.includes(t.value);
                                return (
                                    <button key={t.value} type="button" role="checkbox" aria-checked={on} onClick={() => toggleType(t.value)}
                                        className={`flex h-11 items-center gap-2.5 rounded-[10px] border px-3 text-left font-semibold ${on ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]' : 'border-[var(--color-border-muted)] bg-[var(--color-bg-card)] hover:bg-[var(--color-bg-muted)]'}`}>
                                        <span aria-hidden="true" className={`h-4 w-4 flex-none rounded-[4px] border ${on ? 'border-[var(--color-primary)] bg-[var(--color-primary)]' : 'border-[var(--color-text-secondary)] bg-[var(--color-bg-card)]'}`} />
                                        {t.label}
                                    </button>
                                );
                            })}
                        </div>
                        <p className="mt-2 text-xs text-[var(--color-text-secondary)]">Image questions need your own picture, so add those from the Question Bank.</p>
                    </fieldset>
                    <p className="text-xs text-[var(--color-text-secondary)]">{AI_ACCURACY_NOTE} You review every draft before it's added.</p>
                </div>
            ) : (
                <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                        {forQuiz ? (
                            <div className="text-sm">
                                <p className="font-semibold text-[var(--color-text-primary)]">
                                    {picked.size} selected, {round2(pickedMarks)} of {round2(totalMarks)} marks{timed && pickedSeconds > 0 ? `, ${formatDuration(pickedSeconds)}` : ''}
                                </p>
                                <p className={pickedMarks === round2(totalMarks) && !overTime ? 'text-[var(--color-text-secondary)]' : 'text-[var(--color-danger)] font-semibold'}>
                                    {pickedMarks !== round2(totalMarks)
                                        ? 'Marks no longer add up to your total. Adjust them below, or tick the drafts back.'
                                        : overTime
                                            ? `Times add up to more than the ${formatDuration(timeBudget)} left in the quiz. Shorten some below.`
                                            : 'Untick any draft you don\'t want. You can change marks and time here or later.'}
                                </p>
                            </div>
                        ) : (
                            <p className="text-sm text-[var(--color-text-secondary)]">Untick any draft you don't want. Added questions get 1 mark (essays 5); edit them afterwards as usual.</p>
                        )}
                        <button type="button" className="qm-link text-sm font-semibold text-[var(--color-primary)]"
                            onClick={() => setPicked(picked.size === drafts.length ? new Set() : new Set(drafts.map((_, i) => i)))}>
                            {picked.size === drafts.length ? 'Untick all' : 'Tick all'}
                        </button>
                    </div>
                    {drafts.map((q, i) => {
                        const on = picked.has(i);
                        return (
                            <label key={i} className={`block cursor-pointer rounded-xl border-2 p-4 ${on ? 'border-[var(--color-border)] bg-[var(--color-bg-card)]' : 'border-[var(--color-border-soft)] bg-[var(--color-bg-muted)] opacity-70'}`}>
                                <div className="flex items-start gap-3">
                                    <input type="checkbox" checked={on} onChange={() => togglePick(i)} className="mt-1 h-4 w-4" aria-label={`Include question ${i + 1}`} />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                            <AiTag />
                                            <Badge variant="default" size="sm">{TYPE_LABEL[q.questionType] ?? q.questionType}</Badge>
                                            <Badge variant="default" size="sm">{q.difficulty}</Badge>
                                        </div>
                                        <p className="font-semibold text-[var(--color-text-primary)]">{i + 1}. {q.questionText}</p>
                                        {q.code && (
                                            <pre className="mt-2 overflow-x-auto rounded-lg border-2 border-[var(--color-border)] bg-[var(--color-bg-muted)] p-3 text-xs"><code>{q.code}</code></pre>
                                        )}
                                        {q.questionType === 'ORDERING' && (
                                            <ol className="mt-2 space-y-1 text-sm list-decimal pl-5">
                                                {q.options.map((o, j) => <li key={j} className="text-[var(--color-text-primary)]">{o.text}</li>)}
                                            </ol>
                                        )}
                                        {q.pairs?.length > 0 && (
                                            <ul className="mt-2 space-y-1 text-sm">
                                                {q.pairs.map((p, j) => (
                                                    <li key={j}><span className="font-semibold">{p.left}</span> <span className="text-[var(--color-text-secondary)]">matches</span> {p.right}</li>
                                                ))}
                                            </ul>
                                        )}
                                        {q.options?.length > 0 && q.questionType !== 'ORDERING' && (
                                            <ul className="mt-2 space-y-1">
                                                {q.options.map((o, j) => (
                                                    <li key={j} className={`flex items-start gap-2 text-sm ${o.isCorrect ? 'font-semibold text-[var(--color-text-primary)]' : 'text-[var(--color-text-secondary)]'}`}>
                                                        {o.isCorrect ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[var(--color-success)]" aria-label="Correct" /> : <Circle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />}
                                                        {o.text}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                        {q.correctAnswer && <p className="mt-2 text-sm"><span className="font-semibold">Answer:</span> {q.correctAnswer}</p>}
                                        {q.explanation && <p className="mt-2 text-sm text-[var(--color-text-secondary)]"><span className="font-semibold text-[var(--color-text-primary)]">{q.questionType === 'ESSAY' ? 'Model answer:' : 'Why:'}</span> {q.explanation}</p>}
                                        {q.sourceNote && <p className="mt-1 text-xs text-[var(--color-text-secondary)]">Source: {q.sourceNote}</p>}
                                        {forQuiz && (
                                            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <input type="number" min={0.5} step={0.5} value={q.marks ?? ''} aria-label={`Marks for question ${i + 1}`}
                                                        onChange={(e) => setDraft(i, 'marks', Number(e.target.value) || 0)}
                                                        className="w-20 rounded-lg border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-2 py-1 text-sm" />
                                                    marks
                                                </span>
                                                {timed && (
                                                    <span className="inline-flex items-center gap-1.5">
                                                        <input type="number" min={10} step={5} value={q.seconds || ''} placeholder="No limit" aria-label={`Seconds for question ${i + 1} (leave empty for no limit)`}
                                                            onChange={(e) => setDraft(i, 'seconds', Number(e.target.value) || null)}
                                                            className="w-20 rounded-lg border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-2 py-1 text-sm" />
                                                        seconds
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </label>
                        );
                    })}
                </div>
            )}
        </Modal>
    );
}
