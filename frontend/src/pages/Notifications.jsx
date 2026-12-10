import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Bell } from 'lucide-react';
import { getNotifications, markAsRead, markAllAsRead } from '../api/notification.api';
import { formatTimeAgo, formatDateTime } from '../utils/formatters';
import { friendlyError } from '../utils/errors';
import PageHeader, { CARD, PILL_ON, PILL_OFF } from '../components/layout/PageHeader';
import Button from '../components/common/Button';
import Pagination from '../components/common/Pagination';
import EmptyState from '../components/common/EmptyState';

/** Same mapping the bell uses: old backend-style links point at the result page. */
function linkFor(n) {
    if (['ATTEMPT', 'QUIZ_ATTEMPT'].includes(n?.referenceType) && n?.referenceUuid) return `/student/results/${n.referenceUuid}`;
    const url = n?.actionUrl;
    if (!url || url === '#') return null;
    const m = url.match(/^\/(?:quizzes\/)?attempts\/([^/]+)(?:\/result)?$/);
    return m ? `/student/results/${m[1]}` : url;
}

/** Every notification, read or not, newest first. Shared by students and admins. */
export default function Notifications() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [page, setPage] = useState(0);
    const [unreadOnly, setUnreadOnly] = useState(false);

    const { data: res, isLoading } = useQuery({
        queryKey: ['notifications-page', page],
        queryFn: () => getNotifications({ page, size: 20 }),
        keepPreviousData: true,
        staleTime: 15_000,
    });
    const all = res?.data?.content ?? [];
    const items = unreadOnly ? all.filter((n) => !n.isRead) : all;
    const totalElements = res?.data?.totalElements ?? 0;
    const totalPages = res?.data?.totalPages ?? 0;

    const refreshAll = () => {
        queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
        queryClient.invalidateQueries({ queryKey: ['notifications-list'] });
        queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
    };
    const readOne = useMutation({ mutationFn: (uuid) => markAsRead(uuid), onSuccess: refreshAll });
    const readAll = useMutation({
        mutationFn: markAllAsRead,
        onSuccess: () => { toast.success('All notifications marked as read'); refreshAll(); },
        onError: (err) => toast.error(friendlyError(err, 'Could not mark them as read. Try again.')),
    });

    const open = (n) => {
        if (!n.isRead) readOne.mutate(n.uuid);
        const to = linkFor(n);
        if (to) navigate(to);
    };

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Notifications" subtitle={`${Number(totalElements).toLocaleString()} in total. Read ones stay here.`} />

            <div className="flex flex-wrap items-center gap-2">
                <button type="button" aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)} className={!unreadOnly ? PILL_ON : PILL_OFF}>All</button>
                <button type="button" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)} className={unreadOnly ? PILL_ON : PILL_OFF}>Unread</button>
                <div className="ml-auto">
                    <Button variant="outline" loading={readAll.isPending} disabled={!all.some((n) => !n.isRead)} onClick={() => readAll.mutate()}>Mark all as read</Button>
                </div>
            </div>

            <section className={`${CARD} overflow-hidden`}>
                {isLoading ? Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="border-b border-[var(--color-border-soft)] px-5 py-4"><div className="skeleton h-10 rounded-md" /></div>
                )) : items.length === 0 ? (
                    <div className="p-8">
                        <EmptyState icon={<Bell size={40} />} title={unreadOnly ? 'Nothing unread' : 'No notifications yet'}
                            description={unreadOnly ? 'You have read everything on this page.' : 'Results, grades and new quizzes show up here.'} />
                    </div>
                ) : items.map((n) => {
                    const to = linkFor(n);
                    return (
                        <button key={n.uuid} type="button" onClick={() => open(n)}
                            className={`qm-row grid w-full grid-cols-[12px_1fr_auto] items-start gap-3 border-b border-[var(--color-border-soft)] px-5 py-3.5 text-left last:border-b-0 ${n.isRead ? '' : 'bg-[var(--color-primary-light)]'} ${to ? '' : 'cursor-default'}`}>
                            <span aria-hidden="true" className="mt-1.5 h-2 w-2 rounded-full" style={{ background: n.isRead ? 'var(--color-border-muted)' : 'var(--color-primary)' }} />
                            <span className="flex min-w-0 flex-col gap-0.5">
                                <span className="font-semibold">{n.title}{!n.isRead && <span className="sr-only"> (unread)</span>}</span>
                                <span className="text-[var(--color-slate)]">{n.message}</span>
                            </span>
                            <span className="whitespace-nowrap text-[13px] text-[var(--color-text-secondary)]" title={formatDateTime(n.createdAt)}>{formatTimeAgo(n.createdAt)}</span>
                        </button>
                    );
                })}
            </section>

            <Pagination currentPage={page} totalPages={totalPages} totalElements={totalElements} onPageChange={setPage} />
        </div>
    );
}
