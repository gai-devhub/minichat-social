import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';

import { LegalDocumentScreen, PRIVACY_SECTIONS } from '@/components/legal/LegalDocument';

export default function PrivacyPolicyPage() {
  const { agree } = useLocalSearchParams<{ agree?: string }>();
  const requireAgreement = agree === '1';

  return (
    <LegalDocumentScreen
      title="Privacy Policy"
      intro="Your privacy matters. This policy explains what information MiniChat collects, how it is protected, and the controls you have over it."
      sections={PRIVACY_SECTIONS}
      requireAgreement={requireAgreement}
      onAgree={() => router.replace('/auth/phone-verify' as any)}
      footerLink={{
        label: 'Read our Terms of Service',
        onPress: () => router.push('/auth/terms' as any),
      }}
    />
  );
}
