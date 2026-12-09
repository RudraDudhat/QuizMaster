import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ChevronRight, ChevronDown, Send, Dumbbell, MessageCircle, Trash2, Upload, Loader2, AlertTriangle, FileText, Eraser, Sparkles, ShieldAlert, Square } from 'lucide-react';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import EmptyState from '../../../components/common/EmptyState';
import { AI_ACCURACY_NOTE } from '../../../components/ai/AiBits';
import MermaidDiagram from '../../../components/ai/MermaidDiagram';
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
    const clean = (arr) => arr.join('\n').replace(/\*\*(.+?)\*\*/g, '$1').trim();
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
                    <AnswerText text={r.answer} />
                </div>
            </AiMessage>
        );
    }
    return (
        <AiMessage>
            {r.notInNotes && (
                <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--color-warning-soft)] px-2 py-0.5 text-xs font-semibold">
                    <AlertTriangle size={12} aria-hidden="true" /> Not covered in your notes
                </div>
            )}
            {r.answer && <div><AnswerText text={r.answer} />{!r.beyond && !r.diagram && caret}</div>}
            {r.pages.length > 0 && <Pages pages={r.pages} />}
            {r.beyond && (
                <div className="border-l-4 border-[var(--color-primary)] pl-3">
                    <p className="m-0 mb-1 text-xs font-bold text-[var(--color-primary)]">Beyond your notes</p>
                    <AnswerText text={r.beyond} />{!r.diagram && caret}
                </div>
            )}
            {r.diagram && (
                <div className="flex items-center gap-2 rounded-xl border-2 border-dashed border-[var(--color-border)] px-4 py-6 text-sm text-[var(--color-text-secondary)]">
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

/** A real picture from Wikimedia Commons, with its credit. Hidden if it fails to load. */
/** Keep the newest message in view when a picture or diagram finishes loading below it. */
function stickToBottom() {
    const el = document.documentElement;
    if (el.scrollHeight - (window.scrollY + window.innerHeight) < 600) window.scrollTo({ top: el.scrollHeight });
}

function StudyImage({ image }) {
    const [broken, setBroken] = useState(false);
    if (broken) return null;
    return (
        <figure className="m-0 overflow-hidden rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)]">
            <img src={image.url} alt={image.title || 'Illustration'} loading="lazy" referrerPolicy="no-referrer"
                onError={() => setBroken(true)} onLoad={stickToBottom}
                className="block max-h-80 w-full object-contain bg-white" />
            <figcaption className="border-t-2 border-[var(--color-border)] px-3 py-2 text-xs text-[var(--color-text-secondary)]">
                {image.title}
                {(image.credit || image.license) && <> ({[image.credit, image.license].filter(Boolean).join(', ')})</>}
                {image.pageUrl && <>, <a href={image.pageUrl} target="_blank" rel="noopener noreferrer" className="qm-link font-semibold text-[var(--color-primary)]">Wikimedia Commons</a></>}
            </figcaption>
        </figure>
    );
}

function AiMessage({ children }) {
    return (
        <div className="flex items-start gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-[var(--color-border)] bg-[var(--color-primary-light)] text-[var(--color-primary)]" aria-hidden="true">
                <Sparkles size={15} />
            </span>
            <div className="min-w-0 flex-1 pt-1 flex flex-col gap-3 text-[15px] leading-relaxed text-[var(--color-text-primary)] break-words">
                <span className="sr-only">AI:</span>
                {children}
            </div>
        </div>
    );
}

function StudentMessage({ children }) {
    return (
        <div className="flex justify-end">
            <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[var(--color-primary)] px-4 py-2.5 text-[15px] text-[var(--color-text-inverse)] whitespace-pre-line break-words">
                <span className="sr-only">You:</span>{children}
            </div>
        </div>
    );
}

/** AI text: blank lines split paragraphs; runs of "- " lines become lists. */
function AnswerText({ text }) {
    const blocks = [];
    let list = null;
    let para = [];
    const flushPara = () => { if (para.length) { blocks.push({ type: 'p', text: para.join('\n') }); para = []; } };
    const flushList = () => { if (list) { blocks.push({ type: 'ul', items: list }); list = null; } };
    for (const line of String(text ?? '').split('\n')) {
        const item = line.match(/^\s*[-*•]\s+(.*)$/);
        if (item) { flushPara(); (list ??= []).push(item[1]); }
        else if (!line.trim()) { flushPara(); flushList(); }
        else { flushList(); para.push(line); }
    }
    flushPara(); flushList();
    return (
        <div className="space-y-2">
            {blocks.map((b, i) => b.type === 'ul'
                ? <ul key={i} className="m-0 list-disc pl-5 space-y-1">{b.items.map((t, j) => <li key={j}>{t}</li>)}</ul>
                : <p key={i} className="m-0 whitespace-pre-line">{b.text}</p>)}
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
    const chip = 'qm-icon-btn inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-1 text-xs font-bold text-[var(--color-text-primary)] disabled:opacity-50 disabled:cursor-not-allowed';

    return (
        <div className="max-w-3xl mx-auto">
            {/* ── Header ── */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-[var(--color-text-secondary)] min-w-0">
                <Link to="/student/practice" className="qm-link font-semibold text-[var(--color-primary)] shrink-0">Practice</Link>
                <ChevronRight size={14} aria-hidden="true" className="shrink-0" />
                <Link to="/student/practice/study" className="qm-link font-semibold text-[var(--color-primary)] shrink-0">Study from notes</Link>
            </nav>
            <div className="mt-3 flex items-start justify-between gap-3 pb-4 border-b-2 border-[var(--color-border)]">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--color-text-primary)] break-words">{doc.title}</h1>
                    <p className="m-0 mt-0.5 text-sm text-[var(--color-text-secondary)] truncate">
                        {doc.fileName} <span aria-hidden="true">·</span> <span className={doc.canAsk ? '' : 'font-semibold text-[var(--color-danger)]'}>{chatWindowLabel(doc)}</span>
                    </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" variant="outline" icon={<Dumbbell size={15} />} onClick={() => practice.mutate(null)}
                        loading={practice.isPending && practisingTopic === ''} disabled={!doc.canAsk || busy}>
                        <span className="hidden sm:inline">Practise all</span><span className="sm:hidden">Practise</span>
                    </Button>
                    {messages.length > 0 && (
                        <button type="button" className="qm-icon-btn rounded-full p-2 border-2 border-[var(--color-border)] bg-[var(--color-bg-card)]"
                            aria-label="Clear chat" title="Clear chat" onClick={() => setConfirm('clear')}>
                            <Eraser size={15} />
                        </button>
                    )}
                    <button type="button" className="qm-icon-btn rounded-full p-2 border-2 border-[var(--color-border)] bg-[var(--color-bg-card)]"
                        aria-label="Delete document" title="Delete document" onClick={() => setConfirm('delete')}>
                        <Trash2 size={15} />
                    </button>
                </div>
            </div>

            {/* ── Thread ── */}
            <div className="py-6 space-y-6" aria-live="polite">
                {/* The overview is the AI's opening message */}
                <AiMessage>
                    <p className="m-0">I've read <span className="font-semibold">{doc.fileName}</span>. Here's what it covers.</p>
                    <p className="m-0">{doc.summary}</p>
                    {topics.length > 0 && (
                        <>
                            <p className="m-0 font-semibold">The most important topics, in order:</p>
                            <ol className="m-0 pl-5 space-y-3 list-decimal marker:font-bold marker:text-[var(--color-text-secondary)]">
                                {topics.map((t, i) => (
                                    <li key={i} className="pl-1">
                                        <span className="font-semibold">{t.title}</span>
                                        {t.why && <span className="text-[var(--color-text-secondary)]"> {t.why}</span>}
                                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                            <button type="button" className={chip} disabled={!canAsk || busy} onClick={() => send(`Explain ${t.title}`)}>
                                                <MessageCircle size={12} aria-hidden="true" /> Explain
                                            </button>
                                            <button type="button" className={chip} disabled={!doc.canAsk || busy} onClick={() => practice.mutate(t.title)}>
                                                {practice.isPending && practisingTopic === t.title
                                                    ? <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                                                    : <Dumbbell size={12} aria-hidden="true" />} Practise
                                            </button>
                                            <Pages pages={t.pages} />
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        </>
                    )}
                    {doc.keyTerms?.length > 0 && (
                        <details className="group rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)]">
                            <summary className="cursor-pointer list-none px-4 py-2.5 font-semibold flex items-center justify-between gap-2">
                                Key terms ({doc.keyTerms.length})
                                <ChevronDown size={16} className="transition-transform group-open:rotate-180" aria-hidden="true" />
                            </summary>
                            <dl className="m-0 px-4 pb-3 space-y-2">
                                {doc.keyTerms.map((k, i) => (
                                    <div key={i}>
                                        <dt className="font-semibold">{k.term}</dt>
                                        <dd className="m-0 text-[var(--color-text-secondary)]">{k.meaning}</dd>
                                    </div>
                                ))}
                            </dl>
                        </details>
                    )}
                    <p className="m-0">Ask me anything about it, or pick a topic above.</p>
                </AiMessage>

                {messages.map((m, i) => m.role === 'STUDENT' ? (
                    <StudentMessage key={m.id}>{m.content}</StudentMessage>
                ) : m.kind === 'DECLINE' ? (
                    <AiMessage key={m.id}>
                        <div className="flex items-start gap-2 text-[var(--color-text-secondary)]">
                            <ShieldAlert size={16} className="mt-1 shrink-0" aria-hidden="true" />
                            <AnswerText text={m.content} />
                        </div>
                    </AiMessage>
                ) : (
                    <AiMessage key={m.id}>
                        {m.inDocument === false && (
                            <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--color-warning-soft)] px-2 py-0.5 text-xs font-semibold">
                                <AlertTriangle size={12} aria-hidden="true" /> Not covered in your notes
                            </div>
                        )}
                        <AnswerText text={m.content} />
                        {m.pages?.length > 0 && <Pages pages={m.pages} />}
                        {m.stopped && <span className="text-xs italic text-[var(--color-text-secondary)]">Stopped. This answer wasn't saved.</span>}
                        {m.beyondNotes && (
                            <div className="border-l-4 border-[var(--color-primary)] pl-3">
                                <p className="m-0 mb-1 text-xs font-bold text-[var(--color-primary)]">Beyond your notes</p>
                                <AnswerText text={m.beyondNotes} />
                            </div>
                        )}
                        {m.diagram && <MermaidDiagram code={m.diagram} label={`Diagram for: ${m.content.slice(0, 80)}`} onRendered={stickToBottom} />}
                        {m.image?.url && <StudyImage image={m.image} />}
                        {i === messages.length - 1 && canAsk && !busy && (
                            <div className="flex flex-wrap gap-2 pt-1">
                                {FOLLOW_UPS.map((f) => (
                                    <button key={f.label} type="button" className={chip} onClick={() => send(f.prompt)}>{f.label}</button>
                                ))}
                            </div>
                        )}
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
            <div className="sticky bottom-16 md:bottom-0 z-10 -mx-2 px-2 pb-3 pt-6 bg-gradient-to-t from-[var(--color-bg-page)] via-[var(--color-bg-page)] to-transparent">
                {messages.length === 0 && !stream && canAsk && (
                    <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
                        {suggestions.map((s) => (
                            <button key={s} type="button" className={`${chip} shrink-0 whitespace-nowrap py-1.5`} disabled={busy} onClick={() => send(s)}>{s}</button>
                        ))}
                    </div>
                )}
                {!doc.canAsk ? (
                    <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-warning-soft)] px-4 py-3 shadow-[3px_3px_0_var(--color-border)]" role="status">
                        <AlertTriangle size={18} className="shrink-0" aria-hidden="true" />
                        <p className="m-0 flex-1 min-w-[12rem] text-sm">
                            <span className="font-semibold">The file has expired.</span> Files are kept for 2 days. Upload it again to keep asking and practising; your chat stays.
                        </p>
                        <Button size="sm" variant="outline" icon={<Upload size={14} />} loading={reupload.isPending}
                            onClick={() => fileRef.current?.click()}>Upload again</Button>
                        <input ref={fileRef} type="file" accept={ACCEPT} className="hidden"
                            onChange={(e) => { const f = e.target.files?.[0]; if (f) reupload.mutate(f); e.target.value = ''; }} />
                    </div>
                ) : (
                <form onSubmit={(e) => { e.preventDefault(); send(); }}
                    className="flex items-end gap-2 rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] p-2 shadow-[3px_3px_0_var(--color-border)] focus-within:border-[var(--color-primary)]">
                    <label htmlFor="study-q" className="sr-only">Your question</label>
                    <textarea id="study-q" ref={inputRef} rows={1} maxLength={2000} value={question}
                        disabled={!canAsk}
                        onChange={(e) => setQuestion(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                        placeholder={!doc.canAsk ? 'Upload the file again to ask questions' : chatLeft === 0 ? 'No questions left today' : 'Ask about your notes…'}
                        className="qm-bare-field flex-1 max-h-40 resize-none border-0 bg-transparent px-2 py-2 text-sm disabled:cursor-not-allowed"
                        style={{ fieldSizing: 'content' }} />
                    {stream ? (
                        <button type="button" onClick={stop} aria-label="Stop answer" title="Stop"
                            className="qm-icon-btn grid place-items-center h-10 w-10 shrink-0 rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] text-[var(--color-text-primary)]">
                            <Square size={14} fill="currentColor" aria-hidden="true" />
                        </button>
                    ) : (
                        <button type="submit" disabled={!canAsk || busy || !question.trim()} aria-label="Send question"
                            className="qm-icon-btn grid place-items-center h-10 w-10 shrink-0 rounded-xl bg-[var(--color-primary)] text-[var(--color-text-inverse)] disabled:opacity-40 disabled:cursor-not-allowed">
                            <Send size={18} aria-hidden="true" />
                        </button>
                    )}
                </form>
                )}
                <p className="m-0 mt-1.5 text-center text-xs text-[var(--color-text-secondary)]">
                    {doc.canAsk && 'Answers start from your notes; anything extra is marked Beyond your notes. '}{AI_ACCURACY_NOTE}
                    {chatLeft != null && doc.canAsk && <> {chatLeft} question{chatLeft === 1 ? '' : 's'} left today.</>}
                </p>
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
