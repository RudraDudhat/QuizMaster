import api from './axiosInstance';
import useAuthStore from '../store/authStore';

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

// ── Student: study from notes ─────────────────────────
const MULTIPART = { 'Content-Type': 'multipart/form-data' };

export const uploadStudyDoc = async (file) => {
    const form = new FormData();
    form.append('file', file);
    return (await api.post('/student/ai/study', form, { timeout: 180_000, headers: MULTIPART })).data;
};
export const listStudyDocs = async () => (await api.get('/student/ai/study')).data;
export const getStudyDoc = async (uuid) => (await api.get(`/student/ai/study/${uuid}`)).data;
export const replaceStudyFile = async (uuid, file) => {
    const form = new FormData();
    form.append('file', file);
    return (await api.post(`/student/ai/study/${uuid}/file`, form, { timeout: 180_000, headers: MULTIPART })).data;
};
export const askStudyDoc = async (uuid, question) =>
    (await api.post(`/student/ai/study/${uuid}/ask`, { question }, { timeout: 90_000 })).data;
export const studyPracticeQuiz = async (uuid, { topic, count = 5, difficulty = 'MEDIUM' } = {}) =>
    (await api.post(`/student/ai/study/${uuid}/practice`, { topic, count, difficulty }, { timeout: 120_000 })).data;
export const clearStudyChat = async (uuid) => (await api.delete(`/student/ai/study/${uuid}/messages`)).data;
export const deleteStudyDoc = async (uuid) => (await api.delete(`/student/ai/study/${uuid}`)).data;

/**
 * Ask about a study document and receive the answer as it's written
 * (server-sent events). Calls onDelta with text pieces, onDone with the
 * saved message, onImage({ id, image }) when a picture is found.
 * Errors are shaped like axios errors so friendlyError() works on them.
 */
export async function streamStudyAnswer(uuid, question, { signal, onDelta, onDone, onImage } = {}) {
    const url = `${import.meta.env.VITE_API_BASE_URL}/student/ai/study/${uuid}/ask/stream`;
    const open = () => {
        const token = useAuthStore.getState().accessToken ?? localStorage.getItem('accessToken');
        return fetch(url, {
            method: 'POST',
            signal,
            headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: JSON.stringify({ question }),
        });
    };
    const httpError = async (res) => {
        let data = {};
        try { data = await res.json(); } catch { /* not JSON */ }
        const err = new Error(data?.message || `HTTP ${res.status}`);
        err.response = { status: res.status, data };
        return err;
    };

    let res;
    try {
        res = await open();
        if (res.status === 401) {
            // let the axios interceptor refresh the session, then try once more
            await getStudentAiStatus().catch(() => {});
            res = await open();
        }
    } catch (e) {
        if (e?.name === 'AbortError') throw e;
        throw Object.assign(new Error('Network error'), { request: {} }); // friendlyError: connection message
    }
    if (!res.ok || !res.body) throw await httpError(res);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finished = false;
    let gotDone = false;
    const handle = (frame) => {
        let event = 'message';
        const data = [];
        for (const line of frame.split('\n')) {
            if (line.startsWith('event:')) event = line.slice(6).trim();
            else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
        }
        if (!data.length) return;
        const payload = JSON.parse(data.join('\n'));
        if (event === 'delta') onDelta?.(payload.t ?? '');
        else if (event === 'done') { gotDone = true; onDone?.(payload); }
        else if (event === 'image') onImage?.(payload);
        else if (event === 'end') finished = true;
        else if (event === 'error') {
            const err = new Error(payload.message);
            err.response = { status: payload.status ?? 500, data: { message: payload.message } };
            throw err;
        }
    };
    for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        let i;
        while ((i = buffer.indexOf('\n\n')) >= 0) {
            const frame = buffer.slice(0, i);
            buffer = buffer.slice(i + 2);
            handle(frame);
        }
    }
    if (buffer.trim()) handle(buffer);
    if (!finished && !gotDone) {
        const err = new Error('The answer was cut off. Try again.');
        err.response = { status: 502, data: { message: 'The answer was cut off. Try again.' } };
        throw err;
    }
}
