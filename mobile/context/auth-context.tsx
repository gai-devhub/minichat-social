import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import { detectDeviceLocation } from '@/services/locationService';
import { uploadMediaFile } from '@/services/uploadService';
import { getApiBaseUrl } from '@/services/apiBaseUrl';

export type CoffeeMatchingGender = 'male' | 'female' | 'non_binary' | 'other' | 'prefer_not_to_say' | '';

export interface EducationEntry {
  school: string;
  degree?: string;
  year?: string;
}

export interface SocialLinkEntry {
  platform: string;
  url: string;
  label?: string;
}

export interface UserAccount {
  id?: string;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  password: string;
  twoStepVerification?: boolean;
  twoStepPassword?: string;
  recoveryEmail?: string;
  phonePrivacy?: 'Everybody' | 'My Contacts' | 'Nobody';
  lastSeenPrivacy?: 'Everybody' | 'My Contacts' | 'Nobody';
  profilePhotoPrivacy?: 'Everybody' | 'My Contacts' | 'Nobody';
  deleteAccountAwayFor?: '1 month' | '6 months' | '1 year';
  avatarUrl?: string;
  coverUrl?: string;
  website?: string;
  education?: EducationEntry[];
  socialLinks?: SocialLinkEntry[];
  interests?: string[];
  availabilityStatus?: string;
  organization?: string;
  role?: string;
  department?: string;
  team?: string;
  joined?: string;
  reportsTo?: string;
  aboutMe?: string;
  location?: string;
  skills?: string[];
  coffeePreference?: string;
  topics?: string;
  coffeeMatchingGender?: CoffeeMatchingGender;
  messagesSentCount?: number;
  coffeeBreaksCount?: number;
  peopleConnectedCount?: number;
  averageRating?: number | null;
  qrCode?: string;
}

export interface OtpRequestResult {
  success: boolean;
  channel?: 'phone' | 'email';
  identifier?: string;
  isExistingUser?: boolean;
  expiresInSeconds?: number;
  deliveryMode?: 'smtp' | 'sms' | 'dev';
  devCode?: string | null;
  message?: string;
  error?: string;
}

export interface OtpVerifyResult {
  success: boolean;
  isNewUser?: boolean;
  requiresTwoStep?: boolean;
  requiresProfileSetup?: boolean;
  hasBackup?: boolean;
  backupInfo?: any;
  error?: string;
}

