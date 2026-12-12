// Open with Slidev — AI 에이전트용 MCP 서버 (stdio, 의존성 없음). Claude Code · Copilot · Codex 등이 슬라이드를 만들 때 쓴다.
// 미리보기(slidev_open · slidev_list · slidev_stop)는 열려 있는 VS Code 창의 확장에 맡기고(접속 정보는 <확장 저장소>/windows/*.json),
// 내보내기(slidev_build)는 cli.js 를 그대로 돌린다. 확장이 <확장 저장소>/mcp.js 에 써 두는 파일이 start(저장소) 를 부른다.
const path = require('path')
const fs = require('fs')
const http = require('http')
const { spawn } = require('child_process')
const CATALOG = require('./themes.json')
const { version } = require('./package.json')

const INSTRUCTIONS = `Use these tools FIRST for any Slidev work (슬라이드, 발표 자료, 강의 덱 제작 · 미리보기 · 내보내기), instead of running "slidev", "npx slidev", "slidev build" or "slidev export" in a shell. They drive the user's "Open with Slidev" VS Code extension, which already handles the Slidev install, themes, ports and settings.

Workflow:
1. Write the deck as a .md file (frontmatter with theme/title, slides separated by "---"). Built-in theme names: slidev_themes.
2. Call slidev_open once per deck. The user sees the live preview; later edits to the .md hot-reload, so do not call it again after each edit. Every deck has its own port, so several decks can be open at the same time.
3. Check the result: slidev_build with format "png", then look at the images for overflow or broken layout, and fix the .md.
4. Export with slidev_build (html, pdf, pptx ...) only when the user wants a file.`

const file = { type: 'string', description: 'Absolute path of the deck (.md)' }
const TOOLS = [
  {
    name: 'slidev_open',
    description: 'Open a Markdown deck as a live Slidev preview (슬라이드 미리보기) in the user\'s VS Code and return its URL. Starts a dev server on a port of its own, or returns the running one. Other decks keep running. Use instead of "npx slidev".',
    inputSchema: { type: 'object', properties: { file, restart: { type: 'boolean', description: 'Restart the server on the same port. Needed after changing "theme" in the frontmatter; other edits hot-reload.' } }, required: ['file'] },
  },
  {
    name: 'slidev_list',
    description: 'List the Slidev previews now running in VS Code: deck file, URL, port.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'slidev_stop',
    description: 'Stop the Slidev preview server of one deck.',
    inputSchema: { type: 'object', properties: { file }, required: ['file'] },
  },
  {
    name: 'slidev_build',
    description: 'Export a Slidev deck (슬라이드 내보내기) next to the .md and return the created paths. Works without VS Code. Use instead of "slidev build" / "slidev export". On failure returns the cause.',
    inputSchema: {
      type: 'object',
      properties: {
        file,
        format: { type: 'string', enum: ['html', 'pdf', 'pptx', 'png', 'md', 'all'], description: 'html = one self-contained file that opens without a server, png = folder with one image per slide (use it to check the layout), md = Markdown with slide images, all = html + pdf' },
        password: { type: 'string', description: 'Encrypt the PDF with this password (pdf and all only)' },
      },
      required: ['file', 'format'],
    },
  },
  {
    name: 'slidev_themes',
    description: 'List the built-in Slidev themes usable by name in the frontmatter ("theme: seriph"). They are downloaded on first use. A theme folder also works by path ("theme: ./my-theme").',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
]

class ToolError extends Error {}

/** 에이전트가 준 경로를 확인한다. macOS 의 한글 파일 이름은 VS Code 와 같은 NFC 로 맞춰야 같은 파일로 알아본다. */
function deckPath(value) {
  if (typeof value !== 'string' || !path.isAbsolute(value) || !/\.md$/i.test(value)) throw new ToolError(`file 은 .md 파일의 절대 경로여야 합니다: ${value}`)
  if (!fs.existsSync(value)) throw new ToolError(`파일이 없습니다: ${value}`)
  return path.resolve(process.platform === 'darwin' ? value.normalize('NFC') : value)
}

/** 창 하나의 확장에 요청한다. 테마를 처음 받을 때 몇 분 걸릴 수 있어 시간 제한은 두지 않는다. */
function ask(win, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: win.port, method: 'POST', headers: { authorization: `Bearer ${win.token}` } }, res => {
      let text = ''
      res.setEncoding('utf8').on('data', d => { text += d }).on('end', () => (res.statusCode === 200 ? resolve(JSON.parse(text)) : reject(new Error(`HTTP ${res.statusCode}`))))
    })
    req.on('error', reject)
    req.end(JSON.stringify(body))
  })
}
/** 응답하는 VS Code 창들, 마지막에 쓴 창이 앞: [{ port, token, folders, sessions }]. 비정상 종료한 창이 남긴 파일은 지운다. */
async function windows(storage) {
  const dir = path.join(storage, 'windows')
  const found = await Promise.all((fs.existsSync(dir) ? fs.readdirSync(dir) : []).map(async name => {
    const f = path.join(dir, name)
    try {
      const win = { ...JSON.parse(fs.readFileSync(f, 'utf8')), usedAt: fs.statSync(f).mtimeMs }
      return { ...win, ...(await ask(win, { action: 'list' })) }
    } catch (e) {
      if (e.code === 'ECONNREFUSED') fs.rmSync(f, { force: true })
    }
  }))
  return found.filter(Boolean).sort((a, b) => b.usedAt - a.usedAt)
}
const contains = (dir, f) => { const rel = path.relative(dir, f); return !rel.startsWith('..') && !path.isAbsolute(rel) }

