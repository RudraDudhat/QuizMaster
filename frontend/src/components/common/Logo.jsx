/**
 * Quiz Master Pro mark: a Q whose tail is a tick.
 * tone "teal" (default) for light surfaces, "dark" for an ink tile.
 */
export function LogoMark({ size = 32, tone = 'teal', className = '' }) {
    const tile = tone === 'dark' ? '#14202B' : '#0B6E63';
    const tick = tone === 'dark' ? '#3FBFAE' : '#FFFFFF';
    return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" className={`flex-none ${className}`}>
            <rect width="48" height="48" rx="12" fill={tile} />
            <circle cx="20.5" cy="24" r="11" fill="none" stroke="#FFFFFF" strokeWidth="5" />
            <path d="M28.5 32L39 17.5" fill="none" stroke={tile} strokeWidth="9.5" strokeLinecap="round" />
            <path d="M22 25.5l6.5 6.5L39 17.5" fill="none" stroke={tick} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}

/** Mark + wordmark. `onDark` switches the text to white for the admin menu. */
export default function Logo({ size = 32, onDark = false, className = '' }) {
    return (
        <span className={`inline-flex items-center gap-2.5 ${className}`}>
            <LogoMark size={size} />
            <span className="font-display font-semibold text-[17px] tracking-[-0.01em] whitespace-nowrap"
                style={{ color: onDark ? '#FFFFFF' : 'var(--color-text-primary)' }}>
                Quiz Master Pro
            </span>
        </span>
    );
}
