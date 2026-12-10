import { useEffect, useMemo, useState } from 'react';
import pressable from '../../../utils/pressable';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import PageHeader, { FIELD, CARD } from '../../../components/layout/PageHeader';
import toast from 'react-hot-toast';
import {
    Search, Plus, Users, MoreVertical, Edit3, Trash2,
    UserPlus, UserMinus, X, Check, AlertTriangle,
} from 'lucide-react';

import {
    getAllGroups,
    createGroup,
    updateGroup,
    deleteGroup,
    getGroupMembers,
    addMembers,
    removeMember,
} from '../../../api/group.api';
import { getAllStudents } from '../../../api/student.api';
import { formatDate } from '../../../utils/formatters';

import Button from '../../../components/common/Button';
import Input from '../../../components/common/Input';
import Textarea from '../../../components/common/Textarea';
import Modal from '../../../components/common/Modal';
import Pagination from '../../../components/common/Pagination';
import EmptyState from '../../../components/common/EmptyState';

import Card from '../../../components/ui/Card';
import Dropdown from '../../../components/ui/Dropdown';
import Avatar from '../../../components/ui/Avatar';
import { friendlyError } from '../../../utils/errors';

const groupSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(150, 'Name must be at most 150 characters'),
    description: z
        .string()
        .max(500, 'Description must be at most 500 characters')
        .optional()
        .or(z.literal('')),
});

