import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
    Grid3X3, Send, ChevronLeft, ChevronRight,
    Lightbulb, X, AlertTriangle, CheckCircle,
    Save,
} from 'lucide-react';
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
        height: 56, background: 'var(--color-bg-card)', borderBottom: '2px solid var(--color-border)',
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

    return (
        <>
            <style>{`
                @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.5} }
                @keyframes shake {
                    0%,100%{transform:translateX(0)}
                    20%{transform:translateX(-3px)} 40%{transform:translateX(3px)}
                    60%{transform:translateX(-2px)} 80%{transform:translateX(2px)}
                }

                /* Mobile-friendly tweaks for the in-quiz UI */
                @media (max-width: 640px) {
                    /* Tighter top-bar padding so timer + Submit always fit */
                    .qt-topbar { padding: 0 10px !important; gap: 8px !important; }
                    .qt-topbar .qt-savestate-text { display: none; }
                    .qt-question-area { padding: 16px !important; }
                    /* Navigator becomes a full-screen overlay */
                    .qt-navigator {
                        position: fixed !important;
                        top: 56px; right: 0; bottom: 0; left: 0;
                        width: 100% !important;
                        z-index: 60;
                        border-left: none !important;
                    }
                }
            `}</style>

            <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: 'var(--color-bg-page)', overflow: 'hidden' }}>

                {/* ══ TOP BAR ══ */}
                <div className="qt-topbar" style={css.topBar}>
                    {/* Left */}
                    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                        <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 220 }}>
                            {truncateText(attemptData?.quizTitle ?? 'Quiz', 30)}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                            Question {currentIndex + 1} of {questions.length}
                        </span>
                    </div>

                    {/* Center – timer (owns its own ticking state) */}
                    <CountdownTimer deadlineAt={attemptData?.deadlineAt} onExpire={handleAutoSubmit} />

                    {/* Right */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {autoSaving ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--color-text-secondary)' }}>
                                <Spinner size="sm" /> <span className="qt-savestate-text">Saving...</span>
                            </div>
                        ) : lastSaved ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--color-success)' }}>
                                <CheckCircle size={13} /> <span className="qt-savestate-text">Saved</span>
                            </div>
                        ) : null}

                        <button className="qm-icon-btn"
                            onClick={() => setShowNavigator(p => !p)}
                            title="Question Navigator"
                            style={{ width: 36, height: 36, border: showNavigator ? '2px solid var(--color-primary)' : '1px solid var(--color-border-soft)', borderRadius: 8, background: showNavigator ? 'var(--color-primary-light)' : 'var(--color-bg-card)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: showNavigator ? 'var(--color-primary)' : 'var(--color-text-subtle)' }}
                        >
                            <Grid3X3 size={16} />
                        </button>

                        <Button variant="danger" size="sm" icon={<Send size={13} />} onClick={() => setSubmitModal(true)}>
                            Submit
                        </Button>
                    </div>
                </div>

                {/* ══ MAIN AREA ══ */}
                <div style={{ flex: 1, display: 'flex', marginTop: 56, overflow: 'hidden' }}>

                    {/* QUESTION AREA */}
                    <div className="qt-question-area" style={{ flex: 1, overflowY: 'auto', padding: '24px', minWidth: 0 }}>
                        <div style={{ maxWidth: 760, margin: '0 auto' }}>

                            {/* Question header */}
                            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <span style={{ padding: '4px 12px', background: 'var(--color-primary)', color: 'var(--color-text-inverse)', borderRadius: 20, fontSize: 12, fontWeight: 700 }}>
                                        Q{currentIndex + 1}
                                    </span>
                                    <span style={{ padding: '4px 10px', background: 'var(--color-success-soft)', color: 'var(--color-success)', border: '1px solid var(--color-success)', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                                        +{currentQuestion?.marks ?? 0} marks
                                    </span>
                                    {currentQuestion?.negativeMarks > 0 && (
                                        <span style={{ padding: '4px 10px', background: 'var(--color-danger-soft)', color: 'var(--color-danger)', border: '1px solid var(--color-danger)', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                                            -{currentQuestion.negativeMarks}
                                        </span>
                                    )}
                                    {currentQuestion?.difficulty && (
                                        <span style={{ padding: '4px 10px', background: 'var(--color-bg-hover)', border: '1px solid var(--color-border-soft)', borderRadius: 20, fontSize: 11, fontWeight: 600, color: getDifficultyColor(currentQuestion.difficulty) }}>
                                            {currentQuestion.difficulty}
                                        </span>
                                    )}
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    {currentLocked ? (
                                        <span style={{ padding: '4px 10px', borderRadius: 20, background: 'var(--color-bg-muted)', color: 'var(--color-text-secondary)', fontSize: 12, fontWeight: 700 }}>
                                            Time's up
                                        </span>
                                    ) : currentDeadline ? (
                                        <QuestionCountdown
                                            key={qKey}
                                            deadline={currentDeadline}
                                            onExpire={handleQuestionTimeUp}
                                        />
                                    ) : null}
                                    <button className="qm-icon-btn"
                                        onClick={toggleFlag}
                                        title={currentAns?.isFlagged ? 'Remove flag' : 'Flag for review'}
                                        style={{ width: 36, height: 36, borderRadius: 8, border: currentAns?.isFlagged ? '2px solid var(--color-warning)' : '1px solid var(--color-border-soft)', background: currentAns?.isFlagged ? 'var(--color-warning-soft)' : 'var(--color-bg-card)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, transition: 'all 0.15s' }}
                                    >
                                        🚩
                                    </button>
                                    {currentQuestion?.hintText && !currentLocked && (
                                        <button className="qm-icon-btn"
                                            onClick={openHint}
                                            style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 8, border: '1px solid var(--color-border-soft)', background: 'var(--color-bg-card)', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--color-warning)', transition: 'all 0.15s' }}
                                        >
                                            <Lightbulb size={13} /> Hint
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Question text */}
                            {currentQuestion?.questionType === 'CODE_SNIPPET' ? (
                                <div style={{ marginBottom: 24 }}>
                                    <div className="box-card" style={{ fontSize: 18, fontWeight: 500, color: 'var(--color-text-primary)', lineHeight: 1.7, marginBottom: 16, padding: '20px 24px', background: 'var(--color-bg-card)', borderRadius: 14, border: '1px solid var(--color-border-soft)', boxShadow: 'var(--shadow-soft)' }}>
                                        {currentQuestion.questionText}
                                    </div>
                                    {(currentQuestion.codeContent || currentQuestion.mediaUrl) && (
                                        <div className="box-inset" style={{ background: 'var(--color-code-bg)', borderRadius: 12, padding: '20px 24px', overflow: 'auto', border: '1px solid var(--color-code-border)' }}>
                                            <pre style={{ color: 'var(--color-code-text)', fontFamily: '"Fira Code", monospace', fontSize: 14, lineHeight: 1.7, margin: 0, whiteSpace: 'pre-wrap' }}>
                                                {currentQuestion.codeContent || currentQuestion.mediaUrl}
                                            </pre>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="box-card" style={{ fontSize: 18, fontWeight: 500, color: 'var(--color-text-primary)', lineHeight: 1.7, marginBottom: 24, padding: '20px 24px', background: 'var(--color-bg-card)', borderRadius: 14, border: '1px solid var(--color-border-soft)', boxShadow: 'var(--shadow-soft)' }}>
                                    {currentQuestion?.questionText}
                                    {currentQuestion?.mediaUrl && currentQuestion.questionType !== 'CODE_SNIPPET' && (
                                        <img src={currentQuestion.mediaUrl} alt="Question media" decoding="async" style={{ display: 'block', marginTop: 16, maxWidth: '100%', borderRadius: 10, border: '1px solid var(--color-border-soft)' }} />
                                    )}
                                </div>
                            )}

                            {/* Hint panel */}
                            {showHint && currentQuestion?.hintText && (
                                <div className="box-status" style={{ padding: '14px 18px', background: 'var(--color-warning-soft)', border: '1px solid var(--color-warning)', borderRadius: 12, marginBottom: 20, display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                                    <Lightbulb size={18} style={{ color: 'var(--color-warning)', flexShrink: 0, marginTop: 1 }} />
                                    <div style={{ flex: 1 }}>
                                        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-warning)' }}>Hint: </span>
                                        <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>{currentQuestion.hintText}</span>
                                        <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginTop: 4 }}>(Using hint is recorded)</div>
                                    </div>
                                    <button className="qm-icon-btn rounded-full" onClick={() => setShowHint(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-warning)', padding: 2 }}><X size={14} /></button>
                                </div>
                            )}

                            {/* Answer section */}
                            <div className="box-card" style={{ background: 'var(--color-bg-card)', borderRadius: 14, padding: '20px 24px', border: '1px solid var(--color-border-soft)', marginBottom: 24, boxShadow: 'var(--shadow-soft)' }}>
                                {currentLocked && (
                                    <p role="status" style={{ margin: '0 0 14px', fontSize: 13, fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                                        Time's up for this question. Your answer is saved and can't be changed.
                                    </p>
                                )}
                                <div inert={currentLocked} aria-disabled={currentLocked || undefined} style={currentLocked ? { opacity: 0.65 } : undefined}>
                                    <QuestionRenderer
                                        question={currentQuestion}
                                        ans={currentAns}
                                        setAns={setCurrentAns}
                                    />
                                </div>
                            </div>

                            {/* Navigation row */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 32, flexWrap: 'wrap' }}>
                                {/* Previous */}
                                <Button
                                    variant="outline"
                                    icon={<ChevronLeft size={16} />}
                                    disabled={currentIndex === 0}
                                    onClick={() => goTo(currentIndex - 1)}
                                >
                                    Previous
                                </Button>

                                {/* Mini dots */}
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', flex: 1 }}>
                                    {questions.slice(0, 10).map((_, idx) => {
                                        const state = getNavState(answers, questions, idx, currentIndex);
                                        const dotColor = {
                                            current: 'var(--color-primary)',
                                            answered_flagged: 'var(--color-warning)',
                                            answered: 'var(--color-success)',
                                            flagged: 'var(--color-warning-soft)',
                                            empty: 'var(--color-border-soft)',
                                        }[state] ?? 'var(--color-border-soft)';
                                        return (
                                            <button className="qm-icon-btn" key={idx}
                                                onClick={() => goTo(idx)}
                                                title={`Question ${idx + 1}`}
                                                style={{ width: 10, height: 10, borderRadius: '50%', border: 'none', background: dotColor, cursor: 'pointer', padding: 0, transition: 'all 0.15s', transform: idx === currentIndex ? 'scale(1.4)' : 'scale(1)' }}
                                            />
                                        );
                                    })}
                                    {questions.length > 10 && (
                                        <span style={{ fontSize: 11, color: 'var(--color-text-secondary)', alignSelf: 'center' }}>
                                            +{questions.length - 10}
                                        </span>
                                    )}
                                </div>

                                {/* Right side: Save & Next + Next/Submit */}
                                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                    {currentIndex < questions.length - 1 && (
                                        <Button
                                            variant="outline"
                                            loading={saveNextLoading}
                                            icon={!saveNextLoading ? <Save size={14} /> : null}
                                            onClick={handleSaveAndNext}
                                        >
                                            Save &amp; Next
                                        </Button>
                                    )}
                                    {currentIndex < questions.length - 1 ? (
                                        <Button
                                            variant="primary"
                                            onClick={() => goTo(currentIndex + 1)}
                                        >
                                            Next <ChevronRight size={16} />
                                        </Button>
                                    ) : (
                                        <Button
                                            variant="danger"
                                            icon={<Send size={14} />}
                                            onClick={() => setSubmitModal(true)}
                                        >
                                            Submit Quiz
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ══ NAVIGATOR PANEL ══ */}
                    {showNavigator && (
                        <QuestionNavigator
                            questions={questions}
                            answers={answers}
                            currentIndex={currentIndex}
                            answeredCount={answeredCount}
                            flaggedCount={flaggedCount}
                            onSelect={handleNavSelect}
                            onClose={closeNavigator}
                        />
                    )}
                </div>

                {/* ══ SUBMIT MODAL ══ */}
                <Modal
                    isOpen={submitModal}
                    onClose={() => setSubmitModal(false)}
                    title="Submit Quiz?"
                    size="sm"
                    footer={
                        <>
                            <Button variant="outline" onClick={() => {
                                setSubmitModal(false);
                                if (flaggedCount > 0 && firstFlagged !== -1) goTo(firstFlagged);
                            }}>
                                Review
                            </Button>
                            <Button variant="danger" loading={submitting} onClick={handleSubmit}>
                                Submit Now
                            </Button>
                        </>
                    }
                >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div className="box-tile" style={{ border: '1px solid var(--color-border-soft)', borderRadius: 10, overflow: 'hidden' }}>
                            {[
                                { label: 'Total Questions', val: questions.length, color: 'var(--color-text-primary)' },
                                { label: 'Answered',        val: answeredCount,     color: 'var(--color-success)' },
                                { label: 'Unanswered',      val: unanswered,        color: unanswered > 0 ? 'var(--color-danger)' : 'var(--color-success)' },
                                { label: 'Flagged',         val: flaggedCount,      color: flaggedCount > 0 ? 'var(--color-warning)' : 'var(--color-text-primary)' },
                            ].map(({ label, val, color }, i) => (
                                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', borderBottom: i < 3 ? '1px solid var(--color-border-subtle)' : 'none', background: i % 2 ? 'var(--color-bg-muted)' : 'var(--color-bg-card)' }}>
                                    <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>{label}</span>
                                    <span style={{ fontSize: 14, fontWeight: 700, color }}>{val}</span>
                                </div>
                            ))}
                        </div>
                        {unanswered > 0 && (
                            <div className="box-status" style={{ padding: '12px 14px', background: 'var(--color-danger-soft)', border: '1px solid var(--color-danger)', borderRadius: 10, fontSize: 13, color: 'var(--color-danger)' }}>
                                ⚠️ You have <strong>{unanswered}</strong> unanswered question(s). They will receive 0 marks.
                            </div>
                        )}
                        {flaggedCount > 0 && (
                            <div className="box-status" style={{ padding: '12px 14px', background: 'var(--color-warning-soft)', border: '1px solid var(--color-warning)', borderRadius: 10, fontSize: 13, color: 'var(--color-warning)' }}>
                                🚩 You have <strong>{flaggedCount}</strong> flagged question(s). Review them before submitting.
                            </div>
                        )}
                    </div>
                </Modal>

                {/* ══ WARNING MODAL ══ */}
                <Modal
                    isOpen={warningModal.open}
                    onClose={() => setWarningModal({ open: false, message: '' })}
                    title="Stay on the quiz tab"
                    size="sm"
                    closeOnBackdrop={false}
                    footer={
                        <Button variant="primary" onClick={() => setWarningModal({ open: false, message: '' })}>
                            Back to the quiz
                        </Button>
                    }
                >
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '8px 0', textAlign: 'center' }}>
                        <div style={{ width: 56, height: 56, background: 'var(--color-warning-soft)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <AlertTriangle size={28} style={{ color: 'var(--color-warning)' }} />
                        </div>
                        <p style={{ fontSize: 15, color: 'var(--color-text-primary)', lineHeight: 1.6, margin: 0 }}>
                            {warningModal.message}
                        </p>
                    </div>
                </Modal>
            </div>
        </>
    );
}