// Slidev 찾기 · 테마 준비 · 설정. 미리보기(preview.js)와 내보내기(export.js)가 함께 씀
// 프로젝트 · Slidev · 테마를 찾는 함수는 open-with-slidev 0.14.1 의 extension.js 에서 가져옴. 한쪽을 고치면 다른 쪽도 확인할 것
const path = require('path')
const fs = require('fs')
const os = require('os')
const { exec, spawn, spawnSync } = require('child_process')

const CATALOG = require('./themes.json')

/** 사용자에게 그대로 보여 줄 오류 (스택 없이 메시지만 전달) */
class ToolError extends Error {}

// 플러그인 설정값이 비면 "${user_config.…}" 글자가 그대로 올 수 있어 빈 값으로 봄
const env = name => { const v = (process.env[name] || '').trim(); return v.startsWith('${') ? '' : v }
const DATA = env('SLIDEV_DATA') || path.join(os.homedir(), '.open-with-slidev-for-claude')
const START_PORT = Number(env('SLIDEV_PORT')) || 3130
const DEFAULT_THEME = env('SLIDEV_DEFAULT_THEME')
const THEMES_DIR = path.join(DATA, 'themes')
const TOOLS_DIR = path.join(DATA, 'tools')

// ---------- 프로젝트와 Slidev ----------
function hasSlidevDep(dir) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
    return Boolean((pkg.dependencies || {})['@slidev/cli'] || (pkg.devDependencies || {})['@slidev/cli'])
  } catch { return false }
}
/** 덱 폴더에서 위로 올라가며 Slidev 프로젝트 루트를 찾음. 없으면 덱 폴더 */
function findRoot(file) {
  for (let dir = path.dirname(file); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'node_modules', '.bin', 'slidev')) || hasSlidevDep(dir)) return dir
    if (dir === path.dirname(dir)) return path.dirname(file)
  }
}
/** startDir 에서 위로 올라가며 node_modules/<pkg> 를 찾음. 없으면 null */
function findLocalPackage(startDir, pkg) {
  for (let dir = startDir; ; dir = path.dirname(dir)) {
    const p = path.join(dir, 'node_modules', pkg)
    if (fs.existsSync(path.join(p, 'package.json'))) return p
    if (dir === path.dirname(dir)) return null
  }
}
/** 셸 명령의 stdout (실패하면 ''). 윈도우의 npm.cmd 도 찾도록 셸을 거침 */
function shellOut(command) {
  return new Promise(resolve => exec(command, { windowsHide: true, timeout: 30000 }, (err, stdout) => resolve(err ? '' : String(stdout))))
}
let globalRoot   // npm root -g 는 느려서 찾은 값을 기억함
async function npmGlobalRoot() {
  if (globalRoot) return globalRoot
  const dir = (await shellOut('npm root -g')).trim().split(/\r?\n/).pop() || ''
  return dir && fs.existsSync(dir) ? (globalRoot = dir) : null
}
const slidevPkgOk = dir => Boolean(dir) && fs.existsSync(path.join(dir, 'bin', 'slidev.mjs')) && fs.existsSync(path.join(dir, 'dist', 'index.mjs'))
/** 쓸 @slidev/cli 폴더: 프로젝트에 설치된 것(버전을 고정한 저장소 존중) → 전역 설치 → PATH 의 slidev */
async function findSlidev(root) {
  const local = findLocalPackage(root, '@slidev/cli')
  if (slidevPkgOk(local)) return local
  const g = await npmGlobalRoot()
  if (g && slidevPkgOk(path.join(g, '@slidev', 'cli'))) return path.join(g, '@slidev', 'cli')
  for (const line of (await shellOut(process.platform === 'win32' ? 'where slidev' : 'which slidev')).split(/\r?\n/).map(l => l.trim()).filter(Boolean)) {
    let real
    try { real = fs.realpathSync(line) } catch { continue }
    for (const c of [path.dirname(path.dirname(real)), path.join(path.dirname(line), 'node_modules', '@slidev', 'cli')]) if (slidevPkgOk(c)) return c
  }
  throw new ToolError('Slidev 가 설치돼 있지 않습니다. 터미널에서 설치하세요: npm install -g @slidev/cli @slidev/theme-default')
}
async function hasPlaywright(root) {
  const g = await npmGlobalRoot()
  return Boolean(findLocalPackage(root, 'playwright-chromium') || (g && fs.existsSync(path.join(g, 'playwright-chromium', 'package.json'))))
}
/** Slidev 를 띄우는 node 인자. vite-cache.js 는 OWS_PORT 마다 Vite 캐시를 나누고, glob-fix.js 는 "[01] 과목" 같은 대괄호 경로에서 컴포넌트를 찾게 함 */
function slidevArgs(pkg, file, theme) {
  const preload = ['vite-cache.js', ...(/[[\]]/.test(file + theme) ? ['glob-fix.js'] : [])]
  return [...preload.flatMap(f => ['-r', path.join(__dirname, f)]), path.join(pkg, 'bin', 'slidev.mjs')]
}

