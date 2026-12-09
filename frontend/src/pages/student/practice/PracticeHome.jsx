import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { FileText, Upload, X, Trash2, Dumbbell, ShieldAlert } from 'lucide-react';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import EmptyState from '../../../components/common/EmptyState';
import { AiTag, AI_ACCURACY_NOTE } from '../../../components/ai/AiBits';
import {
    getStudentAiStatus, listPracticeQuizzes, createPracticeQuiz, deletePracticeQuiz, aiErrorMessage,
} from '../../../api/ai.api';
import { formatDate } from '../../../utils/formatters';
import pressable from '../../../utils/pressable';
import PracticeTabs from '../../../components/ai/PracticeTabs';

const SOURCE_LABEL = { PROMPT: 'From a topic', FILE: 'From a file', WEAK_SPOTS: 'From your mistakes', NOTES: 'From your notes' };

/**
 * S4 + library: students make private AI practice quizzes from a topic or
 * their own notes. Practice never counts towards results or leaderboards.
 */
export default function PracticeHome() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const fileRef = useRef(null);
    const [prompt, setPrompt] = useState('');
    const [file, setFile] = useState(null);
    const [count, setCount] = useState(5);
    const [difficulty, setDifficulty] = useState('MEDIUM');
    const [confirmDelete, setConfirmDelete] = useState(null);

    const { data: statusRes, isLoading: statusLoading } = useQuery({ queryKey: ['student-ai-status'], queryFn: getStudentAiStatus, retry: false });
    const status = statusRes?.data;
    const { data: listRes, isLoading } = useQuery({ queryKey: ['practice-quizzes'], queryFn: listPracticeQuizzes, enabled: !!status?.enabled });
    const quizzes = listRes?.data ?? [];

    const create = useMutation({
        mutationFn: () => createPracticeQuiz({ prompt: prompt.trim(), count, difficulty, file }),
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: ['practice-quizzes'] });
            queryClient.invalidateQueries({ queryKey: ['student-ai-status'] });
            navigate(`/student/practice/${res.data.uuid}`);
        },
        onError: (err) => toast.error(aiErrorMessage(err)),
    });
    const remove = useMutation({
        mutationFn: (uuid) => deletePracticeQuiz(uuid),
        onSuccess: () => { toast.success('Practice quiz deleted.'); setConfirmDelete(null); queryClient.invalidateQueries({ queryKey: ['practice-quizzes'] }); },
        onError: (err) => toast.error(aiErrorMessage(err, "Couldn't delete it.")),
    });

    const submit = (e) => {
        e.preventDefault();
        if (!prompt.trim() && !file) { toast.error('Type a topic or upload a file.'); return; }
        create.mutate();
    };

    if (statusLoading) return <div className="skeleton h-64 rounded-2xl" />;
    if (!status?.enabled) {
        return (
            <EmptyState icon={<Dumbbell size={40} />} title="Practice isn't available"
                description="Your instructor has turned off AI study tools for now." />
        );
    }

    return (
        <div className="space-y-6 max-w-4xl mx-auto">
            <div className="space-y-4">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)]">Practice</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-1">
                        Make a quick quiz from any topic or your own notes. It's private to you and never affects your results.
                    </p>
                </div>
                <PracticeTabs active="quizzes" />
            </div>

            <form onSubmit={submit} className="box-card bg-[var(--color-bg-card)] p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2"><AiTag>New practice quiz</AiTag></div>
                <div>
                    <label htmlFor="pq-prompt" className="block text-sm font-semibold mb-1.5">What do you want to practise?</label>
                    <textarea id="pq-prompt" rows={2} maxLength={2000} value={prompt} onChange={(e) => setPrompt(e.target.value)}
                        placeholder="e.g. Newton's laws of motion with simple examples"
                        className="w-full rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-4 py-3 text-sm" />
                </div>
                <div>
                    {file ? (
                        <div className="flex items-center gap-3 rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-muted)] px-4 py-3">
                            <FileText size={18} aria-hidden="true" />
                            <span className="flex-1 truncate text-sm font-medium">{file.name}</span>
                            <button type="button" className="qm-icon-btn rounded-full p-1" aria-label="Remove file" onClick={() => setFile(null)}><X size={16} /></button>
                        </div>
                    ) : (
                        <button type="button" onClick={() => fileRef.current?.click()}
                            className="qm-tile flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--color-border)] px-4 py-4 text-sm font-semibold text-[var(--color-text-secondary)]">
                            <Upload size={16} aria-hidden="true" /> Or upload your notes: PDF, .txt or .md (up to 15 MB)
                        </button>
                    )}
                    <input ref={fileRef} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" className="hidden"
                        onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
                </div>
                <div className="flex flex-wrap items-end gap-4">
                    <div>
                        <label htmlFor="pq-count" className="block text-sm font-semibold mb-1.5">Questions</label>
                        <select id="pq-count" value={count} onChange={(e) => setCount(Number(e.target.value))}
                            className="rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2 text-sm">
                            {[3, 5, 10, 15].map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="pq-diff" className="block text-sm font-semibold mb-1.5">Difficulty</label>
                        <select id="pq-diff" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}
                            className="rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2 text-sm">
                            <option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
                        </select>
                    </div>
                    <div className="flex-1" />
                    <Button type="submit" loading={create.isPending} icon={<Dumbbell size={16} />}>
                        {create.isPending ? 'Making your quiz…' : 'Make practice quiz'}
                    </Button>
                </div>
                <div className="flex items-start gap-2 text-xs text-[var(--color-text-secondary)]">
                    <ShieldAlert size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="m-0">
                        Don't upload personal information, exam papers or material you don't have the right to use. Your file is read once and not stored, but it is sent to Google's AI to make the quiz. {AI_ACCURACY_NOTE}
                        {status.practiceRemainingToday != null && <> You can make {status.practiceRemainingToday} more today.</>}
                    </p>
                </div>
            </form>

            <section>
                <h2 className="text-lg font-bold text-[var(--color-text-primary)] mb-3">My practice quizzes</h2>
                {isLoading ? (
                    <div className="skeleton h-32 rounded-2xl" />
                ) : quizzes.length === 0 ? (
                    <p className="text-sm text-[var(--color-text-secondary)]">None yet. Make one above, or tap "Practise what I missed" on a quiz result.</p>
                ) : (
                    <div className="box-card bg-[var(--color-bg-card)] overflow-hidden" style={{ padding: 0 }}>
                        {quizzes.map((q) => (
                            <div key={q.uuid}
                                {...pressable(() => navigate(`/student/practice/${q.uuid}`), `Open ${q.title}`)}
                                className="qm-row cursor-pointer flex items-center gap-4 px-5 py-4 border-t border-[var(--color-border-soft)] first:border-t-0">
                                <div className="min-w-0 flex-1">
                                    <div className="font-semibold text-[var(--color-text-primary)] truncate">{q.title}</div>
                                    <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-[var(--color-text-secondary)]">
                                        <span>{SOURCE_LABEL[q.source] ?? q.source}</span>
                                        <span>{q.questionCount} questions</span>
                                        <span>{formatDate(q.createdAt)}</span>
                                    </div>
                                </div>
                                <div className="text-right shrink-0">
                                    <div className="text-sm font-bold text-[var(--color-text-primary)]">{q.bestScore != null ? `Best ${q.bestScore}%` : 'Not taken'}</div>
                                    {q.timesTaken > 0 && <div className="text-xs text-[var(--color-text-secondary)]">{q.timesTaken} time{q.timesTaken === 1 ? '' : 's'}</div>}
                                </div>
                                <button type="button" className="qm-icon-btn rounded-full p-2 text-[var(--color-text-secondary)]" aria-label={`Delete ${q.title}`}
                                    onClick={(e) => { e.stopPropagation(); setConfirmDelete(q); }}>
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            <Modal isOpen={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Delete practice quiz?" size="sm"
                footer={<>
                    <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Keep it</Button>
                    <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate(confirmDelete.uuid)}>Delete</Button>
                </>}>
                <p className="text-sm">"{confirmDelete?.title}" and its scores will be removed. This can't be undone.</p>
            </Modal>
        </div>
    );
}
