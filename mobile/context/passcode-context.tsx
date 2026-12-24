import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import React, { createContext, useContext, useEffect, useState } from 'react';

const PASSCODE_PIN_KEY = '@minichat_passcode_pin';
const BIOMETRICS_KEY = '@minichat_passcode_biometrics';

interface PasscodeContextType {
  isPasscodeSet: boolean;
  passcode: string | null;
  isBiometricsEnabled: boolean;
  isUnlocked: boolean;
  isLoadingPasscode: boolean;
  setPasscodeLock: (pin: string, enableBiometrics?: boolean) => Promise<void>;
  disablePasscodeLock: () => Promise<void>;
  setBiometrics: (enabled: boolean) => Promise<void>;
  verifyPasscode: (enteredPin: string) => boolean;
  authenticateWithBiometrics: () => Promise<boolean>;
  lock: () => void;
  unlock: () => void;
}

const PasscodeContext = createContext<PasscodeContextType | undefined>(undefined);

export function PasscodeProvider({ children }: { children: React.ReactNode }) {
  const [passcode, setPasscode] = useState<string | null>(null);
  const [isBiometricsEnabled, setIsBiometricsEnabled] = useState<boolean>(false);
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [isLoadingPasscode, setIsLoadingPasscode] = useState<boolean>(true);

  useEffect(() => {
    loadPasscodeState();
  }, []);

  const loadPasscodeState = async () => {
    try {
      const storedPin = await AsyncStorage.getItem(PASSCODE_PIN_KEY);
      const storedBio = await AsyncStorage.getItem(BIOMETRICS_KEY);

      if (storedPin && storedPin.length === 6) {
        setPasscode(storedPin);
        setIsBiometricsEnabled(storedBio === 'true');
        setIsUnlocked(false); // Locked by default on startup if passcode is set
      } else {
        setPasscode(null);
        setIsBiometricsEnabled(false);
        setIsUnlocked(true);
      }
    } catch (e) {
      console.warn('Error loading passcode lock:', e);
      setIsUnlocked(true);
    } finally {
      setIsLoadingPasscode(false);
    }
  };

  const setPasscodeLock = async (pin: string, enableBiometrics = false) => {
    if (pin.length !== 6) return;
    setPasscode(pin);
    setIsBiometricsEnabled(enableBiometrics);
    setIsUnlocked(true);
    await AsyncStorage.setItem(PASSCODE_PIN_KEY, pin);
    await AsyncStorage.setItem(BIOMETRICS_KEY, enableBiometrics ? 'true' : 'false');
  };

  const disablePasscodeLock = async () => {
    setPasscode(null);
    setIsBiometricsEnabled(false);
    setIsUnlocked(true);
    await AsyncStorage.removeItem(PASSCODE_PIN_KEY);
    await AsyncStorage.removeItem(BIOMETRICS_KEY);
  };

  const setBiometrics = async (enabled: boolean) => {
    setIsBiometricsEnabled(enabled);
    await AsyncStorage.setItem(BIOMETRICS_KEY, enabled ? 'true' : 'false');
  };

  const verifyPasscode = (enteredPin: string): boolean => {
    if (!passcode) return true;
    if (enteredPin === passcode) {
      setIsUnlocked(true);
      return true;
    }
    return false;
  };

  const authenticateWithBiometrics = async (): Promise<boolean> => {
    if (!passcode || !isBiometricsEnabled) return false;
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !isEnrolled) return false;

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock MiniChat with Biometrics',
        fallbackLabel: 'Enter Passcode',
      });

      if (result.success) {
        setIsUnlocked(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const lock = () => {
    if (passcode) {
      setIsUnlocked(false);
    }
  };

  const unlock = () => {
    setIsUnlocked(true);
  };

  return (
    <PasscodeContext.Provider
      value={{
        isPasscodeSet: Boolean(passcode),
        passcode,
        isBiometricsEnabled,
        isUnlocked,
        isLoadingPasscode,
        setPasscodeLock,
        disablePasscodeLock,
        setBiometrics,
        verifyPasscode,
        authenticateWithBiometrics,
        lock,
        unlock,
      }}
    >
      {children}
    </PasscodeContext.Provider>
  );
}

export function usePasscode() {
  const context = useContext(PasscodeContext);
  if (!context) {
    throw new Error('usePasscode must be used within a PasscodeProvider');
  }
  return context;
}
