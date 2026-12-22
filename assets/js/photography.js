import { PHOTO_DATA } from './photo-data.js?v=responsive-1';
import { bindDialogInteractions, normalizeIndex, onReady } from './ui.js';

let activePhotos = [...PHOTO_DATA];
let activeIndex = 0;
let returnFocus = null;
let photoEntranceObserver = null;
let lightboxTransitionId = 0;
let isLightboxTransitioning = false;
let queuedLightboxIndex = null;
const PHOTO_GRID_SIZES = '(max-width: 480px) calc(50vw - 20px), (max-width: 760px) calc(23.5vw - 6px), (max-width: 1180px) calc(15.67vw - 7px), 128px';
const LIGHTBOX_SIZES = '(max-width: 760px) 52vw, 44vw';

const getElements = () => ({
  grid: document.querySelector('[data-photo-grid]'),
  lightbox: document.querySelector('[data-lightbox]'),
  image: document.querySelector('[data-lightbox-image]'),
  imageFallback: document.querySelector('[data-lightbox-fallback]'),
  title: document.querySelector('[data-lightbox-title]'),
  meta: document.querySelector('[data-lightbox-meta]'),
  date: document.querySelector('[data-lightbox-date]'),
  close: document.querySelector('[data-lightbox-close]'),
  previous: document.querySelector('[data-lightbox-previous]'),
  next: document.querySelector('[data-lightbox-next]'),
});

export function comparePhotosNewestFirst(a, b) {
  if (a.date && b.date) return b.date.localeCompare(a.date);
  if (a.date) return -1;
  if (b.date) return 1;
  return a.title.localeCompare(b.title, 'zh-CN');
}

export function selectPhotos(category = '全部', photos = PHOTO_DATA) {
  const selected = category === '全部'
    ? [...photos]
    : photos.filter((photo) => photo.category === category);
  return selected.sort(comparePhotosNewestFirst);
}

export function formatPhotoDate(date) {
  if (!date) return null;
  const match = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return { datetime: date, label: date };

  const [, year, month, day] = match;
  return {
    datetime: date,
    label: `${year}年${Number(month)}月${Number(day)}日`,
  };
}

function getPhotoGridColumnCount() {
  const viewportWidth = globalThis.window?.innerWidth;
  if (!Number.isFinite(viewportWidth)) return 10;
  if (viewportWidth <= 480) return 2;
  if (viewportWidth <= 760) return 4;
  if (viewportWidth <= 1180) return 6;
  return 10;
}

function preparePhotoEntrance(cards, grid, requestedColumnCount) {
  photoEntranceObserver?.disconnect?.();
  photoEntranceObserver = null;

  const columnCount = requestedColumnCount ?? getPhotoGridColumnCount();
  const reveal = (card, delay = 0) => {
    card.style.setProperty('--photo-reveal-delay', `${delay}ms`);
    card.classList.add('photo-card--entering');
    card.addEventListener('animationend', () => {
      card.classList.add('photo-card--revealed');
      card.classList.remove('photo-card--entering');
    }, { once: true });
  };

  if (!('IntersectionObserver' in globalThis.window)) {
    const rowCount = Math.ceil(cards.length / columnCount);
    const rowDelay = rowCount > 1 ? Math.min(85, 750 / (rowCount - 1)) : 0;
    cards.forEach((card, index) => reveal(card, Math.round(Math.floor(index / columnCount) * rowDelay)));
    return;
  }

  const cardIndexes = new Map(cards.map((card, index) => [card, index]));
  photoEntranceObserver = new globalThis.window.IntersectionObserver((entries, currentObserver) => {
    const visibleEntries = entries.filter((entry) => entry.isIntersecting);
    if (visibleEntries.length === 0) return;

    const visibleRows = visibleEntries.map((entry) => Math.floor(cardIndexes.get(entry.target) / columnCount));
    const firstVisibleRow = Math.min(...visibleRows);
    visibleEntries.forEach((entry) => {
      const row = Math.floor(cardIndexes.get(entry.target) / columnCount);
      reveal(entry.target, (row - firstVisibleRow) * 70);
      currentObserver.unobserve(entry.target);
    });
  }, { threshold: 0.08, rootMargin: '0px 0px 80px' });

  cards.forEach((card) => photoEntranceObserver.observe(card));
}

