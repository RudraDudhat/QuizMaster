import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList } from 'lucide-react';
import { getPendingReviews } from '../../../api/grading.api';
import { formatDateTime } from '../../../utils/formatters';
import EmptyState from '../../../components/common/EmptyState';
import Pagination from '../../../components/common/Pagination';
import Button from '../../../components/common/Button';
import PageHeader, { CARD } from '../../../components/layout/PageHeader';

const COLS = 'minmax(0, 1.2fr) minmax(0, 1.6fr) 150px 170px 96px';

/** Attempts that still have essay answers to mark, oldest first. */
export default function GradingQueue() {
    const navigate = useNavigate();
    const [page, setPage] = useState(0);

    const { data: response, isLoading } = useQuery({
        queryKey: ['admin-grading-pending', page],
        queryFn: () => getPendingReviews({ page, size: 20 }),
        staleTime: 30_000,
        keepPreviousData: true,
    });

    const items = response?.data?.content ?? [];
    const totalPages = response?.data?.totalPages ?? 0;
    const totalElements = response?.data?.totalElements ?? 0;

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Grading"
                subtitle={totalElements > 0
                    ? `${totalElements} attempt${totalElements === 1 ? ' is' : 's are'} waiting. Students get their result once all of their essays are marked.`
                    : 'Essay answers that need marking by hand appear here.'} />

            {!isLoading && items.length === 0 ? (
                <div className={`${CARD} p-8`}>
                    <EmptyState icon={<ClipboardList size={48} aria-hidden="true" />}
                        title="Nothing to mark"
                        description="When a student submits an essay answer, it shows up here." />
                </div>
            ) : (
                <section className={`${CARD} overflow-hidden`}>
                    <div className="overflow-x-auto">
                        <div className="min-w-[780px]" role="table" aria-label="Attempts to mark">
                            <div role="row" className="grid items-center gap-4 border-b border-[var(--color-border)] px-5 py-3 text-xs font-semibold text-[var(--color-text-secondary)]" style={{ gridTemplateColumns: COLS }}>
                                <span>Student</span><span>Quiz</span><span>Essays to mark</span><span>Submitted</span><span />
                            </div>
                            {isLoading ? Array.from({ length: 5 }).map((_, i) => (
                                <div key={i} className="border-b border-[var(--color-border-soft)] px-5 py-3.5"><div className="skeleton h-9 rounded-md" /></div>
                            )) : items.map((item) => (
                                <div key={item.attemptUuid} role="row" className="grid min-h-[64px] items-center gap-4 border-b border-[var(--color-border-soft)] px-5 py-2" style={{ gridTemplateColumns: COLS }}>
                                    <span className="flex min-w-0 flex-col">
                                        <span className="truncate font-semibold">{item.studentName || item.studentEmail || 'Unknown student'}</span>
                                        {item.studentName && item.studentEmail && <span className="truncate text-[13px] text-[var(--color-text-secondary)]">{item.studentEmail}</span>}
                                    </span>
                                    <span className="truncate" title={item.quizTitle}>{item.quizTitle}</span>
                                    <span>{item.pendingCount} of {item.totalQuestions} questions</span>
                                    <span className="text-[var(--color-text-secondary)]">{formatDateTime(item.submittedAt)}</span>
                                    <Button onClick={() => navigate(`/admin/grading/${item.attemptUuid}`)} aria-label={`Mark ${item.studentName || 'this'} attempt`}>Mark</Button>
                                </div>
                            ))}
                        </div>
                    </div>
                    {!isLoading && (
                        <p className="px-5 py-3.5 text-[13px] text-[var(--color-text-secondary)]">Showing {items.length} of {totalElements} attempts</p>
                    )}
                </section>
            )}

            {totalPages > 1 && (
                <Pagination currentPage={page} totalPages={totalPages} totalElements={totalElements} onPageChange={setPage} />
            )}
        </div>
    );
}
