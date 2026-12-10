import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CARD, CHIP, CHIP_TONE } from '../../../components/layout/PageHeader';
import toast from 'react-hot-toast';
import {
    ArrowLeft,
    CheckCircle,
    ClipboardList,
    MoreVertical,
    RotateCcw,
    TrendingUp,
    UserCheck,
    UserX,
    Users,
    Zap,
} from 'lucide-react';

import { getStudentDetail, resetAttempts, suspendStudent } from '../../../api/student.api';
import {
    formatDate,
    formatDateTime,
    formatDuration,
    formatPercentage,
    formatScore,
    getStatusColor,
    truncateText,
} from '../../../utils/formatters';

import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import Card from '../../../components/ui/Card';
import Tabs from '../../../components/ui/Tabs';
import Table from '../../../components/ui/Table';
import Pagination from '../../../components/common/Pagination';
import useClientPagination from '../../../hooks/useClientPagination';
import Dropdown from '../../../components/ui/Dropdown';
import Avatar from '../../../components/ui/Avatar';
import EmptyState from '../../../components/common/EmptyState';
import Modal from '../../../components/common/Modal';
import Textarea from '../../../components/common/Textarea';
import { friendlyError } from '../../../utils/errors';

function statusToBarColor(value) {
    const v = Number(value ?? 0);
    if (v >= 70) return 'bg-emerald-500';
    if (v >= 50) return 'bg-amber-500';
    return 'bg-red-500';
}

function MiniBar({ value }) {
    const v = Math.max(0, Math.min(100, Number(value ?? 0)));
    return (
        <div className="mt-1.5 h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
            <div
                className={`h-full rounded-full ${statusToBarColor(v)} transition-[width] duration-300`}
                style={{ width: `${v}%` }}
            />
        </div>
    );
}

function Skeleton({ className = '' }) {
    return <div className={`skeleton ${className}`} />;
}

