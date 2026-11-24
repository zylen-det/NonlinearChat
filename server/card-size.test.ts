import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CanvasStore } from './store.ts'
import { createMcpServer } from './mcp.ts'

test('MCP exposes width choices, persists them and preserves them on text-only rewrites', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'infinity-card-width-'))
  const store = new CanvasStore(directory)
  const server = createMcpServer(store)
  const client = new Client({ name: 'card-width-test', version: '1' })
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  t.after(async () => { await client.close(); await server.close(); rmSync(directory, { recursive: true, force: true }) })
  await server.connect(serverTransport)
  await client.connect(clientTransport)
  const { tools } = await client.listTools()
  const schema = tools.find(tool => tool.name === 'write_block')!.inputSchema
  assert.deepEqual((schema.properties!.width as { enum: string[] }).enum, ['compact', 'standard', 'wide'])
  const board = store.create()
  for (const width of ['compact', 'standard', 'wide']) {
    const args = { boardId: board.boardId, id: width, parentId: null, title: width, content: 'Content', terms: [] }
    const written = await client.callTool({ name: 'write_block', arguments: { ...args, width } })
    assert.equal(written.isError, undefined)
    const edited = await client.callTool({ name: 'write_block', arguments: { ...args, content: 'Edited content' } })
    assert.equal(edited.isError, undefined)
    assert.equal(new CanvasStore(directory).read(board.boardId).blocks.find(b => b.id === width)?.width, width)
  }
  const invalid = await client.callTool({ name: 'write_block', arguments: { boardId: board.boardId, id: 'invalid', parentId: null, title: '', content: '', terms: [], width: 'huge' } })
  assert.equal(invalid.isError, true)
})
