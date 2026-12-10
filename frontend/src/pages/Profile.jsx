import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import {
    User as UserIcon,
    Mail,
    Shield,
    Flame,
    Zap,
    CheckCircle2,
    AlertCircle,
    Lock,
    Eye,
    EyeOff,
    Calendar,
    Edit3,
    Pencil,
    Save,
    X,
} from 'lucide-react';
import { getMyProfile, updateMyProfile, changeMyPassword } from '../api/profile.api';
import { getStudentDashboard } from '../api/attempt.api';
import Modal from '../components/common/Modal';
import useAuthStore from '../store/authStore';
import { markSignedOut } from '../utils/returnPath';
import { ROLES } from '../utils/constants';
import { formatDate } from '../utils/formatters';
import Card from '../components/ui/Card';
import Avatar from '../components/ui/Avatar';
import Button from '../components/common/Button';
import Input from '../components/common/Input';
import Textarea from '../components/common/Textarea';
import Badge from '../components/common/Badge';
import { friendlyError } from '../utils/errors';
import PageHeader, { FIELD, CARD } from '../components/layout/PageHeader';

/* ─── Schemas ─────────────────────────────────────── */
const profileSchema = z.object({
    fullName: z
        .string()
        .min(2, 'Name must be at least 2 characters')
        .max(150, 'Name is too long'),
    displayName: z.string().max(100, 'Display name is too long').optional().or(z.literal('')),
    bio: z.string().max(1000, 'Bio is too long').optional().or(z.literal('')),
    profilePictureUrl: z.string().trim().max(2048, 'The link is too long')
        .refine((v) => !v || /^https?:\/\/\S+$/i.test(v), 'Enter a full link that starts with http:// or https://')
        .optional().or(z.literal('')),
});

/** Profile photo from a link, falling back to initials when there is none or it fails to load. */
function Portrait({ url, name, size = 64 }) {
    const [broken, setBroken] = useState(false);
    useEffect(() => { setBroken(false); }, [url]);
    const initials = (name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
    const ok = url && /^https?:\/\//i.test(url.trim()) && !broken;
    return ok ? (
        <img src={url.trim()} alt="Your profile picture" onError={() => setBroken(true)} referrerPolicy="no-referrer"
            style={{ width: size, height: size }} className="flex-none rounded-full border border-[var(--color-border)] object-cover" />
    ) : (
        <span aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.34 }} className="flex flex-none items-center justify-center rounded-full bg-[var(--color-primary-soft)] font-display font-semibold text-[var(--color-primary)]">{initials}</span>
    );
}

const passwordSchema = z
    .object({
        currentPassword: z.string().min(1, 'Current password is required'),
        newPassword: z.string().min(8, 'New password must be at least 8 characters'),
        confirmPassword: z.string().min(1, 'Please confirm your new password'),
    })
    .refine((d) => d.newPassword === d.confirmPassword, {
        message: 'Passwords do not match',
        path: ['confirmPassword'],
    });

/* ─── Stat tile ───────────────────────────────────── */
function StatTile({ icon: Icon, label, value, tone = 'primary' }) {
    const toneMap = {
        primary: { bg: 'var(--color-block-blue)', accent: 'var(--color-primary)' },
        warning: { bg: 'var(--color-block-amber)', accent: 'var(--color-warning)' },
        success: { bg: 'var(--color-block-green)', accent: 'var(--color-success)' },
    };
    const t = toneMap[tone] ?? toneMap.primary;
    return (
        <div
            className="box-card p-4 flex items-center gap-3"
            style={{ background: t.bg }}
        >
            <div
                className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border-2 border-[var(--color-border)]"
                style={{ background: 'var(--color-bg-card)', color: t.accent }}
            >
                <Icon size={18} aria-hidden="true" />
            </div>
            <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--color-text-secondary)] tracking-wide">
                    {label}
                </div>
                <div className="text-lg font-extrabold text-[var(--color-text-primary)]">
                    {value}
                </div>
            </div>
        </div>
    );
}

