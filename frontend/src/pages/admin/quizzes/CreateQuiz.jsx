import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { createQuizSchema, quizFormDefaults } from '../../../schemas/quiz';
import { ArrowLeft, X, Lock, Clock, Check, Search, ChevronDown } from 'lucide-react';
import { createQuiz } from '../../../api/quiz.api';
import { getAllCategories } from '../../../api/category.api';
import { getAllTags } from '../../../api/tag.api';
import { getAllGroups } from '../../../api/group.api';
import Button from '../../../components/common/Button';
import Input from '../../../components/common/Input';
import Select from '../../../components/common/Select';
import Textarea from '../../../components/common/Textarea';
import Card from '../../../components/ui/Card';

/* Zod schema lives in src/schemas/quiz.js (shared with EditQuiz) */

/* ─── Toggle switch ─── */
function Toggle({ checked, onChange, label, description }) {
    return (
        <label className="flex items-start gap-3 cursor-pointer group select-none">
            <div className="relative flex-shrink-0 mt-0.5">
                <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={checked}
                    onChange={(e) => onChange(e.target.checked)}
                />
                <div className="w-10 h-[22px] rounded-full bg-gray-200 peer-checked:bg-primary transition-colors duration-200" />
                <div className="absolute top-[3px] left-[3px] w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200 peer-checked:translate-x-[18px]" />
            </div>
            <div>
                <span className="text-sm font-medium text-gray-700 group-hover:text-[var(--color-text-primary)] transition-colors">
                    {label}
                </span>
                {description && (
                    <span className="block text-xs text-gray-400 mt-0.5">{description}</span>
                )}
            </div>
        </label>
    );
}

