import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Check, AlertTriangle } from 'lucide-react';
import { getAdminAiStatus, updateAiSettings, aiErrorMessage } from '../../api/ai.api';
import Button from '../common/Button';

const CARD = 'rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)]';

/** Admin Settings, AI tab: is AI working, and are the student AI tools on. */
export default function AiSettingsPanel() {
    const queryClient = useQueryClient();
    const { data, isLoading, isError, isFetching, refetch, dataUpdatedAt } = useQuery({ queryKey: ['admin-ai-status'], queryFn: getAdminAiStatus });
    const status = data?.data;

    const toggle = useMutation({
        mutationFn: (on) => updateAiSettings(on),
        onSuccess: (_, on) => {
            toast.success(on ? 'Student AI tools are on.' : 'Student AI tools are off.');
            queryClient.invalidateQueries({ queryKey: ['admin-ai-status'] });
        },
        onError: (err) => toast.error(aiErrorMessage(err, 'The setting could not be saved.')),
    });

    if (isLoading) return <div className="skeleton h-40 max-w-[860px] rounded-xl" />;

    const ok = !isError && !!status?.configured;
    const on = !!status?.studentFeaturesEnabled;
    const checked = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;

    return (
        <div className="flex max-w-[860px] flex-col gap-4">
            <section className={`${CARD} flex flex-wrap items-center justify-between gap-4 p-5`} role="status">
                <div className="flex items-center gap-3.5">
                    <span aria-hidden="true" className={`flex h-10 w-10 flex-none items-center justify-center rounded-[10px] ${ok ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]' : 'bg-[var(--color-warning-soft)] text-[var(--color-amber-text)]'}`}>
                        {ok ? <Check size={20} /> : <AlertTriangle size={20} />}
                    </span>
                    <div className="flex flex-col gap-0.5">
                        <h2 className="text-base">{ok ? 'AI status: working' : isError ? 'AI status: not reachable' : 'AI status: not set up'}</h2>
                        <p className="text-[var(--color-text-secondary)]">
                            {ok
                                ? `${checked ? `Last checked at ${checked}. ` : ''}${status.remainingToday != null ? `${status.remainingToday} AI requests left for you today.` : ''}`
                                : isError
                                    ? 'Try again in a few minutes. If this keeps happening, contact whoever manages this installation.'
                                    : 'Contact whoever manages this installation to set up the AI key.'}
                        </p>
                    </div>
                </div>
                <Button variant="outline" loading={isFetching} onClick={() => refetch()}>Check again</Button>
            </section>

            {status && (
                <section className={`${CARD} flex flex-wrap items-center justify-between gap-4 p-5`}>
                    <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-0.5">
                        <h2 className="text-base">Student AI tools</h2>
                        <p className="text-[var(--color-text-secondary)]">
                            Practice quizzes, study from notes, Explain with AI and the study summary. Turning this off hides them from every student. Students never get AI help during a quiz.
                        </p>
                    </div>
                    <div className="flex flex-none items-center gap-2.5">
                        <span className="font-medium" aria-hidden="true">{on ? 'On' : 'Off'}</span>
                        <button type="button" role="switch" aria-checked={on} aria-label="Student AI tools" disabled={toggle.isPending}
                            onClick={() => toggle.mutate(!on)}
                            style={{ width: 52, height: 30, padding: 0 }}
                            className={`relative rounded-full ${on ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-text-muted)]'}`}>
                            <span style={{ position: 'absolute', top: 3, left: on ? 25 : 3, width: 24, height: 24, transition: 'left 0.15s' }} className="rounded-full bg-white" />
                        </button>
                    </div>
                </section>
            )}

            <p className="text-[13px] text-[var(--color-text-secondary)]">
                AI requests are handled by Google's Gemini service. Students are told not to upload personal or exam material. Daily limits for students are set in the server configuration.
            </p>
        </div>
    );
}
