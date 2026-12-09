import { useState, useEffect, useRef } from 'react';
import pressable from '../../utils/pressable';
import { useNavigate } from 'react-router-dom';
import {
    Bell, BookOpen, Clock, CheckCircle, MessageSquare,
    Megaphone, RotateCcw, Timer, RefreshCw, X, Loader2,
} from 'lucide-react';
import useAuthStore from '../../store/authStore';
import useNotifications from '../../hooks/useNotifications';
import { ROLES } from '../../utils/constants';
import { truncateText, formatTimeAgo } from '../../utils/formatters';

/* ── Notification type → icon + colour mapping ── */
const NOTIFICATION_ICON_MAP = {
    QUIZ_ASSIGNED:        { icon: BookOpen,       color: 'var(--color-primary)' },
    QUIZ_EXPIRING:        { icon: Clock,          color: 'var(--color-warning)' },
    QUIZ_RESULT_READY:    { icon: CheckCircle,    color: 'var(--color-success)' },
    ADMIN_MESSAGE:        { icon: MessageSquare,   color: 'var(--color-info)' },
    ANNOUNCEMENT:         { icon: Megaphone,       color: 'var(--color-primary)' },
    ATTEMPT_RESET:        { icon: RotateCcw,       color: 'var(--color-warning)' },
    QUIZ_AUTO_SUBMITTED:  { icon: Timer,           color: 'var(--color-danger)' },
};

function getNotificationIcon(type) {
    return NOTIFICATION_ICON_MAP[type] ?? { icon: Bell, color: 'var(--color-text-secondary)' };
}

