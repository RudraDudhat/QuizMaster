import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import pressable from '../../../utils/pressable';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import toast from 'react-hot-toast';
import {
    Search, Plus, MoreVertical, Edit3, Trash2, Eye, Upload,
    HelpCircle, AlertTriangle, X, GripVertical, Download,
    FileText, CheckCircle2, XCircle, Info, Copy, ClipboardList,
} from 'lucide-react';
import {
    getAllQuestions, getQuestionByUuid, createQuestion,
    updateQuestion, deleteQuestion, bulkImportQuestions,
} from '../../../api/question.api';
import { getAllTags } from '../../../api/tag.api';
import { getSelectableQuizzes } from '../../../api/quiz.api';
import { bulkAddQuestionsToQuiz } from '../../../api/quizQuestion.api';
import { QUESTION_TYPES, DIFFICULTY_LEVELS } from '../../../utils/constants';
import { formatDate, truncateText } from '../../../utils/formatters';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import Input from '../../../components/common/Input';
import Select from '../../../components/common/Select';
import Textarea from '../../../components/common/Textarea';
import Modal from '../../../components/common/Modal';
import Pagination from '../../../components/common/Pagination';
import EmptyState from '../../../components/common/EmptyState';
import Card from '../../../components/ui/Card';
import Dropdown from '../../../components/ui/Dropdown';
import { AiButton } from '../../../components/ai/AiBits';
import { writeQuestionHelp, aiErrorMessage } from '../../../api/ai.api';
import { friendlyError } from '../../../utils/errors';

/* ─── Constants ─── */
const TYPE_BADGE_VARIANT = {
    MCQ_SINGLE: 'info', MCQ_MULTI: 'info', TRUE_FALSE: 'default',
    SHORT_ANSWER: 'warning', ESSAY: 'warning', FILL_IN_THE_BLANK: 'warning',
    ORDERING: 'success', MATCH_THE_FOLLOWING: 'success',
    CODE_SNIPPET: 'danger', IMAGE_BASED: 'default',
};
const DIFF_VARIANT = { EASY: 'success', MEDIUM: 'warning', HARD: 'danger' };

const OPEN_ENDED_TYPES = ['ESSAY', 'SHORT_ANSWER'];
const MCQ_TYPES = ['MCQ_SINGLE', 'MCQ_MULTI'];
const SINGLE_ANSWER_TYPES = ['SHORT_ANSWER', 'FILL_IN_THE_BLANK'];

const getQuestionId = (q) => q?.questionUuid || q?.uuid;
const getQuestionMarks = (q) => q?.marks ?? q?.defaultMarks;
const getTagName = (tag) => (typeof tag === 'string' ? tag : tag?.name);
const getTagKey = (tag, idx) => (typeof tag === 'string' ? `${tag}-${idx}` : tag?.uuid || tag?.name || `tag-${idx}`);

