import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireOwner } from '@/server/owner.ts';
import { loadWorkspace } from '@/server/workspace.ts';
import { Desk } from '@/ui/desk/index.tsx';
import { placeFrom } from '@/ui/pages.ts';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Desk', robots: { index: false } };

export default async function DeskPage({
  params,
  searchParams,
}: {
  params: Promise<{ page?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireOwner();
  const place = placeFrom((await params).page) ?? notFound();
  return <Desk ws={await loadWorkspace()} place={place} query={await searchParams} />;
}
