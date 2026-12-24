import React, { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';

export interface DocumentTypeMeta {
  kind: 'pdf' | 'word' | 'excel' | 'ppt' | 'csv' | 'text' | 'archive' | 'other';
  ext: string;
  label: string;
  color: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export function getDocumentMeta(urlOrName?: string | null): DocumentTypeMeta {
  const clean = (urlOrName || '').split('?')[0].split('#')[0];
  const ext = (clean.split('.').pop() || '').toLowerCase();

  if (ext === 'pdf') {
    return { kind: 'pdf', ext: 'PDF', label: 'PDF Document', color: '#DC2626', icon: 'document-text' };
  }
  if (ext === 'doc' || ext === 'docx' || ext === 'rtf' || ext === 'odt') {
    return { kind: 'word', ext: ext.toUpperCase(), label: 'Word Document', color: '#2563EB', icon: 'document' };
  }
  if (ext === 'xls' || ext === 'xlsx' || ext === 'ods') {
    return { kind: 'excel', ext: ext.toUpperCase(), label: 'Excel Spreadsheet', color: '#16A34A', icon: 'grid' };
  }
  if (ext === 'csv') {
    return { kind: 'csv', ext: 'CSV', label: 'CSV Table', color: '#059669', icon: 'grid-outline' };
  }
  if (ext === 'ppt' || ext === 'pptx' || ext === 'odp' || ext === 'key') {
    return { kind: 'ppt', ext: ext.toUpperCase(), label: 'PowerPoint Slides', color: '#EA580C', icon: 'easel' };
  }
  if (['txt', 'md', 'json', 'xml', 'yaml', 'yml', 'log'].includes(ext)) {
    return { kind: 'text', ext: ext.toUpperCase(), label: 'Text File', color: '#475569', icon: 'code-slash' };
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
    return { kind: 'archive', ext: ext.toUpperCase(), label: 'Archive', color: '#7C3AED', icon: 'archive' };
  }
  return {
    kind: 'other',
    ext: ext ? ext.slice(0, 5).toUpperCase() : 'FILE',
    label: 'Document',
    color: '#64748B',
    icon: 'document-attach',
  };
}

export function DocumentPreviewCard({
  uri,
  fileName,
  mine = false,
}: {
  uri: string;
  fileName?: string | null;
  mine?: boolean;
}) {
  const colors = useColors();
  const [modalVisible, setModalVisible] = useState(false);
  const [textSnippet, setTextSnippet] = useState<string | null>(null);
  const displayName =
    (fileName && fileName.trim()) ||
    decodeURIComponent(uri.split('/').pop()?.split('?')[0] || 'Document');
  const meta = getDocumentMeta(displayName || uri);

  const handleOpenPreview = async () => {
    Haptics.selectionAsync();
    if (meta.kind === 'text' || meta.kind === 'csv') {
      setModalVisible(true);
      try {
        const res = await fetch(uri);
        if (res.ok) {
          const text = await res.text();
          setTextSnippet(text.slice(0, 12000));
        }
      } catch {
        setTextSnippet(null);
      }
      return;
    }

    if (meta.kind === 'pdf' || meta.kind === 'word' || meta.kind === 'excel' || meta.kind === 'ppt') {
      try {
        await WebBrowser.openBrowserAsync(uri);
        return;
      } catch {
        // Fallback to modal
      }
    }
    setModalVisible(true);
  };

  return (
    <>
      <Pressable
        onPress={handleOpenPreview}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: mine ? 'rgba(0,0,0,0.16)' : colors.muted,
            borderColor: mine ? 'rgba(255,255,255,0.16)' : colors.border,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <View style={[styles.iconBox, { backgroundColor: meta.color + '22' }]}>
          <Ionicons name={meta.icon} size={22} color={meta.color} />
          <View style={[styles.extPill, { backgroundColor: meta.color }]}>
            <Text style={styles.extText}>{meta.ext}</Text>
          </View>
        </View>
        <View style={styles.info}>
          <Text
            style={[styles.name, { color: mine ? '#FFFFFF' : colors.foreground }]}
            numberOfLines={1}
          >
            {displayName}
          </Text>
          <Text
            style={[
              styles.meta,
              { color: mine ? 'rgba(255,255,255,0.75)' : colors.mutedForeground },
            ]}
          >
            {meta.label} · Tap to preview
          </Text>
        </View>
        <Ionicons
          name="eye-outline"
          size={18}
          color={mine ? '#FFFFFF' : colors.primary}
        />
      </Pressable>

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <View style={[styles.extPillLarge, { backgroundColor: meta.color }]}>
                <Text style={styles.extTextLarge}>{meta.ext}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: colors.foreground }]} numberOfLines={1}>
                  {displayName}
                </Text>
                <Text style={[styles.modalSub, { color: colors.mutedForeground }]}>
                  {meta.label}
                </Text>
              </View>
              <Pressable onPress={() => setModalVisible(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.foreground} />
              </Pressable>
            </View>

            {textSnippet ? (
              <ScrollView style={[styles.codeScroll, { backgroundColor: colors.background }]}>
                <Text style={[styles.codeText, { color: colors.foreground }]}>
                  {textSnippet}
                </Text>
              </ScrollView>
            ) : (
              <View style={styles.fallbackBox}>
                <Ionicons name={meta.icon} size={44} color={meta.color} />
                <Text style={[styles.fallbackText, { color: colors.mutedForeground }]}>
                  Open this {meta.label} in the system viewer.
                </Text>
              </View>
            )}

            <Pressable
              onPress={() => {
                void Linking.openURL(uri).catch(() => {});
              }}
              style={[styles.openBtn, { backgroundColor: colors.primary }]}
            >
              <Ionicons name="open-outline" size={16} color="#FFFFFF" />
              <Text style={styles.openBtnText}>Open Document</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 12,
    minWidth: 215,
  },
  iconBox: {
    width: 42,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  extPill: {
    position: 'absolute',
    bottom: -3,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  extText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '800',
  },
  info: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  meta: {
    fontSize: 11.5,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    gap: 14,
    maxHeight: '78%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  extPillLarge: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  extTextLarge: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  modalTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  modalSub: {
    fontSize: 12,
  },
  codeScroll: {
    maxHeight: 320,
    borderRadius: 12,
    padding: 12,
  },
  codeText: {
    fontSize: 12,
    lineHeight: 18,
  },
  fallbackBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    gap: 10,
  },
  fallbackText: {
    fontSize: 13.5,
    textAlign: 'center',
  },
  openBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
  },
  openBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
