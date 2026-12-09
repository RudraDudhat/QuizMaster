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
export default function StudySummary({ attemptUuid, hasMisses }) {
    const navigate = useNavigate();
    const { data: statusRes } = useQuery({ queryKey: ['student-ai-status'], queryFn: getStudentAiStatus, staleTime: 60_000, retry: false });
    const [summary, setSummary] = useState({ loading: false, data: null, error: null });
    const [practice, setPractice] = useState({ loading: false, error: null });

    if (!statusRes?.data?.enabled) return null;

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
    return (
        <div className="box-tile" style={{ background: 'var(--color-bg-card)', padding: '16px 18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: s ? 10 : 0 }}>
                <AiTag>Study help</AiTag>
                {!s && <span style={{ flex: 1, minWidth: 180, fontSize: 14, color: 'var(--color-text-secondary)' }}>See what to review next, or practise the questions you missed.</span>}
                {!s && <AiButton onClick={loadSummary} loading={summary.loading}>{summary.loading ? 'Reading your answers…' : 'Get my study summary'}</AiButton>}
                {hasMisses && (
                    <Button size="sm" variant="outline" icon={<Dumbbell size={14} />} loading={practice.loading} onClick={makePractice}>
                        {practice.loading ? 'Making practice…' : 'Practise what I missed'}
                    </Button>
                )}
            </div>
            {summary.error && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--color-danger)' }}>{summary.error}</p>}
            {practice.error && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--color-danger)' }}>{practice.error}</p>}
            {s && (
                <div style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--color-text-primary)' }}>
                    <p style={{ margin: 0 }}>{s.summary}</p>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginTop: 10 }}>
                        {s.strengths?.length > 0 && (
                            <div>
                                <div style={{ fontWeight: 700, marginBottom: 4 }}>Strong</div>
                                <ul style={{ margin: 0, paddingLeft: 18, listStyle: 'disc' }}>{s.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul>
                            </div>
                        )}
                        {s.focusAreas?.length > 0 && (
                            <div>
                                <div style={{ fontWeight: 700, marginBottom: 4 }}>Review next</div>
                                <ul style={{ margin: 0, paddingLeft: 18, listStyle: 'disc' }}>{s.focusAreas.map((x, i) => <li key={i}>{x}</li>)}</ul>
                            </div>
                        )}
                    </div>
                    {s.nextStep && <p style={{ margin: '10px 0 0' }}><strong>Next step:</strong> {s.nextStep}</p>}
                    <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--color-text-secondary)' }}>{AI_ACCURACY_NOTE}</p>
                </div>
            )}
        </div>
    );
}
