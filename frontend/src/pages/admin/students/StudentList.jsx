import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import pressable from '../../../utils/pressable';
import PageHeader, { FIELD, CARD, CHIP, CHIP_TONE } from '../../../components/layout/PageHeader';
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
import { friendlyError } from '../../../utils/errors';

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
            toast.error(friendlyError(error, "Couldn't update student status. Try again."));
        },
    });

    const modalTitle = suspendModal?.isActive ? 'Suspend Student' : 'Reinstate Student';
    const modalIcon = suspendModal?.isActive ? (
        <UserX size={44} className="text-[var(--color-danger)]" />
    ) : (
        <UserCheck size={44} className="text-[var(--color-success)]" />
    );

    const COLS = 'minmax(0, 1.3fr) minmax(0, 1.6fr) 90px 100px 100px 110px 20px';
    const tab = (value, count, label) => {
        const on = statusFilter === value;
        return (
            <button type="button" aria-pressed={on} onClick={() => setStatusFilter(on ? '' : value)}
                className={`flex h-11 items-center gap-2 rounded-[10px] px-4 ${on ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]' : 'border-[var(--color-border)] bg-[var(--color-bg-card)] hover:bg-[var(--color-bg-muted)]'}`}
                style={{ borderWidth: on ? 2 : 1, borderStyle: 'solid' }}>
                <span className="font-display text-xl font-semibold">{count}</span>
                <span className="text-[13px] font-medium">{label}</span>
            </button>
        );
    };

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Students" subtitle={`Everyone who has registered. ${Number(totalElements).toLocaleString()} in total.`} />

            <div className="flex flex-wrap items-center gap-3">
                {tab('active', activeCount, totalPages > 1 ? 'Active on this page' : 'Active')}
                {tab('suspended', suspendedCount, totalPages > 1 ? 'Suspended on this page' : 'Suspended')}
                <label htmlFor="student-search" className="sr-only">Search students</label>
                <input id="student-search" type="search" placeholder="Search by name or email" value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)} className={`${FIELD} ml-auto flex-[0_1_340px]`} />
            </div>

            {!isLoading && filteredStudents.length === 0 ? (
                <div className={`${CARD} p-8`}>
                    <EmptyState icon={<Users size={48} />} title="No students match" description="Try a different name, email or status." />
                </div>
            ) : (
                <section className={`${CARD} overflow-hidden`}>
                    <div className="overflow-x-auto">
                        <div className="min-w-[820px]" role="table" aria-label="Students">
                            <div role="row" className="grid items-center gap-4 border-b border-[var(--color-border)] px-5 py-3 text-xs font-semibold text-[var(--color-text-secondary)]" style={{ gridTemplateColumns: COLS }}>
                                <span>Name</span><span>Email</span><span>Attempts</span><span>Average</span><span>Pass rate</span><span>Status</span><span />
                            </div>
                            {isLoading ? Array.from({ length: 8 }).map((_, i) => (
                                <div key={i} className="border-b border-[var(--color-border-soft)] px-5 py-3.5"><div className="skeleton h-7 rounded-md" /></div>
                            )) : filteredStudents.map((st) => (
                                <div key={st.uuid} role="row"
                                    {...pressable(() => navigate(`/admin/students/${st.uuid}`), `Open ${st.fullName}`)}
                                    className="qm-row grid min-h-[60px] cursor-pointer items-center gap-4 border-b border-[var(--color-border-soft)] px-5 py-2 last:border-b-0"
                                    style={{ gridTemplateColumns: COLS }}>
                                    <span className="truncate font-semibold" title={st.fullName}>{st.fullName}</span>
                                    <span className="truncate text-[var(--color-slate)]" title={st.email}>{st.email}</span>
                                    <span>{st.totalAttempts ?? 0}</span>
                                    <span>{st.totalAttempts ? formatPercentage(st.averageScore ?? 0) : '—'}</span>
                                    <span>{st.totalAttempts ? formatPercentage(st.passRate ?? 0) : '—'}</span>
                                    <span><span className={`${CHIP} ${st.isActive ? CHIP_TONE.mint : CHIP_TONE.red}`}>{st.isActive ? 'Active' : 'Suspended'}</span></span>
                                    <ChevronRight size={18} className="text-[var(--color-text-secondary)]" aria-hidden="true" />
                                </div>
                            ))}
                        </div>
                    </div>
                    {!isLoading && <p className="px-5 py-3.5 text-[13px] text-[var(--color-text-secondary)]">Showing {filteredStudents.length} of {Number(totalElements).toLocaleString()} students</p>}
                </section>
            )}

            <Pagination currentPage={page} totalPages={totalPages} totalElements={totalElements} onPageChange={(p) => setPage(p)} />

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
                        className={`w-16 h-16 rounded-2xl border-2 border-[var(--color-border)] shadow-brutal-xs flex items-center justify-center ${suspendModal?.isActive ? 'bg-[var(--color-block-red)]' : 'bg-[var(--color-block-mint)]'}`}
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
