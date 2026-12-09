import { useState, useEffect, useMemo } from 'react';
import { AiButton, AiPanel } from '../../../components/ai/AiBits';
import { checkQuizQuality, aiErrorMessage } from '../../../api/ai.api';
import pressable from '../../../utils/pressable';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
    Users, BookOpen, PlayCircle, ClipboardList, TrendingUp,
    TrendingDown, RefreshCw, Search, HelpCircle, BarChart2,
    ChevronRight, X, Check,
} from 'lucide-react';
import {
    PieChart, Pie, Cell,
    BarChart, Bar,
    XAxis, YAxis,
    CartesianGrid, Tooltip,
    Legend, ResponsiveContainer,
} from 'recharts';

import { getAdminDashboard, getQuizAnalytics, getAllStudentsPerformance, getAttemptsForQuiz } from '../../../api/analytics.api';
import { getSelectableQuizzes } from '../../../api/quiz.api';
import {
    formatDate, formatDateTime, formatDuration, formatScore,
    formatPercentage, getStatusColor, truncateText,
} from '../../../utils/formatters';

import Card from '../../../components/ui/Card';
import Tabs from '../../../components/ui/Tabs';
import Avatar from '../../../components/ui/Avatar';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import EmptyState from '../../../components/common/EmptyState';
import Pagination from '../../../components/common/Pagination';
import useClientPagination from '../../../hooks/useClientPagination';

// ─── CSS variable helper ─────────────────────────────────
const getCSSVar = (name) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// ─── Mini progress bar ───────────────────────────────────
function MiniBar({ value }) {
    const pct = Math.min(100, Math.max(0, value ?? 0));
    const color =
        pct >= 70 ? 'var(--color-success)' :
        pct >= 40 ? 'var(--color-warning)' :
                    'var(--color-danger)';
    return (
        <div style={{ width: '100%', height: 5, background: 'var(--color-border-soft)', borderRadius: 9999, overflow: 'hidden', marginTop: 4 }}>
            <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 9999, transition: 'width 0.6s ease' }} />
        </div>
    );
}

// ─── Animated pass-rate bar ──────────────────────────────
function PassRateBar({ value }) {
    const [width, setWidth] = useState(0);
    const pct = Math.min(100, Math.max(0, value ?? 0));
    const color =
        pct >= 70 ? 'var(--color-success)' :
        pct >= 50 ? 'var(--color-warning)' :
                    'var(--color-danger)';
    useEffect(() => {
        const t = setTimeout(() => setWidth(pct), 150);
        return () => clearTimeout(t);
    }, [pct]);
    return (
        <div style={{ width: '100%', height: 10, background: 'var(--color-border-soft)', borderRadius: 9999, overflow: 'hidden', marginTop: 12 }}>
            <div style={{ width: `${width}%`, height: '100%', background: color, borderRadius: 9999, transition: 'width 1s cubic-bezier(.4,0,.2,1)' }} />
        </div>
    );
}

// ─── Stat card ───────────────────────────────────────────
// eslint-disable-next-line no-unused-vars -- `Icon` is the destructured rename used as <Icon /> in JSX
function StatCard({ icon: Icon, label, value, iconBg, iconColor, loading, toneClass = '', onClick, hint }) {
    if (loading) {
        return (
            <Card padding="md" shadow="sm">
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div className="skeleton" style={{ width: 44, height: 44, borderRadius: 10, flexShrink: 0 }} />
                    <div style={{ flex: 1 }}>
                        <div className="skeleton" style={{ height: 28, width: '60%', marginBottom: 8 }} />
                        <div className="skeleton" style={{ height: 12, width: '80%' }} />
                    </div>
                </div>
            </Card>
        );
    }
    return (
        // Only cards that lead somewhere lift on hover and take keyboard focus.
        <Card
            padding="sm" shadow="sm"
            onClick={onClick}
            ariaLabel={onClick ? `${label}: ${value}. ${hint ?? 'Open'}` : undefined}
            className={`${toneClass} h-full flex flex-col justify-center focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]`}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }} title={onClick ? hint : undefined}>
                <div className="hidden xl:flex" style={{ width: 38, height: 38, borderRadius: 10, background: iconBg, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon size={20} style={{ color: iconColor }} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-text-primary)', lineHeight: 1.15, overflowWrap: 'normal', wordBreak: 'keep-all' }}>{typeof value === 'number' ? value.toLocaleString() : value}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 3, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</div>
                </div>
            </div>
        </Card>
    );
}

// ─── Donut center label ──────────────────────────────────
function DonutLabel({ cx, cy, index, text }) {
    // Recharts calls this once per slice; draw the centre text only once.
    if (index !== 0 || cx == null || cy == null) return null;
    return (
        <g>
            <text x={cx} y={cy - 2} textAnchor="middle" style={{ fontSize: 22, fontWeight: 700, fill: 'var(--color-text-primary)' }}>{text}%</text>
            <text x={cx} y={cy + 16} textAnchor="middle" style={{ fontSize: 11, fill: 'var(--color-text-secondary)' }}>pass rate</text>
        </g>
    );
}

// ─── Section heading ─────────────────────────────────────
function SectionHead({ title, subtitle, action }) {
    return (
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
            <div>
                <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)', margin: 0 }}>{title}</h3>
                {subtitle && <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 3, margin: 0 }}>{subtitle}</p>}
            </div>
            {action}
        </div>
    );
}

// ─── Shimmer rows ─────────────────────────────────────────
function ShimmerRows({ cols, rows = 5 }) {
    return Array.from({ length: rows }).map((_, i) => (
        <tr key={i} style={{ borderBottom: '1px solid var(--color-border-soft)' }}>
            {Array.from({ length: cols }).map((__, j) => (
                <td key={j} style={{ padding: '12px 16px' }}>
                    <div className="skeleton" style={{ height: 14, width: `${55 + (j * 13) % 40}%`, borderRadius: 6 }} />
                </td>
            ))}
        </tr>
    ));
}

