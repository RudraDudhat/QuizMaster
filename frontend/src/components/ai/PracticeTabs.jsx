import { useNavigate } from 'react-router-dom';
import Tabs from '../ui/Tabs';

/** Switches between the two halves of Practice: AI quizzes and studying from notes. */
export default function PracticeTabs({ active }) {
    const navigate = useNavigate();
    return (
        <Tabs
            variant="pill"
            ariaLabel="Practice"
            activeTab={active}
            onChange={(key) => navigate(key === 'study' ? '/student/practice/study' : '/student/practice')}
            tabs={[
                { key: 'quizzes', label: 'Practice quizzes' },
                { key: 'study', label: 'Study from notes' },
            ]}
        />
    );
}
