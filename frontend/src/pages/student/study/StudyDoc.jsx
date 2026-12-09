import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ChevronRight, ChevronDown, Send, Dumbbell, MessageCircle, Trash2, Upload, Loader2, AlertTriangle, FileText, Eraser, Sparkles, ShieldAlert, Square } from 'lucide-react';
import { CARD } from '../../../components/layout/PageHeader';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import EmptyState from '../../../components/common/EmptyState';
import { AI_ACCURACY_NOTE } from '../../../components/ai/AiBits';
import { RichText, PagesChip, BeyondNotes, DiagramFigure, ImageFigure, CopyButton } from '../../../components/ai/AnswerParts';
import {
    getStudyDoc, streamStudyAnswer, studyPracticeQuiz, replaceStudyFile, clearStudyChat, deleteStudyDoc,
    getStudentAiStatus, aiErrorMessage,
} from '../../../api/ai.api';
import { chatWindowLabel } from './StudyHome';

const ACCEPT = '.pdf,.txt,.md,application/pdf,text/plain,text/markdown';

/** [1,2,3,5,7,8] -> "1–3, 5, 7–8" */
function pageRanges(pages) {
    const p = [...new Set(pages)].sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < p.length; i++) {
        let j = i;
        while (j + 1 < p.length && p[j + 1] === p[j] + 1) j++;
        out.push(j > i ? `${p[i]}–${p[j]}` : `${p[i]}`);
        i = j;
    }
    return out.join(', ');
}

function Pages({ pages }) {
    if (!pages?.length) return null;
    return <span className="text-xs text-[var(--color-text-secondary)]">{pages.length === 1 ? 'Page' : 'Pages'} {pageRanges(pages)}</span>;
}

/**
 * Reads a reply while it's still being written. Format (see the AI service):
 * @@ANSWER|@@DECLINE, @@NOTINNOTES, answer text, @@BEYOND text,
 * "@@PAGES 3, 4", @@DIAGRAM … @@END, "@@IMAGE phrase".
 */
export function parseStreaming(raw) {
    const lines = String(raw ?? '').split('\n');
    // a half-written last line that may be a marker shouldn't flash on screen
    if (lines.length && /^\s*@/.test(lines[lines.length - 1])) lines.pop();
    let section = 'answer';
    const out = { decline: false, notInNotes: false, answer: [], beyond: [], pages: [], diagram: false };
    for (const line of lines) {
        const t = line.trim();
        if (t.startsWith('@@')) {
            const dir = t.slice(2).trim();
            const up = dir.toUpperCase();
            if (up === 'ANSWER') section = 'answer';
            else if (up === 'DECLINE') { out.decline = true; section = 'answer'; }
            else if (up.startsWith('NOTINNOTES')) out.notInNotes = true;
            else if (up === 'BEYOND') section = 'beyond';
            else if (up.startsWith('PAGES')) out.pages = (dir.slice(5).match(/\d+/g) ?? []).map(Number);
            else if (up === 'DIAGRAM') { section = 'none'; out.diagram = true; }
            else if (up === 'END') section = 'none';
            continue;
        }
        if (section === 'answer') out.answer.push(line);
        else if (section === 'beyond') out.beyond.push(line);
    }
    const clean = (arr) => arr.join('\n').trim();
    return { ...out, answer: clean(out.answer), beyond: out.decline ? '' : clean(out.beyond), pages: out.notInNotes ? [] : out.pages };
}

