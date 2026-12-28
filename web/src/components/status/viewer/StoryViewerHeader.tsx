import { Pause, Play, Trash2, X } from 'lucide-react';
import { Avatar } from '../../common/Avatar';
import { relativeTime } from '../../../lib/format';
import type { StatusStory } from '../../../lib/types';
import type { StoryUserGroup } from './constants';

export function StoryViewerHeader({
  activeGroup,
  activeStory,
  isMine,
  paused,
  onTogglePause,
  onDeleteStory,
  onClose,
}: {
  activeGroup: StoryUserGroup;
  activeStory: StatusStory;
  isMine: boolean;
  paused: boolean;
  onTogglePause: () => void;
  onDeleteStory: () => void;
  onClose: () => void;
}) {
  return (
    <header className="story-viewer__head">
      <div className="story-viewer__user">
        <Avatar name={activeGroup.userName} src={activeGroup.userAvatar} size="sm" />
        <div>
          <strong>{isMine ? 'Me' : activeGroup.userName}</strong>
          <span>{activeStory.time_ago || relativeTime(activeStory.created_at)}</span>
        </div>
      </div>
      <div className="story-viewer__head-actions">
        <button
          type="button"
          className="story-viewer__icon-btn"
          onClick={onTogglePause}
          aria-label={paused ? 'Resume' : 'Pause'}
          title={paused ? 'Resume' : 'Pause'}
        >
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
        {isMine && (
          <button
            type="button"
            className="story-viewer__icon-btn is-danger"
            onClick={onDeleteStory}
            aria-label="Delete status"
            title="Delete status"
          >
            <Trash2 size={15} />
          </button>
        )}
        <button type="button" className="story-viewer__icon-btn" onClick={onClose} aria-label="Close">
          <X size={17} />
        </button>
      </div>
    </header>
  );
}
