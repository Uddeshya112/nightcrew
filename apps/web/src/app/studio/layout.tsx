import type { Metadata } from 'next';
import { StudioFrame } from '@/ui/studio/frame.tsx';

export const metadata: Metadata = {
  title: 'Studio',
  description:
    '53 agents that turn a topic into a script, storyboard and publishing pack. Free, with everything kept in your browser.',
};
export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <StudioFrame>{children}</StudioFrame>;
}
