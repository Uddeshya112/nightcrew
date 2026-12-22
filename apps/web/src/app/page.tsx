import { clock, count, nextFreeSlot } from '@nightcrew/core';
import { AGENTS, DEPTS, type DeptId } from '@nightcrew/core/studio';
import Link from 'next/link';
import { demoWorkspace, storiesKnown } from '@/demo/workspace.ts';
import { Logo } from '@/ui/kit/logo.tsx';
import { RetentionChart } from '@/ui/kit/retention-chart.tsx';
import { NightBoard } from '@/ui/landing/night-board.tsx';
import { TryDecision } from '@/ui/landing/try-decision.tsx';
import { SampleBrain, TryRepeat } from '@/ui/landing/try-memory.tsx';

const REPO = 'https://github.com/Uddeshya112/nightcrew';
// The sample channel moves with the calendar, so its dates are never in the past.
export const dynamic = 'force-dynamic';

const PATH = [
  [
    'decide',
    'Decide',
    'Up to three ideas are waiting in the morning, each with the evidence behind it. You say yes or no.',
  ],
  [
    'write',
    'Write',
    'The crew writes the script, shot list, titles, thumbnail prompts and tags, then checks its own work.',
  ],
  [
    'make',
    'Make',
    'Voice, visuals, edit and thumbnail each get a day. Take the files to any tool, or open them in Claude Code on your PC.',
  ],
  ['publish', 'Publish', 'The video takes the next free slot in your schedule. Uploading stays yours.'],
  ['live', 'Live', 'After a week the result is held against the forecast, and the memory learns from it.'],
] as const;
const RUNS_ON = [
  [
    'Your channel',
    'Its @handle is enough to start. Sign in with YouTube, read-only, for watch time and the exact second people leave.',
  ],
  ['The thinking', 'Claude Code with your own plan while your PC is on. Google’s free Gemini key while it is off.'],
  [
    'The website',
    'The free plans of Render and Supabase. It goes to sleep when nobody is there, so the first visit can take a minute.',
  ],
  ['Your footage', 'Stays on your PC. Only small previews of finished Shorts go online.'],
];
const WILL_NOT = [
  ['Upload for you', 'It can read YouTube and nothing else. You press publish.'],
  [
    'Copy other channels',
    'It learns why a video worked. A story that comes too close to one it has seen is sent back.',
  ],
  ['Animate the film', 'You get every file and prompt to make it with, and Shorts cut from the finished film.'],
  ['Promise views', 'It makes a forecast, shows how often it was right, and your viewers decide.'],
];

