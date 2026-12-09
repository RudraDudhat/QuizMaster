import { Check } from 'lucide-react';
import { LogoMark } from '../common/Logo';

const POINTS = ['Timed quizzes in fullscreen', 'Results with a full answer review', 'AI practice from your own notes'];

/** Sign-in and register share this split: the ink brand panel and the form. */
export default function AuthShell({ title, intro, footer, children }) {
    return (
        <div className="min-h-screen flex flex-wrap bg-[var(--color-bg-card)] text-[15px]">
            <section className="hidden md:flex flex-[1_1_420px] flex-col justify-between gap-12 bg-[#14202B] px-14 py-12 text-white">
                <div className="flex items-center gap-3">
                    <LogoMark size={40} />
                    <span className="font-display text-xl font-semibold tracking-[-0.01em]">Quiz Master Pro</span>
                </div>
                <div className="flex max-w-[460px] flex-col gap-6">
                    <p className="font-display text-[44px] font-semibold leading-[1.08] tracking-[-0.02em]">Focused quizzes. Fair results.</p>
                    <ul className="m-0 flex list-none flex-col gap-3.5 p-0 text-base text-[#C9D1DA]">
                        {POINTS.map((t) => (
                            <li key={t} className="flex items-center gap-3">
                                <Check size={20} strokeWidth={2.2} className="flex-none text-[#3FBFAE]" aria-hidden="true" />{t}
                            </li>
                        ))}
                    </ul>
                </div>
                <p className="text-[13px] text-[#9FAAB6]">Students and admins sign in on this page.</p>
            </section>
            <section className="flex flex-[1_1_480px] items-center justify-center px-8 py-12">
                <div className="flex w-full max-w-[400px] flex-col gap-[22px]">
                    <div className="flex items-center gap-2.5 md:hidden">
                        <LogoMark size={36} />
                        <span className="font-display text-lg font-semibold">Quiz Master Pro</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <h1 className="text-[32px]">{title}</h1>
                        {intro && <p className="text-[var(--color-text-secondary)]">{intro}</p>}
                    </div>
                    {children}
                    {footer && <p className="text-sm text-[var(--color-text-secondary)]">{footer}</p>}
                </div>
            </section>
        </div>
    );
}
