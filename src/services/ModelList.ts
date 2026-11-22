import { LLM_PROVIDERS, type LLMProvider } from '../core/llmProviders.ts'

export type ListedModel = { id: string; name: string }
export type ModelListFailure = 'credentials' | 'permission' | 'rateLimit' | 'network' | 'invalid'
export class ModelListError extends Error {
  readonly reason: ModelListFailure
  constructor(reason: ModelListFailure) { super(reason); this.reason = reason }
}
export const supportsModelList = (provider: LLMProvider) => ['openai', 'anthropic', 'google'].includes(provider)
type Item = Record<string, unknown>
const object = (value: unknown): value is Item => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Official model catalogues only. Requests use the same browser-owned credentials as generation. */
export async function listModels(
  config: { provider: LLMProvider; endpoint: string; apiKey: string },
  signal?: AbortSignal,
  request: typeof fetch = globalThis.fetch,
): Promise<ListedModel[]> {
  if (!supportsModelList(config.provider)) throw new ModelListError('invalid')
  if (!config.apiKey.trim()) throw new ModelListError('credentials')
  let endpoint: URL
  try {
    endpoint = new URL((config.endpoint.trim() || LLM_PROVIDERS[config.provider].endpoint).replace(/\/+$/, '') + '/models')
    if (!['https:', 'http:'].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw new Error()
  } catch { throw new ModelListError('invalid') }
  const headers = new Headers()
  if (config.provider === 'google') headers.set('x-goog-api-key', config.apiKey.trim())
  else if (config.provider === 'anthropic') {
    headers.set('x-api-key', config.apiKey.trim())
    headers.set('anthropic-version', '2023-06-01')
    headers.set('anthropic-dangerous-direct-browser-access', 'true')
  } else headers.set('Authorization', 'Bearer ' + config.apiKey.trim())
  const models = new Map<string, ListedModel>()
  const cursors = new Set<string>()
  for (let page = 0; page < 100; page++) {
    let response: Response
    try { response = await request(endpoint, { headers, signal, credentials: 'omit', cache: 'no-store', redirect: 'error' }) }
    catch (error) {
      if (signal?.aborted) throw error
      throw new ModelListError('network')
    }
    if (!response.ok) throw new ModelListError(response.status === 401 ? 'credentials' : response.status === 403 ? 'permission' : response.status === 429 ? 'rateLimit' : 'invalid')
    let data: unknown
    try { data = await response.json() } catch { throw new ModelListError('invalid') }
    if (!object(data)) throw new ModelListError('invalid')
    const items = config.provider === 'google' ? data.models : data.data
    if (!Array.isArray(items)) throw new ModelListError('invalid')
    for (const item of items) {
      if (!object(item)) throw new ModelListError('invalid')
      const rawId = config.provider === 'google' ? item.name : item.id
      if (typeof rawId !== 'string' || !rawId.trim()) throw new ModelListError('invalid')
      const id = config.provider === 'google' ? rawId.replace(/^models\//, '') : rawId
      if (config.provider === 'google' && (!Array.isArray(item.supportedGenerationMethods) || !item.supportedGenerationMethods.includes('generateContent'))) continue
      if (config.provider === 'anthropic' && item.lifecycle === 'retired') continue
      // OpenAI's catalogue has no endpoint capability field. Exclude known non-chat families;
      // custom IDs remain available because a list result does not guarantee Chat Completions support.
      if (config.provider === 'openai' && /embedding|whisper|tts|audio|realtime|transcrib|image|dall-e|moderation|codex|(?:^|-)pro(?:-|$)/i.test(id)) continue
      const label = config.provider === 'google' ? item.displayName : item.display_name
      models.set(id, { id, name: typeof label === 'string' && label ? label : id })
    }
    const cursor = config.provider === 'google' ? data.nextPageToken : config.provider === 'anthropic' && data.has_more ? data.last_id : undefined
    if (!cursor) {
      if (config.provider === 'anthropic' && data.has_more) throw new ModelListError('invalid')
      return [...models.values()].sort((a, b) => a.name.localeCompare(b.name))
    }
    if (typeof cursor !== 'string' || cursors.has(cursor)) throw new ModelListError('invalid')
    cursors.add(cursor)
    endpoint.searchParams.set(config.provider === 'google' ? 'pageToken' : 'after_id', cursor)
  }
  throw new ModelListError('invalid')
}
