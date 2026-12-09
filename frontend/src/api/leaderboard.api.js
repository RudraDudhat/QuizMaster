import api from './axiosInstance';

/**
 * Leaderboards rank each student's best fully graded attempt of a quiz:
 * highest score first, then less time, then earlier submit.
 */

// Student: top 10 + their own row. Fails (400) when the quiz has no
// leaderboard or the student hasn't finished it yet.
export const getStudentLeaderboard = async (quizUuid) => {
    const { data } = await api.get(`/student/attempts/leaderboard/${quizUuid}`);
    return data;
};

// Admin: everyone, with email and the suspicious-activity flag.
export const getAdminLeaderboard = async (quizUuid) => {
    const { data } = await api.get(`/admin/attempts/quiz/${quizUuid}/leaderboard`);
    return data;
};
