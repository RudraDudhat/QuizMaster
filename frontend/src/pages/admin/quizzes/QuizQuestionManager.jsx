import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { FIELD, CARD, CHIP, CHIP_TONE } from '../../../components/layout/PageHeader';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import {
    Search, Plus, ArrowLeft, GripVertical, X, Clock, Pencil,
    ClipboardList, HelpCircle, AlertTriangle, CheckCircle2, Sparkles, ListPlus, ListChecks, Award, Timer,
} from 'lucide-react';
import AiGenerateModal from '../questions/AiGenerateModal';
import {
    getQuestionsForQuiz, addQuestionToQuiz,
    removeQuestionFromQuiz, reorderQuestions,
} from '../../../api/quizQuestion.api';
import { getAllQuestions } from '../../../api/question.api';
import { getQuizByUuid } from '../../../api/quiz.api';
import { QUESTION_TYPES, DIFFICULTY_LEVELS } from '../../../utils/constants';
import { formatDuration, truncateText } from '../../../utils/formatters';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import Input from '../../../components/common/Input';
import Select from '../../../components/common/Select';
import Modal from '../../../components/common/Modal';
import Pagination from '../../../components/common/Pagination';
import EmptyState from '../../../components/common/EmptyState';
import Card from '../../../components/ui/Card';
import { friendlyError } from '../../../utils/errors';

/* ─── Badge variant maps ─── */
const TYPE_VARIANT = {
    MCQ_SINGLE: 'info', MCQ_MULTI: 'info', TRUE_FALSE: 'default',
    SHORT_ANSWER: 'warning', ESSAY: 'warning', FILL_IN_THE_BLANK: 'warning',
    ORDERING: 'success', MATCH_THE_FOLLOWING: 'success',
    CODE_SNIPPET: 'danger', IMAGE_BASED: 'default',
};
const DIFF_VARIANT = { EASY: 'success', MEDIUM: 'warning', HARD: 'danger' };

