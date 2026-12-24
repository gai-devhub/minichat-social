import { useState } from 'react';
import {
  Bell,
  Clock,
  Eye,
  Globe,
  KeyRound,
  Link2,
  LogOut,
  Palette,
  Pencil,
  QrCode,
  Radio,
  Search,
  Smartphone,
  UserRound,
} from 'lucide-react';

import { AppearancePanel } from '../components/settings/AppearancePanel';
import {
  ChangePasswordPanel,
  ConnectedAccountsPanel,
  LanguagePanel,
  NotificationsPanel,
} from '../components/settings/GeneralPanels';
import {
  AvailabilityPanel,
  PhoneNumberPanel,
} from '../components/settings/ProfileAndPreferencesPanels';
import {
  DataSettingsPanel,
  LinkedDevicesPanel,
  PrivacyPanel,
  SessionsPanel,
  StatusSettingsPanel,
  TwoFactorPanel,
} from '../components/settings/SecurityAndDataPanels';
import { openEditProfileDrawer } from '../components/profile/EditProfileDrawer';
import { useAuth } from '../lib/context';
import { Link } from '../lib/router';
import ProfilePage from './ProfilePage';

const SETTINGS_GROUPS = [
  {
    group: 'Account',
    items: [
      { key: 'profile', label: 'Profile', icon: <UserRound size={16} /> },
      { key: 'linked-devices', label: 'Linked devices', icon: <QrCode size={16} /> },
      { key: 'availability', label: 'Availability', icon: <Clock size={16} /> },
      { key: 'phone-number', label: 'Phone number', icon: <Smartphone size={16} /> },
    ],
  },
  {
    group: 'Preferences',
    items: [
      { key: 'appearance', label: 'Appearance', icon: <Palette size={16} /> },
      { key: 'notifications', label: 'Notifications', icon: <Bell size={16} /> },
      { key: 'status-settings', label: 'Status settings', icon: <Radio size={16} /> },
      { key: 'language', label: 'Language', icon: <Globe size={16} /> },
    ],
  },
  {
    group: 'Privacy & Security',
    items: [
      { key: 'privacy-settings', label: 'Privacy', icon: <Eye size={16} /> },
      { key: 'connected-accounts', label: 'Connected accounts', icon: <Link2 size={16} /> },
      { key: 'change-password', label: 'Password', icon: <KeyRound size={16} /> },
    ],
  },
] as const;

const HIDDEN_SECTIONS = [
  { key: 'two-factor', label: 'Two-step verification' },
  { key: 'active-sessions', label: 'Active sessions' },
  { key: 'data-settings', label: 'Data & storage' },
] as const;

const ALL_SETTINGS = [
  ...SETTINGS_GROUPS.flatMap((g) => [...g.items]),
  ...HIDDEN_SECTIONS,
];
type SettingsSection = typeof ALL_SETTINGS[number]['key'];

