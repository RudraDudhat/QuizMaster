import api from './axiosInstance';

// Microservices: start moved to POST /student/attempts with quizUuid in the body
// (so the gateway can route /student/attempts to attempt-service separately from
// the /student/quizzes catalog, which lives in quiz-service).
export const startAttempt = async (quizUuid, { accessCode } = {}) => {
    const normalizedCode = typeof accessCode === 'string' ? accessCode.trim() : '';
    const payload = { quizUuid };
    if (normalizedCode) payload.accessCode = normalizedCode;
    const { data } = await api.post('/student/attempts', payload);
    return data;
};

export const saveAnswer = async (attemptUuid, answerData) => {
    const { data } = await api.post(`/student/attempts/${attemptUuid}/answer`, answerData);
    return data;
};

export const submitAttempt = async (attemptUuid) => {
    const { data } = await api.post(`/student/attempts/${attemptUuid}/submit`);
    return data;
};

export const getAttemptResult = async (attemptUuid) => {
    const { data } = await api.get(`/student/attempts/${attemptUuid}/result`);
    return data;
};

export const getAttemptReview = async (attemptUuid) => {
    const { data } = await api.get(`/student/attempts/${attemptUuid}/review`);
    return data;
};

export const getAttemptHistory = async ({ page = 0, size = 20 } = {}) => {
    const { data } = await api.get('/student/attempts/history', {
        params: { page, size },
    });
    return data;
};

export const logAuditEvent = async (attemptUuid, { eventType, eventData }) => {
    const { data } = await api.post(`/student/attempts/${attemptUuid}/audit`, {
        eventType,
        eventData,
    });
    return data;
};

// Microservices: the unified /student/dashboard no longer exists — it was split
// across analytics-service (attempt stats), auth-service (profile + groups) and
// quiz-service (catalog). We reassemble it client-side so callers keep the same
// shape ({ data: { ...stats, currentStreak, xpPoints, myGroups, upcomingQuizzes }}).
export const getStudentDashboard = async () => {
    const pick = (res, fallback) => {
        const body = res?.data;
        return (body && typeof body === 'object' && 'data' in body ? body.data : body) ?? fallback;
    };

    const [statsRes, profileRes, groupsRes, quizzesRes] = await Promise.allSettled([
        api.get('/student/analytics/me'),
        api.get('/auth/me'),
        api.get('/student/groups/me'),
        api.get('/student/quizzes', { params: { page: 0, size: 3 } }),
    ]);

    const stats = statsRes.status === 'fulfilled' ? pick(statsRes.value, {}) : {};
    const profile = profileRes.status === 'fulfilled' ? pick(profileRes.value, {}) : {};
    const groups = groupsRes.status === 'fulfilled' ? pick(groupsRes.value, []) : [];
    const quizzesPayload = quizzesRes.status === 'fulfilled' ? pick(quizzesRes.value, {}) : {};
    const upcoming = Array.isArray(quizzesPayload) ? quizzesPayload : (quizzesPayload.content ?? []);

    return {
        success: true,
        data: {
            ...stats,
            currentStreak: profile.streakDays ?? profile.currentStreak ?? 0,
            xpPoints: profile.xpPoints ?? 0,
            myGroups: groups ?? [],
            upcomingQuizzes: (upcoming ?? []).slice(0, 3),
        },
    };
};

export const getAvailableQuizzes = async ({ page = 0, size = 20 } = {}) => {
    const { data } = await api.get('/student/quizzes', {
        params: { page, size },
    });
    return data;
};

export const getQuizDetailForStudent = async (quizUuid) => {
    const { data } = await api.get(`/student/quizzes/${quizUuid}`);
    return data;
};

// Alias used by QuizDetail page
export const getQuizDetail = getQuizDetailForStudent;