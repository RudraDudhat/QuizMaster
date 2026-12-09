import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getStudentLeaderboard } from '../../../api/leaderboard.api';
import { getQuizDetail } from '../../../api/attempt.api';
import LeaderboardTable from '../../../components/ui/LeaderboardTable';
import { friendlyError } from '../../../utils/errors';
import PageHeader, { CARD } from '../../../components/layout/PageHeader';

/** Student leaderboard for one quiz: the podium, the top places and the student's own row. */
export default function QuizLeaderboard() {
    const { quizUuid } = useParams();
    useEffect(() => { window.scrollTo(0, 0); }, [quizUuid]);

    const { data, isLoading, error } = useQuery({ queryKey: ['student-leaderboard', quizUuid], queryFn: () => getStudentLeaderboard(quizUuid), retry: false });
    const { data: quizRes } = useQuery({ queryKey: ['student-quiz-detail', quizUuid], queryFn: () => getQuizDetail(quizUuid), staleTime: 60_000 });
    const board = data?.data;
    const title = board?.quizTitle ?? quizRes?.data?.title ?? 'Quiz';
    const errorText = error ? friendlyError(error, "The leaderboard couldn't be loaded. Try again in a moment.") : null;

    return (
        <div className="flex flex-col gap-6">
            <PageHeader title="Leaderboard" subtitle={title}>
                <nav aria-label="Breadcrumb" className="text-[13px]">
                    <Link to="/student/quizzes" className="font-semibold no-underline">Quizzes</Link>
                    <span className="mx-1.5 text-[var(--color-text-secondary)]" aria-hidden="true">/</span>
                    <Link to={`/student/quizzes/${quizUuid}`} className="font-semibold no-underline">Quiz</Link>
                </nav>
            </PageHeader>
            {errorText ? (
                <p className={`${CARD} p-6 text-[var(--color-text-secondary)]`}>{errorText}</p>
            ) : (
                <>
                    {board && (
                        <p className="text-[var(--color-text-secondary)]">
                            {board.totalParticipants} student{board.totalParticipants === 1 ? '' : 's'} ranked by best attempt: highest score first, then fastest time.
                            {board.you && <> You are <strong className="font-semibold text-[var(--color-text-primary)]">#{board.you.rank}</strong>.</>}
                        </p>
                    )}
                    <LeaderboardTable entries={board?.entries} loading={isLoading} you={board?.you} />
                </>
            )}
        </div>
    );
}
