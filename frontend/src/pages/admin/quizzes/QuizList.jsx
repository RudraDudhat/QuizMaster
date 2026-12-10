import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
    Search, Plus, BookOpen, MoreVertical, Edit3, Copy, BarChart3,
    Trash2, Eye, Archive, Send, ListChecks, AlertTriangle, Trophy,
} from 'lucide-react';
import { getAllQuizzes, deleteQuiz, duplicateQuiz, updateQuizStatus } from '../../../api/quiz.api';
import {
    formatDate, formatDuration,
    getStatusColor, truncateText,
} from '../../../utils/formatters';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import Input from '../../../components/common/Input';
import Select from '../../../components/common/Select';
import Modal from '../../../components/common/Modal';
import Pagination from '../../../components/common/Pagination';
import EmptyState from '../../../components/common/EmptyState';
import Card from '../../../components/ui/Card';
import Table from '../../../components/ui/Table';
import Dropdown from '../../../components/ui/Dropdown';
import { friendlyError } from '../../../utils/errors';
import pressable from '../../../utils/pressable';
import PageHeader, { FIELD, CARD, CHIP, CHIP_TONE } from '../../../components/layout/PageHeader';

/* ─── difficulty colors ─── */
const difficultyVariant = { EASY: 'success', MEDIUM: 'warning', HARD: 'danger' };
const typeVariant = { PRACTICE: 'info', GRADED: 'default', SURVEY: 'warning' };