/** The answer being written right now. */
function StreamingAnswer({ text }) {
    const r = parseStreaming(text);
    const caret = <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-[var(--color-primary)]" aria-hidden="true" />;
    if (!r.answer && !r.beyond) {
        return (
            <AiMessage>
                <span className="inline-flex items-center gap-2 text-[var(--color-text-secondary)]">
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Reading your notes…
                </span>
            </AiMessage>
        );
    }
    if (r.decline) {
        return (
            <AiMessage>
                <div className="flex items-start gap-2 text-[var(--color-text-secondary)]">
                    <ShieldAlert size={16} className="mt-1 shrink-0" aria-hidden="true" />
                    <RichText text={r.answer} />
                </div>
            </AiMessage>
        );
    }
    return (
        <AiMessage>
            {r.notInNotes && (
                <div className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-[var(--color-warning-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--color-amber-text)]">
                    <AlertTriangle size={12} aria-hidden="true" /> Not covered in your notes
                </div>
            )}
            {r.answer && <div><RichText text={r.answer} lead />{!r.beyond && !r.diagram && caret}</div>}
            <PagesChip pages={r.pages} />
            {r.beyond && <BeyondNotes text={r.beyond}>{!r.diagram && caret}</BeyondNotes>}
            {r.diagram && (
                <div className="flex items-center gap-2 rounded-[10px] border border-dashed border-[var(--color-border-muted)] px-4 py-6 text-sm text-[var(--color-text-secondary)]">
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Drawing a diagram…
                </div>
            )}
        </AiMessage>
    );
}

const FOLLOW_UPS = [
    { label: 'Explain simpler', prompt: 'Explain that more simply, like I am new to it.' },
    { label: 'Give an example', prompt: 'Give me a real-world example of that.' },
    { label: 'Quiz me on this', prompt: "Quiz me on that with one question. Don't show the answer until I reply." },
];

/** Keep the newest message in view when a picture or diagram finishes loading below it. */
function stickToBottom() {
    const el = document.documentElement;
    if (el.scrollHeight - (window.scrollY + window.innerHeight) < 600) window.scrollTo({ top: el.scrollHeight });
}

function AiMessage({ children, label = 'AI answer' }) {
    return (
        <article aria-label={label} className="flex flex-col gap-4 break-words rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-5 sm:p-6 text-[15px] leading-[1.6]">
            {children}
        </article>
    );
}

function StudentMessage({ children }) {
    return (
        <div className="max-w-[620px] self-end whitespace-pre-line break-words bg-[var(--color-ink)] px-4 py-3 text-white" style={{ borderRadius: '12px 12px 2px 12px' }}>
            <span className="sr-only">You: </span>{children}
        </div>
    );
}

/**
 * One study document: overview on the left (summary, important topics,
 * key terms), a chat on the right that answers only from the document.
 */
