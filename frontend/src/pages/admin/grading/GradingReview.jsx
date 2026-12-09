import { useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
    ArrowLeft, CheckCircle2, XCircle, Hourglass, FileText, AlertCircle,
} from 'lucide-react';
import { getAttemptForGrading, gradeEssayAnswer } from '../../../api/grading.api';
import { QuestionCard } from '../../student/results/AttemptReview';
import { AiButton, AiPanel } from '../../../components/ai/AiBits';
import { suggestEssayGrade, aiErrorMessage } from '../../../api/ai.api';
import { autoSubmitText } from '../../../utils/autoSubmit';
import { formatScore, formatDateTime } from '../../../utils/formatters';
import Card from '../../../components/ui/Card';
import Button from '../../../components/common/Button';
import Input from '../../../components/common/Input';
import Textarea from '../../../components/common/Textarea';
import Badge from '../../../components/common/Badge';
import { friendlyError } from '../../../utils/errors';

// Split questions into runs: consecutive read-only answers share one list
// box; each essay being graded stands alone.
function groupRuns(questions, isGrade) {
    const runs = [];
    questions.forEach((q, i) => {
        const grade = isGrade(q);
        const last = runs[runs.length - 1];
        if (!grade && last && !last.grade) last.items.push({ q, i });
        else runs.push({ grade, items: [{ q, i }] });
    });
    return runs;
}

/**
 * One pending-essay grading row. Holds its own form state so different
 * questions can be graded independently.
 */
