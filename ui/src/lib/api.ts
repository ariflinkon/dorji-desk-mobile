import { APP, BASE, phoneId } from './env'
import { t } from './words'

/** A refusal of the server, in words for people. Status 0: there was no connection. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, readonly bn: string, readonly en: string) { super(en) }
  get words() { return t(this.bn, this.en) }
}
/** Only the phone app holds keys itself; a browser has cookies no script can read. */
export const keys = { login: null as string | null, device: null as string | null, save: async (_: 'login' | 'device', __: string | null) => {} }

const heads = (): Record<string, string> => ({ Accept: 'application/json', 'X-Dorji': '1', 'X-Dorji-Phone': phoneId(), ...(APP ? { 'X-Dorji-App': '1', ...(keys.login ? { Authorization: `Bearer ${keys.login}` } : {}), ...(keys.device ? { 'X-Dorji-Device': keys.device } : {}) } : {}) })

export async function ask<T>(path: string, how: { body?: unknown; form?: FormData; method?: string; blob?: boolean } = {}): Promise<T> {
  let answer: Response
  try {
    answer = await fetch(`${BASE}/api/${path}`, { method: how.method ?? (how.body !== undefined || how.form ? 'POST' : 'GET'), headers: how.body !== undefined ? { ...heads(), 'Content-Type': 'application/json' } : heads(), body: how.form ?? (how.body !== undefined ? JSON.stringify(how.body) : undefined), credentials: APP ? 'omit' : 'same-origin' })
  } catch { throw new ApiError(0, 'OFFLINE', 'ইন্টারনেট নেই। সংযোগ এলে আবার চেষ্টা করুন।', 'No internet. Try again when you are connected.') }
  if (answer.ok) return (how.blob ? await answer.blob() : await answer.json()) as T
  const body = (await answer.json().catch(() => null)) as { error?: { code: string; bn: string; en: string }; errors?: Record<string, string[]>; message?: string } | null
  if (body?.error) throw new ApiError(answer.status, body.error.code, body.error.bn, body.error.en)
  if (answer.status === 429) throw new ApiError(429, 'SLOW', 'একটু পরে আবার চেষ্টা করুন।', 'Try again in a moment.')
  if (answer.status === 422) throw new ApiError(422, 'FIELD', 'কোনো একটি ঘর ঠিক নেই। দেখে আবার দিন।', 'One of the fields is not right.')
  if (answer.status === 404) throw new ApiError(404, 'NOT_FOUND', 'পাওয়া যায়নি।', 'Not found.')
  throw new ApiError(answer.status, 'SERVER', 'সার্ভারে সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।', 'Something went wrong on the server. Try again in a moment.')
}
export async function sendFile(id: string, blob: Blob) { const form = new FormData(); form.append('file', blob, 'file'); await ask(`files/${id}`, { form }) }
export const setKey = async (name: 'login' | 'device', key: string | null) => { keys[name] = key; if (APP) await keys.save(name, key) }
export const words = (e: unknown) => (e instanceof ApiError ? e.words : t('কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।', 'Something went wrong. Try again.'))