/* ═══════════════════════════════════════════ */
export default function QuizQuestionManager() {
    const { quizUuid } = useParams();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const justCreated = searchParams.get('new') === '1';
    const [aiOpen, setAiOpen] = useState(false);
    const [bankOpen, setBankOpen] = useState(false);

    /* ─── State ─── */
    const [questionBankPage, setQuestionBankPage] = useState(0);
    const [bankSearch, setBankSearch] = useState('');
    const [bankTypeFilter, setBankTypeFilter] = useState('');
    const [bankDiffFilter, setBankDiffFilter] = useState('');
    const [addModal, setAddModal] = useState({ open: false, question: null });
    const [addServerErrors, setAddServerErrors] = useState({});
    const [removeModal, setRemoveModal] = useState({ open: false, questionUuid: null, questionText: '' });
    const [linkedQuestions, setLinkedQuestions] = useState([]);
    const clearAddServerErrors = useCallback(() => setAddServerErrors({}), []);

    /* ─── Data Fetching ─── */
    const { data: quizResponse } = useQuery({
        queryKey: ['quiz', quizUuid],
        queryFn: () => getQuizByUuid(quizUuid),
    });
    const quiz = quizResponse?.data;

    const { data: linkedResponse, isLoading: linkedLoading, refetch: refetchLinked } = useQuery({
        queryKey: ['quiz-questions', quizUuid],
        queryFn: () => getQuestionsForQuiz(quizUuid),
        staleTime: 30_000,
    });

    useEffect(() => {
        // Sync server data into local state because drag-drop reordering
        // mutates the array optimistically before the server returns.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (linkedResponse?.data) setLinkedQuestions(linkedResponse.data);
    }, [linkedResponse]);

    const { data: bankResponse, isLoading: bankLoading } = useQuery({
        queryKey: ['admin-questions', questionBankPage, bankSearch, bankTypeFilter, bankDiffFilter],
        queryFn: () => getAllQuestions({
            page: questionBankPage, size: 10,
            search: bankSearch || undefined,
            type: bankTypeFilter || undefined,
            difficulty: bankDiffFilter || undefined,
        }),
        staleTime: 30_000,
        keepPreviousData: true,
    });
    const bankQuestions = bankResponse?.data?.content ?? [];
    const bankTotalPages = bankResponse?.data?.totalPages ?? 0;

    const totalMarks = linkedQuestions.reduce((sum, q) => sum + (q.marks ?? 0), 0);

    /* ─── Mutations ─── */
    const addMut = useMutation({
        mutationFn: (payload) => addQuestionToQuiz(quizUuid, payload),
        onSuccess: () => {
            clearAddServerErrors();
            toast.success('Question added to quiz!');
            refetchLinked();
            setAddModal({ open: false, question: null });
        },
        onError: (err) => {
            const responseData = err.response?.data;
            const validationErrors = responseData?.data;

            if (
                responseData?.message === 'Validation failed'
                && validationErrors
                && typeof validationErrors === 'object'
                && !Array.isArray(validationErrors)
            ) {
                setAddServerErrors(validationErrors);
                const firstValidationMessage = Object.values(validationErrors).find(Boolean);
                toast.error(firstValidationMessage || 'Validation failed');
                return;
            }

            clearAddServerErrors();
            toast.error(responseData?.message || 'Failed to add question');
        },
    });
    const removeMut = useMutation({
        mutationFn: (questionUuid) => removeQuestionFromQuiz(quizUuid, questionUuid),
        onSuccess: () => { toast.success('Question removed from quiz'); refetchLinked(); setRemoveModal({ open: false, questionUuid: null, questionText: '' }); },
        onError: (err) => {
            const message = friendlyError(err, "Couldn't remove question. Try again.");
            toast.error(message);
        },
    });
    const reorderMut = useMutation({
        mutationFn: (orderedIds) => reorderQuestions(quizUuid, orderedIds),
        onSuccess: () => toast.success('Order saved'),
        onError: () => { toast.error('Failed to save order'); refetchLinked(); },
    });

    /* ─── Drag & Drop ─── */
    // Refs for synchronous reads inside event handlers; state mirrors for
    // anything the render output needs (refs can't be read during render).
    const dragIdx = useRef(null);
    const dragOverIdx = useRef(null);
    const [draggingIdx, setDraggingIdx] = useState(null);
    const [dragOverIndex, setDragOverIndex] = useState(null);

    const handleDragStart = (idx) => {
        dragIdx.current = idx;
        setDraggingIdx(idx);
    };
    const handleDragOver = (e, idx) => {
        e.preventDefault();
        dragOverIdx.current = idx;
        setDragOverIndex(idx);
    };
    const handleDragEnd = () => {
        if (dragIdx.current !== null && dragOverIdx.current !== null && dragIdx.current !== dragOverIdx.current) {
            const items = [...linkedQuestions];
            const [removed] = items.splice(dragIdx.current, 1);
            items.splice(dragOverIdx.current, 0, removed);
            setLinkedQuestions(items);
            reorderMut.mutate(items.map(q => q.uuid));
        }
        dragIdx.current = null;
        dragOverIdx.current = null;
        setDraggingIdx(null);
        setDragOverIndex(null);
    };

    /* ─── Filter options ─── */
    const typeOptions = [{ value: '', label: 'All Types' }, ...QUESTION_TYPES];
    const diffOptions = [{ value: '', label: 'All Difficulties' }, ...DIFFICULTY_LEVELS];

    const goBack = () => navigate('/admin/quizzes/' + quizUuid + '/edit');
    const focusBank = () => {
        const el = document.querySelector('input[name="bankSearch"]');
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el?.focus({ preventScroll: true });
    };

    /* ═══════════════════════ RENDER ═══════════════════════ */
    const TYPE_WORD = {
        MCQ_SINGLE: 'Single choice', MCQ_MULTI: 'Multiple choice', TRUE_FALSE: 'True / false', SHORT_ANSWER: 'Short answer',
        ESSAY: 'Essay', FILL_IN_THE_BLANK: 'Fill in the blank', ORDERING: 'Ordering', MATCH_THE_FOLLOWING: 'Matching',
        CODE_SNIPPET: 'Code', IMAGE_BASED: 'Image',
    };
    const clock = (secs) => `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}`;
    const usedSeconds = linkedQuestions.reduce((sum, q) => sum + (q.perQuestionSecs ?? 0), 0);
    const plannedQ = quiz?.plannedQuestions;
    const plannedM = quiz?.plannedMarks;
    const moreQ = plannedQ ? Math.max(0, plannedQ - linkedQuestions.length) : 0;
    const moreM = plannedM ? Math.max(0, plannedM - totalMarks) : 0;
    const COLS = '24px 44px minmax(0, 1fr) 150px 80px 110px 44px';
    const stat = 'rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3.5 py-2.5';

    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-col justify-center gap-1">
                <Link to="/admin/quizzes" className="inline-flex min-h-[28px] items-center self-start font-medium no-underline">Back to quizzes</Link>
                <h1 className="truncate">Questions: {quiz?.title ?? ''}</h1>
                <p className="text-[var(--color-text-secondary)]">Drag to reorder. Marks and time are set when a question is added.</p>
            </header>

            {linkedLoading ? (
                <div className="skeleton h-64 rounded-xl" />
            ) : linkedQuestions.length === 0 ? (
                /* After saving: choose how to start */
                <section className={`${CARD} flex flex-col gap-5 p-6 md:p-9`}>
                    {justCreated && <span className="self-start rounded-lg bg-[var(--color-primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--color-primary-hover)]">Saved as a draft</span>}
                    <div className="flex flex-col gap-1.5">
                        <h2 className="text-[26px] leading-tight">How do you want to add the questions?</h2>
                        <p className="text-[15px] text-[var(--color-text-secondary)]">
                            {plannedQ && plannedM
                                ? `${quiz?.title ?? 'This quiz'} is planned for ${plannedQ} question${plannedQ === 1 ? '' : 's'} and ${plannedM} mark${plannedM === 1 ? '' : 's'}.`
                                : 'You can mix both ways later.'}
                        </p>
                    </div>
                    <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))' }}>
                        <button type="button" onClick={() => setAiOpen(true)} disabled={!quiz}
                            className="flex min-h-[200px] flex-col gap-3 rounded-xl border-[var(--color-primary)] bg-[var(--color-primary-soft)] p-6 text-left hover:bg-[#D6ECE8] disabled:opacity-60" style={{ borderWidth: 2, borderStyle: 'solid' }}>
                            <Sparkles size={24} className="text-[var(--color-primary)]" aria-hidden="true" />
                            <span className="font-display text-xl font-semibold">Generate with AI</span>
                            <span className="text-[15px] text-[var(--color-slate)]">Drafts questions that match your plan. You review them before anything is added.</span>
                        </button>
                        <button type="button" onClick={() => setBankOpen(true)}
                            className="flex min-h-[200px] flex-col gap-3 rounded-xl border border-[var(--color-border-muted)] bg-[var(--color-bg-card)] p-6 text-left hover:bg-[var(--color-bg-muted)]">
                            <Pencil size={24} aria-hidden="true" />
                            <span className="font-display text-xl font-semibold">Add questions yourself</span>
                            <span className="text-[15px] text-[var(--color-slate)]">Write new ones or pick from the Question Bank.</span>
                        </button>
                    </div>
                    <div><Button variant="ghost" onClick={goBack}>Back to quiz settings</Button></div>
                </section>
            ) : (
                <>
                    <div className="flex flex-wrap items-center gap-3">
                        <span className={stat}><strong className="font-semibold">{linkedQuestions.length}{plannedQ ? ` of ${plannedQ}` : ''}</strong> questions</span>
                        <span className={stat}><strong className="font-semibold">{totalMarks}{plannedM ? ` of ${plannedM}` : ''}</strong> marks</span>
                        <span className={stat}>
                            <strong className="font-semibold">{clock(usedSeconds)}{quiz?.timeLimitSeconds ? ` of ${clock(quiz.timeLimitSeconds)}` : ''}</strong> planned time
                        </span>
                        <div className="ml-auto flex flex-wrap gap-3">
                            <Button variant="outline" onClick={() => setBankOpen(true)}>Add from Question Bank</Button>
                            <Button variant="outlinePrimary" onClick={() => setAiOpen(true)} disabled={!quiz}>Generate with AI</Button>
                            <Button onClick={() => navigate('/admin/questions')}>New question</Button>
                        </div>
                    </div>

                    <section className={`${CARD} overflow-hidden`}>
                        <div className="overflow-x-auto">
                            <div className="min-w-[760px]" role="table" aria-label="Questions in this quiz">
                                <div role="row" className="grid items-center gap-4 border-b border-[var(--color-border)] px-5 py-3 text-xs font-semibold text-[var(--color-text-secondary)]" style={{ gridTemplateColumns: COLS }}>
                                    <span /><span>No.</span><span>Question</span><span>Type</span><span>Marks</span><span>Time (seconds)</span><span />
                                </div>
                                {linkedQuestions.map((q, idx) => (
                                    <div key={q.id ?? q.questionUuid ?? `linked-q-${idx}`} role="row" draggable
                                        onDragStart={() => handleDragStart(idx)}
                                        onDragOver={(e) => handleDragOver(e, idx)}
                                        onDragEnd={handleDragEnd}
                                        className={`grid min-h-[60px] cursor-grab items-center gap-4 border-b border-[var(--color-border-soft)] px-5 py-2 active:cursor-grabbing ${dragOverIndex === idx ? 'bg-[var(--color-primary-light)]' : ''} ${draggingIdx === idx ? 'opacity-40' : ''}`}
                                        style={{ gridTemplateColumns: COLS }}>
                                        <GripVertical size={18} className="text-[var(--color-text-muted)]" aria-hidden="true" />
                                        <span className="text-[var(--color-text-secondary)]">{idx + 1}</span>
                                        <span className="truncate font-medium" title={q.questionText}>{q.questionText}</span>
                                        <span><span className={`${CHIP} ${CHIP_TONE.grey} whitespace-nowrap`}>{TYPE_WORD[q.questionType] ?? q.questionType}</span></span>
                                        <span className="font-semibold">{q.marks ?? '—'}</span>
                                        <span>{q.perQuestionSecs > 0 ? q.perQuestionSecs : '—'}</span>
                                        <button type="button" aria-label={`Remove question ${idx + 1}`}
                                            onClick={() => setRemoveModal({ open: true, questionUuid: q.questionUuid, questionText: q.questionText })}
                                            className="qm-icon-btn flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-danger)]">
                                            <X size={18} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <p className="px-5 py-3.5 text-[13px] text-[var(--color-text-secondary)]">
                            {moreQ > 0 || moreM > 0
                                ? `${moreQ} more question${moreQ === 1 ? '' : 's'} and ${moreM} more mark${moreM === 1 ? '' : 's'} to reach your plan.`
                                : plannedQ ? 'This matches your plan.' : `${linkedQuestions.length} question${linkedQuestions.length === 1 ? '' : 's'}, ${totalMarks} marks.`}
                        </p>
                    </section>
                </>
            )}

            {/* ═══ Question Bank picker ═══ */}
            <Modal isOpen={bankOpen} onClose={() => setBankOpen(false)} title="Add from Question Bank" size="lg"
                footer={<>
                    <Button variant="ghost" onClick={() => navigate('/admin/questions')}>Write a new question</Button>
                    <Button onClick={() => setBankOpen(false)}>Done</Button>
                </>}>
                <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap gap-3">
                        <label htmlFor="bank-search" className="sr-only">Search questions</label>
                        <input id="bank-search" name="bankSearch" type="search" placeholder="Search questions" value={bankSearch}
                            onChange={(e) => { setBankSearch(e.target.value); setQuestionBankPage(0); }} className={`${FIELD} flex-[1_1_220px]`} />
                        <select aria-label="Type" value={bankTypeFilter} onChange={(e) => { setBankTypeFilter(e.target.value); setQuestionBankPage(0); }} className={`${FIELD} max-w-[180px]`}>
                            {typeOptions.map((o) => <option key={o.value} value={o.value}>{o.value === '' ? 'All types' : TYPE_WORD[o.value] ?? o.label}</option>)}
                        </select>
                        <select aria-label="Difficulty" value={bankDiffFilter} onChange={(e) => { setBankDiffFilter(e.target.value); setQuestionBankPage(0); }} className={FIELD}>
                            {diffOptions.map((o) => <option key={o.value} value={o.value}>{o.value === '' ? 'Any difficulty' : o.label}</option>)}
                        </select>
                    </div>
                    {bankLoading ? <div className="skeleton h-48 rounded-md" /> : bankQuestions.length === 0 ? (
                        <p className="py-6 text-[var(--color-text-secondary)]">No questions match. Try a different search.</p>
                    ) : (
                        <div className="rounded-xl border border-[var(--color-border)]">
                            {bankQuestions.map((q, idx) => {
                                const qUuid = q.questionUuid || q.uuid;
                                const isLinked = linkedQuestions.some((lq) => lq.questionUuid === qUuid);
                                return (
                                    <div key={qUuid ?? `bank-q-${questionBankPage}-${idx}`} className="flex items-center gap-3 border-b border-[var(--color-border-soft)] px-4 py-2.5 last:border-b-0">
                                        <div className="flex min-w-0 flex-1 flex-col">
                                            <span className="truncate font-medium">{q.questionText}</span>
                                            <span className="text-[13px] text-[var(--color-text-secondary)]">
                                                {TYPE_WORD[q.questionType] ?? q.questionType} · {q.difficulty ? q.difficulty.charAt(0) + q.difficulty.slice(1).toLowerCase() : 'No level'} · {q.defaultMarks ?? q.marks} marks
                                            </span>
                                        </div>
                                        {isLinked
                                            ? <span className={`${CHIP} ${CHIP_TONE.mint}`}>Added</span>
                                            : <Button variant="outline" onClick={() => setAddModal({ open: true, question: q })}>Add</Button>}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    <Pagination currentPage={questionBankPage} totalPages={bankTotalPages} onPageChange={(p) => setQuestionBankPage(p)} />
                </div>
            </Modal>

            {/* ═══ AI drafts for this quiz ═══ */}
            <AiGenerateModal isOpen={aiOpen} onClose={() => setAiOpen(false)} quiz={quiz}
                startOrder={linkedQuestions.length} existingMarks={totalMarks}
                usedSeconds={linkedQuestions.reduce((sum, q) => sum + (q.perQuestionSecs ?? 0), 0)}
                onAdded={() => refetchLinked()} />

            {/* ═══ Add Modal ═══ */}
            <AddQuestionModal
                addModal={addModal}
                setAddModal={setAddModal}
                addMut={addMut}
                linkedCount={linkedQuestions.length}
                serverErrors={addServerErrors}
                clearServerErrors={clearAddServerErrors}
            />

            {/* ═══ Remove Modal ═══ */}
            <Modal isOpen={removeModal.open}
                onClose={() => setRemoveModal({ open: false, questionUuid: null, questionText: '' })}
                title="Remove Question" size="sm"
                footer={<>
                    <Button variant="outline" onClick={() => setRemoveModal({ open: false, questionUuid: null, questionText: '' })}>Cancel</Button>
                    <Button variant="danger" loading={removeMut.isPending}
                        onClick={() => removeMut.mutate(removeModal.questionUuid)}>Remove</Button>
                </>}>
                <div className="text-center">
                    <div className="mx-auto w-14 h-14 rounded-full bg-[var(--color-block-red)] border-2 border-[var(--color-border)] shadow-brutal-xs flex items-center justify-center mb-4">
                        <AlertTriangle size={28} className="text-[var(--color-danger)]" />
                    </div>
                    <p className="text-sm text-[var(--color-text-secondary)] font-medium mb-2">Remove this question from the quiz?</p>
                    <p className="text-sm font-semibold text-[var(--color-text-primary)] mb-3">{truncateText(removeModal.questionText, 80)}</p>
                    <p className="text-xs text-[var(--color-text-muted)]">The question will remain in the Question Bank. Only the link to this quiz will be removed.</p>
                </div>
            </Modal>
        </div>
    );
}

/* ═══════════════════════════════════════════ */
/* InfoChip — small header stat chip          */
/* ═══════════════════════════════════════════ */
function InfoChip({ icon, label }) {
    return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-secondary)] px-3 py-1.5 rounded-lg bg-[var(--color-bg-card)] border border-[var(--color-border)]">
            <span className="text-[var(--color-text-muted)]" aria-hidden="true">{icon}</span> {label}
        </span>
    );
}

/* ═══════════════════════════════════════════ */
/* AddQuestionModal                           */
/* ═══════════════════════════════════════════ */
function AddQuestionModal({ addModal, setAddModal, addMut, linkedCount, serverErrors, clearServerErrors }) {
    const q = addModal.question;
    const closeAdd = () => {
        clearServerErrors();
        setAddModal({ open: false, question: null });
    };

    const { register, handleSubmit, reset, watch, setValue, setError, clearErrors, formState: { errors } } = useForm({
        defaultValues: { marks: '', negativeMarks: 0, perQuestionSecs: '', displayOrder: '', isInPool: true },
    });

    useEffect(() => {
        if (addModal.open && q) {
            clearServerErrors();
            reset({
                marks: q.marks || '',
                negativeMarks: q.negativeMarks || 0,
                perQuestionSecs: '',
                displayOrder: linkedCount + 1,
                isInPool: true,
            });
        }
    }, [addModal.open, q, linkedCount, reset, clearServerErrors]);

    useEffect(() => {
        if (!serverErrors || typeof serverErrors !== 'object') return;

        const supportedFields = new Set(['marks', 'negativeMarks', 'perQuestionSecs', 'displayOrder', 'isInPool']);
        Object.entries(serverErrors).forEach(([field, message]) => {
            if (supportedFields.has(field) && message) {
                setError(field, { type: 'server', message });
            }
        });
    }, [serverErrors, setError]);

    const isInPool = watch('isInPool');

    const onSubmit = (values) => {
        const uuid = q.questionUuid || q.uuid;
        if (!uuid) {
            toast.error('Question UUID is missing');
            return;
        }
        addMut.mutate({
            questionUuid: uuid,
            marks: Number(values.marks),
            negativeMarks: Number(values.negativeMarks) || 0,
            displayOrder: Number(values.displayOrder),
            perQuestionSecs: values.perQuestionSecs ? Number(values.perQuestionSecs) : null,
            isInPool: values.isInPool,
        });
    };

    if (!q) return null;

    const typeLabel = QUESTION_TYPES.find(t => t.value === q.questionType)?.label || q.questionType;

    return (
        <Modal isOpen={addModal.open} onClose={closeAdd} title="Add Question to Quiz" size="md"
            footer={<>
                <Button variant="outline" onClick={closeAdd}>Cancel</Button>
                <Button loading={addMut.isPending} onClick={handleSubmit(onSubmit)}>Add to Quiz</Button>
            </>}>
            {/* Question preview */}
            <div className="mb-5 p-4 rounded-xl bg-[var(--color-block-cream)] border-2 border-[var(--color-border)] shadow-brutal-xs">
                <p className="text-[11px] font-semibold text-[var(--color-text-muted)] tracking-wider mb-1.5">Question</p>
                <p className="text-sm font-semibold text-[var(--color-text-primary)] leading-relaxed mb-2">{q.questionText}</p>
                <div className="flex gap-1.5">
                    <Badge variant={TYPE_VARIANT[q.questionType] || 'default'} size="sm">{typeLabel}</Badge>
                    <Badge variant={DIFF_VARIANT[q.difficulty] || 'default'} size="sm">{q.difficulty}</Badge>
                </div>
            </div>

            {/* Form */}
            <h4 className="text-sm font-semibold text-[var(--color-text-primary)] mb-4">Configure for this Quiz</h4>
            <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
                <div className="grid grid-cols-2 gap-4">
                    <Input label="Marks" name="marks" type="number" required placeholder="e.g. 5"
                        hint="Override default marks for this quiz"
                        register={register('marks', {
                            required: 'Required',
                            min: { value: 0.5, message: 'Min 0.5' },
                            onChange: () => clearErrors('marks'),
                        })}
                        error={errors.marks?.message} />
                    <Input label="Negative Marks" name="negativeMarks" type="number" placeholder="e.g. 1"
                        hint="Marks deducted for wrong answer (0 = no penalty)"
                        register={register('negativeMarks', {
                            min: { value: 0, message: 'Min 0' },
                            onChange: () => clearErrors('negativeMarks'),
                        })}
                        error={errors.negativeMarks?.message} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <Input label="Per Question Time Limit" name="perQuestionSecs" type="number"
                        placeholder="Seconds (leave empty for quiz default)"
                        hint="Override quiz timer for this specific question"
                        register={register('perQuestionSecs', {
                            min: { value: 10, message: 'Min 10 seconds' },
                            onChange: () => clearErrors('perQuestionSecs'),
                        })}
                        error={errors.perQuestionSecs?.message} />
                    <Input label="Display Order" name="displayOrder" type="number" required placeholder="e.g. 1"
                        hint="Position in the quiz (can be reordered later)"
                        register={register('displayOrder', {
                            required: 'Required',
                            min: { value: 1, message: 'Min 1' },
                            onChange: () => clearErrors('displayOrder'),
                        })}
                        error={errors.displayOrder?.message} />
                </div>

                {/* Pool toggle */}
                <div className="flex items-center justify-between p-4 rounded-xl bg-[var(--color-block-mint)] border-2 border-[var(--color-border)] shadow-brutal-xs">
                    <div>
                        <p className="text-sm font-medium text-[var(--color-text-primary)]">Include in Pool</p>
                        <p className="text-xs text-[var(--color-text-muted)] mt-0.5">Uncheck to exclude from random pool selection</p>
                    </div>
                    <button type="button" onClick={() => setValue('isInPool', !isInPool)}
                        className={`relative w-11 h-6 rounded-full transition-colors duration-200 ${isInPool ? 'bg-primary' : 'bg-gray-300'} hover:ring-2 hover:ring-[var(--color-primary-soft)]`}>
                        <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-md transition-transform duration-200 ${isInPool ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                </div>
            </form>
        </Modal>
    );
}