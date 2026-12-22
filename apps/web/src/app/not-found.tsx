import Link from 'next/link';
export default function NotFound() {
  return (
    <main className="door">
      <h1>There is no page here</h1>
      <p>
        <Link href="/">Go to the start</Link> or <Link href="/demo">open the demo</Link>.
      </p>
    </main>
  );
}
