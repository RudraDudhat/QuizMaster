import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertTriangle } from 'lucide-react';
import { saveAnswer, submitAttempt, logAuditEvent, openQuestion } from '../../../api/attempt.api';
import { truncateText } from '../../../utils/formatters';
import { TAB_SWITCH_LIMIT, tabSwitchWarning } from '../../../utils/autoSubmit';
import { isFullscreen, enterFullscreen } from '../../../utils/fullscreen';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Spinner from '../../../components/common/Spinner';
import QuestionRenderer from '../../../components/quiz-taking/QuestionRenderer';
import CountdownTimer from '../../../components/quiz-taking/CountdownTimer';
import QuestionCountdown from '../../../components/quiz-taking/QuestionCountdown';
import QuestionNavigator from '../../../components/quiz-taking/QuestionNavigator';
import { getNavState, isAnswered } from '../../../components/quiz-taking/answerState';

// ─── Helpers ──────────────────────────────────────────────
// Stable reference for "no answer yet" so memoised children do not see a
// new object on every render.
const EMPTY_ANS = Object.freeze({});
const EMPTY_QUESTIONS = Object.freeze([]);

function getDifficultyColor(d) {
    if (!d) return 'var(--color-text-subtle)';
    switch (String(d).toUpperCase()) {
        case 'EASY':   return 'var(--color-success)';
        case 'MEDIUM': return 'var(--color-warning)';
        case 'HARD':   return 'var(--color-danger)';
        default:       return 'var(--color-text-subtle)';
    }
}

// ─── Styles ───────────────────────────────────────────────
// Question-type rendering (option buttons, drag/drop, etc.) lives in
// components/quiz-taking/QuestionRenderer.jsx and the navigator grid in
// QuestionNavigator.jsx — only the top-bar style remains here.
const css = {
    topBar: {
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
        height: 56, background: 'var(--color-bg-card)', borderBottom: '1px solid var(--color-border)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 20px', gap: 12,
    },
};

// ─── MCQ Single ───────────────────────────────────────────
// (Question-type renderers and the dispatcher live in
//  components/quiz-taking/QuestionRenderer.jsx — imported above.)