function connectPhotoCard(card, photo, index, photoImage) {
  const image = photoImage ?? card.querySelector?.('img');
  card.addEventListener('click', (event) => {
    event?.preventDefault?.();
    openLightbox(index, card);
  });
  image?.addEventListener('error', () => card.classList.add('is-error'), { once: true });
}

export function hydrateInitialGrid({ animate = true, columnCount } = {}) {
  const { grid } = getElements();
  if (!grid) return false;

  const cards = [...grid.children];
  const canHydrate = cards.length === PHOTO_DATA.length
    && cards.every((card, index) => card.dataset.photoId === PHOTO_DATA[index].id);
  if (!canHydrate) return false;

  activePhotos = [...PHOTO_DATA];
  cards.forEach((card, index) => connectPhotoCard(card, activePhotos[index], index));
  if (animate) preparePhotoEntrance(cards, grid, columnCount);
  return true;
}

export function renderGrid(category = '全部', { animate = false, columnCount } = {}) {
  const { grid } = getElements();
  if (!grid) return;

  activePhotos = selectPhotos(category);

  const cards = activePhotos.map((photo, index) => {
    const button = document.createElement('button');
    const image = document.createElement('img');
    const fallback = document.createElement('span');

    button.type = 'button';
    button.id = photo.id;
    button.className = 'photo-card';
    button.dataset.photoId = photo.id;
    button.setAttribute('aria-label', `查看摄影作品：${photo.title}`);
    if (!animate) button.classList.add('photo-card--revealed');

    image.src = photo.thumbnailSrc;
    if (photo.thumbnailSrcSet) {
      image.srcset = photo.thumbnailSrcSet;
      image.sizes = PHOTO_GRID_SIZES;
    }
    image.alt = photo.alt;
    image.loading = 'lazy';
    image.decoding = 'async';
    fallback.className = 'photo-fallback';
    fallback.textContent = photo.title;
    fallback.setAttribute('aria-hidden', 'true');
    button.append(image, fallback);
    connectPhotoCard(button, photo, index, image);
    return button;
  });

  grid.replaceChildren(...cards);
  if (animate) preparePhotoEntrance(cards, grid, columnCount);
}

function renderLightboxPhoto(index, elements) {
  activeIndex = normalizeIndex(index, activePhotos.length);
  const photo = activePhotos[activeIndex];

  elements.image.src = photo.fullSrc;
  if (photo.fullSrcSet) {
    elements.image.srcset = photo.fullSrcSet;
    elements.image.sizes = LIGHTBOX_SIZES;
  }
  elements.image.alt = photo.alt;
  elements.imageFallback.textContent = photo.title;
  elements.image.parentElement?.classList.remove('is-error');
  elements.title.textContent = photo.title;
  elements.meta.textContent = '';
  const confirmedDate = formatPhotoDate(photo.date);
  elements.date.replaceChildren();
  if (confirmedDate) {
    const time = document.createElement('time');
    time.dateTime = confirmedDate.datetime;
    time.textContent = `${photo.category} · ${confirmedDate.label}`;
    elements.date.append(time);
  } else {
    const status = document.createElement('span');
    status.textContent = `${photo.category} · 日期未确认`;
    elements.date.append(status);
  }
  elements.date.hidden = false;
  if (typeof globalThis.Image === 'function' && activePhotos.length > 1) {
    for (const adjacentIndex of [activeIndex - 1, activeIndex + 1]) {
      const normalizedIndex = normalizeIndex(adjacentIndex, activePhotos.length);
      const adjacent = activePhotos[normalizedIndex];
      const preload = new globalThis.Image();
      if (adjacent.fullSrcSet) {
        preload.srcset = adjacent.fullSrcSet;
        preload.sizes = LIGHTBOX_SIZES;
      }
      preload.src = adjacent.fullSrc;
    }
  }
}

