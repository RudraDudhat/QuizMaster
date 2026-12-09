/**
 * Why an attempt was handed in without the student pressing Submit.
 * The attempt service sends `autoSubmitReason`:
 *   TAB_SWITCH_LIMIT  the student left the quiz tab too many times (also flagged)
 *   TIME_LIMIT        the timer ran out
 */
export const TAB_SWITCH_LIMIT = 3;

// Only a tab-switch submit gets a note: it changes how the attempt should
// be read. A timed-out quiz needs no explanation.
export function autoSubmitText(reason, { admin = false, tabSwitches } = {}) {
    if (reason !== 'TAB_SWITCH_LIMIT') return null;
    const n = tabSwitches || TAB_SWITCH_LIMIT;
    return admin
        ? `Submitted automatically after the student left the quiz tab ${n} times. Answers given before that were graded.`
        : `This quiz was submitted for you after you left the quiz tab ${n} times. The answers you gave before that were saved and graded, and your instructor can see what happened.`;
}

// Warning shown while the quiz is still running, after each tab switch.
export function tabSwitchWarning(n) {
    const left = TAB_SWITCH_LIMIT - n;
    return left === 1
        ? 'You left the quiz tab. If you leave once more, your quiz will be submitted with the answers you have so far.'
        : `You left the quiz tab. If it happens ${left} more times, your quiz will be submitted with the answers you have so far.`;
}
