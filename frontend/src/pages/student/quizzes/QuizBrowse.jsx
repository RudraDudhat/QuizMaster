import { useState } from 'react';
import pressable from '../../../utils/pressable';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, BookOpen, HelpCircle, Timer } from 'lucide-react';
import { getAvailableQuizzes } from '../../../api/attempt.api';
import { formatPercentage, formatDuration, formatDate } from '../../../utils/formatters';
import { DIFFICULTY_LEVELS } from '../../../utils/constants';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import EmptyState from '../../../components/common/EmptyState';
import Pagination from '../../../components/common/Pagination';

// ─── Status badge ─────────────────────────────────────────
function StatusBadge({ status, isPassed }) {
    const map = {
        AVAILABLE:            { v: 'success', label: 'Available' },
        UPCOMING:             { v: 'info',    label: 'Upcoming' },
        EXPIRED:              { v: 'default', label: 'Closed' },
        COMPLETED:            { v: 'success', label: isPassed ? 'Passed' : 'Completed' },
        MAX_ATTEMPTS_REACHED: { v: 'danger',  label: 'No attempts left' },
    };
    const cfg = map[status] ?? { v: 'default', label: status };
    return <Badge variant={cfg.v} size="sm">{cfg.label}</Badge>;
}

// ─── Difficulty, shown as a coloured dot and a word ──────
const DIFF_COLOR = { EASY: 'var(--color-success)', MEDIUM: 'var(--color-warning)', HARD: 'var(--color-danger)', EXPERT: 'var(--color-danger)' };
function Difficulty({ level }) {
    if (!level) return null;
    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)' }}>
            <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 9999, background: DIFF_COLOR[level] ?? 'var(--color-text-muted)' }} />
            {level.charAt(0) + level.slice(1).toLowerCase()}
        </span>
    );
}