export default function Home() {
  const ws = demoWorkspace();
  const idea = ws.items.find((i) => i.status === 'needs_you' && i.kind === 'long')!;
  const video = ws.videos.find((v) => v.reasons.length && v.retention)!;
  const cadence = ws.channel!.profile.cadence;
  const slot = nextFreeSlot(
    'long',
    cadence,
    ws.setup.timeZone,
    ws.items.flatMap((i) => i.plannedFor ?? []),
    3,
    Date.parse(ws.now),
  )!;
  const day = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ws.setup.timeZone })
      .format(new Date(iso))
      .replace(',', '');
  const brain = {
    memories: ws.memories,
    items: ws.items.map((i) => ({ ...i, pack: null, versions: [] })),
    videos: ws.videos,
    finds: ws.finds,
  };

  return (
    <div className="landing" data-theme="dark">
      <header className="mast">
        <Logo />
        <nav aria-label="Main">
          <Link href="/demo">Sample channel</Link>
          <a href="/studio">Studio</a>
          <a href={REPO}>GitHub</a>
          <Link className="button" href="/desk">
            Open your desk
          </Link>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-words">
          <h1>Go to sleep. Your channel stays up.</h1>
          <p>
            Every night Nightcrew reads your YouTube numbers, watches what works in your niche and leaves you ideas
            worth a yes. Say yes, and script, shots, titles and slot are ready.
          </p>
          <div className="row">
            <Link className="button primary" href="/demo">
              Look around a sample channel
            </Link>
            <a className="button" href="/studio">
              Try the Studio, no account
            </a>
          </div>
        </div>
        <NightBoard start={ws.now} />
      </section>

      <section className="path">
        <h2>From an idea to a published video</h2>
        <ol>
          {PATH.map(([stage, name, text]) => (
            <li className="clip" key={stage} data-stage={stage}>
              <h3 className="clip-bar">{name}</h3>
              <p className="clip-body">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="split">
        <div>
          <h2>You only have to say yes or no</h2>
          <p>
            An idea arrives with its reasons: what is rising in your niche, what your own viewers do, and what the crew
            knows about your taste. Turn one down and say why, and the next ones are better.
          </p>
          <p className="quiet">Go on, decide this one.</p>
        </div>
        <TryDecision
          title={idea.title}
          minutes={idea.idea.minutes!}
          story={idea.idea.story!}
          why={idea.idea.why!}
          forecast={idea.forecast!}
          slot={day(slot)}
          evidence={{
            ratio: idea.idea.evidence![0]!.ratio,
            title: idea.idea.evidence![0]!.title,
            rival: idea.idea.evidence![0]!.rival,
          }}
        />
      </section>

      <section className="split wide-left">
        <figure className="surface">
          <figcaption>Viewers still watching “{video.title}”</figcaption>
          <RetentionChart retention={video.retention!} duration={video.duration} drops={video.drops} height={260} />
          <p>
            <strong className="figure">{clock(video.drops[0]!.from)}</strong> {video.reasons[0]!.why}
          </p>
        </figure>
        <div>
          <h2>It finds the second they leave</h2>
          <p>
            Every retention curve falls. The crew marks only the moments that fall faster than the curve around them,
            watches those seconds and tells you what was on screen.
          </p>
        </div>
      </section>

      <section className="split">
        <div>
          <h2>It can tell a good idea from a big audience</h2>
          <p>
            Large channels always look popular. Every video in your niche is measured against its own channel’s usual
            views, so what stands out is the idea.
          </p>
        </div>
        <ul className="outliers">
          {ws.finds.slice(0, 3).map((f) => (
            <li key={f.id}>
              <b className="figure">{f.ratio}x</b>
              <div>
                <strong>{f.title}</strong>
                <small className="quiet">
                  {count(f.views)} views, {f.rival} usually gets {count(f.usual)}
                </small>
                <i style={{ '--share': f.ratio / ws.finds[0]!.ratio } as React.CSSProperties} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mind">
        <div className="mind-words">
          <h2>It remembers, and it changes its mind</h2>
          <p>
            Your taste, every story you have told, what worked and what viewers ask for. Each memory knows where it came
            from. What keeps proving true gets stronger, what stops being true is let go, and you can undo any of it.
          </p>
        </div>
        <SampleBrain ws={brain} now={Date.parse(ws.now)} first="m4" />
        <div className="split">
          <div>
            <h3>Try to repeat yourself</h3>
            <p className="quiet">
              This compares your idea with the sample channel’s stories and its niche. It runs here, with the code the
              crew uses before it writes anything.
            </p>
          </div>
          <TryRepeat
            known={storiesKnown(ws)}
            first="A night courier delivers food to a gate, but there is no building behind it"
          />
        </div>
      </section>

      <section className="split">
        <div>
          <h2>No account? Start with the Studio</h2>
          <p>
            {AGENTS.length} agents turn one topic into a script, a storyboard you can play, titles, thumbnails and an
            export bundle. It runs in your browser with your own free Gemini key, or with none, and saves nothing on a
            server.
          </p>
        </div>
        <div>
          <form action="/studio" className="start">
            <label className="field">
              <span>What is your next video about?</span>
              <textarea
                name="topic"
                rows={2}
                maxLength={1500}
                placeholder="A lift that skips one floor, until tonight"
                required
              />
            </label>
            <button type="submit" className="primary">
              Take it to the Studio
            </button>
          </form>
          <ul className="teams small">
            {(Object.keys(DEPTS) as DeptId[]).map((d) => (
              <li key={d}>
                <span className="figure">{AGENTS.filter((a) => a.dept === d).length}</span> {DEPTS[d]}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="terms">
        <div>
          <h2>What it runs on</h2>
          <Terms of={RUNS_ON} />
        </div>
        <div>
          <h2>What it will not do</h2>
          <Terms of={WILL_NOT} />
        </div>
      </section>

      <section className="morning" data-theme="light">
        <h2>Good morning. Two ideas are waiting for you.</h2>
        <div className="row">
          <Link className="button primary" href="/demo">
            Look around a sample channel
          </Link>
          <Link className="button" href="/desk">
            Open your desk
          </Link>
        </div>
        <footer>
          <Logo />
          <p>
            Open source under the MIT licence. <a href={REPO}>Read the code</a>
          </p>
        </footer>
      </section>
    </div>
  );
}

const Terms = ({ of }: { of: string[][] }) => (
  <dl className="lines">
    {of.map(([name, text]) => (
      <div key={name}>
        <dt>{name}</dt>
        <dd>{text}</dd>
      </div>
    ))}
  </dl>
);
