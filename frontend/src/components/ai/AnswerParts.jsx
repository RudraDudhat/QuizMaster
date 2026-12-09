import { useState } from 'react';
import { BookOpen, Lightbulb, Maximize2, ExternalLink, Copy, Check } from 'lucide-react';
import Modal from '../common/Modal';
import MermaidDiagram from './MermaidDiagram';

/*
 * Pieces of an AI study answer, built for reading: a clear first sentence,
 * real lists, bold key terms, tappable quiz options, and figures that can be
 * opened large.
 */

const OPTION = /^\s*\(?([a-dA-D])[).:]\s+(.+)$/;
const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*(\d{1,2})[.)]\s+(.*)$/;

/** **bold** and `code` inside a line. */
function Inline({ text }) {
    const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
    return parts.map((p, i) => {
        if (p.startsWith('**') && p.endsWith('**') && p.length > 4) {
            return <strong key={i} className="font-semibold text-[var(--color-text-primary)]">{p.slice(2, -2)}</strong>;
        }
        if (p.startsWith('`') && p.endsWith('`') && p.length > 2) {
            return <code key={i} className="rounded bg-[var(--color-bg-subtle)] px-1 py-0.5 font-mono text-[0.9em]">{p.slice(1, -1)}</code>;
        }
        return <span key={i}>{p.replace(/\*\*/g, '')}</span>;
    });
}

function toBlocks(text) {
    const blocks = [];
    let cur = null;
    let para = [];
    const flushPara = () => { if (para.length) { blocks.push({ type: 'p', text: para.join('\n') }); para = []; } };
    const flushList = () => { if (cur) { blocks.push(cur); cur = null; } };
    for (const line of String(text ?? '').split('\n')) {
        let m;
        if ((m = line.match(OPTION))) {
            flushPara();
            if (cur?.type !== 'options') { flushList(); cur = { type: 'options', items: [] }; }
            cur.items.push({ key: m[1].toLowerCase(), text: m[2].replace(/\*\*/g, '') }); // never hint the answer with bold
        } else if ((m = line.match(NUMBER))) {
            flushPara();
            if (cur?.type !== 'ol') { flushList(); cur = { type: 'ol', start: Number(m[1]), items: [] }; }
            cur.items.push(m[2]);
        } else if ((m = line.match(BULLET))) {
            flushPara();
            if (cur?.type !== 'ul') { flushList(); cur = { type: 'ul', items: [] }; }
            cur.items.push(m[1]);
        } else if (!line.trim()) {
            flushPara(); flushList();
        } else {
            flushList();
            para.push(line.trim());
        }
    }
    flushPara(); flushList();
    return blocks;
}

/**
 * Answer text. `lead` sets the first paragraph (the direct answer) a little
 * larger. With `onPick`, quiz options become buttons the student can tap.
 */
export function RichText({ text, lead = false, onPick }) {
    const blocks = toBlocks(text);
    return (
        <div className="space-y-3 max-w-[68ch]">
            {blocks.map((b, i) => {
                if (b.type === 'p') {
                    return (
                        <p key={i} className={`m-0 whitespace-pre-line ${lead && i === 0 ? 'text-[16px] font-medium text-[var(--color-text-primary)]' : ''}`}>
                            <Inline text={b.text} />
                        </p>
                    );
                }
                if (b.type === 'ul') {
                    return (
                        <ul key={i} className="m-0 space-y-1.5 pl-5 list-disc marker:text-[var(--color-primary)]">
                            {b.items.map((t, j) => <li key={j} className="pl-1"><Inline text={t} /></li>)}
                        </ul>
                    );
                }
                if (b.type === 'ol') {
                    return (
                        <ol key={i} start={b.start} className="m-0 space-y-2 pl-0" style={{ listStyle: 'none' }}>
                            {b.items.map((t, j) => (
                                <li key={j} className="flex gap-3">
                                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--color-primary-light)] text-xs font-bold text-[var(--color-primary)]" aria-hidden="true">
                                        {b.start + j}
                                    </span>
                                    <span className="pt-0.5"><Inline text={t} /></span>
                                </li>
                            ))}
                        </ol>
                    );
                }
                // quiz options
                return (
                    <div key={i} className="grid gap-2 sm:grid-cols-2" role={onPick ? 'group' : undefined} aria-label={onPick ? 'Choose an answer' : undefined}>
                        {b.items.map((o) => {
                            const body = (
                                <>
                                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-[var(--color-border)] text-xs font-bold uppercase">{o.key}</span>
                                    <span className="min-w-0 text-left"><Inline text={o.text} /></span>
                                </>
                            );
                            return onPick ? (
                                <button key={o.key} type="button" onClick={() => onPick(`${o.key}) ${o.text.replace(/\*\*/g, '')}`)}
                                    className="qm-icon-btn flex items-center gap-3 rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2.5 text-sm hover:bg-[var(--color-primary-light)]">
                                    {body}
                                </button>
                            ) : (
                                <div key={o.key} className="flex items-center gap-3 rounded-xl border-2 border-[var(--color-border-soft)] bg-[var(--color-bg-card)] px-3 py-2.5 text-sm">{body}</div>
                            );
                        })}
                    </div>
                );
            })}
        </div>
    );
}

