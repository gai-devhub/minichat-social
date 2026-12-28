import { CalendarDays } from 'lucide-react';
import { Avatar } from '../../common/Avatar';
import type { Conversation } from '../../../lib/types';

export function ConversationIntroCard({
  conversation,
  startedAt,
}: {
  conversation: Conversation;
  startedAt?: string;
}) {
  const firstName = conversation.is_team ? conversation.name : conversation.name.split(' ')[0];
  const dateObj = startedAt ? new Date(startedAt) : new Date();
  const dateText = Number.isNaN(dateObj.getTime())
    ? ''
    : dateObj.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="chat__intro-wrap">
      <div className="chat__intro-card">
        <div className="chat__intro-content">
          <Avatar name={conversation.name} src={conversation.avatar_url} size="lg" />
          <h3 className="chat__intro-name">{conversation.name}</h3>
          <p className="chat__intro-sub">
            This is the beginning of your conversation with {firstName}
          </p>
          {dateText && (
            <span className="chat__intro-date">
              <CalendarDays size={13} />
              <span>{dateText}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
