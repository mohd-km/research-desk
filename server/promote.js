// Delivers a promote-to-project payload. Three outcomes, chosen by config:
//   BUILD_PIPELINE_URL set  -> POST {name, idea} to <url>/api/projects (Build Pipeline or any
//                              service with the same contract). Loopback http or any https only.
//   LOCAL_HUB_DIR set       -> add a task to the shared Local Hub board, routed to build.
//   neither                 -> return the payload so the person can copy it anywhere.
import { isAbsolute } from 'node:path';
import { createTaskBoard } from './task-board.js';

const LOOPBACK = /^(127\.0\.0\.1|localhost|\[::1\])$/i;

export function promotionTarget(raw) {
  if (!raw) return null;
  let url;
  try { url = new URL(raw); } catch { throw new Error('BUILD_PIPELINE_URL must be a full URL'); }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK.test(url.hostname))) {
    throw new Error('BUILD_PIPELINE_URL must use https, or http on loopback');
  }
  return new URL('/api/projects', url).href;
}

export async function deliverPromotion(payload, { env = process.env, fetchImpl = globalThis.fetch, demo = false, timeoutMs = 10000 } = {}) {
  if (demo) return { delivered: 'simulated', payload };
  const target = promotionTarget(env.BUILD_PIPELINE_URL);
  if (target) {
    const res = await fetchImpl(target, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: payload.name, idea: payload.idea }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Build Pipeline refused the project: ${body.error || res.status}`);
    return { delivered: 'build-pipeline', project: body, payload };
  }
  if (env.LOCAL_HUB_DIR) {
    if (!isAbsolute(env.LOCAL_HUB_DIR)) throw new Error('LOCAL_HUB_DIR must be absolute.');
    const task = createTaskBoard(env.LOCAL_HUB_DIR).add('research', { title: `Build: ${payload.name}`.slice(0, 180), target: 'build' });
    return { delivered: 'local-hub', task, payload };
  }
  return { delivered: 'none', payload };
}
