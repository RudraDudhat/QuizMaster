import api from './axiosInstance';

export const getAllStudents = async ({ page = 0, size = 20, keyword } = {}) => {
    const params = { page, size };
    if (keyword) params.keyword = keyword;
    // The list comes from auth-service; attempts, average and pass rate come
    // from analytics-service and are joined by email (best effort).
    const [listRes, perfRes] = await Promise.allSettled([
        api.get('/admin/students', { params }),
        api.get('/admin/analytics/students', { params: { page: 0, size: 500 } }),
    ]);
    if (listRes.status !== 'fulfilled') throw listRes.reason;

    const data = listRes.value.data;
    const pageData = data?.data;
    if (!pageData?.content) return data;

    const perfByEmail = new Map();
    if (perfRes.status === 'fulfilled') {
        for (const row of perfRes.value?.data?.data?.content ?? []) {
            if (row?.studentEmail) perfByEmail.set(row.studentEmail.toLowerCase(), row);
        }
    }
    return {
        ...data,
        data: {
            ...pageData,
            content: pageData.content.map((s) => {
                const perf = perfByEmail.get(String(s.email ?? '').toLowerCase());
                return {
                    ...s,
                    totalAttempts: perf?.totalAttempts ?? 0,
                    averageScore: perf?.averageScore ?? 0,
                    passRate: perf?.passRate ?? 0,
                };
            }),
        },
    };
};

export const getStudentDetail = async (userUuid) => {
    const { data } = await api.get(`/admin/students/${userUuid}`);
    return data;
};

export const updateStudentStatus = async (userUuid, { isActive, reason }) => {
    const { data } = await api.patch(`/admin/students/${userUuid}/status`, { isActive, reason });
    return data;
};

// Microservices: reset moved to attempt-service (it owns the attempt rows) and is
// keyed by the student's EMAIL (denormalized on each attempt), not their uuid.
//   POST /api/v1/admin/attempts/reset  { studentEmail, quizUuid }
export const resetStudentAttempts = async (studentEmail, { quizUuid }) => {
    const { data } = await api.post('/admin/attempts/reset', { studentEmail, quizUuid });
    return data;
};

// Admin Student Management API (preferred names used by pages)
export const suspendStudent = async (userUuid, payload) => updateStudentStatus(userUuid, payload);
// NOTE: pass the student's EMAIL (not uuid) — the reset endpoint keys by email.
export const resetAttempts = async (studentEmail, payload) => resetStudentAttempts(studentEmail, payload);
