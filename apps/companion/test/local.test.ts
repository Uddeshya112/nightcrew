import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

let asked: { model: string; format: string; options: { num_ctx: number }; messages: { content: string }[] };
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => {
    body += d;
  });
  req.on('end', () => {
    if (req.url === '/api/tags')
      return res.end(
        JSON.stringify({
          models: [
            { name: 'small:7b', size: 4 },
            { name: 'nomic-embed-text', size: 99 },
            { name: 'big:14b', size: 9 },
            { name: 'huge:cloud', size: 100 },
          ],
        }),
      );
    asked = JSON.parse(body);
    res.end(JSON.stringify({ message: { content: '{"ok":true}' } }));
  });
});
beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  vi.stubEnv('OLLAMA_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
});
afterAll(() => {
  server.close();
  vi.unstubAllEnvs();
});

test('writes with the biggest model that is really on this PC', async () => {
  const { askLocal, localModel } = await import('../src/local.ts');
  expect(await localModel()).toBe('big:14b');
  expect(await askLocal('be brief', 'say ok')).toBe('{"ok":true}');
  expect(asked).toMatchObject({ model: 'big:14b', format: 'json', options: { num_ctx: 16384 } });
  expect(asked.messages.map((m) => m.content)).toEqual(['be brief', 'say ok']);
});

test('a PC without Ollama just has no local model', async () => {
  vi.resetModules();
  vi.stubEnv('OLLAMA_URL', 'http://127.0.0.1:1');
  const { localModel } = await import('../src/local.ts');
  expect(await localModel()).toBeNull();
});
