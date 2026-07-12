import api from './axiosInstance';

export const getAllStudents = async ({ page = 0, size = 20, keyword } = {}) => {
    const params = { page, size };
    if (keyword) params.keyword = keyword;
    const { data } = await api.get('/admin/students', { params });
    return data;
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