/* ─── Profile page ────────────────────────────────── */
export default function Profile() {
    const navigate = useNavigate(); // used by the admin-tools "Go to Settings" button
    const queryClient = useQueryClient();
    const { user: storeUser, setAuth, accessToken, clearAuth } = useAuthStore();

    const { data: response, isLoading } = useQuery({
        queryKey: ['my-profile'],
        queryFn: getMyProfile,
        staleTime: 30_000,
    });
    const profile = response?.data;
    // The profile response has no groups; students get them from the home page data (usually cached).
    const isStudentRole = !!response?.data && !(response.data.role === ROLES.ADMIN || response.data.role === ROLES.SUPER_ADMIN);
    const { data: dashRes } = useQuery({ queryKey: ['student-dashboard'], queryFn: getStudentDashboard, enabled: isStudentRole, staleTime: 60_000 });
    const dashGroups = dashRes?.data?.myGroups;
    const isAdmin = profile?.role === ROLES.ADMIN || profile?.role === ROLES.SUPER_ADMIN;

    /* ── Profile form ── */
    const [, setEditing] = useState(false);
    const [picOpen, setPicOpen] = useState(false);
    const [picUrl, setPicUrl] = useState('');
    const [showPw, setShowPw] = useState(false);
    const [showNewPw, setShowNewPw] = useState(false);

    const {
        register,
        handleSubmit,
        reset,
        watch,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(profileSchema),
        defaultValues: { fullName: '', displayName: '', bio: '', profilePictureUrl: '' },
    });

    useEffect(() => {
        if (profile) {
            reset({
                fullName: profile.fullName ?? '',
                displayName: profile.displayName ?? '',
                bio: profile.bio ?? '',
                profilePictureUrl: profile.profilePictureUrl ?? '',
            });
        }
    }, [profile, reset]);

    const updateMut = useMutation({
        mutationFn: (payload) => updateMyProfile(payload),
        onSuccess: (data, variables) => {
            toast.success('Profile updated');
            setEditing(false);
            queryClient.invalidateQueries({ queryKey: ['my-profile'] });
            // Keep authStore in sync so the avatar/name update in the nav bar immediately
            const updated = data?.data;
            if (updated) {
                setAuth(
                    {
                        ...storeUser,
                        fullName: updated.fullName,
                        email: updated.email,
                        role: updated.role,
                        displayName: updated.displayName ?? variables.displayName,
                        profilePictureUrl: updated.profilePictureUrl ?? variables.profilePictureUrl ?? '',
                    },
                    accessToken,
                    localStorage.getItem('refreshToken')
                );
            }
        },
        onError: (err) =>
            toast.error(friendlyError(err, "Couldn't update profile. Try again.")),
    });

    const onSaveProfile = (values) => {
        updateMut.mutate({
            fullName: values.fullName,
            displayName: values.displayName || '',
            bio: values.bio || '',
            profilePictureUrl: values.profilePictureUrl || '',
        });
    };

    /* ── Password form ── */
    const {
        register: registerPw,
        handleSubmit: handleSubmitPw,
        reset: resetPw,
        formState: { errors: pwErrors },
    } = useForm({ resolver: zodResolver(passwordSchema) });

    const pwMut = useMutation({
        mutationFn: (payload) => changeMyPassword(payload),
        onSuccess: () => {
            toast.success('Password updated');
            resetPw();
        },
        onError: (err) =>
            toast.error(friendlyError(err, "Couldn't change password. Try again.")),
    });

    const onChangePw = (values) => {
        pwMut.mutate({
            currentPassword: values.currentPassword,
            newPassword: values.newPassword,
        });
    };

    const nameChanged = (watch('fullName') ?? '').trim() !== (profile?.fullName ?? '') && (watch('fullName') ?? '').trim().length > 0;
    const picValid = !picUrl.trim() || /^https?:\/\/\S+$/i.test(picUrl.trim());
    const openPic = () => { setPicUrl(profile?.profilePictureUrl ?? ''); setPicOpen(true); };
    const savePic = (url) => {
        updateMut.mutate({
            fullName: profile.fullName,
            displayName: profile.displayName || '',
            bio: profile.bio || '',
            profilePictureUrl: url,
        }, { onSuccess: () => setPicOpen(false) });
    };

    /* ── Render ── */
    const logout = () => {
        markSignedOut();
        clearAuth();
        queryClient.clear();
        navigate('/login', { replace: true });
    };

    if (isLoading || !profile) {
        return (
            <div className="flex flex-col gap-5">
                <PageHeader title="Profile" subtitle="Your details and password." />
                <div className="skeleton h-64 max-w-[1000px] rounded-xl" />
            </div>
        );
    }

    const groups = profile.groups ?? profile.groupNames ?? dashGroups ?? [];
    const since = profile.createdAt ? new Date(profile.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : null;
    const roleWord = isAdmin ? 'Admin' : 'Student';
    const field = (id, label, props, error) => (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="font-medium">{label}</label>
            <input id={id} {...props} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined}
                className={`${FIELD} w-full read-only:cursor-default read-only:border-[var(--color-border)] read-only:bg-[var(--color-bg-muted)] read-only:focus:!shadow-none`} />
            {error && <p id={`${id}-err`} className="text-[13px] text-[var(--color-danger)]">{error.message}</p>}
        </div>
    );

    return (
        <div className="flex flex-col gap-5">
            <PageHeader title="Profile" subtitle="Your details and password." />

            <div className="grid max-w-[1000px] items-start gap-6" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))' }}>
                <form onSubmit={handleSubmit(onSaveProfile)} className={`${CARD} flex flex-col gap-[18px] p-6`} noValidate>
                    <div className="flex items-center gap-4">
                        <div className="relative flex-none">
                            <Portrait url={profile.profilePictureUrl} name={profile.fullName || profile.email} />
                            <button type="button" onClick={openPic} aria-label="Change profile picture" title="Change profile picture"
                                className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full border-2 border-[var(--color-bg-card)] bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] before:absolute before:-inset-2.5 before:content-['']">
                                <Pencil size={11} aria-hidden="true" />
                            </button>
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <h2 className="truncate text-lg">{profile.fullName}</h2>
                            <p className="truncate font-medium text-[var(--color-slate)]" title={profile.email}>{profile.email}</p>
                            <p className="text-[13px] text-[var(--color-text-secondary)]">{since ? `${roleWord} since ${since}` : roleWord}</p>
                        </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="pname" className="font-medium">Full name</label>
                        <div className="flex gap-2">
                            <input id="pname" type="text" autoComplete="name" {...register('fullName')} aria-invalid={!!errors.fullName}
                                aria-describedby={errors.fullName ? 'pname-err' : undefined} className={`${FIELD} min-w-0 flex-1`} />
                            <Button type="submit" loading={updateMut.isPending} disabled={!nameChanged}>Save</Button>
                        </div>
                        {errors.fullName && <p id="pname-err" className="text-[13px] text-[var(--color-danger)]">{errors.fullName.message}</p>}
                    </div>
                    {!isAdmin && (
                        <div className="flex flex-col gap-2">
                            <span className="font-medium">Your groups</span>
                            {groups.length > 0 ? (
                                <div className="flex flex-wrap gap-2">
                                    {groups.map((g) => (
                                        <span key={g.groupUuid ?? g.uuid ?? g.name ?? g} className="rounded-lg bg-[var(--color-bg-subtle)] px-3 py-1.5 font-medium text-[var(--color-slate)]">{g.name ?? g.groupName ?? g}</span>
                                    ))}
                                </div>
                            ) : <p>You are not in a group yet.</p>}
                            <p className="text-[13px] text-[var(--color-text-secondary)]">Groups are set by your admin. Only an admin can change your email.</p>
                        </div>
                    )}
                </form>

                <Modal isOpen={picOpen} onClose={() => setPicOpen(false)} title="Profile picture" size="sm"
                    footer={<>
                        {profile.profilePictureUrl && (
                            <Button variant="ghost" className="mr-auto text-[var(--color-danger)]" disabled={updateMut.isPending} onClick={() => savePic('')}>Remove picture</Button>
                        )}
                        <Button variant="outline" onClick={() => setPicOpen(false)}>Cancel</Button>
                        <Button loading={updateMut.isPending} disabled={!picValid || picUrl.trim() === (profile.profilePictureUrl ?? '')} onClick={() => savePic(picUrl.trim())}>Save picture</Button>
                    </>}>
                    <div className="flex flex-col items-center gap-4">
                        <Portrait url={picValid ? picUrl : ''} name={profile.fullName || profile.email} size={96} />
                        <div className="flex w-full flex-col gap-1.5">
                            <label htmlFor="purl" className="font-medium">Picture link</label>
                            <input id="purl" type="url" inputMode="url" autoFocus value={picUrl} onChange={(e) => setPicUrl(e.target.value)}
                                placeholder="https://example.com/photo.jpg" className={`${FIELD} w-full`} aria-invalid={!!picUrl && !picValid} />
                            <p className={`text-[13px] ${picUrl && !picValid ? 'text-[var(--color-danger)]' : 'text-[var(--color-text-secondary)]'}`}>
                                {picUrl && !picValid ? 'Enter a full link that starts with http:// or https://' : 'Paste a link to an image. The preview above updates as you type.'}
                            </p>
                        </div>
                    </div>
                </Modal>

                <div className="flex flex-col gap-5">
                    <form onSubmit={handleSubmitPw(onChangePw)} className={`${CARD} flex flex-col gap-[18px] p-6`} noValidate>
                        <h2 className="text-lg">Change password</h2>
                        {field('pcur', 'Current password', { type: 'password', autoComplete: 'current-password', ...registerPw('currentPassword') }, pwErrors.currentPassword)}
                        {field('pnew', 'New password', { type: 'password', autoComplete: 'new-password', placeholder: 'At least 8 characters', ...registerPw('newPassword') }, pwErrors.newPassword)}
                        {field('pconf', 'New password again', { type: 'password', autoComplete: 'new-password', ...registerPw('confirmPassword') }, pwErrors.confirmPassword)}
                        <Button type="submit" loading={pwMut.isPending} className="self-start">Update password</Button>
                    </form>

                    <section className={`${CARD} flex flex-wrap items-center justify-between gap-4 p-6`}>
                        <div className="flex flex-col gap-0.5">
                            <h2 className="text-lg">Sign out</h2>
                            <p className="text-[var(--color-text-secondary)]">You will need your password to come back.</p>
                        </div>
                        <button type="button" onClick={logout}
                            className="h-11 rounded-[10px] border border-[var(--color-red-line)] bg-[var(--color-bg-card)] px-[18px] font-semibold text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]">
                            Sign out
                        </button>
                    </section>
                </div>
            </div>
        </div>
    );
}
