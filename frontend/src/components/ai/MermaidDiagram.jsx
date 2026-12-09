import { useEffect, useId, useState } from 'react';

let mermaidPromise = null;
/** Mermaid is large, so it loads only when a diagram is first shown. */
function loadMermaid() {
    if (!mermaidPromise) {
        mermaidPromise = import('mermaid').then(({ default: mermaid }) => {
            mermaid.initialize({
                startOnLoad: false,
                securityLevel: 'strict', // sanitised SVG, no clicks or HTML labels
                theme: 'neutral',
                fontFamily: 'inherit',
                flowchart: { htmlLabels: false, useMaxWidth: true },
            });
            return mermaid;
        });
    }
    return mermaidPromise;
}

/** Renders AI-made Mermaid code as a diagram; shows nothing if it can't be drawn. */
export default function MermaidDiagram({ code, label = 'Diagram', onRendered, footer }) {
    const id = `mmd-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const [svg, setSvg] = useState(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let alive = true;
        loadMermaid()
            .then(async (mermaid) => {
                await mermaid.parse(code);
                const { svg: out } = await mermaid.render(id, code);
                if (alive) { setSvg(out); requestAnimationFrame(() => onRendered?.()); }
            })
            .catch(() => {
                document.getElementById(`d${id}`)?.remove(); // mermaid's leftover error node
                if (alive) setFailed(true);
            });
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- render once per diagram
    }, [code, id]);

    if (failed) return null;
    if (!svg) return <div className="skeleton h-40 rounded-xl" aria-hidden="true" />;
    return (
        <figure className="m-0 overflow-hidden rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-bg-card)]">
            <div role="img" aria-label={label} className="flex justify-center overflow-x-auto p-3 [&_svg]:h-auto [&_svg]:max-w-full"
                // eslint-disable-next-line react/no-danger -- sanitised by mermaid (securityLevel: strict)
                dangerouslySetInnerHTML={{ __html: svg }} />
            {footer && <figcaption className="border-t-2 border-[var(--color-border)]">{footer}</figcaption>}
        </figure>
    );
}
