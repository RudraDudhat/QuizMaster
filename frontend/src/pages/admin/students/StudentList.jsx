import { useEffect, useMemo, useState } from 'react';
import pressable from '../../../utils/pressable';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { MoreVertical, Search, UserCheck, UserX, Users } from 'lucide-react';

import { getAllStudents, suspendStudent } from '../../../api/student.api';
import { formatDate, formatPercentage } from '../../../utils/formatters';

import Button from '../../../components/common/Button';
import Input from '../../../components/common/Input';
import Select from '../../../components/common/Select';
import Textarea from '../../../components/common/Textarea';
import Modal from '../../../components/common/Modal';
import EmptyState from '../../../components/common/EmptyState';
import Pagination from '../../../components/common/Pagination';

import Card from '../../../components/ui/Card';
import Table from '../../../components/ui/Table';
import Dropdown from '../../../components/ui/Dropdown';
import Avatar from '../../../components/ui/Avatar';
import Badge from '../../../components/common/Badge';

function statusToBarColor(value) {
    const v = Number(value ?? 0);
    if (v >= 70) return 'bg-[var(--color-success)]';
    if (v >= 50) return 'bg-[var(--color-warning)]';
    return 'bg-[var(--color-danger)]';
}

function MiniBar({ value }) {
    const v = Math.max(0, Math.min(100, Number(value ?? 0)));
    return (
        <div className="mt-1.5 h-1.5 w-full rounded-full bg-[var(--color-bg-subtle)] overflow-hidden">
            <div
                className={`h-full rounded-full ${statusToBarColor(v)} transition-[width] duration-300`}
                style={{ width: `${v}%` }}
            />
        </div>
    );
}

