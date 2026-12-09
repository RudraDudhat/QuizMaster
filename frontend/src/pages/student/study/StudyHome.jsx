import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Upload, Trash2, BookOpen, Loader2 } from 'lucide-react';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import EmptyState from '../../../components/common/EmptyState';
import PracticeTabs from '../../../components/ai/PracticeTabs';
import PageHeader, { CARD } from '../../../components/layout/PageHeader';
import { AI_ACCURACY_NOTE } from '../../../components/ai/AiBits';
import {
    getStudentAiStatus, listStudyDocs, uploadStudyDoc, deleteStudyDoc, aiErrorMessage,
} from '../../../api/ai.api';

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

    const head = <><PageHeader title="Practice (AI)" subtitle="Practice never counts toward your scores." /><PracticeTabs active="study" /></>;
    if (statusLoading) return <div className="flex flex-col gap-6">{head}<div className="skeleton h-64 rounded-xl" /></div>;
    if (!status?.enabled) {
        return (
            <div className="flex flex-col gap-6">
                {head}
                <div className={`${CARD} p-8`}>
                    <EmptyState icon={<BookOpen size={40} />} title="Study tools are turned off"
                        description="Your instructor has turned off AI study tools for now." />
                </div>
            </div>
        );
    }
    const uploadsLeft = status.studyUploadsRemainingToday;
    const meter = (label, left, limit) => {
        if (left == null) return null;
        const used = limit != null ? Math.max(0, limit - left) : null;
        return (
            <div className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-3"><span>{label}</span><span className="font-semibold">{used != null ? `${used} of ${limit} used` : `${left} left`}</span></div>
                {used != null && (
                    <div aria-hidden="true" className="h-2 overflow-hidden rounded bg-[var(--color-bg-subtle)]">
                        <div className="h-2 bg-[var(--color-primary)]" style={{ width: `${Math.min(100, (used / Math.max(1, limit)) * 100)}%` }} />
                    </div>
                )}
            </div>
        );
    };
    const day = (iso) => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

    return (
        <div className="flex flex-col gap-6">
            {head}

            <div className="flex flex-wrap items-start gap-6">
                <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-6">
                    <section
                        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
                        className={`flex flex-col items-center gap-3.5 rounded-xl border-dashed px-6 py-12 text-center ${dragging ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]' : 'border-[#B4BDC8] bg-[var(--color-bg-card)]'}`}
                        style={{ borderWidth: 2 }}>
                        <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-[14px] bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                            {upload.isPending ? <Loader2 size={26} className="animate-spin" /> : <Upload size={26} />}
                        </span>
                        <h2 className="text-xl" role={upload.isPending ? 'status' : undefined}>{upload.isPending ? 'Reading your notes…' : 'Upload your notes'}</h2>
                        <p className="max-w-[420px] text-[var(--color-text-secondary)]">
                            {upload.isPending
                                ? 'Finding the important topics. This can take up to a minute.'
                                : 'Drop a PDF, .txt or .md file here. The AI reads it, gives you an overview, and answers questions from it with page numbers.'}
                        </p>
                        <Button size="lg" disabled={upload.isPending || uploadsLeft === 0} onClick={() => fileRef.current?.click()}>Choose a file</Button>
                        <input ref={fileRef} type="file" accept={ACCEPT} className="hidden"
                            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
                        <p className="text-[13px] text-[var(--color-text-secondary)]">
                            {uploadsLeft === 0 ? 'You have used today\'s uploads. Try again tomorrow.' : `Up to ${MAX_MB} MB. Your file stays available for 2 days. After that, upload it again.`}
                        </p>
                    </section>

                    <section className={`${CARD} flex flex-col px-6 pb-2 pt-5`}>
                        <h2 className="pb-3 text-lg">Your files</h2>
                        {isLoading ? <div className="skeleton mb-4 h-24 rounded-md" /> : docs.length === 0 ? (
                            <p className="border-t border-[var(--color-border-soft)] py-3.5 text-[var(--color-text-secondary)]">No files yet. Upload class notes or a chapter to start.</p>
                        ) : docs.map((d) => (
                            <div key={d.uuid} className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-soft)] py-3.5">
                                <div className="flex min-w-0 flex-col gap-0.5">
                                    <span className="truncate text-[15px] font-semibold">{d.fileName || d.title}</span>
                                    {d.canAsk
                                        ? <span className="text-[var(--color-text-secondary)]">{d.topicCount} topics · available until {day(d.fileExpiresAt)}</span>
                                        : <span className="text-[var(--color-amber-text)]">The 2-day window ended{d.fileExpiresAt ? ` on ${day(d.fileExpiresAt)}` : ''}</span>}
                                </div>
                                <div className="flex items-center gap-2">
                                    <Button variant={d.canAsk ? 'outlinePrimary' : 'outline'} onClick={() => navigate(`/student/practice/study/${d.uuid}`)}>
                                        {d.canAsk ? 'Open chat' : 'Upload again'}
                                    </Button>
                                    <button type="button" className="qm-icon-btn rounded-lg p-2 text-[var(--color-text-secondary)]"
                                        aria-label={`Delete ${d.title}`} onClick={() => setConfirmDelete(d)}><Trash2 size={16} /></button>
                                </div>
                            </div>
                        ))}
                    </section>
                </div>

                <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
                    <section className={`${CARD} flex flex-col gap-4 p-[22px]`}>
                        <h2 className="text-base">Today's limits</h2>
                        {meter('Uploads', status.studyUploadsRemainingToday, status.studyUploadsDailyLimit)}
                        {meter('Questions', status.studyChatRemainingToday, status.studyChatDailyLimit)}
                        <p className="text-[13px] text-[var(--color-text-secondary)]">Limits reset at midnight.</p>
                    </section>
                    <section role="note" className="flex flex-col gap-1 rounded-xl border border-[var(--color-amber-line)] bg-[var(--color-warning-soft)] px-[22px] py-[18px] text-[var(--color-amber-text)]">
                        <h2 className="text-[15px] text-[var(--color-amber-text)]">Paused during quizzes</h2>
                        <p>Study tools switch off while you are taking a quiz and come back when you submit.</p>
                    </section>
                    <p className="text-[13px] text-[var(--color-text-secondary)]">
                        Your file is sent to Google's AI to answer your questions. Do not upload personal information or exam papers. {AI_ACCURACY_NOTE}
                    </p>
                </aside>
            </div>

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
