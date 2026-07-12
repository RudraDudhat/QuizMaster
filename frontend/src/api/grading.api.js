import api from './axiosInstance';

// Microservices split:
//  - The pending-review queue + read-only review are owned by attempt-service
//    (it holds the answer rows) → /admin/attempts/**
//  - The grade WRITE is owned by grading-service (recomputes score, emits events)
//    → /admin/grading/attempts/{attemptUuid}/questions/{questionUuid}

/* ── GET /api/v1/admin/attempts/pending-reviews ──────────── */
export const getPendingReviews = async ({ page = 0, size = 20 } = {}) => {
    const response = await api.get('/admin/attempts/pending-reviews', {
        params: { page, size },
    });
    return response.data;
};

/* ── GET /api/v1/admin/attempts/{attemptUuid}/review ─────── */
export const getAttemptForGrading = async (attemptUuid) => {
    const response = await api.get(`/admin/attempts/${attemptUuid}/review`);
    return response.data;
};

/* ── POST /api/v1/admin/grading/attempts/{attemptUuid}/questions/{questionUuid} */
export const gradeEssayAnswer = async (attemptUuid, questionUuid, payload) => {
    const response = await api.post(
        `/admin/grading/attempts/${attemptUuid}/questions/${questionUuid}`,
        payload
    );
    return response.data;
};
