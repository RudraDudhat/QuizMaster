import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/**
 * Round "back to top" button. It appears only after the page has been
 * scrolled a fair way, so short pages never show it.
 */
export default function BackToTop({ bottomClass = 'bottom-6' }) {
    const [show, setShow] = useState(false);

    useEffect(() => {
        const onScroll = () => {
            setShow(window.scrollY > 240);
        };
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    const toTop = () => {
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
        // Put keyboard focus back at the start of the page content.
        document.getElementById('main-content')?.focus({ preventScroll: true });
    };

    return (
        <button type="button" onClick={toTop} aria-label="Back to top" title="Back to top" tabIndex={show ? 0 : -1} aria-hidden={!show}
            className={`fixed right-5 md:right-8 ${bottomClass} z-40 grid h-12 w-12 place-items-center rounded-full bg-[var(--color-ink)] text-white shadow-[0_8px_24px_-8px_rgba(20,32,43,0.45)] transition-[opacity,transform] duration-200 hover:bg-[#2A3B4B] ${show ? 'opacity-100 translate-y-0' : 'pointer-events-none opacity-0 translate-y-2'}`}>
            <ArrowUp size={20} aria-hidden="true" />
        </button>
    );
}
