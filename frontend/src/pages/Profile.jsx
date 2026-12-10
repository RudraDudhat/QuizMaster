import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { Edit3, Save, X } from 'lucide-react';
import { getMyProfile, updateMyProfile, changeMyPassword } from '../api/profile.api';
import useAuthStore from '../store/authStore';
import { markSignedOut } from '../utils/returnPath';
import { ROLES } from '../utils/constants';
import Avatar from '../components/ui/Avatar';
import Button from '../components/common/Button';
import { friendlyError } from '../utils/errors';
import PageHeader, { FIELD, CARD } from '../components/layout/PageHeader';

/* ─── Schemas ─────────────────────────────────────── */
const profileSchema = z.object({
    fullName: z
        .string()
        .min(2, 'Name must be at least 2 characters')
        .max(150, 'Name is too long'),
    profilePictureUrl: z.string().max(2048).optional().or(z.literal('')),
});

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

/* ─── Profile page ────────────────────────────────── */
export default function Profile() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { user: storeUser, setAuth, accessToken, clearAuth } = useAuthStore();

    const { data: response, isLoading } = useQuery({
        queryKey: ['my-profile'],
        queryFn: getMyProfile,
        staleTime: 30_000,
    });
    const profile = response?.data;
    const isAdmin = profile?.role === ROLES.ADMIN || profile?.role === ROLES.SUPER_ADMIN;

    /* ── Profile form ── */
    const [editing, setEditing] = useState(false);
    const {
        register,
        handleSubmit,
        reset,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(profileSchema),
        defaultValues: { fullName: '', profilePictureUrl: '' },
    });

    useEffect(() => {
        if (profile) {
            reset({
                fullName: profile.fullName ?? '',
                profilePictureUrl: profile.profilePictureUrl ?? '',
            });
        }
    }, [profile, reset]);

    const updateMut = useMutation({
        mutationFn: (payload) => updateMyProfile(payload),
        onSuccess: (responseData, variables) => {
            toast.success('Profile updated');
            setEditing(false);
            queryClient.invalidateQueries({ queryKey: ['my-profile'] });

            // Keep the avatar and name in the page header in sync with the saved profile.
            const updated = responseData?.data ?? {};
            const token = accessToken ?? localStorage.getItem('accessToken');
            if (token) {
                setAuth(
                    {
                        ...storeUser,
                        ...updated,
                        fullName: updated.fullName ?? variables.fullName,
                        email: updated.email ?? storeUser?.email ?? profile?.email,
                        role: updated.role ?? storeUser?.role ?? profile?.role,
                        displayName: updated.displayName ?? variables.displayName ?? profile?.displayName,
                        profilePictureUrl: updated.profilePictureUrl ?? variables.profilePictureUrl,
                    },
                    token,
                    localStorage.getItem('refreshToken')
                );
            }
        },
        onError: (err) =>
            toast.error(friendlyError(err, "Couldn't update profile. Try again.")),
    });

    const onSaveProfile = (values) => {
        if (!editing) return;
        updateMut.mutate({
            fullName: values.fullName,
            displayName: profile.displayName ?? '',
            bio: profile.bio ?? '',
            profilePictureUrl: values.profilePictureUrl || '',
        });
    };

    const onCancelEdit = () => {
        reset({
            fullName: profile.fullName ?? '',
            profilePictureUrl: profile.profilePictureUrl ?? '',
        });
        updateMut.reset();
        setEditing(false);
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

    /* ── Render ── */
    const logout = () => {
        markSignedOut();
        clearAuth();
        queryClient.clear();
        navigate('/login', { replace: true });
    };

    if (isLoading || !profile) {
        return (
            <div className="flex flex-col gap-6">
                <PageHeader title="Profile" subtitle="Your details and password." />
                <div className="skeleton h-64 max-w-[1000px] rounded-xl" />
            </div>
        );
    }

    const groups = profile.groups ?? profile.groupNames ?? [];
    const since = profile.createdAt
        ? new Date(profile.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
        : null;
    const roleWord = isAdmin ? 'Admin' : 'Student';
    const field = (id, label, props, error) => (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="font-medium">{label}</label>
            <input
                id={id}
                {...props}
                aria-invalid={!!error}
                aria-describedby={error ? `${id}-err` : undefined}
                className={`${FIELD} w-full disabled:bg-[var(--color-bg-muted)] disabled:text-[var(--color-text-secondary)] read-only:bg-[var(--color-bg-muted)] read-only:text-[var(--color-text-secondary)]`}
            />
            {error && <p id={`${id}-err`} className="text-[13px] text-[var(--color-danger)]">{error.message}</p>}
        </div>
    );

    return (
        <div className="flex flex-col gap-6">
            <PageHeader title="Profile" subtitle="Your details and password." />

            <div className="grid max-w-[1000px] items-start gap-6" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))' }}>
                <form onSubmit={handleSubmit(onSaveProfile)} className={`${CARD} flex flex-col gap-[18px] p-6`} noValidate>
                    <div className="flex items-center gap-4">
                        <Avatar src={profile.profilePictureUrl || undefined} name={profile.fullName} size="xl" />
                        <div className="flex min-w-0 flex-col gap-0.5">
                            <h2 className="truncate text-lg">{profile.fullName}</h2>
                            <p className="text-[var(--color-text-secondary)]">{since ? `${roleWord} since ${since}` : roleWord}</p>
                        </div>
                    </div>
                    {field('pname', 'Full name', {
                        type: 'text',
                        autoComplete: 'name',
                        ...register('fullName'),
                        readOnly: !editing || updateMut.isPending,
                    }, errors.fullName)}
                    {field('pemail', 'Email', {
                        type: 'email',
                        value: profile.email ?? '',
                        disabled: true,
                        readOnly: true,
                    })}
                    {field('purl', 'Profile picture URL', {
                        type: 'url',
                        autoComplete: 'url',
                        placeholder: 'https://example.com/profile.jpg',
                        ...register('profilePictureUrl'),
                        readOnly: !editing || updateMut.isPending,
                    }, errors.profilePictureUrl)}
                    <p className="-mt-3 text-[13px] text-[var(--color-text-secondary)]">
                        Paste a direct image URL. Leave it blank to use your initials.
                    </p>
                    {!isAdmin && (
                        <div className="flex flex-col gap-2">
                            <span className="font-medium">Your groups</span>
                            {groups.length > 0 ? (
                                <div className="flex flex-wrap gap-2">
                                    {groups.map((g) => (
                                        <span key={g.uuid ?? g.name ?? g} className="rounded-lg bg-[var(--color-bg-subtle)] px-3 py-1.5 font-medium text-[var(--color-slate)]">{g.name ?? g}</span>
                                    ))}
                                </div>
                            ) : <p>You are not in a group yet.</p>}
                            <p className="text-[13px] text-[var(--color-text-secondary)]">Groups are set by your admin. Your email can only be changed by an admin too.</p>
                        </div>
                    )}
                    <div className="flex flex-wrap items-center gap-3">
                        {editing ? (
                            <>
                                <Button
                                    type="submit"
                                    loading={updateMut.isPending}
                                    className="self-start"
                                    icon={<Save size={16} />}
                                >
                                    Update profile
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={updateMut.isPending}
                                    onClick={onCancelEdit}
                                    className="self-start"
                                    icon={<X size={16} />}
                                >
                                    Cancel
                                </Button>
                            </>
                        ) : (
                            <Button
                                type="button"
                                onClick={() => {
                                    updateMut.reset();
                                    setEditing(true);
                                }}
                                className="self-start"
                                icon={<Edit3 size={16} />}
                            >
                                Edit profile
                            </Button>
                        )}
                    </div>
                </form>

                <div className="flex flex-col gap-6">
                    <form onSubmit={handleSubmitPw(onChangePw)} className={`${CARD} flex flex-col gap-[18px] p-6`} noValidate>
                        <h2 className="text-lg">Change password</h2>
                        {field('pcur', 'Current password', { type: 'password', autoComplete: 'current-password', ...registerPw('currentPassword') }, pwErrors.currentPassword)}
                        {field('pnew', 'New password', { type: 'password', autoComplete: 'new-password', placeholder: 'At least 8 characters', ...registerPw('newPassword') }, pwErrors.newPassword)}
                        {field('pconf', 'New password again', { type: 'password', autoComplete: 'new-password', ...registerPw('confirmPassword') }, pwErrors.confirmPassword)}
                        <Button type="submit" variant="outline" loading={pwMut.isPending} className="self-start">Update password</Button>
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
