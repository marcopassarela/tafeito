"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { api } from "@/lib/api";

type ChatMessage = {
  id: string;
  body: string;
  createdAt: string;
  expiresAt: string;
  sender: {
    id: string;
    name: string;
    role: string;
  };
  mine: boolean;
};

type ChatResponse = {
  messages: ChatMessage[];
  typing: boolean;
};

type ServiceChatProps = {
  requestId: string;
  title: string;
};

export function ServiceChat({ requestId, title }: ServiceChatProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [body, setBody] = useState("");
  const [typing, setTyping] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useBodyScrollLock(open);
  const listRef = useRef<HTMLDivElement>(null);
  const typingIntervalRef = useRef<number | null>(null);

  const updateTyping = useCallback(async (isTyping: boolean) => {
    try {
      await api<{ ok: boolean }>(
        `/service-requests/${requestId}/typing`,
        { typing: isTyping },
        "POST"
      );
    } catch {
      // O indicador é temporário e não deve interromper o envio de mensagens.
    }
  }, [requestId]);

  const stopTyping = useCallback(() => {
    if (typingIntervalRef.current !== null) {
      window.clearInterval(typingIntervalRef.current);
      typingIntervalRef.current = null;
    }
    void updateTyping(false);
  }, [updateTyping]);

  const startTyping = useCallback(() => {
    if (typingIntervalRef.current !== null) return;

    void updateTyping(true);
    typingIntervalRef.current = window.setInterval(() => {
      void updateTyping(true);
    }, 2000);
  }, [updateTyping]);

  const loadMessages = useCallback(async () => {
    try {
      const data = await api<ChatResponse>(
        `/service-requests/${requestId}/messages`
      );
      setMessages(data.messages);
      setTyping(data.typing);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar a conversa.");
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    if (!open) return;

    setLoading(true);
    void loadMessages();

    const timer = window.setInterval(() => {
      void loadMessages();
    }, 2000);

    return () => {
      window.clearInterval(timer);
      stopTyping();
    };
  }, [open, loadMessages, stopTyping]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open]);

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = body.trim();

    if (!content || sending) return;

    stopTyping();
    setSending(true);
    setError("");

    try {
      await api<ChatMessage>(
        `/service-requests/${requestId}/messages`,
        { body: content },
        "POST"
      );
      setBody("");
      await loadMessages();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar a mensagem.");
    } finally {
      setSending(false);
    }
  }

  function closeChat() {
    stopTyping();
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        className="service-chat-trigger"
        onClick={() => setOpen(true)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
        </svg>
        Abrir conversa
      </button>

      {open && (
        <div
          className="service-chat-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeChat();
          }}
        >
          <section
            className="service-chat-modal"
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            <header className="service-chat-header">
              <div>
                <h2>{title}</h2>
                <span>Mensagens disponíveis por 24 horas</span>
              </div>
              <button
                type="button"
                className="service-chat-close"
                onClick={closeChat}
                aria-label="Fechar conversa"
              >
                ×
              </button>
            </header>

            <div className="service-chat-messages" ref={listRef}>
              {loading && messages.length === 0 && (
                <p className="service-chat-empty">Carregando mensagens...</p>
              )}

              {!loading && messages.length === 0 && (
                <p className="service-chat-empty">
                  Nenhuma mensagem ainda. Inicie a conversa.
                </p>
              )}

              {messages.map((message) => (
                <article
                  key={message.id}
                  className={`service-chat-message ${message.mine ? "mine" : "theirs"}`}
                >
                  <span>{message.mine ? "Você" : message.sender.name}</span>
                  <p>{message.body}</p>
                  <time dateTime={message.createdAt}>
                    {new Date(message.createdAt).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </article>
              ))}

              {typing && (
                <p className="service-chat-typing" aria-live="polite">
                  Digitando<span className="service-chat-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
                </p>
              )}
            </div>

            {error && <p className="service-chat-error">{error}</p>}

            <form className="service-chat-form" onSubmit={sendMessage}>
              <textarea
                value={body}
                onChange={(event) => {
                  const value = event.target.value;
                  setBody(value);

                  if (value.trim()) {
                    startTyping();
                  } else {
                    stopTyping();
                  }
                }}
                placeholder="Digite sua mensagem..."
                maxLength={2000}
                rows={3}
                disabled={sending}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              <div className="service-chat-form-footer">
                <span>{body.length}/2000</span>
                <button
                  type="submit"
                  className="service-chat-send"
                  disabled={!body.trim() || sending}
                  aria-label="Enviar mensagem"
                  title="Enviar mensagem"
                >
                  {sending ? (
                    <span className="service-chat-send-loading">...</span>
                  ) : (
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 12 20 4l-5 16-3-7-8-1Z" />
                      <path d="m12 13 8-9" />
                    </svg>
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