let building = Promise.resolve()   // 내보내기는 하나씩: 함께 돌리면 Slidev 의 Vite 캐시가 겹치고 Chromium 이 메모리를 많이 쓴다
let child = null
function build(f, format, password) {
  const run = () => new Promise((resolve, reject) => {
    const args = [path.join(__dirname, 'cli.js'), 'build', f, '--format', format, ...(password ? [`--password=${password}`] : [])]
    child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    let made = '', log = ''
    child.stdout.setEncoding('utf8').on('data', d => { made += d })
    child.stderr.setEncoding('utf8').on('data', d => { log += d })
    child.on('error', reject)
    child.on('close', code => {
      child = null
      if (code === 0) return resolve({ created: made.trim().split(/\r?\n/), warnings: log.split(/\r?\n/).filter(l => l.startsWith('⚠️')) })
      reject(new ToolError(log.split(/\r?\n/).filter(l => l.startsWith('❌')).join('\n') || log.trim() || `종료 코드 ${code}`))
    })
  })
  const p = building.then(run)
  building = p.catch(() => {})
  return p
}

async function call(storage, name, args) {
  if (name === 'slidev_themes') return CATALOG.map(t => `${t.id} — ${t.description}`).join('\n')
  if (name === 'slidev_build') return build(deckPath(args.file), args.format, args.password)
  const wins = await windows(storage)
  if (name === 'slidev_list') return wins.flatMap(w => w.sessions)
  const f = deckPath(args.file)
  const owner = wins.find(w => w.sessions.some(s => s.file === f))
  if (name === 'slidev_stop') {
    if (!owner) throw new ToolError(`띄워 둔 미리보기가 없습니다: ${f}`)
    return ask(owner, { action: 'stop', file: f })
  }
  // 이미 띄운 창 → 파일이 든 폴더를 연 창 → 마지막에 쓴 창
  const win = owner || wins.find(w => w.folders.some(d => contains(d, f))) || wins[0]
  if (!win) throw new ToolError('열려 있는 VS Code 창이 없어 미리보기를 띄울 수 없습니다. 사용자에게 VS Code 를 열어 달라고 하거나, slidev_build 로 파일을 만드세요.')
  return ask(win, { action: 'open', file: f, restart: args.restart === true })
}

async function handle(storage, { method, params = {} }) {
  if (method === 'initialize') return { protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'open-with-slidev', title: 'Open with Slidev', version }, instructions: INSTRUCTIONS }
  if (method === 'ping') return {}
  if (method === 'tools/list') return { tools: TOOLS }
  if (method !== 'tools/call' || !TOOLS.some(t => t.name === params.name)) throw Object.assign(new Error(`Unknown: ${params.name || method}`), { code: params.name ? -32602 : -32601 })
  let result
  try { result = await call(storage, params.name, params.arguments || {}) } catch (e) { result = { error: e.message } }
  return { content: [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result, null, 2) }], isError: Boolean(result.error) }
}

function start(storage) {
  const send = msg => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n')
  require('readline').createInterface({ input: process.stdin }).on('line', async line => {
    let msg
    try { msg = JSON.parse(line) } catch { return send({ id: null, error: { code: -32700, message: 'Parse error' } }) }
    if (msg.id === undefined || !msg.method) return   // 알림에는 답하지 않는다
    try { send({ id: msg.id, result: await handle(storage, msg) }) } catch (e) { send({ id: msg.id, error: { code: e.code || -32603, message: e.message } }) }
  }).on('close', () => { child?.kill('SIGTERM'); process.exit(0) })
}

module.exports = { start }