function hashToIndex(str, mod) {
    let hash = 0;
    for (let i = 0; i < (str || '').length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
    return Math.abs(hash) % mod;
}

function GroupInitial({ name, size = 'md' }) {
    const colors = [
        'bg-indigo-500', 'bg-rose-500', 'bg-amber-500', 'bg-teal-500',
        'bg-violet-500', 'bg-cyan-500', 'bg-emerald-500', 'bg-pink-500',
    ];
    const idx = hashToIndex(name, colors.length);
    const initial = (name || '?').trim()?.[0]?.toUpperCase?.() ?? '?';
    const sizeCls = {
        sm: 'w-9 h-9 text-sm',
        md: 'w-11 h-11 text-base',
        lg: 'w-14 h-14 text-lg',
    }[size] || 'w-11 h-11 text-base';

    return (
        <div className={`${sizeCls} flex-shrink-0 rounded-full flex items-center justify-center text-white font-bold shadow-sm ${colors[idx]}`}>
            {initial}
        </div>
    );
}

function Skeleton({ className = '' }) {
    return <div className={`skeleton ${className}`} />;
}

export default function GroupManagement() {
    const [page, setPage] = useState(0);
    const [search, setSearch] = useState('');
    const [selectedGroup, setSelectedGroup] = useState(null);

    const [groupModal, setGroupModal] = useState({ mode: null, group: null });
    const [deleteModal, setDeleteModal] = useState({ open: false, groupUuid: null, groupName: '' });
    const [addMemberModal, setAddMemberModal] = useState(false);

    const [memberSearch, setMemberSearch] = useState('');
    const [studentSearch, setStudentSearch] = useState('');
    const [debouncedStudentSearch, setDebouncedStudentSearch] = useState('');
    const [selectedStudents, setSelectedStudents] = useState([]);

    const [confirmRemoveUserUuid, setConfirmRemoveUserUuid] = useState(null);

    useEffect(() => {
        const t = setTimeout(() => setDebouncedStudentSearch(studentSearch), 300);
        return () => clearTimeout(t);
    }, [studentSearch]);

    const { data: response, isLoading, refetch } = useQuery({
        queryKey: ['admin-groups', page],
        queryFn: () => getAllGroups({ page, size: 12 }),
        staleTime: 30_000,
        keepPreviousData: true,
    });
    const groups = response?.data?.content ?? [];
    const totalPages = response?.data?.totalPages ?? 0;
    const totalElements = response?.data?.totalElements ?? 0;

    const filteredGroups = useMemo(() => {
        if (!search) return groups;
        const q = search.toLowerCase();
        return groups.filter((g) => g?.name?.toLowerCase?.().includes(q));
    }, [groups, search]);

    const {
        data: membersResponse,
        isLoading: membersLoading,
        refetch: refetchMembers,
    } = useQuery({
        queryKey: ['group-members', selectedGroup?.uuid],
        queryFn: () => getGroupMembers(selectedGroup.uuid),
        enabled: !!selectedGroup,
        staleTime: 30_000,
    });
    const members = membersResponse?.data ?? [];

    const filteredMembers = useMemo(() => {
        if (!memberSearch) return members;
        const q = memberSearch.toLowerCase();
        return members.filter((m) => (
            m?.fullName?.toLowerCase?.().includes(q) ||
            m?.email?.toLowerCase?.().includes(q)
        ));
    }, [members, memberSearch]);

    const { data: studentsResponse, isLoading: studentsLoading } = useQuery({
        queryKey: ['admin-students-search', debouncedStudentSearch],
        queryFn: () => getAllStudents({ page: 0, size: 20, keyword: debouncedStudentSearch }),
        enabled: addMemberModal || debouncedStudentSearch.trim().length > 0,
        staleTime: 30_000,
    });
    const allStudents = studentsResponse?.data?.content ?? [];

    const availableStudents = useMemo(() => {
        return allStudents.filter((s) => !members.some((m) => m?.userUuid === s?.uuid));
    }, [allStudents, members]);

    const createMut = useMutation({
        mutationFn: (payload) => createGroup(payload),
        onSuccess: () => {
            toast.success('Group created successfully!');
            refetch();
            setGroupModal({ mode: null, group: null });
        },
        onError: (error) => toast.error(friendlyError(error, "Couldn't create group. Try again.")),
    });

    const updateMut = useMutation({
        mutationFn: ({ groupUuid, payload }) => updateGroup(groupUuid, payload),
        onSuccess: (_result, vars) => {
            toast.success('Group updated!');
            refetch();
            setGroupModal({ mode: null, group: null });
            if (selectedGroup?.uuid === vars.groupUuid) {
                setSelectedGroup((prev) => prev ? ({ ...prev, ...vars.payload }) : prev);
            }
        },
        onError: (error) => toast.error(friendlyError(error, "Couldn't update group. Try again.")),
    });

    const deleteMut = useMutation({
        mutationFn: (groupUuid) => deleteGroup(groupUuid),
        onSuccess: (_result, groupUuid) => {
            toast.success('Group deleted');
            refetch();
            setDeleteModal({ open: false, groupUuid: null, groupName: '' });
            if (selectedGroup?.uuid === groupUuid) setSelectedGroup(null);
        },
        onError: () => toast.error('Failed to delete group'),
    });

    const addMembersMut = useMutation({
        mutationFn: () => addMembers(selectedGroup.uuid, { userUuids: selectedStudents.map((s) => s.uuid) }),
        onSuccess: (result) => {
            const { addedCount, skippedCount, notFoundUuids, invalidRoleUuids } = result?.data ?? {};
            toast.success(`${addedCount ?? 0} member(s) added!`);
            if ((skippedCount ?? 0) > 0) toast(`${skippedCount} already in group, skipped`, { icon: 'ℹ️' });
            if ((invalidRoleUuids?.length ?? 0) > 0) toast.error(`${invalidRoleUuids.length} user(s) are not students, skipped`);
            if ((notFoundUuids?.length ?? 0) > 0) toast.error(`${notFoundUuids.length} user(s) not found, skipped`);
            refetchMembers();
            refetch();
            setAddMemberModal(false);
            setSelectedStudents([]);
            setStudentSearch('');
        },
        onError: () => toast.error('Failed to add members'),
    });

    const addOneMut = useMutation({
        mutationFn: (student) => addMembers(selectedGroup.uuid, { userUuids: [student.uuid] }),
        onSuccess: (result, student) => {
            if ((result?.data?.addedCount ?? 1) > 0) toast.success(`${student.fullName} added to ${selectedGroup.name}`);
            else toast(`${student.fullName} is already in this group`);
            refetchMembers();
            refetch();
            setStudentSearch('');
        },
        onError: (err) => toast.error(friendlyError(err, 'The student could not be added. Try again.')),
    });

    const removeMemberMut = useMutation({
        mutationFn: (userUuid) => removeMember(selectedGroup.uuid, userUuid),
        onSuccess: () => {
            toast.success('Member removed');
            setConfirmRemoveUserUuid(null);
            refetchMembers();
            refetch();
        },
        onError: () => toast.error('Failed to remove member'),
    });

    const {
        register,
        handleSubmit,
        reset,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(groupSchema),
        defaultValues: { name: '', description: '' },
    });

    useEffect(() => {
        if (groupModal.mode !== 'edit') {
            reset({ name: '', description: '' });
            return;
        }
        reset({
            name: groupModal.group?.name ?? '',
            description: groupModal.group?.description ?? '',
        });
    }, [groupModal.mode, groupModal.group, reset]);

    function openGroup(group) {
        setSelectedGroup(group);
        setConfirmRemoveUserUuid(null);
        setMemberSearch('');
        setStudentSearch('');
    }

    function actionsForGroup(group) {
        return [
            {
                label: 'Edit',
                icon: <Edit3 size={14} />,
                onClick: () => setGroupModal({ mode: 'edit', group }),
            },
            { divider: true },
            {
                label: 'Delete',
                icon: <Trash2 size={14} />,
                danger: true,
                onClick: () => setDeleteModal({ open: true, groupUuid: group.uuid, groupName: group.name }),
            },
        ];
    }

    // On a wide screen the first group opens straight away, so the right side is never empty.
    useEffect(() => {
        if (!selectedGroup && groups.length > 0 && window.matchMedia('(min-width: 768px)').matches) setSelectedGroup(groups[0]);
    }, [groups, selectedGroup]);

    const initials = (name) => (name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

    const typed = studentSearch.trim();
    const suggestions = typed ? availableStudents.slice(0, 6) : [];

    const membersPanel = selectedGroup && (
        <section className={`${CARD} flex min-w-0 flex-[2_1_420px] flex-col gap-5 p-6`}>
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="truncate text-[22px]">{selectedGroup.name}</h2>
                    <p className="text-[var(--color-text-secondary)]">
                        {members.length} student{members.length === 1 ? '' : 's'} · created {formatDate(selectedGroup.createdAt)}
                    </p>
                    {selectedGroup.description && <p className="max-w-[60ch] text-[var(--color-slate)]">{selectedGroup.description}</p>}
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setGroupModal({ mode: 'edit', group: selectedGroup })}>Rename</Button>
                    <Dropdown
                        trigger={<button type="button" aria-label="More actions for this group" className="qm-icon-btn flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--color-border-muted)] bg-[var(--color-bg-card)]"><MoreVertical size={16} /></button>}
                        items={[
                            { label: 'Add several students', icon: <UserPlus size={14} />, onClick: () => setAddMemberModal(true) },
                            { divider: true },
                            { label: 'Delete group', icon: <Trash2 size={14} />, danger: true, onClick: () => setDeleteModal({ open: true, groupUuid: selectedGroup.uuid, groupName: selectedGroup.name }) },
                        ]}
                    />
                </div>
            </div>

            {/* Add a student */}
            <div className="relative flex flex-col gap-1.5">
                <label htmlFor="add-student" className="font-medium">Add a student</label>
                <input id="add-student" type="search" autoComplete="off" placeholder="Type a name or email" value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Escape') setStudentSearch(''); }}
                    aria-expanded={!!typed} aria-controls="add-student-list" className={`${FIELD} w-full`} />
                {typed && (
                    <div id="add-student-list" className="absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-[0_12px_32px_-12px_rgba(20,32,43,0.25)]">
                        {studentsLoading || typed !== debouncedStudentSearch.trim() ? (
                            <p className="px-4 py-3 text-[var(--color-text-secondary)]">Searching…</p>
                        ) : suggestions.length === 0 ? (
                            <p className="px-4 py-3 text-[var(--color-text-secondary)]">No student outside this group matches "{typed}".</p>
                        ) : suggestions.map((st) => (
                            <div key={st.uuid} className="flex items-center justify-between gap-3 border-b border-[var(--color-border-soft)] px-4 py-2.5 last:border-b-0">
                                <span className="flex min-w-0 flex-col">
                                    <span className="truncate font-semibold">{st.fullName}</span>
                                    <span className="truncate text-[13px] text-[var(--color-text-secondary)]">{st.email}</span>
                                </span>
                                <Button variant="outlinePrimary" loading={addOneMut.isPending && addOneMut.variables?.uuid === st.uuid}
                                    disabled={addOneMut.isPending} onClick={() => addOneMut.mutate(st)}>Add</Button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Members */}
            <div className="flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
                    <h3 className="text-[15px]">Members</h3>
                    {members.length > 6 && (
                        <>
                            <label htmlFor="member-search" className="sr-only">Filter members</label>
                            <input id="member-search" type="search" placeholder="Filter members" value={memberSearch}
                                onChange={(e) => setMemberSearch(e.target.value)} className={`${FIELD} !h-9 w-56`} />
                        </>
                    )}
                </div>
                {membersLoading ? <div className="skeleton h-40 rounded-md" /> : members.length === 0 ? (
                    <div className="flex flex-col items-start gap-1 rounded-[10px] border border-dashed border-[var(--color-border-muted)] px-4 py-5">
                        <span className="font-semibold">No students yet</span>
                        <span className="text-[var(--color-text-secondary)]">Type a name above to add someone. Students in this group see the quizzes assigned to it.</span>
                    </div>
                ) : filteredMembers.length === 0 ? (
                    <p className="border-t border-[var(--color-border-soft)] py-3.5 text-[var(--color-text-secondary)]">No member matches that filter.</p>
                ) : filteredMembers.map((m) => {
                    const confirming = confirmRemoveUserUuid === m.userUuid;
                    return (
                        <div key={m.userUuid} className="flex items-center justify-between gap-3 border-t border-[var(--color-border-soft)] py-2.5">
                            <div className="flex min-w-0 items-center gap-3">
                                <span aria-hidden="true" className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[var(--color-bg-subtle)] text-xs font-semibold text-[var(--color-slate)]">{initials(m.fullName)}</span>
                                <div className="flex min-w-0 flex-col">
                                    <span className="truncate font-semibold">{m.fullName}</span>
                                    <span className="truncate text-[13px] text-[var(--color-text-secondary)]">{m.email}</span>
                                </div>
                            </div>
                            <div className="flex flex-none items-center gap-4">
                                {m.joinedAt && <span className="hidden text-[13px] text-[var(--color-text-secondary)] sm:inline">Joined {formatDate(m.joinedAt)}</span>}
                                {confirming ? (
                                    <span className="flex items-center gap-2">
                                        <button type="button" disabled={removeMemberMut.isPending} onClick={() => removeMemberMut.mutate(m.userUuid)}
                                            className="h-9 rounded-[10px] bg-[var(--color-danger)] px-3 font-semibold text-white">Remove</button>
                                        <button type="button" onClick={() => setConfirmRemoveUserUuid(null)}
                                            className="h-9 rounded-[10px] border border-[var(--color-border-muted)] px-3 font-semibold">Keep</button>
                                    </span>
                                ) : (
                                    <button type="button" onClick={() => setConfirmRemoveUserUuid(m.userUuid)} aria-label={`Remove ${m.fullName} from this group`}
                                        className="qm-link min-h-[44px] px-1 font-semibold text-[var(--color-danger)]">Remove</button>
                                )}
                            </div>
                        </div>
                    );
                })}
                {!membersLoading && memberSearch && filteredMembers.length > 0 && (
                    <p className="border-t border-[var(--color-border-soft)] pt-3 text-[13px] text-[var(--color-text-secondary)]">Showing {filteredMembers.length} of {members.length} members</p>
                )}
            </div>
        </section>
    );

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Groups" subtitle="Groups decide which students see which quizzes." />

            <div className="flex flex-wrap items-start gap-6">
                <section className={`${CARD} flex min-w-0 flex-[1_1_300px] flex-col gap-2 p-3 ${selectedGroup ? 'max-md:hidden' : ''}`}>
                    <div className="flex items-center justify-between gap-3 px-1 pb-1">
                        <h2 className="text-base">All groups <span className="font-sans text-sm font-medium text-[var(--color-text-secondary)]">{totalElements}</span></h2>
                        <Button variant="outlinePrimary" size="sm" icon={<Plus size={16} />} onClick={() => setGroupModal({ mode: 'create', group: null })}>New group</Button>
                    </div>
                    <label htmlFor="group-search" className="sr-only">Search groups</label>
                    <input id="group-search" type="search" placeholder="Search groups" value={search} onChange={(e) => setSearch(e.target.value)} className={`${FIELD} w-full`} />
                    {isLoading ? Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton h-14 rounded-[10px]" />) : filteredGroups.length === 0 ? (
                        <p className="px-2 py-3 text-[var(--color-text-secondary)]">{groups.length === 0 ? 'No groups yet. Create one, then add students to it.' : 'No group matches that search.'}</p>
                    ) : filteredGroups.map((g) => {
                        const selected = selectedGroup?.uuid === g.uuid;
                        return (
                            <button key={g.uuid} type="button" aria-pressed={selected} onClick={() => openGroup(g)}
                                className={`flex min-h-[56px] items-center justify-between gap-3 rounded-[10px] px-3 py-2 text-left ${selected ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]' : 'border-transparent hover:bg-[var(--color-bg-muted)]'}`}
                                style={{ borderWidth: 2, borderStyle: 'solid' }}>
                                <span className="flex min-w-0 flex-col">
                                    <span className="truncate font-semibold">{g.name}</span>
                                    <span className="truncate text-[13px] text-[var(--color-text-secondary)]">{g.description || `Created ${formatDate(g.createdAt)}`}</span>
                                </span>
                                <span className={`flex-none rounded-lg px-2.5 py-1 text-xs font-semibold ${selected ? 'bg-[var(--color-bg-card)] text-[var(--color-primary-hover)]' : 'bg-[var(--color-bg-subtle)] text-[var(--color-slate)]'}`}>{g.memberCount ?? 0} student{g.memberCount === 1 ? '' : 's'}</span>
                            </button>
                        );
                    })}
                    <Pagination currentPage={page} totalPages={totalPages} totalElements={totalElements} onPageChange={(p) => setPage(p)} />
                </section>

                {selectedGroup ? (
                    <div className="flex min-w-0 flex-[2_1_420px] flex-col gap-3">
                        <button type="button" onClick={() => setSelectedGroup(null)} className="qm-link self-start font-medium text-[var(--color-primary)] md:hidden">Back to all groups</button>
                        {membersPanel}
                    </div>
                ) : !isLoading && groups.length > 0 && (
                    <p className="hidden min-w-0 flex-[2_1_420px] text-[var(--color-text-secondary)] md:block">Choose a group to see its students.</p>
                )}
            </div>

            {/* Create/Edit Modal */}
            <Modal
                isOpen={groupModal.mode === 'create' || groupModal.mode === 'edit'}
                onClose={() => setGroupModal({ mode: null, group: null })}
                title={groupModal.mode === 'create' ? 'Create Group' : 'Edit Group'}
                size="sm"
                footer={(
                    <>
                        <Button variant="outline" onClick={() => setGroupModal({ mode: null, group: null })}>
                            Cancel
                        </Button>
                        <Button
                            loading={createMut.isPending || updateMut.isPending}
                            onClick={handleSubmit((values) => {
                                const name = (values.name ?? '').trim();
                                // Instant check against the groups already loaded; the
                                // server enforces the same rule for the full list.
                                const taken = groups.some((g) =>
                                    g?.name?.trim().toLowerCase() === name.toLowerCase() &&
                                    g?.uuid !== groupModal.group?.uuid);
                                if (taken) {
                                    toast.error(`A group named "${name}" already exists`);
                                    return;
                                }
                                const payload = { name, description: values.description || '' };
                                if (groupModal.mode === 'create') {
                                    createMut.mutate(payload);
                                } else {
                                    updateMut.mutate({ groupUuid: groupModal.group?.uuid, payload });
                                }
                            })}
                        >
                            Save
                        </Button>
                    </>
                )}
            >
                <div className="space-y-4 p-4 rounded-xl bg-[var(--color-block-cream)] border-2 border-[var(--color-border)] shadow-brutal-xs">
                    <Input
                        label="Group Name"
                        required
                        name="name"
                        placeholder="e.g. JavaScript Class 2026"
                        prefixIcon={<Users size={16} />}
                        register={register('name')}
                        error={errors?.name?.message}
                    />
                    <Textarea
                        label="Description"
                        name="description"
                        rows={3}
                        placeholder="Describe this group (optional)"
                        register={register('description')}
                        error={errors?.description?.message}
                    />
                </div>
            </Modal>

            {/* Add Members Modal */}
            <Modal
                isOpen={addMemberModal}
                onClose={() => {
                    setAddMemberModal(false);
                    setSelectedStudents([]);
                    setStudentSearch('');
                }}
                title={`Add Members to ${selectedGroup?.name ?? ''}`}
                size="md"
                footer={(
                    <>
                        <Button
                            variant="outline"
                            onClick={() => {
                                setAddMemberModal(false);
                                setSelectedStudents([]);
                                setStudentSearch('');
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            disabled={selectedStudents.length === 0}
                            loading={addMembersMut.isPending}
                            onClick={() => addMembersMut.mutate()}
                        >
                            Add {selectedStudents.length} Member(s)
                        </Button>
                    </>
                )}
            >
                <div className="space-y-5">
                    <Input
                        name="studentSearch"
                        placeholder="Search students by name or email..."
                        prefixIcon={<Search size={16} />}
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                    />

                    <div className="border-2 border-[var(--color-border)] rounded-xl overflow-hidden bg-[var(--color-block-white)] shadow-brutal-xs">
                        <div className="max-h-[240px] overflow-y-auto divide-y divide-[var(--color-border-muted)]">
                            {studentsLoading ? (
                                <div className="p-3 space-y-3">
                                    {Array.from({ length: 4 }).map((_, i) => (
                                        <div key={i} className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                                <Skeleton className="w-8 h-8 rounded-full" />
                                                <div className="min-w-0 flex-1 space-y-2">
                                                    <Skeleton className="h-3 w-40 rounded-lg" />
                                                    <Skeleton className="h-2.5 w-56 rounded-lg" />
                                                </div>
                                            </div>
                                            <Skeleton className="h-8 w-20 rounded-lg" />
                                        </div>
                                    ))}
                                </div>
                            ) : availableStudents.length === 0 ? (
                                <div className="py-10 text-center text-sm text-[var(--color-text-muted)]">
                                    {debouncedStudentSearch ? 'No students found' : 'Type to search for students'}
                                </div>
                            ) : (
                                availableStudents.map((s) => {
                                    const isSelected = selectedStudents.some((x) => x.uuid === s.uuid);
                                    return (
                                        <div key={s.uuid} className="p-3 flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <Avatar name={s.fullName} size="sm" />
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">{s.fullName}</p>
                                                    <p className="text-xs text-[var(--color-text-muted)] truncate">{s.email}</p>
                                                </div>
                                            </div>
                                            {isSelected ? (
                                                <button
                                                    onClick={() => setSelectedStudents((prev) => prev.filter((x) => x.uuid !== s.uuid))}
                                                    className="px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-[var(--color-success-soft)] transition-colors"
                                                >
                                                    ✓ Selected
                                                </button>
                                            ) : (
                                                <Button
                                                    size="sm"
                                                    onClick={() => setSelectedStudents((prev) => ([
                                                        ...prev,
                                                        { uuid: s.uuid, fullName: s.fullName, email: s.email },
                                                    ]))}
                                                >
                                                    Add
                                                </Button>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    {selectedStudents.length > 0 && (
                        <div className="bg-[var(--color-block-amber)] border-2 border-[var(--color-border)] rounded-xl p-4 shadow-brutal-xs">
                            <p className="text-sm font-semibold text-[var(--color-text-primary)] mb-3">
                                Adding {selectedStudents.length} student(s):
                            </p>
                            <div className="flex gap-2 overflow-x-auto pb-1">
                                {selectedStudents.map((s) => (
                                    <div
                                        key={s.uuid}
                                        className="flex items-center gap-2 px-3 py-2 rounded-full bg-[var(--color-block-white)] border-2 border-[var(--color-border)] shadow-brutal-xs whitespace-nowrap"
                                    >
                                        <span className="w-6 h-6 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center text-[11px] font-bold">
                                            {(s.fullName || '?')[0]?.toUpperCase?.() ?? '?'}
                                        </span>
                                        <span className="text-xs font-semibold text-[var(--color-text-primary)]">{s.fullName}</span>
                                        <button
                                            onClick={() => setSelectedStudents((prev) => prev.filter((x) => x.uuid !== s.uuid))}
                                            className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-primary-soft)] transition-colors"
                                            aria-label="Remove"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </Modal>

            {/* Delete confirmation modal */}
            <Modal
                isOpen={deleteModal.open}
                onClose={() => setDeleteModal({ open: false, groupUuid: null, groupName: '' })}
                title="Delete Group"
                size="sm"
                footer={(
                    <>
                        <Button variant="outline" onClick={() => setDeleteModal({ open: false, groupUuid: null, groupName: '' })}>
                            Cancel
                        </Button>
                        <Button
                            variant="danger"
                            loading={deleteMut.isPending}
                            onClick={() => deleteMut.mutate(deleteModal.groupUuid)}
                        >
                            Delete
                        </Button>
                    </>
                )}
            >
                <div className="text-center">
                    <div className="mx-auto w-12 h-12 rounded-full bg-[var(--color-block-red)] border-2 border-[var(--color-border)] shadow-brutal-xs flex items-center justify-center mb-4">
                        <AlertTriangle size={24} className="text-[var(--color-danger)]" />
                    </div>
                    <p className="text-sm text-[var(--color-text-secondary)] mb-2">Are you sure you want to delete:</p>
                    <p className="font-semibold text-[var(--color-text-primary)] mb-3">{deleteModal.groupName}</p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                        All {selectedGroup?.uuid === deleteModal.groupUuid ? (members?.length ?? 0) : 'the'} members will be removed from this group. This cannot be undone.
                    </p>
                </div>
            </Modal>
        </div>
    );
}
