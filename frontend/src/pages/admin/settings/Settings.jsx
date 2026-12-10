import { useState, useMemo, useRef, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { Folder, Tag as TagIcon, Search, AlertCircle, Trash2, Edit3, MoreVertical, ChevronDown, Settings as SettingsIcon } from 'lucide-react';

import { getAllCategories, createCategory, updateCategory, deleteCategory, getCategoryQuizzes } from '../../../api/category.api';
import { Link } from 'react-router-dom';
import { getAllTags, createTag, updateTag, deleteTag, getTagUsage } from '../../../api/tag.api';
import Dropdown from '../../../components/ui/Dropdown';
import { formatDate, formatDateTime, truncateText } from '../../../utils/formatters';

import Tabs from '../../../components/ui/Tabs';
import AiSettingsPanel from '../../../components/ai/AiSettingsPanel';
import PageHeader from '../../../components/layout/PageHeader';
import Card from '../../../components/ui/Card';
import Button from '../../../components/common/Button';
import Input from '../../../components/common/Input';
import Textarea from '../../../components/common/Textarea';
import Badge from '../../../components/common/Badge';
import EmptyState from '../../../components/common/EmptyState';
import Modal from '../../../components/common/Modal';
import Pagination from '../../../components/common/Pagination';
import useClientPagination from '../../../hooks/useClientPagination';
import { friendlyError } from '../../../utils/errors';

const categorySchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(100, 'Name must be at most 100 characters'),
    description: z.string().max(500, 'Description must be at most 500 characters').optional().or(z.literal('')),
});

const tagSchema = z.object({
    name: z.string().min(1, 'Name is required').max(80, 'Name must be at most 80 characters'),
});

const STATUS_WORD = { PUBLISHED: 'Published', DRAFT: 'Draft', SCHEDULED: 'Scheduled', ARCHIVED: 'Closed', CLOSED: 'Closed' };

/** A collapsible list inside the details window: the quizzes (or questions) that use this item. */
function UsageList({ label, count, items, loading, render }) {
    const [open, setOpen] = useState(false);
    const boxRef = useRef(null);
    // The list floats over the rows above it, so the window keeps its size.
    useEffect(() => {
        if (!open) return undefined;
        const away = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
        const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
        document.addEventListener('mousedown', away);
        document.addEventListener('keydown', esc, true);
        return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc, true); };
    }, [open]);
    return (
        <div ref={boxRef} className="relative border-b border-[var(--color-border-soft)] last:border-b-0">
            <button type="button" aria-expanded={open} disabled={!count} onClick={() => setOpen((o) => !o)}
                className="grid w-full grid-cols-[130px_1fr_20px] items-center gap-3 py-2.5 text-left disabled:cursor-default">
                <span className="text-[var(--color-text-secondary)]">{label}</span>
                <span className="font-medium">{count}</span>
                {count > 0 && <ChevronDown size={16} aria-hidden="true" className={`text-[var(--color-text-secondary)] transition-transform ${open ? 'rotate-180' : ''}`} />}
            </button>
            {open && (
                <div className="absolute bottom-full left-0 right-0 z-20 mb-1 max-h-52 overflow-y-auto rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-[0_12px_32px_-12px_rgba(20,32,43,0.25)]">
                    {loading ? <div className="skeleton m-2 h-16 rounded-md" /> : items.length === 0
                        ? <p className="px-3 py-2.5 text-[var(--color-text-secondary)]">Could not load the list.</p>
                        : items.map(render)}
                </div>
            )}
        </div>
    );
}

/** Three-dot menu for a category or tag row. */
function RowMenu({ name, onEdit, onDelete }) {
    return (
        <Dropdown
            trigger={<button type="button" aria-label={`Actions for ${name}`} className="qm-icon-btn inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg-card)] text-[var(--color-text-primary)]"><MoreVertical size={16} /></button>}
            items={[
                { label: 'Edit', icon: <Edit3 size={14} />, onClick: onEdit },
                { divider: true },
                { label: 'Delete', icon: <Trash2 size={14} />, danger: true, onClick: onDelete },
            ]}
        />
    );
}