/* ═══════════════════════════════════════ */
export default function QuestionBank() {
    const navigate = useNavigate();
    /* ─── State ─── */
    const [page, setPage] = useState(0);
    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState('');
    const [diffFilter, setDiffFilter] = useState('');
    const [tagFilter, setTagFilter] = useState('');
    const [modalState, setModalState] = useState({ mode: null, question: null });
    const [deleteModal, setDeleteModal] = useState({ open: false, questionUuid: null });
    const [selectedQuestions, setSelectedQuestions] = useState([]);
    const [selectedQuestionQuizMap, setSelectedQuestionQuizMap] = useState({});
    const [cartQuizDropdownOpen, setCartQuizDropdownOpen] = useState(false);

    const closeModal = useCallback(() => setModalState({ mode: null, question: null }), []);
    const isSelectMode = selectedQuestions.length > 0;

    /* Cleanup selection on unmount */
    useEffect(() => () => {
        setSelectedQuestions([]);
        setSelectedQuestionQuizMap({});
    }, []);

    /* ─── Data fetching ─── */
    // Pass React Query's AbortSignal into the API call so rapid filter
    // changes cancel in-flight requests instead of racing — the answer
    // that arrives last wins, not whichever one finishes first.
    const { data: response, isLoading, refetch } = useQuery({
        queryKey: ['admin-questions', page, search, typeFilter, diffFilter, tagFilter],
        queryFn: ({ signal }) => getAllQuestions({
            page, size: 20, search: search || undefined,
            type: typeFilter || undefined,
            difficulty: diffFilter || undefined,
            tagUuid: tagFilter || undefined,
        }, { signal }),
        staleTime: 30_000,
        keepPreviousData: true,
    });
    const questions = response?.data?.content ?? [];
    const totalPages = response?.data?.totalPages ?? 0;
    const totalElements = response?.data?.totalElements ?? 0;

    const { data: tagsResp } = useQuery({
        queryKey: ['tags'],
        queryFn: getAllTags,
        staleTime: 60_000,
    });
    const tags = tagsResp?.data ?? [];

    /* ─── Mutations ─── */
    const createMut = useMutation({
        mutationFn: (payload) => createQuestion(payload),
        onSuccess: () => { toast.success('Question created successfully!'); refetch(); closeModal(); },
        onError: (err) => toast.error(friendlyError(err, "Couldn't create question. Try again.")),
    });
    const updateMut = useMutation({
        mutationFn: ({ uuid, payload }) => updateQuestion(uuid, payload),
        onSuccess: () => { toast.success('Question updated successfully!'); refetch(); closeModal(); },
        onError: (err) => toast.error(friendlyError(err, "Couldn't update question. Try again.")),
    });
    const deleteMut = useMutation({
        mutationFn: (uuid) => deleteQuestion(uuid),
        onSuccess: () => { toast.success('Question deleted'); setDeleteModal({ open: false, questionUuid: null }); refetch(); },
        onError: () => toast.error('Failed to delete question'),
    });
    const importMut = useMutation({
        mutationFn: (formData) => bulkImportQuestions(formData),
        onSuccess: (result) => {
            toast.success(`${result.data.imported} questions imported successfully!`);
            if (result.data.failed > 0) toast.error(`${result.data.failed} rows failed to import`);
            refetch(); closeModal();
        },
        onError: () => toast.error('Bulk import failed'),
    });

    /* ─── Cart: selectable quizzes ─── */
    const { data: quizzesResponse } = useQuery({
        queryKey: ['selectable-quizzes'],
        queryFn: getSelectableQuizzes,
        staleTime: 60_000,
    });
    const selectableQuizzes = quizzesResponse?.data ?? [];
    const filteredSelectableQuizzes = useMemo(() => {
        if (!selectedQuestions.length) return selectableQuizzes;

        return selectableQuizzes.filter((quiz) => {
            const allSelectedAlreadyInQuiz = selectedQuestions.every((questionUuid) => {
                const linkedQuizUuids = selectedQuestionQuizMap[questionUuid] || [];
                return linkedQuizUuids.includes(quiz.quizUuid);
            });
            return !allSelectedAlreadyInQuiz;
        });
    }, [selectableQuizzes, selectedQuestions, selectedQuestionQuizMap]);

    const bulkAddMut = useMutation({
        mutationFn: ({ quizUuid, questionUuids }) => bulkAddQuestionsToQuiz(quizUuid, { questionUuids }),
        onSuccess: (result) => {
            const d = result.data;
            toast.success(`${d.addedCount} question(s) added to quiz!${d.skippedCount > 0 ? ` (${d.skippedCount} already existed, skipped)` : ''}`);
            setSelectedQuestions([]);
            setSelectedQuestionQuizMap({});
            setCartQuizDropdownOpen(false);
            refetch();
        },
        onError: (err) => toast.error(friendlyError(err, "Couldn't add questions to quiz. Try again.")),
    });

    /* ─── Duplicate helper ─── */
    const openDuplicate = (q) => {
        setModalState({
            mode: 'create',
            question: {
                ...q,
                questionText: (q.questionText || '') + ' (Copy)',
                _isDuplicate: true,
            },
        });
    };

    /* ─── Filter helpers ─── */
    const hasActiveFilter = search || typeFilter || diffFilter || tagFilter;
    const clearFilters = () => { setSearch(''); setTypeFilter(''); setDiffFilter(''); setTagFilter(''); setPage(0); };

    const typeOptions = [{ value: '', label: 'All Types' }, ...QUESTION_TYPES];
    const diffOptions = [{ value: '', label: 'All Difficulties' }, ...DIFFICULTY_LEVELS];
    const tagOptions = [{ value: '', label: 'All Tags' }, ...tags.map(t => ({ value: t.uuid, label: t.name }))];

    const toggleSelectQuestion = (q) => {
        const qId = getQuestionId(q);
        const isSelected = selectedQuestions.includes(qId);
        const usedInQuizUuids = (q.usedInQuizzes || [])
            .map((quiz) => quiz.quizUuid)
            .filter(Boolean);

        if (isSelected) {
            setSelectedQuestions((prev) => prev.filter((id) => id !== qId));
            setSelectedQuestionQuizMap((prev) => {
                const next = { ...prev };
                delete next[qId];
                return next;
            });
            return;
        }

        setSelectedQuestions((prev) => [...prev, qId]);
        setSelectedQuestionQuizMap((prev) => ({
            ...prev,
            [qId]: usedInQuizUuids,
        }));
    };

    const longPressTimerRef = useRef(null);
    const startLongPress = (q, event) => {
        if (event?.target?.closest?.('button')) return;
        longPressTimerRef.current = setTimeout(() => {
            toggleSelectQuestion(q);
        }, 450);
    };
    const cancelLongPress = () => {
        if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
    };

    /* ═══════════════════════════════════════ */
    /* RENDER */
    /* ═══════════════════════════════════════ */
    return (
        <div className="space-y-6">
            {/* ─── Header ─── */}
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
                <div>
                    <div className="flex items-center gap-3">
                        <h1 className="text-3xl font-extrabold text-[var(--color-text-primary)]">Question Bank</h1>
                        {selectedQuestions.length > 0 && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-full bg-[var(--color-primary)] text-[var(--color-text-inverse)] border-2 border-[var(--color-border)] shadow-[2px_2px_0_var(--color-border)] animate-pulse">
                                <ClipboardList size={13} />
                                {selectedQuestions.length} selected
                            </span>
                        )}
                    </div>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">{totalElements} questions total</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" icon={<Upload size={16} />}
                        onClick={() => setModalState({ mode: 'import', question: null })}>
                        Bulk Import CSV
                    </Button>
                    <Button icon={<Plus size={16} />}
                        onClick={() => setModalState({ mode: 'create', question: null })}>
                        Add Question
                    </Button>
                </div>
            </div>

            {/* ─── Filters ─── */}
            <Card padding="sm" className="bg-[var(--color-block-sky)]">
                <div className="flex flex-col xl:flex-row gap-3 p-2">
                    <div className="flex-1">
                        <Input name="search" placeholder="Search questions..."
                            prefixIcon={<Search size={16} />} value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
                    </div>
                    <div className="w-full sm:w-44">
                        <Select name="typeFilter" options={typeOptions} value={typeFilter}
                            onChange={(e) => { setTypeFilter(e.target.value); setPage(0); }} />
                    </div>
                    <div className="w-full sm:w-44">
                        <Select name="diffFilter" options={diffOptions} value={diffFilter}
                            onChange={(e) => { setDiffFilter(e.target.value); setPage(0); }} />
                    </div>
                    <div className="w-full sm:w-44">
                        <Select name="tagFilter" options={tagOptions} value={tagFilter}
                            onChange={(e) => { setTagFilter(e.target.value); setPage(0); }} />
                    </div>
                    {hasActiveFilter && (
                        <Button variant="ghost" size="sm" onClick={clearFilters}
                            className="whitespace-nowrap self-center">
                            Clear Filters
                        </Button>
                    )}
                </div>
            </Card>

            {/* ─── Table ─── */}
            {!isLoading && questions.length === 0 ? (
                <Card padding="lg" className="bg-[var(--color-block-cream)]">
                    <EmptyState icon={<HelpCircle size={48} />}
                        title="No questions found"
                        description="Add your first question or adjust your filters"
                        action={{ label: 'Add Question', onClick: () => setModalState({ mode: 'create', question: null }) }} />
                </Card>
            ) : (
                <div className="space-y-4">
                    <div className="hidden lg:grid gap-2 px-3 text-[10px] font-extrabold uppercase tracking-wide text-[var(--color-text-primary)] sm:gap-3 sm:px-4 lg:px-6 grid-cols-[minmax(0,1fr)_72px_60px_56px] lg:grid-cols-[minmax(0,2.4fr)_0.8fr_0.7fr_0.5fr] xl:grid-cols-[minmax(220px,2.2fr)_0.9fr_0.7fr_0.4fr_1.2fr_0.9fr_1.2fr_0.9fr]">
                        <div>Question</div>
                        <div className="text-right sm:text-center">Difficulty</div>
                        <div className="text-right sm:text-center">Marks</div>
                        <div className="text-right sm:text-center">Actions</div>
                        <div className="hidden xl:block text-center">Tags</div>
                        <div className="hidden xl:block text-center">Options</div>
                        <div className="hidden xl:block text-center">Used In</div>
                        <div className="hidden xl:block text-center">Created</div>
                    </div>

                    {isLoading ? (
                        Array.from({ length: 6 }).map((_, idx) => (
                            <div
                                key={`question-row-skeleton-${idx}`}
                                className="box-card bg-[var(--color-block-sky)] p-4"
                            >
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-[minmax(220px,2.2fr)_0.9fr_0.7fr_1.2fr_0.9fr_1.2fr_0.9fr_0.7fr_0.4fr]">
                                    {Array.from({ length: 9 }).map((__, cellIdx) => (
                                        <div key={`question-row-skeleton-${idx}-${cellIdx}`} className="w-full bg-[var(--color-block-white)] border-2 border-[var(--color-border)] rounded-2xl px-3 py-3">
                                            <div className="skeleton h-4 w-full rounded" />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))
                    ) : (
                        questions.map((q) => {
                            const qId = getQuestionId(q);
                            const isSelected = selectedQuestions.includes(qId);
                            const quizzes = q.usedInQuizzes || [];
                            const typeLabel = QUESTION_TYPES.find(t => t.value === q.questionType)?.label || q.questionType;
                            return (
                                <div
                                    key={qId}
                                    className={`box-card bg-[var(--color-block-sky)] p-3 sm:p-4 transition-colors ${
                                        isSelected ? 'bg-[var(--color-primary-light)] ring-2 ring-[var(--color-primary)]' : ''
                                    } ${isSelectMode ? 'qm-row cursor-pointer' : ''}`}
                                    onTouchStart={(event) => startLongPress(q, event)}
                                    onTouchEnd={cancelLongPress}
                                    onTouchCancel={cancelLongPress}
                                    {...(isSelectMode ? pressable((event) => {
                                        // A click on a button inside the card belongs to that button.
                                        if (event?.target?.closest?.('button')) return;
                                        toggleSelectQuestion(q);
                                    }, `Select question: ${truncateText(q.questionText, 60)}`) : {})}
                                >
                                    <div className="grid gap-2 items-center sm:gap-3 grid-cols-[minmax(0,1fr)_auto_auto] lg:grid-cols-[minmax(0,2.4fr)_0.8fr_0.7fr_0.5fr] xl:grid-cols-[minmax(220px,2.2fr)_0.9fr_0.7fr_0.4fr_1.2fr_0.9fr_1.2fr_0.9fr]">
                                        <div className="col-span-3 lg:col-span-1 w-full bg-[var(--color-block-white)] rounded-2xl px-2.5 py-2 sm:px-3">
                                            <button onClick={() => setModalState({ mode: 'view', question: q })} className="text-left group">
                                                <span className="font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-primary)] transition-colors block">
                                                    {truncateText(q.questionText, 90)}
                                                </span>
                                                <span className="mt-2 inline-flex items-center gap-2">
                                                    <Badge variant={TYPE_BADGE_VARIANT[q.questionType] || 'default'} size="sm">
                                                        {typeLabel}
                                                    </Badge>
                                                </span>
                                            </button>
                                        </div>

                                        <div className="w-full bg-[var(--color-block-white)] rounded-2xl px-2.5 py-2 text-left flex flex-col items-start sm:px-3 lg:text-center lg:items-center">
                                            <Badge variant={DIFF_VARIANT[q.difficulty] || 'default'} dot>{q.difficulty}</Badge>
                                        </div>

                                        <div className="w-full bg-[var(--color-block-white)] rounded-2xl px-2.5 py-2 text-right flex flex-col items-end sm:px-3 sm:text-center sm:items-center">
                                            <div className="font-bold text-[var(--color-text-primary)]">
                                                {getQuestionMarks(q)}
                                                {q.negativeMarks > 0 && (
                                                    <span className="ml-1 text-xs text-[var(--color-danger)]">(-{q.negativeMarks})</span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="w-full bg-[var(--color-block-white)] rounded-2xl px-2.5 py-2 text-right flex flex-col items-end sm:px-3 sm:text-center sm:items-center">
                                            <Dropdown
                                                trigger={<button className="p-1.5 rounded-full text-[var(--color-text-primary)] bg-[var(--color-block-white)] hover:bg-[var(--color-primary-soft)] transition-colors"><MoreVertical size={16} /></button>}
                                                items={[
                                                    { label: 'View', icon: <Eye size={14} />, onClick: () => setModalState({ mode: 'view', question: q }) },
                                                    { label: 'Edit', icon: <Edit3 size={14} />, onClick: () => setModalState({ mode: 'edit', question: q }) },
                                                    { label: 'Duplicate', icon: <Copy size={14} />, onClick: () => openDuplicate(q) },
                                                    { divider: true },
                                                    { label: 'Delete', icon: <Trash2 size={14} />, danger: true, onClick: () => setDeleteModal({ open: true, questionUuid: getQuestionId(q) }) },
                                                ]}
                                            />
                                        </div>

                                        <div className="hidden xl:flex w-full bg-[var(--color-block-white)] rounded-2xl px-3 py-2 text-center flex-col items-center">
                                            {q.tags?.length ? (
                                                <div className="flex flex-wrap gap-1 justify-center">
                                                    {q.tags.slice(0, 2).map((t, idx) => (
                                                        <span
                                                            key={getTagKey(t, idx)}
                                                            className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--color-primary-light)] text-[var(--color-primary)] font-semibold"
                                                        >
                                                            {getTagName(t)}
                                                        </span>
                                                    ))}
                                                    {q.tags.length > 2 && (
                                                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] font-semibold">
                                                            +{q.tags.length - 2} more
                                                        </span>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-[var(--color-text-muted)]">—</span>
                                            )}
                                        </div>

                                        <div className="hidden xl:flex w-full bg-[var(--color-block-white)] rounded-2xl px-3 py-2 text-center flex-col items-center">
                                            <span className="text-sm text-[var(--color-text-secondary)]">
                                                {OPEN_ENDED_TYPES.includes(q.questionType) ? 'Open ended' : `${q.options?.length || 0} options`}
                                            </span>
                                        </div>

                                        <div className="hidden xl:flex w-full bg-[var(--color-block-white)] rounded-2xl px-3 py-2 text-center flex-col items-center">
                                            {!quizzes.length ? (
                                                <span className="text-[var(--color-text-muted)]">—</span>
                                            ) : quizzes.length === 1 ? (
                                                <button onClick={() => navigate(`/admin/quizzes/${quizzes[0].quizUuid}/questions`)}
                                                    className="text-xs px-2.5 py-1 rounded-full bg-[var(--color-primary-light)] text-[var(--color-primary)] font-medium hover:bg-[var(--color-primary-soft)] transition-colors truncate max-w-[140px]">
                                                    {quizzes[0].quizTitle}
                                                </button>
                                            ) : (
                                                <div className="relative group inline-flex">
                                                    <span className="text-xs px-2.5 py-1 rounded-full bg-[var(--color-primary-light)] text-[var(--color-primary)] font-medium cursor-default">
                                                        {quizzes.length} quizzes
                                                    </span>
                                                    <div className="absolute z-20 bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block">
                                                        <div className="bg-[var(--color-bg-card)] rounded-xl shadow-xl border border-[var(--color-border-soft)] p-2 min-w-[180px] space-y-1">
                                                            {quizzes.map((qz) => (
                                                                <button key={qz.quizUuid}
                                                                    onClick={() => navigate(`/admin/quizzes/${qz.quizUuid}/questions`)}
                                                                    className="w-full text-left text-xs px-3 py-2 rounded-lg hover:bg-[var(--color-primary-soft)] text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] transition-colors truncate">
                                                                    {qz.quizTitle}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        <div className="hidden xl:flex w-full bg-[var(--color-block-white)] rounded-2xl px-3 py-2 text-center flex-col items-center">
                                            <span className="text-xs text-[var(--color-text-secondary)] whitespace-nowrap">{formatDate(q.createdAt)}</span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            )}

            {/* ─── Pagination ─── */}
            <Pagination currentPage={page} totalPages={totalPages}
                totalElements={totalElements} onPageChange={(p) => setPage(p)} />

            {/* ─── Create / Edit Modal ─── */}
            <QuestionFormModal
                modalState={modalState} closeModal={closeModal}
                createMut={createMut} updateMut={updateMut} tags={tags}
                openDuplicate={openDuplicate} />

            {/* ─── View Modal ─── */}
            <ViewQuestionModal modalState={modalState} closeModal={closeModal}
                setModalState={setModalState} navigate={navigate} />

            {/* ─── Import Modal ─── */}
            <ImportModal modalState={modalState} closeModal={closeModal} importMut={importMut} />

            {/* ─── AI question generator ─── */}

            {/* ─── Delete Modal ─── */}
            <Modal isOpen={deleteModal.open}
                onClose={() => setDeleteModal({ open: false, questionUuid: null })}
                title="Delete Question" size="sm"
                footer={<>
                    <Button variant="outline" onClick={() => setDeleteModal({ open: false, questionUuid: null })}>Cancel</Button>
                    <Button variant="danger" loading={deleteMut.isPending}
                        onClick={() => deleteMut.mutate(deleteModal.questionUuid)}>Delete</Button>
                </>}>
                <div className="text-center">
                    <div className="mx-auto w-14 h-14 rounded-full bg-[var(--color-danger-soft)] border-2 border-[var(--color-border)] flex items-center justify-center mb-4 shadow-[2px_2px_0_var(--color-border)]">
                        <AlertTriangle size={28} className="text-[var(--color-danger)]" />
                    </div>
                    <p className="text-sm text-[var(--color-text-secondary)] font-semibold mb-2">Are you sure you want to delete this question?</p>
                    <p className="text-xs text-[var(--color-text-muted)]">This cannot be undone. The question will be removed from all quizzes it is linked to.</p>
                </div>
            </Modal>

            {/* ─── Floating Cart Bar ─── */}
            {selectedQuestions.length > 0 && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50" style={{ animation: 'slideUp 0.3s ease-out' }}>
                    <style>{`@keyframes slideUp { from { opacity:0; transform: translate(-50%, 20px); } to { opacity:1; transform: translate(-50%, 0); } }`}</style>
                    <div className="relative">
                        {cartQuizDropdownOpen && (
                            <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-[var(--color-bg-card)] rounded-xl shadow-[6px_6px_0_var(--color-border)] border-2 border-[var(--color-border)] w-72 max-h-64 overflow-y-auto p-2 space-y-1">
                                <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide px-2 py-1">Select a Quiz</p>
                                {filteredSelectableQuizzes.length === 0 && (
                                    <p className="text-xs text-[var(--color-text-muted)] px-2 py-3 text-center">All selected questions already exist in available quizzes</p>
                                )}
                                {filteredSelectableQuizzes.map(qz => (
                                    <button key={qz.quizUuid}
                                        onClick={() => bulkAddMut.mutate({ quizUuid: qz.quizUuid, questionUuids: selectedQuestions })}
                                        disabled={bulkAddMut.isPending}
                                        className="w-full text-left text-sm px-3 py-2.5 rounded-lg hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-text-primary)] transition-colors flex items-center justify-between gap-2 disabled:opacity-50">
                                        <span className="truncate">{qz.title}</span>
                                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${qz.status === 'DRAFT' ? 'bg-[var(--color-warning-soft)] text-[var(--color-warning)]' : 'bg-[var(--color-success-soft)] text-[var(--color-success)]'}`}>{qz.status}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-[var(--color-bg-card)] text-[var(--color-text-primary)] border-2 border-[var(--color-border)] shadow-[6px_6px_0_var(--color-border)]">
                            <span className="text-sm font-semibold">{selectedQuestions.length} question{selectedQuestions.length !== 1 ? 's' : ''}</span>
                            <div className="w-px h-5 bg-[var(--color-border)]" />
                            <button onClick={() => setCartQuizDropdownOpen(prev => !prev)}
                                className="text-sm font-semibold px-4 py-1.5 rounded-full bg-[var(--color-primary)] text-[var(--color-text-inverse)] border-2 border-[var(--color-border)] shadow-[2px_2px_0_var(--color-border)] hover:brightness-90 transition-colors">
                                {bulkAddMut.isPending ? 'Adding...' : 'Add to Quiz'}
                            </button>
                            <button onClick={() => {
                                setSelectedQuestions([]);
                                setSelectedQuestionQuizMap({});
                                setCartQuizDropdownOpen(false);
                            }}
                                className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors">
                                Clear
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════ */
/* SUB-COMPONENT: Question Form Modal (Create / Edit)        */
/* ═══════════════════════════════════════════════════════════ */
function QuestionFormModal({ modalState, closeModal, createMut, updateMut, tags, openDuplicate }) {
    const isOpen = modalState.mode === 'create' || modalState.mode === 'edit';
    const isEdit = modalState.mode === 'edit';
    const selectedQuestionUuid = modalState.question?.questionUuid || modalState.question?.uuid;
    const [editConfirmed, setEditConfirmed] = useState(false);

    const { data: detailResp, isLoading: detailLoading } = useQuery({
        queryKey: ['question', selectedQuestionUuid],
        queryFn: () => getQuestionByUuid(selectedQuestionUuid),
        enabled: isEdit && !!selectedQuestionUuid,
    });
    const detail = detailResp?.data ?? detailResp;
    const usedInQuizzes = isEdit ? (detail?.usedInQuizzes || modalState.question?.usedInQuizzes || []) : [];
    const isUsedInQuizzes = usedInQuizzes.length > 0;

    /* Reset editConfirmed when modal opens/closes */
    useEffect(() => { if (!isOpen) setEditConfirmed(false); }, [isOpen]);

    const {
        register, handleSubmit, control, watch, reset, setValue, getValues,
        formState: { errors },
    } = useForm({
        defaultValues: {
            questionText: '', questionType: 'MCQ_SINGLE', difficulty: 'EASY',
            marks: '', negativeMarks: '', explanation: '', hintText: '',
            mediaUrl: '', tagUuids: [], options: [
                { optionText: '', isCorrect: false, optionOrder: 1 },
                { optionText: '', isCorrect: false, optionOrder: 2 },
            ],
            trueFalseAnswer: 'True', shortAnswer: '', codeSnippet: '',
        },
    });
    const { fields: optFields, append: addOpt, remove: removeOpt, replace: replaceOpts } = useFieldArray({ control, name: 'options' });
    const questionType = watch('questionType');
    const selectedTags = watch('tagUuids');

    // A4 / S5: AI writes the explanation or a hint from what's in the form.
    const [aiWriting, setAiWriting] = useState(null);
    const aiWrite = async (what) => {
        const v = getValues();
        if (!v.questionText?.trim()) { toast.error('Write the question first.'); return; }
        const opts = v.questionType === 'TRUE_FALSE'
            ? [{ text: 'True', isCorrect: v.trueFalseAnswer === 'True' }, { text: 'False', isCorrect: v.trueFalseAnswer === 'False' }]
            : (v.options ?? []).map((o) => ({ text: o.optionText, isCorrect: !!o.isCorrect }));
        setAiWriting(what);
        try {
            const res = await writeQuestionHelp({
                questionText: v.questionText, questionType: v.questionType, options: opts,
                correctAnswer: v.shortAnswer || undefined, what,
            });
            const text = res?.data?.text;
            if (text) {
                setValue(what === 'hint' ? 'hintText' : 'explanation', text, { shouldDirty: true });
                toast.success(what === 'hint' ? 'Hint written. Check it before saving.' : 'Explanation written. Check it before saving.');
            }
        } catch (err) {
            toast.error(aiErrorMessage(err));
        } finally {
            setAiWriting(null);
        }
    };

    /* Pre-fill for edit */
    useEffect(() => {
        if (isEdit && detail) {
            const qType = detail.questionType;
            const detailTagUuids = Array.isArray(detail.tags)
                ? detail.tags
                    .map((t) => (typeof t === 'string' ? tags.find((tag) => tag.name === t)?.uuid : t?.uuid))
                    .filter(Boolean)
                : [];
            const modalTagUuids = Array.isArray(modalState.question?.tags)
                ? modalState.question.tags
                    .map((t) => (typeof t === 'string' ? tags.find((tag) => tag.name === t)?.uuid : t?.uuid))
                    .filter(Boolean)
                : [];
            const base = {
                questionText: detail.questionText || '', questionType: qType,
                difficulty: detail.difficulty || 'EASY', marks: detail.defaultMarks ?? detail.marks ?? '',
                negativeMarks: detail.negativeMarks || '', explanation: detail.explanation || '',
                hintText: detail.hintText || '', mediaUrl: detail.mediaUrl || '',
                tagUuids: detailTagUuids.length ? detailTagUuids : modalTagUuids,
            };
            if (qType === 'TRUE_FALSE') {
                const correct = detail.options?.find(o => o.isCorrect);
                base.trueFalseAnswer = detail.correctAnswer || correct?.optionText || 'True';
                base.options = []; base.shortAnswer = '';
            } else if (SINGLE_ANSWER_TYPES.includes(qType)) {
                base.shortAnswer = detail.correctAnswer || detail.options?.[0]?.optionText || '';
                base.options = [];
            } else if (qType === 'ESSAY') {
                base.options = []; base.shortAnswer = '';
            } else if (qType === 'CODE_SNIPPET') {
                base.codeSnippet = detail.codeContent || '';
                base.options = detail.options?.map((o, i) => ({
                    optionText: o.optionText, isCorrect: o.isCorrect, optionOrder: i + 1,
                })) || [];
            } else if (qType === 'MATCH_THE_FOLLOWING') {
                const terms = detail.options?.filter(o => !o.isCorrect)?.sort((a, b) => a.optionOrder - b.optionOrder) || [];
                const defs = detail.options?.filter(o => o.isCorrect)?.sort((a, b) => a.optionOrder - b.optionOrder) || [];
                base.matchPairs = terms.map((t, i) => ({ term: t.optionText, definition: defs[i]?.optionText || '' }));
                base.options = [];
            } else if (qType === 'ORDERING') {
                base.options = detail.options?.sort((a, b) => a.optionOrder - b.optionOrder)?.map((o, i) => ({
                    optionText: o.optionText, isCorrect: true, optionOrder: i + 1,
                })) || [];
            } else {
                base.options = detail.options?.sort((a, b) => a.optionOrder - b.optionOrder)?.map((o, i) => ({
                    optionText: o.optionText, isCorrect: o.isCorrect, optionOrder: i + 1,
                })) || [];
            }
            reset(base);
        }
        if (modalState.mode === 'create') {
            const dupeQ = modalState.question;
            const isDupe = dupeQ?._isDuplicate;
            reset({
                questionText: isDupe ? (dupeQ.questionText || '') : '',
                questionType: isDupe ? (dupeQ.questionType || 'MCQ_SINGLE') : 'MCQ_SINGLE',
                difficulty: isDupe ? (dupeQ.difficulty || 'EASY') : 'EASY',
                marks: isDupe ? (dupeQ.defaultMarks ?? dupeQ.marks ?? '') : '',
                negativeMarks: isDupe ? (dupeQ.negativeMarks || '') : '',
                explanation: isDupe ? (dupeQ.explanation || '') : '',
                hintText: isDupe ? (dupeQ.hintText || '') : '',
                mediaUrl: isDupe ? (dupeQ.mediaUrl || '') : '',
                tagUuids: [], trueFalseAnswer: 'True', shortAnswer: '', codeSnippet: isDupe ? (dupeQ.codeContent || '') : '',
                options: [
                    { optionText: '', isCorrect: false, optionOrder: 1 },
                    { optionText: '', isCorrect: false, optionOrder: 2 },
                ],
            });
        }
    }, [isEdit, detail, modalState.mode, modalState.question?.tags, reset, tags]);

    /* Handle type change — reset options */
    const prevType = useRef(questionType);
    useEffect(() => {
        if (prevType.current !== questionType && !isEdit) {
            if (MCQ_TYPES.includes(questionType) || questionType === 'IMAGE_BASED' || questionType === 'CODE_SNIPPET') {
                replaceOpts([
                    { optionText: '', isCorrect: false, optionOrder: 1 },
                    { optionText: '', isCorrect: false, optionOrder: 2 },
                ]);
            } else if (questionType === 'ORDERING') {
                replaceOpts([
                    { optionText: '', isCorrect: true, optionOrder: 1 },
                    { optionText: '', isCorrect: true, optionOrder: 2 },
                ]);
            }
            setValue('shortAnswer', '');
            setValue('trueFalseAnswer', 'True');
            setValue('codeSnippet', '');
        }
        prevType.current = questionType;
    }, [questionType, isEdit, replaceOpts, setValue]);

    /* Build payload and submit */
    const onSubmit = (data) => {
        const normalizedTagUuids = [...new Set((data.tagUuids || []).filter(Boolean))];

        const payload = {
            questionText: data.questionText, questionType: data.questionType,
            difficulty: data.difficulty, defaultMarks: Number(data.marks),
            negativeMarks: Number(data.negativeMarks) || 0,
            explanation: data.explanation || undefined,
            hintText: data.hintText || undefined,
            mediaUrl: data.mediaUrl || undefined,
            // Keep UUID list unique so backend Set<UUID> maps cleanly.
            tagUuids: normalizedTagUuids,
        };

        const qType = data.questionType;
        if (qType === 'TRUE_FALSE') {

            payload.options = [
                { optionText: 'True', isCorrect: data.trueFalseAnswer === 'True', optionOrder: 1 },
                { optionText: 'False', isCorrect: data.trueFalseAnswer === 'False', optionOrder: 2 },
            ];
            payload.correctAnswer = data.trueFalseAnswer;
        } else if (SINGLE_ANSWER_TYPES.includes(qType)) {
            payload.options = [];
            payload.correctAnswer = data.shortAnswer?.trim() || undefined;
        } else if (qType === 'ESSAY') {
            payload.options = [];
        } else if (qType === 'CODE_SNIPPET') {
            payload.codeContent = data.codeSnippet || undefined;
            payload.mediaUrl = undefined;
            payload.options = data.options.map((o, i) => ({
                optionText: o.optionText, isCorrect: o.isCorrect, optionOrder: i + 1,
            }));
        } else if (qType === 'MATCH_THE_FOLLOWING') {
            const pairs = data.matchPairs || [];
            payload.options = [
                ...pairs.map((p, i) => ({ optionText: p.term, isCorrect: false, optionOrder: i })),
                ...pairs.map((p, i) => ({ optionText: p.definition, isCorrect: true, optionOrder: i })),
            ];
        } else if (qType === 'ORDERING') {
            payload.options = data.options.map((o, i) => ({
                optionText: o.optionText, isCorrect: true, optionOrder: i + 1,
            }));
        } else {
            payload.options = data.options.map((o, i) => ({
                optionText: o.optionText, isCorrect: o.isCorrect, optionOrder: i + 1,
            }));
        }

        if ((qType === 'MCQ_SINGLE' || qType === 'IMAGE_BASED' || qType === 'CODE_SNIPPET')
            && !payload.options.some(o => o.isCorrect)) {
            toast.error('Please select one correct answer');
            return;
        }

        if (qType === 'MCQ_MULTI' && !payload.options.some(o => o.isCorrect)) {
            toast.error('Please select at least one correct answer');
            return;
        }

        if (qType === 'MCQ_SINGLE' || qType === 'IMAGE_BASED' || qType === 'CODE_SNIPPET') {
            const correct = payload.options.find(o => o.isCorrect);
            payload.correctAnswer = correct?.optionText?.trim() || undefined;
        }

        if (qType === 'MCQ_MULTI') {
            payload.correctAnswer = payload.options
                .filter(o => o.isCorrect)
                .map(o => o.optionText?.trim())
                .filter(Boolean)
                .join(' | ') || undefined;
        }

        if (isEdit) {
            updateMut.mutate({ uuid: selectedQuestionUuid, payload });
        } else {
            createMut.mutate(payload);
        }
    };

    const isSaving = createMut.isPending || updateMut.isPending;

    const handleRadioCorrect = (idx) => {
        optFields.forEach((_, i) => setValue(`options.${i}.isCorrect`, i === idx));
    };

    return (
        <Modal isOpen={isOpen} onClose={closeModal}
            title={isEdit ? 'Edit Question' : 'Add New Question'} size="lg"
            footer={<>
                <Button variant="outline" onClick={closeModal}>Cancel</Button>
                <Button loading={isSaving} onClick={handleSubmit(onSubmit)}>Save Question</Button>
            </>}>
            {isEdit && detailLoading ? (
                <div className="flex items-center justify-center py-12">
                    <div className="h-8 w-8 rounded-full border-[3px] border-gray-200 border-t-primary animate-spin" />
                </div>
            ) : (
                <form className="space-y-5" onSubmit={(e) => e.preventDefault()}>
                    {/* Warning banner for questions used in quizzes */}
                    {isEdit && isUsedInQuizzes && !editConfirmed && (
                        <div className="flex items-start gap-3 p-4 rounded-xl bg-[var(--color-block-amber)] border border-[var(--color-warning)]">
                            <AlertTriangle size={20} className="text-[var(--color-warning)] mt-0.5 flex-shrink-0" />
                            <div className="flex-1">
                                <p className="text-sm font-semibold text-[var(--color-text-primary)] mb-1">
                                    This question is used in {usedInQuizzes.length} quiz{usedInQuizzes.length !== 1 ? 'zes' : ''}
                                </p>
                                <p className="text-xs text-[var(--color-text-secondary)] mb-3">
                                    Editing it will affect all linked quizzes. Consider duplicating instead.
                                </p>
                                <div className="flex gap-2">
                                    <button type="button" onClick={() => setEditConfirmed(true)}
                                        className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--color-warning-soft)] text-[var(--color-warning)] hover:brightness-95 transition-colors">
                                        Edit Anyway
                                    </button>
                                    <button type="button" onClick={() => { closeModal(); openDuplicate(modalState.question); }}
                                        className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--color-bg-card)] text-[var(--color-text-secondary)] border border-[var(--color-border-soft)] hover:bg-[var(--color-primary-soft)] transition-colors">
                                        Duplicate Instead
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Question Text */}
                    <fieldset disabled={isEdit && isUsedInQuizzes && !editConfirmed} className="space-y-5">
                    <Textarea label="Question Text" name="questionText" required rows={3}
                        placeholder="Enter your question here..."
                        register={register('questionText', { required: 'Question text is required', minLength: { value: 5, message: 'Min 5 characters' } })}
                        error={errors.questionText?.message} />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <Select label="Question Type" name="questionType" required
                            options={QUESTION_TYPES}
                            register={register('questionType', { required: 'Required' })}
                            error={errors.questionType?.message} />
                        <Select label="Difficulty" name="difficulty" required
                            options={DIFFICULTY_LEVELS}
                            register={register('difficulty', { required: 'Required' })}
                            error={errors.difficulty?.message} />
                        <Input label="Marks" name="marks" type="number" required
                            placeholder="e.g. 5"
                            register={register('marks', { required: 'Required', min: { value: 0.5, message: 'Min 0.5' } })}
                            error={errors.marks?.message} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input label="Negative Marks" name="negativeMarks" type="number"
                            placeholder="e.g. 1 (optional)" hint="Marks deducted for wrong answer"
                            register={register('negativeMarks', { min: { value: 0, message: 'Min 0' } })} />
                        <div>
                            <Input label="Hint" name="hintText" placeholder="Optional hint for students"
                                register={register('hintText')} />
                            <AiButton className="mt-1.5" loading={aiWriting === 'hint'} disabled={!!aiWriting} onClick={() => aiWrite('hint')}>Write hint with AI</AiButton>
                        </div>
                    </div>

                    <div>
                        <Textarea label="Explanation" name="explanation" rows={2}
                            placeholder="Explain the correct answer (shown after submission)"
                            register={register('explanation')} />
                        <AiButton className="mt-1.5" loading={aiWriting === 'explanation'} disabled={!!aiWriting} onClick={() => aiWrite('explanation')}>Write explanation with AI</AiButton>
                    </div>

                    {/* Tags multi-select */}
                    <div>
                        <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">Tags</label>
                        <div className="flex flex-wrap gap-2 mb-2">
                            {selectedTags?.map(uuid => {
                                const tag = tags.find(t => t.uuid === uuid);
                                return tag ? (
                                    <span key={uuid} className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-[var(--color-primary-light)] text-[var(--color-primary)] font-medium">
                                        {tag.name}
                                        <button type="button" onClick={() => setValue('tagUuids', selectedTags.filter(u => u !== uuid))}
                                            className="hover:text-[var(--color-primary-hover)]"><X size={12} /></button>
                                    </span>
                                ) : null;
                            })}
                        </div>
                        <select className="w-full h-10 rounded-lg border border-[var(--color-border-soft)] bg-[var(--color-bg-card)] pl-3 pr-10 text-sm text-[var(--color-text-primary)] appearance-none cursor-pointer transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-soft)] focus:border-[var(--color-primary)]"
                            value="" onChange={(e) => {
                                const v = e.target.value;
                                if (v && !selectedTags?.includes(v)) setValue('tagUuids', [...(selectedTags || []), v]);
                            }}>
                            <option value="">Select tags...</option>
                            {tags.filter(t => !selectedTags?.includes(t.uuid)).map(t => (
                                <option key={t.uuid} value={t.uuid}>{t.name}</option>
                            ))}
                        </select>
                    </div>

                    {/* Image URL for IMAGE_BASED */}
                    {questionType === 'IMAGE_BASED' && (
                        <Input label="Image URL" name="mediaUrl" placeholder="https://... (image URL)"
                            register={register('mediaUrl')} />
                    )}

                    {/* Code snippet for CODE_SNIPPET */}
                    {questionType === 'CODE_SNIPPET' && (
                        <div>
                            <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">Code Block</label>
                            <textarea rows={5} placeholder="// Paste your code snippet here"
                                className="w-full rounded-lg border border-[var(--color-border-soft)] bg-[var(--color-bg-muted)] px-3 py-2.5 text-sm text-[var(--color-text-primary)] font-mono placeholder:text-[var(--color-text-muted)] resize-y transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-soft)] focus:border-[var(--color-primary)]"
                                {...register('codeSnippet')} />
                        </div>
                    )}

                    {/* ─── Dynamic Options Section ─── */}
                    <div className="border-t border-[var(--color-border-soft)] pt-5">
                        <h4 className="text-sm font-semibold text-[var(--color-text-primary)] mb-3">Answer Options</h4>

                        {/* MCQ_SINGLE / IMAGE_BASED / CODE_SNIPPET */}
                        {(questionType === 'MCQ_SINGLE' || questionType === 'IMAGE_BASED' || questionType === 'CODE_SNIPPET') && (
                            <div className="space-y-2.5">
                                {optFields.map((f, idx) => (
                                    <div key={f.id} className="flex items-center gap-2.5">
                                        <input type="radio" name="correctOption" checked={watch(`options.${idx}.isCorrect`)}
                                            onChange={() => handleRadioCorrect(idx)}
                                            className="w-4 h-4 text-primary accent-primary cursor-pointer" />
                                        <input type="text" placeholder={`Option ${idx + 1}`}
                                            className="flex-1 h-10 rounded-lg border border-[var(--color-border-soft)] bg-[var(--color-bg-card)] px-3 text-sm transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-soft)] focus:border-[var(--color-primary)]"
                                            {...register(`options.${idx}.optionText`, { required: 'Required' })} />
                                        <button type="button" disabled={optFields.length <= 2}
                                            onClick={() => removeOpt(idx)}
                                            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                                            <X size={16} />
                                        </button>
                                    </div>
                                ))}
                                {optFields.length < 6 && (
                                    <Button type="button" variant="ghost" size="sm" icon={<Plus size={14} />}
                                        onClick={() => addOpt({ optionText: '', isCorrect: false, optionOrder: optFields.length + 1 })}>
                                        Add Option
                                    </Button>
                                )}
                            </div>
                        )}

                        {/* MCQ_MULTI */}
                        {questionType === 'MCQ_MULTI' && (
                            <div className="space-y-2.5">
                                {optFields.map((f, idx) => (
                                    <div key={f.id} className="flex items-center gap-2.5">
                                        <input type="checkbox" checked={watch(`options.${idx}.isCorrect`)}
                                            onChange={(e) => setValue(`options.${idx}.isCorrect`, e.target.checked)}
                                            className="w-4 h-4 text-primary accent-primary rounded cursor-pointer" />
                                        <input type="text" placeholder={`Option ${idx + 1}`}
                                            className="flex-1 h-10 rounded-lg border border-[var(--color-border-soft)] bg-[var(--color-bg-card)] px-3 text-sm transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-soft)] focus:border-[var(--color-primary)]"
                                            {...register(`options.${idx}.optionText`, { required: 'Required' })} />
                                        <button type="button" disabled={optFields.length <= 2}
                                            onClick={() => removeOpt(idx)}
                                            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                                            <X size={16} />
                                        </button>
                                    </div>
                                ))}
                                {optFields.length < 6 && (
                                    <Button type="button" variant="ghost" size="sm" icon={<Plus size={14} />}
                                        onClick={() => addOpt({ optionText: '', isCorrect: false, optionOrder: optFields.length + 1 })}>
                                        Add Option
                                    </Button>
                                )}
                            </div>
                        )}

                        {/* TRUE_FALSE */}
                        {questionType === 'TRUE_FALSE' && (
                            <div className="flex gap-4">
                                {['True', 'False'].map(val => (
                                    <label key={val} className={`flex items-center gap-2.5 px-5 py-3 rounded-xl border-2 cursor-pointer transition-all duration-200 ${watch('trueFalseAnswer') === val ? 'border-primary bg-primary-light text-primary font-semibold' : 'border-gray-200 hover:border-[var(--color-primary)]'}`}>
                                        <input type="radio" value={val} {...register('trueFalseAnswer')}
                                            className="w-4 h-4 accent-primary" />
                                        {val}
                                    </label>
                                ))}
                            </div>
                        )}

                        {/* SHORT_ANSWER / FILL_IN_THE_BLANK */}
                        {SINGLE_ANSWER_TYPES.includes(questionType) && (
                            <Textarea name="shortAnswer" rows={2}
                                placeholder="Enter correct answer or keywords (student answer will be checked against this)"
                                register={register('shortAnswer', { required: 'Answer is required' })}
                                error={errors.shortAnswer?.message} />
                        )}

                        {/* ESSAY */}
                        {questionType === 'ESSAY' && (
                            <div className="flex items-start gap-3 p-4 rounded-xl bg-blue-50 border border-blue-100">
                                <Info size={20} className="text-blue-500 mt-0.5 flex-shrink-0" />
                                <p className="text-sm text-blue-700">Essay questions are manually graded by the admin. No correct answer options required.</p>
                            </div>
                        )}

                        {/* ORDERING */}
                        {questionType === 'ORDERING' && (
                            <div className="space-y-2.5">
                                {optFields.map((f, idx) => (
                                    <div key={f.id} className="flex items-center gap-2.5">
                                        <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-500">
                                            {idx + 1}
                                        </span>
                                        <GripVertical size={16} className="text-gray-300 flex-shrink-0" />
                                        <input type="text" placeholder={`Item ${idx + 1}`}
                                            className="flex-1 h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-soft)] focus:border-primary"
                                            {...register(`options.${idx}.optionText`, { required: 'Required' })} />
                                        <button type="button" disabled={optFields.length <= 2}
                                            onClick={() => removeOpt(idx)}
                                            className="p-1.5 rounded-lg text-gray-400 hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                                            <X size={16} />
                                        </button>
                                    </div>
                                ))}
                                {optFields.length < 8 && (
                                    <Button type="button" variant="ghost" size="sm" icon={<Plus size={14} />}
                                        onClick={() => addOpt({ optionText: '', isCorrect: true, optionOrder: optFields.length + 1 })}>
                                        Add Item
                                    </Button>
                                )}
                            </div>
                        )}

                        {/* MATCH_THE_FOLLOWING */}
                        {questionType === 'MATCH_THE_FOLLOWING' && <MatchPairsSection control={control} register={register} />}
                    </div>
                    </fieldset>
                </form>
            )}
        </Modal>
    );
}

/* ─── Match Pairs Sub-component ─── */
function MatchPairsSection({ control, register }) {
    const { fields, append, remove } = useFieldArray({ control, name: 'matchPairs' });

    useEffect(() => {
        if (!fields.length) {
            append({ term: '', definition: '' });
            append({ term: '', definition: '' });
        }
    }, []);

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-[1fr_1fr_40px] gap-2 text-xs font-semibold text-gray-500 px-1">
                <span>Question Items</span><span>Match Items</span><span />
            </div>
            {fields.map((f, idx) => (
                <div key={f.id} className="grid grid-cols-[1fr_1fr_40px] gap-2">
                    <input type="text" placeholder={`Term ${idx + 1}`}
                        className="h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-soft)] focus:border-primary"
                        {...register(`matchPairs.${idx}.term`, { required: true })} />
                    <input type="text" placeholder={`Definition ${idx + 1}`}
                        className="h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-soft)] focus:border-primary"
                        {...register(`matchPairs.${idx}.definition`, { required: true })} />
                    <button type="button" disabled={fields.length <= 2} onClick={() => remove(idx)}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors self-center">
                        <X size={16} />
                    </button>
                </div>
            ))}
            {fields.length < 8 && (
                <Button type="button" variant="ghost" size="sm" icon={<Plus size={14} />}
                    onClick={() => append({ term: '', definition: '' })}>
                    Add Pair
                </Button>
            )}
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════ */
/* SUB-COMPONENT: View Question Modal                         */
/* ═══════════════════════════════════════════════════════════ */
function ViewQuestionModal({ modalState, closeModal, setModalState, navigate }) {
    const isOpen = modalState.mode === 'view';
    const q = modalState.question;
    if (!isOpen || !q) return null;

    const typeLabel = QUESTION_TYPES.find(t => t.value === q.questionType)?.label || q.questionType;

    return (
        <Modal isOpen={isOpen} onClose={closeModal} title="Question Preview" size="md"
            footer={<>
                <Button variant="outline" onClick={closeModal}>Close</Button>
                <Button onClick={() => setModalState({ mode: 'edit', question: q })}>Edit</Button>
            </>}>
            <div className="space-y-5">
                {/* Question text */}
                <p className="text-base font-semibold text-gray-900 leading-relaxed">{q.questionText}</p>

                {/* Badges */}
                <div className="flex flex-wrap gap-2">
                    <Badge variant={TYPE_BADGE_VARIANT[q.questionType] || 'default'}>{typeLabel}</Badge>
                    <Badge variant={DIFF_VARIANT[q.difficulty] || 'default'} dot>{q.difficulty}</Badge>
                    <Badge variant="default">{getQuestionMarks(q)} marks</Badge>
                </div>

                {/* Tags */}
                {q.tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                        {q.tags.map((t, idx) => (
                            <span key={getTagKey(t, idx)} className="text-xs px-2.5 py-1 rounded-full bg-primary-light text-primary font-medium">{getTagName(t)}</span>
                        ))}
                    </div>
                )}

                {/* Code block */}
                {q.questionType === 'CODE_SNIPPET' && q.codeContent && (
                    <div className="border border-gray-200 rounded-xl overflow-hidden">
                        <div className="px-3 py-2 bg-gray-50 border-b border-gray-200">
                            <h4 className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Code Snippet</h4>
                        </div>
                        <pre className="p-4 bg-gray-900 text-gray-100 text-sm overflow-x-auto">
                            <code>{q.codeContent}</code>
                        </pre>
                    </div>
                )}

                {/* Options */}
                <div className="border-t border-gray-100 pt-4">
                    <h4 className="text-sm font-semibold text-gray-700 mb-3">
                        {OPEN_ENDED_TYPES.includes(q.questionType) ? 'Answer' : 'Options'}
                    </h4>

                    {(MCQ_TYPES.includes(q.questionType) || q.questionType === 'TRUE_FALSE' || q.questionType === 'IMAGE_BASED' || q.questionType === 'CODE_SNIPPET') && (
                        <div className="space-y-2">
                            {q.options?.sort((a, b) => a.optionOrder - b.optionOrder).map((o, i) => (
                                <div key={i} className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border-2 transition-colors ${o.isCorrect ? 'border-emerald-300 bg-emerald-50' : 'border-gray-100 bg-gray-50/50'}`}>
                                    {o.isCorrect ? <CheckCircle2 size={18} className="text-emerald-500 flex-shrink-0" /> : <div className="w-[18px] h-[18px] rounded-full border-2 border-gray-300 flex-shrink-0" />}
                                    <span className={`text-sm ${o.isCorrect ? 'font-semibold text-emerald-800' : 'text-gray-700'}`}>{o.optionText}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    {SINGLE_ANSWER_TYPES.includes(q.questionType) && (
                        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 font-medium">
                            {q.correctAnswer || q.options?.[0]?.optionText || '—'}
                        </div>
                    )}

                    {q.questionType === 'ESSAY' && (
                        <p className="text-sm text-gray-500 italic">Open ended — manually graded</p>
                    )}

                    {q.questionType === 'ORDERING' && (
                        <div className="space-y-2">
                            {q.options?.sort((a, b) => a.optionOrder - b.optionOrder).map((o, i) => (
                                <div key={i} className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-gray-50 border border-gray-100">
                                    <span className="w-7 h-7 rounded-lg bg-primary-light flex items-center justify-center text-xs font-bold text-primary">{i + 1}</span>
                                    <span className="text-sm text-gray-700">{o.optionText}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    {q.questionType === 'MATCH_THE_FOLLOWING' && (() => {
                        const terms = q.options?.filter(o => !o.isCorrect)?.sort((a, b) => a.optionOrder - b.optionOrder) || [];
                        const defs = q.options?.filter(o => o.isCorrect)?.sort((a, b) => a.optionOrder - b.optionOrder) || [];
                        return (
                            <div className="space-y-2">
                                {terms.map((t, i) => (
                                    <div key={i} className="grid grid-cols-[1fr_auto_1fr] gap-3 items-center">
                                        <div className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-100 text-sm text-blue-800">{t.optionText}</div>
                                        <span className="text-gray-300">↔</span>
                                        <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-100 text-sm text-emerald-800">{defs[i]?.optionText}</div>
                                    </div>
                                ))}
                            </div>
                        );
                    })()}
                </div>

                {/* Explanation */}
                {q.explanation && (
                    <div className="border-t border-gray-100 pt-4">
                        <h4 className="text-sm font-semibold text-gray-700 mb-2">Explanation</h4>
                        <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-100 text-sm text-amber-900">{q.explanation}</div>
                    </div>
                )}

                {/* Hint */}
                {q.hintText && (
                    <div>
                        <h4 className="text-sm font-semibold text-gray-700 mb-2">Hint</h4>
                        <p className="text-sm text-gray-600">{q.hintText}</p>
                    </div>
                )}

                {/* Used In */}
                {q.usedInQuizzes?.length > 0 && (
                    <div className="border-t border-gray-100 pt-4">
                        <h4 className="text-sm font-semibold text-gray-700 mb-2">Used In</h4>
                        <div className="flex flex-wrap gap-2">
                            {q.usedInQuizzes.map(qz => (
                                <button key={qz.quizUuid}
                                    onClick={() => { closeModal(); navigate(`/admin/quizzes/${qz.quizUuid}/questions`); }}
                                    className="text-xs px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-600 font-medium hover:bg-[var(--color-primary-soft)] transition-colors">
                                    {qz.quizTitle}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </Modal>
    );
}

/* ═══════════════════════════════════════════════════════════ */
/* SUB-COMPONENT: Import Modal                                */
/* ═══════════════════════════════════════════════════════════ */
function ImportModal({ modalState, closeModal, importMut }) {
    const isOpen = modalState.mode === 'import';
    const [file, setFile] = useState(null);
    const [importResult, setImportResult] = useState(null);
    const [dragOver, setDragOver] = useState(false);
    const fileInputRef = useRef(null);

    useEffect(() => {
        // Reset transient form state whenever the modal closes. The new
        // react-hooks/set-state-in-effect rule flags this, but the alternative
        // (lifting reset into the parent's close handler) is more invasive
        // for a modal owned by a sibling component.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (!isOpen) { setFile(null); setImportResult(null); }
    }, [isOpen]);

    const downloadTemplate = () => {
        const csv = 'questionText,questionType,difficulty,marks,negativeMarks,explanation,option1,option2,option3,option4,correctOption,codeSnippet,codeLanguage,tags\n';
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = 'question_import_template.csv'; a.click();
        URL.revokeObjectURL(url);
    };

    const handleFile = (f) => { if (f && f.name.endsWith('.csv')) setFile(f); else toast.error('Only CSV files are accepted'); };
    const handleDrop = (e) => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files[0]); };

    const handleImport = async () => {
        if (!file) return;
        const fd = new FormData(); fd.append('file', file);
        try {
            const result = await importMut.mutateAsync(fd);
            setImportResult(result.data);
        } catch { /* handled by mutation onError */ }
    };

    return (
        <Modal isOpen={isOpen} onClose={closeModal} title="Bulk Import Questions" size="md"
            footer={<>
                <Button variant="outline" onClick={closeModal}>Cancel</Button>
                <Button disabled={!file} loading={importMut.isPending} onClick={handleImport}>Import</Button>
            </>}>
            <div className="space-y-6">
                {/* Step 1 */}
                <div>
                    <h4 className="text-sm font-semibold text-gray-800 mb-2">Step 1 — Download Template</h4>
                    <div className="flex items-start gap-3 p-4 rounded-xl bg-blue-50 border border-blue-100 mb-3">
                        <Info size={18} className="text-blue-500 mt-0.5 flex-shrink-0" />
                        <p className="text-sm text-blue-700">Download the CSV template and fill in your questions. Each row represents one question.</p>
                    </div>
                    <Button variant="outline" size="sm" icon={<Download size={14} />} onClick={downloadTemplate}>Download Template</Button>
                </div>

                {/* Step 2 */}
                <div>
                    <h4 className="text-sm font-semibold text-gray-800 mb-2">Step 2 — Upload File</h4>
                    {!file ? (
                        <div {...pressable(() => fileInputRef.current?.click(), 'Choose a CSV file')}
                            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                            onDragLeave={() => setDragOver(false)}
                            onDrop={handleDrop}
                            className={`flex flex-col items-center justify-center gap-3 py-10 px-6 rounded-xl border-2 border-dashed cursor-pointer transition-all duration-200 ${dragOver ? 'border-primary bg-primary-light' : 'border-gray-200 hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-soft)]'}`}>
                            <Upload size={36} className="text-gray-300" />
                            <p className="text-sm font-medium text-gray-600">Drag & drop your CSV file here</p>
                            <p className="text-xs text-gray-400">or click to browse</p>
                            <input ref={fileInputRef} type="file" accept=".csv" className="hidden"
                                onChange={(e) => handleFile(e.target.files[0])} />
                        </div>
                    ) : (
                        <div className="flex items-center justify-between p-4 rounded-xl bg-gray-50 border border-gray-200">
                            <div className="flex items-center gap-3">
                                <FileText size={20} className="text-primary" />
                                <div>
                                    <p className="text-sm font-medium text-gray-900">{file.name}</p>
                                    <p className="text-xs text-gray-400">{(file.size / 1024).toFixed(1)} KB</p>
                                </div>
                            </div>
                            <button onClick={() => setFile(null)} className="p-1.5 rounded-lg text-gray-400 hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] transition-colors">
                                <X size={16} />
                            </button>
                        </div>
                    )}
                </div>

                {/* Import Results */}
                {importResult && (
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 text-sm font-medium text-emerald-700">
                            <CheckCircle2 size={16} /> {importResult.imported} questions imported
                        </div>
                        {importResult.failed > 0 && (
                            <div className="flex items-center gap-2 text-sm font-medium text-red-600">
                                <XCircle size={16} /> {importResult.failed} rows failed
                            </div>
                        )}
                        {importResult.errors?.length > 0 && (
                            <div className="max-h-40 overflow-y-auto rounded-lg border border-red-100 bg-red-50 p-3 space-y-1">
                                {importResult.errors.map((e, i) => (
                                    <p key={i} className="text-xs text-red-700">Row {e.row}: {e.reason}</p>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </Modal>
    );
}