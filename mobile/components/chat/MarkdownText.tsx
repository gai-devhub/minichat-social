import React from 'react';
import { Text } from '@/context/theme-context';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';

function renderInline(text: string, baseStyle: any, boldFamily: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <Text key={key++} {...({ preserveFont: true } as any)} style={[baseStyle, { fontFamily: boldFamily, fontWeight: '700' }]}>
          {token.slice(2, -2)}
        </Text>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <Text key={key++} {...({ preserveFont: true } as any)} style={[baseStyle, { fontStyle: 'italic' }]}>
          {token.slice(1, -1)}
        </Text>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <Text
          key={key++}
          {...({ preserveFont: true } as any)}
          style={[baseStyle, { fontFamily: 'monospace', fontSize: 13 }]}
        >
          {token.slice(1, -1)}
        </Text>,
      );
    }
    lastIndex = pattern.lastIndex;
  }
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(trimmed) || /^\|(\s*:?-+:?\s*\|)+$/.test(trimmed);
}

export function MarkdownText({ content }: { content: string }) {
  const colors = useColors();
  const baseTextStyle = {
    fontSize: 15,
    lineHeight: 21,
    color: colors.foreground,
    fontFamily: colors.chatFontFamily,
  };
  const boldFamily = colors.chatFontFamilyBold;

  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <ScrollView
          key={key++}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[styles.codeBlock, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Text {...({ preserveFont: true } as any)} style={{ fontFamily: 'monospace', fontSize: 12.5, lineHeight: 18, color: colors.foreground }}>
            {codeLines.join('\n')}
          </Text>
        </ScrollView>,
      );
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(parseTableRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <View key={key++} style={styles.tableList}>
          {rows.map((row, rIdx) => {
            const primaryIdx = row[1]?.trim() ? 1 : 0;
            const primaryText = row[primaryIdx] ?? '';
            const details = headers
              .map((h, cIdx) => ({ label: h, value: (row[cIdx] ?? '').trim(), idx: cIdx }))
              .filter((d) => d.idx !== primaryIdx && d.value && d.value !== '-' && d.value !== '—');
            return (
              <View
                key={rIdx}
                style={[
                  styles.tableCardRow,
                  { borderBottomColor: colors.border },
                  rIdx === rows.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 },
                ]}
              >
                {Boolean(primaryText) && (
                  <Text {...({ preserveFont: true } as any)} style={[baseTextStyle, { fontSize: 14.5, lineHeight: 20, fontFamily: boldFamily, fontWeight: '700' }]}>
                    {renderInline(primaryText, { ...baseTextStyle, fontSize: 14.5, lineHeight: 20 }, boldFamily)}
                  </Text>
                )}
                {details.map((d) => (
                  <Text key={d.idx} {...({ preserveFont: true } as any)} style={[baseTextStyle, { fontSize: 13, lineHeight: 18, color: colors.mutedForeground }]}>
                    <Text {...({ preserveFont: true } as any)} style={{ fontFamily: boldFamily, fontWeight: '600', color: colors.foreground }}>
                      {d.label}:{' '}
                    </Text>
                    {renderInline(d.value, { ...baseTextStyle, fontSize: 13, lineHeight: 18, color: colors.mutedForeground }, boldFamily)}
                  </Text>
                ))}
              </View>
            );
          })}
        </View>,
      );
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      const level = headingMatch[1].length;
      const fontSize = level === 1 ? 18 : level === 2 ? 16.5 : 15.5;
      blocks.push(
        <Text key={key++} {...({ preserveFont: true } as any)} style={[baseTextStyle, { fontSize, lineHeight: fontSize + 6, fontFamily: boldFamily, fontWeight: '700' }]}>
          {renderInline(headingMatch[2], { ...baseTextStyle, fontSize }, boldFamily)}
        </Text>,
      );
      i += 1;
      continue;
    }

    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <View key={key++} style={styles.list}>
          {items.map((item, idx) => (
            <View key={idx} style={styles.listItem}>
              <Text {...({ preserveFont: true } as any)} style={baseTextStyle}>•</Text>
              <Text {...({ preserveFont: true } as any)} style={[baseTextStyle, { flex: 1 }]}>
                {renderInline(item, baseTextStyle, boldFamily)}
              </Text>
            </View>
          ))}
        </View>,
      );
      continue;
    }

    const numMatch = /^\s*(\d+)\.\s+/.exec(line);
    if (numMatch) {
      const items: Array<{ num: string; text: string }> = [];
      while (i < lines.length) {
        const m = /^\s*(\d+)\.\s+(.*)$/.exec(lines[i]);
        if (!m) break;
        items.push({ num: m[1], text: m[2] });
        i += 1;
      }
      blocks.push(
        <View key={key++} style={styles.list}>
          {items.map((item, idx) => (
            <View key={idx} style={styles.listItem}>
              <Text {...({ preserveFont: true } as any)} style={[baseTextStyle, { fontFamily: boldFamily }]}>{item.num}.</Text>
              <Text {...({ preserveFont: true } as any)} style={[baseTextStyle, { flex: 1 }]}>
                {renderInline(item.text, baseTextStyle, boldFamily)}
              </Text>
            </View>
          ))}
        </View>,
      );
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,3})\s+/.test(lines[i].trim()) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <Text key={key++} {...({ preserveFont: true } as any)} style={baseTextStyle}>
        {renderInline(paraLines.join('\n'), baseTextStyle, boldFamily)}
      </Text>,
    );
  }

  return <View style={styles.root}>{blocks}</View>;
}

const styles = StyleSheet.create({
  root: {
    gap: 8,
  },
  list: {
    gap: 4,
    paddingLeft: 4,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  codeBlock: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  tableList: {
    width: '100%',
  },
  tableCardRow: {
    paddingVertical: 10,
    gap: 3,
    borderBottomWidth: 1,
  },
});
