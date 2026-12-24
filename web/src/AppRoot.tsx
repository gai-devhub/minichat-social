import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Bell,
  CircleDashed,
  MessageCircle,
  Phone,
  Radio,
  Settings,
  Users,
} from 'lucide-react';

import { AuthScreen } from './components/auth/AuthScreen';
import ChatPage from './pages/ChatPage';
import StoryPage from './pages/StoryPage';
import ProfilePage from './pages/ProfilePage';
import PublicProfilePage from './pages/PublicProfilePage';
import SettingsPage from './pages/SettingsPage';
import ManageStoriesPage from './pages/ManageStoriesPage';
import { CallsDrawer } from './components/calls/CallsDrawer';
import { CommunitiesDrawer } from './components/social/CommunitiesDrawer';
import { ContactsDrawer } from './components/social/ContactsDrawer';
import { NotificationsDrawer } from './components/notifications/NotificationsDrawer';
import { EditProfileDrawer, OPEN_EDIT_PROFILE_EVENT } from './components/profile/EditProfileDrawer';
import { Link, isActive, useRoute } from './lib/router';
import { useAuth } from './lib/context';
import { useWorkspace } from './lib/socialStore';
import { CallProvider } from './lib/callContext';
import { CallOverlays } from './components/call/CallOverlays';
import { SeasonalAmbientOverlay, SeasonalBrandBadge, useActiveOccasion } from './components/common/SeasonalDecor';
import { MiniChatAppIcon, resolveAppIconId } from './components/common/AppIcons';
import { useTheme } from './lib/ThemeContext';

function pageForRoute(path: string, segments: string[]): ReactNode {
  if (path === '/' || path === '/messages') {
    return <ChatPage />;
  }
  if (path === '/messages/new') return <ChatPage newConversation />;
  if (path.startsWith('/messages/') || path.startsWith('/chat/')) {
    return <ChatPage conversationId={segments[1]} />;
  }
  switch (path) {
    case '/status':
    case '/stories':
      return <StoryPage />;
    case '/manage-stories':
    case '/status-management':
      return <ManageStoriesPage />;
    case '/profile':
      return <ProfilePage />;
    case '/settings':
      return <SettingsPage section="" />;
    default:
      if (path.startsWith('/u/') && segments[1]) {
        return <PublicProfilePage username={decodeURIComponent(segments[1])} />;
      }
      if (path.startsWith('/settings/')) {
        return <SettingsPage section={segments[1] ?? 'profile'} />;
      }
      return (
        <main className="page">
          <section className="card card--pad">
            <h1 className="page__title">Page not found</h1>
            <p className="page__subtitle">That MiniChat page doesn’t exist.</p>
            <Link className="btn btn-primary" to="/messages">Go to chats</Link>
          </section>
        </main>
      );
  }
}

function AppRail({
  route,
  unreadNotifications,
  notificationsOpen,
  callsOpen,
  communitiesOpen,
  contactsOpen,
  onToggleNotifications,
  onToggleCalls,
  onToggleCommunities,
  onToggleContacts,
  onCloseDrawers,
}: {
  route: ReturnType<typeof useRoute>;
  unreadNotifications: number;
  notificationsOpen: boolean;
  callsOpen: boolean;
  communitiesOpen: boolean;
  contactsOpen: boolean;
  onToggleNotifications: () => void;
  onToggleCalls: () => void;
  onToggleCommunities: () => void;
  onToggleContacts: () => void;
  onCloseDrawers: () => void;
}) {
  const { unreadMessages } = useWorkspace();
  const { systemPrefs } = useTheme();
  const activeOccasion = useActiveOccasion();
  const resolvedIcon = resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasion?.id ?? null);
  const drawerActive = notificationsOpen || callsOpen || communitiesOpen || contactsOpen;

  return (
    <aside className="app-rail" aria-label="MiniChat navigation">
      <Link className="app-rail__brand" to="/messages" onNavigate={onCloseDrawers} title="MiniChat" aria-label="MiniChat home">
        <SeasonalBrandBadge hatSize={28}>
          <MiniChatAppIcon iconId={resolvedIcon} size={36} />
        </SeasonalBrandBadge>
        <span className="app-rail__wordmark">MiniChat</span>
      </Link>
      <nav className="app-rail__nav" aria-label="MiniChat pages">
        <AppRailLink to="/messages" label="Chats" icon={<MessageCircle size={20} />} route={route} badge={unreadMessages} suppressed={drawerActive} onClick={onCloseDrawers} />
        <AppRailLink to="/status" label="Stories" icon={<CircleDashed size={20} />} route={route} suppressed={drawerActive} onClick={onCloseDrawers} />
        <button
          type="button"
          className={`app-rail__link${communitiesOpen ? ' is-active' : ''}`}
          onClick={onToggleCommunities}
          aria-label="Channels & Groups"
          aria-expanded={communitiesOpen}
        >
          <Radio size={20} />
          <span>Channels</span>
        </button>
        <button
          type="button"
          className={`app-rail__link${contactsOpen ? ' is-active' : ''}`}
          onClick={onToggleContacts}
          aria-label="Contacts"
          aria-expanded={contactsOpen}
        >
          <Users size={20} />
          <span>Contacts</span>
        </button>
        <button
          type="button"
          className={`app-rail__link${callsOpen ? ' is-active' : ''}`}
          onClick={onToggleCalls}
          aria-label="Calls"
          aria-expanded={callsOpen}
        >
          <Phone size={20} />
          <span>Calls</span>
        </button>
      </nav>
      <div className="app-rail__bottom">
        <button
          type="button"
          className={`app-rail__link${notificationsOpen ? ' is-active' : ''}`}
          onClick={onToggleNotifications}
          aria-label="Notifications"
          aria-expanded={notificationsOpen}
        >
          <Bell size={20} />
          <span>Alerts</span>
          {unreadNotifications > 0 && (
            <span className="app-rail__badge">{unreadNotifications > 9 ? '9+' : unreadNotifications}</span>
          )}
        </button>
        <Link className={`app-rail__link${!drawerActive && isActive(route, '/settings') ? ' is-active' : ''}`} to="/settings/profile" onNavigate={onCloseDrawers} aria-label="Settings">
          <Settings size={20} />
          <span>Settings</span>
        </Link>
      </div>
    </aside>
  );
}

