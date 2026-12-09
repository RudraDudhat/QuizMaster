import { Trophy } from 'lucide-react';
import Table from './Table';
import Avatar from './Avatar';
import Badge from '../common/Badge';
import { formatDuration, formatScore } from '../../utils/formatters';

/* Top three get a coloured rank so the podium reads at a glance. */
const PODIUM = {
    1: { bg: '#FDE68A', fg: '#92400E' },
    2: { bg: '#E5E7EB', fg: '#374151' },
    3: { bg: '#FED7AA', fg: '#9A3412' },
};

export function RankBadge({ rank }) {
    const p = PODIUM[rank];
    return (
        <span
            aria-label={`Rank ${rank}`}
            style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 3,
                minWidth: 34, height: 28, padding: '0 8px', borderRadius: 999,
                background: p ? p.bg : 'transparent',
                border: p ? '2px solid var(--color-border)' : 'none',
                color: p ? p.fg : 'var(--color-text-secondary)',
                fontWeight: 800, fontSize: 13, fontVariantNumeric: 'tabular-nums',
            }}
        >
            {rank === 1 && <Trophy size={12} aria-hidden="true" />}
            {rank}
        </span>
    );
}

/**
 * Shared leaderboard table for students and admins.
 * admin: adds email + flag columns. onRowClick: opens a row (admin).
 */
export default function LeaderboardTable({ entries, loading, admin = false, onRowClick }) {
    const columns = [
        { key: 'rank', label: 'Rank', width: '80px', render: (e) => <RankBadge rank={e.rank} /> },
        {
            key: 'student', label: 'Student',
            render: (e) => (
                <div className="flex items-center gap-3 min-w-[160px]">
                    <Avatar name={e.studentName} src={e.profilePictureUrl} size="sm" />
                    <div className="min-w-0">
                        <div className="font-semibold text-[var(--color-text-primary)] truncate flex items-center gap-2">
                            {e.studentName}
                            {e.isYou && <Badge variant="info" size="sm">You</Badge>}
                        </div>
                        {admin && e.studentEmail && e.studentEmail !== e.studentName && (
                            <div className="text-xs text-[var(--color-text-secondary)] truncate">{e.studentEmail}</div>
                        )}
                    </div>
                </div>
            ),
        },
        {
            key: 'score', label: 'Score',
            render: (e) => (
                <div>
                    <div className="font-bold text-[var(--color-text-primary)]">{Number(e.percentage ?? 0).toFixed(2)}%</div>
                    <div className="text-xs text-[var(--color-text-secondary)]">{formatScore(e.marksObtained, e.totalMarksPossible)} marks</div>
                </div>
            ),
        },
        { key: 'time', label: 'Time', render: (e) => (e.timeTakenSeconds != null ? formatDuration(e.timeTakenSeconds) : '—') },
        { key: 'attempts', label: 'Attempts', align: 'center', render: (e) => e.attemptsCount ?? '—' },
    ];
    if (admin) {
        columns.push({
            key: 'flag', label: 'Flags',
            render: (e) => (e.flagged ? <Badge variant="danger" size="sm">Flagged</Badge> : <span className="text-[var(--color-text-muted)]">—</span>),
        });
    }
    return (
        <Table
            columns={columns}
            data={(entries ?? []).map((e) => ({ ...e, uuid: e.attemptUuid ?? `${e.rank}-${e.studentName}` }))}
            loading={loading}
            emptyMessage="No graded attempts yet"
            emptyIcon={<Trophy size={40} className="text-[var(--color-border-muted)]" />}
            onRowClick={onRowClick}
        />
    );
}
