/**
 * The title block at the top of a page. The layout lifts the first block of
 * every page onto the same line as the bell and profile (see .qm-content in
 * index.css), so this only sets the type.
 */
export default function PageHeader({ title, subtitle, children }) {
    return (
        <header className="flex flex-col justify-center gap-1">
            {children}
            <h1 className="text-[26px] break-words">{title}</h1>
            {subtitle && <p className="text-[var(--color-text-secondary)]">{subtitle}</p>}
        </header>
    );
}

/** Shared control looks from the design: 44px tall, 10px corners. */
export const FIELD = 'h-11 rounded-[10px] border border-[var(--color-border-muted)] bg-[var(--color-bg-card)] px-3.5 text-sm';
export const PILL_ON = 'h-11 px-4 rounded-[10px] border border-[var(--color-ink)] bg-[var(--color-ink)] text-white font-semibold';
export const PILL_OFF = 'h-11 px-4 rounded-[10px] border border-[var(--color-border-muted)] bg-[var(--color-bg-card)] font-medium hover:bg-[var(--color-bg-muted)]';
export const CARD = 'rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)]';
export const CHIP = 'rounded-lg px-2.5 py-1 text-xs font-semibold';
export const CHIP_TONE = {
    grey: 'bg-[var(--color-bg-subtle)] text-[var(--color-slate)]',
    mint: 'bg-[var(--color-primary-soft)] text-[var(--color-primary-hover)]',
    amber: 'bg-[var(--color-warning-soft)] text-[var(--color-amber-text)]',
    red: 'bg-[var(--color-danger-soft)] text-[var(--color-red-text)]',
};
