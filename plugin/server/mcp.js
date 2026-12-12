// Slidev Deck 의 MCP 서버 (stdio, 의존성 없음). Claude Code 가 세션마다 하나씩 띄움
const path = require('path')
const fs = require('fs')
const { spawn } = require('child_process')
const { version } = require('../.claude-plugin/plugin.json')
const { CATALOG, ToolError, diskPath, killTree, running } = require('./slidev.js')
const preview = require('./preview.js')
const { exportDeck } = require('./export.js')
const { findDecks } = require('./decks.js')

const INSTRUCTIONS = `Slidev decks (슬라이드, 발표 자료) without VS Code: live preview and export. Prefer these tools over running "slidev" in a shell.
1. Write the deck as a .md file. Built-in theme names: slidev_themes.
2. slidev_open once per deck, then show the returned URL. Edits to the .md hot-reload.
3. Check the layout: slidev_export with format "png", look at the images, fix the .md.
4. Export html, pdf, pptx only when the user wants a file.`

const file = { type: 'string', description: 'Absolute path of the deck (.md)' }
const tool = (name, description, properties = {}, required = [], readOnlyHint = false) => ({ name, description, inputSchema: { type: 'object', properties, required }, annotations: { readOnlyHint } })
const TOOLS = [
  tool('slidev_open', 'Start (or reuse) the live preview server of a Markdown deck (슬라이드 미리보기) and return its URL. Each deck gets its own port. Then show the URL: with in-app browser tools, open it there; without them, pass browser: true.', {
    file,
    browser: { type: 'boolean', description: "Also open the URL in the user's default browser. Use when this session has no in-app browser tools (terminal CLI)." },
    restart: { type: 'boolean', description: 'Restart on the same port. Needed only after changing "theme" in the frontmatter.' },
  }, ['file']),
  tool('slidev_list', 'List running Slidev previews, including those started by other Claude sessions on this computer. With folder, also list the .md files under it (deck: true = looks like a Slidev deck).', {
    folder: { type: 'string', description: 'Absolute path of a folder to search for decks' },
  }, [], true),
  tool('slidev_stop', 'Stop the preview server of one deck. Previews also stop when the session that started them ends.', { file }, ['file']),
  tool('slidev_export', 'Export a deck (슬라이드 내보내기) next to the .md and return the created path. Can take a minute or more.', {
    file,
    format: { type: 'string', enum: ['html', 'pdf', 'pptx', 'png', 'md'], description: 'html = one self-contained file that opens without a server, png = folder with one image per slide (use it to check the layout), md = Markdown with slide images' },
    password: { type: 'string', description: 'Encrypt the PDF with this password (pdf only)' },
    overwrite: { type: 'boolean', description: 'Replace existing output that Slidev did not create. Only after the user agreed.' },
  }, ['file', 'format']),
  tool('slidev_themes', 'List the built-in themes usable by name in the frontmatter ("theme: seriph"). Downloaded on first use. A theme folder also works by path ("theme: ./my-theme").', {}, [], true),
]

function deckPath(value) {
  if (typeof value !== 'string' || !path.isAbsolute(value) || !/\.md$/i.test(value)) throw new ToolError(`file 은 .md 파일의 절대 경로여야 합니다: ${value}`)
  if (!fs.existsSync(value)) throw new ToolError(`파일이 없습니다: ${value}`)
  return diskPath(value)
}
function openBrowser(url) {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]]
  spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref()
}

let exporting = Promise.resolve()   // 내보내기는 하나씩: Chromium 이 메모리를 많이 씀
async function call(name, args) {
  if (name === 'slidev_themes') return CATALOG.map(t => `${t.id} — ${t.description}`).join('\n')
  if (name === 'slidev_list') {
    const open = preview.list().map(({ file, url, ready }) => ({ file, url, ready: Boolean(ready) }))
    if (args.folder === undefined) return open
    if (typeof args.folder !== 'string' || !path.isAbsolute(args.folder)) throw new ToolError(`folder 는 절대 경로여야 합니다: ${args.folder}`)
    if (!fs.existsSync(args.folder)) throw new ToolError(`폴더가 없습니다: ${args.folder}`)
    const folder = diskPath(args.folder)
    return { folder, open, ...findDecks(folder) }
  }
  const deck = deckPath(args.file)
  if (name === 'slidev_stop') return preview.stop(deck)
  if (name === 'slidev_open') {
    const opened = await preview.open(deck, args.restart === true)
    if (args.browser === true) openBrowser(opened.url)
    return opened
  }
  const formats = TOOLS.find(t => t.name === 'slidev_export').inputSchema.properties.format.enum
  if (!formats.includes(args.format)) throw new ToolError(`format 은 ${formats.join(' · ')} 가운데 하나입니다.`)
  const job = exporting.then(() => exportDeck(deck, args.format, args))
  exporting = job.catch(() => {})
  return job
}

async function handle({ method, params = {} }) {
  if (method === 'initialize') return { protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'open-with-slidev-for-claude', version }, instructions: INSTRUCTIONS }
  if (method === 'ping') return {}
  if (method === 'tools/list') return { tools: TOOLS }
  if (method !== 'tools/call') throw Object.assign(new Error(`Unknown method: ${method}`), { code: -32601 })
  if (!TOOLS.some(t => t.name === params.name)) throw Object.assign(new Error(`Unknown tool: ${params.name}`), { code: -32602 })
  try {
    const result = await call(params.name, params.arguments || {})
    return { content: [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result, null, 2) }] }
  } catch (e) {
    return { content: [{ type: 'text', text: e instanceof ToolError ? e.message : String(e.stack || e) }], isError: true }
  }
}

const send = msg => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n')
function shutdown() {
  for (const pid of running) killTree(pid)
  preview.stopOwn()
  process.exit(0)
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, shutdown)
require('readline').createInterface({ input: process.stdin }).on('line', async line => {
  let msg
  try { msg = JSON.parse(line) } catch { return send({ id: null, error: { code: -32700, message: 'Parse error' } }) }
  if (msg.id === undefined || !msg.method) return   // 알림에는 답하지 않음
  try { send({ id: msg.id, result: await handle(msg) }) } catch (e) { send({ id: msg.id, error: { code: e.code || -32603, message: e.message } }) }
}).on('close', shutdown)
