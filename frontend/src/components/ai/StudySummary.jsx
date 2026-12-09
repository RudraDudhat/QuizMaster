import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Dumbbell } from 'lucide-react';
import Button from '../common/Button';
import { AiButton, AiTag, AI_ACCURACY_NOTE } from './AiBits';
import { getStudentAiStatus, getStudySummary, practiceFromAttempt, aiErrorMessage } from '../../api/ai.api';

/**
 * Result page AI block: S2 study summary (on request, saved after the
 * first time) and S3 "practise what I missed".
 */
export default function StudySummary({ attemptUuid, hasMisses, reviewLink }) {
    const navigate = useNavigate();
    const { data: statusRes } = useQuery({ queryKey: ['student-ai-status'], queryFn: getStudentAiStatus, staleTime: 60_000, retry: false });
    const [summary, setSummary] = useState({ loading: false, data: null, error: null });
    const [practice, setPractice] = useState({ loading: false, error: null });

    const aiOn = !!statusRes?.data?.enabled;

    const loadSummary = async () => {
        setSummary({ loading: true, data: null, error: null });
        try {
            const res = await getStudySummary(attemptUuid);
            setSummary({ loading: false, data: res?.data ?? null, error: null });
        } catch (err) {
            setSummary({ loading: false, data: null, error: aiErrorMessage(err) });
        }
    };

    const makePractice = async () => {
        setPractice({ loading: true, error: null });
        try {
            const res = await practiceFromAttempt(attemptUuid, 5);
            navigate(`/student/practice/${res.data.uuid}`);
        } catch (err) {
            setPractice({ loading: false, error: aiErrorMessage(err) });
        }
    };

    const s = summary.data;
    const BOX = 'rounded-[10px] bg-[var(--color-bg-muted)] p-4 flex flex-col gap-1.5';
    const list = (items) => (items?.length === 1 ? <p>{items[0]}</p>
        : <ul className="m-0 list-disc pl-5 space-y-1">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>);
    return (
        <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-6 flex flex-col gap-[18px]">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <h2 className="text-lg">Study summary</h2>
                    {aiOn && <span className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--color-slate)]">Written by AI</span>}
                </div>
                {reviewLink}
            </div>
            {!aiOn ? (
                <p className="text-[var(--color-text-secondary)]">Open Review answers to see each question, your answer and the explanation.</p>
            ) : !s ? (
                <div className="flex flex-wrap items-center gap-3">
                    <p className="flex-1 min-w-[220px] text-[var(--color-text-secondary)]">See your strengths, what to focus on and a next step, based on this attempt.</p>
                    <Button variant="outline" loading={summary.loading} onClick={loadSummary}>{summary.loading ? 'Reading your answers…' : 'Get my study summary'}</Button>
                    {hasMisses && <Button loading={practice.loading} onClick={makePractice}>{practice.loading ? 'Making practice…' : 'Practise what I missed'}</Button>}
                </div>
            ) : (
                <>
                    {s.summary && <p>{s.summary}</p>}
                    <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))' }}>
                        {s.strengths?.length > 0 && <div className={BOX}><h3 className="text-[15px]">Strengths</h3>{list(s.strengths)}</div>}
                        {s.focusAreas?.length > 0 && <div className={BOX}><h3 className="text-[15px]">What to focus on</h3>{list(s.focusAreas)}</div>}
                        <div className="rounded-[10px] bg-[var(--color-primary-soft)] p-4 flex flex-col gap-2.5">
                            <h3 className="text-[15px]">Next step</h3>
                            <p>{s.nextStep || 'Try a short practice quiz built from the questions you missed.'}</p>
                            {hasMisses && <Button className="self-start" loading={practice.loading} onClick={makePractice}>{practice.loading ? 'Making practice…' : 'Practise what I missed'}</Button>}
                        </div>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)]">{AI_ACCURACY_NOTE}</p>
                </>
            )}
            {summary.error && <p role="alert" className="text-[13px] text-[var(--color-danger)]">{summary.error}</p>}
            {practice.error && <p role="alert" className="text-[13px] text-[var(--color-danger)]">{practice.error}</p>}
        </section>
    );
}