// ─── Skeleton card ────────────────────────────────────────
function SkeletonCard() {
    return (
        <div className="box-card" style={{ background: 'var(--color-bg-card)', padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
                <div className="skeleton" style={{ height: 20, width: 80, borderRadius: 9999 }} />
                <div className="skeleton" style={{ height: 14, width: 60 }} />
            </div>
            <div className="skeleton" style={{ height: 20, width: '80%', marginBottom: 12 }} />
            <div className="skeleton" style={{ height: 13, width: '55%', marginBottom: 18 }} />
            <div className="skeleton" style={{ height: 13, width: '100%' }} />
        </div>
    );
}

// ─── Quiz Card ────────────────────────────────────────────
// The whole card is the one click target: it opens the quiz page, where
// the student reads the rules and confirms before starting.
function QuizCard({ quiz }) {
    const navigate = useNavigate();
    // Date.now() is impure during render; cache once via a lazy state initialiser.
    const [nowMs] = useState(() => Date.now());
    const hoursLeft = quiz.expiresAt ? (new Date(quiz.expiresAt) - nowMs) / 3_600_000 : null;
    const status = quiz.quizStatus;
    const attempted = (quiz.attemptsUsed ?? 0) > 0;

    let footerRight = null;
    if (status === 'UPCOMING' && quiz.startsAt) footerRight = `Opens ${formatDate(quiz.startsAt)}`;
    else if ((status === 'AVAILABLE' || status === 'COMPLETED') && quiz.maxAttempts > 0 && quiz.attemptsRemaining != null) {
        footerRight = `${quiz.attemptsRemaining} attempt${quiz.attemptsRemaining === 1 ? '' : 's'} left`;
    }
    const closingSoon = status === 'AVAILABLE' && hoursLeft !== null && hoursLeft > 0 && hoursLeft < 24;

    return (
        <div
            {...pressable(() => navigate(`/student/quizzes/${quiz.uuid}`), `Open quiz ${quiz.title}`)}
            className="qm-tile box-card"
            style={{ background: 'var(--color-bg-card)', padding: 18, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <StatusBadge status={status} isPassed={quiz.isPassed} />
                <Difficulty level={quiz.difficulty} />
            </div>

            <h3 style={{
                fontSize: 16, fontWeight: 700, color: 'var(--color-text-primary)', margin: 0, lineHeight: 1.35,
                display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}>
                {quiz.title}
            </h3>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', fontSize: 13, color: 'var(--color-text-secondary)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <HelpCircle size={14} aria-hidden="true" /> {quiz.questionCount} questions
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Timer size={14} aria-hidden="true" /> {quiz.timeLimitSeconds ? formatDuration(quiz.timeLimitSeconds) : 'No time limit'}
                </span>
            </div>

            {closingSoon && (
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-danger)' }}>
                    Closes in {Math.max(1, Math.floor(hoursLeft))} h
                </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 'auto', paddingTop: 10, borderTop: '1px solid var(--color-border-soft)', fontSize: 13 }}>
                <span style={{ color: attempted ? 'var(--color-text-primary)' : 'var(--color-text-secondary)', fontWeight: attempted ? 700 : 500 }}>
                    {!attempted ? 'Not attempted yet' : quiz.studentBestPercentage != null ? `Best ${formatPercentage(quiz.studentBestPercentage)}` : 'Awaiting grade'}
                </span>
                {footerRight && <span style={{ color: 'var(--color-text-secondary)' }}>{footerRight}</span>}
            </div>
        </div>
    );
}

// ════════════════════════════════════════════════════════
export default function QuizBrowse() {
    const [searchParams, setSearchParams] = useSearchParams();
    const groupUuid = searchParams.get('group') ?? '';

    const [page, setPage]               = useState(0);
    const [diffFilter, setDiffFilter]   = useState('');
    const [typeFilter, setTypeFilter]   = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [search, setSearch]           = useState('');

    const { data: response, isLoading } = useQuery({
        queryKey: ['student-quizzes', page],
        queryFn:  () => getAvailableQuizzes({ page, size: 12 }),
        staleTime: 30_000,
        keepPreviousData: true,
    });
    const quizzes       = response?.data?.content ?? [];
    const totalPages    = response?.data?.totalPages ?? 0;
    const totalElements = response?.data?.totalElements ?? 0;

    const filteredQuizzes = quizzes
        .filter(q => diffFilter   ? q.difficulty === diffFilter     : true)
        .filter(q => typeFilter   ? q.quizType   === typeFilter     : true)
        .filter(q => statusFilter ? q.quizStatus === statusFilter   : true)
        .filter(q => search       ? q.title.toLowerCase().includes(search.toLowerCase()) : true)
        .filter(q => groupUuid    ? (q.assignedGroupUuids ?? []).includes(groupUuid) : true);

    const anyFilter = diffFilter || typeFilter || statusFilter || search || groupUuid;
    const clearAll  = () => {
        setSearch(''); setDiffFilter(''); setTypeFilter(''); setStatusFilter('');
        setSearchParams({}); // also drop ?group=
    };
    const clearGroup = () => {
        const next = new URLSearchParams(searchParams);
        next.delete('group');
        setSearchParams(next);
    };

    const inputStyle = {
        height: 36, border: '2px solid var(--color-border)', borderRadius: 9999,
        fontSize: 13, padding: '0 12px', background: 'var(--color-bg-card)', color: 'var(--color-text-primary)',
        fontFamily: 'inherit', transition: 'border-color 0.15s',
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

            {/* PAGE HEADER */}
            <div>
                <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--color-text-primary)', margin: 0 }}>Quizzes</h1>
                <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginTop: 4 }}>
                    {anyFilter ? `${filteredQuizzes.length} of ${quizzes.length} shown` : `${totalElements} quiz${totalElements === 1 ? '' : 'zes'} you can take`}
                </p>
            </div>

            {/* TOOLBAR: compact, no surrounding box */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 320 }}>
                    <Search size={14} aria-hidden="true" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)', pointerEvents: 'none' }} />
                    <input type="search" placeholder="Search quizzes" aria-label="Search quizzes" value={search} onChange={e => setSearch(e.target.value)}
                        style={{ ...inputStyle, width: '100%', paddingLeft: 34, cursor: 'text' }} />
                </div>
                <select aria-label="Difficulty" value={diffFilter} onChange={e => setDiffFilter(e.target.value)} style={inputStyle}>
                    <option value="">Any difficulty</option>
                    {DIFFICULTY_LEVELS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>
                <select aria-label="Type" value={typeFilter} onChange={e => setTypeFilter(e.target.value)} style={inputStyle}>
                    <option value="">Any type</option>
                    <option value="EXAM">Exam</option>
                    <option value="PRACTICE">Practice</option>
                    <option value="SURVEY">Survey</option>
                </select>
                <select aria-label="Status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={inputStyle}>
                    <option value="">Any status</option>
                    <option value="AVAILABLE">Available</option>
                    <option value="UPCOMING">Upcoming</option>
                    <option value="COMPLETED">Passed</option>
                    <option value="MAX_ATTEMPTS_REACHED">No attempts left</option>
                </select>
                {groupUuid && (
                    <button className="qm-icon-btn" onClick={clearGroup} title="Clear group filter"
                        style={{ height: 36, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 12px', borderRadius: 999, background: 'var(--color-primary-light)', border: '2px solid var(--color-primary)', color: 'var(--color-primary)', fontSize: 12, fontWeight: 700 }}>
                        One group <span aria-hidden="true" style={{ fontSize: 14, lineHeight: 1 }}>×</span>
                    </button>
                )}
                {anyFilter && (
                    <Button variant="ghost" size="sm" onClick={clearAll}>Clear</Button>
                )}
            </div>

            {/* QUIZ CARDS GRID */}
            {isLoading ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 18 }}>
                    {Array.from({ length: 9 }).map((_, i) => <SkeletonCard key={i} />)}
                </div>
            ) : filteredQuizzes.length === 0 ? (
                <EmptyState
                    icon={<BookOpen size={40} />}
                    title="No quizzes available"
                    description="Check back later for new quizzes or clear your filters"
                    action={{ label: 'Clear Filters', onClick: clearAll }}
                />
            ) : (
                <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 18 }}>
                        {filteredQuizzes.map(q => <QuizCard key={q.uuid} quiz={q} />)}
                    </div>
                    <Pagination
                        currentPage={page}
                        totalPages={totalPages}
                        totalElements={totalElements}
                        onPageChange={p => setPage(p)}
                    />
                </>
            )}
        </div>
    );
}