// ════════════════════════════════════════════════════════
// MAIN COMPONENT
// ════════════════════════════════════════════════════════
export default function QuizTaking() {
    const { attemptUuid } = useParams();
    const location        = useLocation();
    const navigate        = useNavigate();
    const attemptData     = location.state?.attemptData;
    const questions       = attemptData?.questions ?? EMPTY_QUESTIONS;

    // ── Local persistence keys ───────────────────────────
    // We mirror in-progress answers to localStorage so a refresh or crash
    // mid-quiz doesn't wipe the student's work. Keyed by attemptUuid so
    // multiple attempts don't collide.
    const persistKey = `qt:answers:${attemptUuid}`;
    const persistIdxKey = `qt:idx:${attemptUuid}`;

    // ── State ─────────────────────────────────────────────
    const [currentIndex, setCurrentIndex] = useState(() => {
        try {
            const raw = localStorage.getItem(persistIdxKey);
            return raw ? Number.parseInt(raw, 10) || 0 : 0;
        } catch { return 0; }
    });
    const [answers, setAnswers] = useState(() => {
        try {
            const raw = localStorage.getItem(persistKey);
            return raw ? JSON.parse(raw) : {};
        } catch { return {}; }
    });
    const [showHint,           setShowHint]           = useState(false);
    const [showNavigator,      setShowNavigator]      = useState(false);
    const [submitModal,        setSubmitModal]        = useState(false);
    const [submitting,         setSubmitting]         = useState(false);
    const [saveNextLoading,    setSaveNextLoading]    = useState(false);
    const [autoSaving,         setAutoSaving]         = useState(false);
    const [lastSaved,          setLastSaved]          = useState(null);
    // eslint-disable-next-line no-unused-vars -- only the setter is used; count is consumed inside the updater callback
    const [tabSwitchCount,     setTabSwitchCount]     = useState(0);
    const [warningModal,       setWarningModal]       = useState({ open: false, message: '' });
    // Full screen is entered from the Start click on the quiz page. Browsers
    // only allow it from a click or key press, so if it is off (Esc, reload,
    // resumed attempt) the student's next click or key press anywhere on the
    // quiz turns it back on. No prompt needed.
    useEffect(() => {
        const reenter = () => { if (!isFullscreen()) enterFullscreen(); };
        document.addEventListener('pointerdown', reenter, true);
        document.addEventListener('keydown', reenter, true);
        return () => {
            document.removeEventListener('pointerdown', reenter, true);
            document.removeEventListener('keydown', reenter, true);
        };
    }, []);

    // The countdown state is NOT kept here. It lives in <CountdownTimer> and
    // <QuestionCountdown>, so the once-a-second tick re-renders only those
    // small components instead of the whole quiz screen.

    // BUG FIX: use quizQuestionUuid as the answers map key
    const currentQuestion = questions[currentIndex];
    const qKey            = currentQuestion?.quizQuestionUuid;   // ← was quizQuestionId
    const currentAns      = answers[qKey] ?? EMPTY_ANS;

    // Stable refs for use inside callbacks/intervals
    const answersRef      = useRef(answers);
    const questionStartRef = useRef(0);   // when the current question was opened (ms)
    const qKeyRef         = useRef(qKey);
    const currentIdxRef   = useRef(currentIndex);
    const questionsRef    = useRef(questions);
    const attemptRef      = useRef(attemptUuid);
    answersRef.current    = answers;
    qKeyRef.current       = qKey;
    currentIdxRef.current   = currentIndex;
    questionsRef.current    = questions;
    attemptRef.current      = attemptUuid;

    // ── Per-question clock ────────────────────────────────
    // A timed question's clock starts the first time it is opened and keeps
    // running while the student is on other questions, so coming back only
    // gives what is left. When it runs out the question locks: the saved
    // answer stays, read-only. The server owns the start time (reload-proof)
    // and refuses late changes; deadlines here are local ms for display.
    const deadlinesKey = `qt:qdeadline:${attemptUuid}`;
    const [deadlines, setDeadlines] = useState(() => {
        try { return JSON.parse(localStorage.getItem(deadlinesKey)) || {}; } catch { return {}; }
    });
    const [lockedKeys, setLockedKeys] = useState(() => new Set());
    const deadlinesRef = useRef(deadlines);
    const lockedRef    = useRef(lockedKeys);
    deadlinesRef.current = deadlines;
    lockedRef.current    = lockedKeys;
    const isLockedKey = useCallback((key) => {
        if (!key) return false;
        if (lockedRef.current.has(key)) return true;
        const d = deadlinesRef.current[key];
        return d != null && Date.now() >= d;
    }, []);
    const lockQuestion = useCallback((key) => {
        setLockedKeys(prev => (prev.has(key) ? prev : new Set(prev).add(key)));
    }, []);
    useEffect(() => {
        try { localStorage.setItem(deadlinesKey, JSON.stringify(deadlines)); } catch { /* quota */ }
    }, [deadlines, deadlinesKey]);
    useEffect(() => {
        const secs = currentQuestion?.perQuestionSecs;
        if (!secs || !qKey || !attemptUuid) return;
        let cancelled = false;
        // Local estimate first so the countdown shows at once; the server
        // answer below corrects it (revisit, reload, other device).
        setDeadlines(prev => (prev[qKey] ? prev : { ...prev, [qKey]: Date.now() + secs * 1000 }));
        openQuestion(attemptUuid, qKey).then((res) => {
            const t = res?.data;
            if (cancelled || !t || t.remainingSeconds == null) return;
            setDeadlines(prev => ({ ...prev, [qKey]: Date.now() + t.remainingSeconds * 1000 }));
            if (t.locked) lockQuestion(qKey);
        }).catch(() => { /* keep the local estimate */ });
        return () => { cancelled = true; };
    }, [qKey, currentQuestion?.perQuestionSecs, attemptUuid, lockQuestion]);
    const currentDeadline = currentQuestion?.perQuestionSecs ? deadlines[qKey] : null;
    const currentLocked   = !!qKey && (lockedKeys.has(qKey) || (currentDeadline != null && Date.now() >= currentDeadline));

    // ── Save current answer ───────────────────────────────
    // BUG FIX: send quizQuestionUuid + selectedOptionUuids (not quizQuestionId/selectedOptionIds)
    const saveCurrentAnswer = useCallback(async (silent = false, { force = false } = {}) => {
        const idx = currentIdxRef.current;
        const qs  = questionsRef.current;
        const qq  = qs[idx];
        if (!qq?.quizQuestionUuid) return;

        const key = qq.quizQuestionUuid;
        // A locked question's answer is final; only the save made at the
        // moment its time runs out (force) still goes through.
        if (!force && isLockedKey(key)) return;
        const ans = answersRef.current[key];

        if (!silent) setAutoSaving(true);
        try {
            await saveAnswer(attemptRef.current, {
                quizQuestionUuid:   key,                                   // ← correct field
                selectedOptionUuids: ans?.selectedOptionUuids ?? null,     // ← correct field
                textAnswer:          ans?.textAnswer          ?? null,
                orderedOptionUuids:  ans?.orderedOptionUuids  ?? null,     // ← correct field
                matchPairs:          ans?.matchPairs          ?? null,
                booleanAnswer:       ans?.booleanAnswer !== undefined && ans?.booleanAnswer !== null
                                       ? ans.booleanAnswer : null,
                hintUsed:            ans?.hintUsed   ?? false,
                timeSpentSeconds:    questionStartRef.current
                                       ? Math.max(0, Math.floor((Date.now() - questionStartRef.current) / 1000))
                                       : 0,
                isFlagged:           ans?.isFlagged  ?? false,
            });
            setLastSaved(new Date().toISOString());
        } catch {
            if (!silent) toast.error('Failed to save answer. Check connection.');
        } finally {
            if (!silent) setAutoSaving(false);
        }
    }, []);

    // ── Auto-submit when timer hits 0 ─────────────────────
    const handleAutoSubmit = useCallback(async () => {
        await saveCurrentAnswer(true);
        const uuid = attemptRef.current;
        const clearLocal = () => {
            try { localStorage.removeItem(`qt:answers:${uuid}`); } catch { /* noop */ }
            try { localStorage.removeItem(`qt:idx:${uuid}`); } catch { /* noop */ }
            try { localStorage.removeItem(`qt:qdeadline:${uuid}`); } catch { /* noop */ }
        };
        try {
            const result = await submitAttempt(uuid);
            clearLocal();
            navigate(`/student/results/${uuid}`, {
                state: { resultData: result.data, autoSubmitted: true, autoSubmitReason: 'TIME_LIMIT' },
            });
        } catch {
            clearLocal();
            navigate(`/student/results/${uuid}`, {
                state: { autoSubmitted: true, autoSubmitReason: 'TIME_LIMIT' },
            });
        }
    }, [navigate, saveCurrentAnswer]);

    // ── Per-question time spent ───────────────────────────
    // Kept as a start timestamp in a ref rather than a counter in state:
    // nothing on screen depends on it, so it must not cause a render.
    useEffect(() => { questionStartRef.current = Date.now(); }, [currentIndex]);

    // Per-question auto-advance when perQuestionSecs expires
    // (called once by <QuestionCountdown>).
    const handleQuestionTimeUp = useCallback(async () => {
        const key = qKeyRef.current;
        await saveCurrentAnswer(true, { force: true });
        lockQuestion(key);
        const isLast = currentIdxRef.current >= questionsRef.current.length - 1;
        toast(isLast ? "Time's up for this question. Your answer was saved." : "Time's up for that question. Your answer was saved.", { icon: '⏱' });
        if (!isLast) {
            setCurrentIndex(p => p + 1);
            setShowHint(false);
        }
    }, [saveCurrentAnswer, lockQuestion]);

    // ── Auto-save every 30 s ──────────────────────────────
    useEffect(() => {
        const id = setInterval(() => saveCurrentAnswer(true), 30000);
        return () => clearInterval(id);
    }, [saveCurrentAnswer]);

    // ── Local persistence — mirror to localStorage on every change ────
    // Survives accidental refresh, browser crash, network drop. Cleared
    // explicitly when the quiz is submitted.
    useEffect(() => {
        try { localStorage.setItem(persistKey, JSON.stringify(answers)); } catch { /* quota */ }
    }, [answers, persistKey]);

    useEffect(() => {
        try { localStorage.setItem(persistIdxKey, String(currentIndex)); } catch { /* quota */ }
    }, [currentIndex, persistIdxKey]);

    // ── Tab-switch limit: hand the attempt in, flagged ────
    // The attempt service flags and auto-submits the attempt when the
    // TAB_SWITCH event that reaches the limit arrives; here we save the
    // current answer first, send that event, then show the result.
    const tabSwitchRef = useRef(0);
    const endedRef = useRef(false);
    const handleTabLimit = useCallback(async (n) => {
        if (endedRef.current) return;
        endedRef.current = true;
        const uuid = attemptRef.current;
        try { await saveCurrentAnswer(true); } catch { /* keep going */ }
        try {
            await logAuditEvent(uuid, { eventType: 'TAB_SWITCH', eventData: { count: n } });
        } catch {
            // Older backend without auto-submit: submit from here instead.
            try { await submitAttempt(uuid); } catch { /* already submitted */ }
        }
        try { localStorage.removeItem(`qt:answers:${uuid}`); } catch { /* noop */ }
        try { localStorage.removeItem(`qt:idx:${uuid}`); } catch { /* noop */ }
        try { localStorage.removeItem(`qt:qdeadline:${uuid}`); } catch { /* noop */ }
        navigate(`/student/results/${uuid}`, {
            replace: true,
            state: { autoSubmitted: true, autoSubmitReason: 'TAB_SWITCH_LIMIT' },
        });
    }, [navigate, saveCurrentAnswer]);
    const handleTabLimitRef = useRef(handleTabLimit);
    handleTabLimitRef.current = handleTabLimit;

    // ── Anti-cheat ────────────────────────────────────────
    useEffect(() => {
        const onVisibility = () => {
            if (!document.hidden || endedRef.current) return;
            const n = tabSwitchRef.current + 1;
            tabSwitchRef.current = n;
            setTabSwitchCount(n);
            if (n >= TAB_SWITCH_LIMIT) {
                handleTabLimitRef.current(n);
                return;
            }
            logAuditEvent(attemptRef.current, { eventType: 'TAB_SWITCH', eventData: { count: n } }).catch(() => {});
            setWarningModal({ open: true, message: tabSwitchWarning(n) });
        };
        const onFS      = () => { if (!document.fullscreenElement && !endedRef.current) logAuditEvent(attemptRef.current, { eventType: 'FULLSCREEN_EXIT', eventData: {} }); };
        const noCtx     = e => e.preventDefault();
        const noCopy    = e => e.preventDefault();
        const noBefore  = e => { e.preventDefault(); e.returnValue = ''; };

        document.addEventListener('visibilitychange', onVisibility);
        document.addEventListener('fullscreenchange', onFS);
        document.addEventListener('contextmenu', noCtx);
        document.addEventListener('copy', noCopy);
        window.addEventListener('beforeunload', noBefore);

        return () => {
            document.removeEventListener('visibilitychange', onVisibility);
            document.removeEventListener('fullscreenchange', onFS);
            document.removeEventListener('contextmenu', noCtx);
            document.removeEventListener('copy', noCopy);
            window.removeEventListener('beforeunload', noBefore);
        };
    }, []);

    // ── Answer setter for current question only ───────────
    // Stable identity (reads the current key from a ref) so the memoised
    // <QuestionRenderer> re-renders only when its own answer changes.
    const setCurrentAns = useCallback((updater) => {
        const key = qKeyRef.current;
        if (!key || isLockedKey(key)) return;
        setAnswers(prev => {
            const cur  = prev[key] ?? {};
            const next = typeof updater === 'function' ? updater(cur) : updater;
            return { ...prev, [key]: next };
        });
    }, []);

    // ── Navigation ────────────────────────────────────────
    const goTo = useCallback(async (idx) => {
        await saveCurrentAnswer(true);
        setCurrentIndex(idx);
        setShowHint(false);
    }, [saveCurrentAnswer]);

    const handleNavSelect = useCallback((idx) => {
        goTo(idx);
        if (window.innerWidth < 768) setShowNavigator(false);
    }, [goTo]);

    const closeNavigator = useCallback(() => setShowNavigator(false), []);

    // ── Answered / flagged summary (navigator + submit modal) ──
    // One pass over the questions, recomputed only when answers change.
    const { answeredCount, flaggedCount, firstFlagged } = useMemo(() => {
        let answered = 0;
        let flagged = 0;
        let first = -1;
        questions.forEach((q, i) => {
            const a = answers[q.quizQuestionUuid];
            if (isAnswered(a)) answered += 1;
            if (a?.isFlagged) {
                flagged += 1;
                if (first === -1) first = i;
            }
        });
        return { answeredCount: answered, flaggedCount: flagged, firstFlagged: first };
    }, [questions, answers]);

    // ── Invalid session guard ─────────────────────────────
    // Must come AFTER all hooks to satisfy the rules-of-hooks. The hooks
    // above tolerate missing attemptData (refs default to safe values,
    // questions[] is empty, the timers render nothing).
    if (!attemptData) {
        return (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', gap: 16, background: 'var(--color-bg-page)' }}>
                <div style={{ width: 64, height: 64, background: 'var(--color-danger-soft)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <AlertTriangle size={32} style={{ color: 'var(--color-danger)' }} aria-hidden="true" />
                </div>
                <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Invalid attempt session</h2>
                <p style={{ color: 'var(--color-text-secondary)', fontSize: 14, margin: 0 }}>
                    Please start the quiz from the quiz detail page.
                </p>
                <Button onClick={() => navigate('/student/quizzes')}>Go to Quizzes</Button>
            </div>
        );
    }

    const handleSaveAndNext = async () => {
        setSaveNextLoading(true);
        await saveCurrentAnswer(false);  // visible save indicator
        setSaveNextLoading(false);
        if (currentIndex < questions.length - 1) {
            setCurrentIndex(p => p + 1);
            setShowHint(false);
        }
    };

    const toggleFlag = () => {
        if (!qKey) return;
        const isFlagged = !currentAns?.isFlagged;
        setAnswers(prev => ({ ...prev, [qKey]: { ...(prev[qKey] ?? {}), isFlagged } }));
        setTimeout(() => saveCurrentAnswer(true), 50);
    };

    // Removes the chosen answer for this question only; the flag and hint stay.
    const clearAnswer = () => {
        if (!qKey || currentLocked) return;
        setAnswers(prev => {
            const cur = prev[qKey] ?? {};
            return { ...prev, [qKey]: { isFlagged: cur.isFlagged, hintUsed: cur.hintUsed } };
        });
        setTimeout(() => saveCurrentAnswer(true), 50);
    };

    const openHint = () => {
        if (currentLocked) return;
        setShowHint(true);
        if (!qKey) return;
        setAnswers(prev => ({ ...prev, [qKey]: { ...(prev[qKey] ?? {}), hintUsed: true } }));
        setTimeout(() => saveCurrentAnswer(true), 50);
    };

    // ── Submit ────────────────────────────────────────────
    const handleSubmit = async () => {
        setSubmitting(true);
        await saveCurrentAnswer(false);
        try {
            const result = await submitAttempt(attemptUuid);
            // Clear the local persistence so old answers don't replay on a
            // later attempt of the same quiz.
            try { localStorage.removeItem(persistKey); } catch { /* noop */ }
            try { localStorage.removeItem(persistIdxKey); } catch { /* noop */ }
            try { localStorage.removeItem(deadlinesKey); } catch { /* noop */ }
            navigate(`/student/results/${attemptUuid}`, { state: { resultData: result.data } });
        } catch {
            toast.error('Failed to submit. Please try again.');
            setSubmitting(false);
        }
    };

    const unanswered = questions.length - answeredCount;

    // ─────────────────────────────────────────────────────
    // RENDER
    // ─────────────────────────────────────────────────────

    const TYPE_WORD = {
        MCQ_SINGLE: 'Single choice', MCQ_MULTI: 'Multiple choice', TRUE_FALSE: 'True or false', SHORT_ANSWER: 'Short answer',
        ESSAY: 'Essay', FILL_IN_THE_BLANK: 'Fill in the blank', ORDERING: 'Ordering', MATCH_THE_FOLLOWING: 'Matching',
        CODE_SNIPPET: 'Code', IMAGE_BASED: 'Image',
    };
    const marks = currentQuestion?.marks ?? 0;
    const savedAt = lastSaved ? new Date(lastSaved).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;
    const isLast = currentIndex === questions.length - 1;
    const numbersOf = (test) => questions.map((q, i) => (test(answers[q.quizQuestionUuid]) ? i + 1 : null)).filter(Boolean);
    const listed = (nums) => {
        if (nums.length === 0) return '';
        const shown = nums.slice(0, 8);
        const tail = nums.length > 8 ? ` and ${nums.length - 8} more` : '';
        if (tail) return `Questions ${shown.join(', ')}${tail}`;
        return shown.length === 1 ? `Question ${shown[0]}` : `Questions ${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
    };
    const unansweredNums = numbersOf((a) => !isAnswered(a));
    const flaggedNums = numbersOf((a) => a?.isFlagged);
    const switchesLeft = Math.max(0, TAB_SWITCH_LIMIT - tabSwitchCount);
    const closeWarning = () => setWarningModal({ open: false, message: '' });

    return (
        <div className="flex min-h-screen flex-col bg-[var(--color-bg-page)]">
            {/* ══ Top bar ══ */}
            <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-bg-card)]">
                <div className="mx-auto flex w-full max-w-[1200px] items-center justify-between gap-4 px-4 py-3 md:px-8">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <h1 className="truncate text-lg">{attemptData?.quizTitle ?? 'Quiz'}</h1>
                    <p className="text-[13px] text-[var(--color-text-secondary)]" aria-live="polite">
                        Question {currentIndex + 1} of {questions.length}
                        {autoSaving ? ' · Saving…' : savedAt ? ` · All answers saved at ${savedAt}` : ''}
                    </p>
                </div>
                <div className="flex flex-none items-center gap-3">
                    <CountdownTimer deadlineAt={attemptData?.deadlineAt} onExpire={handleAutoSubmit} />
                    <Button onClick={() => setSubmitModal(true)}>Submit quiz</Button>
                </div>
                </div>
            </header>

            <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-wrap items-start gap-6 px-4 pb-8 pt-6 md:px-8">
                {/* ══ Question ══ */}
                <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-5 md:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-display text-lg font-semibold">Question {currentIndex + 1}</span>
                            <span className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--color-slate)]">
                                {TYPE_WORD[currentQuestion?.questionType] ?? 'Question'} · {marks} mark{marks === 1 ? '' : 's'}
                                {currentQuestion?.negativeMarks > 0 && ` · −${currentQuestion.negativeMarks} if wrong`}
                            </span>
                        </div>
                        {currentLocked ? (
                            <span className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--color-slate)]">Time is up for this question</span>
                        ) : currentDeadline ? (
                            <QuestionCountdown key={qKey} deadline={currentDeadline} total={currentQuestion?.perQuestionSecs} onExpire={handleQuestionTimeUp} />
                        ) : null}
                    </div>

                    <p className="whitespace-pre-wrap text-xl font-medium leading-[1.4]">{currentQuestion?.questionText}</p>
                    {currentQuestion?.questionType === 'CODE_SNIPPET' && (currentQuestion.codeContent || currentQuestion.mediaUrl) && (
                        <pre className="m-0 overflow-auto whitespace-pre-wrap rounded-[10px] border border-[var(--color-code-border)] bg-[var(--color-code-bg)] p-5 font-mono text-sm leading-[1.7] text-[var(--color-code-text)]">
                            {currentQuestion.codeContent || currentQuestion.mediaUrl}
                        </pre>
                    )}
                    {currentQuestion?.mediaUrl && currentQuestion.questionType !== 'CODE_SNIPPET' && (
                        <img src={currentQuestion.mediaUrl} alt="Picture for this question" decoding="async" className="max-w-full rounded-[10px] border border-[var(--color-border)]" />
                    )}

                    <div>
                        {currentLocked && (
                            <p role="status" className="mb-3 font-medium text-[var(--color-text-secondary)]">
                                Time is up for this question. Your answer is saved and cannot be changed.
                            </p>
                        )}
                        <div inert={currentLocked} aria-disabled={currentLocked || undefined} style={currentLocked ? { opacity: 0.65 } : undefined}>
                            <QuestionRenderer question={currentQuestion} ans={currentAns} setAns={setCurrentAns} />
                        </div>
                    </div>

                    {showHint && currentQuestion?.hintText && (
                        <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg-page)] px-3.5 py-3" role="status">
                            <strong className="font-semibold">Hint:</strong> {currentQuestion.hintText}
                        </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-soft)] pt-[18px]">
                        <div className="flex gap-2.5">
                            {currentQuestion?.hintText && !currentLocked && (
                                <Button variant="outline" onClick={() => (showHint ? setShowHint(false) : openHint())}>{showHint ? 'Hide hint' : 'Show hint'}</Button>
                            )}
                            <button type="button" aria-pressed={!!currentAns?.isFlagged} onClick={toggleFlag}
                                className={`h-11 rounded-[10px] border px-4 font-semibold ${currentAns?.isFlagged
                                    ? 'border-[#D9A441] bg-[var(--color-warning-soft)] text-[var(--color-amber-text)]'
                                    : 'border-[var(--color-border-muted)] bg-[var(--color-bg-card)] hover:bg-[var(--color-bg-muted)]'}`}>
                                {currentAns?.isFlagged ? 'Flagged' : 'Flag for review'}
                            </button>
                        </div>
                        <Button variant="ghost" disabled={currentLocked || !isAnswered(currentAns)} onClick={clearAnswer}>Clear answer</Button>
                    </div>
                </main>

                {/* ══ Question grid ══ */}
                <QuestionNavigator questions={questions} answers={answers} currentIndex={currentIndex}
                    answeredCount={answeredCount} flaggedCount={flaggedCount} lockedKeys={lockedKeys} onSelect={handleNavSelect}>
                    <div className="grid grid-cols-2 gap-2">
                        <Button variant="outline" disabled={currentIndex === 0} onClick={() => goTo(currentIndex - 1)}>Previous</Button>
                        {isLast
                            ? <Button variant="dark" onClick={() => setSubmitModal(true)}>Finish</Button>
                            : <Button variant="dark" loading={saveNextLoading} onClick={handleSaveAndNext}>Next</Button>}
                    </div>
                </QuestionNavigator>
            </div>

            {/* ══ Before submitting ══ */}
            <Modal isOpen={submitModal} onClose={() => setSubmitModal(false)} title="Submit your quiz?" size="md"
                footer={
                    <div className="grid w-full grid-cols-2 gap-3">
                        <Button variant="outline" size="lg" onClick={() => {
                            setSubmitModal(false);
                            if (flaggedCount > 0 && firstFlagged !== -1) goTo(firstFlagged);
                        }}>Keep working</Button>
                        <Button size="lg" loading={submitting} onClick={handleSubmit}>Submit quiz</Button>
                    </div>
                }>
                <div className="flex flex-col gap-[18px] text-[15px]">
                    <p className="text-[var(--color-text-secondary)]">You cannot change answers after you submit.</p>
                    <div className="flex flex-col gap-2.5">
                        <div className="flex items-center gap-3.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg-page)] px-4 py-3.5">
                            <span className="min-w-[32px] font-display text-[26px] font-semibold">{unanswered}</span>
                            <span className="flex flex-col">
                                <span className="font-semibold">Not answered</span>
                                <span className="text-sm text-[var(--color-text-secondary)]">{unanswered === 0 ? 'Every question has an answer' : listed(unansweredNums)}</span>
                            </span>
                        </div>
                        <div className="flex items-center gap-3.5 rounded-[10px] border border-[var(--color-amber-line)] bg-[var(--color-warning-soft)] px-4 py-3.5 text-[var(--color-amber-text)]">
                            <span className="min-w-[32px] font-display text-[26px] font-semibold">{flaggedCount}</span>
                            <span className="flex flex-col">
                                <span className="font-semibold">Flagged for review</span>
                                <span className="text-sm">{flaggedCount === 0 ? 'Nothing flagged' : listed(flaggedNums)}</span>
                            </span>
                        </div>
                    </div>
                    <p className="text-sm text-[var(--color-text-secondary)]">Not answered questions score 0. They do not lose marks.</p>
                </div>
            </Modal>

            {/* ══ Tab switch warning ══ */}
            <Modal isOpen={warningModal.open} onClose={closeWarning} title="You left the quiz tab" size="md" closeOnBackdrop={false}
                footer={<Button size="lg" className="w-full" onClick={closeWarning}>Return to the quiz</Button>}>
                <div className="flex flex-col gap-[18px] text-[15px]" role="alert">
                    <span aria-hidden="true" className="flex h-[52px] w-[52px] items-center justify-center rounded-[14px] bg-[var(--color-warning-soft)] text-[var(--color-amber-text)]">
                        <AlertTriangle size={26} />
                    </span>
                    <p>
                        This is tab switch {tabSwitchCount} of {TAB_SWITCH_LIMIT}. {switchesLeft === 1
                            ? 'If you leave one more time, the quiz will submit itself and be flagged for your admin.'
                            : `If you leave ${switchesLeft} more times, the quiz will submit itself and be flagged for your admin.`}
                    </p>
                    <div className="flex items-center gap-3">
                        <div aria-hidden="true" className="flex gap-1.5">
                            {Array.from({ length: TAB_SWITCH_LIMIT }).map((_, i) => (
                                <span key={i} className="h-2 w-11 rounded" style={{ background: i < tabSwitchCount ? 'var(--color-warning)' : 'var(--color-border)' }} />
                            ))}
                        </div>
                        <span className="text-sm font-semibold text-[var(--color-amber-text)]">{switchesLeft} switch{switchesLeft === 1 ? '' : 'es'} left</span>
                    </div>
                    <p className="text-sm text-[var(--color-text-secondary)]">Your timer kept running while you were away. Your answers are saved.</p>
                </div>
            </Modal>
        </div>
    );
}
