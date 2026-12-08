// eslint-disable-next-line no-unused-vars -- `motion` is used as <motion.div> in JSX
import { motion } from 'framer-motion';

const paddingClasses = {
    none: 'p-0',
    sm: 'p-4',
    md: 'p-6',
    lg: 'p-8',
};

// One elevation for every card (see "Box standard" in index.css). The
// md / lg values are kept so existing callers keep working.
const shadowClasses = {
    none: 'shadow-none',
    sm: '',
    md: '',
    lg: '',
};

/**
 * Brutalist card surface.
 *
 * - `hover` shows a subtle lift on hover (presentational only)
 * - `onClick` makes the card interactive — adds keyboard support
 *   (Enter / Space) and exposes role="button"
 * - `as="article"` (etc.) escapes the default div for semantic regions
 */
export default function Card({
    children,
    padding = 'md',
    shadow = 'sm',
    hover = false,
    onClick,
    ariaLabel,
    className = '',
}) {
    const interactive = typeof onClick === 'function';
    // Only a card that does something on click lifts on hover. A lifting
    // card that cannot be clicked tells the user something false.
    // (`hover` is kept in the signature for older callers but no longer used.)
    void hover;
    const Component = interactive ? motion.div : 'div';
    const motionProps =
        interactive
            ? {
                whileHover: { y: -3 },
                transition: { duration: 0.15 },
            }
            : {};

    const interactiveProps = interactive
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': ariaLabel,
            onClick,
            onKeyDown: (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onClick(e);
                }
            },
        }
        : {};

    return (
        <Component
            className={`
                box-card bg-[var(--color-bg-card)]
                ${paddingClasses[padding]}
                ${shadowClasses[shadow]}
                ${interactive ? 'cursor-pointer qm-tile' : ''}
                ${className}
            `}
            {...motionProps}
            {...interactiveProps}
        >
            {children}
        </Component>
    );
}