function EssayCard({ attemptUuid, q, onGraded }) {
    const isPending = q.isCorrect == null && q.questionType === 'ESSAY' && !q.isSkipped;
    const queryClient = useQueryClient();

    const [marks, setMarks] = useState(
        q.marksAwarded != null ? String(q.marksAwarded) : ''
    );
    const [note, setNote] = useState('');
    const [verdict, setVerdict] = useState(
        q.isCorrect == null ? null : q.isCorrect ? 'correct' : 'wrong'
    );

    // A2: the AI suggests marks + a note from the question's model answer
    // (its explanation). It only fills the form; the admin still decides.
    const [ai, setAi] = useState(null);
    const [aiLoading, setAiLoading] = useState(false);
    const askAi = async () => {
        setAiLoading(true);
        try {
            const res = await suggestEssayGrade({
                questionText: q.questionText,
                maxMarks: Number(q.marks),
                guide: q.explanation || '',
                answer: q.textAnswer || '',
            });
            const sug = res?.data;
            if (sug) {
                setAi(sug);
                setMarks(String(sug.suggestedMarks));
                if (sug.note) setNote(sug.note);
            }
        } catch (err) {
            toast.error(aiErrorMessage(err));
        } finally {
            setAiLoading(false);
        }
    };

    const gradeMut = useMutation({
        mutationFn: (payload) => gradeEssayAnswer(attemptUuid, q.questionUuid, payload),
        onSuccess: () => {
            toast.success('Answer graded');
            queryClient.invalidateQueries({ queryKey: ['admin-grading-attempt', attemptUuid] });
            queryClient.invalidateQueries({ queryKey: ['admin-grading-pending'] });
            onGraded?.();
        },
        onError: (err) =>
            toast.error(friendlyError(err, "Couldn't grade answer. Try again.")),
    });

    const submit = (asCorrect) => {
        const numericMarks = Number(marks);
        if (Number.isNaN(numericMarks) || numericMarks < 0) {
            toast.error('Enter a valid non-negative mark');
            return;
        }
        if (numericMarks > q.marks) {
            toast.error(`Cannot exceed max marks (${q.marks})`);
            return;
        }
        setVerdict(asCorrect ? 'correct' : 'wrong');
        gradeMut.mutate({
            marksAwarded: numericMarks,
            isCorrect: asCorrect,
            note: note.trim() || null,
        });
    };

    return (
        <Card padding="lg" shadow="sm" className="bg-[var(--color-bg-card)]">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
                <div className="flex items-center gap-2 min-w-0">
                    <FileText size={16} className="text-[var(--color-text-secondary)] flex-shrink-0" aria-hidden="true" />
                    <h3 className="text-base font-extrabold text-[var(--color-text-primary)]">
                        {q.questionText}
                    </h3>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    <Badge variant="default">Essay</Badge>
                    <Badge variant="default">Max: {q.marks}</Badge>
                    {isPending ? (
                        <Badge variant="warning" dot>
                            Pending
                        </Badge>
                    ) : verdict === 'correct' ? (
                        <Badge variant="success" dot>
                            Approved
                        </Badge>
                    ) : (
                        <Badge variant="danger" dot>
                            Rejected
                        </Badge>
                    )}
                </div>
            </div>

            {/* Student answer */}
            <div className="mb-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)] mb-2">
                    Student's answer
                </p>
                {q.textAnswer ? (
                    <div
                        className="box-inset bg-[var(--color-bg-muted)] px-4 py-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text-primary)]"
                    >
                        {q.textAnswer}
                    </div>
                ) : (
                    <div className="box-inset bg-[var(--color-bg-muted)] px-4 py-6 text-center text-sm text-[var(--color-text-muted)] italic">
                        Student left this question blank.
                    </div>
                )}
            </div>

            {/* AI suggestion */}
            <div className="mb-4">
                {ai ? (
                    <AiPanel
                        title={`Suggests ${ai.suggestedMarks} / ${q.marks} (${ai.verdict === 'CORRECT' ? 'approve' : 'reject'})`}
                        footer="Filled into the form below. Change anything before you approve or reject."
                    >
                        {ai.reasoning}
                    </AiPanel>
                ) : (
                    <AiButton onClick={askAi} loading={aiLoading} disabled={!q.textAnswer}>
                        {aiLoading ? 'Reading the answer…' : 'Suggest a grade with AI'}
                    </AiButton>
                )}
            </div>

            {/* Grading form */}
            <div className="grid sm:grid-cols-[1fr_2fr] gap-4 mb-4">
                <Input
                    label="Marks awarded"
                    type="number"
                    min={0}
                    max={q.marks}
                    step="0.5"
                    value={marks}
                    onChange={(e) => setMarks(e.target.value)}
                    hint={`0 to ${q.marks}`}
                />
                <Textarea
                    label="Note (optional)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Feedback the student will see in their review."
                    rows={2}
                />
            </div>

            <div className="flex flex-wrap gap-3">
                <Button
                    variant="primary"
                    icon={<CheckCircle2 size={16} />}
                    loading={gradeMut.isPending && verdict === 'correct'}
                    disabled={gradeMut.isPending}
                    onClick={() => submit(true)}
                >
                    Approve
                </Button>
                <Button
                    variant="danger"
                    icon={<XCircle size={16} />}
                    loading={gradeMut.isPending && verdict === 'wrong'}
                    disabled={gradeMut.isPending}
                    onClick={() => submit(false)}
                >
                    Reject
                </Button>
                {!isPending && (
                    <span className="ml-auto self-center text-xs text-[var(--color-text-muted)]">
                        Already graded — submitting again will overwrite.
                    </span>
                )}
            </div>
        </Card>
    );
}

