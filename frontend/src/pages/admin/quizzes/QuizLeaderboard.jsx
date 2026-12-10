import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BarChart2 } from 'lucide-react';
import PageHeader from '../../../components/layout/PageHeader';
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
        <div className="flex flex-col gap-5">
            <PageHeader title="Leaderboard"
                subtitle={board ? `${board.quizTitle ?? 'Quiz'}: ${board.totalParticipants} student${board.totalParticipants === 1 ? '' : 's'} ranked by best attempt.` : ' '}>
                <nav aria-label="Breadcrumb" className="text-[13px]">
                    <button type="button" className="qm-link font-semibold text-[var(--color-primary)]" onClick={() => navigate('/admin/quizzes')}>Quizzes</button>
                    <span className="mx-1.5 text-[var(--color-text-secondary)]" aria-hidden="true">/</span>
                    <span className="text-[var(--color-text-secondary)]">Leaderboard</span>
                </nav>
            </PageHeader>
            <div>
                <Button variant="outline" icon={<BarChart2 size={16} />} onClick={() => navigate(`/admin/analytics?tab=quizzes&quiz=${quizUuid}`)}>Quiz analytics</Button>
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