/** [1,2,3,5] -> "1–3, 5" */
export function pageRanges(pages) {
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

export function PagesChip({ pages, label = 'From your notes' }) {
    if (!pages?.length) return null;
    return (
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-secondary)]">
            <BookOpen size={12} aria-hidden="true" />
            {label}, {pages.length === 1 ? 'page' : 'pages'} {pageRanges(pages)}
        </span>
    );
}

export function BeyondNotes({ text, children }) {
    return (
        <aside className="rounded-xl border-l-4 border-[var(--color-primary)] bg-[var(--color-primary-light)] px-4 py-3">
            <p className="m-0 mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary)]">
                <Lightbulb size={13} aria-hidden="true" /> Beyond your notes
            </p>
            <RichText text={text} />
            {children}
        </aside>
    );
}

/** A diagram with an "Enlarge" view for small screens and big flows. */
export function DiagramFigure({ code, label, onRendered }) {
    const [open, setOpen] = useState(false);
    return (
        <div>
            <MermaidDiagram code={code} label={label} onRendered={onRendered} footer={(
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs text-[var(--color-text-secondary)]">
                    <span>Diagram</span>
                    <button type="button" onClick={() => setOpen(true)}
                        className="qm-link inline-flex items-center gap-1 font-semibold text-[var(--color-primary)]">
                        <Maximize2 size={12} aria-hidden="true" /> Enlarge
                    </button>
                </div>
            )} />
            <Modal isOpen={open} onClose={() => setOpen(false)} title="Diagram" size="xl">
                {open && <MermaidDiagram code={code} label={label} />}
            </Modal>
        </div>
    );
}

/** A real picture: placeholder while loading, tap to see it large, credit underneath. */
export function ImageFigure({ image, onLoad }) {
    const [loaded, setLoaded] = useState(false);
    const [broken, setBroken] = useState(false);
    const [open, setOpen] = useState(false);
    if (broken || !image?.url) return null;
    const credit = [image.credit, image.license].filter(Boolean).join(', ');
    const caption = (
        <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3 py-2 text-xs text-[var(--color-text-secondary)]">
            <span className="min-w-0">
                <span className="font-semibold text-[var(--color-text-primary)]">{image.title}</span>
                {credit && <span>. {credit}</span>}
            </span>
            {image.pageUrl && (
                <a href={image.pageUrl} target="_blank" rel="noopener noreferrer"
                    className="qm-link inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--color-primary)]">
                    Wikimedia Commons <ExternalLink size={11} aria-hidden="true" />
                </a>
            )}
        </figcaption>
    );
    return (
        <>
            <figure className="m-0 max-w-md overflow-hidden rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)]">
                <button type="button" onClick={() => setOpen(true)} aria-label={`Enlarge picture: ${image.title}`}
                    className="relative block w-full cursor-zoom-in bg-white">
                    {!loaded && <div className="skeleton aspect-[4/3] w-full" aria-hidden="true" />}
                    <img src={image.url} alt={image.title || 'Illustration'} loading="lazy" referrerPolicy="no-referrer"
                        onLoad={() => { setLoaded(true); onLoad?.(); }} onError={() => setBroken(true)}
                        className={`block max-h-72 w-full object-contain transition-opacity duration-300 ${loaded ? 'opacity-100' : 'absolute inset-0 opacity-0'}`} />
                </button>
                <div className="border-t-2 border-[var(--color-border)]">{caption}</div>
            </figure>
            <Modal isOpen={open} onClose={() => setOpen(false)} title={image.title || 'Picture'} size="xl">
                <figure className="m-0">
                    <img src={image.url} alt={image.title || 'Illustration'} referrerPolicy="no-referrer"
                        className="mx-auto block max-h-[70vh] w-auto max-w-full rounded-lg bg-white object-contain" />
                    {caption}
                </figure>
            </Modal>
        </>
    );
}

export function CopyButton({ text }) {
    const [done, setDone] = useState(false);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(String(text).replace(/\*\*/g, ''));
            setDone(true);
            setTimeout(() => setDone(false), 1500);
        } catch { /* clipboard blocked */ }
    };
    return (
        <button type="button" onClick={copy} aria-label={done ? 'Copied' : 'Copy answer'} title={done ? 'Copied' : 'Copy'}
            className="qm-icon-btn rounded-lg p-1.5 text-[var(--color-text-secondary)]">
            {done ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        </button>
    );
}
