import {createWall} from './wall.js';

const $ = id => document.getElementById(id);
const STORAGE = 'screen-room-watchlist-v1';
let films = [], filtered = [], wall;
let genre = '전체', query = '', savedOnly = false, view = 'wall';
let selected = null, returnFocus = null, toastTimer;
let home = true;

function entered() {
  home = false;
  document.body.classList.remove('sphere-home', 'film-home', 'sphere-revealed');
  $('sphere-intro').hidden = true;
  document.querySelector('.header nav').inert = false;
  $('wall').tabIndex = 0;
  $('wall').focus({preventScroll: true});
}
function returned() {
  home = true;
  setTools(false);
  document.body.classList.add('sphere-home', 'film-home', 'sphere-revealed');
  $('sphere-intro').hidden = false;
  document.querySelector('.header nav').inert = true;
  $('reel-next').focus({preventScroll: true});
}
$('explore').addEventListener('click', () => wall ? wall.enter() : entered());
$('reel-rewind').addEventListener('click', () => wall?.rewind());
$('reel-next').addEventListener('click', () => wall?.enter());
$('reel-pause').addEventListener('click', () => wall?.toggleSpin());
$('reel-skip').addEventListener('click', () => wall?.skipIntro());
document.addEventListener('wheel', event => {
  if (home && wall && !$('wall').contains(event.target) && !event.ctrlKey) {
    event.preventDefault();
    wall.scrollIntoGallery(event.deltaY);
  }
}, {passive: false});

let introTouchY = null, pinchDistance = null, pinchStarted = false;
const touchDistance = event => Math.hypot(
  event.touches[0].clientX - event.touches[1].clientX,
  event.touches[0].clientY - event.touches[1].clientY
);
document.addEventListener('touchstart', event => {
  if (!$('wall').contains(event.target)) return;
  if (event.touches.length === 2) {
    pinchDistance = touchDistance(event);
    pinchStarted = true;
    introTouchY = null;
    event.preventDefault();
  } else if (home && !pinchStarted) introTouchY = event.touches[0]?.clientY;
}, {passive: false});
document.addEventListener('touchmove', event => {
  if (pinchStarted) {
    event.preventDefault();
    if (event.touches.length === 2 && pinchDistance && touchDistance(event) < pinchDistance * .92) wall?.returnToSphere();
    return;
  }
  if (home && introTouchY !== null && event.touches.length === 1) {
    const delta = introTouchY - event.touches[0].clientY;
    if (delta > 12) wall?.scrollIntoGallery(delta);
    event.preventDefault();
  }
}, {passive: false});
function endTouch(event) {
  introTouchY = null;
  if (event.touches.length === 0) {
    pinchDistance = null;
    pinchStarted = false;
  }
}
document.addEventListener('touchend', endTouch, {passive: true});
document.addEventListener('touchcancel', endTouch, {passive: true});

let saved = new Set();
try {
  const value = JSON.parse(localStorage.getItem(STORAGE) || '[]');
  if (Array.isArray(value)) saved = new Set(value.filter(item => typeof item === 'string'));
} catch {}
function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2500);
}
function setTools(open, focusSearch = false) {
  $('collection-panel').hidden = !open;
  $('tools-toggle').setAttribute('aria-expanded', String(open));
  if (open && focusSearch) $('search').focus();
}
$('tools-toggle').addEventListener('click', () => setTools($('collection-panel').hidden, true));
$('tools-close').addEventListener('click', () => {setTools(false); $('tools-toggle').focus();});
document.addEventListener('pointerdown', event => {
  if (!$('collection-panel').hidden && !$('collection-panel').contains(event.target) && !$('tools-toggle').contains(event.target) && !document.querySelector('dialog[open]')) setTools(false);
});