function resetLightboxTransition(elements) {
  lightboxTransitionId += 1;
  isLightboxTransitioning = false;
  queuedLightboxIndex = null;
  elements.image.parentElement?.classList.remove('is-fading-out');
  elements.image.parentElement?.classList.remove('is-fading-in');
}

export function openLightbox(index, trigger = document.activeElement) {
  const elements = getElements();
  if (!elements.lightbox || activePhotos.length === 0) return;

  resetLightboxTransition(elements);
  returnFocus = trigger;
  renderLightboxPhoto(index, elements);
  if (!elements.lightbox.open) elements.lightbox.showModal();
  elements.close.focus();
}

export function closeLightbox() {
  const elements = getElements();
  const { lightbox } = elements;
  if (!lightbox?.open) return;

  resetLightboxTransition(elements);
  lightbox.close();
  if (returnFocus?.isConnected) returnFocus.focus();
  returnFocus = null;
}

export function moveLightbox(delta) {
  if (activePhotos.length === 0) return;
  const baseIndex = queuedLightboxIndex ?? activeIndex;
  const targetIndex = normalizeIndex(baseIndex + delta, activePhotos.length);
  if (isLightboxTransitioning) {
    queuedLightboxIndex = targetIndex;
    return;
  }

  const elements = getElements();
  const media = elements.image?.parentElement;
  if (!elements.lightbox?.open || !elements.image || !media) {
    openLightbox(targetIndex, returnFocus);
    return;
  }

  isLightboxTransitioning = true;
  const transitionId = ++lightboxTransitionId;
  media.classList.add('is-fading-out');
  elements.image.addEventListener('animationend', () => {
    if (transitionId !== lightboxTransitionId) return;
    media.classList.remove('is-fading-out');
    renderLightboxPhoto(targetIndex, elements);

    const startFadeIn = () => {
      if (transitionId !== lightboxTransitionId) return;
      media.classList.add('is-fading-in');
      elements.image.addEventListener('animationend', () => {
        if (transitionId !== lightboxTransitionId) return;
        media.classList.remove('is-fading-in');
        isLightboxTransitioning = false;
        const nextIndex = queuedLightboxIndex;
        queuedLightboxIndex = null;
        if (nextIndex !== null && nextIndex !== activeIndex) {
          const deltaToQueued = nextIndex - activeIndex;
          moveLightbox(deltaToQueued);
        }
      }, { once: true });
    };
    (globalThis.window?.requestAnimationFrame ?? ((callback) => callback()))(startFadeIn);
  }, { once: true });
}

export function initPhotography() {
  const elements = getElements();
  if (!elements.grid || !elements.lightbox) return;

  const requestedCategory = new URLSearchParams(globalThis.window?.location?.search ?? '').get('category');
  const validCategory = ['光影', '形式', '表面', '风光', '建筑', '陌生人', '生物'].includes(requestedCategory)
    ? requestedCategory
    : '全部';

  if (validCategory !== '全部') {
    renderGrid(validCategory, { animate: true });
  } else if (!hydrateInitialGrid({ animate: true })) {
    renderGrid('全部', { animate: true });
  }

  document.querySelectorAll('[data-category]').forEach((filter) => {
    filter.setAttribute('aria-pressed', String(filter.dataset.category === validCategory));
  });

  document.querySelectorAll('[data-category]').forEach((button) => {
    button.addEventListener('click', () => {
      const category = button.dataset.category;
      document.querySelectorAll('[data-category]').forEach((filter) => {
        filter.setAttribute('aria-pressed', String(filter === button));
      });
      renderGrid(category, { animate: true });
    });
  });

  elements.image.addEventListener('error', () => elements.image.parentElement?.classList.add('is-error'));
  bindDialogInteractions({
    dialog: elements.lightbox,
    closeButton: elements.close,
    previousButton: elements.previous,
    nextButton: elements.next,
    close: closeLightbox,
    previous: () => moveLightbox(-1),
    next: () => moveLightbox(1),
    trapKeyboardFocus: true,
  });

  if (window.location.hash) {
    const photoId = decodeURIComponent(window.location.hash.slice(1));
    document.getElementById(photoId)?.scrollIntoView({ block: 'center' });
  }
}

onReady(initPhotography);
