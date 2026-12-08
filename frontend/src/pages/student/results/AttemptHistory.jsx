import { useState } from 'react';
import pressable from '../../../utils/pressable';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
    Search, X, ClipboardList, CheckCircle2, XCircle, ChevronRight,
} from 'lucide-react';
import { getAttemptHistory } from '../../../api/attempt.api';
import {
    formatScore, formatPercentage, formatDuration,
    formatDate,
} from '../../../utils/formatters';
import Table from '../../../components/ui/Table';
import Dropdown from '../../../components/ui/Dropdown';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import Pagination from '../../../components/common/Pagination';
import EmptyState from '../../../components/common/EmptyState';

const STATUS_OPTIONS = [
    { value: '', label: 'Any result' },
    { value: 'PASSED', label: 'Passed' },
    { value: 'FAILED', label: 'Failed' },
    { value: 'PENDING', label: 'Awaiting grade' },
];

export default function AttemptHistory() {
    const navigate = useNavigate();
    const [page, setPage] = useState(0);
    const [statusFilter, setStatusFilter] = useState('');
    const [search, setSearch] = useState('');

    const { data: response, isLoading } = useQuery({
        queryKey: ['attempt-history', page],
        queryFn: () => getAttemptHistory({ page, size: 20 }),
        staleTime: 30_000,
        keepPreviousData: true,
    });

    const attempts = response?.data?.content ?? [];
    const totalPages = response?.data?.totalPages ?? 0;
    const totalElements = response?.data?.totalElements ?? 0;

    const filteredAttempts = attempts
        .filter(a => {
            if (statusFilter === 'PENDING') return a.hasPendingReview;
            if (statusFilter === 'PASSED') return !a.hasPendingReview && a.isPassed;
            if (statusFilter === 'FAILED') return !a.hasPendingReview && !a.isPassed;
            return true;
        })
        .filter(a => search ? a.quizTitle?.toLowerCase().includes(search.toLowerCase()) : true);

    // Exclude pending-review attempts from pass/fail counters — their result
    // isn't decided yet so counting them as failed would be misleading.
    const passedCount = filteredAttempts.filter(a => !a.hasPendingReview && a.isPassed).length;
    const failedCount = filteredAttempts.filter(a => !a.hasPendingReview && !a.isPassed).length;
    const pendingCount = filteredAttempts.filter(a => a.hasPendingReview).length;
    const hasFilters = statusFilter || search;

    const resultBadge = (row) => row.hasPendingReview
        ? <Badge variant="primary">Awaiting grade</Badge>
        : row.isPassed
            ? <Badge variant="success">Passed</Badge>
            : <Badge variant="danger">Failed</Badge>;
    const pctColor = (row) => row.hasPendingReview
        ? 'var(--color-text-secondary)'
        : row.isPassed ? 'var(--color-success)' : 'var(--color-danger)';
    const attemptLine = (row) =>
        `Attempt #${row.attemptNumber ?? '—'}${row.status === 'AUTO_SUBMITTED' ? ' · Auto-submitted' : ''}`;

    // One click target per attempt: the whole row opens its result page,
    // which links on to the answer review.
    const columns = [
        {
            key: 'quiz',
            label: 'Quiz',
            render: (row) => (
                <div style={{ minWidth: 200 }}>
                    <div title={row.quizTitle} style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-primary)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {row.quizTitle}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 2 }}>{attemptLine(row)}</div>
                </div>
            ),
        },
        {
            key: 'score',
            label: 'Score',
            render: (row) => (
                <div style={{ whiteSpace: 'nowrap' }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: pctColor(row) }}>{formatPercentage(row.percentage ?? 0)}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{formatScore(row.marksObtained, row.totalMarksPossible)} marks</div>
                </div>
            ),
        },
        {
            key: 'result',
            label: 'Result',
            render: (row) => <span style={{ whiteSpace: 'nowrap' }}>{resultBadge(row)}</span>,
        },
        {
            key: 'timeTaken',
            label: 'Time',
            render: (row) => (
                <span style={{ fontSize: 13, color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                    {row.timeTakenSeconds ? formatDuration(row.timeTakenSeconds) : '—'}
                </span>
            ),
        },
        {
            key: 'date',
            label: 'Date',
            render: (row) => (
                <span style={{ fontSize: 13, color: 'var(--color-text-primary)', whiteSpace: 'nowrap' }}>
                    {row.submittedAt ? formatDate(row.submittedAt) : (
                        <span style={{ color: 'var(--color-warning)', fontWeight: 600 }}>In progress</span>
                    )}
                </span>
            ),
        },
        {
            key: 'open',
            label: '',
            align: 'right',
            width: 40,
            render: () => <ChevronRight size={16} aria-hidden="true" style={{ color: 'var(--color-text-secondary)' }} />,
        },
    ];

    return (
        <div style={{ minHeight: '100vh', background: 'var(--color-bg-page)', paddingBottom: 48 }}>
            <style>{`@keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}`}</style>

            {/* ── Header ── */}
            <div>
                <div style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                            <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--color-text-primary)', margin: 0 }}>History</h1>
                            <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 1 }}>
                                {totalElements} total attempt{totalElements !== 1 ? 's' : ''}
                            </p>
                        </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 20, background: 'var(--color-success-soft)', fontSize: 12, fontWeight: 700, color: 'var(--color-success)' }}>
                            <CheckCircle2 size={13} /> {passedCount} Passed
                        </div>
                        {pendingCount > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 20, background: 'var(--color-primary-light)', fontSize: 12, fontWeight: 700, color: 'var(--color-primary)' }}>
                                ⏳ {pendingCount} Pending
                            </div>
                        )}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 20, background: 'var(--color-danger-soft)', fontSize: 12, fontWeight: 700, color: 'var(--color-danger)' }}>
                            <XCircle size={13} /> {failedCount} Failed
                        </div>
                    </div>
                </div>
            </div>

            <div style={{ maxWidth: 1100, margin: '0 auto', padding: '20px 0', animation: 'fadeUp 0.3s ease' }}>

                {/* ── Filters ── */}
                <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
                    {/* Search */}
                    <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 320 }}>
                        <Search size={15} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)', pointerEvents: 'none' }} />
                        <input
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Search by quiz name"
                            aria-label="Search by quiz name"
                            style={{ width: '100%', height: 36, paddingLeft: 34, paddingRight: 12, border: '2px solid var(--color-border)', borderRadius: 9999, fontSize: 13, background: 'var(--color-bg-card)', color: 'var(--color-text-primary)', transition: 'border-color 0.15s' }}
                        />
                    </div>

                    {/* Status filter */}
                    <select
                        value={statusFilter}
                        onChange={e => setStatusFilter(e.target.value)}
                        aria-label="Filter by result"
                        style={{ height: 36, padding: '0 12px', border: '2px solid var(--color-border)', borderRadius: 9999, fontSize: 13, background: 'var(--color-bg-card)', color: 'var(--color-text-primary)', cursor: 'pointer', flex: '0 0 auto' }}
                    >
                        {STATUS_OPTIONS.map(o => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                    </select>

                    {/* Clear */}
                    {hasFilters && (
                        <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={() => { setSearch(''); setStatusFilter(''); }}>
                            Clear
                        </Button>
                    )}
                </div>

                {/* ── Table ── */}
                {filteredAttempts.length === 0 && !isLoading ? (
                    <div style={{ background: 'var(--color-bg-card)', borderRadius: 16, border: '1px solid var(--color-border)' }}>
                        <EmptyState
                            icon={<ClipboardList size={48} />}
                            title={hasFilters ? 'No results match your filters' : 'No attempts yet'}
                            description={hasFilters ? 'Try adjusting your search or filter.' : 'Take your first quiz to see your history here.'}
                            action={!hasFilters ? { label: 'Browse Quizzes', onClick: () => navigate('/student/quizzes') } : undefined}
                        />
                    </div>
                ) : (
                    <>
                        {/* Table on tablets and up */}
                        <div className="hidden md:block">
                            <Table
                                columns={columns}
                                data={filteredAttempts}
                                loading={isLoading}
                                onRowClick={(row) => navigate(`/student/results/${row.attemptUuid}`)}
                            />
                        </div>
                        {/* Cards on phones */}
                        <div className="md:hidden flex flex-col gap-3">
                            {isLoading
                                ? [1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: 112, borderRadius: 16 }} />)
                                : filteredAttempts.map(row => (
                                    <button className="qm-tile"
                                        key={row.attemptUuid}
                                        onClick={() => navigate(`/student/results/${row.attemptUuid}`)}
                                        style={{ textAlign: 'left', width: '100%', background: 'var(--color-bg-card)', border: '2px solid var(--color-border)', borderRadius: 16, boxShadow: '3px 3px 0 var(--color-border)', padding: 14, cursor: 'pointer' }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-text-primary)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                                    {row.quizTitle}
                                                </div>
                                                <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 2 }}>{attemptLine(row)}</div>
                                            </div>
                                            <div style={{ fontSize: 20, fontWeight: 800, color: pctColor(row), flexShrink: 0 }}>
                                                {(row.percentage ?? 0).toFixed(0)}%
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--color-border-soft)' }}>
                                            {resultBadge(row)}
                                            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                                                {formatScore(row.marksObtained, row.totalMarksPossible)}
                                                {row.timeTakenSeconds ? ` · ${formatDuration(row.timeTakenSeconds)}` : ''}
                                                {' · '}{row.submittedAt ? formatDate(row.submittedAt) : 'In progress'}
                                            </span>
                                        </div>
                                    </button>
                                ))}
                        </div>
                    </>
                )}

                {/* ── Pagination ── */}
                {totalPages > 1 && (
                    <div style={{ marginTop: 16 }}>
                        <Pagination
                            currentPage={page}
                            totalPages={totalPages}
                            totalElements={totalElements}
                            onPageChange={(p) => setPage(p)}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}
