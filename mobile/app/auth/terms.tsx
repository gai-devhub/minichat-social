import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';

import { LegalDocumentScreen, TERMS_SECTIONS } from '@/components/legal/LegalDocument';

export default function TermsOfServicePage() {
  const { agree } = useLocalSearchParams<{ agree?: string }>();
  const requireAgreement = agree === '1';

  return (
    <LegalDocumentScreen
      title="Terms of Service"
      intro="These terms explain how you can use MiniChat and what you can expect from us. Please read them to the end before continuing."
      sections={TERMS_SECTIONS}
      requireAgreement={requireAgreement}
      onAgree={() => router.replace('/auth/phone-verify' as any)}
      footerLink={{
        label: 'Read our Privacy Policy',
        onPress: () => router.push('/auth/privacy' as any),
      }}
    />
  );
}
