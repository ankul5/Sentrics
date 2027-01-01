// Calls the "sentrics" Edge Function: questions, directions and backup speech-to-text.
import { supabase } from './supabase';

/** setup: the function, its database part or a key isn't there yet. */
export type CloudProblem = 'offline' | 'signed-out' | 'limit' | 'setup' | 'not-found' | 'failed';
export type CloudReply<T> = { ok: true; data: T } | { ok: false; why: CloudProblem; detail: string };

const KNOWN: CloudProblem[] = ['signed-out', 'limit', 'setup', 'not-found', 'failed'];

export async function cloud<T>(body: { do: 'ask' | 'route' | 'hear' } & Record<string, unknown>, waitMs: number): Promise<CloudReply<T>> {
  const no = (why: CloudProblem, detail: string): CloudReply<T> => ({ ok: false, why, detail });
  let late: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      (async () => {
        const { data, error } = await supabase.functions.invoke<T>('sentrics', { body });
        if (!error) return data ? ({ ok: true, data } as const) : no('failed', 'empty answer');
        // Only a real answer from the server has a response to read. Anything else never got there.
        const res = error.context as Response | undefined;
        if (typeof res?.status !== 'number') return no('offline', 'no internet');
        const said = (await res.json().catch(() => null)) as { error?: CloudProblem; detail?: string } | null;
        if (said?.error && KNOWN.includes(said.error)) return no(said.error, said.detail ?? '');
        if (res.status === 404) return no('setup', 'the sentrics function isn’t in Supabase yet');
        return no(res.status === 401 ? 'signed-out' : 'failed', `Supabase answered ${res.status}`);
      })(),
      new Promise<CloudReply<T>>((r) => {
        late = setTimeout(() => r(no('offline', 'no answer in time')), waitMs);
      }),
    ]);
  } catch {
    return no('offline', 'no internet');
  } finally {
    clearTimeout(late);
  }
}
