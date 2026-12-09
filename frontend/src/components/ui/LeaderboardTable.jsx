import { formatDuration } from '../../utils/formatters';
import pressable from '../../utils/pressable';
import { CARD, CHIP, CHIP_TONE } from '../layout/PageHeader';

const initials = (name = '') => name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';
const pct = (v) => `${Math.round(Number(v ?? 0))}%`;
const time = (s) => (s != null ? formatDuration(s) : '—');

/** Kept for callers that show a single rank. */
export function RankBadge({ rank }) {
    return <span className="font-display text-base font-semibold">#{rank}</span>;
}

const PLACE = {
    1: { avatar: 'h-[60px] w-[60px] text-base bg-[#FBE7A8] text-[#6B4000]', block: 'h-[170px] bg-[#F2CB5C] text-[44px]', name: 'text-base' },
    2: { avatar: 'h-[52px] w-[52px] bg-[var(--color-bg-subtle)] text-[var(--color-slate)]', block: 'h-[120px] bg-[#D5DBE2] text-4xl', name: 'text-[15px]' },
    3: { avatar: 'h-[52px] w-[52px] bg-[#F5DCC8] text-[#6E3A12]', block: 'h-[86px] bg-[#E3A877] text-[32px]', name: 'text-[15px]' },
};

function Podium({ entries }) {
    const by = Object.fromEntries(entries.filter((e) => e.rank <= 3).map((e) => [e.rank, e]));
    if (!by[1]) return null;
    return (
        <section aria-label="Top three" className={`${CARD} flex items-end justify-center gap-4 px-6 pt-7 pb-0`}>
            {[2, 1, 3].map((r) => {
                const e = by[r];
                if (!e) return <div key={r} className="flex-[0_1_220px]" />;
                const p = PLACE[r];
                return (
                    <div key={r} className="flex min-w-0 flex-[0_1_220px] flex-col items-center gap-1.5 text-center">
                        <span className={`grid place-items-center rounded-full font-semibold ${p.avatar}`}>{initials(e.studentName)}</span>
                        <span className={`max-w-full truncate font-semibold ${p.name}`}>{e.studentName}{e.isYou && ' (you)'}</span>
                        <span className="text-[var(--color-text-secondary)]">{pct(e.percentage)} · {time(e.timeTakenSeconds)}</span>
                        <div className={`mt-2 flex w-full items-start justify-center rounded-t-xl pt-3.5 font-display font-semibold ${p.block}`}>{r}</div>
                    </div>
                );
            })}
        </section>
    );
}

/**
 * A quiz leaderboard in the design's two parts: the podium for the top
 * three, then every ranked student. `you` adds the student's own row when
 * they are outside the listed entries.
 */
export default function LeaderboardTable({ entries, loading, admin = false, onRowClick, you }) {
    const rows = entries ?? [];
    const COLS = admin ? '64px minmax(0, 2fr) 100px 110px 110px 110px' : '64px minmax(0, 2fr) 100px 110px 110px';
    if (loading) return <div className={`${CARD} skeleton h-72`} />;
    if (rows.length === 0) {
        return <p className={`${CARD} p-6 text-[var(--color-text-secondary)]`}>No one is ranked yet. Ranks appear once attempts are fully graded.</p>;
    }
    const all = you && !rows.some((e) => e.isYou) ? [...rows, { ...you, isYou: true }] : rows;
    return (
        <>
            <Podium entries={rows} />
            <section className={`${CARD} overflow-hidden`}>
                <div className="overflow-x-auto">
                    <div className="min-w-[620px]" role="table" aria-label="Rankings">
                        <div role="row" className="grid gap-4 border-b border-[var(--color-border)] px-5 py-3 text-xs font-semibold text-[var(--color-text-secondary)]" style={{ gridTemplateColumns: COLS }}>
                            <span>Rank</span><span>Student</span><span>Score</span><span>Time</span><span>Attempts</span>{admin && <span>Flags</span>}
                        </div>
                        {all.map((e) => {
                            const click = onRowClick ? pressable(() => onRowClick(e), `Open ${e.studentName}'s attempt`) : {};
                            return (
                                <div key={e.attemptUuid ?? `${e.rank}-${e.studentName}`} role="row" {...click}
                                    className={`grid min-h-[52px] items-center gap-4 border-b border-[var(--color-border-soft)] px-5 py-1.5 ${e.isYou ? 'bg-[var(--color-primary-light)] font-semibold' : ''} ${onRowClick ? 'qm-row cursor-pointer' : ''}`}
                                    style={{ gridTemplateColumns: COLS }}>
                                    <span className="font-display text-base font-semibold">#{e.rank}</span>
                                    <span className="min-w-0">
                                        <span className="block truncate">{e.studentName}{e.isYou && ' (you)'}</span>
                                        {admin && e.studentEmail && e.studentEmail !== e.studentName && (
                                            <span className="block truncate text-[13px] font-normal text-[var(--color-text-secondary)]">{e.studentEmail}</span>
                                        )}
                                    </span>
                                    <span>{pct(e.percentage)}</span>
                                    <span>{time(e.timeTakenSeconds)}</span>
                                    <span>{e.attemptsCount ?? '—'}</span>
                                    {admin && <span>{e.flagged ? <span className={`${CHIP} ${CHIP_TONE.red}`}>Flagged</span> : <span className="text-[var(--color-text-muted)]">—</span>}</span>}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>
        </>
    );
}
