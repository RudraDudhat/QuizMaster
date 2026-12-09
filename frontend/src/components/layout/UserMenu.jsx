import { useNavigate } from 'react-router-dom';
import { LogOut, User } from 'lucide-react';
import useAuthStore from '../../store/authStore';
import { markSignedOut } from '../../utils/returnPath';
import NotificationBell from '../common/NotificationBell';
import Avatar from '../ui/Avatar';
import Dropdown from '../ui/Dropdown';

/** Bell plus the signed-in person's name and role; sits at the top right of every page. */
export default function UserMenu({ profilePath, roleLabel }) {
    const navigate = useNavigate();
    const { user, clearAuth } = useAuthStore();
    const logout = () => {
        markSignedOut(); // a deliberate logout: do not return to this page at next login
        clearAuth();
        navigate('/login');
    };
    return (
        <div className="flex items-center gap-3.5">
            <NotificationBell />
            <Dropdown
                trigger={
                    <div className="flex items-center gap-2.5 min-h-[44px] rounded-[10px] pr-1 text-left">
                        <Avatar src={user?.profilePictureUrl || undefined} name={user?.fullName} size="sm" />
                        <span className="hidden sm:flex flex-col leading-tight">
                            <span className="text-sm font-semibold text-[var(--color-text-primary)] whitespace-nowrap max-w-[160px] truncate">{user?.fullName}</span>
                            <span className="text-xs text-[var(--color-text-secondary)]">{roleLabel}</span>
                        </span>
                    </div>
                }
                items={[
                    { label: 'My profile', icon: <User size={16} />, onClick: () => navigate(profilePath) },
                    { divider: true },
                    { label: 'Log out', icon: <LogOut size={16} />, onClick: logout, danger: true },
                ]}
            />
        </div>
    );
}
