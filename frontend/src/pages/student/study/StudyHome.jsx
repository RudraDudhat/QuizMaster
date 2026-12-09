import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { FileText, Upload, Trash2, BookOpen, ShieldAlert, Loader2 } from 'lucide-react';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import EmptyState from '../../../components/common/EmptyState';
import PracticeTabs from '../../../components/ai/PracticeTabs';
import { AI_ACCURACY_NOTE } from '../../../components/ai/AiBits';
import {
    getStudentAiStatus, listStudyDocs, uploadStudyDoc, deleteStudyDoc, aiErrorMessage,
} from '../../../api/ai.api';
import { formatDate } from '../../../utils/formatters';
import pressable from '../../../utils/pressable';

const ACCEPT = '.pdf,.txt,.md,application/pdf,text/plain,text/markdown';
const MAX_MB = 15;

/** "Expires in 1 day" / "Expired" for the 48-hour chat window. */
export function chatWindowLabel(doc) {
    if (!doc.canAsk) return 'File expired';
    const ms = new Date(doc.fileExpiresAt).getTime() - Date.now();
    const hours = Math.max(1, Math.floor(ms / 3_600_000));
    return hours >= 24 ? `Chat open ${Math.floor(hours / 24)} more day${hours >= 48 ? 's' : ''}` : `Chat open ${hours} more hour${hours === 1 ? '' : 's'}`;
}

/**
 * Study from notes: upload a document, get its summary and important
 * topics, then ask questions answered only from it.
 */
