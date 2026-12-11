import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
    Menu, X, LayoutDashboard, ClipboardList, Database, PenLine,
    LineChart, Users, Layers, SlidersHorizontal,
} from 'lucide-react';
import Logo, { LogoMark } from '../common/Logo';
import BackToTop from '../common/BackToTop';
import UserMenu from './UserMenu';

const navItems = [
    { path: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/admin/quizzes', label: 'Quizzes', icon: ClipboardList },
    { path: '/admin/questions', label: 'Question Bank', icon: Database },
    { path: '/admin/grading', label: 'Grading', icon: PenLine, also: ['/admin/attempts'] },
    { path: '/admin/analytics', label: 'Analytics', icon: LineChart },
    { path: '/admin/students', label: 'Students', icon: Users },
    { path: '/admin/groups', label: 'Groups', icon: Layers },
    { path: '/admin/settings', label: 'Settings', icon: SlidersHorizontal },
];

/** The admin side wears ink: a dark menu sets it apart from the student app at a glance. */
function AdminMenu({ pathname, onNavigate, rail = false }) {
    // rail: on tablets the fixed menu shrinks to icons; the phone drawer always shows labels.
    const r = (railCls, fullCls = '') => (rail ? railCls : fullCls);
    return (
        <div className={`flex h-full flex-col bg-[#14202B] py-5 text-[#C9D1DA] ${r('px-3 xl:px-3.5', 'px-3.5')}`}>
            <NavLink to="/admin/dashboard" onClick={onNavigate} aria-label="Quiz Master Pro, go to dashboard" className="px-2 pt-1">
                {rail && <span className="xl:hidden"><LogoMark size={36} /></span>}
                <span className={r('hidden xl:inline-flex', 'inline-flex')}><Logo onDark /></span>
            </NavLink>
            <span className={`mt-1 mb-4 w-fit rounded-md bg-[#2A3B4B] px-2 py-0.5 text-xs font-semibold text-[#C9D1DA] ${r('mx-auto xl:mx-0 xl:ml-[50px]', 'ml-[50px]')}`}>Admin</span>
            <nav aria-label="Admin" className="flex flex-col gap-1">
                {navItems.map(({ path, label, icon: Icon, also = [] }) => {
                    const active = [path, ...also].some((p) => pathname === p || pathname.startsWith(p + '/'));
                    return (
                        <NavLink key={path} to={path} onClick={onNavigate} aria-current={active ? 'page' : undefined} title={label}
                            className={`flex items-center gap-3 min-h-[44px] px-3 rounded-[10px] ${r('justify-center xl:justify-start')} text-[15px] transition-colors ${active
                                ? 'bg-[#2A3B4B] text-white font-semibold'
                                : 'font-medium text-[#C9D1DA] hover:bg-[#1C2B38]'} hover:!text-white`}>
                            <Icon size={20} strokeWidth={1.8} aria-hidden="true" className="flex-none" />
                            <span className={r('sr-only xl:not-sr-only')}>{label}</span>
                        </NavLink>
                    );
                })}
            </nav>
        </div>
    );
}

export default function AdminLayout({ children }) {
    const [mobileOpen, setMobileOpen] = useState(false);
    const location = useLocation();
    // A new page starts at the top, not at the previous page's scroll position.
    useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

    // Lock body scroll when the mobile drawer is open
    useEffect(() => {
        if (mobileOpen) {
            document.body.classList.add('modal-open');
            return () => document.body.classList.remove('modal-open');
        }
    }, [mobileOpen]);
    useEffect(() => { setMobileOpen(false); }, [location.pathname]);

    return (
        <div className="min-h-screen bg-[var(--color-bg-page)] md:pl-[76px] xl:pl-[232px]">
            <a href="#main-content"
                className="sr-only-not-focusable focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:px-4 focus:py-2 focus:bg-[var(--color-primary)] focus:text-[var(--color-text-inverse)] focus:rounded-[10px] focus:font-semibold">
                Skip to main content
            </a>

            <aside className="hidden md:block fixed inset-y-0 left-0 z-40 w-[76px] xl:w-[232px]">
                <AdminMenu pathname={location.pathname} rail />
            </aside>

            {mobileOpen && (
                <div className="md:hidden fixed inset-0 z-50">
                    <div className="absolute inset-0 bg-[color:var(--color-overlay)]" onClick={() => setMobileOpen(false)} />
                    <aside className="absolute inset-y-0 left-0 w-[260px]">
                        <AdminMenu pathname={location.pathname} onNavigate={() => setMobileOpen(false)} />
                        <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close menu"
                            className="absolute right-3 top-5 rounded-[10px] p-2 text-[#C9D1DA] hover:bg-[#2A3B4B]">
                            <X size={20} />
                        </button>
                    </aside>
                </div>
            )}

            <main id="main-content" tabIndex={-1} className="outline-none">
                <div className="pointer-events-none relative z-30 flex items-center justify-between [&>*]:pointer-events-auto md:justify-end gap-4 px-4 sm:px-6 md:px-9 pt-4 md:pt-5">
                    <div className="flex items-center gap-3 md:hidden">
                        <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open menu"
                            className="grid h-11 w-11 place-items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg-card)]">
                            <Menu size={20} />
                        </button>
                        <LogoMark size={36} tone="dark" />
                    </div>
                    <UserMenu profilePath="/admin/profile" roleLabel="Admin" />
                </div>
                <div className="qm-content px-4 sm:px-6 md:px-9 pt-3 md:pt-5 pb-4" key={location.pathname}>
                    {children}
                </div>
            </main>
            <BackToTop bottomClass="bottom-6 md:bottom-8" />
        </div>
    );
}
