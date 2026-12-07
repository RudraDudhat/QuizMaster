// Shared helpers for the quiz-taking screen and its navigator panel.

export function isAnswered(ans) {
    if (!ans) return false;
    if (ans.selectedOptionUuids?.length > 0) return true;
    if (ans.textAnswer?.trim()) return true;
    if (ans.orderedOptionUuids?.length > 0) return true;
    if (ans.matchPairs && Object.keys(ans.matchPairs).length > 0) return true;
    if (ans.booleanAnswer !== undefined && ans.booleanAnswer !== null) return true;
    return false;
}

/** Navigator state of one question: current | answered_flagged | answered | flagged | empty */
export function getNavState(answers, questions, idx, currentIndex) {
    if (idx === currentIndex) return 'current';
    const a = answers[questions[idx]?.quizQuestionUuid];
    const flagged = a?.isFlagged;
    const done = isAnswered(a);
    if (done && flagged) return 'answered_flagged';
    if (done) return 'answered';
    if (flagged) return 'flagged';
    return 'empty';
}