export default function GradingReview() {
    const { attemptUuid } = useParams();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    // Opened from an attempts table (/admin/attempts/…) the page only shows
    // what the student answered. Grading lives under /admin/grading/….
    const readOnly = pathname.startsWith('/admin/attempts');
    const [expanded, setExpanded] = useState(null);
    // Opened from the grading queue or from any attempts table: go back to
    // wherever the admin came from.
    const goBack = () => (window.history.length > 1 ? navigate(-1) : navigate('/admin/grading'));

    const { data: response, isLoading, isError } = useQuery({
        queryKey: ['admin-grading-attempt', attemptUuid],
        queryFn: () => getAttemptForGrading(attemptUuid),
        staleTime: 0,
    });

    const review = response?.data;
    const allQuestions = review?.questions ?? [];
    const essayQuestions = allQuestions.filter((q) => q.questionType === 'ESSAY');
    const pendingCount = essayQuestions.filter(
        (q) => q.isCorrect == null && !q.isSkipped
    ).length;

    if (isLoading) {
        return (
            <div className="space-y-4">
                <div className="skeleton h-10 w-60 rounded-xl" />
                <div className="skeleton h-32 rounded-2xl" />
                <div className="skeleton h-48 rounded-2xl" />
            </div>
        );
    }

    if (isError) {
        return (
            <Card padding="lg" className="text-center">
                <AlertCircle size={36} className="mx-auto text-[var(--color-danger)] mb-2" aria-hidden="true" />
                <p className="text-sm text-[var(--color-text-secondary)] mb-4">
                    Couldn't load this attempt.
                </p>
                <Button onClick={goBack}>
                    Go back
                </Button>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center gap-3 flex-wrap">
                <Button
                    variant="outline"
                    size="sm"
                    icon={<ArrowLeft size={14} />}
                    onClick={goBack}
                >
                    Back
                </Button>
                <div className="min-w-0">
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)] truncate">
                        {review?.quizTitle}
                    </h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                        {review?.studentName && (
                            review?.studentUuid
                                ? <><button type="button" className="qm-link font-semibold text-[var(--color-text-primary)]" onClick={() => navigate(`/admin/students/${review.studentUuid}`)}>{review.studentName}</button>{' • '}</>
                                : <><span className="font-semibold text-[var(--color-text-primary)]">{review.studentName}</span>{' • '}</>
                        )}
                        {review?.attemptNumber ? `Attempt ${review.attemptNumber} • ` : ''}
                        {review?.marksObtained != null && review?.totalMarksPossible != null ? `${formatScore(review.marksObtained, review.totalMarksPossible)} marks • ` : ''}
                        {allQuestions.length} question{allQuestions.length === 1 ? '' : 's'}
                        {review?.submittedAt ? ` • submitted ${formatDateTime(review.submittedAt)}` : ''}
                        {pendingCount > 0 && (
                            <>
                                {' • '}
                                <span className="text-[var(--color-warning)] font-semibold inline-flex items-center gap-1">
                                    <Hourglass size={12} aria-hidden="true" />
                                    {pendingCount} pending
                                </span>
                            </>
                        )}
                    </p>
                </div>
            </div>

            {autoSubmitText(review?.autoSubmitReason, { admin: true, tabSwitches: review?.tabSwitchCount }) && (
                <div role="status" className="box-status" style={{ borderColor: 'var(--color-warning)', background: 'var(--color-warning-soft)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
                    <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--color-warning)' }} />
                    <span className="text-sm text-[var(--color-text-primary)]">
                        {autoSubmitText(review.autoSubmitReason, { admin: true, tabSwitches: review.tabSwitchCount })}
                    </span>
                </div>
            )}

            {allQuestions.length === 0 ? (
                <Card padding="lg" className="text-center bg-[var(--color-block-cream)]">
                    <p className="text-sm text-[var(--color-text-secondary)]">
                        This attempt has no answers to show.
                    </p>
                </Card>
            ) : (
                <div className="space-y-4">
                    {/* Answers read as one list; an essay to grade breaks out
                        into its own card with the grading form. */}
                    {groupRuns(allQuestions, (q) => q.questionType === 'ESSAY' && !readOnly).map((run) => (
                        run.grade
                            ? run.items.map(({ q }) => <EssayCard key={q.questionUuid} attemptUuid={attemptUuid} q={q} />)
                            : (
                                <div key={run.items[0].q.questionUuid} className="box-card" style={{ background: 'var(--color-bg-card)', overflow: 'hidden', padding: 0 }}>
                                    {run.items.map(({ q, i }) => (
                                        <QuestionCard
                                            key={q.questionUuid}
                                            q={q}
                                            index={i}
                                            answerLabel="Student's answer"
                                            expanded={expanded === q.questionUuid}
                                            onToggle={() => setExpanded((cur) => (cur === q.questionUuid ? null : q.questionUuid))}
                                        />
                                    ))}
                                </div>
                            )
                    ))}
                </div>
            )}
        </div>
    );
}
