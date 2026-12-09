import { memo, useCallback, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
    ArrowLeft, CheckCircle2, XCircle, SkipForward, PenLine,
    ChevronDown, Clock, Lightbulb, Lock, HelpCircle, AlertCircle,
    ArrowRight,
} from 'lucide-react';
import { getAttemptReview } from '../../../api/attempt.api';
import { getStudentAiStatus } from '../../../api/ai.api';
import ExplainWithAi from '../../../components/ai/ExplainWithAi';
import { formatDuration, truncateText } from '../../../utils/formatters';
import Tabs from '../../../components/ui/Tabs';
import EmptyState from '../../../components/common/EmptyState';
import Button from '../../../components/common/Button';
import Spinner from '../../../components/common/Spinner';
import Pagination from '../../../components/common/Pagination';
import useClientPagination from '../../../hooks/useClientPagination';

const QUESTION_TYPE_SHORT = {
    MCQ_SINGLE: 'Single choice', MCQ_MULTI: 'Multiple choice', TRUE_FALSE: 'True or false',
    SHORT_ANSWER: 'Short answer', ESSAY: 'Essay', FILL_IN_THE_BLANK: 'Fill in the blank',
    ORDERING: 'Ordering', MATCH_THE_FOLLOWING: 'Matching', CODE_SNIPPET: 'Code', IMAGE_BASED: 'Image',
};
const REVIEW_PAGE_SIZE = 10;

