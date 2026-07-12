import api from './axiosInstance';

export const getAdminDashboard = async () => {
    const { data } = await api.get('/admin/analytics/dashboard');
    return data;
};

export const getQuizAnalytics = async (quizUuid) => {
    const { data } = await api.get(`/admin/analytics/quiz/${quizUuid}`);
    return data;
};

// ⚠️ NOT YET AVAILABLE in analytics-service. The monolith exposed these two, but
// the microservice only implements /admin/analytics/dashboard and
// /admin/analytics/quiz/{uuid}. These calls will 404 until analytics-service adds
// them (its AttemptRecord read model can back both — per-student aggregate and
// per-quiz attempt list). Left in place so imports don't break.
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
