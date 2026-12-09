import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Trophy } from 'lucide-react';
import { getStudentLeaderboard } from '../../../api/leaderboard.api';
import { getQuizDetail } from '../../../api/attempt.api';
import LeaderboardTable, { RankBadge } from '../../../components/ui/LeaderboardTable';
import Button from '../../../components/common/Button';
import { formatDuration } from '../../../utils/formatters';
import { friendlyError } from '../../../utils/errors';

/**
 * Student leaderboard for one quiz: top 10 and the student's own place.
 * Reached from the result page and the quiz page.
 */
export default function QuizLeaderboard() {
    const { quizUuid } = useParams();
    const navigate = useNavigate();
    useEffect(() => { window.scrollTo(0, 0); }, [quizUuid]);

    const { data, isLoading, error } = useQuery({
        queryKey: ['student-leaderboard', quizUuid],
        queryFn: () => getStudentLeaderboard(quizUuid),
        retry: false,
    });
    const { data: quizRes } = useQuery({
        queryKey: ['student-quiz-detail', quizUuid],
        queryFn: () => getQuizDetail(quizUuid),
        staleTime: 60_000,
    });

    const board = data?.data;
    const title = board?.quizTitle ?? quizRes?.data?.title ?? 'Quiz';
    const you = board?.you;
    const youInTop = you && (board?.entries ?? []).some((e) => e.isYou);
    const errorText = error ? friendlyError(error, "The leaderboard couldn't be loaded. Try again in a moment.") : null;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
            {/* Breadcrumb: same pattern as the quiz page */}
            <nav aria-label="Breadcrumb" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--color-text-secondary)', minWidth: 0 }}>
                <button type="button" className="qm-link" onClick={() => navigate('/student/quizzes')}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary)', fontWeight: 600, padding: 0, fontSize: 13 }}>
                    Quizzes
                </button>
                <ChevronRight size={14} aria-hidden="true" />
                <button type="button" className="qm-link" onClick={() => navigate(`/student/quizzes/${quizUuid}`)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary)', fontWeight: 600, padding: 0, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>
                    {title}
                </button>
                <ChevronRight size={14} aria-hidden="true" />
                <span aria-current="page" style={{ color: 'var(--color-text-primary)', fontWeight: 500 }}>Leaderboard</span>
            </nav>

            <div>
                <h1 style={{ fontSize: 'clamp(22px,3vw,28px)', fontWeight: 800, margin: 0, color: 'var(--color-text-primary)' }}>Leaderboard</h1>
                <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-text-secondary)' }}>
                    Ranked by each student's best attempt: highest score first, then fastest time.
                </p>
            </div>

            {errorText || (error && !isLoading) ? (
                <div className="box-card" style={{ background: 'var(--color-bg-card)', padding: 28, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                    <Trophy size={36} aria-hidden="true" style={{ color: 'var(--color-border-muted)' }} />
                    <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--color-text-primary)' }}>
                        {errorText ?? "The leaderboard couldn't be loaded."}
                    </p>
                    <Button variant="outline" onClick={() => navigate(`/student/quizzes/${quizUuid}`)}>Back to the quiz</Button>
                </div>
            ) : (
                <>
                    {you && (
                        <div className="box-card" style={{ background: 'var(--color-primary-light)', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                            <RankBadge rank={you.rank} />
                            <div style={{ flex: 1, minWidth: 160 }}>
                                <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-text-primary)' }}>
                                    You're #{you.rank} of {board.totalParticipants}
                                </div>
                                <div style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                                    Best score {Number(you.percentage ?? 0).toFixed(2)}%
                                    {you.timeTakenSeconds != null ? ` in ${formatDuration(you.timeTakenSeconds)}` : ''}
                                    {!youInTop ? '. Keep going to reach the top 10.' : '.'}
                                </div>
                            </div>
                            {you.attemptUuid && (
                                <Button variant="outline" size="sm" onClick={() => navigate(`/student/results/${you.attemptUuid}`)}>
                                    See that result
                                </Button>
                            )}
                        </div>
                    )}
                    <LeaderboardTable entries={board?.entries} loading={isLoading} />
                    {board?.totalParticipants > (board?.entries?.length ?? 0) && (
                        <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)' }}>
                            Showing the top {board.entries.length} of {board.totalParticipants} students.
                        </p>
                    )}
                </>
            )}
        </div>
    );
}
