import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, BarChart2 } from 'lucide-react';
import { getAdminLeaderboard } from '../../../api/leaderboard.api';
import LeaderboardTable from '../../../components/ui/LeaderboardTable';
import Button from '../../../components/common/Button';

/**
 * Admin leaderboard for one quiz: every student's best graded attempt.
 * Reached from the quiz list menu and from Analytics. A row opens that
 * attempt's answers.
 */
export default function AdminQuizLeaderboard() {
    const { quizUuid } = useParams();
    const navigate = useNavigate();
    const { data, isLoading, isError } = useQuery({
        queryKey: ['admin-leaderboard', quizUuid],
        queryFn: () => getAdminLeaderboard(quizUuid),
    });
    const board = data?.data;

    return (
        <div className="space-y-5">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-[var(--color-text-secondary)] min-w-0">
                <button type="button" className="qm-link font-semibold text-[var(--color-primary)]" onClick={() => navigate('/admin/quizzes')}>Quizzes</button>
                <ChevronRight size={14} aria-hidden="true" />
                <span className="truncate max-w-[260px]">{board?.quizTitle ?? 'Quiz'}</span>
                <ChevronRight size={14} aria-hidden="true" />
                <span aria-current="page" className="font-medium text-[var(--color-text-primary)]">Leaderboard</span>
            </nav>

            <div className="flex items-end justify-between gap-3 flex-wrap">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)]">Leaderboard</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-1">
                        {board ? `${board.totalParticipants} student${board.totalParticipants === 1 ? '' : 's'} ranked by best attempt: highest score, then fastest time.` : 'Ranked by best attempt: highest score, then fastest time.'}
                    </p>
                </div>
                <Button variant="outline" size="sm" icon={<BarChart2 size={14} />} onClick={() => navigate(`/admin/analytics?tab=quizzes&quiz=${quizUuid}`)}>
                    Quiz analytics
                </Button>
            </div>

            {isError ? (
                <p className="text-sm text-[var(--color-danger)]">The leaderboard couldn't be loaded. Try again in a moment.</p>
            ) : (
                <LeaderboardTable
                    admin
                    entries={board?.entries}
                    loading={isLoading}
                    onRowClick={(e) => e.attemptUuid && navigate(`/admin/attempts/${e.attemptUuid}`)}
                />
            )}
        </div>
    );
}
