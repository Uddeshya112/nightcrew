/** Starts the crew's worker with the server. One process serves the site and works the queue. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || !process.env.DATABASE_URL || process.env.NIGHTCREW_WORKER === 'off')
    return;
  const { startWorker } = await import('./server/worker.ts');
  startWorker();
}
