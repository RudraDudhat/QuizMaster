import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Clock } from 'lucide-react';
import { getAttemptHistory } from '../../../api/attempt.api';
import { formatDate, formatDuration } from '../../../utils/formatters';
import EmptyState from '../../../components/common/EmptyState';
import Pagination from '../../../components/common/Pagination';
import PageHeader, { FIELD, CARD, CHIP, CHIP_TONE } from '../../../components/layout/PageHeader';
import pressable from '../../../utils/pressable';

const COLS = 'minmax(0, 2fr) 130px 90px 140px 110px 110px';

function resultChip(a) {
    if (a.hasPendingReview) return { text: 'Awaiting grade', tone: CHIP_TONE.amber };
    return a.isPassed ? { text: 'Passed', tone: CHIP_TONE.mint } : { text: 'Failed', tone: CHIP_TONE.red };
}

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

    const rows = attempts
        .filter((a) => {
            if (statusFilter === 'PENDING') return a.hasPendingReview;
            if (statusFilter === 'PASSED') return !a.hasPendingReview && a.isPassed;
            if (statusFilter === 'FAILED') return !a.hasPendingReview && !a.isPassed;
            return true;
        })
        .filter((a) => (search ? a.quizTitle?.toLowerCase().includes(search.toLowerCase()) : true));
    const hasFilters = !!(statusFilter || search);
    const quizCount = new Set(attempts.map((a) => a.quizUuid)).size;

    return (
        <div className="flex flex-col gap-6">
            <PageHeader title="History"
                subtitle={isLoading ? ' ' : totalElements === 0 ? 'Your attempts appear here.'
                    : `${totalElements} attempt${totalElements === 1 ? '' : 's'}${totalPages <= 1 ? ` across ${quizCount} quiz${quizCount === 1 ? '' : 'zes'}` : ''}.`} />

            <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="hsearch" className="sr-only">Search attempts</label>
                <input id="hsearch" type="search" placeholder="Search by quiz name" value={search} onChange={(e) => setSearch(e.target.value)}
                    className={`${FIELD} flex-[1_1_260px] max-w-[360px]`} />
                <label htmlFor="hresult" className="sr-only">Result</label>
                <select id="hresult" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={FIELD}>
                    <option value="">All results</option>
                    <option value="PASSED">Passed</option>
                    <option value="FAILED">Failed</option>
                    <option value="PENDING">Awaiting grade</option>
                </select>
            </div>

            {!isLoading && rows.length === 0 ? (
                <EmptyState icon={<Clock size={40} />}
                    title={hasFilters ? 'No attempts match' : 'No attempts yet'}
                    description={hasFilters ? 'Try a different search or result.' : 'Take your first quiz to see it here.'}
                    action={hasFilters ? undefined : { label: 'Browse quizzes', onClick: () => navigate('/student/quizzes') }} />
            ) : (
                <section className={`${CARD} overflow-hidden`}>
                    <div className="overflow-x-auto">
                        <div className="min-w-[780px]" role="table" aria-label="Attempts">
                            <div role="row" className="grid gap-4 px-5 py-3 border-b border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)]" style={{ gridTemplateColumns: COLS }}>
                                <span role="columnheader">Quiz</span><span role="columnheader">Date</span><span role="columnheader">Score</span>
                                <span role="columnheader">Result</span><span role="columnheader">Time taken</span><span />
                            </div>
                            {isLoading ? Array.from({ length: 8 }).map((_, i) => (
                                <div key={i} className="px-5 py-3 border-b border-[var(--color-border-soft)]"><div className="skeleton h-9 rounded-md" /></div>
                            )) : rows.map((a) => {
                                const chip = resultChip(a);
                                const open = () => navigate(`/student/results/${a.attemptUuid}`);
                                return (
                                    <div key={a.attemptUuid} role="row" {...pressable(open, `View result for ${a.quizTitle}`)}
                                        className="qm-row cursor-pointer grid items-center gap-4 min-h-[60px] px-5 py-2 border-b border-[var(--color-border-soft)]" style={{ gridTemplateColumns: COLS }}>
                                        <span className="flex min-w-0 flex-col">
                                            <span className="font-semibold truncate">{a.quizTitle}</span>
                                            <span className="text-[13px] text-[var(--color-text-secondary)]">
                                                Attempt {a.attemptNumber ?? 1}{a.status === 'AUTO_SUBMITTED' && ', submitted for you'}
                                            </span>
                                        </span>
                                        <span className="text-[var(--color-slate)]">{formatDate(a.submittedAt ?? a.startedAt)}</span>
                                        <span className="font-display text-base font-semibold">{a.hasPendingReview ? '—' : `${Math.round(a.percentage ?? 0)}%`}</span>
                                        <span><span className={`${CHIP} ${chip.tone}`}>{chip.text}</span></span>
                                        <span className="text-[var(--color-slate)]">{a.timeTakenSeconds != null ? formatDuration(a.timeTakenSeconds) : '—'}</span>
                                        <Link to={`/student/results/${a.attemptUuid}`} onClick={(e) => e.stopPropagation()}
                                            className="inline-flex min-h-[44px] items-center font-semibold no-underline">View result</Link>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                    <div className="px-5 py-2">
                        <Pagination currentPage={page} totalPages={totalPages} totalElements={totalElements} onPageChange={(p) => setPage(p)} />
                    </div>
                </section>
            )}
        </div>
    );
}