// Memoised: expanding one card re-renders that card (and the one that
// collapses), not the whole list.
export const QuestionCard = memo(function QuestionCard({ q, index, expanded, onToggle, answerLabel = 'Your answer', aiAttemptUuid }) {
    const isCorrect = q.isCorrect;
    const isSkipped = q.isSkipped;
    const isEssay = q.questionType === 'ESSAY';
    const marksColor = q.marksAwarded > 0 ? 'var(--color-success)' : q.marksAwarded < 0 ? 'var(--color-danger)' : 'var(--color-text-secondary)';

    // A review is one list, not a stack of boxes: each answer is a row with
    // the outcome in a single pill on the right (icon + marks), so the eye
    // can run down one column to see how the attempt went. Shape carries the
    // meaning (tick, cross, skip, pen); colour only reinforces it.
    let StatusIcon, statusBg, statusColor, statusLabel;
    if (isSkipped) {
        StatusIcon = SkipForward; statusBg = 'var(--color-bg-muted)'; statusColor = 'var(--color-border-muted)'; statusLabel = 'Skipped';
    } else if (isEssay && isCorrect == null) {
        StatusIcon = PenLine; statusBg = 'var(--color-warning-soft)'; statusColor = 'var(--color-warning)'; statusLabel = 'Awaiting grade';
    } else if (isCorrect) {
        StatusIcon = CheckCircle2; statusBg = 'var(--color-success-soft)'; statusColor = 'var(--color-success)'; statusLabel = 'Correct';
    } else {
        StatusIcon = XCircle; statusBg = 'var(--color-danger-soft)'; statusColor = 'var(--color-danger)'; statusLabel = 'Wrong';
    }
    const typeLabel = QUESTION_TYPE_SHORT[q.questionType] ?? null;
    const pending = isEssay && isCorrect == null && !isSkipped;

    const selectedUuids = q.studentSelectedOptionUuids ?? [];
    const correctUuids = q.correctOptionUuids ?? [];

    return (
        <div className="border-t border-[var(--color-border-soft)] first:border-t-0">
            {/* Row */}
            <button className="qm-row"
                onClick={() => onToggle(q.questionUuid)}
                aria-expanded={expanded}
                aria-label={`Question ${index + 1}: ${statusLabel}, ${q.marksAwarded ?? 0} of ${q.marks} marks. ${expanded ? 'Hide' : 'Show'} answer`}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}
            >
                <span aria-hidden="true" style={{ flexShrink: 0, width: 22, fontSize: 13, fontWeight: 700, color: 'var(--color-text-secondary)', fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
                    {index + 1}
                </span>

                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-text-primary)', lineHeight: 1.45 }}>
                        {expanded ? q.questionText : truncateText(q.questionText, 110)}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 14px', marginTop: 3, fontSize: 12, color: 'var(--color-text-secondary)' }}>
                        <span className="inline-flex sm:hidden" style={{ alignItems: 'center', gap: 4, fontWeight: 700, color: 'var(--color-text-primary)' }}>
                            <StatusIcon size={12} aria-hidden="true" style={{ color: statusColor }} />
                            {pending ? 'To grade' : `${q.marksAwarded ?? 0} / ${q.marks}`}
                        </span>
                        {typeLabel && <span>{typeLabel}</span>}
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} title="Time spent">
                            <Clock size={11} aria-hidden="true" />{formatDuration(q.timeSpentSeconds) || '0s'}
                        </span>
                        {q.hintUsed && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <Lightbulb size={11} aria-hidden="true" /> Hint used
                            </span>
                        )}
                    </div>
                </div>

                {/* Outcome pill: one place for result and marks */}
                <span
                    className="hidden sm:inline-flex"
                    title={statusLabel}
                    style={{ flexShrink: 0, alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, background: statusBg, border: `2px solid ${statusColor}`, color: 'var(--color-text-primary)', fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                >
                    <StatusIcon size={14} aria-hidden="true" />
                    {pending ? 'To grade' : `${q.marksAwarded ?? 0} / ${q.marks}`}
                </span>

                <ChevronDown size={18} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--color-text-secondary)', transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
            </button>

            {/* Expand body */}
            <div style={{
                maxHeight: expanded ? 2000 : 0,
                opacity: expanded ? 1 : 0,
                overflow: 'hidden',
                transition: 'max-height 0.35s ease, opacity 0.25s ease',
            }}>
                <div className="pl-[18px] sm:pl-[54px]" style={{ paddingTop: 4, paddingRight: 18, paddingBottom: 20 }}>
                    {/* Code Snippet */}
                    {q.codeContent && (
                        <div style={{ marginBottom: 16 }}>
                            {q.codeLanguage && (
                                <div style={{ display: 'inline-block', padding: '3px 10px', background: 'var(--color-code-bg)', color: 'var(--color-code-text)', fontSize: 11, fontWeight: 600, borderRadius: '8px 8px 0 0', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    {q.codeLanguage}
                                </div>
                            )}
                            <div className="box-inset" style={{ background: 'var(--color-code-bg)', borderRadius: q.codeLanguage ? '0 12px 12px 12px' : 12, padding: '20px 24px', overflow: 'auto', border: '1px solid var(--color-border-muted)' }}>
                                <pre style={{ color: 'var(--color-code-text)', fontFamily: '"Fira Code", "Cascadia Code", monospace', fontSize: 14, lineHeight: 1.7, margin: 0, whiteSpace: 'pre-wrap' }}>
                                    {q.codeContent}
                                </pre>
                            </div>
                        </div>
                    )}

                    {/* Media / Image */}
                    {q.mediaUrl && q.questionType !== 'CODE_SNIPPET' && (
                        <div style={{ marginBottom: 16 }}>
                            <img src={q.mediaUrl} alt="Question media" loading="lazy" decoding="async" style={{ maxWidth: '100%', borderRadius: 12, border: '1px solid var(--color-border-muted)' }} />
                        </div>
                    )}

                    {/* Options */}
                    {q.options?.length > 0 && !['SHORT_ANSWER', 'ESSAY', 'FILL_IN_THE_BLANK'].includes(q.questionType) && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                            {[...q.options].sort((a, b) => a.optionOrder - b.optionOrder).map((opt) => {
                                const isOptCorrect = opt.isCorrect || correctUuids.includes(opt.uuid);
                                const isSelected = selectedUuids.includes(opt.uuid);
                                let optBg = 'var(--color-bg-soft)';
                                let optBorder = 'var(--color-border-muted)';
                                if (isOptCorrect) { optBg = 'var(--color-success-soft)'; optBorder = 'var(--color-success)'; }
                                else if (isSelected) { optBg = 'var(--color-danger-soft)'; optBorder = 'var(--color-danger)'; }

                                return (
                                    <div className="box-status" key={opt.uuid} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 14px', borderRadius: 10, background: optBg, border: `1.5px solid ${optBorder}` }}>
                                        <div style={{ flexShrink: 0, marginTop: 2 }}>
                                            {isOptCorrect
                                                ? <CheckCircle2 size={16} style={{ color: 'var(--color-success)' }} />
                                                : isSelected
                                                    ? <XCircle size={16} style={{ color: 'var(--color-danger)' }} />
                                                    : <div style={{ width: 16, height: 16, borderRadius: '50%', border: '2px solid var(--color-border-muted)' }} />
                                            }
                                        </div>
                                        <span style={{ flex: 1, fontSize: 14, color: 'var(--color-text-primary)', lineHeight: 1.5 }}>{opt.optionText}</span>
                                        <div style={{ flexShrink: 0, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                            {isOptCorrect && (
                                                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-success)', background: 'var(--color-success-soft)', borderRadius: 6, padding: '2px 7px' }}>Correct</span>
                                            )}
                                            {isSelected && (
                                                <span style={{ fontSize: 10, fontWeight: 700, color: isOptCorrect ? 'var(--color-success)' : 'var(--color-danger)', background: isOptCorrect ? 'var(--color-success-soft)' : 'var(--color-danger-soft)', borderRadius: 6, padding: '2px 7px' }}>{answerLabel}</span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Text answer */}
                    {q.textAnswer && (
                        <div style={{ marginBottom: 16 }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-secondary)', marginBottom: 8 }}>{answerLabel}</div>
                            <div className="box-inset" style={{ padding: '12px 14px', background: 'var(--color-bg-soft)', border: '1.5px solid var(--color-border-muted)', borderRadius: 10, fontSize: 14, color: 'var(--color-text-primary)', lineHeight: 1.6 }}>
                                {q.textAnswer}
                            </div>
                        </div>
                    )}

                    {/* Skipped */}
                    {isSkipped && (
                        <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', fontStyle: 'italic', marginBottom: 12 }}>
                            — You skipped this question
                        </div>
                    )}

                    {/* Essay note */}
                    {isEssay && (
                        <div className="box-status" style={{ padding: '10px 14px', background: 'var(--color-info-soft)', border: '1.5px solid var(--color-info)', borderRadius: 10, fontSize: 13, color: 'var(--color-info)', marginBottom: 16, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                            <PenLine size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                            <span>✍️ Essay questions are manually graded. Your marks will be updated by your instructor.</span>
                        </div>
                    )}

                    {/* Ordering */}
                    {q.questionType === 'ORDERING' && q.options?.length > 0 && (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                            {['Your Order', 'Correct Order'].map((title, side) => {
                                const ids = side === 0 ? selectedUuids : correctUuids;
                                return (
                                    <div key={title}>
                                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>{title}</div>
                                        {ids.map((id, i) => {
                                            const opt = q.options.find(o => o.uuid === id);
                                            const studentOrder = selectedUuids.indexOf(id);
                                            const correctOrder = correctUuids.indexOf(id);
                                            const match = studentOrder === correctOrder;
                                            return (
                                                <div className="box-status" key={id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 8, background: match ? 'var(--color-success-soft)' : 'var(--color-danger-soft)', border: `1px solid ${match ? 'var(--color-success)' : 'var(--color-danger)'}`, marginBottom: 6, fontSize: 13, color: match ? 'var(--color-success)' : 'var(--color-danger)' }}>
                                                    <span style={{ fontWeight: 700, fontSize: 11, width: 18, textAlign: 'center' }}>{i + 1}.</span>
                                                    {opt?.optionText || id}
                                                </div>
                                            );
                                        })}
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Match the Following */}
                    {q.questionType === 'MATCH_THE_FOLLOWING' && q.options?.length > 0 && (
                        <div style={{ marginBottom: 16 }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 8 }}>
                                {['Question Item', 'Your Match', 'Correct Match'].map(h => (
                                    <div key={h} style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</div>
                                ))}
                            </div>
                            {q.options.filter(o => o.matchPairKey).map((opt, i) => {
                                const correctMatch = q.options.find(o => o.matchPairVal && o.optionOrder === opt.optionOrder);
                                const studentMatchId = q.matchPairs?.[opt.uuid];
                                const studentMatch = q.options.find(o => String(o.uuid) === String(studentMatchId));
                                const isMatch = studentMatch?.matchPairVal === correctMatch?.matchPairVal;
                                return (
                                    <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 6 }}>
                                        <div className="box-inset" style={{ padding: '7px 10px', borderRadius: 8, background: 'var(--color-bg-soft)', border: '1px solid var(--color-border-muted)', fontSize: 13 }}>{opt.matchPairKey || opt.optionText}</div>
                                        <div className="box-status" style={{ padding: '7px 10px', borderRadius: 8, background: isMatch ? 'var(--color-success-soft)' : 'var(--color-danger-soft)', border: `1px solid ${isMatch ? 'var(--color-success)' : 'var(--color-danger)'}`, fontSize: 13, color: isMatch ? 'var(--color-success)' : 'var(--color-danger)' }}>{studentMatch?.matchPairVal || '—'}</div>
                                        <div className="box-status" style={{ padding: '7px 10px', borderRadius: 8, background: 'var(--color-success-soft)', border: '1px solid var(--color-success)', fontSize: 13, color: 'var(--color-success)' }}>{correctMatch?.matchPairVal || '—'}</div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Explanation */}
                    {q.explanation && (
                        <div style={{ marginTop: 8 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>💡 Explanation</div>
                            <div className="box-status" style={{ padding: '12px 16px', background: 'var(--color-info-soft)', border: '1px solid var(--color-info)', borderLeft: '3px solid var(--color-info)', borderRadius: '0 10px 10px 0', fontSize: 14, color: 'var(--color-info)', lineHeight: 1.7 }}>
                                {q.explanation}
                            </div>
                        </div>
                    )}

                    {/* AI tutor (student view only; loads when asked) */}
                    {aiAttemptUuid && expanded && (
                        <div style={{ marginTop: 16 }}>
                            <ExplainWithAi attemptUuid={aiAttemptUuid} questionUuid={q.questionUuid} isCorrect={!!q.isCorrect && !q.isSkipped} />
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
});

export default function AttemptReview() {
    const { attemptUuid } = useParams();
    const navigate = useNavigate();
    const [filter, setFilter] = useState('all');
    const [expandedQuestion, setExpandedQuestion] = useState(null);
    const { data: aiStatus } = useQuery({ queryKey: ['student-ai-status'], queryFn: getStudentAiStatus, staleTime: 60_000, retry: false });
    const aiOn = !!aiStatus?.data?.enabled;

    const { data: response, isLoading, isError } = useQuery({
        queryKey: ['attempt-review', attemptUuid],
        queryFn: () => getAttemptReview(attemptUuid),
        staleTime: 300_000,
        retry: 1,
    });

    const review = response?.data;
    const questions = useMemo(() => review?.questions ?? [], [review]);

    const filteredQuestions = useMemo(() => questions.filter(q => {
        if (filter === 'correct') return q.isCorrect === true;
        if (filter === 'wrong') return q.isCorrect === false && !q.isSkipped;
        if (filter === 'skipped') return q.isSkipped === true;
        return true;
    }), [questions, filter]);

    const { correctCount, wrongCount, skippedCount, numberByUuid } = useMemo(() => {
        const numbers = new Map();
        let correct = 0;
        let wrong = 0;
        let skipped = 0;
        questions.forEach((q, i) => {
            numbers.set(q.questionUuid, i);
            if (q.isCorrect) correct += 1;
            if (!q.isCorrect && !q.isSkipped) wrong += 1;
            if (q.isSkipped) skipped += 1;
        });
        return { correctCount: correct, wrongCount: wrong, skippedCount: skipped, numberByUuid: numbers };
    }, [questions]);

    // Render one page of cards at a time so a long quiz stays responsive.
    const { page, setPage, totalPages, totalElements, pageItems } =
        useClientPagination(filteredQuestions, REVIEW_PAGE_SIZE);

    const handleFilterChange = useCallback((next) => {
        setFilter(next);
        setPage(0);
    }, [setPage]);

    const handleToggle = useCallback((uuid) => {
        setExpandedQuestion(prev => (prev === uuid ? null : uuid));
    }, []);

    const handlePageChange = useCallback((next) => {
        setPage(next);
        window.scrollTo({ top: 0 });
    }, [setPage]);

    if (isLoading) {
        return (
            <div style={{ minHeight: '100vh', background: 'var(--color-bg-page)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Spinner size="lg" label="Loading review..." />
            </div>
        );
    }

    if (isError) {
        return (
            <div style={{ minHeight: '100vh', background: 'var(--color-bg-page)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
                <div className="box-card" style={{ background: 'var(--color-bg-card)', borderRadius: 20, border: '1px solid var(--color-border)', padding: '40px 32px', maxWidth: 420, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, boxShadow: 'var(--shadow-md)' }}>
                    <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--color-danger-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Lock size={28} style={{ color: 'var(--color-danger)' }} />
                    </div>
                    <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-text-primary)' }}>Review Not Available</h2>
                    <p style={{ fontSize: 14, color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                        Answer review may not be enabled for this quiz, or the attempt could not be found.
                    </p>
                    <Button onClick={() => navigate(`/student/results/${attemptUuid}`)}>Back to Results</Button>
                </div>
            </div>
        );
    }

    const emptyConfig = {
        correct: { icon: <CheckCircle2 size={48} />, title: 'No correct answers', desc: 'Try a different filter' },
        wrong: { icon: <XCircle size={48} />, title: 'No wrong answers 🎉', desc: 'Try a different filter' },
        skipped: { icon: <SkipForward size={48} />, title: 'No skipped questions', desc: 'Try a different filter' },
        all: { icon: <HelpCircle size={48} />, title: 'No questions found', desc: 'Try a different filter' },
    };

    return (
        <div style={{ minHeight: '100vh', background: 'var(--color-bg-page)', paddingBottom: 96 }}>
            <style>{`@keyframes fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}`}</style>

            {/* ── Header ── */}
            <div>
                <div style={{ maxWidth: 860, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <button className="qm-icon-btn" onClick={() => navigate(`/student/results/${attemptUuid}`)} style={{ width: 36, height: 36, borderRadius: 10, border: '1.5px solid var(--color-border)', background: 'var(--color-bg-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--color-text-secondary)', flexShrink: 0 }}>
                            <ArrowLeft size={16} />
                        </button>
                        <div>
                            <h1 style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-text-primary)' }}>Answer Review</h1>
                            <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 1 }}>{review?.quizTitle}</p>
                        </div>
                    </div>
                </div>
            </div>

            <div style={{ maxWidth: 860, margin: '0 auto', padding: '20px 0' }}>

                {/* ── Filter Tabs ── */}
                <div style={{ marginBottom: 20 }}>
                    <Tabs
                        tabs={[
                            { key: 'all', label: 'All', count: questions.length },
                            { key: 'correct', label: 'Correct', count: correctCount },
                            { key: 'wrong', label: 'Wrong', count: wrongCount },
                            { key: 'skipped', label: 'Skipped', count: skippedCount },
                        ]}
                        activeTab={filter}
                        onChange={handleFilterChange}
                        variant="pill"
                    />
                </div>

                {/* ── Question Cards ── */}
                {filteredQuestions.length === 0 ? (
                    <div className="box-card" style={{ background: 'var(--color-bg-card)', borderRadius: 16, border: '1px solid var(--color-border)' }}>
                        <EmptyState
                            icon={emptyConfig[filter].icon}
                            title={emptyConfig[filter].title}
                            description={emptyConfig[filter].desc}
                        />
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div className="box-card" style={{ background: 'var(--color-bg-card)', overflow: 'hidden', padding: 0 }}>
                            {pageItems.map((q) => (
                                <QuestionCard
                                    key={q.questionUuid}
                                    q={q}
                                    index={numberByUuid.get(q.questionUuid)}
                                    expanded={expandedQuestion === q.questionUuid}
                                    onToggle={handleToggle}
                                    aiAttemptUuid={aiOn ? attemptUuid : undefined}
                                />
                            ))}
                        </div>
                        <Pagination
                            currentPage={page}
                            totalPages={totalPages}
                            totalElements={totalElements}
                            onPageChange={handlePageChange}
                        />
                    </div>
                )}
            </div>

            {/* ── Bottom Nav ── */}
            <div className="bottom-16 md:bottom-0" style={{ position: 'fixed', left: 0, right: 0, background: 'var(--color-bg-card)', borderTop: '1px solid var(--color-border)', padding: '12px 16px', display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap', alignItems: 'center', boxShadow: '0 -4px 12px rgba(0,0,0,0.06)', zIndex: 40 }}>
                <Button variant="outline" icon={<ArrowLeft size={15} />} onClick={() => navigate(`/student/results/${attemptUuid}`)}>
                    Back to Results
                </Button>
                <Button variant="outline" onClick={() => navigate('/student/quizzes')}>
                    Browse Quizzes <ArrowRight size={15} />
                </Button>
            </div>
        </div>
    );
}
