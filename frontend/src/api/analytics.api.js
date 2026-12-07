import api from './axiosInstance';

export const getAdminDashboard = async () => {
    const { data } = await api.get('/admin/analytics/dashboard');
    return data;
};

export const getQuizAnalytics = async (quizUuid) => {
    const { data } = await api.get(`/admin/analytics/quiz/${quizUuid}`);
    return data;
};

// Backed by analytics-service's AttemptRecord read model:
//   GET /admin/analytics/students                → per-student performance aggregate
//   GET /admin/analytics/quiz/{quizUuid}/attempts → paged attempts for a quiz
// NOTE: rows carry studentUserId + studentEmail (no name/uuid — those are auth data).
export const getAllStudentsPerformance = async ({ page = 0, size = 20 } = {}) => {
    const { data } = await api.get('/admin/analytics/students', {
        params: { page, size },
    });
    return data;
};

export const getAttemptsForQuiz = async (quizUuid, { page = 0, size = 20 } = {}) => {
    const { data } = await api.get(`/admin/analytics/quiz/${quizUuid}/attempts`, {
        params: { page, size },
    });
    return data;
};
