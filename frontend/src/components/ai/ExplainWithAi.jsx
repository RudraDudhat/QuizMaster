import { useState } from 'react';
import { AiButton, AiPanel, AI_ACCURACY_NOTE } from './AiBits';
import { explainAnswer, aiErrorMessage } from '../../api/ai.api';

/**
 * S1 "Explain my answer": a tutor-style explanation of one answer, only on
 * a submitted attempt. Saved on the server, so reopening it is instant.
 */
export default function ExplainWithAi({ attemptUuid, questionUuid, isCorrect }) {
    const [state, setState] = useState({ loading: false, data: null, error: null });

    const ask = async () => {
        setState({ loading: true, data: null, error: null });
        try {
            const res = await explainAnswer(attemptUuid, questionUuid);
            setState({ loading: false, data: res?.data ?? null, error: null });
        } catch (err) {
            setState({ loading: false, data: null, error: aiErrorMessage(err) });
        }
    };

    if (state.data) {
        return (
            <AiPanel title={isCorrect ? 'Why this works' : 'Why this was marked wrong'} footer={AI_ACCURACY_NOTE}>
                <p style={{ margin: 0 }}>{state.data.explanation}</p>
                {state.data.keyIdea && (
                    <p style={{ margin: '8px 0 0' }}><strong>Remember:</strong> {state.data.keyIdea}</p>
                )}
            </AiPanel>
        );
    }
    return (
        <div>
            <AiButton onClick={ask} loading={state.loading}>
                {state.loading ? 'Thinking…' : isCorrect ? 'Explain this with AI' : 'Explain my mistake with AI'}
            </AiButton>
            {state.error && <p role="alert" style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--color-danger)' }}>{state.error}</p>}
        </div>
    );
}
