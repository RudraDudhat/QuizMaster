import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { getAdminAiStatus, updateAiSettings, aiErrorMessage } from '../../api/ai.api';

/** Admin Settings → AI: is the key set up, and are student AI tools on. */
export default function AiSettingsPanel() {
    const queryClient = useQueryClient();
    const { data, isLoading, isError } = useQuery({ queryKey: ['admin-ai-status'], queryFn: getAdminAiStatus });
    const status = data?.data;

    const toggle = useMutation({
        mutationFn: (on) => updateAiSettings(on),
        onSuccess: (_, on) => {
            toast.success(on ? 'Student AI tools are on.' : 'Student AI tools are off.');
            queryClient.invalidateQueries({ queryKey: ['admin-ai-status'] });
        },
        onError: (err) => toast.error(aiErrorMessage(err, "Couldn't save the setting.")),
    });

    if (isLoading) return <div className="mt-6 skeleton h-40 rounded-2xl" />;
    if (isError || !status) {
        return (
            <div className="mt-6 box-status border-[var(--color-warning)] bg-[var(--color-warning-soft)] p-4 text-sm">
                AI features aren't available right now. Try again in a few minutes. If this keeps happening, contact whoever manages your QuizMaster installation.
            </div>
        );
    }
    const on = !!status.studentFeaturesEnabled;

    return (
        <div className="mt-6 space-y-5 max-w-2xl">
            <div className={`box-status p-4 flex items-start gap-3 ${status.configured ? 'border-[var(--color-success)] bg-[var(--color-success-soft)]' : 'border-[var(--color-warning)] bg-[var(--color-warning-soft)]'}`}>
                {status.configured
                    ? <CheckCircle2 size={20} className="text-[var(--color-success)] shrink-0" aria-hidden="true" />
                    : <AlertTriangle size={20} className="text-[var(--color-warning)] shrink-0" aria-hidden="true" />}
                <div className="text-sm text-[var(--color-text-primary)]">
                    {status.configured ? (
                        <>AI is ready. You have <strong>{status.remainingToday}</strong> AI requests left today.</>
                    ) : (
                        <>AI features aren't switched on for this site yet. Contact whoever manages your QuizMaster installation to set them up.</>
                    )}
                </div>
            </div>

            <div className="box-tile p-4 flex items-start justify-between gap-4">
                <div>
                    <h3 className="text-base font-bold text-[var(--color-text-primary)]">Student AI study tools</h3>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-1">
                        "Explain my answer", study summaries and private practice quizzes. Students never get AI help during a quiz. Turn this off during exams if you like.
                    </p>
                </div>
                <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label="Student AI study tools"
                    disabled={toggle.isPending}
                    onClick={() => toggle.mutate(!on)}
                    style={{ width: 50, height: 28, padding: 0 }}
                    className={`relative shrink-0 rounded-full border-2 border-[var(--color-border)] transition-colors ${on ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-bg-muted)]'}`}
                >
                    <span style={{ position: 'absolute', top: 2, left: on ? 24 : 2, width: 20, height: 20, transition: 'left 0.15s' }}
                        className="rounded-full bg-white border-2 border-[var(--color-border)]" />
                </button>
            </div>

            <p className="text-xs text-[var(--color-text-secondary)]">
                AI requests are handled by Google's Gemini service, which may use what's sent to improve its products. Students are told not to upload personal or exam material.
            </p>
        </div>
    );
}