/** 디스크에 적힌 그대로의 경로. macOS 는 같은 한글 이름을 NFC · NFD 둘 다로 열어 주는데, Vite 는 디스크의 이름을 쓰므로 다르게 넘기면 HTML 을 만들지 못함 */
const diskPath = p => (process.platform === 'darwin' ? fs.realpathSync.native(p) : path.resolve(p))

// ---------- 자식 프로세스 ----------
/** pid 와 그 아래 프로세스를 모두 끝냄. pid 는 detached 로 띄운 것이어야 함 (POSIX 는 프로세스 그룹으로 끝냄) */
function killTree(pid) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true })
  else try { process.kill(-pid, 'SIGTERM') } catch { /* 이미 끝남 */ }
}
const running = new Set()   // 돌고 있는 내보내기 · 설치의 pid
/** 끝날 때까지 기다리는 명령. 성공하면 출력 줄들, 실패하면 "<what>: <원인>" 으로 던짐 */
function run(what, command, args, opts = {}) {
  return new Promise((resolve, reject) => {
    // stdin 은 닫음: 표준 입력은 MCP 통신에 쓰이고, Slidev 가 질문하며 멈추는 것도 막음
    const child = spawn(command, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', windowsHide: true, env: { ...process.env, NO_COLOR: '1', ...opts.env } })
    let text = ''
    for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', d => { text += d })
    if (child.pid) running.add(child.pid)
    child.on('error', e => reject(new ToolError(`${what}: ${e.message}`)))
    child.on('close', code => {
      running.delete(child.pid)
      const lines = text.replace(/\x1b\[[0-9;]*m/g, '').split(/[\r\n]+/).map(l => l.trim()).filter(Boolean)
      code === 0 ? resolve(lines) : reject(new ToolError(`${what}: ${causeOf(lines) || `종료 코드 ${code}`}`))
    })
  })
}
/** 실패한 명령의 출력에서 원인으로 보이는 줄. 스택과, 정상 실행에도 찍히는 FloatingVue 경고는 건너뜀 */
function causeOf(lines) {
  const useful = lines.filter(l => !/^at /.test(l) && !l.includes('Failed to patch FloatingVue'))
  return [...useful].reverse().find(l => /error|not found|cannot|could not|failed|invalid|enoent|eacces/i.test(l)) || useful[useful.length - 1] || ''
}

// ---------- 세션끼리 겹치지 않게 ----------
// MCP 서버는 Claude 세션마다 따로 뜸. 포트 · 설치 같은 공용 자원은 DATA/claims/<이름>.json 을 배타적으로 만든 쪽이 가짐
const CLAIMS = path.join(DATA, 'claims')
const claimFile = name => path.join(CLAIMS, `${name}.json`)
function alive(pid) { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
function readClaim(name) { try { return JSON.parse(fs.readFileSync(claimFile(name), 'utf8')) } catch { return null } }
/** 이름을 차지하면 true. 주인 프로세스가 죽은 기록은 지우고 다시 시도함 */
function claim(name, info = {}) {
  fs.mkdirSync(CLAIMS, { recursive: true })
  for (let i = 0; i < 2; i++) {
    try { fs.writeFileSync(claimFile(name), JSON.stringify({ ...info, pid: process.pid }), { flag: 'wx' }); return true } catch (e) { if (e.code !== 'EEXIST') throw e }
    const old = readClaim(name)
    if (!old || alive(old.pid)) return false   // !old: 다른 세션이 쓰는 중
    release(name)
  }
  return false
}
function release(name) { fs.rmSync(claimFile(name), { force: true }) }

// ---------- 테마 ----------
function frontmatterTheme(text) {
  const m = text.match(/^﻿?---\r?\n([\s\S]*?)\r?\n---/)
  const t = m && m[1].match(/^theme\s*:\s*(.+?)\s*$/m)
  return t ? t[1].replace(/\s+#.*$/, '').replace(/^['"]|['"]$/g, '') : null
}
const isPathLike = v => /^(\.{1,2}[\\/]|[\\/]|[A-Za-z]:[\\/]|~)/.test(v)
const themeCandidates = name => (name.startsWith('@') || name.startsWith('slidev-theme-') ? [name] : [`@slidev/theme-${name}`, `slidev-theme-${name}`])
const catalogEntry = name => CATALOG.find(t => t.id === name || themeCandidates(name).includes(t.pkg)) || null

/** npm 패키지를 dir 에 설치함. pkgs 는 '이름@버전'으로 버전을 고정해 넘김. 여러 세션의 npm 이 같은 폴더를 동시에 건드리지 않게 하나씩 돌림 */
async function npmInstall(what, dir, pkgs) {
  while (!claim('npm')) await new Promise(r => setTimeout(r, 500))
  try {
    fs.mkdirSync(dir, { recursive: true })
    if (!fs.existsSync(path.join(dir, 'package.json'))) fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'open-with-slidev-for-claude-cache', private: true }, null, 2))
    // legacy-peer-deps: 테마의 peer(@slidev/cli 등)를 끌어오지 않게. fetch-*: 느린 회선에서 끊기지 않게. ignore-scripts: 받은 패키지가 설치 중에 명령을 실행하지 못하게
    await run(what, `npm install --save-exact --ignore-scripts --legacy-peer-deps --no-audit --no-fund --no-progress --fetch-retries=5 --fetch-timeout=600000 ${pkgs.map(p => `"${p}"`).join(' ')}`, [], { cwd: dir, shell: true })
  } finally { release('npm') }
}
/** Slidev 에 --theme 로 넘길 값. ''이면 프런트매터나 Slidev 기본값을 그대로 씀. 내장 테마는 처음 쓸 때 내려받음 */
async function prepareTheme(file, root) {
  const fm = frontmatterTheme(fs.readFileSync(file, 'utf8'))
  const name = fm || DEFAULT_THEME
  if (!name) return ''
  if (isPathLike(name)) return fm ? '' : name
  if (themeCandidates(name).some(c => findLocalPackage(path.dirname(file), c) || findLocalPackage(root, c))) return fm ? '' : name
  const entry = catalogEntry(name)
  if (!entry) {
    throw new ToolError(`테마 '${name}' 가 프로젝트에 설치돼 있지 않고 내장 목록에도 없습니다. ${/^(hossam|jussam)$/.test(name)
      ? 'hossam 테마는 github.com/leekh4232/slidev-themes 를 받은 뒤 theme: ./slidev-themes/hossam 처럼 경로로 적으세요.'
      : 'slidev_themes 의 이름을 쓰거나, 테마 폴더를 경로(./my-theme)로 적으세요.'}`)
  }
  const dir = path.join(THEMES_DIR, 'node_modules', entry.pkg)
  // vite 는 vite.config 를 가진 테마(neversink 등)가 필요로 함
  if (!fs.existsSync(path.join(dir, 'package.json'))) await npmInstall(`테마 '${entry.id}' 를 내려받지 못했습니다`, THEMES_DIR, [`${entry.pkg}@${entry.version}`, 'vite@8.4.2'])
  return dir
}

module.exports = { CATALOG, CLAIMS, DATA, START_PORT, TOOLS_DIR, ToolError, alive, causeOf, claim, claimFile, diskPath, findRoot, findSlidev, frontmatterTheme, hasPlaywright, killTree, npmInstall, prepareTheme, readClaim, release, run, running, slidevArgs }
