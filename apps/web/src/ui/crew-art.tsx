import type { CrewId } from '@nightcrew/core';

/** The crew, drawn as flat shapes on a 120 x 100 stage with the desk edge at y = 92. */
const ART: Record<CrewId, React.ReactNode> = {
  scout: (
    <>
      <path d="M34 92c-4-34 6-56 26-56s30 22 26 56z" fill="#2f8f83" />
      <path d="M38 40 34 20l16 10h20l16-10-4 20c4 8 2 22-6 26H44c-8-4-10-18-6-26z" fill="#4fc3b0" />
      <circle cx="49" cy="46" r="12" fill="#f6fbf4" /><circle cx="71" cy="46" r="12" fill="#f6fbf4" />
      <circle cx="51" cy="46" r="6" fill="#10162b" /><circle cx="69" cy="46" r="6" fill="#10162b" />
      <circle cx="53" cy="44" r="2" fill="#fff" /><circle cx="71" cy="44" r="2" fill="#fff" />
      <path d="m60 51-5 5 5 7 5-7z" fill="#ffb347" />
      <path d="M46 76q4 5 8 0m4 0q4 5 8 0m-14 7q4 5 8 0" stroke="#bfeee4" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M92 78 84 88" stroke="#5b4a3a" strokeWidth="5" strokeLinecap="round" /><circle cx="98" cy="70" r="11" fill="#d7f4ff" fillOpacity=".45" stroke="#e9e3d4" strokeWidth="4" />
    </>
  ),
  ledger: (
    <>
      <path d="M32 92c0-22 10-36 28-36s28 14 28 36z" fill="#5c6f9e" />
      <circle cx="36" cy="28" r="10" fill="#7288bd" /><circle cx="84" cy="28" r="10" fill="#7288bd" /><circle cx="36" cy="28" r="5" fill="#26304f" /><circle cx="84" cy="28" r="5" fill="#26304f" />
      <path d="M60 18c20 0 31 13 31 26 0 15-15 24-31 24S29 59 29 44c0-13 11-26 31-26z" fill="#a9bbe6" />
      <path d="M29 43c6-9 20-9 27-1l-3 12c-9 5-20 3-24-3zM91 43c-6-9-20-9-27-1l3 12c9 5 20 3 24-3z" fill="#26304f" />
      <circle cx="45" cy="46" r="4.5" fill="#fff" /><circle cx="75" cy="46" r="4.5" fill="#fff" /><circle cx="46" cy="46" r="2.2" fill="#10162b" /><circle cx="74" cy="46" r="2.2" fill="#10162b" />
      <ellipse cx="60" cy="56" rx="9" ry="7" fill="#f1f4fc" /><ellipse cx="60" cy="53" rx="4" ry="3" fill="#10162b" />
      <path d="M72 66h32v26H72z" fill="#f5f1e6" /><path d="m77 86 7-8 6 4 9-11" stroke="#e2603f" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  penn: (
    <>
      <path d="M30 92c-2-32 10-52 32-52 20 0 28 22 26 52z" fill="#39406f" />
      <path d="M40 34c0-13 10-20 22-20s20 8 20 20-8 20-20 20-22-7-22-20z" fill="#4b5494" />
      <path d="M50 16c2-6 8-9 13-8-3 3-3 6-2 8z" fill="#4b5494" />
      <path d="M42 30 14 38c8 6 18 8 30 7z" fill="#ff8f70" /><path d="M15 38c9 2 18 2 28 0" stroke="#b8533a" strokeWidth="1.6" fill="none" />
      <circle cx="55" cy="30" r="7" fill="#fff" /><circle cx="53" cy="30" r="3.4" fill="#10162b" />
      <path d="M58 58c14-2 24 8 24 30H62c-6-10-8-20-4-30z" fill="#2b3159" />
      <path d="M92 40c10 4 10 18-2 30l-8 14-3-2 5-15c-2-12 0-22 8-27z" fill="#fbe9dc" /><path d="M91 45c0 12-4 24-11 38" stroke="#ff8f70" strokeWidth="2" fill="none" />
      <path d="M22 84h42v8H22z" fill="#f5f1e6" /><path d="M27 88h26" stroke="#b9b2a0" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  marshal: (
    <>
      <path d="M30 92c0-20 10-32 30-32s30 12 30 32z" fill="#6a4fb0" /><path d="m60 62-8 30h16z" fill="#efeaff" /><path d="m60 66-4 8 4 14 4-14z" fill="#e2603f" />
      <path d="M38 32c0-12 10-18 22-18s22 6 22 18v18c0 12-10 20-22 20s-22-8-22-20z" fill="#c9a27a" />
      <path d="M40 24c-12-2-19 6-18 20 1 12 6 20 13 18 6-2 7-22 5-38zM80 24c12-2 19 6 18 20-1 12-6 20-13 18-6-2-7-22-5-38z" fill="#8a6546" />
      <ellipse cx="60" cy="54" rx="14" ry="12" fill="#efdcc4" /><ellipse cx="60" cy="47" rx="6" ry="4.5" fill="#10162b" /><path d="M60 52v6m0 0q-6 5-10 0m10 0q6 5 10 0" stroke="#10162b" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="50" cy="37" r="4" fill="#10162b" /><circle cx="70" cy="37" r="4" fill="#10162b" /><path d="m44 30 9 2m23-2-9 2" stroke="#6b4a30" strokeWidth="3" strokeLinecap="round" />
      <path d="m82 72 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#ffd27a" />
    </>
  ),
  splice: (
    <>
      <path d="M50 92c-4-16-2-30 10-38 12 8 14 22 10 38z" fill="#d85f97" />
      <path d="M48 18 38 4m34 14L82 4" stroke="#f9b6d3" strokeWidth="2.6" strokeLinecap="round" /><circle cx="38" cy="4" r="3" fill="#f9b6d3" /><circle cx="82" cy="4" r="3" fill="#f9b6d3" />
      <path d="M34 26c4-10 14-12 26-12s22 2 26 12c-4 14-14 32-26 32S38 40 34 26z" fill="#f27fb2" />
      <ellipse cx="44" cy="28" rx="10" ry="12" transform="rotate(-18 44 28)" fill="#fff4fa" /><ellipse cx="76" cy="28" rx="10" ry="12" transform="rotate(18 76 28)" fill="#fff4fa" /><circle cx="47" cy="30" r="4.6" fill="#10162b" /><circle cx="73" cy="30" r="4.6" fill="#10162b" />
      <path d="M54 48q6 4 12 0" stroke="#7d1f4d" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M54 66C36 62 28 68 24 80M66 66c18-4 26 2 30 14" stroke="#f27fb2" strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="m24 80-12-20 8-2 10 16zm0 0L36 58l5 6-11 16zM96 80 84 58l-5 6 11 16zm0 0 12-20-8-2-10 16z" fill="#e8ecf8" />
      <circle cx="24" cy="81" r="3" fill="#10162b" /><circle cx="96" cy="81" r="3" fill="#10162b" />
    </>
  ),
  echo: (
    <>
      <path d="M60 60C40 44 18 48 6 66c8-1 12 2 14 8 6-4 12-2 15 4 5-4 12-3 25 8 13-11 20-12 25-8 3-6 9-8 15-4 2-6 6-9 14-8-12-18-34-22-54-6z" fill="#6f8f35" />
      <path d="M42 34 34 6l20 14h12L86 6l-8 28z" fill="#a5cb55" /><path d="m43 26-4-12 10 8zm34 0 4-12-10 8z" fill="#ee9db0" />
      <path d="M60 18c14 0 21 10 21 21 0 13-9 22-21 22s-21-9-21-22c0-11 7-21 21-21z" fill="#b5d95b" />
      <circle cx="51" cy="37" r="6" fill="#fff" /><circle cx="69" cy="37" r="6" fill="#fff" /><circle cx="52" cy="38" r="3" fill="#10162b" /><circle cx="68" cy="38" r="3" fill="#10162b" />
      <path d="M57 45h6l-3 4z" fill="#4c651d" /><path d="M52 51q8 6 16 0" stroke="#4c651d" strokeWidth="2.4" fill="none" strokeLinecap="round" /><path d="m55 53 2 5 2-4zm8 0 2 5 2-4z" fill="#fff" />
      <ellipse cx="60" cy="74" rx="15" ry="18" fill="#b5d95b" /><path d="M52 74h16m-16 6h11" stroke="#6f8f35" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
};

export function CrewMember({ id, className }: { id: CrewId; className?: string }) {
  return <svg viewBox="0 0 120 92" className={className} aria-hidden="true">{ART[id]}</svg>;
}

/** The mark: one lit window on a dark block. */
export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 28 28" width="26" height="26" aria-hidden="true">
        <rect width="28" height="28" rx="6" fill="var(--block)" /><rect x="5" y="5" width="8" height="8" rx="1.5" fill="var(--pane)" /><rect x="15" y="5" width="8" height="8" rx="1.5" fill="var(--lamp)" /><rect x="5" y="15" width="8" height="8" rx="1.5" fill="var(--pane)" /><rect x="15" y="15" width="8" height="8" rx="1.5" fill="var(--pane)" />
      </svg>
      Nightcrew
    </span>
  );
}