export default function Settings() {
    const [activeTab, setActiveTab] = useState('categories');

    const [catDeleteModal, setCatDeleteModal] = useState({
        open: false,
        uuid: null,
        name: '',
        quizCount: 0,
    });
    const [catEditModal, setCatEditModal] = useState({
        open: false,
        uuid: null,
        name: '',
        description: '',
    });

    const [tagDeleteModal, setTagDeleteModal] = useState({
        open: false,
        uuid: null,
        name: '',
        quizCount: 0,
        questionCount: 0,
    });
    const [tagEditModal, setTagEditModal] = useState({ open: false, uuid: null, name: '' });
    const [detail, setDetail] = useState(null);
    const { data: usageRes, isLoading: usageLoading } = useQuery({
        queryKey: ['settings-usage', detail?.kind, detail?.item?.uuid],
        queryFn: () => (detail.kind === 'tag' ? getTagUsage(detail.item.uuid) : getCategoryQuizzes(detail.item.uuid)),
        enabled: !!detail,
        staleTime: 30_000,
    });
    const usageQuizzes = (detail?.kind === 'tag' ? usageRes?.data?.quizzes : usageRes?.data) ?? [];
    const usageQuestions = usageRes?.data?.questions ?? [];
    const [showUnusedOnly, setShowUnusedOnly] = useState(false);
    const [tagSearch, setTagSearch] = useState('');

    const {
        register: registerCategory,
        handleSubmit: handleSubmitCategory,
        reset: resetCategoryForm,
        formState: { errors: categoryErrors, isSubmitting: categorySubmitting },
    } = useForm({
        resolver: zodResolver(categorySchema),
        defaultValues: { name: '', description: '' },
    });

    const {
        register: registerTag,
        handleSubmit: handleSubmitTag,
        reset: resetTagForm,
        formState: { errors: tagErrors, isSubmitting: tagSubmitting },
    } = useForm({
        resolver: zodResolver(tagSchema),
        defaultValues: { name: '' },
    });

    const {
        data: catResponse,
        isLoading: catLoading,
        refetch: refetchCats,
    } = useQuery({
        queryKey: ['admin-categories'],
        queryFn: getAllCategories,
        staleTime: 30_000,
    });
    const categories = catResponse?.data ?? [];

    const {
        data: tagResponse,
        isLoading: tagLoading,
        refetch: refetchTags,
    } = useQuery({
        queryKey: ['admin-tags'],
        queryFn: getAllTags,
        staleTime: 30_000,
    });
    const allTags = tagResponse?.data ?? [];

    const filteredTags = useMemo(
        () =>
            allTags
                .filter((t) =>
                    showUnusedOnly ? t.quizCount === 0 && t.questionCount === 0 : true
                )
                .filter((t) =>
                    t.name.toLowerCase().includes(tagSearch.toLowerCase())
                ),
        [allTags, showUnusedOnly, tagSearch]
    );

    // Both lists arrive in one response; show them a page at a time.
    const [catSearch, setCatSearch] = useState('');
    const filteredCategories = useMemo(() => {
        const q = catSearch.trim().toLowerCase();
        if (!q) return categories;
        return categories.filter((c) => c.name?.toLowerCase().includes(q) || c.description?.toLowerCase().includes(q));
    }, [categories, catSearch]);
    const catPager = useClientPagination(filteredCategories, 10);
    const tagPager = useClientPagination(filteredTags, 15);

    const createCategoryMut = useMutation({
        mutationFn: ({ name, slug, description }) => createCategory({ name, slug, description }),
        onSuccess: () => {
            toast.success('Category created!');
            refetchCats();
            resetCategoryForm();
        },
        onError: (error) => {
            toast.error(friendlyError(error, "Couldn't create category. Try again."));
        },
    });

    const updateCategoryMut = useMutation({
        mutationFn: ({ uuid, name, slug, description }) => updateCategory(uuid, { name, slug, description }),
        onSuccess: () => {
            toast.success('Category updated!');
            refetchCats();
            setCatEditModal({ open: false, uuid: null, name: '', description: '' });
        },
        onError: (error) => {
            toast.error(friendlyError(error, "Couldn't update category. Try again."));
        },
    });

    const deleteCategoryMut = useMutation({
        mutationFn: ({ uuid }) => deleteCategory(uuid),
        onSuccess: () => {
            toast.success('Category deleted!');
            refetchCats();
            setCatDeleteModal({ open: false, uuid: null, name: '', quizCount: 0 });
        },
        onError: (error) => {
            toast.error(
                friendlyError(error, "Couldn't delete category. Try again.")
            );
        },
    });

    const createTagMut = useMutation({
        mutationFn: ({ name }) => createTag({ name }),
        onSuccess: () => {
            toast.success('Tag created!');
            refetchTags();
            resetTagForm();
        },
        onError: (error) => {
            toast.error(friendlyError(error, "Couldn't create tag. Try again."));
        },
    });

    const updateTagMut = useMutation({
        mutationFn: ({ uuid, name }) => updateTag(uuid, { name }),
        onSuccess: () => {
            toast.success('Tag renamed');
            refetchTags();
            setTagEditModal({ open: false, uuid: null, name: '' });
        },
        onError: (err) => toast.error(friendlyError(err, 'The tag could not be renamed. Try again.')),
    });

    const deleteTagMut = useMutation({
        mutationFn: ({ uuid }) => deleteTag(uuid),
        onSuccess: () => {
            toast.success('Tag deleted!');
            refetchTags();
            setTagDeleteModal({
                open: false,
                uuid: null,
                name: '',
                quizCount: 0,
                questionCount: 0,
            });
        },
        onError: (error) => {
            toast.error(friendlyError(error, "Couldn't delete this tag. It may still be used by questions or quizzes."));
        },
    });

    const onCreateCategory = (values) => {
        const name = values.name.trim();
        // The server needs a unique web-address version of the name.
        const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100) || 'category';
        const taken = new Set(categories.map((c) => c.slug));
        let slug = base;
        for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
        createCategoryMut.mutate({
            name,
            slug,
            description: values.description || '',
        });
    };

    const onCreateTag = (values) => {
        createTagMut.mutate({ name: values.name.trim() });
    };

    const onSaveCategoryEdit = () => {
        const { uuid, name, description } = catEditModal;
        if (!uuid || !name.trim()) return;
        const current = categories.find((c) => c.uuid === uuid);
        updateCategoryMut.mutate({
            uuid,
            slug: current?.slug || name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
            name: name.trim(),
            description: description || '',
        });
    };

    const tabs = [
        {
            key: 'categories',
            label: 'Categories',
            count: categories.length,
        },
        {
            key: 'tags',
            label: 'Tags',
            count: allTags.length,
        },
        {
            key: 'ai',
            label: 'AI',
        },
    ];

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Settings" subtitle="Categories, tags and AI tools." />

            <div>
                <Tabs
                    tabs={tabs}
                    activeTab={activeTab}
                    onChange={setActiveTab}
                    variant="underline"
                />

                {activeTab === 'categories' && (
                    <div className="mt-6 grid gap-6 lg:grid-cols-[0.38fr_0.62fr] [&>*]:min-w-0">
                        <Card padding="md">
                            <h2 className="text-sm font-semibold text-gray-900 mb-1 flex items-center gap-2">
                                <Folder size={16} className="text-primary" />
                                Add New Category
                            </h2>
                            <p className="text-xs text-gray-500 mb-4">
                                Organize your quizzes into logical groups.
                            </p>

                            <form
                                className="space-y-4"
                                onSubmit={handleSubmitCategory(onCreateCategory)}
                            >
                                <Input
                                    label="Category Name"
                                    name="name"
                                    placeholder="e.g. Programming, Science..."
                                    prefixIcon={<Folder size={14} />}
                                    required
                                    register={registerCategory('name')}
                                    error={categoryErrors.name?.message}
                                />

                                <Textarea
                                    label="Description"
                                    name="description"
                                    rows={2}
                                    placeholder="Optional description..."
                                    register={registerCategory('description')}
                                    error={categoryErrors.description?.message}
                                />

                                <Button
                                    type="submit"
                                    variant="primary"
                                    fullWidth
                                    loading={createCategoryMut.isPending || categorySubmitting}
                                >
                                    Add Category
                                </Button>
                            </form>
                        </Card>

                        <Card padding="md">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h2 className="text-sm font-semibold text-gray-900">
                                        All Categories
                                    </h2>
                                    <p className="text-xs text-gray-500">
                                        {catSearch ? `${filteredCategories.length} of ${categories.length} categories` : `${categories.length} categories total`}
                                    </p>
                                </div>
                            </div>
                            {categories.length > 0 && (
                                <div className="mb-4">
                                    <Input name="catSearch" placeholder="Search categories" prefixIcon={<Search size={16} />}
                                        value={catSearch} onChange={(e) => setCatSearch(e.target.value)} aria-label="Search categories" />
                                </div>
                            )}

                            {catLoading ? (
                                <div className="space-y-2">
                                    {Array.from({ length: 5 }).map((_, i) => (
                                        <div
                                            key={i}
                                            className="h-10 rounded-lg bg-gray-100 animate-pulse"
                                        />
                                    ))}
                                </div>
                            ) : categories.length === 0 ? (
                                <EmptyState
                                    icon={<Folder size={40} />}
                                    title="No categories yet"
                                    description="Add your first category above"
                                />
                            ) : filteredCategories.length === 0 ? (
                                <p className="py-6 text-center text-[var(--color-text-secondary)]">No category matches "{catSearch}".</p>
                            ) : (
                                <div className="relative overflow-x-auto lg:overflow-visible">
                                    <table className="w-full min-w-[480px] text-left text-sm [&_td:first-child]:pl-3 [&_th:first-child]:pl-3 [&_td:last-child]:pr-3 [&_th:last-child]:pr-3 [&_td]:py-2.5">
                                        <thead>
                                            <tr className="border-b border-gray-100 text-xs text-gray-500">
                                                <th className="py-2 pr-4 font-medium">Name</th>
                                                <th className="py-2 pr-4 font-medium">
                                                    Description
                                                </th>
                                                <th className="whitespace-nowrap py-2 pr-4 font-medium text-center">
                                                    Used in
                                                </th>
                                                <th className="py-2 pr-4 font-medium">
                                                    Created
                                                </th>
                                                <th className="w-12 py-2 font-medium"><span className="sr-only">Actions</span></th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {catPager.pageItems.map((category) => (
                                                <tr
                                                    key={category.uuid}
                                                    onClick={(e) => { if (!e.target.closest('button:not([data-open]), a, [role="menu"]')) setDetail({ kind: 'category', item: category }); }}
                                                    className="qm-row cursor-pointer border-b border-gray-50 last:border-0 [&>td:first-child]:rounded-l-[10px] [&>td:last-child]:rounded-r-[10px]"
                                                >
                                                    <td className="py-2 pr-4 align-top">
                                                        <button type="button" data-open className="text-left font-semibold text-gray-900 hover:underline"
                                                            aria-label={`Show details for ${category.name}`}>
                                                            {category.name}
                                                        </button>
                                                    </td>
                                                    <td className="py-2 pr-4 align-top text-xs text-gray-700">
                                                        {category.description
                                                            ? truncateText(
                                                                  category.description,
                                                                  40
                                                              )
                                                            : '—'}
                                                    </td>
                                                    <td className="py-2 pr-4 align-top text-center">
                                                        <div className="flex items-center justify-center">
                                                            {category.quizCount > 0 ? (
                                                                <Badge variant="info" size="sm">
                                                                    {category.quizCount}{' '}
                                                                    quizzes
                                                                </Badge>
                                                            ) : (
                                                                <Badge variant="default" size="sm">
                                                                    Unused
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="py-2 pr-4 align-top text-xs text-gray-600 whitespace-nowrap">
                                                        {formatDate(category.createdAt)}
                                                    </td>
                                                    <td className="w-12 py-1 align-middle text-right">
                                                        <RowMenu name={category.name}
                                                            onEdit={() => setCatEditModal({ open: true, uuid: category.uuid, name: category.name, description: category.description || '' })}
                                                            onDelete={() => setCatDeleteModal({ open: true, uuid: category.uuid, name: category.name, quizCount: category.quizCount ?? 0 })} />
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                    <Pagination
                                        currentPage={catPager.page}
                                        totalPages={catPager.totalPages}
                                        totalElements={catPager.totalElements}
                                        onPageChange={catPager.setPage}
                                    />
                                </div>
                            )}
                        </Card>
                    </div>
                )}

                {activeTab === 'tags' && (
                    <div className="mt-6 grid gap-6 lg:grid-cols-[0.38fr_0.62fr] [&>*]:min-w-0">
                        <Card padding="md">
                            <h2 className="text-sm font-semibold text-gray-900 mb-1 flex items-center gap-2">
                                <TagIcon size={16} className="text-primary" />
                                Add New Tag
                            </h2>
                            <p className="text-xs text-gray-500 mb-4">
                                Create reusable tags for quizzes and questions.
                            </p>

                            <form
                                className="space-y-4"
                                onSubmit={handleSubmitTag(onCreateTag)}
                            >
                                <Input
                                    label="Tag Name"
                                    name="name"
                                    placeholder="e.g. javascript, c++, arrays..."
                                    prefixIcon={<TagIcon size={14} />}
                                    required
                                    register={registerTag('name')}
                                    error={tagErrors.name?.message}
                                />
                                <p className="text-xs text-gray-400">
                                    Special characters like +, # are supported
                                </p>

                                <Button
                                    type="submit"
                                    variant="primary"
                                    fullWidth
                                    loading={createTagMut.isPending || tagSubmitting}
                                >
                                    Add Tag
                                </Button>
                            </form>
                        </Card>

                        <Card padding="md">
                            <div className="flex flex-col gap-3">
                                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                                    <Input
                                        name="tagSearch"
                                        placeholder="Search tags..."
                                        prefixIcon={<Search size={14} />}
                                        value={tagSearch}
                                        onChange={(e) => setTagSearch(e.target.value)}
                                    />
                                    <label className="inline-flex items-center gap-2 text-xs text-gray-700">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setShowUnusedOnly((prev) => !prev)
                                            }
                                            className={`relative inline-flex h-5 w-9 items-center rounded-full border transition-colors ${
                                                showUnusedOnly
                                                    ? 'bg-primary border-primary'
                                                    : 'bg-gray-200 border-gray-300'
                                            } hover:ring-2 hover:ring-[var(--color-primary-soft)]`}
                                        >
                                            <span
                                                className={`inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform ${
                                                    showUnusedOnly
                                                        ? 'translate-x-4'
                                                        : 'translate-x-0.5'
                                                }`}
                                            />
                                        </button>
                                        <span>Unused only</span>
                                    </label>
                                </div>

                                <p className="text-xs text-gray-500">
                                    {filteredTags.length} tags
                                    {showUnusedOnly ? ' (unused only)' : ''}
                                </p>
                            </div>

                            {tagLoading ? (
                                <div className="mt-4 space-y-2">
                                    {Array.from({ length: 8 }).map((_, i) => (
                                        <div
                                            key={i}
                                            className="h-10 rounded-lg bg-gray-100 animate-pulse"
                                        />
                                    ))}
                                </div>
                            ) : filteredTags.length === 0 ? (
                                <div className="mt-4">
                                    <EmptyState
                                        icon={<TagIcon size={40} />}
                                        title="No tags found"
                                        description={
                                            showUnusedOnly
                                                ? 'No unused tags. All tags are in use!'
                                                : 'Add your first tag above'
                                        }
                                    />
                                </div>
                            ) : (
                                <div className="relative mt-4 overflow-x-auto lg:overflow-visible">
                                    <table className="w-full min-w-[480px] text-left text-sm [&_td:first-child]:pl-3 [&_th:first-child]:pl-3 [&_td:last-child]:pr-3 [&_th:last-child]:pr-3 [&_td]:py-2.5">
                                        <thead>
                                            <tr className="border-b border-gray-100 text-xs text-gray-500">
                                                <th className="py-2 pr-4 font-medium">Name</th>
                                                <th className="whitespace-nowrap py-2 pr-4 font-medium text-center">
                                                    Quizzes
                                                </th>
                                                <th className="whitespace-nowrap py-2 pr-4 font-medium text-center">
                                                    Questions
                                                </th>
                                                <th className="py-2 pr-4 font-medium">
                                                    Status
                                                </th>
                                                <th className="w-12 py-2 font-medium"><span className="sr-only">Actions</span></th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {tagPager.pageItems.map((tag) => (
                                                <tr
                                                    key={tag.uuid}
                                                    onClick={(e) => { if (!e.target.closest('button:not([data-open]), a, [role="menu"]')) setDetail({ kind: 'tag', item: tag }); }}
                                                    className="qm-row cursor-pointer border-b border-gray-50 last:border-0 [&>td:first-child]:rounded-l-[10px] [&>td:last-child]:rounded-r-[10px]"
                                                >
                                                    <td className="py-2 pr-4 align-top">
                                                        <button type="button" data-open className="text-left font-semibold text-gray-900 hover:underline"
                                                            aria-label={`Show details for ${tag.name}`}>
                                                            {tag.name}
                                                        </button>
                                                    </td>
                                                    <td className="py-2 pr-4 align-top text-center">
                                                        <div className="flex items-center justify-center">
                                                            {tag.quizCount > 0 ? (
                                                                <Badge variant="info" size="sm">
                                                                    {tag.quizCount} quizzes
                                                                </Badge>
                                                            ) : (
                                                                <Badge variant="default" size="sm">
                                                                    —
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="py-2 pr-4 align-top text-center">
                                                        <div className="flex items-center justify-center">
                                                            {tag.questionCount > 0 ? (
                                                                <Badge variant="info" size="sm">
                                                                    {tag.questionCount} questions
                                                                </Badge>
                                                            ) : (
                                                                <Badge variant="default" size="sm">
                                                                    —
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="py-2 pr-4 align-top">
                                                        {tag.quizCount === 0 &&
                                                        tag.questionCount === 0 ? (
                                                            <Badge variant="warning" size="sm">
                                                                Unused
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="success" size="sm">
                                                                In use
                                                            </Badge>
                                                        )}
                                                    </td>
                                                    <td className="w-12 py-1 align-middle text-right">
                                                        <RowMenu name={tag.name}
                                                            onEdit={() => setTagEditModal({ open: true, uuid: tag.uuid, name: tag.name })}
                                                            onDelete={() => setTagDeleteModal({ open: true, uuid: tag.uuid, name: tag.name, quizCount: tag.quizCount ?? 0, questionCount: tag.questionCount ?? 0 })} />
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                    <Pagination
                                        currentPage={tagPager.page}
                                        totalPages={tagPager.totalPages}
                                        totalElements={tagPager.totalElements}
                                        onPageChange={tagPager.setPage}
                                    />
                                </div>
                            )}
                        </Card>
                    </div>
                )}

                {activeTab === 'ai' && <div className="mt-6"><AiSettingsPanel /></div>}
            </div>

            <Modal
                isOpen={!!detail}
                onClose={() => setDetail(null)}
                title={detail?.kind === 'tag' ? 'Tag details' : 'Category details'}
                size="sm"
                footer={detail && <>
                    <Button variant="ghost" onClick={() => setDetail(null)}>Close</Button>
                    <Button variant="outline" onClick={() => {
                        const it = detail.item;
                        if (detail.kind === 'tag') setTagEditModal({ open: true, uuid: it.uuid, name: it.name });
                        else setCatEditModal({ open: true, uuid: it.uuid, name: it.name, description: it.description || '' });
                        setDetail(null);
                    }}>Edit</Button>
                </>}
            >
                {detail && (() => {
                    const it = detail.item;
                    const isTag = detail.kind === 'tag';
                    const used = isTag ? (it.quizCount ?? 0) + (it.questionCount ?? 0) : (it.quizCount ?? 0);
                    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
                    const rows = isTag ? [
                        ['Name', it.name],
                        ['Web name', it.slug],
                        ['Status', used > 0 ? 'In use, so it cannot be deleted' : 'Not used yet'],
                    ] : [
                        ['Name', it.name],
                        ['Description', it.description || 'No description'],
                        ['Web name', it.slug],
                        ['Parent category', it.parentName],
                        ['Created', it.createdAt ? formatDateTime(it.createdAt) : null],
                        ['Last changed', it.updatedAt ? formatDateTime(it.updatedAt) : null],
                        ['Status', used > 0 ? 'In use, so it cannot be deleted' : 'Not used yet'],
                    ];
                    return (
                        <dl className="m-0 flex flex-col">
                            {rows.filter(([, v]) => v != null && v !== '').map(([k, v]) => (
                                <div key={k} className="grid grid-cols-[130px_1fr] gap-3 border-b border-[var(--color-border-soft)] py-2.5 last:border-b-0">
                                    <dt className="text-[var(--color-text-secondary)]">{k}</dt>
                                    <dd className="m-0 break-words font-medium">{v}</dd>
                                </div>
                            ))}
                            <UsageList label="Quizzes" count={it.quizCount ?? 0} items={usageQuizzes} loading={usageLoading}
                                render={(q) => (
                                    <Link key={q.uuid} to={`/admin/quizzes/${q.uuid}/edit`} onClick={() => setDetail(null)}
                                        className="qm-row flex items-center justify-between gap-3 border-b border-[var(--color-border-soft)] px-3 py-2.5 text-[var(--color-text-primary)] no-underline last:border-b-0 hover:text-[var(--color-text-primary)]">
                                        <span className="truncate font-medium">{q.title}</span>
                                        <span className="flex-none rounded-lg bg-[var(--color-bg-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--color-slate)]">{STATUS_WORD[q.status] ?? q.status}</span>
                                    </Link>
                                )} />
                            {isTag && (
                                <UsageList label="Questions" count={it.questionCount ?? 0} items={usageQuestions} loading={usageLoading}
                                    render={(q) => (
                                        <p key={q.uuid} className="truncate border-b border-[var(--color-border-soft)] px-3 py-2.5 last:border-b-0" title={q.text}>{q.text}</p>
                                    )} />
                            )}
                        </dl>
                    );
                })()}
            </Modal>

            <Modal
                isOpen={tagEditModal.open}
                onClose={() => setTagEditModal({ open: false, uuid: null, name: '' })}
                title="Rename tag"
                size="sm"
                footer={<>
                    <Button variant="ghost" onClick={() => setTagEditModal({ open: false, uuid: null, name: '' })}>Cancel</Button>
                    <Button loading={updateTagMut.isPending}
                        onClick={() => {
                            const name = tagEditModal.name.trim();
                            if (!name) { toast.error('Enter a tag name.'); return; }
                            updateTagMut.mutate({ uuid: tagEditModal.uuid, name });
                        }}>Save</Button>
                </>}
            >
                <Input label="Tag name" name="tagEditName" value={tagEditModal.name} maxLength={50}
                    onChange={(e) => setTagEditModal((prev) => ({ ...prev, name: e.target.value }))} />
            </Modal>

            <Modal
                isOpen={catEditModal.open}
                onClose={() =>
                    setCatEditModal({
                        open: false,
                        uuid: null,
                        name: '',
                        description: '',
                    })
                }
                title="Edit Category"
                size="sm"
                footer={
                    <>
                        <Button
                            variant="outline"
                            onClick={() =>
                                setCatEditModal({
                                    open: false,
                                    uuid: null,
                                    name: '',
                                    description: '',
                                })
                            }
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="primary"
                            loading={updateCategoryMut.isPending}
                            onClick={onSaveCategoryEdit}
                        >
                            Save
                        </Button>
                    </>
                }
            >
                <div className="space-y-4 p-4 rounded-xl bg-[var(--color-block-cream)] border-2 border-[var(--color-border)] shadow-brutal-xs">
                    <Input
                        label="Category Name"
                        name="editCategoryName"
                        required
                        value={catEditModal.name}
                        onChange={(e) =>
                            setCatEditModal((prev) => ({
                                ...prev,
                                name: e.target.value,
                            }))
                        }
                    />
                    <Textarea
                        label="Description"
                        name="editCategoryDescription"
                        rows={2}
                        value={catEditModal.description}
                        onChange={(e) =>
                            setCatEditModal((prev) => ({
                                ...prev,
                                description: e.target.value,
                            }))
                        }
                    />
                </div>
            </Modal>

            <Modal
                isOpen={catDeleteModal.open}
                onClose={() =>
                    setCatDeleteModal({
                        open: false,
                        uuid: null,
                        name: '',
                        quizCount: 0,
                    })
                }
                title="Delete Category"
                size="sm"
                footer={
                    catDeleteModal.quizCount > 0
                        ? (
                            <Button
                                variant="primary"
                                onClick={() =>
                                    setCatDeleteModal({
                                        open: false,
                                        uuid: null,
                                        name: '',
                                        quizCount: 0,
                                    })
                                }
                            >
                                Got it
                            </Button>
                        )
                        : (
                            <>
                                <Button
                                    variant="outline"
                                    onClick={() =>
                                        setCatDeleteModal({
                                            open: false,
                                            uuid: null,
                                            name: '',
                                            quizCount: 0,
                                        })
                                    }
                                >
                                    Cancel
                                </Button>
                                <Button
                                    variant="danger"
                                    loading={deleteCategoryMut.isPending}
                                    onClick={() =>
                                        deleteCategoryMut.mutate({
                                            uuid: catDeleteModal.uuid,
                                        })
                                    }
                                >
                                    Delete
                                </Button>
                            </>
                        )
                }
            >
                {catDeleteModal.quizCount > 0 ? (
                    <div className="flex flex-col items-center text-center gap-3">
                        <div className="w-16 h-16 rounded-2xl bg-[var(--color-block-amber)] border-2 border-[var(--color-border)] shadow-brutal-xs flex items-center justify-center">
                            <AlertCircle size={40} className="text-[var(--color-warning)]" />
                        </div>
                        <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                            Cannot Delete
                        </h3>
                        <p className="text-sm text-[var(--color-text-secondary)]">
                            &apos;{catDeleteModal.name}&apos; is used in{' '}
                            {catDeleteModal.quizCount} quiz(zes). Reassign those
                            quizzes to a different category before deleting.
                        </p>
                    </div>
                ) : (
                    <div className="flex flex-col items-center text-center gap-3">
                        <div className="w-16 h-16 rounded-2xl bg-[var(--color-block-red)] border-2 border-[var(--color-border)] shadow-brutal-xs flex items-center justify-center">
                            <Trash2 size={40} className="text-[var(--color-danger)]" />
                        </div>
                        <p className="text-sm text-[var(--color-text-secondary)]">
                            Are you sure you want to delete:
                        </p>
                        <p className="text-base font-bold text-[var(--color-text-primary)]">
                            {catDeleteModal.name}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted)]">
                            This action cannot be undone.
                        </p>
                    </div>
                )}
            </Modal>

            <Modal
                isOpen={tagDeleteModal.open}
                onClose={() =>
                    setTagDeleteModal({
                        open: false,
                        uuid: null,
                        name: '',
                        quizCount: 0,
                        questionCount: 0,
                    })
                }
                title="Delete Tag"
                size="sm"
                footer={
                    tagDeleteModal.quizCount > 0 || tagDeleteModal.questionCount > 0
                        ? (
                            <Button
                                variant="primary"
                                onClick={() =>
                                    setTagDeleteModal({
                                        open: false,
                                        uuid: null,
                                        name: '',
                                        quizCount: 0,
                                        questionCount: 0,
                                    })
                                }
                            >
                                Got it
                            </Button>
                        )
                        : (
                            <>
                                <Button
                                    variant="outline"
                                    onClick={() =>
                                        setTagDeleteModal({
                                            open: false,
                                            uuid: null,
                                            name: '',
                                            quizCount: 0,
                                            questionCount: 0,
                                        })
                                    }
                                >
                                    Cancel
                                </Button>
                                <Button
                                    variant="danger"
                                    loading={deleteTagMut.isPending}
                                    onClick={() =>
                                        deleteTagMut.mutate({
                                            uuid: tagDeleteModal.uuid,
                                        })
                                    }
                                >
                                    Delete
                                </Button>
                            </>
                        )
                }
            >
                {tagDeleteModal.quizCount > 0 ||
                tagDeleteModal.questionCount > 0 ? (
                    <div className="flex flex-col items-center text-center gap-3">
                        <div className="w-16 h-16 rounded-2xl bg-[var(--color-block-amber)] border-2 border-[var(--color-border)] shadow-brutal-xs flex items-center justify-center">
                            <AlertCircle size={40} className="text-[var(--color-warning)]" />
                        </div>
                        <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                            Cannot Delete
                        </h3>
                        <p className="text-sm text-[var(--color-text-secondary)]">
                            &apos;{tagDeleteModal.name}&apos; is currently used in{' '}
                            {tagDeleteModal.quizCount} quiz(zes) and{' '}
                            {tagDeleteModal.questionCount} question(s). Remove it
                            from those first.
                        </p>
                    </div>
                ) : (
                    <div className="flex flex-col items-center text-center gap-3">
                        <div className="w-16 h-16 rounded-2xl bg-[var(--color-block-red)] border-2 border-[var(--color-border)] shadow-brutal-xs flex items-center justify-center">
                            <Trash2 size={40} className="text-[var(--color-danger)]" />
                        </div>
                        <p className="text-sm text-[var(--color-text-secondary)]">
                            Are you sure you want to delete tag:
                        </p>
                        <p className="text-base font-bold text-[var(--color-text-primary)]">
                            {tagDeleteModal.name}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted)]">
                            This action cannot be undone.
                        </p>
                    </div>
                )}
            </Modal>
        </div>
    );
}

