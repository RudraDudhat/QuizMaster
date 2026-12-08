/**
 * Props for a clickable element that is not a <button> or <a> (a card,
 * a table cell, a row). Gives it the button role, puts it in the Tab
 * order and lets Enter / Space activate it, so mouse and keyboard users
 * get the same behaviour.
 *
 *   <div {...pressable(() => navigate(url))} className="qm-row">…</div>
 */
export default function pressable(onActivate, label) {
    return {
        role: 'button',
        tabIndex: 0,
        'aria-label': label,
        onClick: onActivate,
        onKeyDown: (e) => {
            if (e.target !== e.currentTarget) return; // keys inside a nested control
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onActivate(e);
            }
        },
    };
}
