import { Sparkles, Loader2 } from 'lucide-react';

/**
 * Shared look for AI features: one small "✦ AI" marker and one button
 * style, so people learn to recognise AI-made content everywhere.
 */
export function AiTag({ children = 'AI' }) {
    return (
        <span className="inline-flex items-center gap-1 rounded-full border-2 border-[var(--color-border)] bg-[var(--color-primary-light)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
            <Sparkles size={11} aria-hidden="true" /> {children}
        </span>
    );
}

/** Small inline action ("Write with AI", "Explain with AI"). */
export function AiButton({ onClick, loading, disabled, children, className = '', type = 'button' }) {
    return (
        <button
            type={type}
            onClick={onClick}
            disabled={disabled || loading}
            className={`qm-icon-btn inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-1 text-xs font-bold text-[var(--color-primary)] hover:bg-[var(--color-primary-light)] disabled:opacity-60 disabled:cursor-not-allowed ${className}`}
        >
            {loading ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Sparkles size={13} aria-hidden="true" />}
            {children}
        </button>
    );
}

/** A box holding AI output, labelled so it's never mistaken for the teacher's words. */
export function AiPanel({ title, children, footer }) {
    return (
        <div className="rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-primary-light)] p-4" role="status">
            <div className="mb-2 flex items-center gap-2">
                <AiTag />
                {title && <span className="text-sm font-bold text-[var(--color-text-primary)]">{title}</span>}
            </div>
            <div className="text-sm leading-relaxed text-[var(--color-text-primary)]">{children}</div>
            {footer && <div className="mt-3 text-xs text-[var(--color-text-secondary)]">{footer}</div>}
        </div>
    );
}

export const AI_ACCURACY_NOTE = 'AI can make mistakes. Check important answers.';