export default function CreateQuiz() {
    const navigate = useNavigate();

    /* ─── form ─── */
    const {
        register, handleSubmit, watch, setValue,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(createQuizSchema),
        defaultValues: { ...quizFormDefaults, difficulty: 'MEDIUM', quizType: 'EXAM' },
    });

    const watchAll = watch();
    const [moreOpen, setMoreOpen] = useState(false);

    /* ─── tags state ─── */
    const [selectedTagUuids, setSelectedTagUuids] = useState([]);
    const [tagSearch, setTagSearch] = useState('');
    const [tagDropdownOpen, setTagDropdownOpen] = useState(false);
    const [tagSummaryExpanded, setTagSummaryExpanded] = useState(false);

    /* ─── inline category create (removed: now managed via Settings) ─── */

    /* ─── groups state ─── */
    const [selectedGroupUuids, setSelectedGroupUuids] = useState([]);
    const [groupSearch, setGroupSearch] = useState('');
    const [groupDropdownOpen, setGroupDropdownOpen] = useState(false);
    const [groupSummaryExpanded, setGroupSummaryExpanded] = useState(false);

    const groupDropdownRef = useRef(null);
    const tagDropdownRef = useRef(null);

    /* ─── data ─── */

    const { data: catResponse } = useQuery({
        queryKey: ['categories'],
        queryFn: getAllCategories,
        staleTime: 60_000,
    });
    const categories = catResponse?.data ?? [];

    const { data: tagResponse } = useQuery({
        queryKey: ['tags'],
        queryFn: getAllTags,
        staleTime: 60_000,
    });
    const tags = tagResponse?.data ?? [];

    const { data: groupsResponse, isLoading: groupsLoading } = useQuery({
        queryKey: ['groups-all'],
        queryFn: () => getAllGroups({ page: 0, size: 100 }),
        staleTime: 60_000,
    });
    const groups = groupsResponse?.data?.content ?? [];

    const filteredGroups = groups.filter((g) =>
        g.name.toLowerCase().includes(groupSearch.toLowerCase())
    );

    const filteredTags = tags.filter((t) =>
        t.name.toLowerCase().includes(tagSearch.toLowerCase())
    );

    /* ─── mutations ─── */
    const createMut = useMutation({
        mutationFn: (payload) => createQuiz(payload),
        onSuccess: (result) => {
            toast.success('Quiz saved');
            navigate('/admin/quizzes/' + result.data.uuid + '/questions?new=1');
        },
        onError: (err) => {
            const response = err?.response?.data;
            const validationErrors = response?.data;
            const firstFieldError =
                validationErrors && typeof validationErrors === 'object'
                    ? Object.values(validationErrors).find((msg) => typeof msg === 'string' && msg.trim())
                    : null;

            toast.error(firstFieldError || response?.message || 'Failed to create quiz');
        },
    });


    /* ─── submit handlers ─── */
    function buildPayload(data) {
        return {
            title: data.title,
            description: data.description || undefined,
            difficulty: data.difficulty,
            quizType: data.quizType,
            passMarks: data.passMarks !== '' ? Number(data.passMarks) : undefined,
            plannedQuestions: data.plannedQuestions !== '' ? Number(data.plannedQuestions) : undefined,
            plannedMarks: data.plannedMarks !== '' ? Number(data.plannedMarks) : undefined,
            timeLimitSeconds: data.timeLimitSeconds !== '' ? Number(data.timeLimitSeconds) : undefined,
            categoryUuid: data.categoryUuid || undefined,
            tagUuids: selectedTagUuids.length ? selectedTagUuids : undefined,
            maxAttempts: data.maxAttempts !== '' ? Number(data.maxAttempts) : undefined,
            cooldownHours: data.cooldownHours !== '' ? Number(data.cooldownHours) : undefined,
            questionsToServe: data.questionsToServe !== '' ? Number(data.questionsToServe) : undefined,
            shuffleQuestions: data.shuffleQuestions,
            shuffleOptions: data.shuffleOptions,
            showCorrectAnswers: data.showCorrectAnswers,
            showLeaderboard: data.showLeaderboard,
            accessCode: data.accessCode || undefined,
            groupUuids: selectedGroupUuids,
            startsAt: data.startsAt ? new Date(data.startsAt).toISOString() : null,
            expiresAt: data.expiresAt ? new Date(data.expiresAt).toISOString() : null,
        };
    }

    function onSaveDraft(data) {
        createMut.mutate(buildPayload(data));
    }


    /* ─── helpers ─── */
    function toggleTag(id) {
        setSelectedTagUuids((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    }

    useEffect(() => {
        function handleClickOutside(e) {
            if (groupDropdownOpen && groupDropdownRef.current && !groupDropdownRef.current.contains(e.target)) {
                setGroupDropdownOpen(false);
                setGroupSearch('');
            }
            if (tagDropdownOpen && tagDropdownRef.current && !tagDropdownRef.current.contains(e.target)) {
                setTagDropdownOpen(false);
                setTagSearch('');
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [groupDropdownOpen, tagDropdownOpen]);

    const minutes = watchAll.timeLimitSeconds !== '' && watchAll.timeLimitSeconds != null
        ? Math.round((Number(watchAll.timeLimitSeconds) / 60) * 10) / 10 : '';
    const onInvalid = (errs) => {
        const hidden = ['quizType', 'maxAttempts', 'cooldownHours', 'questionsToServe', 'accessCode', 'startsAt', 'expiresAt'];
        if (Object.keys(errs).some((k) => hidden.includes(k))) setMoreOpen(true);
        toast.error('Check the highlighted fields.');
    };
    const saving = createMut.isPending;

    return (
        <div className="max-w-3xl mx-auto space-y-6 pb-8">
            {/* ─── Header ─── */}
            <div className="flex items-center gap-3">
                <button type="button" onClick={() => navigate('/admin/quizzes')} aria-label="Back to quizzes"
                    className="qm-icon-btn p-2 rounded-xl text-[var(--color-text-secondary)]">
                    <ArrowLeft size={20} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Create quiz</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">Set the basics. You'll add questions next.</p>
                </div>
            </div>

            <form onSubmit={handleSubmit(onSaveDraft, onInvalid)} className="space-y-6" noValidate>
                {/* ─── Details ─── */}
                <Card padding="md">
                    <h2 className="text-base font-bold text-[var(--color-text-primary)] mb-4">Quiz details</h2>
                    <div className="space-y-4">
                        <Input label="Title" name="title" placeholder="e.g. JavaScript fundamentals"
                            register={register('title')} error={errors.title?.message} required />
                        <Textarea label="Description" name="description" rows={3}
                            placeholder="What this quiz covers. The AI uses this when drafting questions."
                            register={register('description')} error={errors.description?.message} />
                        <div className="grid sm:grid-cols-2 gap-4">
                            <Select label="Category" name="categoryUuid" placeholder="No category"
                                options={categories.map((c) => ({ value: String(c.uuid), label: c.name }))}
                                register={register('categoryUuid')} error={errors.categoryUuid?.message} />
                            <div>
                                <span className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5">Difficulty</span>
                                <div role="radiogroup" aria-label="Difficulty" className="grid grid-cols-3 gap-2">
                                    {[['EASY', 'Easy'], ['MEDIUM', 'Medium'], ['HARD', 'Hard']].map(([v, label]) => {
                                        const on = watchAll.difficulty === v;
                                        return (
                                            <button key={v} type="button" role="radio" aria-checked={on}
                                                onClick={() => setValue('difficulty', v, { shouldValidate: true })}
                                                className={`rounded-xl border-2 border-[var(--color-border)] py-2 text-sm font-semibold ${on ? 'bg-[var(--color-primary)] text-[var(--color-text-inverse)]' : 'bg-[var(--color-bg-card)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]'}`}>
                                                {label}
                                            </button>
                                        );
                                    })}
                                </div>
                                {errors.difficulty?.message && <p className="mt-1 text-xs text-[var(--color-danger)]">{errors.difficulty.message}</p>}
                            </div>
                        </div>
                    </div>
                </Card>

                {/* ─── Marks and time ─── */}
                <Card padding="md">
                    <h2 className="text-base font-bold text-[var(--color-text-primary)]">Marks and time</h2>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-0.5 mb-4">AI-drafted questions share these marks and fit inside this time.</p>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <Input label="Questions" name="plannedQuestions" type="number" placeholder="e.g. 5"
                            register={register('plannedQuestions')} error={errors.plannedQuestions?.message} required />
                        <Input label="Total marks" name="plannedMarks" type="number" placeholder="e.g. 10"
                            register={register('plannedMarks')} error={errors.plannedMarks?.message} required />
                        <Input label="Pass marks" name="passMarks" type="number" placeholder="Optional"
                            register={register('passMarks')} error={errors.passMarks?.message} />
                        <Input label="Time limit (min)" name="timeLimitMinutes" type="number" placeholder="No limit"
                            prefixIcon={<Clock size={14} />} value={minutes}
                            onChange={(e) => setValue('timeLimitSeconds', e.target.value === '' ? '' : Math.round(Number(e.target.value) * 60), { shouldValidate: true })}
                            error={errors.timeLimitSeconds?.message ? 'At least 1 minute' : undefined} />
                    </div>
                </Card>

                {/* ─── More options (collapsed) ─── */}
                <button type="button" onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen}
                    className="qm-link inline-flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--color-text-primary)]">
                    <ChevronDown size={16} className={`transition-transform ${moreOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                    More options
                    <span className="font-normal text-[var(--color-text-secondary)]">Quiz type, tags, attempts, groups, schedule</span>
                </button>

                {moreOpen && (
                    <Card padding="md">
                        <div className="space-y-5">
                            <Select label="Quiz type" name="quizType"
                                options={[
                                    { value: 'EXAM', label: 'Exam (graded, pass or fail)' },
                                    { value: 'PRACTICE', label: 'Practice (ungraded)' },
                                    { value: 'SURVEY', label: 'Survey (no correct answers)' },
                                ]}
                                register={register('quizType')} error={errors.quizType?.message} />

                            {/* Tags */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                                    Tags
                                </label>
                                <div ref={tagDropdownRef} className="relative">
                                    {/* Trigger */}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setTagDropdownOpen((open) => !open);
                                            setGroupDropdownOpen(false);
                                        }}
                                        className={`w-full min-h-[40px] border rounded-lg px-3 py-2 flex items-center justify-between gap-2 bg-white text-left
                                            ${tagDropdownOpen ? 'ring-1 ring-primary border-primary' : 'border-gray-300 hover:border-[var(--color-primary)]'}
                                        `}
                                    >
                                        <div className="flex flex-wrap gap-1.5 flex-1">
                                            {selectedTagUuids.length === 0 ? (
                                                <span className="text-xs text-gray-400">
                                                    Search and select tags...
                                                </span>
                                            ) : (
                                                selectedTagUuids.map((id) => {
                                                    const tag = tags.find((t) => t.uuid === id);
                                                    if (!tag) return null;
                                                    return (
                                                        <span
                                                            key={id}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--color-bg-muted)] text-secondary border border-[var(--color-border-soft)]"
                                                        >
                                                            {tag.name}
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    toggleTag(id);
                                                                }}
                                                                className="ml-0.5 rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-danger)] transition-colors"
                                                            >
                                                                <X size={10} />
                                                            </button>
                                                        </span>
                                                    );
                                                })
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2 flex-shrink-0">
                                            {selectedTagUuids.length > 0 && (
                                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--color-bg-muted)] text-secondary font-medium">
                                                    {selectedTagUuids.length} selected
                                                </span>
                                            )}
                                            <ChevronDown
                                                size={16}
                                                className={`text-gray-400 transition-transform ${tagDropdownOpen ? 'rotate-180' : ''}`}
                                            />
                                        </div>
                                    </button>

                                    {/* Dropdown panel */}
                                    {tagDropdownOpen && (
                                        <div className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-[280px] flex flex-col">
                                            {/* Search */}
                                            <div className="p-2 border-b border-gray-100">
                                                <Input
                                                    autoFocus
                                                    name="tagSearch"
                                                    placeholder="Search tags..."
                                                    prefixIcon={<Search size={14} />}
                                                    value={tagSearch}
                                                    onChange={(e) => setTagSearch(e.target.value)}
                                                />
                                            </div>

                                            {/* List */}
                                            <div className="flex-1 overflow-y-auto">
                                                {tags.length === 0 && !tagSearch ? (
                                                    <div className="py-6 text-center text-xs text-gray-400">
                                                        No tags available.
                                                    </div>
                                                ) : filteredTags.length === 0 ? (
                                                    <div className="py-4 text-center text-xs text-gray-400">
                                                        No tags found for '{tagSearch}'
                                                    </div>
                                                ) : (
                                                    filteredTags.map((tag) => {
                                                        const selected = selectedTagUuids.includes(tag.uuid);
                                                        return (
                                                            <button
                                                                key={tag.uuid}
                                                                type="button"
                                                                onClick={() => toggleTag(tag.uuid)}
                                                                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[var(--color-primary-soft)]"
                                                            >
                                                                <div className="flex items-center gap-2">
                                                                    <input
                                                                        type="checkbox"
                                                                        readOnly
                                                                        checked={!!selected}
                                                                        className="h-3.5 w-3.5 rounded border-gray-300 text-secondary focus:ring-0"
                                                                    />
                                                                    <span className="text-gray-800">{tag.name}</span>
                                                                </div>
                                                                {selected && (
                                                                    <Check size={14} className="text-secondary" />
                                                                )}
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>

                                            {/* Footer */}
                                            <div className="px-3 py-2 border-t border-gray-100 flex items-center justify-between bg-gray-50">
                                                <span className="text-[11px] text-gray-500">
                                                    {selectedTagUuids.length} tag(s) selected
                                                </span>
                                                <div className="flex items-center gap-2">
                                                    {selectedTagUuids.length > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedTagUuids([])}
                                                            className="text-[11px] text-gray-500 hover:text-[var(--color-text-primary)]"
                                                        >
                                                            Clear all
                                                        </button>
                                                    )}
                                                    <Button
                                                        size="sm"
                                                        onClick={() => setTagDropdownOpen(false)}
                                                    >
                                                        Done
                                                    </Button>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Selected tags summary */}
                                <div className="mt-2">
                                    {selectedTagUuids.length === 0 ? (
                                        <p className="text-xs text-gray-400">No tags selected</p>
                                    ) : (
                                        <div className="flex flex-wrap gap-1.5">
                                            {(tagSummaryExpanded
                                                ? selectedTagUuids
                                                : selectedTagUuids.slice(0, 4)
                                            ).map((id) => {
                                                const tag = tags.find((t) => t.uuid === id);
                                                if (!tag) return null;
                                                return (
                                                    <span
                                                        key={id}
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--color-bg-muted)] text-secondary border border-[var(--color-border-soft)]"
                                                    >
                                                        {tag.name}
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleTag(id)}
                                                            className="ml-0.5 rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-danger)] transition-colors"
                                                        >
                                                            <X size={10} />
                                                        </button>
                                                    </span>
                                                );
                                            })}
                                            {selectedTagUuids.length > 4 && !tagSummaryExpanded && (
                                                <button
                                                    type="button"
                                                    onClick={() => setTagSummaryExpanded(true)}
                                                    className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--color-bg-muted)] text-secondary border border-[var(--color-border-soft)] hover:bg-[var(--color-primary-soft)] transition-colors"
                                                >
                                                    +{selectedTagUuids.length - 4} more
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                            <p className="mt-2 text-xs text-gray-400">
                                Manage tags in{' '}
                                <button
                                    type="button"
                                    onClick={() => navigate('/admin/settings')}
                                    className="underline underline-offset-2 text-primary hover:text-[var(--color-primary-hover)] font-medium"
                                >
                                    Settings → Tags
                                </button>
                            </p>

                            <div className="grid sm:grid-cols-3 gap-4">
                                <Input label="Max attempts" name="maxAttempts" type="number" placeholder="Unlimited"
                                    register={register('maxAttempts')} error={errors.maxAttempts?.message} />
                                <Input label="Wait between attempts (h)" name="cooldownHours" type="number" placeholder="None"
                                    register={register('cooldownHours')} error={errors.cooldownHours?.message} />
                                <Input label="Questions per attempt" name="questionsToServe" type="number" placeholder="All"
                                    register={register('questionsToServe')} error={errors.questionsToServe?.message} />
                            </div>

                            <div className="grid sm:grid-cols-2 gap-4">
                                <Toggle checked={watchAll.shuffleQuestions} onChange={(v) => setValue('shuffleQuestions', v)} label="Shuffle questions" />
                                <Toggle checked={watchAll.shuffleOptions} onChange={(v) => setValue('shuffleOptions', v)} label="Shuffle options" />
                                <Toggle checked={watchAll.showCorrectAnswers} onChange={(v) => setValue('showCorrectAnswers', v)} label="Show correct answers after submitting" />
                                <Toggle checked={watchAll.showLeaderboard} onChange={(v) => setValue('showLeaderboard', v)} label="Show leaderboard" />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                                    Restrict to Groups
                                </label>
                                <p className="text-xs text-gray-400 mb-2">
                                    Only students in selected groups can access this quiz. Leave empty for open access.
                                </p>
                                <div ref={groupDropdownRef} className="relative">
                                    {/* Trigger */}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setGroupDropdownOpen((open) => !open);
                                            setTagDropdownOpen(false);
                                        }}
                                        className={`w-full min-h-[40px] border rounded-lg px-3 py-2 flex items-center justify-between gap-2 bg-white text-left
                                            ${groupDropdownOpen ? 'ring-1 ring-primary border-primary' : 'border-gray-300 hover:border-[var(--color-primary)]'}
                                        `}
                                    >
                                        <div className="flex flex-wrap gap-1.5 flex-1">
                                            {selectedGroupUuids.length === 0 ? (
                                                <span className="text-xs text-gray-400">
                                                    Search and select groups...
                                                </span>
                                            ) : (
                                                selectedGroupUuids.map((id) => {
                                                    const group = groups.find((g) => g.uuid === id);
                                                    if (!group) return null;
                                                    return (
                                                        <span
                                                            key={id}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--color-primary-light)] text-primary border border-[var(--color-primary)]"
                                                        >
                                                            {group.name}
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setSelectedGroupUuids((prev) =>
                                                                        prev.filter((x) => x !== id)
                                                                    );
                                                                }}
                                                                className="ml-0.5 rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-danger)] transition-colors"
                                                            >
                                                                <X size={10} />
                                                            </button>
                                                        </span>
                                                    );
                                                })
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2 flex-shrink-0">
                                            {selectedGroupUuids.length > 0 && (
                                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--color-primary-light)] text-primary font-medium">
                                                    {selectedGroupUuids.length} selected
                                                </span>
                                            )}
                                            <ChevronDown
                                                size={16}
                                                className={`text-gray-400 transition-transform ${groupDropdownOpen ? 'rotate-180' : ''}`}
                                            />
                                        </div>
                                    </button>

                                    {/* Dropdown panel */}
                                    {groupDropdownOpen && (
                                        <div className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-[280px] flex flex-col">
                                            {/* Search */}
                                            <div className="p-2 border-b border-gray-100">
                                                <Input
                                                    autoFocus
                                                    name="groupSearch"
                                                    placeholder="Search groups..."
                                                    prefixIcon={<Search size={14} />}
                                                    value={groupSearch}
                                                    onChange={(e) => setGroupSearch(e.target.value)}
                                                />
                                            </div>

                                            {/* List */}
                                            <div className="flex-1 overflow-y-auto">
                                                {groupsLoading ? (
                                                    <div className="p-3 space-y-2">
                                                        {Array.from({ length: 4 }).map((_, i) => (
                                                            <div
                                                                key={i}
                                                                className="h-9 rounded-md bg-gray-100 animate-pulse"
                                                            />
                                                        ))}
                                                    </div>
                                                ) : groups.length === 0 ? (
                                                    <div className="py-6 text-center text-xs text-gray-400">
                                                        No groups created yet.{' '}
                                                        <button
                                                            type="button"
                                                            onClick={() => navigate('/admin/groups')}
                                                            className="text-primary hover:text-[var(--color-primary-hover)] underline underline-offset-2"
                                                        >
                                                            Create a group →
                                                        </button>
                                                    </div>
                                                ) : filteredGroups.length === 0 ? (
                                                    <div className="py-4 text-center text-xs text-gray-400">
                                                        No groups found
                                                    </div>
                                                ) : (
                                                    filteredGroups.map((group) => {
                                                        const selected = selectedGroupUuids.includes(group.uuid);
                                                        return (
                                                            <button
                                                                key={group.uuid}
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedGroupUuids((prev) =>
                                                                        prev.includes(group.uuid)
                                                                            ? prev.filter((id) => id !== group.uuid)
                                                                            : [...prev, group.uuid]
                                                                    );
                                                                }}
                                                                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[var(--color-primary-soft)]"
                                                            >
                                                                <div className="flex items-center gap-2">
                                                                    <input
                                                                        type="checkbox"
                                                                        readOnly
                                                                        checked={!!selected}
                                                                        className="h-3.5 w-3.5 rounded border-gray-300 text-primary focus:ring-0"
                                                                    />
                                                                    <div className="flex flex-col items-start">
                                                                        <span className="text-gray-800 font-medium">
                                                                            {group.name}
                                                                        </span>
                                                                        <span className="text-[11px] text-gray-400">
                                                                            {group.memberCount ?? 0} members
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                                {selected && (
                                                                    <Check size={14} className="text-primary" />
                                                                )}
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>

                                            {/* Footer */}
                                            <div className="px-3 py-2 border-t border-gray-100 flex items-center justify-between bg-gray-50">
                                                <span className="text-[11px] text-gray-500">
                                                    {selectedGroupUuids.length} group(s) selected
                                                </span>
                                                <div className="flex items-center gap-2">
                                                    {selectedGroupUuids.length > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedGroupUuids([])}
                                                            className="text-[11px] text-gray-500 hover:text-[var(--color-text-primary)]"
                                                        >
                                                            Clear all
                                                        </button>
                                                    )}
                                                    <Button
                                                        size="sm"
                                                        onClick={() => setGroupDropdownOpen(false)}
                                                    >
                                                        Done
                                                    </Button>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Selected groups summary */}
                                <div className="mt-2">
                                    {selectedGroupUuids.length === 0 ? (
                                        <p className="text-xs text-emerald-600 bg-emerald-50 inline-flex items-center px-2 py-0.5 rounded-full">
                                            🌐 Open access — available to all students
                                        </p>
                                    ) : (
                                        <div className="flex flex-wrap gap-1.5 items-center">
                                            {(groupSummaryExpanded
                                                ? selectedGroupUuids
                                                : selectedGroupUuids.slice(0, 3)
                                            ).map((id) => {
                                                const group = groups.find((g) => g.uuid === id);
                                                if (!group) return null;
                                                return (
                                                    <span
                                                        key={id}
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--color-primary-light)] text-primary border border-[var(--color-primary)]"
                                                    >
                                                        {group.name}
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setSelectedGroupUuids((prev) =>
                                                                    prev.filter((x) => x !== id)
                                                                )
                                                            }
                                                            className="ml-0.5 rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-danger)] transition-colors"
                                                        >
                                                            <X size={10} />
                                                        </button>
                                                    </span>
                                                );
                                            })}
                                            {selectedGroupUuids.length > 3 && !groupSummaryExpanded && (
                                                <button
                                                    type="button"
                                                    onClick={() => setGroupSummaryExpanded(true)}
                                                    className="text-[11px] text-primary hover:text-[var(--color-primary-hover)] underline underline-offset-2"
                                                >
                                                    View all
                                                </button>
                                            )}
                                            {selectedGroupUuids.length >= 4 && (
                                                <span className="text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                                                    🔒 Restricted to {selectedGroupUuids.length} groups
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <Input label="Access code" name="accessCode" placeholder="Optional"
                                prefixIcon={<Lock size={14} />}
                                register={register('accessCode')} error={errors.accessCode?.message} />

                            <div className="grid sm:grid-cols-2 gap-4">
                                <Input label="Available from" name="startsAt" type="datetime-local" hint="Empty: available right away"
                                    register={register('startsAt')} error={errors.startsAt?.message} />
                                <Input label="Available until" name="expiresAt" type="datetime-local" hint="Empty: no end date"
                                    register={register('expiresAt')} error={errors.expiresAt?.message} />
                            </div>
                        </div>
                    </Card>
                )}

                {/* ─── Actions ─── */}
                <div className="flex items-center justify-end gap-3">
                    <Button type="button" variant="ghost" onClick={() => navigate('/admin/quizzes')} disabled={saving}>Cancel</Button>
                    <Button type="submit" loading={saving}>Save and add questions</Button>
                </div>
            </form>
        </div>
    );
}