function hashToIndex(str, mod) {
    let hash = 0;
    for (let i = 0; i < (str || '').length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
    return Math.abs(hash) % mod;
}

function GroupInitial({ name }) {
    const colors = [
        'bg-indigo-500',
        'bg-rose-500',
        'bg-amber-500',
        'bg-teal-500',
        'bg-violet-500',
        'bg-cyan-500',
        'bg-emerald-500',
        'bg-pink-500',
    ];
    const idx = hashToIndex(name, colors.length);
    const initial = (name || '?').trim()?.[0]?.toUpperCase?.() ?? '?';
    return (
        <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold shadow-sm ${colors[idx]}`}>
            {initial}
        </div>
    );
}

export default function StudentDetail() {
    const navigate = useNavigate();
    const { userUuid } = useParams();

    const [resetModal, setResetModal] = useState({ open: false, quizUuid: null, quizTitle: '' });
    const [suspendModal, setSuspendModal] = useState({ open: false });
    const [activeTab, setActiveTab] = useState('attempts');

    const [reason, setReason] = useState('');

    const closeSuspendModal = () => {
        setSuspendModal({ open: false });
        setReason('');
    };

    const { data: response, isLoading, isError, refetch } = useQuery({
        queryKey: ['student-detail', userUuid],
        queryFn: () => getStudentDetail(userUuid),
        staleTime: 30_000,
    });

    const student = response?.data;

    const resetMutation = useMutation({
        // Reset is keyed by the student's email in the microservices API.
        mutationFn: ({ quizUuid }) => resetAttempts(student?.email, { quizUuid }),
        onSuccess: (result) => {
            toast.success(`${result?.data?.resetCount ?? 0} attempt(s) reset for ${result?.data?.quizTitle ?? ''}`);
            refetch();
            setResetModal({ open: false, quizUuid: null, quizTitle: '' });
        },
        onError: (error) => {
            toast.error(friendlyError(error, "Couldn't reset attempts. Try again."));
        },
    });

    const statusMutation = useMutation({
        mutationFn: ({ isActive, reason: r }) => suspendStudent(userUuid, { isActive, reason: r }),
        onSuccess: () => {
            toast.success(student?.isActive ? 'Student suspended' : 'Student reinstated');
            refetch();
            closeSuspendModal();
        },
        onError: () => {
            toast.error('Failed to update student status');
        },
    });

    const tabs = useMemo(
        () => [
            { key: 'attempts', label: 'Recent Attempts', count: student?.recentAttempts?.length ?? 0 },
            { key: 'groups', label: 'Group Memberships', count: student?.groupMemberships?.length ?? 0 },
        ],
        [student?.recentAttempts?.length, student?.groupMemberships?.length]
    );

    const attemptColumns = useMemo(
        () => [
            {
                key: 'quiz',
                label: 'Quiz',
                render: (attempt) => {
                    if (attempt?.__skeleton) return <div className="skeleton h-4 w-52 rounded" />;
                    return (
                        <div className="min-w-[220px]" title={attempt?.quizTitle}>
                            <div className="font-semibold text-gray-900">
                                {truncateText(attempt?.quizTitle ?? '', 40)}
                            </div>
                        </div>
                    );
                },
            },
            {
                key: 'attemptNumber',
                label: 'Attempt #',
                width: '110px',
                render: (attempt) => {
                    if (attempt?.__skeleton) return <div className="skeleton h-4 w-16 rounded mx-auto" />;
                    return (
                        <span className="font-medium text-gray-800">
                            {attempt?.attemptNumber != null ? `#${attempt.attemptNumber}` : '—'}
                        </span>
                    );
                },
            },
            {
                key: 'score',
                label: 'Score',
                width: '130px',
                render: (attempt) => {
                    if (attempt?.__skeleton) return <div className="skeleton h-4 w-20 rounded mx-auto" />;
                    return (
                        <span className="font-semibold text-gray-900">
                            {formatScore(attempt?.marksObtained ?? 0, attempt?.totalMarksPossible ?? 0)}
                        </span>
                    );
                },
            },
            {
                key: 'percentage',
                label: 'Percentage',
                width: '150px',
                render: (attempt) => {
                    if (attempt?.__skeleton) return <div className="skeleton h-10 w-28 rounded" />;
                    return (
                        <div className="min-w-[130px]">
                            <div className="font-semibold text-gray-900">
                                {formatPercentage(attempt?.percentage ?? 0)}
                            </div>
                            <MiniBar value={attempt?.percentage ?? 0} />
                        </div>
                    );
                },
            },
            {
                key: 'result',
                label: 'Result',
                width: '110px',
                render: (attempt) => {
                    if (attempt?.__skeleton) return <div className="skeleton h-6 w-20 rounded-full mx-auto" />;
                    return attempt?.isPassed ? (
                        <Badge variant="success">Passed</Badge>
                    ) : (
                        <Badge variant="danger">Failed</Badge>
                    );
                },
            },
            {
                key: 'status',
                label: 'Status',
                width: '140px',
                render: (attempt) => {
                    if (attempt?.__skeleton) return <div className="skeleton h-6 w-24 rounded-full mx-auto" />;
                    if (!attempt?.status) return <span className="text-sm text-gray-500">—</span>;
                    return (
                        <Badge variant={getStatusColor(attempt.status)}>
                            {attempt.status === 'AUTO_SUBMITTED' ? 'Auto-submitted' : attempt.status === 'SUBMITTED' ? 'Submitted' : attempt.status}
                        </Badge>
                    );
                },
            },
            {
                key: 'timeTakenSeconds',
                label: 'Time Taken',
                width: '130px',
                render: (attempt) => {
                    if (attempt?.__skeleton) return <div className="skeleton h-4 w-16 rounded mx-auto" />;
                    return (
                        <span className="text-sm text-gray-700">
                            {attempt?.timeTakenSeconds != null ? formatDuration(attempt.timeTakenSeconds) : '—'}
                        </span>
                    );
                },
            },
            {
                key: 'submittedAt',
                label: 'Submitted',
                width: '220px',
                render: (attempt) => {
                    if (attempt?.__skeleton) return <div className="skeleton h-4 w-44 rounded" />;
                    // This list only contains finished attempts, so there is no "in progress" case.
                    const when = attempt?.submittedAt ?? attempt?.gradedAt;
                    if (!when) return <span className="text-sm text-gray-500">—</span>;
                    return <div className="text-sm text-gray-700">{formatDateTime(when)}</div>;
                },
            },
            {
                key: 'actions',
                label: 'Actions',
                align: 'right',
                width: '84px',
                render: (attempt) => {
                    if (attempt?.__skeleton) return <div className="skeleton h-8 w-10 rounded ml-auto" />;
                    return (
                        <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                            <Dropdown
                                trigger={
                                    <button
                                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-text-primary)] transition-colors shadow-sm"
                                        aria-label="Actions"
                                        type="button"
                                    >
                                        <MoreVertical size={16} />
                                    </button>
                                }
                                items={[
                                    {
                                        label: 'Reset Attempts for this Quiz',
                                        icon: <RotateCcw size={16} />,
                                        onClick: () =>
                                            setResetModal({
                                                open: true,
                                                quizUuid: attempt?.quizUuid,
                                                quizTitle: attempt?.quizTitle ?? '',
                                            }),
                                    },
                                ]}
                            />
                        </div>
                    );
                },
            },
        ],
        [navigate]
    );

    const attempts = student?.recentAttempts ?? [];
    const attemptTableData = useMemo(() => {
        if (isLoading) {
            return Array.from({ length: 5 }).map((_, i) => ({ uuid: `sk-a-${i}`, __skeleton: true }));
        }
        return attempts;
    }, [isLoading, attempts]);
    const attemptPager = useClientPagination(attemptTableData, 10);
    const openAttempt = (a) => {
        if (a?.__skeleton) return;
        const id = a?.attemptUuid ?? a?.uuid;
        if (id) navigate(`/admin/attempts/${id}`);
        else if (a?.quizUuid) navigate(`/admin/quizzes/${a.quizUuid}/questions`);
    };

    const groups = student?.groupMemberships ?? [];

    if (isError) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center px-4">
                <Card padding="lg" className="max-w-lg w-full text-center">
                    <div className="mx-auto w-16 h-16 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center">
                        <UserX size={40} className="text-red-500" />
                    </div>
                    <h2 className="mt-4 text-xl font-bold text-gray-900">Student not found</h2>
                    <p className="mt-2 text-sm text-gray-500">
                        This student may have been deleted or the link is invalid.
                    </p>
                    <div className="mt-6 flex justify-center">
                        <Button variant="primary" onClick={() => navigate('/admin/students')} icon={<ArrowLeft size={16} />}>
                            Back to Students
                        </Button>
                    </div>
                </Card>
            </div>
        );
    }

    const ACOLS = 'minmax(0, 2fr) 96px 56px 118px 96px';
    const statCard = (label, value) => (
        <div className={`${CARD} flex flex-col gap-2 p-5`}>
            <span className="font-medium text-[var(--color-text-secondary)]">{label}</span>
            <span className="font-display text-[26px] font-semibold leading-none">{value}</span>
        </div>
    );
    // The server counts graded attempts as totalQuizzesTaken; there is no separate attempts total.
    const taken = Number(student?.totalQuizzesTaken ?? 0);
    const best = attempts.reduce((m, x) => Math.max(m, x.percentage ?? 0), 0);
    const since = student?.createdAt ? new Date(student.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : null;

    return (
        <div className="flex flex-col gap-5">
            <header className="flex flex-col justify-center gap-1">
                <Link to="/admin/students" className="inline-flex min-h-[28px] items-center self-start font-medium no-underline">Back to students</Link>
                <h1 className="flex flex-wrap items-center gap-3">
                    <span className="truncate">{isLoading ? 'Student' : student?.fullName}</span>
                    {!isLoading && <span className={`${CHIP} ${student?.isActive ? CHIP_TONE.mint : CHIP_TONE.red} font-sans`}>{student?.isActive ? 'Active' : 'Suspended'}</span>}
                </h1>
                <p className="truncate text-[var(--color-text-secondary)]">
                    {isLoading ? ' ' : `${student?.email}${since ? ` · registered ${since}` : ''}${student?.lastLoginAt ? ` · last seen ${formatDate(student.lastLoginAt)}` : ''}`}
                </p>
            </header>

            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(170px, 100%), 1fr))' }}>
                {isLoading ? Array.from({ length: 5 }).map((_, i) => <div key={i} className={`${CARD} skeleton h-[92px]`} />) : (
                    <>
                        {statCard('Graded attempts', taken)}
                        {statCard('Passed', taken ? `${student?.totalQuizzesPassed ?? 0} of ${taken}` : '—')}
                        {statCard('Pass rate', taken ? formatPercentage(student?.passRate ?? 0) : '—')}
                        {statCard('Average score', taken ? formatPercentage(student?.averageScore ?? 0) : '—')}
                        {statCard('Best score', taken ? formatPercentage(student?.bestScore ?? best) : '—')}
                    </>
                )}
            </div>

            <div className="flex flex-wrap items-start gap-6">
                <section className={`${CARD} min-w-0 flex-[3_1_520px] overflow-hidden`}>
                    <h2 className="px-5 pb-3 pt-5 text-lg">Recent attempts</h2>
                    {isLoading ? <div className="skeleton mx-5 mb-5 h-48 rounded-md" /> : attempts.length === 0 ? (
                        <p className="border-t border-[var(--color-border)] px-5 py-4 text-[var(--color-text-secondary)]">This student has not taken a quiz yet.</p>
                    ) : (
                        <>
                            <div className="overflow-x-auto">
                                <div className="min-w-[560px]" role="table" aria-label="Attempts">
                                    <div role="row" className="grid items-center gap-4 border-y border-[var(--color-border)] px-5 py-3 text-xs font-semibold text-[var(--color-text-secondary)]" style={{ gridTemplateColumns: ACOLS }}>
                                        <span>Quiz</span><span>Date</span><span>Score</span><span>Result</span><span />
                                    </div>
                                    {attemptPager.pageItems.map((at, i) => {
                                        const pending = at.status === 'PENDING_REVIEW' || (at.isPassed == null && at.status !== 'IN_PROGRESS');
                                        const auto = at.status === 'AUTO_SUBMITTED';
                                        return (
                                            <div key={at.attemptUuid ?? at.uuid ?? i} role="row" className="grid min-h-[60px] items-center gap-4 border-b border-[var(--color-border-soft)] px-5 py-2" style={{ gridTemplateColumns: ACOLS }}>
                                                <span className="flex min-w-0 flex-col">
                                                    <span className="truncate font-semibold" title={at.quizTitle}>{at.quizTitle}</span>
                                                    <span className={`truncate text-[13px] ${auto ? 'text-[var(--color-danger)]' : 'text-[var(--color-text-secondary)]'}`}>
                                                        {auto ? 'Auto-submitted' : `Attempt ${at.attemptNumber ?? 1}`}{at.timeTakenSeconds != null ? ` · ${formatDuration(at.timeTakenSeconds)}` : ''}
                                                    </span>
                                                </span>
                                                <span className="text-[var(--color-slate)]">{formatDate(at.submittedAt)}</span>
                                                <span className="font-semibold">{pending ? '—' : `${Math.round(at.percentage ?? 0)}%`}</span>
                                                <span>
                                                    <span className={`${CHIP} ${pending ? CHIP_TONE.amber : at.isPassed ? CHIP_TONE.mint : CHIP_TONE.red}`}>
                                                        {pending ? 'Awaiting grade' : at.isPassed ? 'Passed' : 'Failed'}
                                                    </span>
                                                </span>
                                                <span className="flex items-center justify-end gap-3">
                                                    {at.quizUuid && (
                                                        <button type="button" className="qm-link text-[13px] font-medium text-[var(--color-text-secondary)]"
                                                            onClick={() => setResetModal({ open: true, quizUuid: at.quizUuid, quizTitle: at.quizTitle })}>Reset</button>
                                                    )}
                                                    <button type="button" className="qm-link min-h-[44px] font-semibold text-[var(--color-primary)]" onClick={() => openAttempt(at)}>Open</button>
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                            <div className="px-5 py-3">
                                <Pagination currentPage={attemptPager.page} totalPages={attemptPager.totalPages} totalElements={attemptPager.totalElements} onPageChange={attemptPager.setPage} />
                            </div>
                        </>
                    )}
                </section>

                <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
                    <section className={`${CARD} flex flex-col gap-3 p-[22px]`}>
                        <h2 className="text-base">Groups</h2>
                        {groups.length === 0 ? <p className="text-[var(--color-text-secondary)]">Not in a group yet.</p> : groups.map((g) => (
                            <span key={g.groupUuid ?? g.uuid ?? g.name ?? g.groupName} className="rounded-[10px] bg-[var(--color-bg-page)] px-3.5 py-2.5 font-medium">{g.groupName ?? g.name}</span>
                        ))}
                        <Button variant="outline" className="w-full" onClick={() => navigate('/admin/groups')}>Manage groups</Button>
                    </section>
                    <section className={`${CARD} flex flex-col gap-3 p-[22px]`}>
                        <h2 className="text-base">Account</h2>
                        <p className="text-[var(--color-text-secondary)]">
                            {student?.isActive
                                ? 'A suspended student cannot sign in or take quizzes. Their results are kept.'
                                : 'This student is suspended and cannot sign in. Their results are kept.'}
                        </p>
                        <button type="button" disabled={isLoading} onClick={() => setSuspendModal({ open: true })}
                            className={`h-11 w-full rounded-[10px] border bg-[var(--color-bg-card)] font-semibold ${student?.isActive ? 'border-[var(--color-red-line)] text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]' : 'border-[var(--color-primary)] text-[var(--color-primary)] hover:bg-[var(--color-primary-light)]'}`}>
                            {student?.isActive ? 'Suspend student' : 'Reinstate student'}
                        </button>
                    </section>
                </aside>
            </div>

            <Modal
                isOpen={resetModal.open}
                onClose={() => setResetModal({ open: false, quizUuid: null, quizTitle: '' })}
                title="Reset Quiz Attempts"
                size="sm"
                footer={
                    <>
                        <Button variant="outline" onClick={() => setResetModal({ open: false, quizUuid: null, quizTitle: '' })}>
                            Cancel
                        </Button>
                        <Button
                            variant="danger"
                            loading={resetMutation.isPending}
                            onClick={() => resetMutation.mutate({ quizUuid: resetModal?.quizUuid })}
                        >
                            Reset Attempts
                        </Button>
                    </>
                }
            >
                <div className="flex flex-col items-center text-center gap-3">
                    <div className="w-16 h-16 rounded-2xl bg-[var(--color-block-amber)] border-2 border-[var(--color-border)] shadow-brutal-xs flex items-center justify-center">
                        <RotateCcw size={44} className="text-[var(--color-warning)]" />
                    </div>
                    <div className="space-y-2">
                        <p className="text-sm text-[var(--color-text-secondary)]">Reset all attempts for:</p>
                        <p className="text-base font-bold text-[var(--color-text-primary)]">{resetModal?.quizTitle}</p>
                        <p className="text-sm text-[var(--color-text-muted)]">Student: {student?.fullName}</p>
                    </div>
                    <div className="mt-1 w-full rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-block-red)] p-4 text-left shadow-brutal-xs">
                        <p className="text-sm font-semibold text-[var(--color-danger)]">Warning</p>
                        <p className="mt-1 text-sm text-[var(--color-text-primary)]">
                            All attempts for this quiz will be invalidated. The student will be able to retake the quiz
                            from the beginning. This cannot be undone.
                        </p>
                    </div>
                </div>
            </Modal>

            <Modal
                isOpen={suspendModal.open}
                onClose={() => closeSuspendModal()}
                title={student?.isActive ? 'Suspend Student' : 'Reinstate Student'}
                size="sm"
                footer={
                    <>
                        <Button variant="outline" onClick={() => closeSuspendModal()}>
                            Cancel
                        </Button>
                        {student?.isActive ? (
                            <Button
                                variant="danger"
                                loading={statusMutation.isPending}
                                onClick={() => statusMutation.mutate({ isActive: false, reason: reason || undefined })}
                            >
                                Suspend
                            </Button>
                        ) : (
                            <Button
                                variant="primary"
                                loading={statusMutation.isPending}
                                onClick={() => statusMutation.mutate({ isActive: true, reason: null })}
                            >
                                Reinstate
                            </Button>
                        )}
                    </>
                }
            >
                <div className="flex flex-col items-center text-center gap-3">
                    <div
                        className={`w-16 h-16 rounded-2xl border-2 border-[var(--color-border)] shadow-brutal-xs flex items-center justify-center ${student?.isActive ? 'bg-[var(--color-block-red)]' : 'bg-[var(--color-block-mint)]'}`}
                    >
                        {student?.isActive ? (
                            <UserX size={44} className="text-[var(--color-danger)]" />
                        ) : (
                            <UserCheck size={44} className="text-[var(--color-success)]" />
                        )}
                    </div>

                    {student?.isActive ? (
                        <div className="space-y-2">
                            <p className="text-sm text-[var(--color-text-secondary)]">Are you sure you want to suspend:</p>
                            <p className="text-base font-bold text-[var(--color-text-primary)]">{student?.fullName}</p>
                            <p className="text-sm text-[var(--color-text-muted)]">
                                They will lose access immediately and all active sessions will be terminated.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <p className="text-base font-semibold text-[var(--color-text-primary)]">Reinstate this student?</p>
                            <p className="text-base font-bold text-[var(--color-text-primary)]">{student?.fullName}</p>
                            <p className="text-sm text-[var(--color-text-muted)]">They will regain full access to the platform.</p>
                        </div>
                    )}

                    {student?.isActive && (
                        <div className="w-full pt-2">
                            <Textarea
                                name="suspend-reason-detail"
                                rows={2}
                                placeholder="Reason for suspension (optional)"
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                            />
                        </div>
                    )}
                </div>
            </Modal>
        </div>
    );
}
