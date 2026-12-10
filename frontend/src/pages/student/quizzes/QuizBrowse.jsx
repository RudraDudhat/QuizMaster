import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import { getAvailableQuizzes, getStudentDashboard } from '../../../api/attempt.api';
import { formatDuration, formatDate } from '../../../utils/formatters';
import EmptyState from '../../../components/common/EmptyState';
import Pagination from '../../../components/common/Pagination';
import PageHeader, { FIELD, CARD, CHIP, CHIP_TONE } from '../../../components/layout/PageHeader';

const LEVELS = [['', 'All levels'], ['EASY', 'Easy'], ['MEDIUM', 'Medium'], ['HARD', 'Hard']];
const levelName = (l) => (l ? l.charAt(0) + l.slice(1).toLowerCase() : '');

function QuizCard({ quiz, nowMs }) {
    const status = quiz.quizStatus;
    const hoursLeft = quiz.expiresAt ? (new Date(quiz.expiresAt) - nowMs) / 3_600_000 : null;
    const meta = [
        `${quiz.questionCount ?? 0} questions`,
        quiz.timeLimitSeconds ? formatDuration(quiz.timeLimitSeconds) : 'No time limit',
        quiz.passMarks ? `Pass mark ${quiz.passMarks}` : null,
    ].filter(Boolean).join(' · ');

    let left = 'Unlimited attempts';
    let leftTone = 'text-[var(--color-text-primary)]';
    if (status === 'UPCOMING' && quiz.startsAt) left = `Opens ${formatDate(quiz.startsAt)}`;
    else if (status === 'EXPIRED') { left = 'Closed'; leftTone = 'text-[var(--color-text-secondary)]'; }
    else if (status === 'MAX_ATTEMPTS_REACHED') { left = 'No attempts left'; leftTone = 'text-[var(--color-danger)]'; }
    else if (quiz.maxAttempts > 0 && quiz.attemptsRemaining != null) {
        left = `${quiz.attemptsRemaining} of ${quiz.maxAttempts} attempts left`;
        if (quiz.attemptsRemaining === 1) leftTone = 'text-[var(--color-warning)]';
    }
    const second = status === 'AVAILABLE' && hoursLeft !== null && hoursLeft > 0 && hoursLeft < 24 ? 'Closes today'
        : quiz.requiresAccessCode ? 'Needs an access code'
            : quiz.studentBestPercentage != null ? `Your best ${Math.round(quiz.studentBestPercentage)}%`
                : quiz.expiresAt && status === 'AVAILABLE' ? `Closes ${formatDate(quiz.expiresAt)}` : null;

    return (
        <article className={`${CARD} p-5 flex flex-col gap-3 min-w-0`}>
            <div className="flex items-center justify-between gap-2">
                <span className={`${CHIP} ${CHIP_TONE.grey} truncate`}>{quiz.categoryName || 'General'}</span>
                <span className="text-[13px] font-medium text-[var(--color-text-secondary)]">{levelName(quiz.difficulty)}</span>
            </div>
            <div className="flex flex-col gap-1">
                <h2 className="text-lg break-words">{quiz.title}</h2>
                {quiz.description && <p className="text-[var(--color-text-secondary)] line-clamp-2">{quiz.description}</p>}
            </div>
            <p className="font-medium">{meta}</p>
            <div className="mt-auto flex items-center justify-between gap-3 border-t border-[var(--color-border-soft)] pt-3">
                <span className="flex flex-col gap-0.5 min-w-0">
                    <span className={`text-[13px] font-medium ${leftTone}`}>{left}</span>
                    {second && <span className="text-[13px] text-[var(--color-text-secondary)]">{second}</span>}
                </span>
                <Link to={`/student/quizzes/${quiz.uuid}`} aria-label={`Open quiz ${quiz.title}`}
                    className="flex-none inline-flex h-11 items-center rounded-[10px] border border-[var(--color-primary)] bg-[var(--color-bg-card)] px-[18px] font-semibold text-[var(--color-primary)] no-underline hover:bg-[var(--color-primary-soft)]">
                    Open quiz
                </Link>
            </div>
        </article>
    );
}

