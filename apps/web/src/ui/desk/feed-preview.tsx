'use client';
import { count } from '@nightcrew/core';
import { useEffect, useState } from 'react';
import { useDesk } from './context.tsx';

/** Shows a thumbnail where it has to win: small, among the videos your viewers really see. The picture stays in the browser. */
export function FeedPreview({ titles }: { titles: string[] }) {
  const { ws, now } = useDesk();
  const [image, setImage] = useState<string | null>(null);
  const [title, setTitle] = useState(titles[0] ?? '');
  useEffect(() => () => void (image && URL.revokeObjectURL(image)), [image]);
  const others = ws.finds.filter((f) => !f.short).slice(0, 3);
  const days = (iso: string) => `${Math.max(1, Math.round((now - Date.parse(iso)) / 86_400_000))} days ago`;
  return (
    <section className="surface">
      <h3>See it next to the others</h3>
      <div className="pair">
        <label className="field">
          <span>Your thumbnail</span>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setImage(e.target.files?.[0] ? URL.createObjectURL(e.target.files[0]) : null)}
          />
        </label>
        <label className="field">
          <span>Title</span>
          <select value={title} onChange={(e) => setTitle(e.target.value)}>
            {titles.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      <ul className="shelf">
        <li>
          {image ? <img src={image} alt="Your thumbnail" /> : <span className="shelf-blank">Your picture</span>}
          <p>{title}</p>
          <small className="quiet">{ws.channel?.title}</small>
        </li>
        {others.map((f) => (
          <li key={f.id}>
            {ws.demo ? (
              <span className="shelf-blank" />
            ) : (
              <img src={`https://i.ytimg.com/vi/${f.id}/mqdefault.jpg`} alt="" loading="lazy" />
            )}
            <p>{f.title}</p>
            <small className="quiet">
              {f.rival}, {count(f.views)} views, {days(f.publishedAt)}
            </small>
          </li>
        ))}
      </ul>
      {!others.length && <p className="quiet small">Videos from your niche appear here after the first research.</p>}
    </section>
  );
}