export default function SettingsPage({ section }: { section: string }) {
  const { signOut } = useAuth();
  const [query, setQuery] = useState('');
  const [showMyQr, setShowMyQr] = useState(false);
  const [showProfileQr, setShowProfileQr] = useState(false);
  const hasExplicitSection = ALL_SETTINGS.some((item) => item.key === section);
  const activeSection: SettingsSection = hasExplicitSection
    ? (section as SettingsSection)
    : 'profile';
  const title = ALL_SETTINGS.find((item) => item.key === activeSection)?.label ?? 'Settings';
  const term = query.trim().toLowerCase();
  const visibleGroups = SETTINGS_GROUPS
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !term
          || item.label.toLowerCase().includes(term)
          || group.group.toLowerCase().includes(term),
      ),
    }))
    .filter((group) => group.items.length > 0);
  const showSignOut = !term || 'sign out'.includes(term);

  return (
    <div className={`settings-shell${hasExplicitSection ? '' : ' is-mobile-list'}`}>
      <aside className="settings-sidebar">
        <div className="chat__sidebar-head">
          <div className="chat__title-row">
            <h1 className="chat__title">Settings</h1>
          </div>
          <div className="chat__search-row">
            <label className="chat__search">
              <Search size={15} />
              <input
                className="input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search settings"
                aria-label="Search settings"
              />
            </label>
          </div>
        </div>
        <nav className="settings-sidebar__list" aria-label="Settings sections">
          {visibleGroups.length > 0 || showSignOut ? (
            <>
              {visibleGroups.map((group) => (
                <div key={group.group} className="settings-menu__group">
                  <div className="settings-menu__group-label">{group.group}</div>
                  {group.items.map((item) => (
                    <Link
                      key={item.key}
                      to={`/settings/${item.key}`}
                      className={`settings-menu__item${activeSection === item.key ? ' is-active' : ''}`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </Link>
                  ))}
                </div>
              ))}
              {showSignOut && (
                <div className="settings-menu__group settings-menu__group--signout">
                  <button
                    type="button"
                    className="settings-menu__item"
                    onClick={signOut}
                  >
                    <LogOut size={16} />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="settings-sidebar__empty">No matching settings</div>
          )}
        </nav>
      </aside>

      <section className="settings-main" aria-label={title}>
        <div className="settings-content">
          <div className="card__head settings-main__head">
            <div>
              <h2 className="card__title">{title}</h2>
              <p className="card__hint">{sectionDescription(activeSection)}</p>
            </div>
            {activeSection === 'profile' && (
              <div className="settings-head-actions">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setShowProfileQr((prev) => !prev)}
                  title={showProfileQr ? 'Hide Profile QR' : 'Profile QR'}
                  aria-label={showProfileQr ? 'Hide Profile QR' : 'Profile QR'}
                  aria-pressed={showProfileQr}
                >
                  <QrCode size={16} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={openEditProfileDrawer}
                  title="Edit profile"
                  aria-label="Edit profile"
                >
                  <Pencil size={16} />
                </button>
              </div>
            )}
            {activeSection === 'linked-devices' && (
              <button
                type="button"
                className="settings-head-icon-btn"
                onClick={() => setShowMyQr((prev) => !prev)}
                title={showMyQr ? 'Hide My QR' : 'My QR'}
                aria-label={showMyQr ? 'Hide My QR' : 'My QR'}
                aria-pressed={showMyQr}
              >
                <QrCode size={18} />
              </button>
            )}
          </div>
          {activeSection === 'profile' && <ProfilePage embedded showQr={showProfileQr} />}
          {activeSection === 'linked-devices' && <LinkedDevicesPanel showMyQr={showMyQr} />}
          {activeSection === 'appearance' && <AppearancePanel />}
          {activeSection === 'availability' && <AvailabilityPanel />}
          {activeSection === 'phone-number' && <PhoneNumberPanel />}
          {activeSection === 'privacy-settings' && <PrivacyPanel />}
          {activeSection === 'two-factor' && <TwoFactorPanel />}
          {activeSection === 'active-sessions' && <SessionsPanel />}
          {activeSection === 'data-settings' && <DataSettingsPanel />}
          {activeSection === 'status-settings' && <StatusSettingsPanel />}
          {activeSection === 'notifications' && <NotificationsPanel />}
          {activeSection === 'language' && <LanguagePanel />}
          {activeSection === 'connected-accounts' && <ConnectedAccountsPanel />}
          {activeSection === 'change-password' && <ChangePasswordPanel />}
        </div>
      </section>
    </div>
  );
}

function sectionDescription(section: SettingsSection) {
  const descriptions: Record<SettingsSection, string> = {
    profile: 'Update the details your contacts see.',
    'linked-devices': 'View connected devices, show your QR code, or link a new device.',
    appearance: 'Customize color theme, accent color, chat & system fonts, and display preferences.',
    availability: 'Control your online status and Do Not Disturb preferences.',
    'phone-number': 'Manage the phone number on your account.',
    'privacy-settings': 'Control who sees your info and manage account security.',
    'two-factor': 'Add an extra verification password and recovery email.',
    'active-sessions': 'Review devices that are signed in to your account.',
    'data-settings': 'Manage media downloads, storage cache, data export, and account deletion.',
    'status-settings': 'Control who can see, react to, and share your stories.',
    notifications: 'Configure desktop alerts, in-app sounds, and badge counters.',
    language: 'Choose your preferred display language for MiniChat.',
    'connected-accounts': 'Review external accounts linked to MiniChat.',
    'change-password': 'Keep your sign-in credentials up to date.',
  };
  return descriptions[section];
}
