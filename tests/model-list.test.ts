import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listModels, ModelListError } from '../src/services/ModelList.ts'

test('OpenAI discovery uses scoped credentials and excludes known incompatible model families', async () => {
  const result = await listModels({ provider: 'openai', endpoint: '', apiKey: ' test-key ' }, undefined, async (input, init) => {
    assert.equal(String(input), 'https://api.openai.com/v1/models')
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer test-key')
    assert.equal(init?.credentials, 'omit')
    assert.equal(init?.redirect, 'error')
    return Response.json({ data: ['gpt-text', 'text-embedding-3-small', 'gpt-image-1', 'whisper-1', 'gpt-text-pro', 'o3', 'ft:gpt-text:custom'].map(id => ({ id })) })
  })
  assert.deepEqual(result.map(model => model.id), ['ft:gpt-text:custom', 'gpt-text', 'o3'])
})

test('Anthropic paginates, deduplicates, labels models and excludes retired entries', async () => {
  let calls = 0
  const result = await listModels({ provider: 'anthropic', endpoint: 'https://proxy.example/v1/', apiKey: 'test-key' }, undefined, async (input, init) => {
    const url = new URL(String(input))
    const headers = new Headers(init?.headers)
    assert.equal(headers.get('x-api-key'), 'test-key')
    assert.equal(headers.get('anthropic-version'), '2023-06-01')
    assert.equal(headers.get('anthropic-dangerous-direct-browser-access'), 'true')
    assert.equal(url.origin, 'https://proxy.example')
    if (calls++ === 0) return Response.json({ data: [{ id: 'claude-test', display_name: 'Test Claude' }], has_more: true, last_id: 'claude-test' })
    assert.equal(url.searchParams.get('after_id'), 'claude-test')
    return Response.json({ data: [{ id: 'claude-test', display_name: 'Test Claude' }, { id: 'old', lifecycle: 'retired' }], has_more: false })
  })
  assert.equal(calls, 2)
  assert.deepEqual(result, [{ id: 'claude-test', name: 'Test Claude' }])
})

test('Gemini paginates and keeps generateContent models with normalized IDs', async () => {
  let calls = 0
  const result = await listModels({ provider: 'google', endpoint: '', apiKey: 'test-key' }, undefined, async (input, init) => {
    const url = new URL(String(input))
    assert.equal(url.searchParams.has('key'), false)
    assert.equal(new Headers(init?.headers).get('x-goog-api-key'), 'test-key')
    if (calls++ === 0) return Response.json({ models: [{ name: 'models/embedding', supportedGenerationMethods: ['embedContent'] }], nextPageToken: 'next' })
    assert.equal(url.searchParams.get('pageToken'), 'next')
    return Response.json({ models: [{ name: 'models/gemini-test', displayName: 'Test Gemini', supportedGenerationMethods: ['generateContent'] }] })
  })
  assert.deepEqual(result, [{ id: 'gemini-test', name: 'Test Gemini' }])
})

test('discovery reports safe errors without exposing provider responses or credentials', async () => {
  const config = { provider: 'openai', endpoint: '', apiKey: 'secret-key' } as const
  for (const [status, reason] of [[401, 'credentials'], [403, 'permission'], [429, 'rateLimit'], [500, 'invalid']] as const) {
    await assert.rejects(listModels(config, undefined, async () => new Response('echo secret-key', { status })), error => error instanceof ModelListError && error.reason === reason && !error.message.includes('secret-key'))
  }
  await assert.rejects(listModels(config, undefined, async () => { throw new Error('secret-key') }), { message: 'network' })
  await assert.rejects(listModels(config, undefined, async () => Response.json({ wrong: [] })), { message: 'invalid' })
  await assert.rejects(listModels({ ...config, endpoint: 'file:///models' }), { message: 'invalid' })
  await assert.rejects(listModels({ ...config, apiKey: '' }), { message: 'credentials' })
})

test('discovery stops repeated cursors and propagates cancellation', async () => {
  await assert.rejects(listModels({ provider: 'anthropic', endpoint: '', apiKey: 'test' }, undefined,
    async () => Response.json({ data: [], has_more: true, last_id: 'repeated' })), { message: 'invalid' })
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(listModels({ provider: 'openai', endpoint: '', apiKey: 'test' }, controller.signal,
    async (_input, init) => { init?.signal?.throwIfAborted(); return Response.json({ data: [] }) }), { name: 'AbortError' })
})
