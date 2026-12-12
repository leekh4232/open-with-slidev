// 왼쪽 원문(마크다운)을 슬라이드의 현재 글에서 만들고, 고치면 같은 슬라이드에 다시 그림
// 제목(#) · 문단 · <컴포넌트 /> 한 줄만 다룸. 나머지 문법은 문단으로 보임
const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => [...el.querySelectorAll(s)]
const file = $('#file'), shot = $('#shot'), wide = matchMedia('(min-width: 72rem)')
const THEMES = $$('#pick button').map(b => b.textContent)

function setTheme(name) {
  if (!THEMES.includes(name)) return
  shot.src = `img/${name}.webp`
  shot.alt = `${name} 테마로 만든 반복문 슬라이드`
  for (const b of $$('#pick button')) b.setAttribute('aria-pressed', b.textContent === name)
}

const chunks = $$('.slide').map((slide, i) => {
  const h = $('[data-h]', slide), p = $('[data-p]', slide), part = $('[data-part]', slide)
  const themed = slide.classList.contains('themes')
  const front = i === 0 ? '---\ntitle: slidev-deck\n---\n\n' : themed ? '---\ntheme: bricks\n---\n\n' : ''
  const original = `${front}# ${h.textContent}\n\n${p.textContent}\n\n<${part.dataset.part} />\n`
  const box = document.createElement('div')
  box.className = 'chunk'
  box.innerHTML = `<label for="src${i}">${i === 0 ? '여기를 고쳐 보세요' : `${i + 1}쪽 원문`}</label><textarea id="src${i}" spellcheck="false"></textarea><button type="button" class="reset" hidden>되돌리기</button>`
  const area = $('textarea', box), reset = $('.reset', box)
  area.value = original
  const draw = () => {
    const text = area.value.replace(/^---\n[\s\S]*?\n---\n?/, '')
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean)
    const head = lines.find(l => /^#+\s/.test(l))
    h.textContent = head ? head.replace(/^#+\s+/, '') : ''
    p.textContent = lines.filter(l => !/^#+(\s|$)/.test(l) && !/^<.*>$/.test(l)).join(' ')
    part.hidden = !lines.includes(`<${part.dataset.part} />`)
    if (themed) setTheme((area.value.match(/^theme:\s*(\S+)/m) || [])[1])
    reset.hidden = area.value === original
  }
  area.addEventListener('input', draw)
  reset.addEventListener('click', () => { area.value = original; draw(); area.focus() })
  if (themed) $('#pick').addEventListener('click', e => {
    if (!e.target.matches('button')) return
    area.value = area.value.replace(/^theme:.*$/m, `theme: ${e.target.textContent}`)
    setTheme(e.target.textContent)
    reset.hidden = area.value === original
  })
  const source = document.createElement('details')
  source.className = 'source'
  source.innerHTML = '<summary>이 쪽의 원문 고쳐 보기</summary>'
  return { slide, box, source }
})

function place() {
  for (const { slide, box, source } of chunks) {
    if (wide.matches) { source.remove(); file.append(box) } else { source.append(box); slide.append(source) }
  }
}
wide.addEventListener('change', place)
place()

// 겹쳐 쌓인 슬라이드는 키보드로 옮겨 가도 앞 장에 가려질 수 있어, 초점이 간 쪽으로 스크롤함
$('#deck').addEventListener('focusin', e => {
  const i = chunks.findIndex(c => c.slide === e.target.closest('.slide'))
  if (i < 0 || getComputedStyle(chunks[i].slide).position !== 'sticky' || !e.target.matches(':focus-visible')) return
  $$('.stop')[i].scrollIntoView()
})

for (const b of $$('.copy')) b.addEventListener('click', async () => {
  const text = b.previousElementSibling.textContent
  try {
    await navigator.clipboard.writeText(text)
    b.textContent = '복사됨'
    $('#status').textContent = `${text} 복사됨`
    setTimeout(() => { b.textContent = '복사' }, 2000)
  } catch { getSelection().selectAllChildren(b.previousElementSibling) }   // 복사 권한이 없으면 글을 선택해 둠
})
