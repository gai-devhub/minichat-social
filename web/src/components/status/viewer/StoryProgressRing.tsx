import type { StatusStory } from '../../../lib/types';

export function StoryProgressRing({
  stories,
  storyIndex,
  progress,
}: {
  stories: StatusStory[];
  storyIndex: number;
  progress: number;
}) {
  const count = stories.length;
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const gapLength = count > 1 ? 4.5 : 0;
  const segmentLength = Math.max(2, (circumference - count * gapLength) / count);
  const gapDeg = (gapLength / circumference) * 360;

  return (
    <div
      className="story-viewer__ring"
      aria-label={`Status ${storyIndex + 1} of ${count}`}
    >
      <svg viewBox="0 0 38 38" className="story-viewer__ring-svg" aria-hidden="true">
        {stories.map((story, idx) => {
          const startAngle = -90 + (idx * 360) / count + gapDeg / 2;
          const fillRatio =
            idx < storyIndex ? 1 : idx === storyIndex ? Math.min(1, Math.max(0, progress / 100)) : 0;
          const fillLength = segmentLength * fillRatio;

          return (
            <g key={story.id} transform={`rotate(${startAngle} 19 19)`}>
              <circle
                cx="19"
                cy="19"
                r={radius}
                fill="none"
                stroke="rgba(255, 255, 255, 0.28)"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeDasharray={`${segmentLength} ${circumference}`}
              />
              {fillLength > 0 && (
                <circle
                  cx="19"
                  cy="19"
                  r={radius}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeDasharray={`${fillLength} ${circumference}`}
                />
              )}
            </g>
          );
        })}
      </svg>
      <span className="story-viewer__ring-label">
        {count > 1 ? `${storyIndex + 1}/${count}` : '1'}
      </span>
    </div>
  );
}
