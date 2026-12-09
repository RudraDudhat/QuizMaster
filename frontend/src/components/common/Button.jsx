import Spinner from './Spinner';

const variantClasses = {
    primary:
        'bg-[var(--color-primary)] text-[var(--color-text-inverse)] border border-transparent hover:bg-[var(--color-primary-hover)]',
    secondary:
        'bg-[var(--color-bg-card)] text-[var(--color-text-primary)] border border-[var(--color-border-muted)] hover:bg-[var(--color-bg-muted)]',
    danger:
        'bg-[var(--color-danger)] text-[var(--color-text-inverse)] border border-transparent hover:brightness-95',
    ghost:
        'bg-transparent text-[var(--color-text-primary)] border border-transparent hover:bg-[var(--color-bg-subtle)]',
    outlinePrimary:
        'bg-[var(--color-bg-card)] text-[var(--color-primary)] border border-[var(--color-primary)] hover:bg-[var(--color-primary-light)]',
    dark:
        'bg-[var(--color-ink)] text-white border border-transparent hover:bg-[#2A3B4B]',
    outline:
        'bg-[var(--color-bg-card)] text-[var(--color-text-primary)] border border-[var(--color-border-muted)] hover:bg-[var(--color-bg-muted)]',
};

const sizeClasses = {
    sm: 'text-[13px] px-3.5 h-9 gap-1.5',
    md: 'text-sm px-5 h-11 gap-2',
    lg: 'text-base px-6 py-2.5 h-12 gap-2.5',
};

export default function Button({
    children,
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    fullWidth = false,
    onClick,
    type = 'button',
    icon,
    className = '',
    ...rest
}) {
    const isDisabled = disabled || loading;

    return (
        <button
            type={type}
            onClick={onClick}
            disabled={isDisabled}
            aria-busy={loading || undefined}
            className={`
        inline-flex items-center justify-center font-semibold rounded-[10px]
        transition-all duration-150 cursor-pointer select-none
        ${variantClasses[variant]}
        ${sizeClasses[size]}
        ${fullWidth ? 'w-full' : ''}
        ${isDisabled ? 'opacity-50 !cursor-not-allowed pointer-events-none' : ''}
        ${className}
      `}
            {...rest}
        >
            {loading ? (
                <Spinner size="sm" />
            ) : icon ? (
                <span className="flex-shrink-0" aria-hidden="true">{icon}</span>
            ) : null}
            {children}
        </button>
    );
}
