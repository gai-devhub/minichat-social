import { TextInput } from '@/context/theme-context';
import React, { useRef } from 'react';
import { Pressable, View } from 'react-native';
import { createStoryStyles as styles } from './createStoryStyles';

export interface TextStoryEditorProps {
  text: string;
  selectedBgColor: string;
  selectedFont: string;
  onChangeText: (text: string) => void;
}

export function TextStoryEditor({
  text,
  selectedBgColor,
  selectedFont,
  onChangeText,
}: TextStoryEditorProps) {
  const textStatusInputRef = useRef<TextInput>(null);

  const len = text.length;
  const rawLines = (text.match(/\n/g) || []).length + 1;

  // Calculate dynamic font size based on length and line count
  let fontSize = 28;
  if (len === 0) {
    fontSize = 22; // Sleek, clean placeholder size
  } else if (rawLines >= 8 || len > 280) {
    fontSize = 15;
  } else if (rawLines >= 6 || len > 180) {
    fontSize = 17;
  } else if (rawLines >= 5 || len > 120) {
    fontSize = 19;
  } else if (rawLines >= 4 || len > 80) {
    fontSize = 22;
  } else if (rawLines >= 3 || len > 45) {
    fontSize = 25;
  } else if (rawLines >= 2 || len > 20) {
    fontSize = 27;
  } else {
    fontSize = 29;
  }
  const lineHeight = Math.round(fontSize * 1.38);

  // Calculate visual rows so flexbox centers the input block in the exact middle of the card
  const paragraphs = (text || '').split('\n');
  const charsPerLine = fontSize >= 26 ? 18 : fontSize >= 22 ? 22 : fontSize >= 18 ? 28 : 34;
  let totalVisualLines = 0;
  for (const p of paragraphs) {
    totalVisualLines += Math.max(1, Math.ceil((p.length || 1) / charsPerLine));
  }
  const rows = Math.max(1, totalVisualLines);

  return (
    <View style={[styles.previewCard, styles.textPreviewCard, { backgroundColor: selectedBgColor }]}>
      <Pressable
        style={styles.textInputWrapper}
        onPress={() => textStatusInputRef.current?.focus()}
        accessibilityRole="button"
        accessibilityLabel="Enter status text"
      >
        <TextInput
          {...({ preserveFont: true } as any)}
          ref={textStatusInputRef}
          value={text}
          onChangeText={onChangeText}
          placeholder="Type a status..."
          placeholderTextColor="rgba(255,255,255,0.65)"
          multiline
          scrollEnabled={false}
          textAlignVertical="center"
          numberOfLines={rows}
          maxLength={600}
          style={[
            styles.textStatusInput,
            {
              fontFamily: selectedFont,
              fontSize,
              lineHeight,
              height: lineHeight * rows,
              maxHeight: '90%',
            },
          ]}
        />
      </Pressable>
    </View>
  );
}

