import api from './axiosInstance';

import { friendlyError } from '../utils/errors';

/**
 * AI features (Gemini). Limits and "AI is busy" come back as plain
 * sentences and are shown; anything technical becomes the fallback.
 */
export const aiErrorMessage = (err, fallback = "AI help isn't available right now. Try again in a little while.") =>
    friendlyError(err, fallback);

// ── Admin ─────────────────────────────────────────────
export const getAdminAiStatus = async () => (await api.get('/admin/ai/status')).data;

export const generateQuestions = async ({ topic, count, difficulty, types, file, totalMarks, perQuestionTime, timeBudgetSeconds }) => {
    const form = new FormData();
    if (topic) form.append('topic', topic);
    form.append('count', String(count));
    form.append('difficulty', difficulty);
    (types ?? []).forEach((t) => form.append('types', t));
    if (totalMarks) form.append('totalMarks', String(totalMarks));
    if (perQuestionTime) form.append('perQuestionTime', 'true');
    if (timeBudgetSeconds) form.append('timeBudgetSeconds', String(timeBudgetSeconds));
    if (file) form.append('file', file);
    return (await api.post('/admin/ai/questions/generate', form, { timeout: 120_000, headers: { 'Content-Type': 'multipart/form-data' } })).data;
};

/** what: 'explanation' | 'hint' */
export const writeQuestionHelp = async (payload) =>
    (await api.post('/admin/ai/questions/write', payload, { timeout: 60_000 })).data;

export const suggestEssayGrade = async (payload) =>
    (await api.post('/admin/ai/essays/suggest-grade', payload, { timeout: 60_000 })).data;

export const checkQuizQuality = async (payload) =>
    (await api.post('/admin/ai/quizzes/quality-check', payload, { timeout: 90_000 })).data;

export const getAiSettings = async () => (await api.get('/admin/ai/settings')).data;
export const updateAiSettings = async (studentFeaturesEnabled) =>
    (await api.put('/admin/ai/settings', { studentFeaturesEnabled })).data;

// ── Student ───────────────────────────────────────────
export const getStudentAiStatus = async () => (await api.get('/student/ai/status')).data;

export const explainAnswer = async (attemptUuid, questionUuid) =>
    (await api.post(`/student/ai/attempts/${attemptUuid}/questions/${questionUuid}/explain`, null, { timeout: 60_000 })).data;

export const getStudySummary = async (attemptUuid) =>
    (await api.post(`/student/ai/attempts/${attemptUuid}/summary`, null, { timeout: 60_000 })).data;

export const practiceFromAttempt = async (attemptUuid, count = 5) =>
    (await api.post(`/student/ai/practice/from-attempt/${attemptUuid}`, null, { params: { count }, timeout: 120_000 })).data;

export const createPracticeQuiz = async ({ prompt, count, difficulty, file }) => {
    const form = new FormData();
    if (prompt) form.append('prompt', prompt);
    form.append('count', String(count));
    form.append('difficulty', difficulty);
    if (file) form.append('file', file);
    return (await api.post('/student/ai/practice', form, { timeout: 120_000, headers: { 'Content-Type': 'multipart/form-data' } })).data;
};

export const listPracticeQuizzes = async () => (await api.get('/student/ai/practice')).data;
export const getPracticeQuiz = async (uuid) => (await api.get(`/student/ai/practice/${uuid}`)).data;
export const savePracticeScore = async (uuid, score, total) =>
    (await api.post(`/student/ai/practice/${uuid}/score`, { score, total })).data;
export const deletePracticeQuiz = async (uuid) => (await api.delete(`/student/ai/practice/${uuid}`)).data;
export const reportPracticeQuestion = async (uuid, questionIndex, reason) =>
    (await api.post(`/student/ai/practice/${uuid}/report`, { questionIndex, reason })).data;