/* ── Shimmer row for loading state ── */
function ShimmerRow() {
    return (
        <div style={styles.notifRow}>
            <div className="skeleton" style={{ width: 36, height: 36, borderRadius: 'var(--radius-md)', flexShrink: 0 }} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="skeleton" style={{ width: '60%', height: 14 }} />
                <div className="skeleton" style={{ width: '85%', height: 12 }} />
                <div className="skeleton" style={{ width: '30%', height: 10 }} />
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════════════ */
/*  NotificationBell                               */
/* ═══════════════════════════════════════════════ */
export default function NotificationBell() {
    const [open, setOpen] = useState(false);
    // Seed the initial value lazily so we don't call setState synchronously
    // inside the effect below (the modern react-hooks rule flags that).
    const [isMobile, setIsMobile] = useState(() =>
        typeof window !== 'undefined' &&
        window.matchMedia?.('(max-width: 639px)').matches
    );
    const dropdownRef = useRef(null);
    const navigate = useNavigate();
    const user = useAuthStore((s) => s.user);

    const {
        unreadCount,
        notifications,
        totalElements,
        hasMore,
        listLoading,
        markOneRead,
        markAllRead,
        markingAll,
        refresh,
    } = useNotifications();

    /* ── Responsive breakpoint ── */
    useEffect(() => {
        const mq = window.matchMedia('(max-width: 639px)');
        const onChange = (e) => setIsMobile(e.matches);
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    }, []);

    /* ── Outside-click handler ── */
    useEffect(() => {
        const handleClick = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, []);

    /* ── ESC closes the panel ── */
    useEffect(() => {
        if (!open) return;
        const onKey = (e) => {
            if (e.key === 'Escape') {
                setOpen(false);
                document.getElementById('notification-bell-btn')?.focus();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open]);

    const toggleOpen = () => {
        setOpen((prev) => {
            if (!prev) refresh();
            return !prev;
        });
    };

    /**
     * Map a notification's actionUrl onto the actual frontend route.
     *
     * Older notifications were written with backend-flavoured paths like
     * "/quizzes/attempts/{uuid}" which don't exist client-side. Translate
     * known patterns to the real route. Falls back to the original URL.
     */
    const resolveActionUrl = (notif) => {
        const url = notif?.actionUrl;

        // Notifications about an attempt always open its result page. Older
        // ones carry backend-style paths (/attempts/<uuid>/result,
        // /quizzes/attempts/<uuid>) that don't exist in the app.
        if (['ATTEMPT', 'QUIZ_ATTEMPT'].includes(notif?.referenceType) && notif?.referenceUuid) {
            return `/student/results/${notif.referenceUuid}`;
        }
        if (!url) return null;
        const attemptMatch = url.match(/^\/(?:quizzes\/)?attempts\/([^/]+)(?:\/result)?$/);
        if (attemptMatch) return `/student/results/${attemptMatch[1]}`;
        if (url === '#') return null;
        return url;
    };

    const handleRowClick = (notif) => {
        if (!notif.isRead) markOneRead(notif.uuid);
        const target = resolveActionUrl(notif);
        if (target) {
            navigate(target);
            setOpen(false);
        }
    };

    const viewAllPath =
        user?.role === ROLES.ADMIN || user?.role === ROLES.SUPER_ADMIN
        ? '/admin/notifications'
        : '/student/notifications';

    const hasUnread = notifications.some((n) => !n.isRead);

    return (
        <div ref={dropdownRef} style={{ position: 'relative' }}>
            {/* ── Bell Button ── */}
            <button
                onClick={toggleOpen}
                className="qm-icon-btn"
                style={{
                    ...styles.bellBtn,
                    background: open ? 'var(--color-primary-soft)' : 'var(--color-bg-card)',
                }}
                aria-label={
                    unreadCount > 0
                        ? `Notifications, ${unreadCount} unread`
                        : 'Notifications'
                }
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? 'notification-dropdown' : undefined}
                id="notification-bell-btn"
            >
                <Bell size={20} aria-hidden="true" />
                {unreadCount > 0 && (
                    <span key={unreadCount} style={styles.badge} aria-hidden="true">
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </button>

            {/* ── Dropdown Panel ── */}
            {open && (
                <div
                    style={{
                        ...(isMobile ? styles.panelMobile : styles.panelDesktop),
                    }}
                    id="notification-dropdown"
                    role="dialog"
                    aria-label="Notifications"
                >
                    {/* Header */}
                    <div style={styles.header}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={styles.headerTitle}>Notifications</span>
                            {unreadCount > 0 && (
                                <span style={styles.unreadPill}>{unreadCount} unread</span>
                            )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            {hasUnread && (
                                <button
                                    onClick={() => markAllRead()}
                                    disabled={markingAll}
                                    className="qm-link"
                                    style={styles.ghostBtn}
                                >
                                    {markingAll
                                        ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                                        : 'Mark all read'}
                                </button>
                            )}
                            <button onClick={refresh} className="qm-icon-btn" style={styles.iconBtn} aria-label="Refresh">
                                <RefreshCw size={16} />
                            </button>
                            {isMobile && (
                                <button onClick={() => setOpen(false)} className="qm-icon-btn" style={styles.iconBtn} aria-label="Close">
                                    <X size={18} />
                                </button>
                            )}
                        </div>
                    </div>

                    <div style={styles.divider} />

                    {/* Notifications List */}
                    <div
                        data-lenis-prevent
                        style={{ ...styles.listContainer, overscrollBehavior: 'contain' }}
                    >
                        {listLoading ? (
                            <>
                                <ShimmerRow /><ShimmerRow /><ShimmerRow /><ShimmerRow /><ShimmerRow />
                            </>
                        ) : notifications.length === 0 ? (
                            /* Empty state */
                            <div style={styles.emptyState}>
                                <Bell size={48} style={{ color: 'var(--color-text-secondary)', opacity: 0.4 }} />
                                <p style={{ fontWeight: 600, color: 'var(--color-text-secondary)', marginTop: 12, fontSize: 15 }}>
                                    You're all caught up!
                                </p>
                                <p style={{ color: 'var(--color-text-secondary)', fontSize: 13, opacity: 0.7 }}>
                                    No notifications yet.
                                </p>
                            </div>
                        ) : (
                            notifications.map((notif) => {
                                const { icon: Icon, color } = getNotificationIcon(notif.type);
                                return (
                                    <div
                                        key={notif.uuid}
                                        {...pressable(() => handleRowClick(notif))}
                                        style={{
                                            ...styles.notifRow,
                                            background: notif.isRead ? 'var(--color-bg-card)' : 'var(--color-primary-light)',
                                            cursor: notif.actionUrl ? 'pointer' : 'default',
                                        }}
                                        className="notif-row qm-row"
                                    >
                                        <span aria-hidden="true" style={{ ...styles.unreadDot, background: notif.isRead ? 'var(--color-border-muted)' : 'var(--color-primary)' }} />
                                        <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                                            <span style={{ fontWeight: 600 }}>{notif.title}{!notif.isRead && <span className="sr-only"> (unread)</span>}</span>
                                            <span style={{ color: 'var(--color-slate)' }}>{truncateText(notif.message, 120)}</span>
                                            <span style={{ color: 'var(--color-text-secondary)', fontSize: 12 }}>{formatTimeAgo(notif.createdAt)}</span>
                                        </span>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {/* Footer */}
                    {!listLoading && notifications.length > 0 && (
                        <>
                            <div style={styles.divider} />
                            <div style={styles.footer}>
                                {hasMore ? (
                                    <button
                                        onClick={() => { navigate(viewAllPath); setOpen(false); }}
                                        className="qm-link"
                                        style={styles.viewAllBtn}
                                    >
                                        View all {totalElements} notifications
                                    </button>
                                ) : (
                                    <span style={{ fontSize: 12, color: 'var(--color-text-secondary)', opacity: 0.7 }}>
                                        You've seen all notifications
                                    </span>
                                )}
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* Inline styles for animations */}
            <style>{`
                @keyframes badgePop {
                    0%   { transform: scale(1); }
                    50%  { transform: scale(1.3); }
                    100% { transform: scale(1); }
                }
                @keyframes spin {
                    from { transform: rotate(0deg); }
                    to   { transform: rotate(360deg); }
                }
                @keyframes panelSlideDown {
                    from { opacity: 0; transform: translateY(-8px); }
                    to   { opacity: 1; transform: translateY(0); }
                }
                @keyframes panelSlideDownMobile {
                    from { opacity: 0; transform: translateY(-100%); }
                    to   { opacity: 1; transform: translateY(0); }
                }
                #notification-dropdown::-webkit-scrollbar {
                    width: 4px;
                }
            `}</style>
        </div>
    );
}

/* ═══════════════════════════════════ */
/*  Inline style objects               */
/* ═══════════════════════════════════ */
const styles = {
    bellBtn: {
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 44,
        height: 44,
        border: '1px solid var(--color-border)',
        borderRadius: 10,
        color: 'var(--color-text-primary)',
        cursor: 'pointer',
        transition: 'background var(--transition-fast), color var(--transition-fast)',
    },
    badge: {
        position: 'absolute',
        top: -6,
        right: -6,
        minWidth: 20,
        height: 20,
        padding: '0 5px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 'var(--radius-full)',
        background: 'var(--color-danger)',
        color: 'var(--color-text-inverse)',
        fontSize: 10,
        fontWeight: 700,
        padding: '0 5px',
        lineHeight: 1,
        animation: 'badgePop 300ms ease',
    },

    /* ── Desktop panel ── */
    panelDesktop: {
        position: 'absolute',
        top: 'calc(100% + 8px)',
        right: 0,
        width: 420,
        maxHeight: 600,
        background: 'var(--color-bg-card)',
        borderRadius: 14,
        border: '1px solid var(--color-border)',
        boxShadow: '0 12px 32px -12px rgba(20,32,43,0.18)',
        fontSize: 14,
        lineHeight: 1.4,
        zIndex: 1000,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        animation: 'panelSlideDown 200ms ease',
    },

    /* ── Mobile panel ── */
    panelMobile: {
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        width: '100vw',
        maxHeight: '70vh',
        background: 'var(--color-bg-card)',
        borderRadius: '0 0 16px 16px',
        boxShadow: '0 20px 60px -12px rgba(0,0,0,0.25)',
        zIndex: 1000,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        animation: 'panelSlideDownMobile 250ms ease',
    },

    /* ── Header ── */
    header: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 18px',
    },
    headerTitle: {
        fontFamily: 'var(--font-display, "Space Grotesk", system-ui, sans-serif)',
        fontWeight: 600,
        fontSize: 18,
        color: 'var(--color-text-primary)',
    },
    unreadPill: {
        fontSize: 12,
        fontWeight: 600,
        color: '#FFFFFF',
        background: 'var(--color-danger)',
        padding: '2px 8px',
        borderRadius: 10,
    },

    /* ── Buttons ── */
    ghostBtn: {
        background: 'none',
        border: 'none',
        color: 'var(--color-primary)',
        fontSize: 14,
        fontWeight: 600,
        cursor: 'pointer',
        minHeight: 44,
        padding: '0 8px',
        borderRadius: 'var(--radius-sm)',
        transition: 'background var(--transition-fast)',
        display: 'flex',
        alignItems: 'center',
        gap: 4,
    },
    iconBtn: {
        background: 'none',
        border: 'none',
        color: 'var(--color-text-secondary)',
        cursor: 'pointer',
        padding: 6,
        borderRadius: 'var(--radius-sm)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'background var(--transition-fast), color var(--transition-fast)',
    },

    /* ── Divider ── */
    divider: {
        height: 1,
        background: 'var(--color-border)',
        flexShrink: 0,
    },

    /* ── List ── */
    listContainer: {
        flex: 1,
        overflowY: 'auto',
        maxHeight: 440,
    },

    /* ── Notification Row ── */
    notifRow: {
        display: 'flex',
        alignItems: 'flex-start',
        gap: 12,
        padding: '14px 18px',
        borderBottom: '1px solid var(--color-border-soft)',
        transition: 'background var(--transition-fast)',
    },
    iconBox: {
        width: 36,
        height: 36,
        borderRadius: 'var(--radius-md)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    unreadDot: {
        width: 8,
        height: 8,
        borderRadius: 'var(--radius-full)',
        background: 'var(--color-primary)',
        flexShrink: 0,
        marginTop: 6,
    },

    /* ── Empty state ── */
    emptyState: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px 24px',
    },

    /* ── Footer ── */
    footer: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '4px 18px',
        minHeight: 52,
    },
    viewAllBtn: {
        background: 'none',
        border: 'none',
        color: 'var(--color-primary)',
        fontSize: 14,
        fontWeight: 600,
        cursor: 'pointer',
        minHeight: 44,
        padding: '0 8px',
        borderRadius: 'var(--radius-sm)',
        transition: 'color var(--transition-fast)',
    },
};
