import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { demoWorkspace } from '@/demo/workspace.ts';
import { Desk } from '@/ui/desk/index.tsx';
import { placeFrom } from '@/ui/pages.ts';

export const dynamic = 'force-dynamic'; // dates in the sample are relative to today
export const metadata: Metadata = { title: 'Demo' };

export default async function DemoPage({ params }: { params: Promise<{ page?: string[] }> }) {
  const place = placeFrom((await params).page) ?? notFound();
  return <Desk ws={demoWorkspace()} place={place} />;
}
