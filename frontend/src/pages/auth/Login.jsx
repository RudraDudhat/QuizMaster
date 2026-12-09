import { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import AuthShell from '../../components/layout/AuthShell';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { Mail, Lock, Eye, EyeOff, BookOpen, CheckCircle2 } from 'lucide-react';
import useAuthStore from '../../store/authStore';
import { login as loginApi } from '../../api/auth.api';
import { consumeLandingPath, consumeSessionExpiredNotice, peekLandingPath } from '../../utils/returnPath';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import { SparkleIcon } from '../../components/common/Decorations';
import { friendlyError } from '../../utils/errors';

const schema = z.object({
    email: z.string().min(1, 'Email is required').email('Enter a valid email'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
});

export default function Login() {
    const navigate = useNavigate();
    const location = useLocation();
    const { isAuthenticated, user, setAuth } = useAuthStore();
    const [showPw, setShowPw] = useState(false);
    const [loading, setLoading] = useState(false);

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm({ resolver: zodResolver(schema), mode: 'onTouched' });

    // The page a route guard bounced the user from, if any.
    const from = location.state?.from ?? null;

    useEffect(() => {
        if (isAuthenticated && user?.role) {
            navigate(peekLandingPath(user.role, user.email, from), { replace: true });
        }
    }, [isAuthenticated, user, navigate, from]);

    // Tell the user why they are looking at the login page again.
    useEffect(() => {
        if (consumeSessionExpiredNotice()) {
            toast('Your session expired. Log in to continue where you left off.', { id: 'session-expired' });
        }
    }, []);

    const onSubmit = async (values) => {
        setLoading(true);
        try {
            const response = await loginApi({ email: values.email, password: values.password });
            // Backend wraps all responses in ApiResponse<T>, so response.data is the AuthResponse
            const authData = response.data;
            const user = { fullName: authData.fullName, email: authData.email, role: authData.role };
            setAuth(user, authData.accessToken, authData.refreshToken);
            useAuthStore.getState().refreshUser();
            toast.success(`Welcome back, ${authData.fullName}!`);
            // Back to where they were before the session ended, else the dashboard.
            navigate(consumeLandingPath(authData.role, authData.email, from), { replace: true });
        } catch (err) {
            if (err.response?.status === 401) toast.error('Invalid email or password');
            else toast.error(friendlyError(err, 'Something went wrong. Try again.'));
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell title="Sign in" footer={<>New here? <Link to="/register" className="font-medium">Create an account</Link></>}>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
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
                        placeholder="Enter your password"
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
                    <div className="text-right mt-1.5">
                        <Link to="/forgot-password" className="text-xs text-[var(--color-primary)] hover:underline font-semibold">
                            Forgot password?
                        </Link>
                    </div>
                </div>

                <Button type="submit" fullWidth loading={loading}>
                    Sign In
                </Button>
            </form>
        </AuthShell>
    );
}
