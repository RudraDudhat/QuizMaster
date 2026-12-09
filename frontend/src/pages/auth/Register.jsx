import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import AuthShell from '../../components/layout/AuthShell';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { Mail, Lock, Eye, EyeOff, User, BookOpen, CheckCircle2 } from 'lucide-react';
import useAuthStore from '../../store/authStore';
import { register as registerApi } from '../../api/auth.api';
import { ROLES } from '../../utils/constants';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import { SparkleIcon } from '../../components/common/Decorations';
import { friendlyError } from '../../utils/errors';

const schema = z
    .object({
        fullName: z.string().min(2, 'Name must be at least 2 characters').max(100, 'Name is too long').transform((v) => v.trim()),
        email: z.string().min(1, 'Email is required').email('Enter a valid email'),
        password: z
            .string()
            .min(8, 'Password must be at least 8 characters')
            .regex(/[A-Z]/, 'Must contain at least 1 uppercase letter')
            .regex(/[0-9]/, 'Must contain at least 1 number'),
        confirmPassword: z.string().min(1, 'Please confirm your password'),
    })
    .refine((d) => d.password === d.confirmPassword, {
        message: 'Passwords do not match',
        path: ['confirmPassword'],
    });

/* password‑strength helpers */
const criteria = [
    { test: (p) => p.length >= 8, label: '8+ characters' },
    { test: (p) => /[A-Z]/.test(p), label: 'Uppercase letter' },
    { test: (p) => /[0-9]/.test(p), label: 'Number' },
    { test: (p) => /[!@#$%^&*]/.test(p), label: 'Special character' },
];
const strengthMeta = [
    { label: 'Weak', color: 'bg-[var(--color-danger)]', text: 'text-[var(--color-danger)]' },
    { label: 'Weak', color: 'bg-[var(--color-danger)]', text: 'text-[var(--color-danger)]' },
    { label: 'Fair', color: 'bg-[var(--color-warning)]', text: 'text-[var(--color-warning)]' },
    { label: 'Good', color: 'bg-[var(--color-info)]', text: 'text-[var(--color-info)]' },
    { label: 'Strong', color: 'bg-[var(--color-success)]', text: 'text-[var(--color-success)]' },
];

function PasswordStrength({ password = '' }) {
    const met = criteria.filter((c) => c.test(password)).length;
    if (!password) return null;
    const meta = strengthMeta[met];
    return (
        <div className="mt-2.5 space-y-1.5">
            <div className="flex gap-1">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${i < met ? meta.color : 'bg-[var(--color-border-muted)]'}`} />
                ))}
            </div>
            <p className={`text-xs font-medium ${meta.text}`}>Password strength: {meta.label}</p>
        </div>
    );
}

export default function Register() {
    const navigate = useNavigate();
    const { isAuthenticated, user } = useAuthStore();
    const [showPw, setShowPw] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [loading, setLoading] = useState(false);

    const {
        register,
        handleSubmit,
        watch,
        formState: { errors },
    } = useForm({ resolver: zodResolver(schema), mode: 'onTouched' });

    const watchedPw = watch('password', '');

    useEffect(() => {
        if (isAuthenticated) {
            const r = user?.role;
            if (r === ROLES.ADMIN || r === ROLES.SUPER_ADMIN) navigate('/admin/dashboard', { replace: true });
            else navigate('/student/dashboard', { replace: true });
        }
    }, [isAuthenticated, user, navigate]);

    const onSubmit = async (values) => {
        setLoading(true);
        try {
            await registerApi({ fullName: values.fullName, email: values.email, password: values.password });
            toast.success('Account created! Please sign in.');
            navigate('/login');
        } catch (err) {
            const status = err.response?.status;
            if (status === 409) toast.error('An account with this email already exists');
            else if (status === 400) toast.error(friendlyError(err, "Couldn't create your account. Check your details and try again."));
            else toast.error('Something went wrong. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell title="Create an account" footer={<>Already have an account? <Link to="/login" className="font-medium">Sign in</Link></>}>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                <Input
                    label="Full name"
                    name="fullName"
                    placeholder="John Smith"
                    prefixIcon={<User size={18} />}
                    register={register('fullName')}
                    error={errors.fullName?.message}
                />

                <Input
                    label="Email"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    prefixIcon={<Mail size={18} />}
                    register={register('email')}
                    error={errors.email?.message}
                />

                <div>
                    <Input
                        label="Password"
                        name="password"
                        type={showPw ? 'text' : 'password'}
                        placeholder="Create a password (min 8 characters)"
                        prefixIcon={<Lock size={18} />}
                        suffixIcon={
                            <button
                                type="button"
                                onClick={() => setShowPw((p) => !p)}
                                aria-label={showPw ? 'Hide password' : 'Show password'}
                                aria-pressed={showPw}
                                className="cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] p-0.5 -mr-0.5"
                            >
                                {showPw ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                            </button>
                        }
                        register={register('password')}
                        error={errors.password?.message}
                    />
                    <PasswordStrength password={watchedPw} />
                </div>

                <Input
                    label="Confirm password"
                    name="confirmPassword"
                    type={showConfirm ? 'text' : 'password'}
                    placeholder="Repeat your password"
                    prefixIcon={<Lock size={18} />}
                    suffixIcon={
                        <button
                            type="button"
                            onClick={() => setShowConfirm((p) => !p)}
                            aria-label={showConfirm ? 'Hide password' : 'Show password'}
                            aria-pressed={showConfirm}
                            className="cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] p-0.5 -mr-0.5"
                        >
                            {showConfirm ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                        </button>
                    }
                    register={register('confirmPassword')}
                    error={errors.confirmPassword?.message}
                />

                <Button type="submit" fullWidth loading={loading}>
                    Create account
                </Button>
            </form>
        </AuthShell>
    );
}
