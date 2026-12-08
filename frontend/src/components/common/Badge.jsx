const variantClasses = {
    primary: 'bg-[var(--color-primary-light)] text-[var(--color-primary)] border-[var(--color-primary-soft)]',
    success: 'bg-[var(--color-success-soft)] text-[var(--color-success)] border-[var(--color-success-soft)]',
    warning: 'bg-[var(--color-warning-soft)] text-[var(--color-warning)] border-[var(--color-warning-soft)]',
    danger: 'bg-[var(--color-danger-soft)] text-[var(--color-danger)] border-[var(--color-danger-soft)]',
    info: 'bg-[var(--color-info-soft)] text-[var(--color-info)] border-[var(--color-info-soft)]',
    default: 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] border-[var(--color-border-subtle)]',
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
    sm: 'text-xs px-2 py-0.5',
    md: 'text-xs px-2.5 py-1',
};

export default function Badge({ children, variant = 'default', size = 'md', dot = false }) {
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full border font-medium leading-none whitespace-nowrap ${variantClasses[variant]} ${sizeClasses[size]}`}
        >
            {dot && <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${dotColors[variant]}`} />}
            {children}
        </span>
    );
}