export default function StudentList() {
    const navigate = useNavigate();

    const [page, setPage] = useState(0);
    const [keyword, setKeyword] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [suspendModal, setSuspendModal] = useState({
        open: false,
        userUuid: null,
        fullName: '',
        isActive: true,
    });

    const [searchInput, setSearchInput] = useState('');
    const [reason, setReason] = useState('');

    useEffect(() => {
        const t = setTimeout(() => {
            setPage(0);
            setKeyword(searchInput);
        }, 400);
        return () => clearTimeout(t);
    }, [searchInput]);

    const closeSuspendModal = () => {
        setSuspendModal({ open: false, userUuid: null, fullName: '', isActive: true });
        setReason('');
    };

    const { data: response, isLoading, refetch } = useQuery({
        queryKey: ['admin-students', page, keyword],
        queryFn: () => getAllStudents({ page, size: 20, keyword }),
        staleTime: 30_000,
        keepPreviousData: true,
    });

    const students = response?.data?.content ?? [];
    const totalPages = response?.data?.totalPages ?? 0;
    const totalElements = response?.data?.totalElements ?? 0;

    const filteredStudents = useMemo(() => {
        if (!statusFilter) return students;
        return students.filter((s) =>
            statusFilter === 'active' ? s?.isActive === true : s?.isActive === false
        );
    }, [students, statusFilter]);

    const activeCount = useMemo(
        () => students.filter((s) => s?.isActive === true).length,
        [students]
    );
    const suspendedCount = useMemo(
        () => students.filter((s) => s?.isActive === false).length,
        [students]
    );

    const statusMutation = useMutation({
        mutationFn: ({ userUuid, payload }) => suspendStudent(userUuid, payload),
        onSuccess: (result) => {
            toast.success(
                result?.data?.isActive
                    ? `${result?.data?.fullName} reinstated successfully`
                    : `${result?.data?.fullName} suspended successfully`
            );
            refetch();
            closeSuspendModal();
        },
        onError: (error) => {
            toast.error(error?.response?.data?.message || 'Failed to update student status');
        },
    });

    const columns = useMemo(
        () => [
            {
                key: 'student',
                label: 'Student',
                render: (student) => {
                    if (student?.__skeleton) {
                        return (
                            <div className="flex items-center gap-3">
                                <div className="skeleton h-8 w-8 rounded-full" />
                                <div className="min-w-0 flex-1">
                                    <div className="skeleton h-4 w-40 rounded" />
                                    <div className="mt-1.5 skeleton h-3 w-52 rounded" />
                                </div>
                            </div>
                        );
                    }

                    return (
                        <div
                            {...pressable(() => navigate(`/admin/students/${student?.uuid}`), `Open ${student?.fullName}`)}
                            className="flex items-center gap-3 min-w-[170px] max-w-[250px] qm-link rounded-lg"
                        >
                            <Avatar name={student?.fullName} size="sm" />
                            <div className="min-w-0">
                                <div className="font-semibold text-[var(--color-text-primary)] truncate" title={student?.fullName}>
                                    {student?.fullName}
                                </div>
                                <div className="text-xs text-[var(--color-text-secondary)] truncate" title={student?.email}>{student?.email}</div>
                            </div>
                        </div>
                    );
                },
            },
            {
                key: 'status',
                label: 'Status',
                render: (student) => {
                    if (student?.__skeleton) return <div className="skeleton h-6 w-20 rounded-full" />;
                    return student?.isActive ? (
                        <Badge variant="success">Active</Badge>
                    ) : (
                        <Badge variant="danger">Suspended</Badge>
                    );
                },
            },
            {
                key: 'attempts',
                label: 'Attempts',
                align: 'center',
                render: (student) => {
                    if (student?.__skeleton) return <div className="skeleton h-5 w-10 rounded mx-auto" />;
                    return <span className="font-semibold text-[var(--color-text-primary)]">{student?.totalAttempts ?? 0}</span>;
                },
            },
            {
                key: 'avgScore',
                label: 'Avg Score',
                render: (student) => {
                    if (student?.__skeleton) return <div className="skeleton h-8 w-24 rounded" />;
                    if (!student?.totalAttempts) return <span className="text-[var(--color-text-muted)]">—</span>;
                    return (
                        <div className="w-24">
                            <div className="text-sm font-semibold text-[var(--color-text-primary)]">
                                {formatPercentage(student?.averageScore ?? 0)}
                            </div>
                            <MiniBar value={student?.averageScore ?? 0} />
                        </div>
                    );
                },
            },
            {
                key: 'passRate',
                label: 'Pass Rate',
                render: (student) => {
                    if (student?.__skeleton) return <div className="skeleton h-8 w-24 rounded" />;
                    if (!student?.totalAttempts) return <span className="text-[var(--color-text-muted)]">—</span>;
                    return (
                        <div className="w-24">
                            <div className="text-sm font-semibold text-[var(--color-text-primary)]">
                                {formatPercentage(student?.passRate ?? 0)}
                            </div>
                            <MiniBar value={student?.passRate ?? 0} />
                        </div>
                    );
                },
            },
            {
                key: 'joined',
                label: 'Joined',
                render: (student) => {
                    if (student?.__skeleton) return <div className="skeleton h-8 w-28 rounded" />;
                    return (
                        <div className="whitespace-nowrap">
                            <div className="text-sm text-[var(--color-text-primary)]">{formatDate(student?.createdAt)}</div>
                            <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                                {`Last seen ${formatDate(student?.lastLoginAt ?? student?.createdAt)}`}
                            </div>
                        </div>
                    );
                },
            },
            {
                key: 'actions',
                label: '',
                align: 'right',
                render: (student) => {
                    if (student?.__skeleton) return <div className="skeleton h-8 w-10 rounded ml-auto" />;
                    return (
                        <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                            <Dropdown
                                trigger={
                                    <button
                                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--color-border-soft)] bg-[var(--color-bg-card)] text-[var(--color-text-secondary)] hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-text-primary)] transition-colors shadow-sm"
                                        aria-label="Actions"
                                        type="button"
                                    >
                                        <MoreVertical size={16} />
                                    </button>
                                }
                                items={[
                                    {
                                        label: 'View Profile',
                                        onClick: () => navigate(`/admin/students/${student?.uuid}`),
                                    },
                                    { divider: true },
                                    student?.isActive
                                        ? {
                                              label: 'Suspend',
                                              danger: true,
                                              icon: <UserX size={16} />,
                                              onClick: () =>
                                                  setSuspendModal({
                                                      open: true,
                                                      userUuid: student?.uuid,
                                                      fullName: student?.fullName ?? '',
                                                      isActive: true,
                                                  }),
                                          }
                                        : {
                                              label: 'Reinstate',
                                              icon: <UserCheck size={16} />,
                                              onClick: () =>
                                                  setSuspendModal({
                                                      open: true,
                                                      userUuid: student?.uuid,
                                                      fullName: student?.fullName ?? '',
                                                      isActive: false,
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

    const showClear = Boolean((keyword || searchInput) || statusFilter);

    const tableData = useMemo(() => {
        if (isLoading) {
            return Array.from({ length: 10 }).map((_, i) => ({ uuid: `sk-${i}`, __skeleton: true }));
        }
        return filteredStudents;
    }, [isLoading, filteredStudents]);

    const modalTitle = suspendModal?.isActive ? 'Suspend Student' : 'Reinstate Student';
    const modalIcon = suspendModal?.isActive ? (
        <UserX size={44} className="text-[var(--color-danger)]" />
    ) : (
        <UserCheck size={44} className="text-[var(--color-success)]" />
    );

    return (
        <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-extrabold text-[var(--color-text-primary)]">Students</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-1">{totalElements} students registered</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-1.5 text-sm shadow-[2px_2px_0_var(--color-border)]">
                        <span className="text-[var(--color-success)]">✅</span>
                        <span className="font-semibold text-[var(--color-text-primary)]">{totalPages > 1 ? 'Active on this page:' : 'Active:'}</span>
                        <span className="text-[var(--color-text-secondary)] font-medium">{activeCount}</span>
                    </span>
                    <span className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-1.5 text-sm shadow-[2px_2px_0_var(--color-border)]">
                        <span className="text-[var(--color-danger)]">🚫</span>
                        <span className="font-semibold text-[var(--color-text-primary)]">{totalPages > 1 ? 'Suspended on this page:' : 'Suspended:'}</span>
                        <span className="text-[var(--color-text-secondary)] font-medium">{suspendedCount}</span>
                    </span>
                </div>
            </div>

            <Card padding="md" className="bg-[var(--color-block-sky)]">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end w-full">
                        <div className="w-full sm:max-w-md">
                            <Input
                                name="student-search"
                                placeholder="Search by name or email..."
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                prefixIcon={<Search size={16} />}
                            />
                        </div>

                        <div className="w-full sm:max-w-xs">
                            <Select
                                name="student-status"
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                options={[
                                    { value: '', label: 'All Students' },
                                    { value: 'active', label: '✅ Active' },
                                    { value: 'suspended', label: '🚫 Suspended' },
                                ]}
                            />
                        </div>

                        {showClear && (
                            <div className="sm:ml-auto">
                                <Button
                                    variant="ghost"
                                    size="md"
                                    onClick={() => {
                                        setSearchInput('');
                                        setKeyword('');
                                        setStatusFilter('');
                                        setPage(0);
                                    }}
                                >
                                    Clear
                                </Button>
                            </div>
                        )}
                    </div>
                </div>
            </Card>

            <div className="space-y-4">
                {!isLoading && filteredStudents.length === 0 ? (
                    <Card padding="md">
                        <EmptyState
                            icon={<Users size={48} />}
                            title="No students found"
                            description="No students match your search criteria"
                        />
                    </Card>
                ) : (
                    <>
                        {/* Table on wide screens */}
                        <div className="hidden min-[1200px]:block">
                            <Table columns={columns} data={tableData} loading={false} />
                        </div>
                        {/* Cards on phones, tablets and small laptops */}
                        <div className="min-[1200px]:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
                            {tableData.map((student) => student?.__skeleton ? (
                                <div key={student.uuid} className="skeleton h-28 rounded-2xl" />
                            ) : (
                                <button
                                    key={student?.uuid}
                                    type="button"
                                    onClick={() => navigate(`/admin/students/${student?.uuid}`)}
                                    className="w-full text-left rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-[3px_3px_0_var(--color-border)] p-3.5 qm-tile"
                                >
                                    <div className="flex items-center gap-3">
                                        <Avatar name={student?.fullName} size="sm" />
                                        <div className="min-w-0 flex-1">
                                            <div className="font-semibold text-[var(--color-text-primary)] truncate">{student?.fullName}</div>
                                            <div className="text-xs text-[var(--color-text-secondary)] truncate">{student?.email}</div>
                                        </div>
                                        <Badge variant={student?.isActive ? 'success' : 'danger'} size="sm">
                                            {student?.isActive ? 'Active' : 'Suspended'}
                                        </Badge>
                                    </div>
                                    <div className="mt-3 pt-3 border-t border-[var(--color-border-soft)] grid grid-cols-3 gap-2 text-center">
                                        {[
                                            ['Attempts', student?.totalAttempts ?? 0],
                                            ['Avg score', student?.totalAttempts ? formatPercentage(student?.averageScore ?? 0) : '—'],
                                            ['Pass rate', student?.totalAttempts ? formatPercentage(student?.passRate ?? 0) : '—'],
                                        ].map(([label, value]) => (
                                            <div key={label}>
                                                <div className="text-sm font-bold text-[var(--color-text-primary)]">{value}</div>
                                                <div className="text-[11px] text-[var(--color-text-secondary)]">{label}</div>
                                            </div>
                                        ))}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </>
                )}

                <Pagination
                    currentPage={page}
                    totalPages={totalPages}
                    totalElements={totalElements}
                    onPageChange={(p) => setPage(p)}
                />
            </div>

            <Modal
                isOpen={suspendModal.open}
                onClose={() => closeSuspendModal()}
                title={modalTitle}
                size="sm"
                footer={
                    <>
                        <Button
                            variant="outline"
                            onClick={() => closeSuspendModal()}
                        >
                            Cancel
                        </Button>
                        {suspendModal?.isActive ? (
                            <Button
                                variant="danger"
                                loading={statusMutation.isPending}
                                onClick={() =>
                                    statusMutation.mutate({
                                        userUuid: suspendModal?.userUuid,
                                        payload: { isActive: false, reason: reason || undefined },
                                    })
                                }
                            >
                                Suspend
                            </Button>
                        ) : (
                            <Button
                                variant="primary"
                                loading={statusMutation.isPending}
                                onClick={() =>
                                    statusMutation.mutate({
                                        userUuid: suspendModal?.userUuid,
                                        payload: { isActive: true, reason: null },
                                    })
                                }
                            >
                                Reinstate
                            </Button>
                        )}
                    </>
                }
            >
                <div className="flex flex-col items-center text-center gap-3">
                    <div
                        className={`w-16 h-16 rounded-2xl border-2 border-[var(--color-border)] shadow-[2px_2px_0_var(--color-border)] flex items-center justify-center ${suspendModal?.isActive ? 'bg-[var(--color-block-red)]' : 'bg-[var(--color-block-mint)]'}`}
                    >
                        {modalIcon}
                    </div>

                    {suspendModal?.isActive ? (
                        <div className="space-y-2">
                            <p className="text-sm text-[var(--color-text-secondary)]">
                                Are you sure you want to suspend:
                            </p>
                            <p className="text-base font-extrabold text-[var(--color-text-primary)]">{suspendModal?.fullName}</p>
                            <p className="text-sm text-[var(--color-text-muted)]">
                                They will lose access immediately and all active sessions will be terminated.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <p className="text-base font-semibold text-[var(--color-text-primary)]">Reinstate this student?</p>
                            <p className="text-base font-extrabold text-[var(--color-text-primary)]">{suspendModal?.fullName}</p>
                            <p className="text-sm text-[var(--color-text-muted)]">
                                They will regain full access to the platform.
                            </p>
                        </div>
                    )}

                    {suspendModal?.isActive && (
                        <div className="w-full pt-2">
                            <Textarea
                                name="suspend-reason"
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
