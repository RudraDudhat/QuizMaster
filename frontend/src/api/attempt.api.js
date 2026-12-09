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

// Starts a timed question's own clock on first open; on later opens it only
// reports what is left (server clock). { remainingSeconds, locked, ... }
export const openQuestion = async (attemptUuid, quizQuestionUuid) => {
    const { data } = await api.post(`/student/attempts/${attemptUuid}/questions/${quizQuestionUuid}/open`);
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
            myGroups: (groups ?? []).map((g) => ({ ...g, groupUuid: g.groupUuid ?? g.uuid })),
            // A failed groups call must not look like "you are in no groups".
            groupsError: groupsRes.status === 'rejected'
                ? `${groupsRes.reason?.response?.status ?? 'network error'}: ${groupsRes.reason?.response?.data?.message ?? groupsRes.reason?.message ?? 'request failed'}`
                : null,
            upcomingQuizzes: (upcoming ?? []).slice(0, 3),
        },
    };
};

// quiz-service owns the quiz catalog but not attempts, so "attempts used",
// "attempts remaining", "best score" and "passed" are not in its response.
// They are worked out here from the student's own attempt history.
async function getMyAttemptStats() {
    const stats = new Map();   // quizUuid -> { used, best, passed }
    try {
        const { data } = await api.get('/student/attempts/history', { params: { page: 0, size: 200 } });
        for (const a of data?.data?.content ?? []) {
            if (a.status === 'INVALIDATED') continue;   // reset by an admin: does not count
            const s = stats.get(a.quizUuid) ?? { used: 0, best: null, passed: false };
            s.used += 1;
            if (a.status !== 'IN_PROGRESS' && !a.hasPendingReview && a.percentage != null) {
                const pct = Number(a.percentage);
                s.best = s.best == null ? pct : Math.max(s.best, pct);
            }
            if (a.isPassed === true) s.passed = true;
            stats.set(a.quizUuid, s);
        }
    } catch { /* the catalog still renders without these */ }
    return stats;
}

function withAttemptStats(quiz, stats) {
    if (!quiz) return quiz;
    const s = stats.get(quiz.uuid);
    const used = quiz.attemptsUsed ?? s?.used ?? 0;
    const remaining = quiz.attemptsRemaining
        ?? (quiz.maxAttempts ? Math.max(0, quiz.maxAttempts - used) : null);
    // quiz-service reports AVAILABLE for everyone; it does not know this
    // student's attempt count, so the per-student status is decided here.
    const quizStatus = remaining === 0 && (!quiz.quizStatus || quiz.quizStatus === 'AVAILABLE')
        ? 'MAX_ATTEMPTS_REACHED'
        : quiz.quizStatus;
    return {
        ...quiz,
        quizStatus,
        attemptsUsed: used,
        attemptsRemaining: remaining,
        studentBestPercentage: quiz.studentBestPercentage ?? s?.best ?? null,
        isPassed: quiz.isPassed ?? (s ? s.passed : null),
    };
}

export const getAvailableQuizzes = async ({ page = 0, size = 20 } = {}) => {
    const [{ data }, stats] = await Promise.all([
        api.get('/student/quizzes', { params: { page, size } }),
        getMyAttemptStats(),
    ]);
    const pageData = data?.data;
    if (!pageData?.content) return data;
    return {
        ...data,
        data: { ...pageData, content: pageData.content.map((q) => withAttemptStats(q, stats)) },
    };
};

export const getQuizDetailForStudent = async (quizUuid) => {
    const [{ data }, stats] = await Promise.all([
        api.get(`/student/quizzes/${quizUuid}`),
        getMyAttemptStats(),
    ]);
    if (!data?.data) return data;
    return { ...data, data: withAttemptStats(data.data, stats) };
};

// Alias used by QuizDetail page
export const getQuizDetail = getQuizDetailForStudent;