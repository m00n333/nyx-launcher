const menu = document.querySelector('#menu')
const toggle = document.querySelector('.toggle')
const mobile = window.matchMedia('(max-width: 760px)')

function setMenu(open) {
  toggle.hidden = !mobile.matches
  toggle.setAttribute('aria-expanded', String(open))
  menu.hidden = mobile.matches && !open
}
setMenu(false)
toggle.addEventListener('click', () => {
  setMenu(menu.hidden)
  if (!menu.hidden) menu.querySelector('a').focus()
})
function dismissMenu(event) {
  if (mobile.matches && !menu.hidden && !menu.contains(event.target) && !toggle.contains(event.target)) {
    setMenu(false)
  }
}
document.addEventListener('focusin', dismissMenu)
document.addEventListener('click', dismissMenu)
menu.addEventListener('click', () => setMenu(false))
mobile.addEventListener('change', () => setMenu(false))
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && mobile.matches && !menu.hidden) {
    setMenu(false)
    toggle.focus()
  }
})

const preview = document.querySelector('.screen')
const shot = document.querySelector('#shot')
const viewer = document.querySelector('dialog')
const large = viewer.querySelector('img')
function changeTheme() {
  const selected = document.querySelector('[name="theme"]:checked')
  const name = selected.parentElement.textContent.trim()
  const src = 'assets/' + selected.value + '.webp'
  shot.src = preview.href = src
  shot.alt = 'Экран сборок Nyx Launcher, тема «' + name + '»'
}
document.querySelector('.swatches').addEventListener('change', changeTheme)
window.addEventListener('pageshow', changeTheme)
if (typeof viewer.showModal === 'function') {
  preview.setAttribute('aria-haspopup', 'dialog')
  preview.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    large.src = shot.src
    large.alt = shot.alt
    viewer.showModal()
    large.parentElement.scrollLeft = 0
  })
  viewer.addEventListener('click', (event) => {
    if (event.target === viewer) viewer.close()
  })
}

const choices = document.querySelectorAll('.choices button')
function chooseSystem(id) {
  for (const button of choices) {
    const target = button.getAttribute('aria-controls')
    button.setAttribute('aria-pressed', String(target === id))
    document.getElementById(target).hidden = target !== id
  }
}
for (const button of choices) {
  button.addEventListener('click', () => chooseSystem(button.getAttribute('aria-controls')))
}
const platform = navigator.userAgentData?.platform || navigator.platform
chooseSystem(/Linux/i.test(platform) ? 'linux' : /Mac/i.test(platform) ? 'macos' : 'windows')
document.documentElement.classList.add('interactive')

const hero = document.querySelector('.hero')
const scene = hero.querySelector('.scene')
const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')

function moveScene(event) {
  const box = hero.getBoundingClientRect()
  const x = (event.clientX - box.left) / box.width - .5
  const y = (event.clientY - box.top) / box.height - .5
  scene.style.transform = 'rotateX(' + (-y * 6) + 'deg) rotateY(' + (x * 8) + 'deg)'
}
function centerScene() {
  scene.style.transform = ''
}
function updateMotion() {
  if (motion.matches) hero.addEventListener('pointermove', moveScene)
  else {
    hero.removeEventListener('pointermove', moveScene)
    centerScene()
  }
}
hero.addEventListener('pointerleave', centerScene)
motion.addEventListener('change', updateMotion)
updateMotion()

// Keep the build guide usable offline. Only link files that GitHub has actually published.
const repository = 'm00n333/nyx-launcher'
const checkRelease = document.querySelector('#check-release')
const releaseStatus = document.querySelector('#release-status')
async function loadRelease() {
  checkRelease.disabled = true
  releaseStatus.textContent = 'Проверяем файлы на GitHub…'
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10000)
  try {
    const response = await fetch('https://api.github.com/repos/' + repository + '/releases/latest', {
      signal: controller.signal,
      credentials: 'omit',
    })
    if (!response.ok) throw new Error('Release unavailable')
    const { tag_name: tag, assets } = await response.json()
    if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error('Unexpected release tag')
    const published = new Set(assets.filter(file => file.state === 'uploaded' && file.size > 0).map(file => file.name))
    const version = tag.slice(1)
    const prefix = 'Nyx-Launcher_' + version
    const packages = [
      ['windows', prefix + '_x64-setup.exe', 'Windows x64 · EXE'],
      ['macos', prefix + '_aarch64.dmg', 'Apple Silicon · DMG'],
      ['macos', prefix + '_x64.dmg', 'Intel · DMG'],
      ['linux', prefix + '_amd64.AppImage', 'AppImage'],
      ['linux', prefix + '_amd64.deb', 'DEB'],
      ['linux', 'Nyx-Launcher-' + version + '-1.x86_64.rpm', 'RPM'],
    ]
    for (const name of published) {
      if (name.startsWith('nyx-launcher-' + version + '-') && /^nyx-launcher-\d+\.\d+\.\d+-\d+-x86_64\.pkg\.tar\.zst$/.test(name)) {
        packages.push(['linux', name, 'Arch x64'])
      }
    }
    const available = packages.filter(([, name]) => published.has(name))
    if (!available.length || !published.has('SHA256SUMS.txt')) throw new Error('Incomplete release')
    const base = 'https://github.com/' + repository + '/releases/download/' + tag + '/'
    for (const [platform, name, label] of available) {
      const link = document.createElement('a')
      link.className = 'button light'
      link.textContent = label
      link.href = base + name
      document.querySelector('#' + platform + ' .downloads').append(link)
    }
    releaseStatus.textContent = 'Версия ' + version + '. Перед установкой проверь '
    const sums = document.createElement('a')
    sums.textContent = 'контрольную сумму SHA-256'
    sums.href = base + 'SHA256SUMS.txt'
    releaseStatus.append(sums, '.')
    checkRelease.hidden = true
  } catch {
    releaseStatus.textContent = 'Список установщиков недоступен. Повтори проверку позже или открой инструкцию по сборке.'
    checkRelease.disabled = false
  } finally {
    clearTimeout(timer)
  }
}
checkRelease.addEventListener('click', loadRelease)
checkRelease.hidden = false
