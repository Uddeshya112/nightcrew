'use client';
import { useEffect, useState } from 'react';

type Stage = 'asking' | 'why' | 'making' | 'ready' | 'learned';
interface Props { title: string; story: string; evidence: { ratio: number; title: string } }
const STEPS = ['Penn is writing the script', 'Penn is writing titles and tags', 'Marshal is checking it'];

/** A decision you can really make. The live micro-demo idea comes from Bento Features by Caliper UI (https://21st.dev/@sarmaasis/components/bento-features). */
export function TryDecision({ title, story, evidence }: Props) {
  const [stage, setStage] = useState<Stage>('asking');
  const [step, setStep] = useState(0);
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (stage !== 'making') return;
    const t = setTimeout(() => (step < STEPS.length - 1 ? setStep(step + 1) : setStage('ready')), 1100);
    return () => clearTimeout(t);
  }, [stage, step]);
  const reset = () => { setStage('asking'); setStep(0); setReason(''); };
  return (
    <figure className="panel try" data-stage={stage}>
      <figcaption>{{ asking: 'Needs you. Go on, decide.', why: 'Needs you', making: 'Making', ready: 'Ready', learned: 'Remembered' }[stage]}</figcaption>
      <h4>{title}</h4>
      <div aria-live="polite" className="try-body">
        {(stage === 'asking' || stage === 'why') && <><p>{story}</p><p className="evidence"><b>{evidence.ratio}x</b> “{evidence.title}”</p></>}
        {stage === 'asking' && <div className="row"><button className="primary" onClick={() => setStage('making')}>Approve</button><button onClick={() => setStage('why')}>Reject</button></div>}
        {stage === 'why' && (
          <form className="row nowrap" onSubmit={(e) => { e.preventDefault(); setStage('learned'); }}>
            <input aria-label="Why not" placeholder="Why not? One line is enough" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={120} required autoFocus /><button className="primary">Tell the crew</button>
          </form>
        )}
        {stage === 'making' && <ol className="progress">{STEPS.map((s, i) => <li key={s} data-state={i < step ? 'done' : i === step ? 'now' : 'next'}>{s}</li>)}</ol>}
        {stage === 'ready' && <><p>Script, three titles, thumbnail prompts, description and tags are ready, with Marshal’s notes on top.</p><div className="row"><a className="button primary" href="/demo">See a finished one</a><button onClick={reset}>Start over</button></div></>}
        {stage === 'learned' && <><p className="reply">Did not like “{title}”: {reason}</p><p>The crew reads this before every new idea.</p><div><button onClick={reset}>Start over</button></div></>}
      </div>
    </figure>
  );
}
