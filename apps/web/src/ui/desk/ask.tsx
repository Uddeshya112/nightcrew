'use client';
import { useEffect, useRef, useState } from 'react';
import * as actions from '@/server/actions.ts';
import type { MessageView } from '@/server/types.ts';
import { Icon, type IconName } from '../kit/icon.tsx';
import { Dialog } from '../kit/parts.tsx';
import { useDesk } from './context.tsx';

const STARTERS = [
  'What should my next video be, and why?',
  'What do my best videos have in common?',
  'Which openings lose viewers?',
];

/** A conversation with the crew. It answers from the channel's numbers and the memory, and says from where. */
export function AskPanel({ onClose }: { onClose: () => void }) {
  const { ws, run, say } = useDesk();
  const [question, setQuestion] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  // In braces, because newer browsers return a promise from scrolling and React would take it for a clean-up.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scrolls when a message arrives or a question is sent
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [ws.messages.length, question]);
  const send = async (q: string) => {
    if (!q.trim()) return;
    if (ws.demo) return say('In your own copy the crew answers here, from your own numbers.');
    setQuestion(q);
    await run(() => actions.ask(q));
    setQuestion(null);
  };
  return (
    <Dialog title="Ask the crew" onClose={onClose} className="side">
      <div className="talk">
        {!ws.messages.length && !question && (
          <div className="stack">
            <p className="quiet">
              Ask about your numbers, your niche or a video. The crew can also add an idea or remember something for
              you.
            </p>
            {STARTERS.map((s) => (
              <button type="button" className="starter" key={s} onClick={() => void send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {ws.messages.map((m) => (
          <Message key={m.id} message={m} />
        ))}
        {question && (
          <>
            <p className="said" data-role="you">
              {question}
            </p>
            <p className="quiet" role="status">
              Reading your numbers and the memory
            </p>
          </>
        )}
        <div ref={end} />
      </div>
      <form
        className="ask-form"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const q = String(new FormData(form).get('q'));
          form.reset();
          void send(q);
        }}
      >
        <input
          name="q"
          aria-label="Your question"
          placeholder="Ask, or tell the crew something"
          maxLength={1000}
          autoComplete="off"
        />
        <button type="submit" className="primary" disabled={question !== null}>
          Send
        </button>
      </form>
      {ws.messages.length > 0 && (
        <button type="button" className="plain small" onClick={() => run(() => actions.clearMessages())}>
          Clear this conversation
        </button>
      )}
    </Dialog>
  );
}

function Message({ message: m }: { message: MessageView }) {
  const { ws, run, busy } = useDesk();
  const sources = m.sources.flatMap((s): { id: string; icon: IconName; text: string }[] => {
    const memory = /^m\d+$/.test(s) ? ws.memories.find((x) => `m${x.id}` === s)?.text : undefined;
    const video = ws.videos.find((v) => v.id === s)?.title ?? ws.finds.find((f) => f.id === s)?.title;
    return memory ? [{ id: s, icon: 'brain', text: memory }] : video ? [{ id: s, icon: 'videos', text: video }] : [];
  });
  return (
    <div className="message">
      <p className="said" data-role={m.role}>
        {m.text}
      </p>
      {sources.length > 0 && (
        <ul className="sources small quiet" aria-label="What this rests on">
          {sources.map((s) => (
            <li key={s.id}>
              <Icon name={s.icon} size={15} />
              <span>{s.text}</span>
            </li>
          ))}
        </ul>
      )}
      {m.offer && (
        <div className="offer">
          <p>
            {m.offer.do === 'remember'
              ? 'Remember this: '
              : `Add “${m.offer.title || m.offer.text.slice(0, 60)}” to your ideas: `}
            <span className="quiet">{m.offer.text}</span>
          </p>
          <button
            type="button"
            className="small primary"
            disabled={busy}
            onClick={() => run(() => actions.takeOffer(m.id))}
          >
            {m.offer.do === 'remember' ? 'Remember it' : 'Add the idea'}
          </button>
        </div>
      )}
    </div>
  );
}