export default function StudyHome() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const fileRef = useRef(null);
    const [dragging, setDragging] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(null);

    const { data: statusRes, isLoading: statusLoading } = useQuery({ queryKey: ['student-ai-status'], queryFn: getStudentAiStatus, retry: false });
    const status = statusRes?.data;
    const { data: listRes, isLoading } = useQuery({ queryKey: ['study-docs'], queryFn: listStudyDocs, enabled: !!status?.enabled });
    const docs = listRes?.data ?? [];

    const upload = useMutation({
        mutationFn: (file) => uploadStudyDoc(file),
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: ['study-docs'] });
            queryClient.invalidateQueries({ queryKey: ['student-ai-status'] });
            queryClient.setQueryData(['study-doc', res.data.uuid], res);
            navigate(`/student/practice/study/${res.data.uuid}`);
        },
        onError: (err) => toast.error(aiErrorMessage(err, "Couldn't read that file. Try again.")),
    });
    const remove = useMutation({
        mutationFn: (uuid) => deleteStudyDoc(uuid),
        onSuccess: () => { toast.success('Document deleted.'); setConfirmDelete(null); queryClient.invalidateQueries({ queryKey: ['study-docs'] }); },
        onError: (err) => toast.error(aiErrorMessage(err, "Couldn't delete it.")),
    });

    const pick = (file) => {
        if (!file || upload.isPending) return;
        const name = file.name.toLowerCase();
        if (!/\.(pdf|txt|md|markdown)$/.test(name)) { toast.error('Upload a PDF, or a .txt or .md file.'); return; }
        if (file.size > MAX_MB * 1024 * 1024) { toast.error(`That file is too large. Upload a file under ${MAX_MB} MB.`); return; }
        upload.mutate(file);
    };

    if (statusLoading) return <div className="skeleton h-64 rounded-2xl" />;
    if (!status?.enabled) {
        return (
            <EmptyState icon={<BookOpen size={40} />} title="Study tools aren't available"
                description="Your instructor has turned off AI study tools for now." />
        );
    }
    const uploadsLeft = status.studyUploadsRemainingToday;

    return (
        <div className="space-y-6 max-w-4xl mx-auto">
            <div className="space-y-4">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)]">Practice</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-1">
                        Upload your notes to get the important topics, ask questions about them, and practise. Private to you.
                    </p>
                </div>
                <PracticeTabs active="study" />
            </div>

            {/* Upload */}
            <div className="box-card bg-[var(--color-bg-card)] p-5 sm:p-6 space-y-3">
                <button type="button" disabled={upload.isPending || uploadsLeft === 0}
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
                    className={`qm-tile flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--color-border)] px-4 py-10 text-center disabled:cursor-not-allowed ${dragging ? 'bg-[var(--color-primary-light)]' : 'bg-[var(--color-bg-muted)]'}`}>
                    {upload.isPending ? (
                        <>
                            <Loader2 size={28} className="animate-spin text-[var(--color-primary)]" aria-hidden="true" />
                            <span className="font-bold text-[var(--color-text-primary)]">Reading your notes…</span>
                            <span className="text-sm text-[var(--color-text-secondary)]">Finding the important topics. This can take up to a minute.</span>
                        </>
                    ) : (
                        <>
                            <Upload size={28} className="text-[var(--color-text-primary)]" aria-hidden="true" />
                            <span className="font-bold text-[var(--color-text-primary)]">Upload notes to study</span>
                            <span className="text-sm text-[var(--color-text-secondary)]">PDF, .txt or .md, up to {MAX_MB} MB. Drop it here or choose a file.</span>
                        </>
                    )}
                </button>
                <input ref={fileRef} type="file" accept={ACCEPT} className="hidden"
                    onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
                <div className="flex items-start gap-2 text-xs text-[var(--color-text-secondary)]">
                    <ShieldAlert size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="m-0">
                        Your file is sent to Google's AI and kept there for 2 days so you can ask questions; we only keep the summary and your chat.
                        Don't upload personal information or exam papers. {AI_ACCURACY_NOTE}
                        {uploadsLeft != null && <> You can add {uploadsLeft} more document{uploadsLeft === 1 ? '' : 's'} today.</>}
                        {' '}Study help is paused while you're taking a quiz.
                    </p>
                </div>
            </div>

            {/* Documents */}
            <section>
                <h2 className="text-lg font-bold text-[var(--color-text-primary)] mb-3">My documents</h2>
                {isLoading ? (
                    <div className="skeleton h-32 rounded-2xl" />
                ) : docs.length === 0 ? (
                    <p className="text-sm text-[var(--color-text-secondary)]">None yet. Upload your class notes or a chapter above to start.</p>
                ) : (
                    <div className="box-card bg-[var(--color-bg-card)] overflow-hidden" style={{ padding: 0 }}>
                        {docs.map((d) => (
                            <div key={d.uuid}
                                {...pressable(() => navigate(`/student/practice/study/${d.uuid}`), `Open ${d.title}`)}
                                className="qm-row cursor-pointer flex items-center gap-4 px-5 py-4 border-t border-[var(--color-border-soft)] first:border-t-0">
                                <FileText size={20} className="shrink-0 text-[var(--color-text-secondary)]" aria-hidden="true" />
                                <div className="min-w-0 flex-1">
                                    <div className="font-semibold text-[var(--color-text-primary)] truncate">{d.title}</div>
                                    <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-[var(--color-text-secondary)]">
                                        <span className="truncate max-w-[16rem]">{d.fileName}</span>
                                        <span>{d.topicCount} topics</span>
                                        {d.messageCount > 0 && <span>{d.messageCount / 2} question{d.messageCount === 2 ? '' : 's'} asked</span>}
                                        <span className={d.canAsk ? '' : 'font-semibold text-[var(--color-danger)]'}>{chatWindowLabel(d)}</span>
                                        <span>{formatDate(d.createdAt)}</span>
                                    </div>
                                </div>
                                <button type="button" className="qm-icon-btn rounded-full p-2 text-[var(--color-text-secondary)]"
                                    aria-label={`Delete ${d.title}`} onKeyDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setConfirmDelete(d); }}>
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            <Modal isOpen={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Delete this document?" size="sm"
                footer={<>
                    <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Keep it</Button>
                    <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate(confirmDelete.uuid)}>Delete document</Button>
                </>}>
                <p className="text-sm text-[var(--color-text-secondary)]">
                    "{confirmDelete?.title}", its summary and your chat will be deleted. Practice quizzes you made from it stay. This can't be undone.
                </p>
            </Modal>
        </div>
    );
}
