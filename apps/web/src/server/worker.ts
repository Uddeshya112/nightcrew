import { giveUp, handlers } from './crew/index.ts';
import { runNext } from './queue.ts';
import { schemaState } from './schema.ts';

const state = globalThis as unknown as { nightcrewWorker?: boolean };

export function startWorker(): void {
  if (state.nightcrewWorker) return;
  state.nightcrewWorker = true;
  void loop();
}
async function loop() {
  for (let wait = 1000; ; ) {
    try {
      // During a deploy the new code can start before its migration has run. It must not touch jobs yet.
      if ((await schemaState()) !== 'ready') wait = 10_000;
      else wait = (await runNext(handlers, giveUp)) ? 0 : 2000;
    } catch (e) {
      console.error('worker', e);
      wait = Math.min(wait * 2 || 2000, 60_000); // the database may be waking up
    }
    await new Promise((r) => setTimeout(r, wait));
  }
}
