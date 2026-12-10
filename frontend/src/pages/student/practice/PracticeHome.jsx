import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { FileText, Upload, X, Trash2, Dumbbell, Sparkles } from 'lucide-react';
import PageHeader, { FIELD, CARD } from '../../../components/layout/PageHeader';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import EmptyState from '../../../components/common/EmptyState';
import {
    getStudentAiStatus, listPracticeQuizzes, createPracticeQuiz, deletePracticeQuiz, aiErrorMessage,
} from '../../../api/ai.api';
import { formatDate } from '../../../utils/formatters';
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
    const [source, setSource] = useState('topic');

    const { data: statusRes, isLoading: statusLoading } = useQuery({ queryKey: ['student-ai-status'], queryFn: getStudentAiStatus, retry: false });
    const status = statusRes?.data;
    const { data: listRes, isLoading } = useQuery({ queryKey: ['practice-quizzes'], queryFn: listPracticeQuizzes, enabled: !!status?.enabled });
    const quizzes = listRes?.data ?? [];

    const create = useMutation({
        mutationFn: () => createPracticeQuiz({ prompt: prompt.trim(), count, difficulty, file: source === 'file' ? file : null }),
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
        if (source === 'file' ? !file : !prompt.trim()) { toast.error(source === 'file' ? 'Choose a file first.' : 'Type a topic first.'); return; }
        create.mutate();
    };

    if (statusLoading) return <div className="flex flex-col gap-5"><PageHeader title="Practice (AI)" subtitle="Practice never counts toward your scores." /><div className="skeleton h-64 rounded-xl" /></div>;
    if (!status?.enabled) {
        return (
            <div className="flex flex-col gap-5">
                <PageHeader title="Practice (AI)" subtitle="Practice never counts toward your scores." />
                <div className={`${CARD} p-8`}>
                    <EmptyState icon={<Dumbbell size={40} />} title="Practice is turned off"
                        description="Your instructor has turned off AI study tools for now." />
                </div>
            </div>
        );
    }

    const SOURCES = [
        { key: 'topic', label: 'A topic', sub: 'Type what to practise' },
        { key: 'file', label: 'A file', sub: 'PDF, .txt or .md' },
        { key: 'notes', label: 'Saved notes', sub: 'Opens Study from notes' },
    ];
    const pick = (on) => (on
        ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-white'
        : 'border-[var(--color-border-muted)] bg-[var(--color-bg-card)] hover:bg-[var(--color-bg-muted)]');

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Practice (AI)" subtitle="Practice never counts toward your scores." />
            <PracticeTabs active="quizzes" />

            <div className="flex flex-wrap items-start gap-6">
                <form onSubmit={submit} className={`${CARD} flex min-w-0 flex-[1_1_420px] flex-col gap-4 p-5`}>
                    <h2 className="text-lg">Make a practice quiz</h2>

                    <div className="flex flex-col gap-2">
                        <span className="font-medium">Make it from</span>
                        <div className="grid grid-cols-3 gap-2">
                            {SOURCES.map((src) => {
                                const on = src.key === source;
                                return (
                                    <button key={src.key} type="button" aria-pressed={on}
                                        onClick={() => (src.key === 'notes' ? navigate('/student/practice/study') : setSource(src.key))}
                                        className={`flex min-h-[56px] flex-col gap-0.5 rounded-[10px] border-[2px] px-3 py-2.5 text-left ${on ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]' : 'border-[var(--color-border)] bg-[var(--color-bg-card)] hover:bg-[var(--color-bg-muted)]'}`}
                                        style={{ borderWidth: 2 }}>
                                        <span className="font-semibold">{src.label}</span>
                                        <span className="text-xs text-[var(--color-text-secondary)]">{src.sub}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {source === 'file' && (
                        <div className="flex flex-col gap-1.5">
                            <span className="font-medium">File</span>
                            {file ? (
                                <div className="flex h-[46px] items-center gap-3 rounded-[10px] border border-[var(--color-border-muted)] px-3.5">
                                    <FileText size={18} aria-hidden="true" />
                                    <span className="flex-1 truncate font-medium">{file.name}</span>
                                    <button type="button" className="qm-icon-btn rounded-lg p-1.5" aria-label="Remove file" onClick={() => setFile(null)}><X size={16} /></button>
                                </div>
                            ) : (
                                <button type="button" onClick={() => fileRef.current?.click()}
                                    className="flex h-[46px] items-center justify-center gap-2 rounded-[10px] border border-dashed border-[var(--color-border-muted)] font-semibold text-[var(--color-primary)] hover:bg-[var(--color-primary-light)]">
                                    <Upload size={16} aria-hidden="true" /> Choose a file (up to 15 MB)
                                </button>
                            )}
                            <input ref={fileRef} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" className="hidden"
                                onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
                        </div>
                    )}

                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="pq-prompt" className="font-medium">{source === 'file' ? 'Focus on (optional)' : 'Topic'}</label>
                        <input id="pq-prompt" type="text" maxLength={2000} value={prompt} onChange={(e) => setPrompt(e.target.value)}
                            placeholder={source === 'file' ? 'For example: chapter 3 only' : 'For example: Photosynthesis, light reactions'}
                            className={`${FIELD} h-[46px] w-full`} />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="flex flex-col gap-2">
                            <span className="font-medium" id="pq-count">Questions</span>
                            <div className="grid grid-cols-4 gap-1.5" role="group" aria-labelledby="pq-count">
                                {[3, 5, 10, 15].map((n) => (
                                    <button key={n} type="button" aria-pressed={count === n} onClick={() => setCount(n)}
                                        className={`h-11 rounded-[10px] border font-semibold ${pick(count === n)}`}>{n}</button>
                                ))}
                            </div>
                        </div>
                        <div className="flex flex-col gap-2">
                            <span className="font-medium" id="pq-diff">Difficulty</span>
                            <div className="grid grid-cols-3 gap-1.5" role="group" aria-labelledby="pq-diff">
                                {[['EASY', 'Easy'], ['MEDIUM', 'Medium'], ['HARD', 'Hard']].map(([v, label]) => (
                                    <button key={v} type="button" aria-pressed={difficulty === v} onClick={() => setDifficulty(v)}
                                        className={`h-11 rounded-[10px] border font-semibold ${pick(difficulty === v)}`}>{label}</button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <Button type="submit" loading={create.isPending} icon={<Sparkles size={18} />} className="w-full">
                        {create.isPending ? 'Making your quiz…' : 'Make practice quiz'}
                    </Button>
                    <p className="-mt-1 text-[13px] text-[var(--color-text-secondary)]">
                        Do not upload personal information or exam papers. Files are not kept.
                        {status.practiceRemainingToday != null && <> You can make {status.practiceRemainingToday} more today.</>}
                    </p>
                </form>

                <section className={`${CARD} flex min-w-0 flex-[1_1_420px] flex-col px-5 pb-2 pt-5`}>
                    <h2 className="pb-3 text-lg">Your practice quizzes</h2>
                    {isLoading ? <div className="skeleton mb-4 h-32 rounded-md" /> : quizzes.length === 0 ? (
                        <p className="border-t border-[var(--color-border-soft)] py-3.5 text-[var(--color-text-secondary)]">
                            None yet. Make one here, or choose "Practise what I missed" on a quiz result.
                        </p>
                    ) : quizzes.map((q) => (
                        <div key={q.uuid} className="flex items-center justify-between gap-4 border-t border-[var(--color-border-soft)] py-3.5">
                            <div className="flex min-w-0 flex-col gap-0.5">
                                <span className="truncate text-[15px] font-semibold">{q.title}</span>
                                <span className="text-[var(--color-text-secondary)]">
                                    {q.questionCount} questions · {SOURCE_LABEL[q.source] ?? q.source} · {formatDate(q.createdAt)}
                                </span>
                            </div>
                            <div className="flex flex-none items-center gap-3">
                                <span className="flex flex-col items-end">
                                    <span className="text-xs text-[var(--color-text-secondary)]">Best score</span>
                                    <span className="font-display text-lg font-semibold">{q.bestScore != null ? `${q.bestScore}%` : '—'}</span>
                                </span>
                                <Button variant="outline" onClick={() => navigate(`/student/practice/${q.uuid}`)}>{q.timesTaken > 0 ? 'Retry' : 'Start'}</Button>
                                <button type="button" className="qm-icon-btn rounded-lg p-2 text-[var(--color-text-secondary)]" aria-label={`Delete ${q.title}`}
                                    onClick={() => setConfirmDelete(q)}><Trash2 size={16} /></button>
                            </div>
                        </div>
                    ))}
                </section>
            </div>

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
