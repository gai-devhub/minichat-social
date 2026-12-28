import { useEffect, useState } from 'react';
import { ChevronLeft, Mic, Paperclip, Send, Smile } from 'lucide-react';
import { MarkdownText } from '../MarkdownText';
import { TypingIndicator } from '../chat-helpers';
import { chatWithAi, fetchAiMessages } from '../../../services/chats';

export interface AiChatPaneProps {
  aiIconSrc: string;
  onClose: () => void;
  notify: (message: string) => void;
  notifyError: (message: string) => void;
}

export function AiChatPane({ aiIconSrc, onClose, notify, notifyError }: AiChatPaneProps) {
  const [aiMessages, setAiMessages] = useState<
    Array<{ id: string; role: 'user' | 'assistant'; content: string }>
  >([]);
  const [aiDraft, setAiDraft] = useState('');
  const [aiSending, setAiSending] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchAiMessages()
      .then((res) => {
        if (!active) return;
        setAiMessages(
          (res.messages ?? []).map((m, idx) => ({
            id: `ai-hist-${idx}`,
            role: m.role,
            content: m.content,
          })),
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const handleSendAi = async () => {
    const content = aiDraft.trim();
    if (!content || aiSending) return;
    const userMsg = { id: `ai-u-${Date.now()}`, role: 'user' as const, content };
    const nextHistory = [...aiMessages, userMsg];
    setAiMessages(nextHistory);
    setAiDraft('');
    setAiSending(true);
    try {
      const res = await chatWithAi(nextHistory.map((m) => ({ role: m.role, content: m.content })));
      setAiMessages((prev) => [
        ...prev,
        { id: `ai-a-${Date.now()}`, role: 'assistant', content: res.reply },
      ]);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'AI could not reply right now');
    } finally {
      setAiSending(false);
    }
  };

  return (
    <>
      <header className="chat__thread-head">
        <div className="chat__thread-pill">
          <button
            type="button"
            className="icon-btn chat__back"
            onClick={onClose}
            aria-label="Back to conversations"
          >
            <ChevronLeft size={17} />
          </button>
          <div className="chat__thread-profile-trigger" style={{ cursor: 'default' }}>
            <img
              src={aiIconSrc}
              alt="Gil"
              style={{ width: 34, height: 34, objectFit: 'contain', flexShrink: 0 }}
            />
            <div className="chat__thread-titles">
              <div className="chat__thread-name">Gil</div>
              <div className="chat__thread-sub" style={{ color: 'var(--primary)' }}>
                Staff AI Researcher
              </div>
            </div>
          </div>
        </div>
      </header>
      <div
        className="chat__scroll"
        style={
          aiMessages.length === 0
            ? { display: 'flex', alignItems: 'center', justifyContent: 'center' }
            : undefined
        }
      >
        {aiMessages.length === 0 ? (
          <div className="ai-chat__welcome" style={{ paddingTop: 64, paddingBottom: 80 }}>
            <img
              src={aiIconSrc}
              alt=""
              aria-hidden="true"
              style={{ width: 68, height: 68, objectFit: 'contain' }}
            />
            <h2>Hi, I’m Gil</h2>
            <p>Ask me a question or share a file to get started.</p>
          </div>
        ) : (
          <div className="chat__day-group" style={{ paddingTop: 12 }}>
            {aiMessages.map((msg) => {
              const isMe = msg.role === 'user';
              return (
                <div key={msg.id} className={`bubble-row${isMe ? ' is-me' : ''}`}>
                  <article className={`bubble-clean${isMe ? ' is-me' : ' bubble-clean--ai'}`}>
                    {!isMe && <span className="bubble-clean__indicator" aria-hidden="true" />}
                    <div className="bubble-clean__body">
                      {isMe ? (
                        <span className="bubble-clean__text" style={{ whiteSpace: 'pre-wrap' }}>
                          {msg.content}
                        </span>
                      ) : (
                        <MarkdownText content={msg.content} />
                      )}
                    </div>
                    {isMe && <span className="bubble-clean__indicator" aria-hidden="true" />}
                  </article>
                </div>
              );
            })}
            {aiSending && (
              <div className="bubble-row">
                <article className="bubble-clean">
                  <span className="bubble-clean__indicator" aria-hidden="true" />
                  <div className="bubble-clean__body">
                    <TypingIndicator />
                  </div>
                </article>
              </div>
            )}
          </div>
        )}
      </div>
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSendAi();
        }}
      >
        <div className="composer__row">
          <button
            type="button"
            className="composer__action"
            title="Attach file"
            aria-label="Attach file"
            onClick={() => notify('Text prompts are ready; file attachments for AI are coming soon')}
          >
            <Paperclip size={18} />
          </button>
          <div className="composer__box">
            <textarea
              className="composer__input"
              rows={1}
              value={aiDraft}
              disabled={aiSending}
              aria-label="Write a message"
              placeholder="Write a message..."
              onChange={(event) => setAiDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void handleSendAi();
                }
              }}
            />
            <button
              type="button"
              className="composer__emoji-btn"
              aria-label="Add emoji"
              title="Emoji"
              onClick={() => setAiDraft((prev) => `${prev}😊`)}
            >
              <Smile size={18} />
            </button>
          </div>
          <button
            type={aiDraft.trim() ? 'submit' : 'button'}
            className="composer__send"
            disabled={aiSending}
            aria-label={aiDraft.trim() ? 'Send message' : 'Record voice message'}
            title={aiDraft.trim() ? 'Send' : 'Voice message'}
            onClick={!aiDraft.trim() ? () => notify('Type a message to chat with Gil') : undefined}
          >
            {aiDraft.trim() ? <Send size={17} /> : <Mic size={18} />}
          </button>
        </div>
      </form>
    </>
  );
}