export default function StudyDoc() {
    const { uuid } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const fileRef = useRef(null);
    const endRef = useRef(null);
    const firstScroll = useRef(true);
    const inputRef = useRef(null);
    const [question, setQuestion] = useState('');
    const [stream, setStream] = useState(null); // { question, text } while an answer is being written
    const abortRef = useRef(null);
    const [practisingTopic, setPractisingTopic] = useState(null);
    const [confirm, setConfirm] = useState(null); // 'delete' | 'clear'

    const { data: res, isLoading, isError } = useQuery({ queryKey: ['study-doc', uuid], queryFn: () => getStudyDoc(uuid), retry: false });
    const doc = res?.data;
    const { data: statusRes } = useQuery({ queryKey: ['student-ai-status'], queryFn: getStudentAiStatus, retry: false });
    const chatLeft = statusRes?.data?.studyChatRemainingToday;

    const messages = doc?.messages ?? [];
    // Like a chat app: open at the latest message, follow new ones
    useEffect(() => {
        if (!doc) return;
        if (firstScroll.current) {
            firstScroll.current = false;
            if (messages.length > 0) window.scrollTo({ top: document.documentElement.scrollHeight });
            return;
        }
        // the composer is the last thing on the page, so the page bottom shows the newest message just above it
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    }, [doc, messages.length, !!stream]);

    // follow the answer as it's written, unless the student has scrolled up to read
    useEffect(() => { if (stream?.text) stickToBottom(); }, [stream?.text]);
    useEffect(() => () => abortRef.current?.abort(), []);

    const refresh = () => {
        queryClient.invalidateQueries({ queryKey: ['study-doc', uuid] });
        queryClient.invalidateQueries({ queryKey: ['study-docs'] });
        queryClient.invalidateQueries({ queryKey: ['student-ai-status'] });
    };

    const appendMessages = (...items) => queryClient.setQueryData(['study-doc', uuid], (old) => old && ({
        ...old,
        data: {
            ...old.data,
            messageCount: (old.data.messageCount ?? 0) + items.length,
            messages: [...(old.data.messages ?? []), ...items],
        },
    }));

    const askStreaming = async (q) => {
        const ctrl = new AbortController();
        abortRef.current = ctrl;
        setStream({ question: q, text: '' });
        setQuestion('');
        let saved = false;
        let partial = '';
        try {
            await streamStudyAnswer(uuid, q, {
                signal: ctrl.signal,
                onDelta: (t) => { partial += t; setStream((s) => s && ({ ...s, text: s.text + t })); },
                onDone: (msg) => {
                    saved = true;
                    appendMessages({ id: `q-${msg.id}`, role: 'STUDENT', content: q }, msg);
                    setStream(null);
                },
                onImage: ({ id, image }) => queryClient.setQueryData(['study-doc', uuid], (old) => old && ({
                    ...old,
                    data: { ...old.data, messages: old.data.messages.map((m) => (m.id === id ? { ...m, image } : m)) },
                })),
            });
        } catch (err) {
            if (err?.name === 'AbortError') {
                // Stopped: keep what was written so far on screen (not saved)
                if (!saved) {
                    const parsed = parseStreaming(partial);
                    appendMessages(
                        { id: `local-q-${Date.now()}`, role: 'STUDENT', content: q },
                        { id: `local-a-${Date.now()}`, role: 'AI', kind: parsed.decline ? 'DECLINE' : 'ANSWER', content: parsed.answer, beyondNotes: parsed.beyond, pages: parsed.pages, stopped: true },
                    );
                }
            } else if (!saved) {
                setQuestion(q);
                toast.error(aiErrorMessage(err, "Couldn't get an answer. Try again."));
                if (err?.response?.status === 410) refresh();
            }
        } finally {
            abortRef.current = null;
            setStream(null);
            queryClient.invalidateQueries({ queryKey: ['student-ai-status'] });
            queryClient.invalidateQueries({ queryKey: ['study-docs'] });
            inputRef.current?.focus({ preventScroll: true });
        }
    };
    const stop = () => abortRef.current?.abort();

    const practice = useMutation({
        mutationFn: (topic) => studyPracticeQuiz(uuid, { topic, count: 5 }),
        onMutate: (topic) => setPractisingTopic(topic ?? ''),
        onSuccess: (r) => {
            queryClient.invalidateQueries({ queryKey: ['practice-quizzes'] });
            queryClient.invalidateQueries({ queryKey: ['student-ai-status'] });
            navigate(`/student/practice/${r.data.uuid}`);
        },
        onError: (err) => {
            toast.error(aiErrorMessage(err, "Couldn't make the practice quiz. Try again."));
            if (err?.response?.status === 410) refresh();
        },
        onSettled: () => setPractisingTopic(null),
    });

    const reupload = useMutation({
        mutationFn: (file) => replaceStudyFile(uuid, file),
        onSuccess: (r) => { queryClient.setQueryData(['study-doc', uuid], r); refresh(); toast.success('File uploaded. You can ask questions again.'); },
        onError: (err) => toast.error(aiErrorMessage(err, "Couldn't upload that file. Try again.")),
    });
    const clear = useMutation({
        mutationFn: () => clearStudyChat(uuid),
        onSuccess: () => { setConfirm(null); refresh(); },
        onError: (err) => toast.error(aiErrorMessage(err, "Couldn't clear the chat.")),
    });
    const remove = useMutation({
        mutationFn: () => deleteStudyDoc(uuid),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['study-docs'] });
            toast.success('Document deleted.');
            navigate('/student/practice/study');
        },
        onError: (err) => toast.error(aiErrorMessage(err, "Couldn't delete it.")),
    });

    if (isLoading) return <div className="skeleton h-96 rounded-2xl max-w-3xl mx-auto" />;
    if (isError || !doc) {
        return (
            <EmptyState icon={<FileText size={40} />} title="Document not found"
                description="It may have been deleted."
                action={{ label: 'Back to my documents', onClick: () => navigate('/student/practice/study') }} />
        );
    }

    const canAsk = doc.canAsk && chatLeft !== 0;
    const busy = !!stream || practice.isPending;
    const send = (text) => {
        const q = (text ?? question).trim();
        if (!q || busy || !doc.canAsk) return;
        if (chatLeft === 0) { toast.error("You've used today's questions. You can ask more tomorrow."); return; }
        askStreaming(q);
    };
    const topics = doc.topics ?? [];
    const suggestions = [
        topics[0] && `Explain ${topics[0].title} simply`,
        topics[1] && `Key points of ${topics[1].title}`,
        'What should I learn first?',
    ].filter(Boolean);
    const chip = 'inline-flex h-11 items-center gap-1.5 rounded-[10px] border border-[var(--color-border-muted)] bg-[var(--color-bg-card)] px-3.5 text-sm font-semibold hover:bg-[var(--color-bg-muted)] disabled:opacity-50 disabled:cursor-not-allowed';
    const chipTeal = 'inline-flex h-11 items-center gap-1.5 rounded-[10px] border border-[var(--color-primary)] bg-[var(--color-bg-card)] px-3.5 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-primary-light)] disabled:opacity-50 disabled:cursor-not-allowed';
    const until = doc.fileExpiresAt ? new Date(doc.fileExpiresAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : null;
    const chatLimit = statusRes?.data?.studyChatDailyLimit;

    return (
        <div className="flex flex-col gap-5">
            <header className="flex flex-col justify-center gap-1">
                <Link to="/student/practice/study" className="inline-flex min-h-[28px] items-center self-start font-medium no-underline">Back to your files</Link>
                <h1 className="break-words">{doc.title}</h1>
                <p className="text-[var(--color-text-secondary)]">Study from notes · answers start from your file</p>
            </header>

            <div className="flex w-full max-w-[880px] flex-col gap-5">
                <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 px-4 py-3`}>
                    <div className="flex min-w-0 flex-col">
                        <span className="truncate font-semibold">{doc.fileName}</span>
                        <span className={doc.canAsk ? 'text-[var(--color-text-secondary)]' : 'text-[var(--color-amber-text)]'}>
                            {doc.canAsk ? `${topics.length} topics${until ? ` · available until ${until}` : ''}` : 'The 2-day window has ended'}
                            {chatLeft != null && (chatLimit != null ? ` · ${Math.max(0, chatLimit - chatLeft)} of ${chatLimit} questions used today` : ` · ${chatLeft} questions left today`)}
                        </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outlinePrimary" onClick={() => practice.mutate(null)}
                            loading={practice.isPending && practisingTopic === ''} disabled={!doc.canAsk || busy}>Practise all</Button>
                        {messages.length > 0 && <Button variant="outline" onClick={() => setConfirm('clear')}>Clear chat</Button>}
                        <button type="button" className="qm-icon-btn rounded-lg p-2.5 text-[var(--color-text-secondary)]"
                            aria-label="Delete this file" title="Delete this file" onClick={() => setConfirm('delete')}><Trash2 size={16} /></button>
                    </div>
                </div>

            {/* ── Thread ── */}
            <div className="flex flex-col gap-5" aria-live="polite">
                <AiMessage label="AI overview">
                    <div className="flex items-center justify-between gap-3">
                        <h2 className="text-lg">Overview of your notes</h2>
                        <CopyButton text={[doc.summary, ...topics.map((t) => `- ${t.title}`)].join('\n')} />
                    </div>
                    <p>{doc.summary}</p>
                    {topics.length > 0 && (
                        <div className="flex flex-col">
                            <h3 className="pb-2 text-[15px]">Important topics</h3>
                            {topics.map((t, i) => (
                                <div key={i} className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-soft)] py-2">
                                    <span className="flex min-w-0 flex-[1_1_240px] flex-col">
                                        <span className="flex flex-wrap items-baseline gap-x-2.5">
                                            <span className="font-semibold">{t.title}</span>
                                            <Pages pages={t.pages} />
                                        </span>
                                        {t.why && <span className="text-sm text-[var(--color-text-secondary)]">{t.why}</span>}
                                    </span>
                                    <span className="flex gap-2">
                                        <button type="button" className={chip} disabled={!canAsk || busy} onClick={() => send(`Explain ${t.title}`)}>Explain</button>
                                        <button type="button" className={chipTeal} disabled={!doc.canAsk || busy} onClick={() => practice.mutate(t.title)}>
                                            {practice.isPending && practisingTopic === t.title && <Loader2 size={14} className="animate-spin" aria-hidden="true" />} Practise
                                        </button>
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                    {doc.keyTerms?.length > 0 && (
                        <div className="flex flex-col gap-2.5">
                            <h3 className="text-[15px]">Key terms</h3>
                            <div className="flex flex-wrap gap-2 text-sm">
                                {doc.keyTerms.map((k, i) => (
                                    <span key={i} title={k.meaning} className="rounded-lg bg-[var(--color-bg-subtle)] px-3 py-1.5 font-medium text-[var(--color-slate)]">{k.term}</span>
                                ))}
                            </div>
                            <details className="text-sm">
                                <summary className="cursor-pointer font-semibold text-[var(--color-primary)]">Show what each term means</summary>
                                <dl className="mt-2 flex flex-col gap-2">
                                    {doc.keyTerms.map((k, i) => (
                                        <div key={i}><dt className="font-semibold">{k.term}</dt><dd className="m-0 text-[var(--color-text-secondary)]">{k.meaning}</dd></div>
                                    ))}
                                </dl>
                            </details>
                        </div>
                    )}
                </AiMessage>

                {messages.map((m, i) => m.role === 'STUDENT' ? (
                    <StudentMessage key={m.id}>{m.content}</StudentMessage>
                ) : m.kind === 'DECLINE' ? (
                    <AiMessage key={m.id}>
                        <div className="flex items-start gap-2 text-[var(--color-text-secondary)]">
                            <ShieldAlert size={16} className="mt-1 shrink-0" aria-hidden="true" />
                            <RichText text={m.content} />
                        </div>
                    </AiMessage>
                ) : (
                    <AiMessage key={m.id}>
                        {m.inDocument === false && (
                            <div className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-[var(--color-warning-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--color-amber-text)]">
                                <AlertTriangle size={12} aria-hidden="true" /> Not covered in your notes
                            </div>
                        )}
                        <RichText text={m.content} lead onPick={i === messages.length - 1 && canAsk && !busy ? send : undefined} />
                        <PagesChip pages={m.pages} />
                        {m.stopped && <span className="text-xs italic text-[var(--color-text-secondary)]">Stopped. This answer wasn't saved.</span>}
                        {m.beyondNotes && <BeyondNotes text={m.beyondNotes} />}
                        {m.diagram && <DiagramFigure code={m.diagram} label={`Diagram: ${m.content.replace(/\*\*/g, '').slice(0, 80)}`} onRendered={stickToBottom} />}
                        {m.image?.url && <ImageFigure image={m.image} onLoad={stickToBottom} />}
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-soft)] pt-3.5">
                            <div className="flex flex-wrap gap-2">
                                {i === messages.length - 1 && canAsk && !busy && FOLLOW_UPS.map((f) => (
                                    <button key={f.label} type="button" className={chip} onClick={() => send(f.prompt)}>{f.label}</button>
                                ))}
                            </div>
                            {!m.stopped && <CopyButton text={[m.content, m.beyondNotes].filter(Boolean).join('\n\n')} />}
                        </div>
                    </AiMessage>
                ))}
                {stream && (
                    <>
                        <StudentMessage>{stream.question}</StudentMessage>
                        <StreamingAnswer text={stream.text} />
                    </>
                )}
                <div ref={endRef} />
            </div>

            {/* ── Composer, docked to the bottom ── */}
            <div className="sticky bottom-16 md:bottom-0 z-10 pb-3 pt-4 bg-gradient-to-t from-[var(--color-bg-page)] via-[var(--color-bg-page)] to-transparent">
                {messages.length === 0 && !stream && canAsk && (
                    <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
                        {suggestions.map((s) => (
                            <button key={s} type="button" className={`${chip} shrink-0 whitespace-nowrap`} disabled={busy} onClick={() => send(s)}>{s}</button>
                        ))}
                    </div>
                )}
                {!doc.canAsk ? (
                    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--color-amber-line)] bg-[var(--color-warning-soft)] px-4 py-3 text-[var(--color-amber-text)]" role="status">
                        <AlertTriangle size={18} className="shrink-0" aria-hidden="true" />
                        <p className="m-0 flex-1 min-w-[12rem] text-sm">
                            <span className="font-semibold">The 2-day window has ended.</span> Upload it again to keep asking and practising; your chat stays.
                        </p>
                        <Button variant="outline" loading={reupload.isPending}
                            onClick={() => fileRef.current?.click()}>Upload again</Button>
                        <input ref={fileRef} type="file" accept={ACCEPT} className="hidden"
                            onChange={(e) => { const f = e.target.files?.[0]; if (f) reupload.mutate(f); e.target.value = ''; }} />
                    </div>
                ) : (
                <form onSubmit={(e) => { e.preventDefault(); send(); }}
                    className="flex items-end gap-2 rounded-xl border border-[var(--color-border-muted)] bg-[var(--color-bg-card)] p-2 focus-within:border-[var(--color-primary)]">
                    <label htmlFor="study-q" className="sr-only">Your question</label>
                    <textarea id="study-q" ref={inputRef} rows={1} maxLength={2000} value={question}
                        disabled={!canAsk}
                        onChange={(e) => setQuestion(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                        placeholder={!doc.canAsk ? 'Upload the file again to ask questions' : chatLeft === 0 ? 'No questions left today' : 'Ask about your notes…'}
                        className="qm-bare-field flex-1 max-h-40 resize-none border-0 bg-transparent px-2 py-2.5 text-[15px] disabled:cursor-not-allowed"
                        style={{ fieldSizing: 'content' }} />
                    {stream ? (
                        <button type="button" onClick={stop} aria-label="Stop answer" title="Stop"
                            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-[10px] border border-[var(--color-border-muted)] bg-[var(--color-bg-card)] px-4 font-semibold">
                            <Square size={12} fill="currentColor" aria-hidden="true" /> Stop
                        </button>
                    ) : (
                        <button type="submit" disabled={!canAsk || busy || !question.trim()} aria-label="Send question"
                            className="inline-flex h-11 shrink-0 items-center rounded-[10px] bg-[var(--color-primary)] px-5 font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-40 disabled:cursor-not-allowed">
                            Ask
                        </button>
                    )}
                </form>
                )}
                <p className="m-0 mt-1.5 text-[13px] text-[var(--color-text-secondary)]">
                    {doc.canAsk && 'Answers start from your notes; anything extra is marked Beyond your notes. '}{AI_ACCURACY_NOTE}
                </p>
            </div>
            </div>

            <Modal isOpen={confirm === 'delete'} onClose={() => setConfirm(null)} title="Delete this document?" size="sm"
                footer={<>
                    <Button variant="ghost" onClick={() => setConfirm(null)}>Keep it</Button>
                    <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>Delete document</Button>
                </>}>
                <p className="text-sm text-[var(--color-text-secondary)]">The summary, topics and your chat will be deleted. Practice quizzes you made from it stay. This can't be undone.</p>
            </Modal>
            <Modal isOpen={confirm === 'clear'} onClose={() => setConfirm(null)} title="Clear this chat?" size="sm"
                footer={<>
                    <Button variant="ghost" onClick={() => setConfirm(null)}>Keep chat</Button>
                    <Button variant="danger" loading={clear.isPending} onClick={() => clear.mutate()}>Clear chat</Button>
                </>}>
                <p className="text-sm text-[var(--color-text-secondary)]">Your questions and answers for this document will be deleted. The summary and topics stay.</p>
            </Modal>
        </div>
    );
}