export default function QuizList() {
    const navigate = useNavigate();

    /* ─── state ─── */
    const [page, setPage] = useState(0);
    const [statusFilter, setStatusFilter] = useState('');
    const [search, setSearch] = useState('');
    const [deleteModal, setDeleteModal] = useState({ open: false, uuid: null, title: '' });

    /* ─── data ─── */
    const { data: response, isLoading, refetch } = useQuery({
        queryKey: ['admin-quizzes', page, statusFilter],
        queryFn: () => getAllQuizzes({ page, size: 20, status: statusFilter || undefined }),
        staleTime: 30_000,
        keepPreviousData: true,
    });

    const quizzes = response?.data?.content ?? [];
    const totalPages = response?.data?.totalPages ?? 0;
    const totalElements = response?.data?.totalElements ?? 0;

    /* ─── client-side search filter ─── */
    const filtered = search
        ? quizzes.filter((q) => q.title.toLowerCase().includes(search.toLowerCase()))
        : quizzes;

    /* ─── mutations ─── */
    const deleteMut = useMutation({
        mutationFn: (uuid) => deleteQuiz(uuid),
        onSuccess: () => {
            toast.success('Quiz deleted successfully');
            setDeleteModal({ open: false, uuid: null, title: '' });
            refetch();
        },
        onError: (err) => toast.error(friendlyError(err, "Couldn't delete quiz. Try again.")),
    });

    const duplicateMut = useMutation({
        mutationFn: (uuid) => duplicateQuiz(uuid),
        onSuccess: (result) => {
            toast.success('Quiz duplicated successfully');
            navigate('/admin/quizzes/' + result.data.uuid + '/edit');
        },
        onError: () => toast.error('Failed to duplicate quiz'),
    });

    const statusMut = useMutation({
        mutationFn: ({ uuid, status }) => updateQuizStatus(uuid, status),
        onSuccess: () => {
            toast.success('Quiz status updated');
            refetch();
        },
        onError: (err) => toast.error(friendlyError(err, "Couldn't update status. Try again.")),
    });

    /* ─── dropdown items builder ─── */
    function actionsFor(quiz) {
        const items = [
            { label: 'Edit quiz', icon: <Edit3 size={14} />, onClick: () => navigate(`/admin/quizzes/${quiz.uuid}/edit`) },
            { label: 'Questions', icon: <ListChecks size={14} />, onClick: () => navigate(`/admin/quizzes/${quiz.uuid}/questions`) },
            { label: 'Leaderboard', icon: <Trophy size={14} />, onClick: () => navigate(`/admin/quizzes/${quiz.uuid}/leaderboard`) },
            { label: 'Analytics', icon: <BarChart3 size={14} />, onClick: () => navigate(`/admin/analytics?tab=quizzes&quiz=${quiz.uuid}`) },
            { label: 'Duplicate', icon: <Copy size={14} />, onClick: () => duplicateMut.mutate(quiz.uuid) },
            { divider: true },
        ];

        if (quiz.status === 'DRAFT') {
            items.push({ label: 'Publish', icon: <Send size={14} />, onClick: () => statusMut.mutate({ uuid: quiz.uuid, status: 'PUBLISHED' }) });
        }
        if (quiz.status === 'PUBLISHED') {
            items.push({ label: 'Close quiz', icon: <Archive size={14} />, danger: true, onClick: () => statusMut.mutate({ uuid: quiz.uuid, status: 'ARCHIVED' }) });
        }
        if (quiz.status === 'ARCHIVED') {
            // The backend only lets an archived quiz go back to draft; it can
            // be published again from there.
            items.push({ label: 'Restore as draft', icon: <Send size={14} />, onClick: () => statusMut.mutate({ uuid: quiz.uuid, status: 'DRAFT' }) });
        }

        items.push({ divider: true });
        items.push({
            label: 'Delete', icon: <Trash2 size={14} />, danger: true,
            onClick: () => setDeleteModal({ open: true, uuid: quiz.uuid, title: quiz.title }),
        });

        return items;
    }

    const STATUS = {
        PUBLISHED: ['Published', CHIP_TONE.mint], DRAFT: ['Draft', CHIP_TONE.grey], SCHEDULED: ['Scheduled', CHIP_TONE.grey],
        ARCHIVED: ['Closed', CHIP_TONE.amber], CLOSED: ['Closed', CHIP_TONE.amber],
    };
    const word = (v) => (v ? v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ') : '');
    const COLS = 'minmax(0, 3fr) 110px 100px 90px 110px 110px 44px';
    const hasFilter = !!(search || statusFilter);

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Quizzes" subtitle={`${Number(totalElements).toLocaleString()} quiz${totalElements === 1 ? '' : 'zes'}`} />

            <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="quiz-search" className="sr-only">Search quizzes</label>
                <input id="quiz-search" type="search" placeholder="Search quizzes" value={search} onChange={(e) => setSearch(e.target.value)}
                    className={`${FIELD} flex-[1_1_240px] max-w-[400px]`} />
                <select aria-label="Status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }} className={FIELD}>
                    <option value="">All statuses</option>
                    <option value="PUBLISHED">Published</option>
                    <option value="DRAFT">Draft</option>
                    <option value="SCHEDULED">Scheduled</option>
                    <option value="ARCHIVED">Closed</option>
                </select>
                <div className="ml-auto"><Button onClick={() => navigate('/admin/quizzes/create')}>Create quiz</Button></div>
            </div>

            {!isLoading && filtered.length === 0 ? (
                <div className={`${CARD} p-8`}>
                    <EmptyState icon={<BookOpen size={48} />}
                        title={hasFilter ? 'No quizzes match' : 'No quizzes yet'}
                        description={hasFilter ? 'Try a different search or status.' : 'Create your first quiz, then add questions to it.'}
                        action={hasFilter ? undefined : { label: 'Create quiz', onClick: () => navigate('/admin/quizzes/create') }} />
                </div>
            ) : (
                <section className={`${CARD}`}>
                    <div className="relative overflow-x-auto lg:overflow-visible">
                        <div className="min-w-[820px]" role="table" aria-label="Quizzes">
                            <div role="row" className="grid items-center gap-4 border-b border-[var(--color-border)] px-5 py-3 text-xs font-semibold text-[var(--color-text-secondary)]" style={{ gridTemplateColumns: COLS }}>
                                <span>Quiz</span><span>Status</span><span>Questions</span><span>Marks</span><span>Time limit</span><span>Created</span><span />
                            </div>
                            {isLoading ? Array.from({ length: 6 }).map((_, i) => (
                                <div key={i} className="border-b border-[var(--color-border-soft)] px-5 py-3.5"><div className="skeleton h-9 rounded-md" /></div>
                            )) : filtered.map((q) => {
                                const [label, tone] = STATUS[q.status] ?? [word(q.status), CHIP_TONE.grey];
                                return (
                                    <div key={q.uuid} role="row"
                                        {...pressable((event) => {
                                            if (event?.target?.closest?.('button, a, [role="menu"]')) return;
                                            navigate(`/admin/quizzes/${q.uuid}/edit`);
                                        }, `Edit ${q.title}`)}
                                        className="qm-row grid min-h-[64px] cursor-pointer items-center gap-4 border-b border-[var(--color-border-soft)] px-5 py-2 last:border-b-0"
                                        style={{ gridTemplateColumns: COLS }}>
                                        <span className="flex min-w-0 flex-col">
                                            <span className="truncate font-semibold">{q.title}</span>
                                            <span className="truncate text-[13px] text-[var(--color-text-secondary)]">
                                                {[q.categoryName, word(q.difficulty), ...(q.assignedGroups ?? []).map((g) => g.name ?? g)].filter(Boolean).join(' · ') || 'No category'}
                                            </span>
                                        </span>
                                        <span><span className={`${CHIP} ${tone}`}>{label}</span></span>
                                        <span>{q.questionCount ?? 0}</span>
                                        <span>{q.totalMarks ?? '—'}</span>
                                        <span>{q.timeLimitSeconds ? `${Math.round(q.timeLimitSeconds / 60)} min` : 'No limit'}</span>
                                        <span className="text-[var(--color-text-secondary)]">{formatDate(q.createdAt)}</span>
                                        <Dropdown
                                            trigger={<button type="button" aria-label={`Actions for ${q.title}`} className="qm-icon-btn flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg-card)]"><MoreVertical size={16} /></button>}
                                            items={actionsFor(q)} />
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </section>
            )}

            {/* ─── Pagination ─── */}
            <Pagination
                currentPage={page}
                totalPages={totalPages}
                totalElements={totalElements}
                onPageChange={(p) => setPage(p)}
            />

            {/* ─── Delete Modal ─── */}
            <Modal
                isOpen={deleteModal.open}
                onClose={() => setDeleteModal({ open: false, uuid: null, title: '' })}
                title="Delete Quiz"
                size="sm"
                footer={
                    <>
                        <Button
                            variant="outline"
                            onClick={() => setDeleteModal({ open: false, uuid: null, title: '' })}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="danger"
                            loading={deleteMut.isPending}
                            onClick={() => deleteMut.mutate(deleteModal.uuid)}
                        >
                            Delete
                        </Button>
                    </>
                }
            >
                <div className="text-center">
                    <div className="mx-auto w-12 h-12 rounded-full bg-[var(--color-block-red)] border-2 border-[var(--color-border)] shadow-brutal-xs flex items-center justify-center mb-4">
                        <AlertTriangle size={24} className="text-[var(--color-danger)]" />
                    </div>
                    <p className="text-sm text-[var(--color-text-secondary)] mb-2">
                        Are you sure you want to delete:
                    </p>
                    <p className="font-semibold text-[var(--color-text-primary)] mb-3">
                        {deleteModal.title}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                        This action cannot be undone. All questions linked to this quiz will be unlinked.
                    </p>
                </div>
            </Modal>
        </div>
    );
}
