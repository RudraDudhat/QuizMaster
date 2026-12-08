import api from './axiosInstance';

// The admin pages were written for one backend that returned everything in a
// single response. With microservices, analytics-service only knows what the
// "attempt graded" events carry (email + numeric user id, quiz title, scores).
// Names, uuids and quiz status live in auth-service and quiz-service, so the
// functions below fetch those too and return the shape the pages read.

/** Spring pages put the count at the top level or under `page`, depending on configuration. */
const totalOf = (res) => {
    if (res.status !== 'fulfilled') return null;
    const page = res.value?.data?.data;
    return page?.totalElements ?? page?.page?.totalElements ?? null;
};

// email -> { uuid, fullName } for joining analytics rows to real students.
// Best effort and briefly cached: if it fails, rows fall back to the email.
let directory = null;
async function getStudentDirectory() {
    if (directory && Date.now() - directory.at < 60_000) return directory.byEmail;
    const byEmail = new Map();
    try {
        const { data } = await api.get('/admin/students', { params: { page: 0, size: 500 } });
        for (const s of data?.data?.content ?? []) {
            if (s?.email) byEmail.set(s.email.toLowerCase(), s);
        }
    } catch { /* names and links are optional */ }
    directory = { at: Date.now(), byEmail };
    return byEmail;
}

const withStudent = (row, byEmail) => {
    const student = byEmail.get(String(row.studentEmail ?? '').toLowerCase());
    return {
        ...row,
        studentUuid: student?.uuid ?? null,
        studentName: student?.fullName ?? row.studentEmail ?? 'Unknown student',
    };
};

// Status of a quiz that the "selectable" list leaves out (it only returns
// draft and published quizzes). Archived quizzes still load by uuid; a quiz
// that was deleted does not, so a not-found answer means DELETED.
async function lookupQuizStatus(quizUuid) {
    try {
        const { data } = await api.get(`/admin/quizzes/${quizUuid}`);
        return data?.data?.status ?? null;
    } catch (err) {
        const code = err?.response?.status;
        return code === 400 || code === 404 ? 'DELETED' : null;
    }
}

export const getAdminDashboard = async () => {
    const [dashRes, studentsRes, quizzesRes, activeRes, selectableRes, directoryRes] = await Promise.allSettled([
        api.get('/admin/analytics/dashboard'),
        api.get('/admin/students', { params: { page: 0, size: 1 } }),
        api.get('/admin/quizzes', { params: { page: 0, size: 1 } }),
        api.get('/admin/quizzes/status/PUBLISHED', { params: { page: 0, size: 1 } }),
        api.get('/admin/quizzes/selectable'),
        getStudentDirectory(),
    ]);
    if (dashRes.status !== 'fulfilled') throw dashRes.reason;

    const envelope = dashRes.value.data;
    const dash = envelope?.data ?? {};
    const selectable = selectableRes.status === 'fulfilled' ? (selectableRes.value?.data?.data ?? []) : [];
    const statusByUuid = new Map(selectable.map((q) => [String(q.quizUuid), q.status]));

    // Analytics keeps history for quizzes that were later archived or deleted.
    const missing = (dash.topQuizzes ?? [])
        .filter((q) => !q.status && q.quizUuid && !statusByUuid.has(String(q.quizUuid)));
    await Promise.all(missing.map(async (q) => {
        const status = await lookupQuizStatus(q.quizUuid);
        if (status) statusByUuid.set(String(q.quizUuid), status);
    }));

    return {
        ...envelope,
        data: {
            ...dash,
            // Real totals; fall back to "students/quizzes that have attempts".
            totalStudents: totalOf(studentsRes) ?? dash.distinctStudents ?? 0,
            totalQuizzes: totalOf(quizzesRes) ?? dash.distinctQuizzes ?? 0,
            activeQuizzes: totalOf(activeRes) ?? 0,
            // Who made each attempt: analytics only stores the email.
            recentAttempts: (dash.recentAttempts ?? []).map((a) =>
                withStudent(a, directoryRes.status === 'fulfilled' ? directoryRes.value : new Map())),
            topQuizzes: (dash.topQuizzes ?? []).map((q) => ({
                ...q,
                title: q.title ?? q.quizTitle ?? '',
                avgScore: q.avgScore ?? q.averagePercentage ?? null,
                status: q.status ?? statusByUuid.get(String(q.quizUuid)) ?? null,
            })),
        },
    };
};

// Totals come from analytics-service; the per-question breakdown comes from
// attempt-service, which owns the answer rows. The breakdown is optional: if
// that call fails the rest of the page still loads.
export const getQuizAnalytics = async (quizUuid) => {
    const [{ data }, questionsRes] = await Promise.all([
        api.get(`/admin/analytics/quiz/${quizUuid}`),
        api.get(`/admin/attempts/quiz/${quizUuid}/question-stats`).catch(() => null),
    ]);
    const questionAccuracies = questionsRes?.data?.data;
    if (!Array.isArray(questionAccuracies) || !data?.data) return data;
    return { ...data, data: { ...data.data, questionAccuracies } };
};

// GET /admin/analytics/students → per-student aggregate (percentages).
export const getAllStudentsPerformance = async ({ page = 0, size = 20 } = {}) => {
    const [{ data }, byEmail] = await Promise.all([
        api.get('/admin/analytics/students', { params: { page, size } }),
        getStudentDirectory(),
    ]);
    const pageData = data?.data;
    if (!pageData?.content) return data;
    return {
        ...data,
        data: {
            ...pageData,
            content: pageData.content.map((row) => {
                const joined = withStudent(row, byEmail);
                return { ...joined, fullName: joined.studentName, email: row.studentEmail };
            }),
        },
    };
};

// GET /admin/analytics/quiz/{quizUuid}/attempts → paged attempts for a quiz.
export const getAttemptsForQuiz = async (quizUuid, { page = 0, size = 20 } = {}) => {
    const [{ data }, byEmail] = await Promise.all([
        api.get(`/admin/analytics/quiz/${quizUuid}/attempts`, { params: { page, size } }),
        getStudentDirectory(),
    ]);
    const pageData = data?.data;
    if (!pageData?.content) return data;
    return {
        ...data,
        data: { ...pageData, content: pageData.content.map((row) => withStudent(row, byEmail)) },
    };
};