function saveLabel() {
  const included = saved.has(selected?.id);
  $('save-film').textContent = included ? '나의 목록에 담김 ✓' : '나의 목록에 담기 ＋';
  $('save-film').setAttribute('aria-pressed', String(included));
}
function openFilm(film, trigger) {
  setTools(false);
  selected = film;
  returnFocus = trigger || document.activeElement;
  $('detail-image').src = film.image;
  $('detail-image').alt = `《${film.ko}》 원본 포스터`;
  $('detail-meta').textContent = `${film.genre} · ${film.year}년`;
  $('film-title').textContent = film.ko;
  $('detail-director').textContent = film.director;
  $('detail-year').textContent = `${film.year}년`;
  $('detail-description').textContent = film.description;
  $('detail-source').href = film.source;
  $('detail-license').textContent = '출처: 위키미디어 공용 · 원본 페이지에 공공 저작물로 표시됨';
  saveLabel();
  $('film-dialog').showModal();
  wall?.enable(false);
  $('film-close').focus();
}
function renderList() {
  const fragment = document.createDocumentFragment();
  for (const film of filtered) {
    const button = document.createElement('button');
    button.className = 'list-card';
    button.setAttribute('aria-label', `《${film.ko}》 정보 보기. ${film.director} 감독, ${film.year}년, ${film.genre}${saved.has(film.id) ? ', 나의 목록에 담김' : ''}`);
    const image = document.createElement('img');
    image.src = film.thumbnail || film.image;
    image.alt = '';
    image.loading = 'lazy';
    image.width = 768;
    image.height = 522;
    const info = document.createElement('span');
    info.className = 'list-info';
    const title = document.createElement('strong');
    title.textContent = film.ko;
    const director = document.createElement('span');
    director.className = 'english';
    director.textContent = film.director;
    const meta = document.createElement('small');
    meta.textContent = `${film.year}년 · ${film.genre}${saved.has(film.id) ? ' · 목록에 담김' : ''}`;
    info.append(title, director, meta);
    button.append(image, info);
    button.addEventListener('click', () => openFilm(film, button));
    fragment.append(button);
  }
  $('film-list').replaceChildren(fragment);
}
function render() {
  filtered = films.filter(film =>
    (genre === '전체' || film.genre === genre) &&
    (!savedOnly || saved.has(film.id)) &&
    [film.ko, film.title, film.director, film.year].join(' ').toLowerCase().includes(query)
  );
  $('saved-count').textContent = films.filter(film => saved.has(film.id)).length;
  $('results-count').textContent = `${filtered.length}편`;
  $('footer-count').textContent = `${films.length}편 · 1902년부터 1927년까지`;
  $('collection-title').textContent = savedOnly ? '다음에 만날 영화들' : '영화를 다시 바라보는 시간';
  $('browse').classList.toggle('nav-active', !savedOnly);
  $('watchlist').classList.toggle('nav-active', savedOnly);
  $('browse').setAttribute('aria-current', savedOnly ? 'false' : 'page');
  $('watchlist').setAttribute('aria-current', savedOnly ? 'page' : 'false');
  document.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === genre)));
  $('empty').hidden = filtered.length > 0;
  $('empty-text').textContent = savedOnly && !saved.size ? '영화 정보를 열고 나의 목록에 담아 보세요.' : '다른 검색어나 장르로 찾아보세요.';
  $('wall-bottom').hidden = view !== 'wall' || !filtered.length;
  $('wall').hidden = view !== 'wall' || !filtered.length;
  $('film-list').hidden = view !== 'list' || !filtered.length;
  $('theater').classList.toggle('list-mode', view === 'list' && filtered.length > 0);
  $('wall-view').setAttribute('aria-pressed', String(view === 'wall'));
  $('list-view').setAttribute('aria-pressed', String(view === 'list'));
  renderList();
  wall?.setFilms(filtered);
  wall?.enable(view === 'wall' && filtered.length > 0 && !$('film-dialog').open);
}
$('search').addEventListener('input', event => {query = event.target.value.trim().toLowerCase(); render();});
$('filters').addEventListener('click', event => {
  const button = event.target.closest('[data-filter]');
  if (button) {genre = button.dataset.filter; render();}
});
$('browse').addEventListener('click', () => {savedOnly = false; render();});
$('watchlist').addEventListener('click', () => {savedOnly = true; render();});
$('reset-filters').addEventListener('click', () => {savedOnly = false; query = ''; genre = '전체'; $('search').value = ''; render();});
$('wall-view').addEventListener('click', () => {
  if (wall) {view = 'wall'; render(); setTools(false); $('tools-toggle').focus();}
  else toast('현재 기기에서는 목록으로 볼 수 있습니다');
});
$('list-view').addEventListener('click', () => {view = 'list'; render(); setTools(false); $('tools-toggle').focus();});
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  wall?.skipIntro();
  if (home) entered();
  view = 'list';
  render();
  $('film-list').querySelector('button')?.focus();
});
$('recenter').addEventListener('click', () => wall?.reset());
$('film-close').addEventListener('click', () => $('film-dialog').close());
$('film-dialog').addEventListener('close', () => {
  wall?.enable(view === 'wall' && filtered.length > 0);
  if (returnFocus?.isConnected) returnFocus.focus({preventScroll: true});
  else $('watchlist').focus();
});
$('save-film').addEventListener('click', () => {
  if (!selected) return;
  const removed = saved.delete(selected.id);
  if (!removed) saved.add(selected.id);
  let persisted = true;
  try {localStorage.setItem(STORAGE, JSON.stringify([...saved]));} catch {persisted = false;}
  saveLabel();
  render();
  toast(persisted ? (removed ? '나의 목록에서 뺐습니다' : '나의 목록에 담았습니다') : '변경했지만 페이지를 닫으면 사라질 수 있습니다');
});
for (const id of ['about', 'credits']) $(id).addEventListener('click', () => {$('about-dialog').showModal(); wall?.enable(false);});
$('about-close').addEventListener('click', () => $('about-dialog').close());
$('about-dialog').addEventListener('close', () => wall?.enable(view === 'wall' && filtered.length > 0));
for (const id of ['film-dialog', 'about-dialog']) $(id).addEventListener('click', event => {
  if (event.target === $(id)) {
    const rect = $(id).getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) $(id).close();
  }
});
document.addEventListener('keydown', event => {
  if (!home && event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName) && !document.querySelector('dialog[open]')) {
    event.preventDefault();
    setTools(true, true);
  }
  if (event.key === 'Escape' && !document.querySelector('dialog[open]') && !$('collection-panel').hidden) {
    setTools(false);
    $('tools-toggle').focus();
  }
});
window.addEventListener('storage', event => {
  if (event.key === STORAGE) {
    try {
      const data = JSON.parse(event.newValue || '[]');
      saved = new Set(Array.isArray(data) ? data : []);
      render();
      if (selected) saveLabel();
    } catch {}
  }
});
window.addEventListener('pagehide', event => {if (!event.persisted) wall?.dispose();});
window.__FILM_WALL_STATE__ = () => wall?.getState();

try {
  const response = await fetch('./films.json');
  if (!response.ok) throw Error('영화 자료를 읽을 수 없습니다');
  films = await response.json();
  try {
    wall = await createWall($('wall'), films, openFilm, entered, returned);
  } catch {
    view = 'list';
    $('wall-view').disabled = true;
    toast('현재 기기에서는 목록으로 안내합니다');
  }
  $('loading').hidden = true;
  render();
  $('explore').disabled = false;
  $('explore').firstChild.textContent = '재생 멈추기 ';
  if (wall) {
    if (new URLSearchParams(location.search).has('capture')) wall.skipIntro();
    else wall.startIntro();
  }
  if (!wall) {entered(); $('film-list').querySelector('button')?.focus();}
  if (wall?.failed.length) toast('일부 포스터를 불러오지 못했지만 영화 정보는 볼 수 있습니다');
  requestAnimationFrame(() => requestAnimationFrame(() => {window.__SCENE_READY__ = true;}));
} catch {
  $('loading').replaceChildren();
  const message = document.createElement('p');
  message.textContent = '영화 자료를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
  const retry = document.createElement('button');
  retry.textContent = '다시 시도';
  retry.addEventListener('click', () => location.reload());
  $('loading').append(message, retry);
}
