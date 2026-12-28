import { useToast } from '../../common/Toast';

export function TextComposerStage({
  text,
  fontCss,
  onChangeText,
}: {
  text: string;
  fontCss: string;
  onChangeText: (next: string) => void;
}) {
  const { notifyError } = useToast();

  return (
    <textarea
      className="status-creator__textarea"
      style={{ fontFamily: fontCss }}
      rows={1}
      autoFocus
      value={text}
      onChange={(e) => {
        const el = e.currentTarget;
        let nextVal = e.target.value;
        const maxLines = 20;
        const maxChars = 700;
        let clamped = false;
        if (nextVal.length > maxChars) {
          nextVal = nextVal.slice(0, maxChars);
          el.value = nextVal;
          clamped = true;
        }
        const lineH = parseFloat(getComputedStyle(el).lineHeight) || 32;
        const maxAllowedHeight = Math.ceil(lineH * maxLines) + 8;
        el.style.height = 'auto';
        if (el.scrollHeight > maxAllowedHeight && nextVal.length > text.length) {
          let lo = Math.min(text.length, nextVal.length);
          let hi = nextVal.length;
          while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2);
            el.value = nextVal.slice(0, mid);
            el.style.height = 'auto';
            if (el.scrollHeight <= maxAllowedHeight) {
              lo = mid;
            } else {
              hi = mid - 1;
            }
          }
          nextVal = nextVal.slice(0, lo);
          el.value = nextVal;
          el.style.height = 'auto';
          clamped = true;
        }
        if (clamped) {
          notifyError(`Status text is limited to ${maxLines} lines / ${maxChars} characters (${nextVal.length} characters kept).`);
        }
        onChangeText(nextVal);
        el.style.height = `${el.scrollHeight}px`;
      }}
      placeholder="Type a status..."
    />
  );
}
