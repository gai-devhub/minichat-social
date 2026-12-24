export function TypingIndicator({
  label = 'typing',
}: {
  label?: string;
}) {
  return (
    <span className="typing-indicator" aria-label="Typing">
      <span className="typing-indicator__label">{label}</span>
      <span className="typing-indicator__dots" aria-hidden="true">
        <span className="typing-indicator__dot" />
        <span className="typing-indicator__dot" />
        <span className="typing-indicator__dot" />
      </span>
    </span>
  );
}