interface AuthContextType {
  user: UserAccount | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  pendingTwoStepUser: UserAccount | null;
  requestOtp: (channel: 'phone' | 'email', identifier: string) => Promise<OtpRequestResult>;
  verifyOtp: (channel: 'phone' | 'email', identifier: string, code: string) => Promise<OtpVerifyResult>;
  login: (emailOrUsername: string, password: string) => Promise<{ success: boolean; requiresTwoStep?: boolean; error?: string }>;
  verifyTwoStep: (password: string) => Promise<{ success: boolean; error?: string }>;
  setTwoStepPassword: (password: string, recoveryEmail?: string) => Promise<{ success: boolean; error?: string }>;
  changeTwoStepPassword: (oldPassword: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
  disableTwoStep: (password?: string) => Promise<{ success: boolean; error?: string }>;
  updatePrivacySettings: (settings: Partial<UserAccount>) => Promise<boolean>;
  registerAccount: (accountData: Partial<UserAccount>) => Promise<{ success: boolean; error?: string }>;
  updateWorkInfo: (workData: Partial<UserAccount>) => Promise<void>;
  updateAvatar: (avatarUrl: string) => Promise<void>;
  updateProfileDetails: (profileData: Partial<UserAccount>) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  verifyResetCode: (email: string, code: string) => Promise<{ success: boolean; error?: string }>;
  resetPassword: (email: string, newPassword: string, code?: string) => Promise<{ success: boolean; error?: string }>;
  refreshUser: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: (pinOrPassword?: string, reason?: string) => Promise<{ success: boolean; error?: string }>;
}

const DEFAULT_USER: UserAccount = {
  fullName: '',
  username: '',
  email: '',
  phone: '',
  password: '',
};

const AUTH_STORAGE_KEY = '@minichat_auth_session';
const TOKEN_STORAGE_KEY = '@minichat_access_token';
const USERS_STORAGE_KEY = '@minichat_registered_users';

const API_URL = getApiBaseUrl();

const extractErrorMessage = (data: any, fallback: string): string => {
  if (!data) return fallback;
  if (typeof data === 'string') return data;
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data.detail)) {
    return data.detail.map((err: any) => err.msg || JSON.stringify(err)).join(', ');
  }
  if (data.message && typeof data.message === 'string') return data.message;
  return fallback;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [registeredUsers, setRegisteredUsers] = useState<UserAccount[]>([]);
  const [pendingTwoStepUser, setPendingTwoStepUser] = useState<UserAccount | null>(null);
  const autoLocationAttemptedForUserRef = useRef<string | null>(null);

  useEffect(() => {
    loadAuthSession();
  }, []);

  const formatUserFromApi = (data: any): UserAccount => {
    return {
      id: data.id ? String(data.id) : undefined,
      fullName: data.full_name || '',
      username: data.username || '',
      email: data.email || '',
      phone: data.phone || '',
      password: '',
      twoStepVerification: Boolean(data.two_step_verification),
      twoStepPassword: data.two_step_verification ? '******' : undefined,
      recoveryEmail: data.recovery_email || data.email || '',
      phonePrivacy: data.phone_privacy || 'My Contacts',
      lastSeenPrivacy: data.last_seen_privacy || 'Nobody',
      profilePhotoPrivacy: data.profile_photo_privacy || 'Everybody',
      deleteAccountAwayFor: data.delete_account_away_for || '6 months',
      qrCode: data.qr_code || undefined,
      avatarUrl: data.avatar_url || '',
      coverUrl: data.cover_url || '',
      website: data.website || '',
      education: Array.isArray(data.education) ? data.education : [],
      socialLinks: Array.isArray(data.social_links) ? data.social_links : [],
      interests: Array.isArray(data.interests) ? data.interests : [],
      availabilityStatus: data.availability_status || 'Show Active',
      organization: data.organization || '',
      role: data.role || '',
      department: data.department || '',
      team: data.team || '',
      joined: data.joined || '',
      reportsTo: data.reports_to || '',
      aboutMe: data.bio || '',
      location: data.location || '',
      skills: data.skills || [],
      topics: data.topics || '',
      coffeeMatchingGender: data.coffee_matching_gender || '',
      messagesSentCount: data.messages_sent_count ?? 0,
      coffeeBreaksCount: data.coffee_breaks_count ?? 0,
      peopleConnectedCount: data.people_connected_count ?? 0,
      averageRating: data.rating ?? null,
    };
  };

  const loadAuthSession = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);
        let response: Response;
        try {
          response = await fetch(`${API_URL}/auth/me`, {
            headers: {
              'Authorization': `Bearer ${token}`
            },
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timeoutId);
        }
        if (response.ok) {
          const userData = await response.json();
          const sessionUser = formatUserFromApi(userData);
          setUser(sessionUser);
          setIsAuthenticated(true);
          await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionUser));
          if (/^(ph|file|content|assets-library):\/\//i.test(sessionUser.avatarUrl || '')) {
            void (async () => {
              const hostedAvatarUrl = await uploadMediaFile(sessionUser.avatarUrl!, { folder: 'avatars' });
              const updateResponse = await fetch(`${API_URL}/auth/me`, {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ avatar_url: hostedAvatarUrl }),
              });
              if (!updateResponse.ok) throw new Error(`Could not update profile photo (${updateResponse.status}).`);
              const serverUser = await updateResponse.json();
              const migratedUser = { ...sessionUser, avatarUrl: serverUser.avatar_url || hostedAvatarUrl };
              setUser((current) => {
                if (!current || current.id !== sessionUser.id) return current;
                return { ...current, avatarUrl: migratedUser.avatarUrl };
              });
              await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(migratedUser));
            })().catch((error) => {
              console.warn('Could not migrate the local profile photo to hosted storage:', error);
            });
          }
        } else {
          await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
          setUser(null);
          setIsAuthenticated(false);
        }
      } else {
        setUser(null);
        setIsAuthenticated(false);
      }
    } catch (e) {
      console.warn('Error loading auth session:', e);
      try {
        const cached = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
        if (cached) {
          setUser(JSON.parse(cached));
          setIsAuthenticated(true);
        }
      } catch {}
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    await loadAuthSession();
  }, [loadAuthSession]);

  const requestOtp = async (
    channel: 'phone' | 'email',
    identifier: string
  ): Promise<OtpRequestResult> => {
    try {
      const response = await fetch(`${API_URL}/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel, identifier: identifier.trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return {
          success: false,
          error: extractErrorMessage(data, 'Could not send verification code.'),
        };
      }
      return {
        success: true,
        channel: data.channel,
        identifier: data.identifier,
        isExistingUser: Boolean(data.is_existing_user),
        expiresInSeconds: data.expires_in_seconds ?? 600,
        deliveryMode: data.delivery_mode,
        devCode: data.dev_code ?? null,
        message: data.message,
      };
    } catch (e: any) {
      return {
        success: false,
        error: e?.message ? `Connection error: ${e.message}` : 'Network error. Please try again.',
      };
    }
  };

  const verifyOtp = async (
    channel: 'phone' | 'email',
    identifier: string,
    code: string
  ): Promise<OtpVerifyResult> => {
    try {
      const deviceName =
        Device.modelName ||
        Device.deviceName ||
        (Platform.OS === 'ios' ? 'iOS Device' : Platform.OS === 'android' ? 'Android Device' : 'Web Client');
      const deviceType = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';

      const response = await fetch(`${API_URL}/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          identifier: identifier.trim(),
          code: code.trim(),
          device_name: deviceName,
          device_type: deviceType,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return {
          success: false,
          error: extractErrorMessage(data, 'Invalid or expired verification code.'),
        };
      }

      const token = data.access_token;
      await AsyncStorage.setItem(TOKEN_STORAGE_KEY, token);

      const formattedUser = data.user ? formatUserFromApi(data.user) : null;
      if (data.requires_two_step && formattedUser) {
        setPendingTwoStepUser(formattedUser);
      } else if (formattedUser) {
        setUser(formattedUser);
        setIsAuthenticated(true);
        setPendingTwoStepUser(null);
        await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(formattedUser));
      } else {
        await loadAuthSession();
      }

      return {
        success: true,
        isNewUser: Boolean(data.is_new_user),
        requiresTwoStep: Boolean(data.requires_two_step),
        requiresProfileSetup: Boolean(data.requires_profile_setup),
        hasBackup: Boolean(data.has_backup),
        backupInfo: data.backup_info ?? null,
      };
    } catch (e: any) {
      return {
        success: false,
        error: e?.message ? `Connection error: ${e.message}` : 'Network error. Please try again.',
      };
    }
  };

  const login = async (
    emailOrUsername: string,
    password: string
  ): Promise<{ success: boolean; requiresTwoStep?: boolean; error?: string }> => {
    try {
      const formData = new URLSearchParams();
      formData.append('username', emailOrUsername);
      formData.append('password', password);

      const response = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formData.toString()
      });

      if (!response.ok) {
        let errorMsg = 'Login failed';
        try {
          const errorData = await response.json();
          errorMsg = extractErrorMessage(errorData, 'Incorrect username, email, or password.');
        } catch {
          errorMsg = `Server error (${response.status})`;
        }
        return { success: false, error: errorMsg };
      }

      const data = await response.json();
      const token = data.access_token;

      await AsyncStorage.setItem(TOKEN_STORAGE_KEY, token);
      const deviceName = Device.modelName || Device.deviceName ||
        (Platform.OS === 'ios' ? 'iOS Device' : Platform.OS === 'android' ? 'Android Device' : 'Web Client');
      try {
        await fetch(`${API_URL}/auth/sessions/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            device_name: deviceName,
            device_type: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web',
          }),
        });
      } catch (sessionError) {
        console.warn('Failed to register login device session:', sessionError);
      }
      await loadAuthSession(); // Fetch user profile and set state

      return { success: true };
    } catch (e: any) {
      const msg = e?.message ? `Connection error: ${e.message}` : 'Network error. Please try again later.';
      return { success: false, error: msg };
    }
  };

  const registerAccount = async (
    accountData: Partial<UserAccount>
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: accountData.username || accountData.email?.split('@')[0] || 'user',
          email: accountData.email || '',
          password: accountData.password || '',
          full_name: accountData.fullName || 'New User',
          phone: accountData.phone || '',
          organization: accountData.organization || '',
          role: accountData.role || '',
          department: accountData.department || '',
          team: accountData.team || '',
          joined: accountData.joined || '',
          reports_to: accountData.reportsTo || '',
          bio: accountData.aboutMe || '',
          skills: accountData.skills || [],
        })
      });

      if (!response.ok) {
        let errorMsg = 'Registration failed';
        try {
          const errorData = await response.json();
          errorMsg = extractErrorMessage(errorData, 'Could not register user.');
        } catch {
          errorMsg = `Server error (${response.status})`;
        }
        return { success: false, error: errorMsg };
      }

      // Automatically login after successful registration
      return login(accountData.email || accountData.username || '', accountData.password || '');
    } catch (e: any) {
      const msg = e?.message ? `Connection error: ${e.message}` : 'Network error. Please try again later.';
      return { success: false, error: msg };
    }
  };

  const verifyTwoStep = async (password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        const response = await fetch(`${API_URL}/auth/two-step/verify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ password })
        });
        if (response.ok) {
          const result = await response.json();
          if (result.valid) {
            if (pendingTwoStepUser) {
              setUser(pendingTwoStepUser);
              setIsAuthenticated(true);
              await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(pendingTwoStepUser));
              setPendingTwoStepUser(null);
            } else {
              await loadAuthSession();
            }
            return { success: true };
          }
        }
      }
    } catch (e) {
      console.warn('Error verifying two-step against server:', e);
    }
    return { success: false, error: 'Incorrect password. Please try again.' };
  };

  const setTwoStepPassword = async (password: string, recoveryEmail?: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        const response = await fetch(`${API_URL}/auth/two-step/setup`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            password,
            recovery_email: recoveryEmail || user?.email,
          })
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          return { success: false, error: extractErrorMessage(errorData, 'Failed to enable Two-Step Verification.') };
        }
      }
    } catch (e: any) {
      console.warn('Error setting two-step password on server:', e);
    }

    if (user) {
      const updated: UserAccount = {
        ...user,
        twoStepVerification: true,
        twoStepPassword: '******',
        recoveryEmail: recoveryEmail || user.recoveryEmail || user.email,
      };
      setUser(updated);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
    }
    return { success: true };
  };

  const changeTwoStepPassword = async (oldPassword: string, newPassword: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        const response = await fetch(`${API_URL}/auth/two-step/change`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            old_password: oldPassword,
            new_password: newPassword,
          })
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          return { success: false, error: extractErrorMessage(errorData, 'Failed to change Two-Step Verification password.') };
        }
      }
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Network error' };
    }
  };

  const disableTwoStep = async (password?: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        const response = await fetch(`${API_URL}/auth/two-step/disable`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            password: password || '',
          })
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          return { success: false, error: extractErrorMessage(errorData, 'Failed to disable Two-Step Verification.') };
        }
      }
    } catch (e: any) {
      console.warn('Error disabling two-step on server:', e);
    }

    if (user) {
      const updated: UserAccount = {
        ...user,
        twoStepVerification: false,
        twoStepPassword: undefined,
      };
      setUser(updated);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
    }
    return { success: true };
  };

  const updatePrivacySettings = async (settings: Partial<UserAccount>): Promise<boolean> => {
    if (user) {
      const updated = { ...user, ...settings };
      setUser(updated);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
    }

    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        const payload: Record<string, any> = {};
        if (settings.phonePrivacy !== undefined) payload.phone_privacy = settings.phonePrivacy;
        if (settings.lastSeenPrivacy !== undefined) payload.last_seen_privacy = settings.lastSeenPrivacy;
        if (settings.profilePhotoPrivacy !== undefined) payload.profile_photo_privacy = settings.profilePhotoPrivacy;
        if (settings.deleteAccountAwayFor !== undefined) payload.delete_account_away_for = settings.deleteAccountAwayFor;
        if (settings.recoveryEmail !== undefined) payload.recovery_email = settings.recoveryEmail;

        const res = await fetch(`${API_URL}/auth/privacy`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        });
        return res.ok;
      }
    } catch (e) {
      console.warn('Error updating privacy settings on server:', e);
    }
    return false;
  };

  const updateWorkInfo = async (workData: Partial<UserAccount>) => {
    const updated = { ...(user || DEFAULT_USER), ...workData };
    setUser(updated);

    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        await fetch(`${API_URL}/auth/me`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            organization: workData.organization,
            role: workData.role,
            department: workData.department,
            team: workData.team,
            joined: workData.joined,
            reports_to: workData.reportsTo,
          })
        });
      }
    } catch (e) {
      console.warn('Error updating work info on server:', e);
    }

    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
  };

  const updateAvatar = async (avatarUrl: string) => {
    let hostedAvatarUrl = avatarUrl;
    if (/^(ph|file|content|assets-library|blob|data):/i.test(avatarUrl)) {
      hostedAvatarUrl = await uploadMediaFile(avatarUrl, { folder: 'avatars' });
    }
    if (hostedAvatarUrl && !/^https?:\/\//i.test(hostedAvatarUrl)) {
      throw new Error('Profile photos must be uploaded before they can be saved.');
    }
    const updated = { ...(user || DEFAULT_USER), avatarUrl: hostedAvatarUrl };

    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        const response = await fetch(`${API_URL}/auth/me`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            avatar_url: hostedAvatarUrl,
          })
        });
        if (!response.ok) throw new Error(`Could not save profile photo (${response.status}).`);
      }
    } catch (e) {
      console.warn('Error updating avatar on server:', e);
      throw e;
    }

    setUser(updated);
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
  };

  const updateProfileDetails = async (profileData: Partial<UserAccount>) => {
    const normalizedProfileData = { ...profileData };
    const plainPassword = typeof normalizedProfileData.password === 'string'
      ? normalizedProfileData.password.trim()
      : '';
    delete normalizedProfileData.password;
    if (normalizedProfileData.avatarUrl && /^(ph|file|content|assets-library|blob|data):/i.test(normalizedProfileData.avatarUrl)) {
      normalizedProfileData.avatarUrl = await uploadMediaFile(normalizedProfileData.avatarUrl, { folder: 'avatars' });
    }
    if (normalizedProfileData.avatarUrl && !/^https?:\/\//i.test(normalizedProfileData.avatarUrl)) {
      throw new Error('Profile photos must be uploaded before they can be saved.');
    }
    if (normalizedProfileData.coverUrl && /^(ph|file|content|assets-library|blob|data):/i.test(normalizedProfileData.coverUrl)) {
      normalizedProfileData.coverUrl = await uploadMediaFile(normalizedProfileData.coverUrl, { folder: 'avatars' });
    }
    if (normalizedProfileData.coverUrl && !/^https?:\/\//i.test(normalizedProfileData.coverUrl)) {
      throw new Error('Background images must be uploaded before they can be saved.');
    }
    const updated = { ...(user || DEFAULT_USER), ...normalizedProfileData };
    setUser(updated);

    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        const payload: Record<string, any> = {};
        if (profileData.fullName !== undefined) payload.full_name = profileData.fullName;
        if (profileData.username !== undefined) payload.username = profileData.username.replace(/^@/, '');
        if (plainPassword) payload.password = plainPassword;
        if (normalizedProfileData.avatarUrl !== undefined) payload.avatar_url = normalizedProfileData.avatarUrl;
        if (normalizedProfileData.coverUrl !== undefined) payload.cover_url = normalizedProfileData.coverUrl;
        if (profileData.website !== undefined) payload.website = profileData.website;
        if (profileData.education !== undefined) payload.education = profileData.education;
        if (profileData.socialLinks !== undefined) payload.social_links = profileData.socialLinks;
        if (profileData.interests !== undefined) payload.interests = profileData.interests;
        if (profileData.availabilityStatus !== undefined) payload.availability_status = profileData.availabilityStatus;
        if (profileData.organization !== undefined) payload.organization = profileData.organization;
        if (profileData.aboutMe !== undefined) payload.bio = profileData.aboutMe;
        if (profileData.skills !== undefined) payload.skills = profileData.skills;
        if (profileData.role !== undefined) payload.role = profileData.role;
        if (profileData.department !== undefined) payload.department = profileData.department;
        if (profileData.team !== undefined) payload.team = profileData.team;
        if (profileData.location !== undefined) payload.location = profileData.location;
        if (profileData.joined !== undefined) payload.joined = profileData.joined;
        if (profileData.reportsTo !== undefined) payload.reports_to = profileData.reportsTo;
        if (profileData.phone !== undefined) payload.phone = profileData.phone;
        if (profileData.email !== undefined && profileData.email.trim()) {
          payload.email = profileData.email.trim().toLowerCase();
        }
        if (profileData.coffeePreference !== undefined) payload.coffee_preference = profileData.coffeePreference;
        if (profileData.topics !== undefined) payload.topics = profileData.topics;
        if (profileData.coffeeMatchingGender !== undefined) {
          payload.coffee_matching_gender = profileData.coffeeMatchingGender || null;
        }

        const res = await fetch(`${API_URL}/auth/me`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(extractErrorMessage(errData, 'Could not update profile details.'));
        }

        if (res.ok) {
          const serverUser = await res.json();
          const syncedUser: UserAccount = {
            ...updated,
            fullName: serverUser.full_name || updated.fullName,
            username: serverUser.username || updated.username,
            email: serverUser.email || updated.email,
            avatarUrl: serverUser.avatar_url ?? updated.avatarUrl,
            coverUrl: serverUser.cover_url ?? updated.coverUrl,
            website: serverUser.website ?? updated.website,
            education: Array.isArray(serverUser.education) ? serverUser.education : updated.education,
            socialLinks: Array.isArray(serverUser.social_links) ? serverUser.social_links : updated.socialLinks,
            interests: Array.isArray(serverUser.interests) ? serverUser.interests : updated.interests,
            availabilityStatus: serverUser.availability_status ?? updated.availabilityStatus,
            organization: serverUser.organization ?? updated.organization,
            aboutMe: serverUser.bio ?? updated.aboutMe,
            skills: serverUser.skills ?? updated.skills,
            topics: serverUser.topics ?? updated.topics,
            coffeeMatchingGender: serverUser.coffee_matching_gender ?? updated.coffeeMatchingGender,
            role: serverUser.role ?? updated.role,
            department: serverUser.department ?? updated.department,
            team: serverUser.team ?? updated.team,
            location: serverUser.location ?? updated.location,
            joined: serverUser.joined ?? updated.joined,
            reportsTo: serverUser.reports_to ?? updated.reportsTo,
            phone: serverUser.phone ?? updated.phone,
            twoStepVerification: Boolean(serverUser.two_step_verification),
            phonePrivacy: serverUser.phone_privacy || updated.phonePrivacy,
            lastSeenPrivacy: serverUser.last_seen_privacy || updated.lastSeenPrivacy,
            profilePhotoPrivacy: serverUser.profile_photo_privacy || updated.profilePhotoPrivacy,
            deleteAccountAwayFor: serverUser.delete_account_away_for || updated.deleteAccountAwayFor,
            qrCode: serverUser.qr_code ?? updated.qrCode,
          };
          setUser(syncedUser);
          await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(syncedUser));
          return;
        }
      }
    } catch (e) {
      console.warn('Error updating profile details on server:', e);
    }

    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
  };

  const requestPasswordReset = async (
    email: string
  ): Promise<{ success: boolean; message?: string; error?: string }> => {
    try {
      const res = await fetch(`${API_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: extractErrorMessage(data, 'Could not request reset code.') };
      }
      return { success: true, message: data.message || 'Verification code sent.' };
    } catch (e: any) {
      console.warn('requestPasswordReset failed:', e);
      return { success: false, error: 'Network error connecting to verification service.' };
    }
  };

  const verifyResetCode = async (
    email: string,
    code: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch(`${API_URL}/auth/verify-reset-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code: code.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: extractErrorMessage(data, 'Invalid or expired verification code.') };
      }
      return { success: true };
    } catch (e: any) {
      console.warn('verifyResetCode failed:', e);
      return { success: false, error: 'Network error checking code.' };
    }
  };

  const resetPassword = async (
    email: string,
    newPassword: string,
    code?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const trimmedEmail = email.trim().toLowerCase();

    // Call backend API if code is provided or attempt API reset
    try {
      if (code) {
        const res = await fetch(`${API_URL}/auth/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: trimmedEmail,
            code: code.trim(),
            new_password: newPassword,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { success: false, error: extractErrorMessage(data, 'Failed to reset password.') };
        }
      }
    } catch (e: any) {
      console.warn('Backend reset password error:', e);
      return { success: false, error: 'Network error while resetting password. Please try again.' };
    }

    const userIndex = registeredUsers.findIndex((u) => u.email.toLowerCase() === trimmedEmail);

    let updatedList: UserAccount[];
    if (userIndex !== -1) {
      updatedList = registeredUsers.map((u, idx) => (idx === userIndex ? { ...u, password: newPassword } : u));
    } else {
      updatedList = [...registeredUsers, { ...DEFAULT_USER, email: trimmedEmail, password: newPassword }];
    }

    setRegisteredUsers(updatedList);
    await AsyncStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(updatedList));

    if (user && user.email.toLowerCase() === trimmedEmail) {
      const updatedUser = { ...user, password: newPassword };
      setUser(updatedUser);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updatedUser));
    }

    return { success: true };
  };

  const signOut = async () => {
    setUser(null);
    setIsAuthenticated(false);
    await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
    await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
  };

  const deleteAccount = async (pinOrPassword?: string, reason?: string) => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        const res = await fetch(`${API_URL}/auth/account`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify({
            pin_or_password: pinOrPassword || null,
            reason: reason || null,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { success: false, error: extractErrorMessage(data, 'Failed to delete account') };
        }
      }

      await signOut();
      return { success: true };
    } catch (e: any) {
      console.error('Account deletion error:', e);
      return { success: false, error: e?.message || 'Network error occurred while deleting account' };
    }
  };

  useEffect(() => {
    if (!isAuthenticated || !user?.id || user.location?.trim()) return;
    if (autoLocationAttemptedForUserRef.current === user.id) return;
    autoLocationAttemptedForUserRef.current = user.id;

    let cancelled = false;
    void (async () => {
      const result = await detectDeviceLocation({ requestPermission: true });
      if (cancelled || !result.data?.location) return;
      try {
        const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
        if (!token || cancelled) return;
        const payload: Record<string, string> = { location: result.data.location };
        if (result.data.timezone) payload.timezone = result.data.timezone;
        const res = await fetch(`${API_URL}/auth/me`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        if (!res.ok || cancelled) return;
        const serverUser = await res.json();
        const syncedLocation = serverUser.location || result.data.location;
        setUser((current) => {
          if (!current || current.id !== user.id) return current;
          const next = { ...current, location: syncedLocation };
          void AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
          return next;
        });
      } catch (e) {
        console.warn('Auto-detect location sync failed:', e);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id, user?.location]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoading,
        pendingTwoStepUser,
        requestOtp,
        verifyOtp,
        login,
        verifyTwoStep,
        setTwoStepPassword,
        changeTwoStepPassword,
        disableTwoStep,
        updatePrivacySettings,
        registerAccount,
        updateWorkInfo,
        updateAvatar,
        updateProfileDetails,
        requestPasswordReset,
        verifyResetCode,
        resetPassword,
        refreshUser,
        signOut,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