export default function QuizBrowse() {
    const [searchParams, setSearchParams] = useSearchParams();
    const groupUuid = searchParams.get('group') ?? '';
    const groupName = searchParams.get('groupName') || 'One group';

    const [page, setPage]               = useState(0);
    const [diffFilter, setDiffFilter]   = useState('');
    const [typeFilter, setTypeFilter]   = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [catFilter, setCatFilter] = useState('');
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

    // The student's groups come with the home page data (already cached when coming from Home).
    const { data: dashRes } = useQuery({ queryKey: ['student-dashboard'], queryFn: getStudentDashboard, staleTime: 60_000 });
    const myGroups = dashRes?.data?.myGroups ?? [];
    const setGroup = (uuid) => {
        const next = new URLSearchParams(searchParams);
        if (!uuid) { next.delete('group'); next.delete('groupName'); }
        else { next.set('group', uuid); next.set('groupName', myGroups.find((g) => g.groupUuid === uuid)?.name ?? ''); }
        setSearchParams(next);
    };
    const [nowMs] = useState(() => Date.now());
    const categories = [...new Set(quizzes.map((q) => q.categoryName).filter(Boolean))].sort();
    const shown = filteredQuizzes.filter((q) => (catFilter ? q.categoryName === catFilter : true));
    const GRID = { gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))' };

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Quizzes"
                subtitle={isLoading ? ' ' : `${totalElements} quiz${totalElements === 1 ? ' is' : 'zes are'} open to your groups.`} />

            <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="qsearch" className="sr-only">Search quizzes</label>
                <input id="qsearch" type="search" placeholder="Search quizzes" value={search} onChange={(e) => setSearch(e.target.value)}
                    className={`${FIELD} min-w-0 flex-[1_1_200px] max-w-[320px]`} />
                <label htmlFor="qcat" className="sr-only">Category</label>
                <select id="qcat" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={`${FIELD} w-auto max-w-[220px]`}>
                    <option value="">All categories</option>
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <label htmlFor="qlevel" className="sr-only">Level</label>
                <select id="qlevel" value={diffFilter} onChange={(e) => setDiffFilter(e.target.value)} className={`${FIELD} w-auto`}>
                    {LEVELS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </select>
                {(myGroups.length > 0 || groupUuid) && (
                    <>
                        <label htmlFor="qgroup" className="sr-only">Group</label>
                        <select id="qgroup" value={groupUuid} onChange={(e) => setGroup(e.target.value)} className={`${FIELD} w-auto max-w-[220px]`}>
                            <option value="">All my groups</option>
                            {groupUuid && !myGroups.some((g) => g.groupUuid === groupUuid) && <option value={groupUuid}>{groupName}</option>}
                            {myGroups.map((g) => <option key={g.groupUuid} value={g.groupUuid}>{g.name}</option>)}
                        </select>
                    </>
                )}
                {anyFilter && <button type="button" onClick={() => { clearAll(); setCatFilter(''); }} className="qm-link min-h-[44px] px-1 font-semibold text-[var(--color-primary)]">Clear filters</button>}
            </div>

            {isLoading ? (
                <div className="grid gap-5" style={GRID}>
                    {Array.from({ length: 6 }).map((_, i) => <div key={i} className={`${CARD} skeleton h-56`} />)}
                </div>
            ) : shown.length === 0 ? (
                <EmptyState icon={<BookOpen size={40} />} title="No quizzes match"
                    description={anyFilter || catFilter ? 'Try a different search or level.' : 'New quizzes show up here when your teacher publishes them.'}
                    action={anyFilter || catFilter ? { label: 'Clear filters', onClick: () => { clearAll(); setCatFilter(''); } } : undefined} />
            ) : (
                <>
                    <div className="grid gap-5" style={GRID}>
                        {shown.map((q) => <QuizCard key={q.uuid} quiz={q} nowMs={nowMs} />)}
                    </div>
                    <Pagination currentPage={page} totalPages={totalPages} totalElements={totalElements} onPageChange={(p) => setPage(p)} />
                </>
            )}
        </div>
    );
}
