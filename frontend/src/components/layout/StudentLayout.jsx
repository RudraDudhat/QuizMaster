import { useEffect } from 'react';
import { useNavigate, useLocation, NavLink } from 'react-router-dom';
import { Home, ClipboardList, Sparkles, Clock, User } from 'lucide-react';
import Logo, { LogoMark } from '../common/Logo';
import BackToTop from '../common/BackToTop';
import UserMenu from './UserMenu';

// Main destinations. `match` decides which item is highlighted, so a quiz's
// detail page keeps "Quizzes" lit and a result page keeps "History" lit.
const NAV = [
    { to: '/student/dashboard', label: 'Home', short: 'Home', icon: Home, match: (p) => p === '/student/dashboard' },
    { to: '/student/quizzes', label: 'Quizzes', short: 'Quizzes', icon: ClipboardList, match: (p) => p.startsWith('/student/quizzes') },
    { to: '/student/practice', label: 'Practice (AI)', short: 'Practice', icon: Sparkles, match: (p) => p.startsWith('/student/practice') },
    { to: '/student/history', label: 'History', short: 'History', icon: Clock, match: (p) => p.startsWith('/student/history') || p.startsWith('/student/results') },
    { to: '/student/profile', label: 'Profile', short: 'Profile', icon: User, match: (p) => p.startsWith('/student/profile') },
];

export default function StudentLayout({ children }) {
    const navigate = useNavigate();
    const location = useLocation();
    // A new page starts at the top, not at the previous page's scroll position.
    useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

    return (
        <div className="min-h-screen bg-[var(--color-bg-page)] md:pl-[76px] xl:pl-[232px]">
            <a href="#main-content"
                className="sr-only-not-focusable focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:px-4 focus:py-2 focus:bg-[var(--color-primary)] focus:text-[var(--color-text-inverse)] focus:rounded-[10px] focus:font-semibold">
                Skip to main content
            </a>

            {/* Side menu (tablet and up) */}
            <aside className="hidden md:flex fixed inset-y-0 left-0 z-40 w-[76px] xl:w-[232px] flex-col bg-[var(--color-bg-card)] border-r border-[var(--color-border)] px-3 xl:px-3.5 py-5">
                <NavLink to="/student/dashboard" aria-label="Quiz Master Pro, go to home" className="px-2 pb-5 pt-1">
                    <span className="xl:hidden"><LogoMark size={36} /></span>
                    <span className="hidden xl:inline-flex"><Logo /></span>
                </NavLink>
                <nav aria-label="Main" className="flex flex-col gap-1">
                    {NAV.map(({ to, label, icon: Icon, match }) => {
                        const active = match(location.pathname);
                        return (
                            <NavLink key={to} to={to} aria-current={active ? 'page' : undefined} title={label}
                                className={`flex items-center justify-center xl:justify-start gap-3 min-h-[44px] px-3 rounded-[10px] text-[15px] transition-colors ${active
                                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-semibold hover:!text-[var(--color-primary)]'
                                    : 'text-[var(--color-text-primary)] font-medium hover:bg-[var(--color-bg-subtle)]'}`}>
                                <Icon size={20} strokeWidth={1.8} aria-hidden="true" className="flex-none" />
                                <span className="sr-only xl:not-sr-only">{label}</span>
                            </NavLink>
                        );
                    })}
                </nav>
            </aside>

            <main id="main-content" tabIndex={-1} className="outline-none pb-20 md:pb-0">
                <div className="pointer-events-none relative z-30 flex items-center justify-between [&>*]:pointer-events-auto md:justify-end gap-4 px-4 sm:px-6 md:px-9 pt-4 md:pt-5">
                    <button type="button" onClick={() => navigate('/student/dashboard')} aria-label="Quiz Master Pro, go to home" className="md:hidden">
                        <LogoMark size={36} />
                    </button>
                    <UserMenu profilePath="/student/profile" roleLabel="Student" />
                </div>
                <div className="qm-content px-4 sm:px-6 md:px-9 pt-3 md:pt-5 pb-4" key={location.pathname}>
                    {children}
                </div>
            </main>
            {/* The study chat has its own question box pinned to the bottom, so it skips this button. */}
            {!/^\/student\/practice\/study\/[^/]+$/.test(location.pathname) && <BackToTop bottomClass="bottom-20 md:bottom-8" />}

            {/* Phone navigation: a tab bar within thumb reach */}
            <nav aria-label="Main"
                className="md:hidden fixed bottom-0 left-0 right-0 z-50 h-16 bg-[var(--color-bg-card)] border-t border-[var(--color-border)] grid grid-cols-5">
                {NAV.map(({ to, short, icon: Icon, match }) => {
                    const active = match(location.pathname);
                    return (
                        <button key={to} type="button" onClick={() => navigate(to)} aria-current={active ? 'page' : undefined}
                            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-secondary)]'}`}>
                            <span className={`flex items-center justify-center w-12 h-7 rounded-[10px] ${active ? 'bg-[var(--color-primary-soft)]' : ''}`}>
                                <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                            </span>
                            {short}
                        </button>
                    );
                })}
            </nav>
        </div>
    );
}