function AppRailLink({
  to,
  label,
  icon,
  route,
  badge = 0,
  suppressed = false,
  onClick,
}: {
  to: string;
  label: string;
  icon: ReactNode;
  route: ReturnType<typeof useRoute>;
  badge?: number;
  suppressed?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link className={`app-rail__link${!suppressed && isActive(route, to) ? ' is-active' : ''}`} to={to} onNavigate={onClick} aria-label={label}>
      {icon}
      <span>{label}</span>
      {badge > 0 && <span className="app-rail__badge">{badge > 9 ? '9+' : badge}</span>}
    </Link>
  );
}

function SocialShell() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { unreadNotifications } = useWorkspace();
  const route = useRoute();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [callsOpen, setCallsOpen] = useState(false);
  const [communitiesOpen, setCommunitiesOpen] = useState(false);
  const [contactsOpen, setContactsOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  useEffect(() => {
    const onOpenEditProfile = () => {
      setNotificationsOpen(false);
      setCallsOpen(false);
      setCommunitiesOpen(false);
      setContactsOpen(false);
      setEditProfileOpen(true);
    };
    window.addEventListener(OPEN_EDIT_PROFILE_EVENT, onOpenEditProfile);
    return () => {
      window.removeEventListener(OPEN_EDIT_PROFILE_EVENT, onOpenEditProfile);
    };
  }, []);

  const closeDrawers = () => {
    setNotificationsOpen(false);
    setCallsOpen(false);
    setCommunitiesOpen(false);
    setContactsOpen(false);
    setEditProfileOpen(false);
  };

  const toggleNotifications = () => {
    setCallsOpen(false);
    setCommunitiesOpen(false);
    setContactsOpen(false);
    setEditProfileOpen(false);
    setNotificationsOpen((prev) => !prev);
  };

  const toggleCalls = () => {
    setNotificationsOpen(false);
    setCommunitiesOpen(false);
    setContactsOpen(false);
    setEditProfileOpen(false);
    setCallsOpen((prev) => !prev);
  };

  const toggleCommunities = () => {
    setNotificationsOpen(false);
    setCallsOpen(false);
    setContactsOpen(false);
    setEditProfileOpen(false);
    setCommunitiesOpen((prev) => !prev);
  };

  const toggleContacts = () => {
    setNotificationsOpen(false);
    setCallsOpen(false);
    setCommunitiesOpen(false);
    setEditProfileOpen(false);
    setContactsOpen((prev) => !prev);
  };

  if (route.path.startsWith('/u/') && route.segments[1]) {
    return <PublicProfilePage username={decodeURIComponent(route.segments[1])} />;
  }

  if (isLoading) {
    return <main className="auth-only-state"><div className="auth-spinner" aria-label="Loading" /></main>;
  }
  if (!isAuthenticated) return <AuthScreen />;
  if (!user) {
    return <main className="auth-only-state" role="alert">Your MiniChat profile could not be loaded.</main>;
  }

  const path = route.path;
  const page = pageForRoute(path, route.segments);
  const isFullHeight =
    path === '/' ||
    path.startsWith('/messages') ||
    path.startsWith('/chat/') ||
    path.startsWith('/settings');

  return (
    <CallProvider>
      <div className="shell">
        <AppRail
          route={route}
          unreadNotifications={unreadNotifications}
          notificationsOpen={notificationsOpen}
          callsOpen={callsOpen}
          communitiesOpen={communitiesOpen}
          contactsOpen={contactsOpen}
          onToggleNotifications={toggleNotifications}
          onToggleCalls={toggleCalls}
          onToggleCommunities={toggleCommunities}
          onToggleContacts={toggleContacts}
          onCloseDrawers={closeDrawers}
        />

        <main className="shell__main">
          <div
            className={`shell__scroll${isFullHeight ? ' shell__scroll--chat' : ''}`}
            data-page={route.segments[0] || 'messages'}
          >
            {page}
          </div>
          <NotificationsDrawer open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
          <CallsDrawer open={callsOpen} onClose={() => setCallsOpen(false)} />
          <CommunitiesDrawer open={communitiesOpen} onClose={() => setCommunitiesOpen(false)} />
          <ContactsDrawer open={contactsOpen} onClose={() => setContactsOpen(false)} />
          <EditProfileDrawer open={editProfileOpen} onClose={() => setEditProfileOpen(false)} />
        </main>
      </div>
      <SeasonalAmbientOverlay />
      <CallOverlays />
    </CallProvider>
  );
}

export function AppRoot() {
  return <SocialShell />;
}
