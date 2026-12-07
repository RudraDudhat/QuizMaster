import { useMemo, useState } from 'react';

/**
 * Client-side pagination for lists that arrive from the API in one response.
 * Only the current page is rendered, so a long list does not put hundreds of
 * rows in the DOM at once.
 *
 * Pages are 0-based to match components/common/Pagination.
 */
export default function useClientPagination(items, pageSize = 10) {
    const [page, setPage] = useState(0);

    const totalElements = items.length;
    const totalPages = Math.max(1, Math.ceil(totalElements / pageSize));
    // Clamp instead of resetting in an effect: if a filter shrinks the list,
    // the user lands on the last page that still exists.
    const currentPage = Math.min(page, totalPages - 1);

    const pageItems = useMemo(
        () => items.slice(currentPage * pageSize, (currentPage + 1) * pageSize),
        [items, currentPage, pageSize]
    );

    return { page: currentPage, setPage, totalPages, totalElements, pageItems };
}
