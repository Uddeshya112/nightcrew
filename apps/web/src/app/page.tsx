import { clock, count, CREW, CREW_IDS } from '@nightcrew/core';
import { AGENTS, type DeptId, DEPTS } from '@nightcrew/core/studio';
import Link from 'next/link';
import { demoWorkspace } from '@/demo/workspace.ts';
import { BrainMap } from '@/ui/brain-map.tsx';
import { CrewMember, Logo } from '@/ui/crew-art.tsx';
import { Beams } from '@/ui/landing/beams.tsx';
import { Tour } from '@/ui/landing/tour.tsx';
import { TryDecision } from '@/ui/landing/try-it.tsx';
import { RetentionChart } from '@/ui/retention-chart.tsx';
import { NightScene } from '@/ui/landing/night-scene.tsx';

const REPO = 'https://github.com/Uddeshya112/nightcrew';
const agentMap = (Object.keys(DEPTS) as DeptId[]).map((d) => ({ id: d, label: DEPTS[d], tone: 'plain' as const, nodes: AGENTS.filter((a) => a.dept === d).flatMap((a) => a.rules.map((r, i) => ({ id: `${a.id}${i}`, text: `${a.name}: ${r}` }))) }));
export const dynamic = 'force-dynamic';

export default function Home() {
  const ws = demoWorkspace();
  const video = ws.videos[0]!;
  const pack = ws.items.find((i) => i.pack)!;
  return (
    <div className="landing" data-theme="night">
      <header className="bar">
        <Logo />
        <nav aria-label="Main"><a href="#tour">The desk</a><a href="#shift">A night’s work</a><a href="#studio">Studio</a><a href="#limits">Limits</a><Link className="button" href="/desk">Open desk</Link></nav>
      </header>
      <NightScene>
        <section className="hero">
          <h1>Go to sleep. <span>Your channel stays up.</span></h1>
          <p>Nightcrew reads your YouTube analytics, studies what is working in your niche and has your next script ready by morning. Nothing moves without your yes.</p>
          <div className="row"><Link className="button primary" href="/demo">Explore the demo</Link><a className="button" href="/studio">Open the free Studio</a></div>
        </section>
        <section className="cliff">
          <h2>See the second they leave</h2>
          <p>This ridge is a retention curve. Most of it falls gently. Nightcrew looks for the cliff, watches that moment and tells you what was on screen.</p>
        </section>
      </NightScene>
      <section className="building" aria-label="The crew">
        <div className="roof" aria-hidden="true"><i /><i /><i /></div>
        <ul>{CREW_IDS.map((id, i) => (
          <li key={id} data-crew={id} style={{ '--n': i } as React.CSSProperties}>
            <div className="pane"><CrewMember id={id} /></div>
            <h2>{CREW[id].name}</h2><p>{CREW[id].detail}</p>
          </li>
        ))}</ul>
        <div className="street" aria-hidden="true" />
      </section>

      <section className="look" id="tour">
        <h2>One desk for all of it</h2>
        <Tour />
      </section>

      <section className="work" id="shift">
        <h2>One night’s work</h2>
        <p className="lead">This is the order things happen in, shown with the demo channel’s sample data.</p>
        <article>
          <div><h3>Ledger finds where viewers leave</h3><p>Every retention curve falls. Ledger marks only the moments that fall faster than the curve around them, then Gemini watches those seconds and says what was on screen.</p></div>
          <figure className="panel"><figcaption>“{video.title}”, viewers still watching</figcaption>
            <RetentionChart retention={video.retention!} duration={video.duration} drops={video.drops} />
            <p><strong>{clock(video.drops[0]!.from)}</strong> {video.reasons[0]!.why}</p></figure>
        </article>
        <article>
          <div><h3>Scout finds what your niche wants</h3><p>Big channels always look popular. Scout compares each video with its own channel’s usual views, so what stands out is the idea and not the audience it already had.</p></div>
          <figure className="panel"><figcaption>Beating their usual</figcaption><ul className="finds">{ws.finds.slice(0, 3).map((f) => <li key={f.id}><b>{f.ratio}x</b><div><strong>{f.title}</strong><small className="dim">{f.rival}, {count(f.views)} views against a usual {count(f.usual)}</small></div></li>)}</ul></figure>
        </article>
        <article>
          <div><h3>You decide, Penn writes</h3><p>Each idea shows the evidence it came from. Approve it and Penn writes the script, scenes, titles, thumbnail prompts, description and tags. Reject it with a reason and the crew remembers.</p></div>
          <TryDecision title={ws.items[0]!.title} story={ws.items[0]!.idea.story!} evidence={ws.items[0]!.idea.evidence![0]!} />
        </article>
        <article>
          <div><h3>Marshal says what is wrong with it</h3><p>A separate check reads the script cold. Lengths and tag limits are measured in code. Hook, pace, originality and YouTube’s rules get an honest verdict before you spend days making it.</p></div>
          <figure className="panel"><figcaption>“{pack.title}”</figcaption><ul className="checks">{pack.pack!.checks.slice(2, 8).map((c) => <li key={c.name} data-ok={c.ok}><svg viewBox="0 0 16 16" width="16" height="16" role="img" aria-label={c.ok ? 'Passed' : 'Flagged'}><path d={c.ok ? 'M2.500 8.500l3.500 3.500 7.500-8' : 'M8 2.500v7M8 12.500v1'} fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg><strong>{c.name}</strong><span className="dim">{c.note}</span></li>)}</ul></figure>
        </article>
      </section>

      <section className="studio-teaser" id="studio">
        <h2>53 agents, one brief, no bill</h2>
        <p className="lead">The Studio turns a topic into a script, a 360p storyboard you can play, titles, thumbnails and an export bundle. Use your own free Gemini key, or none at all.</p>
        <BrainMap clusters={agentMap} centre="Studio" label="The 53 agents of the Studio in six departments, one point for each rule" />
        <div className="row"><a className="button primary" href="/studio">Open the Studio</a><p className="dim">No account. Your scripts and screenshots stay in your browser.</p></div>
      </section>

      <section className="runs" id="pc">
        <h2>The cloud keeps the hours. Your PC does the heavy lifting.</h2>
        <p className="lead">The desk, the schedule and the crew’s memory live online, so you can approve from your phone. Claude Code writes with your own plan, and your footage never leaves your machine.</p>
        <Beams />
        <p className="lead">PC off? Gemini takes over the writing, so there is still a report in the morning.</p>
      </section>

      <section className="limits" id="limits">
        <h2>What it will not do</h2>
        <dl>
          <div><dt>Upload for you</dt><dd>Access to YouTube is read-only. You press publish.</dd></div>
          <div><dt>Copy other channels</dt><dd>It learns why a video worked. Marshal flags a script that gets too close to the story.</dd></div>
          <div><dt>Animate the whole video</dt><dd>You get a scene-by-scene production prompt to make the video with, plus Shorts cut from the finished film.</dd></div>
          <div><dt>Promise views</dt><dd>It gives you better decisions, faster. The audience still decides.</dd></div>
        </dl>
      </section>
      <footer><Logo /><p>Open source under the MIT licence. <a href={REPO}>GitHub</a></p></footer>
    </div>
  );
}