// ─── Table header ────────────────────────────────────────
const TH = ({ children }) => (
    <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap', background: 'var(--color-bg-muted)' }}>
        {children}
    </th>
);

// ─── Table row ────────────────────────────────────────────
// Rows only highlight when they do something: a clickable row opens one
// place; a plain row has no hover state at all.
const TR = ({ children, onClick, label }) => (
    <tr
        {...(onClick ? pressable(onClick, label) : {})}
        className={onClick ? 'transition-colors cursor-pointer qm-row' : undefined}
        style={{ borderBottom: '1px solid var(--color-border-soft)' }}
    >
        {children}
    </tr>
);

const TD = ({ children, style = {} }) => (
    <td style={{ padding: '12px 14px', color: 'var(--color-text-primary)', fontSize: 13, ...style }}>{children}</td>
);

// ════════════════════════════════════════════════════════
// MAIN COMPONENT
// ════════════════════════════════════════════════════════
export default function Analytics() {
    const navigate = useNavigate();

    // The tab lives in the URL so refresh, back and shared links keep it.
    const [searchParams, setSearchParams] = useSearchParams();
    const tabParam  = searchParams.get('tab');
    const activeTab = ['overview', 'quizzes', 'students'].includes(tabParam) ? tabParam : 'overview';
    // The selected quiz lives in the URL too, so Back from an attempt
    // returns to the same quiz instead of the empty picker.
    const selectedQuizUuid = searchParams.get('quiz');
    const setActiveTab = (tab) => setSearchParams((prev) => {
        const next = new URLSearchParams();
        if (tab !== 'overview') next.set('tab', tab);
        if (tab === 'quizzes' && prev.get('quiz')) next.set('quiz', prev.get('quiz'));
        return next;
    }, { replace: true });
    const setSelectedQuizUuid = (uuid) => setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (uuid) { next.set('tab', 'quizzes'); next.set('quiz', uuid); } else next.delete('quiz');
        return next;
    }, { replace: true });
    const [studentSearch, setStudentSearch] = useState('');
    const [studentFilter, setStudentFilter] = useState('ALL');
    const [studentSort, setStudentSort]     = useState('RECENT');
    const [attemptsPage, setAttemptsPage]        = useState(0);
    // A3: AI review of the selected quiz's questions (cleared when the quiz changes)
    const [aiQuality, setAiQuality] = useState(null);
    const [aiQualityLoading, setAiQualityLoading] = useState(false);
    useEffect(() => { setAiQuality(null); }, [selectedQuizUuid]);
    const [quizSearch, setQuizSearch]            = useState('');

    const successColor = getCSSVar('--color-success');
    const dangerColor  = getCSSVar('--color-danger');
    const primaryColor = getCSSVar('--color-primary');
    const warningColor = getCSSVar('--color-warning');
    const infoColor    = getCSSVar('--color-info');

    // ── Queries ───────────────────────────────────────────
    const { data: overviewResponse, isLoading: overviewLoading, refetch: refetchOverview } = useQuery({
        queryKey: ['admin-analytics-overview'],
        queryFn: getAdminDashboard,
        staleTime: 60_000,
        onError: () => toast.error('Failed to load overview'),
    });
    const overview = overviewResponse?.data;

    const { data: quizzesResponse, refetch: refetchQuizzes } = useQuery({
        queryKey: ['selectable-quizzes'],
        queryFn: getSelectableQuizzes,
        staleTime: 60_000,
    });
    const quizList = quizzesResponse?.data ?? [];
    const filteredQuizList = quizList.filter(q =>
        q.title.toLowerCase().includes(quizSearch.toLowerCase())
    );

    const { data: quizAnalyticsResponse, isLoading: quizAnalyticsLoading, refetch: refetchQuizAnalytics } = useQuery({
        queryKey: ['quiz-analytics', selectedQuizUuid],
        queryFn: () => getQuizAnalytics(selectedQuizUuid),
        enabled: !!selectedQuizUuid,
        staleTime: 60_000,
        onError: () => toast.error('Failed to load quiz analytics'),
    });
    const quizAnalytics = quizAnalyticsResponse?.data;

    const { data: attemptsResponse, isLoading: attemptsLoading, refetch: refetchAttempts } = useQuery({
        queryKey: ['quiz-attempts', selectedQuizUuid, attemptsPage],
        queryFn: () => getAttemptsForQuiz(selectedQuizUuid, { page: attemptsPage, size: 20 }),
        enabled: !!selectedQuizUuid,
        staleTime: 30_000,
        keepPreviousData: true,
        onError: () => toast.error('Failed to load attempts'),
    });
    const attempts            = attemptsResponse?.data?.content ?? [];
    const attemptsTotalPages  = attemptsResponse?.data?.totalPages ?? 0;
    const attemptsTotalElements = attemptsResponse?.data?.totalElements ?? 0;

    const { data: studentsResponse, isLoading: studentsLoading, refetch: refetchStudents } = useQuery({
        // The API has no search, so load the list once (up to 500 students)
        // and search, filter, sort and paginate it here.
        queryKey: ['analytics-students'],
        queryFn: () => getAllStudentsPerformance({ page: 0, size: 500 }),
        enabled: activeTab === 'students',
        staleTime: 60_000,
        keepPreviousData: true,
        onError: () => toast.error('Failed to load student data'),
    });
    const allStudents           = studentsResponse?.data?.content;
    const studentsTotalElements = studentsResponse?.data?.totalElements ?? 0;
    const filteredStudents = useMemo(() => {
        const q = studentSearch.trim().toLowerCase();
        const rows = (allStudents ?? []).filter((s) => {
            if (q && !`${s.fullName ?? ''} ${s.email ?? ''}`.toLowerCase().includes(q)) return false;
            const rate = s.passRate ?? 0;
            if (studentFilter === 'STRONG')   return rate >= 70;
            if (studentFilter === 'AVERAGE')  return rate >= 40 && rate < 70;
            if (studentFilter === 'AT_RISK')  return rate < 40;
            return true;
        });
        const by = {
            RECENT:   (s) => new Date(s.lastAttemptAt ?? 0).getTime(),
            ATTEMPTS: (s) => s.totalAttempts ?? 0,
            AVG_HIGH: (s) => s.averageScore ?? 0,
            AVG_LOW:  (s) => -(s.averageScore ?? 0),
        }[studentSort];
        return [...rows].sort((x, y) => by(y) - by(x));
    }, [allStudents, studentSearch, studentFilter, studentSort]);
    const {
        page: studentsPage, setPage: setStudentsPage,
        totalPages: studentsTotalPages, pageItems: students,
    } = useClientPagination(filteredStudents, 20);
    const studentFiltersActive = studentSearch.trim() !== '' || studentFilter !== 'ALL';

    // ── Helpers ───────────────────────────────────────────
    const handleRefresh = () => {
        refetchOverview(); refetchQuizzes();
        if (selectedQuizUuid) { refetchQuizAnalytics(); refetchAttempts(); }
        if (activeTab === 'students') refetchStudents();
        toast.success('Data refreshed');
    };

    const passRatePct   = overview?.platformPassRate ?? 0;
    const passed        = Math.round((overview?.totalAttempts ?? 0) * passRatePct / 100);
    const failed        = (overview?.totalAttempts ?? 0) - passed;
    const pieData       = [
        { name: 'Passed', value: passRatePct },
        { name: 'Failed', value: Math.max(0, 100 - passRatePct) },
    ];

    const scoreDistributionData = Array.isArray(quizAnalytics?.scoreDistribution)
        ? quizAnalytics.scoreDistribution
        : Object.entries(quizAnalytics?.scoreDistribution ?? {}).map(([range, count]) => ({
            range,
            count: Number(count) || 0,
        }));

    const sortedQuestions = [...(quizAnalytics?.questionAccuracies ?? [])]
        .map((q) => {
            const total = Number(q.totalAnswers) || 0;
            const correct = Number(q.correctCount) || 0;
            const skipped = Number(q.skippedCount) || 0;
            const wrong = Math.max(0, total - correct - skipped);
            return {
                ...q,
                wrongCount: wrong,
                accuracyRate: Number(q.accuracyRate ?? q.accuracyPct) || 0,
            };
        })
        .sort((a, b) => a.accuracyRate - b.accuracyRate);

    // ════════════════════════════════════════════════════
    return (
        <div style={{ padding: '24px 28px', minHeight: '100vh', background: 'var(--color-bg-page)' }}>

            {/* PAGE HEADER */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
                <div>
                    <h1 style={{ fontSize: 30, fontWeight: 900, color: 'var(--color-text-primary)', margin: 0 }}>Analytics</h1>
                    <div style={{ width: 56, height: 6, background: 'var(--color-primary)', borderRadius: 9999, marginTop: 6 }} />
                    <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginTop: 6 }}>Platform performance and insights</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Data refreshes every 60 seconds</span>
                    <Button variant="outline" size="sm" icon={<RefreshCw size={13} />} onClick={handleRefresh}>Refresh</Button>
                </div>
            </div>

            {/* TABS */}
            <div style={{ marginBottom: 28 }}>
                <Tabs
                    tabs={[
                        { key: 'overview',  label: '📊 Overview' },
                        { key: 'quizzes',   label: '📋 Quiz Analytics' },
                        { key: 'students',  label: '🎓 Student Performance' },
                    ]}
                    activeTab={activeTab}
                    onChange={setActiveTab}
                    variant="underline"
                />
            </div>

            {/* ══════════════ TAB 1 — OVERVIEW ══════════════ */}
            {activeTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

                    {/* Stats Row */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                        <StatCard loading={overviewLoading} icon={Users}        label="Total Students"  value={overview?.totalStudents  ?? 0} iconBg="var(--color-primary-light)" iconColor={primaryColor} toneClass="bg-[var(--color-block-blue)]" onClick={() => navigate('/admin/students')} hint="Open the students list" />
                        <StatCard loading={overviewLoading} icon={BookOpen}     label="Total Quizzes"   value={overview?.totalQuizzes   ?? 0} iconBg="var(--color-success-soft)" iconColor={successColor} toneClass="bg-[var(--color-block-green)]" onClick={() => navigate('/admin/quizzes')} hint="Open the quizzes list" />
                        <StatCard loading={overviewLoading} icon={ClipboardList} label="Total Attempts" value={overview?.totalAttempts  ?? 0} iconBg="var(--color-info-soft)" iconColor={infoColor} toneClass="bg-[var(--color-block-sky)]" onClick={() => setActiveTab('quizzes')} hint="See attempts per quiz" />
                        <StatCard loading={overviewLoading} icon={TrendingUp}   label="Attempts Today"  value={overview?.attemptsToday  ?? 0} iconBg="var(--color-danger-soft)" iconColor={dangerColor} toneClass="bg-[var(--color-block-red)]" />
                    </div>

                    {/* Pass Rate */}
                    <Card padding="lg" shadow="sm" className="bg-[var(--color-block-cream)]">
                        <div style={{ display: 'flex', gap: 40, flexWrap: 'wrap', alignItems: 'center' }}>
                            {/* Left */}
                            <div style={{ flex: '1 1 55%', minWidth: 220 }}>
                                <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 8px' }}>
                                    Platform Pass Rate
                                </p>
                                {overviewLoading
                                    ? <div className="skeleton" style={{ height: 52, width: 130, borderRadius: 8 }} />
                                    : <div style={{ fontSize: 52, fontWeight: 800, lineHeight: 1, color: 'var(--color-text-primary)' }}>
                                        {passRatePct.toFixed(1)}<span style={{ fontSize: 28, fontWeight: 600, color: 'var(--color-text-secondary)' }}>%</span>
                                      </div>
                                }
                                <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', margin: '8px 0 0' }}>
                                    Percentage of attempts that passed
                                </p>
                                <PassRateBar value={passRatePct} />
                                <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 28, rowGap: 12, marginTop: 18 }}>
                                    {[
                                        { label: 'Total',  val: overview?.totalAttempts ?? 0, color: 'var(--color-text-primary)' },
                                        { label: 'Passed', val: passed,  color: successColor },
                                        { label: 'Failed', val: failed,  color: dangerColor },
                                    ].map(({ label, val, color }) => (
                                        <div key={label}>
                                            <div style={{ fontSize: 22, fontWeight: 700, color }}>{Number(val).toLocaleString()}</div>
                                            <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginTop: 2, fontWeight: 500 }}>{label}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            {/* Right — Donut */}
                            <div style={{ flex: '1 1 35%', minWidth: 200, display: 'flex', justifyContent: 'center' }}>
                                {overviewLoading
                                    ? <div className="skeleton" style={{ width: 180, height: 180, borderRadius: '50%' }} />
                                    : (
                                        <ResponsiveContainer width={210} height={210}>
                                            <PieChart>
                                                <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={85} dataKey="value" labelLine={false} label={<DonutLabel text={passRatePct.toFixed(1)} />}>
                                                    <Cell fill={successColor} />
                                                    <Cell fill={dangerColor} />
                                                </Pie>
                                                <Legend iconType="circle" iconSize={8} formatter={(v) => <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{v}</span>} />
                                                <Tooltip formatter={(v) => [`${Number(v).toFixed(1)}%`]} contentStyle={{ borderRadius: 8, border: '1px solid var(--color-border)', fontSize: 12 }} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    )
                                }
                            </div>
                        </div>
                    </Card>

                    {/* Top Quizzes */}
                    <Card padding="lg" shadow="sm" className="bg-[var(--color-block-sky)]">
                        <SectionHead title="Top Performing Quizzes" subtitle="By number of attempts" />
                        {overviewLoading ? (
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}><tbody><ShimmerRows cols={6} rows={5} /></tbody></table>
                        ) : (overview?.topQuizzes ?? []).length === 0 ? (
                            <EmptyState icon={<BookOpen size={40} />} title="No quiz data yet" description="Data will appear once students start taking quizzes" />
                        ) : (
                            <div style={{ overflowX: 'auto' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                                    <thead><tr style={{ borderBottom: '1px solid var(--color-border)' }}>{['#','Quiz Title','Attempts','Avg Score','Pass Rate','Status'].map(h => <TH key={h}>{h}</TH>)}</tr></thead>
                                    <tbody>
                                        {(overview?.topQuizzes ?? []).slice(0, 5).map((quiz, i) => (
                                            <TR key={quiz.quizUuid ?? i} label={`Open analytics for ${quiz.title}`} onClick={() => { setSelectedQuizUuid(quiz.quizUuid); setActiveTab('quizzes'); }}>
                                                <TD style={{ color: 'var(--color-text-secondary)', fontWeight: 600 }}>{i + 1}</TD>
                                                <TD>
                                                    <span style={{ fontWeight: 600 }}>{truncateText(quiz.title, 35)}</span>
                                                </TD>
                                                <TD style={{ fontWeight: 700 }}>{quiz.attemptCount ?? 0}</TD>
                                                <TD>{formatPercentage(quiz.avgScore)}</TD>
                                                <TD style={{ minWidth: 130 }}>
                                                    <div>{formatPercentage(quiz.passRate)}</div>
                                                    <MiniBar value={quiz.passRate ?? 0} />
                                                </TD>
                                                <TD>{quiz.status ? <Badge variant={quiz.status === 'DELETED' ? 'danger' : getStatusColor(quiz.status)} size="sm">{quiz.status}</Badge> : <span title="Status could not be loaded">Unknown</span>}</TD>
                                            </TR>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>

                    {/* Recent Attempts */}
                    <Card padding="lg" shadow="sm" className="bg-[var(--color-block-mint)]">
                        <SectionHead
                            title="Recent Attempts"
                            subtitle="Latest 10 submissions across all quizzes"
                            action={
                                <button className="qm-link" onClick={() => setActiveTab('quizzes')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary)', fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 2 }}>
                                    View all <ChevronRight size={14} />
                                </button>
                            }
                        />
                        {overviewLoading ? (
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}><tbody><ShimmerRows cols={6} rows={10} /></tbody></table>
                        ) : (overview?.recentAttempts ?? []).length === 0 ? (
                            <EmptyState icon={<ClipboardList size={36} />} title="No attempts yet" />
                        ) : (
                            <div style={{ overflowX: 'auto' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                                    <thead><tr style={{ borderBottom: '1px solid var(--color-border)' }}>{['Student','Quiz','Score','Result','Time','Submitted'].map(h => <TH key={h}>{h}</TH>)}</tr></thead>
                                    <tbody>
                                        {(overview?.recentAttempts ?? []).map((a, i) => (
                                            <TR key={a.attemptUuid ?? i} label={`Open ${a.studentName}'s attempt`} onClick={a.attemptUuid ? () => navigate(`/admin/attempts/${a.attemptUuid}`) : undefined}>
                                                <TD>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                                        <Avatar name={a.studentName} size="sm" />
                                                        <div style={{ textAlign: 'left', minWidth: 0, maxWidth: 190 }}>
                                                            <div title={a.studentName} style={{ fontWeight: 600, color: 'var(--color-text-primary)', fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.studentName}</div>
                                                            {a.studentEmail && a.studentEmail !== a.studentName && (
                                                                <div title={a.studentEmail} style={{ fontSize: 11, color: 'var(--color-text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 220 }}>{a.studentEmail}</div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </TD>
                                                <TD style={{ minWidth: 130, maxWidth: 220 }}>
                                                    <div>{truncateText(a.quizTitle, 35)}</div>
                                                    <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                                                        {a.attemptNumber != null ? `Attempt #${a.attemptNumber}` : ''}
                                                    </div>
                                                </TD>
                                                <TD style={{ whiteSpace: 'nowrap' }}>
                                                    <div style={{ fontWeight: 600 }}>{formatScore(a.marksObtained, a.totalMarksPossible)}</div>
                                                    <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>{formatPercentage(a.percentage)}</div>
                                                </TD>
                                                <TD><Badge variant={a.isPassed ? 'success' : 'danger'} size="sm">{a.isPassed ? 'Passed' : 'Failed'}</Badge></TD>
                                                <TD style={{ color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>{a.timeTakenSeconds != null ? formatDuration(a.timeTakenSeconds) : '—'}</TD>
                                                <TD style={{ whiteSpace: 'nowrap' }}>
                                                    {a.submittedAt ? (
                                                        <>
                                                            <div>{formatDate(a.submittedAt)}</div>
                                                            <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                                                                {new Date(a.submittedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                                                            </div>
                                                        </>
                                                    ) : '—'}
                                                </TD>
                                            </TR>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>
                </div>
            )}

            {/* ══════════════ TAB 2 — QUIZ ANALYTICS ══════════════ */}
            {activeTab === 'quizzes' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

                    {/* Quiz Selector */}
                    <Card padding="lg" shadow="sm" className="bg-[var(--color-block-blue)]">
                        <SectionHead title="Select a Quiz to Analyze" />
                        <div style={{ position: 'relative', marginBottom: 12 }}>
                            <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)', pointerEvents: 'none' }} />
                            <input
                                type="text"
                                placeholder="Search quizzes..."
                                value={quizSearch}
                                onChange={e => setQuizSearch(e.target.value)}
                                style={{ width: '100%', padding: '9px 12px 9px 36px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 13, outline: 'none', background: 'var(--color-bg-card)', color: 'var(--color-text-primary)', fontFamily: 'inherit' }}
                                onFocus={e => e.target.style.borderColor = 'var(--color-primary)'}
                                onBlur={e  => e.target.style.borderColor = 'var(--color-border)'}
                            />
                        </div>
                        <div className="box-tile" style={{ maxHeight: 240, overflowY: 'auto', border: '1px solid var(--color-border)', borderRadius: 10, background: 'var(--color-bg-muted)' }}>
                            {filteredQuizList.length === 0 ? (
                                <div style={{ padding: 24, textAlign: 'center', color: 'var(--color-text-secondary)', fontSize: 13 }}>No quizzes found</div>
                            ) : filteredQuizList.map((quiz, i) => {
                                const isSel = selectedQuizUuid === quiz.quizUuid;
                                return (
                                    <div key={quiz.quizUuid}
                                        {...pressable(() => { setSelectedQuizUuid(quiz.quizUuid); setAttemptsPage(0); }, `Analyze ${quiz.title}`)}
                                        aria-pressed={isSel}
                                        className={isSel ? undefined : 'qm-row'}
                                        style={{ display: 'flex', flexWrap: 'wrap', rowGap: 6, alignItems: 'center', justifyContent: 'space-between', padding: '11px 16px', cursor: 'pointer', borderBottom: i < filteredQuizList.length - 1 ? '1px solid var(--color-border-soft)' : 'none', background: isSel ? 'var(--color-primary)' : 'transparent', transition: 'background 0.15s' }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: isSel ? 800 : 600, fontSize: 13, color: isSel ? 'var(--color-text-inverse)' : 'var(--color-text-primary)', flex: '1 1 150px', minWidth: 0 }}>
                                            {isSel && <Check size={15} strokeWidth={3} aria-hidden="true" style={{ flexShrink: 0 }} />}
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{quiz.title}</span>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                                            <Badge variant={getStatusColor(quiz.status)} size="sm">{quiz.status}</Badge>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        {!selectedQuizUuid && (
                            <p style={{ marginTop: 14, fontSize: 13, color: 'var(--color-text-secondary)', textAlign: 'center' }}>← Select a quiz above to see its analytics</p>
                        )}
                    </Card>

                    {selectedQuizUuid && (
                        <>
                            {/* Quiz banner */}
                            {quizAnalytics && !quizAnalyticsLoading && (
                                <div style={{ background: 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-deep) 100%)', borderRadius: 12, padding: '16px 24px', color: 'var(--color-text-inverse)' }}>
                                    <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.75 }}>Analyzing</div>
                                    <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{quizAnalytics.quizTitle}</div>
                                </div>
                            )}

                            {/* A. Stats Cards */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
                                <StatCard loading={quizAnalyticsLoading} icon={ClipboardList} label="Total Attempts" value={quizAnalytics?.totalAttempts ?? 0}                  iconBg="var(--color-info-soft)" iconColor={infoColor} toneClass="bg-[var(--color-block-sky)]" />
                                <StatCard loading={quizAnalyticsLoading} icon={TrendingUp}    label="Pass Rate"      value={formatPercentage(quizAnalytics?.passRate)}            iconBg="var(--color-success-soft)" iconColor={successColor} toneClass="bg-[var(--color-block-green)]" />
                                <StatCard loading={quizAnalyticsLoading} icon={BarChart2}     label="Average Score"  value={formatPercentage(quizAnalytics?.averagePercentage ?? quizAnalytics?.averageScore)}        iconBg="var(--color-primary-light)" iconColor={primaryColor} toneClass="bg-[var(--color-block-blue)]" />
                                <StatCard loading={quizAnalyticsLoading} icon={PlayCircle}    label="Avg Time"       value={quizAnalytics?.averageDurationSeconds != null ? formatDuration(quizAnalytics.averageDurationSeconds) : '—'} iconBg="var(--color-warning-soft)" iconColor={warningColor} toneClass="bg-[var(--color-block-amber)]" />
                            </div>

                            {/* B. High / Low */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                                {[
                                    { label: 'Highest Score', val: quizAnalytics?.highestScore, Icon: TrendingUp,   bg: 'var(--color-success-soft)', color: successColor },
                                    { label: 'Lowest Score',  val: quizAnalytics?.lowestScore,  Icon: TrendingDown, bg: 'var(--color-danger-soft)', color: dangerColor  },
                                    // eslint-disable-next-line no-unused-vars -- `Icon` is destructured-renamed; used as <Icon /> in JSX below
                                ].map(({ label, val, Icon, bg, color }) => (
                                    <Card key={label} padding="md" shadow="sm" className={label === 'Highest Score' ? 'bg-[var(--color-block-green)]' : 'bg-[var(--color-block-red)]'}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                            <div style={{ width: 40, height: 40, borderRadius: 10, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                <Icon size={18} style={{ color }} />
                                            </div>
                                            <div>
                                                <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', fontWeight: 500 }}>{label}</div>
                                                {quizAnalyticsLoading
                                                    ? <div className="skeleton" style={{ height: 26, width: 70, marginTop: 4 }} />
                                                    : <div style={{ fontSize: 24, fontWeight: 700, color }}>{formatPercentage(val)}</div>
                                                }
                                            </div>
                                        </div>
                                    </Card>
                                ))}
                            </div>

                            {/* C. Score Distribution */}
                            <Card padding="lg" shadow="sm" className="bg-[var(--color-block-cream)]">
                                <SectionHead title="Score Distribution" subtitle="How scores are spread across attempts" />
                                {quizAnalyticsLoading ? (
                                    <div className="skeleton" style={{ height: 280, borderRadius: 10 }} />
                                ) : scoreDistributionData.length === 0 ? (
                                    <EmptyState icon={<BarChart2 size={36} />} title="No distribution data yet" />
                                ) : (
                                    <ResponsiveContainer width="100%" height={280}>
                                        <BarChart data={scoreDistributionData} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                                            <XAxis dataKey="range" tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} />
                                            <YAxis tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} />
                                            <Tooltip
                                                formatter={(val, _, p) => [`${val} attempts`, `Range: ${p.payload.range}`]}
                                                contentStyle={{ borderRadius: 8, border: '1px solid var(--color-border)', fontSize: 12 }}
                                            />
                                            <Bar dataKey="count" fill={primaryColor} radius={[6, 6, 0, 0]} maxBarSize={52} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                )}
                            </Card>

                            {/* D. Question Accuracy */}
                            <Card padding="lg" shadow="sm" className="bg-[var(--color-block-mint)]">
                                <SectionHead
                                    title="Question-by-Question Accuracy"
                                    subtitle="Hardest questions first"
                                    action={sortedQuestions.length > 0 && !aiQuality ? (
                                        <AiButton loading={aiQualityLoading} onClick={async () => {
                                            setAiQualityLoading(true);
                                            try {
                                                const res = await checkQuizQuality({
                                                    quizTitle: quizAnalytics?.quizTitle,
                                                    questions: sortedQuestions.map((q) => ({
                                                        questionText: q.questionText, correctCount: q.correctCount,
                                                        wrongCount: q.wrongCount, skippedCount: q.skippedCount, accuracyRate: q.accuracyRate,
                                                    })),
                                                });
                                                setAiQuality(res?.data ?? null);
                                            } catch (err) {
                                                toast.error(aiErrorMessage(err));
                                            } finally {
                                                setAiQualityLoading(false);
                                            }
                                        }}>
                                            {aiQualityLoading ? 'Checking questions…' : 'Check questions with AI'}
                                        </AiButton>
                                    ) : null}
                                />
                                {aiQuality && (
                                    <div style={{ marginBottom: 16 }}>
                                        <AiPanel title="Question check" footer="Based only on how students answered. Open a question in the Question Bank to fix it.">
                                            <p style={{ margin: 0 }}>{aiQuality.summary}</p>
                                            {(aiQuality.issues ?? []).length > 0 && (
                                                <ul style={{ margin: '10px 0 0', paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
                                                    {aiQuality.issues.map((it, k) => (
                                                        <li key={k} style={{ background: 'var(--color-bg-card)', border: '2px solid var(--color-border)', borderRadius: 12, padding: '10px 12px' }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                                                                <Badge variant={it.severity === 'HIGH' ? 'danger' : it.severity === 'MEDIUM' ? 'warning' : 'default'} size="sm">
                                                                    {it.severity === 'HIGH' ? 'Fix first' : it.severity === 'MEDIUM' ? 'Worth a look' : 'Minor'}
                                                                </Badge>
                                                                <strong>Q{it.questionNumber}.</strong>
                                                                <span style={{ color: 'var(--color-text-secondary)' }}>{truncateText(it.questionText, 80)}</span>
                                                            </div>
                                                            <div><strong>Problem:</strong> {it.problem}</div>
                                                            <div><strong>Fix:</strong> {it.suggestion}</div>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </AiPanel>
                                    </div>
                                )}
                                {quizAnalyticsLoading ? (
                                    <table style={{ width: '100%', borderCollapse: 'collapse' }}><tbody><ShimmerRows cols={6} rows={5} /></tbody></table>
                                ) : sortedQuestions.length === 0 ? (
                                    <EmptyState icon={<HelpCircle size={36} />} title="No question data yet" description="Data appears after students attempt this quiz" />
                                ) : (
                                    <div style={{ overflowX: 'auto' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                                            <thead><tr style={{ borderBottom: '1px solid var(--color-border)' }}>{['#','Question','Correct','Wrong','Skipped','Accuracy'].map(h => <TH key={h}>{h}</TH>)}</tr></thead>
                                            <tbody>
                                                {sortedQuestions.map((q, i) => (
                                                    <TR key={q.questionUuid ?? i}>
                                                        <TD style={{ color: 'var(--color-text-secondary)', fontWeight: 600 }}>{i + 1}</TD>
                                                        <TD style={{ maxWidth: 280 }}>{truncateText(q.questionText, 50)}</TD>
                                                        <TD style={{ fontWeight: 700, color: successColor }}>{q.correctCount}</TD>
                                                        <TD style={{ fontWeight: 700, color: dangerColor }}>{q.wrongCount}</TD>
                                                        <TD style={{ fontWeight: 700, color: warningColor }}>{q.skippedCount}</TD>
                                                        <TD style={{ minWidth: 120 }}>
                                                            <div style={{ fontWeight: 600 }}>{formatPercentage(q.accuracyRate)}</div>
                                                            <MiniBar value={q.accuracyRate ?? 0} />
                                                        </TD>
                                                    </TR>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </Card>

                            {/* E. Attempts */}
                            <Card padding="lg" shadow="sm" className="bg-[var(--color-block-sky)]">
                                <SectionHead
                                    title="All Attempts"
                                    subtitle={`${attemptsTotalElements} total`}
                                    action={
                                        <button className="qm-link" onClick={() => navigate(`/admin/quizzes/${selectedQuizUuid}/leaderboard`)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary)', fontWeight: 600, fontSize: 13 }}>
                                            View leaderboard
                                        </button>
                                    }
                                />
                                {attemptsLoading ? (
                                    <table style={{ width: '100%', borderCollapse: 'collapse' }}><tbody><ShimmerRows cols={8} rows={10} /></tbody></table>
                                ) : attempts.length === 0 ? (
                                    <EmptyState icon={<ClipboardList size={36} />} title="No attempts yet" />
                                ) : (
                                    <>
                                        <div style={{ overflowX: 'auto' }}>
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                                                <thead><tr style={{ borderBottom: '1px solid var(--color-border)' }}>{['Student','Attempt #','Score','%','Result','Time','Submitted','Flags'].map(h => <TH key={h}>{h}</TH>)}</tr></thead>
                                                <tbody>
                                                    {attempts.map((a, i) => (
                                                        <TR key={a.attemptUuid ?? i} label={`Open ${a.studentName}'s attempt ${a.attemptNumber ?? ''}`} onClick={a.attemptUuid ? () => navigate(`/admin/attempts/${a.attemptUuid}`) : undefined}>
                                                            <TD>
                                                                <div>
                                                                    <div style={{ fontWeight: 600, color: 'var(--color-text-primary)', fontSize: 13 }}>{a.studentName}</div>
                                                                    <div title={a.studentEmail} style={{ fontSize: 11, color: 'var(--color-text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 220 }}>{a.studentEmail}</div>
                                                                </div>
                                                            </TD>
                                                            <TD style={{ color: 'var(--color-text-secondary)' }}>{a.attemptNumber != null ? `#${a.attemptNumber}` : '—'}</TD>
                                                            <TD style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{formatScore(a.marksObtained, a.totalMarksPossible)}</TD>
                                                            <TD>{formatPercentage(a.percentage)}</TD>
                                                            <TD><Badge variant={a.isPassed ? 'success' : 'danger'} size="sm">{a.isPassed ? 'Passed' : 'Failed'}</Badge></TD>
                                                            <TD style={{ whiteSpace: 'nowrap', color: 'var(--color-text-secondary)' }}>{a.timeTakenSeconds != null ? formatDuration(a.timeTakenSeconds) : '—'}</TD>
                                                            <TD style={{ whiteSpace: 'nowrap', color: 'var(--color-text-secondary)' }}>{formatDateTime(a.submittedAt)}</TD>
                                                            <TD>
                                                                {!a.isFlaggedSuspicious && !(a.tabSwitchCount > 0) && (
                                                                    <span style={{ color: 'var(--color-text-muted)' }} aria-label="No flags">—</span>
                                                                )}
                                                                {a.isFlaggedSuspicious && <Badge variant="danger" size="sm">Flagged</Badge>}
                                                                {a.autoSubmitted && a.isFlaggedSuspicious && (
                                                                    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-text-primary)', marginTop: 4, whiteSpace: 'nowrap' }}>
                                                                        Submitted after leaving the tab
                                                                    </div>
                                                                )}
                                                                {a.tabSwitchCount > 0 && (
                                                                    <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginTop: 2, whiteSpace: 'nowrap' }}>
                                                                        {a.tabSwitchCount} tab switch{a.tabSwitchCount !== 1 ? 'es' : ''}
                                                                    </div>
                                                                )}
                                                            </TD>
                                                        </TR>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                        <div style={{ marginTop: 16 }}>
                                            <Pagination currentPage={attemptsPage} totalPages={attemptsTotalPages} onPageChange={p => setAttemptsPage(p)} />
                                        </div>
                                    </>
                                )}
                            </Card>
                        </>
                    )}
                </div>
            )}

            {/* ══════════════ TAB 3 — STUDENT PERFORMANCE ══════════════ */}
            {activeTab === 'students' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

                    {/* Summary */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        <StatCard loading={studentsLoading || overviewLoading} icon={Users}         label="Total Students"    value={overview?.totalStudents ?? studentsTotalElements} onClick={() => navigate('/admin/students')} hint="Open the students list"                       iconBg="var(--color-primary-light)" iconColor={primaryColor} toneClass="bg-[var(--color-block-blue)]" />
                        <StatCard loading={studentsLoading || overviewLoading} icon={TrendingUp}    label="Platform Pass Rate" value={formatPercentage(overview?.platformPassRate)} iconBg="var(--color-success-soft)" iconColor={successColor} toneClass="bg-[var(--color-block-green)]" />
                        <StatCard loading={studentsLoading || overviewLoading} icon={ClipboardList} label="Total Attempts"     value={overview?.totalAttempts ?? 0}                iconBg="var(--color-info-soft)" iconColor={infoColor} toneClass="bg-[var(--color-block-sky)]" />
                    </div>

                    {/* Table */}
                    <Card padding="lg" shadow="sm" className="bg-[var(--color-block-mint)]">
                        <SectionHead
                            title="Student Performance"
                            subtitle={studentFiltersActive
                                ? `${filteredStudents.length} of ${studentsTotalElements} students match`
                                : `${studentsTotalElements} students have taken at least one quiz`}
                        />
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16, alignItems: 'center' }}>
                            <div style={{ position: 'relative', flex: '1 1 240px', minWidth: 0 }}>
                                <Search size={15} aria-hidden="true" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)', pointerEvents: 'none' }} />
                                <input
                                    value={studentSearch}
                                    onChange={(e) => { setStudentSearch(e.target.value); setStudentsPage(0); }}
                                    placeholder="Search by name or email..."
                                    aria-label="Search students"
                                    style={{ width: '100%', height: 40, paddingLeft: 36, paddingRight: 12, border: '2px solid var(--color-border)', borderRadius: 10, fontSize: 14, outline: 'none', background: 'var(--color-bg-card)', color: 'var(--color-text-primary)' }}
                                />
                            </div>
                            <select
                                value={studentFilter}
                                onChange={(e) => { setStudentFilter(e.target.value); setStudentsPage(0); }}
                                aria-label="Filter by pass rate"
                                style={{ height: 40, padding: '0 12px', border: '2px solid var(--color-border)', borderRadius: 10, fontSize: 14, background: 'var(--color-bg-card)', color: 'var(--color-text-primary)', cursor: 'pointer', flex: '1 1 170px', maxWidth: 260 }}
                            >
                                <option value="ALL">All students</option>
                                <option value="STRONG">Strong (pass rate 70%+)</option>
                                <option value="AVERAGE">Average (40–69%)</option>
                                <option value="AT_RISK">Needs help (below 40%)</option>
                            </select>
                            <select
                                value={studentSort}
                                onChange={(e) => { setStudentSort(e.target.value); setStudentsPage(0); }}
                                aria-label="Sort students"
                                style={{ height: 40, padding: '0 12px', border: '2px solid var(--color-border)', borderRadius: 10, fontSize: 14, background: 'var(--color-bg-card)', color: 'var(--color-text-primary)', cursor: 'pointer', flex: '1 1 170px', maxWidth: 260 }}
                            >
                                <option value="RECENT">Sort: latest activity</option>
                                <option value="ATTEMPTS">Sort: most attempts</option>
                                <option value="AVG_HIGH">Sort: highest average</option>
                                <option value="AVG_LOW">Sort: lowest average</option>
                            </select>
                            {studentFiltersActive && (
                                <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={() => { setStudentSearch(''); setStudentFilter('ALL'); setStudentsPage(0); }}>
                                    Clear
                                </Button>
                            )}
                        </div>
                        {studentsLoading ? (
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}><tbody><ShimmerRows cols={8} rows={10} /></tbody></table>
                        ) : students.length === 0 ? (
                            studentFiltersActive
                                ? <EmptyState icon={<Search size={36} />} title="No students match" description="Try a different name, email or filter." />
                                : <EmptyState icon={<Users size={36} />} title="No student data yet" description="Performance data appears once students start taking quizzes" />
                        ) : (
                            <>
                                <div style={{ overflowX: 'auto' }}>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                                        <thead><tr style={{ borderBottom: '1px solid var(--color-border)' }}>{['Student','Attempts','P / F','Avg Score','Best Score','Pass Rate','Last Attempt'].map(h => <TH key={h}>{h}</TH>)}</tr></thead>
                                        <tbody>
                                            {students.map((s, i) => (
                                                <TR key={s.studentUuid ?? i} label={`Open ${s.fullName}`} onClick={s.studentUuid ? () => navigate(`/admin/students/${s.studentUuid}`) : undefined}>
                                                    <TD>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                                            <Avatar name={s.fullName} size="sm" />
                                                            <div style={{ textAlign: 'left' }}>
                                                                <div style={{ fontWeight: 600, color: 'var(--color-text-primary)', fontSize: 13 }}>{s.fullName}</div>
                                                                <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>{s.email}</div>
                                                            </div>
                                                        </div>
                                                    </TD>
                                                    <TD style={{ fontWeight: 700, textAlign: 'center' }}>{s.totalAttempts}</TD>
                                                    <TD>
                                                        <div style={{ display: 'flex', gap: 5 }}>
                                                            <Badge variant="success" size="sm">{s.passCount} P</Badge>
                                                            <Badge variant="danger"  size="sm">{s.failCount} F</Badge>
                                                        </div>
                                                    </TD>
                                                    <TD style={{ minWidth: 110 }}>
                                                        <div style={{ fontWeight: 600 }}>{formatPercentage(s.averageScore)}</div>
                                                        <MiniBar value={s.averageScore ?? 0} />
                                                    </TD>
                                                    <TD style={{ fontWeight: 600, color: successColor }}>{formatPercentage(s.bestScore)}</TD>
                                                    <TD style={{ minWidth: 110 }}>
                                                        <div style={{ fontWeight: 600 }}>{formatPercentage(s.passRate)}</div>
                                                        <MiniBar value={s.passRate ?? 0} />
                                                    </TD>
                                                    <TD style={{ whiteSpace: 'nowrap', color: 'var(--color-text-secondary)' }}>
                                                        {s.lastAttemptAt ? formatDateTime(s.lastAttemptAt) : <span style={{ fontStyle: 'italic', color: 'var(--color-text-muted)' }}>No attempts yet</span>}
                                                    </TD>
                                                </TR>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div style={{ marginTop: 16 }}>
                                    <Pagination currentPage={studentsPage} totalPages={studentsTotalPages} totalElements={filteredStudents.length} onPageChange={p => setStudentsPage(p)} />
                                </div>
                            </>
                        )}
                    </Card>
                </div>
            )}
        </div>
    );
}