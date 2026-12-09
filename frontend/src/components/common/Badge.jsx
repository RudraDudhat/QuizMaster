const variantClasses = {
    primary: 'bg-[var(--color-primary-soft)] text-[var(--color-primary-hover)] border-transparent',
    success: 'bg-[var(--color-primary-soft)] text-[var(--color-primary-hover)] border-transparent',
    warning: 'bg-[var(--color-warning-soft)] text-[var(--color-amber-text)] border-transparent',
    danger: 'bg-[var(--color-danger-soft)] text-[var(--color-red-text)] border-transparent',
    info: 'bg-[var(--color-bg-subtle)] text-[var(--color-slate)] border-transparent',
    default: 'bg-[var(--color-bg-subtle)] text-[var(--color-slate)] border-transparent',
};

const dotColors = {
    primary: 'bg-[var(--color-primary)]',
    success: 'bg-[var(--color-success)]',
    warning: 'bg-[var(--color-warning)]',
    danger: 'bg-[var(--color-danger)]',
    info: 'bg-[var(--color-info)]',
    default: 'bg-[var(--color-text-muted)]',
};

const sizeClasses = {
    sm: 'text-xs px-2 py-1',
    md: 'text-xs px-2.5 py-1.5',
};

const ACRONYMS = new Set(['AI', 'MCQ', 'PDF', 'XP', 'ID', 'URL', 'CSV', 'API', 'OK']);
/** "IN_PROGRESS" -> "In progress"; leaves normal text and acronyms alone. */
function humanize(v) {
    if (typeof v !== 'string' || !/^[A-Z0-9_ ]{2,}$/.test(v) || ACRONYMS.has(v)) return v;
    const t = v.replace(/_/g, ' ').toLowerCase();
    return t.charAt(0).toUpperCase() + t.slice(1);
}

export default function Badge({ children, variant = 'default', size = 'md', dot = false }) {
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold leading-none whitespace-nowrap ${variantClasses[variant]} ${sizeClasses[size]}`}
        >
            {dot && <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${dotColors[variant]}`} />}
            {humanize(children)}
        </span>
    );
}
