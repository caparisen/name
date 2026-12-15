import Framework7 from 'framework7/lite';
import Sheet from 'framework7/components/sheet';
import VirtualList from 'framework7/components/virtual-list';
import Range from 'framework7/components/range';
import Toggle from 'framework7/components/toggle';
import Panel from 'framework7/components/panel';
import Dialog from 'framework7/components/dialog';
import Toast from 'framework7/components/toast';
import SmartSelect from 'framework7/components/smart-select';
import Searchbar from 'framework7/components/searchbar';
import Popup from 'framework7/components/popup';
import type { VirtualList as VirtualListTypes } from 'framework7/components/virtual-list';
import type { Range as RangeTypes } from 'framework7/components/range';
import type { Searchbar as SearchbarTypes } from 'framework7/components/searchbar';
import type { Dialog as DialogTypes } from 'framework7/components/dialog';
import 'framework7/css';
import 'framework7/components/sheet/css';
import 'framework7/components/range/css';
import 'framework7/components/toggle/css';
import 'framework7/components/virtual-list/css';
import 'framework7/components/grid/css';
import 'framework7/components/typography/css';
import 'framework7/components/chip/css';
import 'framework7/components/panel/css';
import 'framework7/components/dialog/css';
import 'framework7/components/toast/css';
import 'framework7/components/smart-select/css';
import 'framework7/components/searchbar/css';
import 'framework7/components/popup/css';

import pool from './pool';
import presetsSource from './presets.json';

Framework7.use([
  Sheet,
  VirtualList,
  Range,
  Toggle,
  Panel,
  SmartSelect,
  Searchbar,
  Popup,
  Dialog,
  Toast,
]);

/* ---------- types ---------- */

type ElementKind = 'm' | 'f';
type NameTier = '连用' | '同句' | '邻句';
type PresetEntry = readonly [book: string, chapter: string, author: string, quote: string, tier: NameTier];
type PresetTable = Record<string, PresetEntry[]>;
type PatternKey = 'fm' | 'mf' | 'mm' | 'sg';
type PatternField = 'fireWood' | 'woodFire' | 'woodWood' | 'single';
type GroupKey = 'wood' | 'fire' | 'fem' | 'poly';
type GroupField = 'wood' | 'fire' | 'feminine' | 'polyphonic';

interface Character {
  readonly char: string;
  readonly element: ElementKind;
  readonly strokes: number;
  readonly pinyin: string;
  readonly tone: number;
  readonly polyphonic: boolean;
  readonly feminine: boolean;
}

interface NameItem {
  readonly first: Character;
  readonly second: Character | null;
  readonly pattern: number;
  readonly strokes: number;
  index: number;
  striped: boolean;
}

interface PatternFlags {
  fireWood: boolean;
  woodFire: boolean;
  woodWood: boolean;
  single: boolean;
}

interface GroupFlags {
  wood: boolean;
  fire: boolean;
  feminine: boolean;
  polyphonic: boolean;
}

interface FilterState {
  patterns: PatternFlags;
  firstTones: number[];
  secondTones: number[];
  strokeMin: number;
  strokeMax: number;
  pairMin: number;
  pairMax: number;
  favoritesOnly: boolean;
  presetTierMax: number;
  presetSortFirst: boolean;
  banned: Set<string>;
  allowed: Set<string>;
  groups: GroupFlags;
  fixedFirst: string;
  fixedSecond: string;
}

interface SliderBounds {
  strokeMin: number;
  strokeMax: number;
  pairMin: number;
  pairMax: number;
}

/* ---------- app ---------- */

const app = new Framework7({
  el: '#app',
  theme: 'ios',
  iosTranslucentBars: false,
  iosTranslucentModals: false,
  colors: { primary: '#17191c' },
  darkMode: 'auto',
});

const sheet = app.sheet.create({
  el: '#sheet',
  backdrop: true,
  closeByBackdropClick: true,
  swipeToClose: true,
});

/* ---------- dom helpers ---------- */

function requireElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

function optionalElement<T extends HTMLElement>(selector: string): T | null {
  return document.querySelector<T>(selector);
}

function eventTarget(event: Event): HTMLElement | null {
  return event.target instanceof HTMLElement ? event.target : null;
}

/* ---------- character data ---------- */

const characters: Character[] = pool.map((row) => ({
  char: row[0],
  element: row[1],
  strokes: row[2],
  pinyin: row[3],
  tone: row[4],
  polyphonic: row[5] === 1,
  feminine: row[6] === 1,
}));

const charactersByChar: Record<string, Character> = Object.fromEntries(
  characters.map((character) => [character.char, character]),
);

function boundsOf(values: number[]): [number, number] {
  return [Math.min(...values), Math.max(...values)];
}

function pairStrokes(): number[] {
  const wood = characters.filter((character) => character.element === 'm');
  const fire = characters.filter((character) => character.element === 'f');
  const sums: number[] = [];
  fire.forEach((first) => wood.forEach((second) => sums.push(first.strokes + second.strokes)));
  wood.forEach((first) => wood.forEach((second) => {
    if (first !== second) sums.push(first.strokes + second.strokes);
  }));
  return sums;
}

const [strokeMinBound, strokeMaxBound] = boundsOf(characters.map((character) => character.strokes));
const [pairMinBound, pairMaxBound] = boundsOf(pairStrokes());

const sliderBounds: SliderBounds = {
  strokeMin: strokeMinBound,
  strokeMax: strokeMaxBound,
  pairMin: pairMinBound,
  pairMax: pairMaxBound,
};

/* ---------- presets ---------- */

const presets = presetsSource as unknown as PresetTable;

const tierRank: Record<NameTier, number> = { 连用: 0, 同句: 1, 邻句: 2 };

const bookDisplayOrder: string[] = [
  '诗经', '楚辞', '周易', '尚書', '禮記', '春秋左傳', '周禮', '儀禮', '孝經', '春秋穀梁傳',
  '論語', '孟子', '大學', '中庸', '道德經', '莊子', '荀子', '韓非子', '淮南子', '列子',
  '墨子', '管子', '吕氏春秋', '商君書', '晏子春秋', '孫子', '吳子', '六韜', '慎子', '公孫龍子', '春秋繁露', '近思錄', '傳習錄', '維摩詰經', '古詩源', '西廂記', '牡丹亭', '長生殿', '桃花扇', '全唐五代詞', '詞綜', '全金元詞', '元曲選', '先秦漢魏晉南北朝詩', '朱子語類', '夢溪筆談', '困學紀聞', '日知錄', '昭明文選', '樂府詩集', '玉臺新詠',
  '世說新語', '文心雕龍', '史記', '漢書', '顏氏家訓', '金剛經', '六祖壇經', '花間集',
  '南唐二主詞', '古文觀止', '唐詩三百首', '紅樓夢', '三國演義', '水滸傳', '西遊記',
  '千家詩', '聲律啟蒙', '宋詞三百首', '全唐詩', '全宋詞', '元曲', '納蘭詞', '曹操詩',
  '幽夢影', '千字文', '百家姓', '三字經', '弟子規', '朱子家訓', '增廣賢文', '幼學瓊林',
  '文字蒙求',
];

function renderBookNote(): void {
  const present = new Set<string>();
  Object.values(presets).forEach((entries) => entries.forEach((entry) => present.add(entry[0])));
  const ordered = bookDisplayOrder.filter((book) => present.has(book));
  present.forEach((book) => {
    if (!bookDisplayOrder.includes(book)) ordered.push(book);
  });
  const note = optionalElement<HTMLElement>('#src-note');
  if (note) note.textContent = ordered.join('、');
}

/* ---------- favorites ---------- */

const favoritesStorageKey = 'huangname.fav.v1';
const favoriteNames = new Set<string>();

try {
  const stored: unknown = JSON.parse(localStorage.getItem(favoritesStorageKey) ?? '[]');
  if (Array.isArray(stored)) {
    stored.forEach((name) => {
      if (typeof name === 'string') favoriteNames.add(name);
    });
  }
} catch {
  /* ignore broken storage */
}

function updateFavoriteBadge(): void {
  const badge = optionalElement<HTMLElement>('#fav-count');
  if (!badge) return;
  badge.textContent = String(favoriteNames.size);
  badge.hidden = favoriteNames.size === 0;
  sizeNavbar();
}

function persistFavorites(): void {
  try {
    localStorage.setItem(favoritesStorageKey, JSON.stringify(Array.from(favoriteNames)));
  } catch {
    /* ignore quota errors */
  }
  updateFavoriteBadge();
}

function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function encodeFavorites(): string {
  return encodeBase64Url(Array.from(favoriteNames).join(','));
}

function decodeFavorites(value: string): string[] {
  return decodeBase64Url(value)
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
}

function addFavoriteNames(names: string[]): number {
  let added = 0;
  names.forEach((name) => {
    if (/^[\u4e00-\u9fa5]{1,2}$/.test(name) && !favoriteNames.has(name)) {
      favoriteNames.add(name);
      added += 1;
    }
  });
  if (added > 0) persistFavorites();
  return added;
}

function showToast(text: string): void {
  app.toast.create({ text, closeTimeout: 1500, position: 'center' }).open();
}

function buildShareLink(): string {
  return `${location.origin}${location.pathname}#f=${encodeFavorites()}`;
}

function copyToClipboard(text: string, successMessage: string): void {
  const clipboard = navigator.clipboard;
  if (clipboard) {
    clipboard.writeText(text).then(
      () => showToast(successMessage),
      () => app.dialog.alert(text, '复制失败，请手动复制'),
    );
    return;
  }
  app.dialog.alert(text, '复制失败，请手动复制');
}

function importFavoritesFromHash(): void {
  const match = /^#f=(.+)$/.exec(location.hash);
  if (!match) return;
  let names: string[] = [];
  try {
    names = decodeFavorites(match[1]);
  } catch {
    names = [];
  }
  history.replaceState(null, '', location.pathname + location.search);
  if (names.length === 0) return;
  const added = addFavoriteNames(names);
  window.setTimeout(() => {
    renderFavoriteList();
    app.panel.open('#fav-panel');
    showToast(added > 0 ? `已导入 ${added} 个收藏` : '收藏已在列表中');
  }, 400);
}

/* ---------- filter state ---------- */

function createInitialState(): FilterState {
  return {
    patterns: { fireWood: true, woodFire: true, woodWood: true, single: true },
    firstTones: [],
    secondTones: [],
    strokeMin: sliderBounds.strokeMin,
    strokeMax: sliderBounds.strokeMax,
    pairMin: sliderBounds.pairMin,
    pairMax: sliderBounds.pairMax,
    favoritesOnly: false,
    presetTierMax: -1,
    presetSortFirst: false,
    banned: new Set<string>(),
    allowed: new Set<string>(),
    groups: { wood: false, fire: false, feminine: false, polyphonic: false },
    fixedFirst: '',
    fixedSecond: '',
  };
}

let filters: FilterState = createInitialState();

/* ---------- query string ---------- */

const queryStorageKey = 'huangname.query.v1';

function patternMask(): number {
  return (
    (filters.patterns.fireWood ? 1 : 0) |
    (filters.patterns.woodFire ? 2 : 0) |
    (filters.patterns.woodWood ? 4 : 0) |
    (filters.patterns.single ? 8 : 0)
  );
}

function buildQueryString(): string {
  const parts: string[] = [];
  if (patternMask() !== 15) parts.push(`p=${patternMask()}`);
  if (filters.firstTones.length > 0 || filters.secondTones.length > 0) {
    parts.push(`t=${filters.firstTones.join('')},${filters.secondTones.join('')}`);
  }
  if (filters.strokeMin !== sliderBounds.strokeMin || filters.strokeMax !== sliderBounds.strokeMax) {
    parts.push(`s=${filters.strokeMin}-${filters.strokeMax}`);
  }
  if (filters.pairMin !== sliderBounds.pairMin || filters.pairMax !== sliderBounds.pairMax) {
    parts.push(`c=${filters.pairMin}-${filters.pairMax}`);
  }
  if (filters.banned.size > 0) parts.push(`b=${Array.from(filters.banned).join('')}`);
  if (filters.presetTierMax >= 0) parts.push(`pt=${filters.presetTierMax}`);
  if (filters.presetSortFirst) parts.push('so=1');
  const groupMask =
    (filters.groups.wood ? 1 : 0) |
    (filters.groups.fire ? 2 : 0) |
    (filters.groups.feminine ? 4 : 0) |
    (filters.groups.polyphonic ? 8 : 0);
  if (groupMask > 0) parts.push(`g=${groupMask}`);
  if (filters.allowed.size > 0) parts.push(`a=${Array.from(filters.allowed).join('')}`);
  if (filters.fixedFirst) parts.push(`f1=${encodeURIComponent(filters.fixedFirst)}`);
  if (filters.fixedSecond) parts.push(`f2=${encodeURIComponent(filters.fixedSecond)}`);
  return parts.join('&');
}

function syncUrl(): void {
  const query = buildQueryString();
  try {
    history.replaceState(null, '', location.pathname + (query ? `?${query}` : ''));
    localStorage.setItem(queryStorageKey, query);
  } catch {
    /* ignore history failures */
  }
}

function parseToneList(value: string): number[] {
  const tones: number[] = [];
  for (const character of value) {
    const tone = Number.parseInt(character, 10);
    if (tone >= 1 && tone <= 4 && !tones.includes(tone)) tones.push(tone);
  }
  return tones.sort((left, right) => left - right);
}

function readBoundPair(value: string | null, low: number, high: number): [number, number] {
  const parts = String(value ?? '').split('-');
  let first = Number.parseInt(parts[0], 10);
  let second = Number.parseInt(parts[1], 10);
  if (Number.isNaN(first)) first = low;
  if (Number.isNaN(second)) second = high;
  first = Math.max(low, Math.min(high, first));
  second = Math.max(low, Math.min(high, second));
  return first > second ? [second, first] : [first, second];
}

function readQueryString(): void {
  let query = location.search.slice(1);
  if (query) {
    try {
      localStorage.setItem(queryStorageKey, query);
    } catch {
      /* ignore storage failures */
    }
  } else {
    try {
      query = localStorage.getItem(queryStorageKey) ?? '';
    } catch {
      query = '';
    }
  }
  const params = new URLSearchParams(query);

  const patternValue = params.get('p');
  if (patternValue !== null) {
    const mask = Number.parseInt(patternValue, 10);
    if (!Number.isNaN(mask) && mask >= 0 && mask <= 15) {
      filters.patterns.fireWood = (mask & 1) !== 0;
      filters.patterns.woodFire = (mask & 2) !== 0;
      filters.patterns.woodWood = (mask & 4) !== 0;
      filters.patterns.single = (mask & 8) !== 0;
    }
  }

  const toneValue = params.get('t');
  if (toneValue !== null) {
    const [first, second] = toneValue.split(',');
    filters.firstTones = parseToneList(first ?? '');
    filters.secondTones = parseToneList(second ?? '');
  }

  const strokeValue = params.get('s');
  if (strokeValue !== null) {
    const [low, high] = readBoundPair(strokeValue, sliderBounds.strokeMin, sliderBounds.strokeMax);
    filters.strokeMin = low;
    filters.strokeMax = high;
  }

  const pairValue = params.get('c');
  if (pairValue !== null) {
    const [low, high] = readBoundPair(pairValue, sliderBounds.pairMin, sliderBounds.pairMax);
    filters.pairMin = low;
    filters.pairMax = high;
  }

  const bannedValue = params.get('b');
  if (bannedValue !== null) {
    for (const character of bannedValue) {
      if (charactersByChar[character]) filters.banned.add(character);
    }
  }

  const groupValue = params.get('g');
  if (groupValue !== null) {
    const mask = Number.parseInt(groupValue, 10);
    if (!Number.isNaN(mask)) {
      filters.groups.wood = (mask & 1) !== 0;
      filters.groups.fire = (mask & 2) !== 0;
      filters.groups.feminine = (mask & 4) !== 0;
      filters.groups.polyphonic = (mask & 8) !== 0;
    }
  }

  const allowedValue = params.get('a');
  if (allowedValue !== null) {
    for (const character of allowedValue) {
      if (charactersByChar[character]) filters.allowed.add(character);
    }
  }

  const tierValue = params.get('pt');
  if (tierValue !== null) {
    const tier = Number.parseInt(tierValue, 10);
    if (tier >= 0 && tier <= 2) filters.presetTierMax = tier;
  }

  if (params.get('so') === '1') filters.presetSortFirst = true;

  const firstFixed = params.get('f1');
  if (firstFixed !== null && charactersByChar[firstFixed]) filters.fixedFirst = firstFixed;

  const secondFixed = params.get('f2');
  if (secondFixed !== null && charactersByChar[secondFixed]) filters.fixedSecond = secondFixed;
}

/* ---------- search ---------- */

let searchQuery = '';

function matchesSearch(first: Character, second: Character | null): boolean {
  if (!searchQuery) return true;
  const fullName = `黄${first.char}${second ? second.char : ''}`;
  if (fullName.includes(searchQuery)) return true;
  const pinyin = `${first.pinyin}${second ? ` ${second.pinyin}` : ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return pinyin.toLowerCase().includes(searchQuery.toLowerCase());
}

/* ---------- compute ---------- */

function isCharacterBlocked(character: Character): boolean {
  if (filters.allowed.has(character.char)) return false;
  if (filters.banned.has(character.char)) return true;
  if (filters.groups.wood && character.element === 'm') return true;
  if (filters.groups.fire && character.element === 'f') return true;
  if (filters.groups.feminine && character.feminine) return true;
  if (filters.groups.polyphonic && character.polyphonic) return true;
  return false;
}

function filterByTones(list: Character[], tones: number[]): Character[] {
  if (tones.length === 0) return list;
  return list.filter((character) => tones.includes(character.tone));
}

function pinCharacter(list: Character[], char: string, element: ElementKind): Character[] {
  if (!char) return list;
  const pinned = charactersByChar[char];
  return pinned && pinned.element === element ? [pinned] : [];
}

function buildNameItems(): NameItem[] {
  const wood = characters.filter(
    (character) =>
      !isCharacterBlocked(character) &&
      character.strokes >= filters.strokeMin &&
      character.strokes <= filters.strokeMax &&
      character.element === 'm',
  );
  const fire = characters.filter(
    (character) =>
      !isCharacterBlocked(character) &&
      character.strokes >= filters.strokeMin &&
      character.strokes <= filters.strokeMax &&
      character.element === 'f',
  );

  const woodFirst = pinCharacter(filterByTones(wood, filters.firstTones), filters.fixedFirst, 'm');
  const woodSecond = pinCharacter(filterByTones(wood, filters.secondTones), filters.fixedSecond, 'm');
  const fireFirst = pinCharacter(filterByTones(fire, filters.firstTones), filters.fixedFirst, 'f');
  const fireSecond = pinCharacter(filterByTones(fire, filters.secondTones), filters.fixedSecond, 'f');

  function keepPair(first: Character, second: Character | null): boolean {
    if (!matchesSearch(first, second)) return false;
    const total = first.strokes + (second ? second.strokes : 0);
    if (second && (total < filters.pairMin || total > filters.pairMax)) return false;
    const name = first.char + (second ? second.char : '');
    if (filters.favoritesOnly && !favoriteNames.has(name)) return false;
    if (filters.presetTierMax >= 0) {
      const entries = presets[name];
      if (!entries || tierRank[entries[0][4]] > filters.presetTierMax) return false;
    }
    return true;
  }

  const items: NameItem[] = [];

  if (filters.patterns.fireWood) {
    fireFirst.forEach((first) => {
      woodSecond.forEach((second) => {
        if (keepPair(first, second)) {
          items.push({ first, second, pattern: 0, strokes: first.strokes + second.strokes, striped: false, index: 0 });
        }
      });
    });
  }

  if (filters.patterns.woodFire) {
    woodFirst.forEach((first) => {
      fireSecond.forEach((second) => {
        if (keepPair(first, second)) {
          items.push({ first, second, pattern: 1, strokes: first.strokes + second.strokes, striped: false, index: 0 });
        }
      });
    });
  }

  if (filters.patterns.woodWood) {
    woodFirst.forEach((first) => {
      woodSecond.forEach((second) => {
        if (first !== second && keepPair(first, second)) {
          items.push({ first, second, pattern: 2, strokes: first.strokes + second.strokes, striped: false, index: 0 });
        }
      });
    });
  }

  if (filters.patterns.single) {
    woodFirst.forEach((first) => {
      if (keepPair(first, null)) {
        items.push({ first, second: null, pattern: 3, strokes: first.strokes, striped: false, index: 0 });
      }
    });
  }

  function presetRank(item: NameItem): number {
    const entries = presets[nameOf(item)];
    return entries ? tierRank[entries[0][4]] : 9;
  }

  if (filters.presetSortFirst) {
    items.sort((left, right) => {
      const rankDelta = presetRank(left) - presetRank(right);
      if (rankDelta !== 0) return rankDelta;
      if (left.pattern !== right.pattern) return left.pattern - right.pattern;
      return left.strokes - right.strokes;
    });
  } else {
    items.sort((left, right) => {
      if (left.pattern !== right.pattern) return left.pattern - right.pattern;
      return left.strokes - right.strokes;
    });
  }

  items.forEach((item, index) => {
    item.striped = index % 2 === 1;
    item.index = index;
  });

  return items;
}

function nameOf(item: NameItem): string {
  return item.first.char + (item.second ? item.second.char : '');
}

/* ---------- row rendering ---------- */

function renderElementChips(first: ElementKind, second: Character | null): string {
  let label = first === 'm' ? '木' : '火';
  if (second) label += second.element === 'm' ? '木' : '火';
  return `<span class="chip"><span class="chip-label">${label}</span></span>`;
}

function highlightQuote(text: string, first: string, second: string): string {
  let output = '';
  for (const character of text) {
    output += character === first || character === second ? `<b>${character}</b>` : character;
  }
  return output;
}

function citationSource(entry: PresetEntry): string {
  let tail = `《${entry[0]}》${entry[1] || ''}`;
  if (entry[2]) tail += ` ${entry[2]}`;
  return tail;
}


function renderNameRow(item: NameItem): string {
  const first = item.first;
  const second = item.second;
  const name = nameOf(item);
  const favorite = favoriteNames.has(name);
  const entries = presets[name] ?? [];

  const citations = entries
    .map(
      (entry) =>
        `<div class="item-text">${highlightQuote(entry[3], first.char, second ? second.char : '')} -- ${citationSource(entry)}</div>`,
    )
    .join('');

  const starColor = favorite ? '#e0a13c' : '#c9ced6';
  const star = favorite ? '★' : '☆';

  return (
    `<li${item.striped ? ' class="row-alt"' : ''} data-virtual-list-index="${item.index}"><div class="item-content"><div class="item-inner">` +
    '<div class="item-title-row">' +
    `<div class="item-title"><span class="chip chip-outline"><span class="chip-label">${item.index + 1}</span></span><span>黄${name}</span></div>` +
    `<a class="link starbtn" data-n="${name}" style="margin-left:auto;color:${starColor}">${star}</a>` +
    '</div>' +
    `<div class="item-subtitle"><span>${first.pinyin}${second ? ` ${second.pinyin}` : ''}</span>` +
    `${renderElementChips(first.element, second)}` +
    `<span class="chip chip-stroke"><span class="chip-label">${item.strokes} 画</span></span></div>` +
    citations +
    '</div></div></li>'
  );
}

/* ---------- list ---------- */

const nameListElement = requireElement<HTMLElement>('#vl');
const totalCountElement = requireElement<HTMLElement>('#total');
const emptyStateElement = requireElement<HTMLElement>('#empty');
const endLineElement = requireElement<HTMLElement>('#list-end');
const pageContentElement = requireElement<HTMLElement>('#content');

interface SizableVirtualList extends VirtualListTypes.VirtualList {
  setListSize(autoHeightRerender?: boolean): void;
  heights?: number[];
  heightsCalculated?: number[];
}

let virtualList: SizableVirtualList | null = null;

function sizeNavbar(): void {
  try {
    const navbarElement = document.getElementById('navbar');
    if (navbarElement) app.navbar.size(navbarElement);
  } catch {
    /* navbar may not be mounted yet */
  }
}

function applyFilters(resetScroll = false, skipUrl = false): void {
  const items = buildNameItems();
  if (virtualList) {
    virtualList.replaceAllItems(items);
  }
  totalCountElement.textContent = `（${items.length.toLocaleString('en-US')}）`;
  sizeNavbar();
  emptyStateElement.hidden = items.length > 0;
  nameListElement.style.display = items.length > 0 ? '' : 'none';
  endLineElement.style.display = items.length > 0 ? '' : 'none';
  if (resetScroll) {
    pageContentElement.scrollTop = 0;
    pageContentElement.scrollTo(0, 0);
  }
  if (!skipUrl) syncUrl();
}

/* ---------- ranges ---------- */

const strokeRangeValueElement = requireElement<HTMLElement>('#sv');
const pairRangeValueElement = requireElement<HTMLElement>('#tv');

let strokeRange: RangeTypes.Range | null = null;
let pairRange: RangeTypes.Range | null = null;

function showRangeValues(): void {
  strokeRangeValueElement.textContent = `${filters.strokeMin}–${filters.strokeMax}`;
  pairRangeValueElement.textContent = `${filters.pairMin}–${filters.pairMax}`;
}

function initializeRanges(): void {
  if (strokeRange) return;
  strokeRange = app.range.create({
    el: '#s-range',
    min: sliderBounds.strokeMin,
    max: sliderBounds.strokeMax,
    step: 1,
    dual: true,
    value: [filters.strokeMin, filters.strokeMax],
    on: {
      change(range: RangeTypes.Range) {
        const [low, high] = range.value as number[];
        filters.strokeMin = low;
        filters.strokeMax = high;
        showRangeValues();
        applyFilters(true);
      },
    },
  });
  pairRange = app.range.create({
    el: '#t-range',
    min: sliderBounds.pairMin,
    max: sliderBounds.pairMax,
    step: 1,
    dual: true,
    value: [filters.pairMin, filters.pairMax],
    on: {
      change(range: RangeTypes.Range) {
        const [low, high] = range.value as number[];
        filters.pairMin = low;
        filters.pairMax = high;
        showRangeValues();
        applyFilters(true);
      },
    },
  });
}

/* ---------- segmented controls ---------- */

const patternFields: Record<PatternKey, PatternField> = {
  fm: 'fireWood',
  mf: 'woodFire',
  mm: 'woodWood',
  sg: 'single',
};

const groupFields: Record<GroupKey, GroupField> = {
  wood: 'wood',
  fire: 'fire',
  fem: 'feminine',
  poly: 'polyphonic',
};

function toggleTone(list: number[], value: number): void {
  const index = list.indexOf(value);
  if (index >= 0) {
    list.splice(index, 1);
  } else {
    list.push(value);
  }
  list.sort((left, right) => left - right);
}

function paintSegmentedControls(): void {
  document.querySelectorAll<HTMLElement>('.segmented').forEach((segmented) => {
    const segmentedKey = segmented.dataset.k ?? null;
    segmented.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
      const buttonKey = button.dataset.k;
      const rawValue = button.dataset.v ?? '';
      const value = Number.parseInt(rawValue, 10);
      let active = false;
      if (buttonKey) {
        const field = patternFields[buttonKey as PatternKey];
        active = field ? filters.patterns[field] : false;
      } else if (segmentedKey === 'pt') {
        active = value === filters.presetTierMax;
      } else if (segmentedKey === 'so') {
        active = Number(value === 1 ? 1 : 0) === (filters.presetSortFirst ? 1 : 0);
      } else if (segmentedKey === 't1') {
        active = value === 0 ? filters.firstTones.length === 0 : filters.firstTones.includes(value);
      } else if (segmentedKey === 't2') {
        active = value === 0 ? filters.secondTones.length === 0 : filters.secondTones.includes(value);
      }
      button.classList.toggle('button-active', active);
    });
  });
}

/* ---------- candidate groups ---------- */

interface CandidateGroup {
  readonly key: GroupKey;
  readonly matches: (character: Character) => boolean;
}

const candidateGroups: CandidateGroup[] = [
  { key: 'wood', matches: (character) => character.element === 'm' },
  { key: 'fire', matches: (character) => character.element === 'f' },
  { key: 'fem', matches: (character) => character.feminine },
  { key: 'poly', matches: (character) => character.polyphonic },
];

function renderCandidateGroups(): void {
  candidateGroups.forEach((group) => {
    const container = optionalElement<HTMLElement>(`[data-grid="${group.key}"]`);
    if (!container) return;
    container.innerHTML = characters
      .filter((character) => group.matches(character))
      .map(
        (character) =>
          `<button class="button button-small ${isCharacterBlocked(character) ? 'button-fill' : 'button-outline'}" data-c="${character.char}">${character.char}</button>`,
      )
      .join('');
  });
  document.querySelectorAll<HTMLInputElement>('[data-g]').forEach((toggle) => {
    const key = toggle.dataset.g as GroupKey | undefined;
    if (key) toggle.checked = filters.groups[groupFields[key]];
  });
}

/* ---------- fixed character selects ---------- */

function fillFixedCharacterSelects(): void {
  ['fix1', 'fix2'].forEach((id) => {
    const select = optionalElement<HTMLSelectElement>(`#${id}`);
    if (!select) return;
    let markup = '<option value="">不限</option>';
    (['m', 'f'] as ElementKind[]).forEach((element) => {
      markup += `<optgroup label="${element === 'm' ? '属木' : '属火'}">`;
      characters
        .filter((character) => character.element === element)
        .forEach((character) => {
          markup += `<option value="${character.char}">${character.char} ${character.pinyin}</option>`;
        });
      markup += '</optgroup>';
    });
    select.innerHTML = markup;
  });
}

function updateFixedCharacterLabels(): void {
  ['fix1', 'fix2'].forEach((id) => {
    const select = optionalElement<HTMLSelectElement>(`#${id}`);
    const label = optionalElement<HTMLElement>(`#${id}-text`);
    if (!select || !label) return;
    const option = select.options[select.selectedIndex];
    label.textContent = option ? option.textContent.replace(/\s+/g, ' ').trim() : '不限';
  });
}

/* ---------- sync controls ---------- */

function syncControlsWithFilters(): void {
  paintSegmentedControls();
  requireElement<HTMLInputElement>('#onlyfav').checked = filters.favoritesOnly;
  requireElement<HTMLSelectElement>('#fix1').value = filters.fixedFirst;
  requireElement<HTMLSelectElement>('#fix2').value = filters.fixedSecond;
  updateFixedCharacterLabels();
  showRangeValues();
  if (strokeRange && pairRange) {
    strokeRange.setValue([filters.strokeMin, filters.strokeMax]);
    pairRange.setValue([filters.pairMin, filters.pairMax]);
  }
  renderCandidateGroups();
}

/* ---------- favorites list ---------- */

const favoriteListElement = requireElement<HTMLElement>('#fav-list ul');
const favoriteEmptyElement = requireElement<HTMLElement>('#fav-empty');
const favoriteEndLineElement = requireElement<HTMLElement>('#list-end-fav');

function favoriteToNameItem(name: string, index: number): NameItem | null {
  const first = charactersByChar[name.charAt(0)];
  if (!first) return null;
  const second = name.length > 1 ? (charactersByChar[name.charAt(1)] ?? null) : null;
  return {
    first,
    second,
    pattern: 0,
    strokes: first.strokes + (second ? second.strokes : 0),
    striped: false,
    index
  };
}

function renderFavoriteList(): void {
  const names = Array.from(favoriteNames);
  favoriteListElement.innerHTML = names
    .map((name, index) => {
      const item = favoriteToNameItem(name, index);
      if (!item) return '';
      item.striped = index % 2 === 1;
      return renderNameRow(item);
    })
    .join('');
  favoriteEmptyElement.hidden = names.length > 0;
  favoriteEndLineElement.style.display = names.length > 0 ? '' : 'none';
  updateFavoriteBadge();
}

/* ---------- boot ---------- */

readQueryString();
const initialItems = buildNameItems();
virtualList = app.virtualList.create({
  el: '#vl',
  items: initialItems,
  height: 'auto',
  renderItem: (item: NameItem) => renderNameRow(item),
}) as SizableVirtualList;
totalCountElement.textContent = `（${initialItems.length.toLocaleString('en-US')}）`;
sizeNavbar();
updateFavoriteBadge();
renderBookNote();
importFavoritesFromHash();

function relayoutList(): void {
  sizeNavbar();
  if (!virtualList) return;
  virtualList.update();
}

window.addEventListener('load', relayoutList);
window.addEventListener('resize', relayoutList);
window.addEventListener('orientationchange', () => window.setTimeout(relayoutList, 200));
document.fonts.ready.then(relayoutList);

emptyStateElement.hidden = initialItems.length > 0;
nameListElement.style.display = initialItems.length > 0 ? '' : 'none';
endLineElement.style.display = initialItems.length > 0 ? '' : 'none';

/* ---------- searchbar ---------- */

app.searchbar.create({
  el: '#search',
  customSearch: true,
  disableButton: false,
  on: {
    search(_searchbar: SearchbarTypes.Searchbar, query: string) {
      searchQuery = (query ?? '').trim();
      applyFilters(true);
    },
    clear() {
      searchQuery = '';
      applyFilters(true);
    },
  },
});

/* ---------- events ---------- */

const filterSheetElement = requireElement<HTMLElement>('#sheet');

filterSheetElement.addEventListener('click', (event) => {
  const target = eventTarget(event);
  if (!target) return;

  const segmentButton = target.closest<HTMLButtonElement>('.segmented .button');
  if (segmentButton) {
    const buttonKey = segmentButton.dataset.k;
    if (buttonKey) {
      const field = patternFields[buttonKey as PatternKey];
      if (field) filters.patterns[field] = !filters.patterns[field];
    } else {
      const segmentedKey = segmentButton.closest<HTMLElement>('.segmented')?.dataset.k ?? '';
      const value = Number.parseInt(segmentButton.dataset.v ?? '0', 10);
      if (segmentedKey === 'pt') filters.presetTierMax = value;
      else if (segmentedKey === 'so') filters.presetSortFirst = value === 1;
      else if (segmentedKey === 't1') {
        if (value === 0) filters.firstTones = [];
        else toggleTone(filters.firstTones, value);
      } else if (segmentedKey === 't2') {
        if (value === 0) filters.secondTones = [];
        else toggleTone(filters.secondTones, value);
      }
    }
    paintSegmentedControls();
    applyFilters(true);
    return;
  }

  const gridButton = target.closest<HTMLButtonElement>('[data-grid] .button');
  if (gridButton) {
    const char = gridButton.dataset.c;
    const character = char ? charactersByChar[char] : undefined;
    if (!char || !character) return;
    if (isCharacterBlocked(character)) {
      filters.allowed.add(char);
      filters.banned.delete(char);
    } else {
      filters.banned.add(char);
      filters.allowed.delete(char);
    }
    renderCandidateGroups();
    applyFilters(true);
  }
});

requireElement<HTMLInputElement>('#onlyfav').addEventListener('change', (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement) filters.favoritesOnly = target.checked;
  applyFilters(true, true);
});

nameListElement.addEventListener('click', (event) => {
  const target = eventTarget(event);
  const star = target?.closest<HTMLElement>('.starbtn');
  if (!star) return;
  const name = star.dataset.n;
  if (!name) return;
  if (favoriteNames.has(name)) {
    favoriteNames.delete(name);
    star.textContent = '☆';
    star.style.color = '#c9ced6';
  } else {
    favoriteNames.add(name);
    star.textContent = '★';
    star.style.color = '#e0a13c';
  }
  persistFavorites();
  if (filters.favoritesOnly) applyFilters(false, true);
});

document.querySelectorAll<HTMLInputElement>('[data-g]').forEach((toggle) => {
  toggle.addEventListener('change', () => {
    const key = toggle.dataset.g as GroupKey | undefined;
    if (!key) return;
    filters.groups[groupFields[key]] = toggle.checked;
    renderCandidateGroups();
    applyFilters(true);
  });
});

requireElement<HTMLButtonElement>('#btn-clearban').addEventListener('click', () => {
  filters.banned.clear();
  filters.allowed.clear();
  filters.groups.wood = false;
  filters.groups.fire = false;
  filters.groups.feminine = false;
  filters.groups.polyphonic = false;
  renderCandidateGroups();
  applyFilters(true);
});

requireElement<HTMLButtonElement>('#btn-reset').addEventListener('click', () => {
  filters = createInitialState();
  syncControlsWithFilters();
  applyFilters(true);
});

requireElement<HTMLElement>('#open-filter').addEventListener('click', () => {
  sheet.open();
});

requireElement<HTMLElement>('#btn-done').addEventListener('click', () => {
  sheet.close();
});

sheet.on('opened', initializeRanges);

requireElement<HTMLElement>('#navbar').addEventListener('click', (event) => {
  const target = eventTarget(event);
  if (target?.closest('.link')) return;
  pageContentElement.scrollTop = 0;
  pageContentElement.scrollTo(0, 0);
});

requireElement<HTMLElement>('#open-fav').addEventListener('click', () => {
  app.panel.open('#fav-panel');
  requestAnimationFrame(renderFavoriteList);
});

requireElement<HTMLButtonElement>('#fav-share').addEventListener('click', () => {
  if (favoriteNames.size === 0) {
    showToast('还没有收藏');
    return;
  }
  copyToClipboard(buildShareLink(), '链接已复制');
});

requireElement<HTMLButtonElement>('#fav-export').addEventListener('click', () => {
  if (favoriteNames.size === 0) {
    showToast('还没有收藏');
    return;
  }
  copyToClipboard(Array.from(favoriteNames).join('\n'), '清单已复制');
});

requireElement<HTMLButtonElement>('#fav-import').addEventListener('click', () => {
  const dialog = app.dialog.create({
    title: '导入收藏',
    content:
      '<div class="dialog-input-field input"><textarea class="dialog-textarea" rows="5" placeholder="粘贴分享链接，或每行一个名字"></textarea></div>',
    buttons: [
      { text: '取消' },
      {
        text: '导入',
        strong: true,
        onClick(instance: DialogTypes.Dialog) {
          const raw = String(instance.$el.find('.dialog-textarea').val() ?? '').trim();
          if (!raw) return;
          let names: string[] = [];
          const match = /#f=(.+)$/.exec(raw);
          if (match) {
            try {
              names = decodeFavorites(match[1]);
            } catch {
              names = [];
            }
          } else {
            names = raw.split(/[\s,，、]+/).filter((name) => name.length > 0);
          }
          const added = addFavoriteNames(names);
          renderFavoriteList();
          applyFilters(true);
          showToast(added > 0 ? `已导入 ${added} 个` : '没有新的收藏');
        },
      },
    ],
  });
  dialog.open();
});

favoriteListElement.addEventListener('click', (event) => {
  const target = eventTarget(event);
  const star = target?.closest<HTMLElement>('.starbtn');
  if (!star) return;
  const name = star.dataset.n;
  if (!name) return;
  favoriteNames.delete(name);
  persistFavorites();
  renderFavoriteList();
  applyFilters(false, true);
});

requireElement<HTMLSelectElement>('#fix1').addEventListener('change', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement)) return;
  filters.fixedFirst = target.value;
  updateFixedCharacterLabels();
  applyFilters(true);
});

requireElement<HTMLSelectElement>('#fix2').addEventListener('change', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement)) return;
  filters.fixedSecond = target.value;
  updateFixedCharacterLabels();
  applyFilters(true);
});

fillFixedCharacterSelects();
syncControlsWithFilters();

/* ---------- smart select: move searchbar to a bottom toolbar ---------- */

function relocateSmartSelectSearchbar(): void {
  const popup = document.querySelector<HTMLElement>('.smart-select-popup');
  if (!popup) return;
  const form = popup.querySelector<HTMLElement>('.navbar .subnavbar .searchbar');
  if (!form) return;
  const page = popup.querySelector<HTMLElement>('.smart-select-page');
  if (!page) return;
  form.remove();
  popup.querySelector('.navbar .subnavbar')?.remove();
  page.classList.remove('page-with-subnavbar');

  let toolbar = page.querySelector<HTMLElement>('.smart-select-search-toolbar');
  if (!toolbar) {
    toolbar = document.createElement('div');
    toolbar.className = 'toolbar toolbar-bottom smart-select-search-toolbar';
    const inner = document.createElement('div');
    inner.className = 'toolbar-inner';
    toolbar.appendChild(inner);
    page.appendChild(toolbar);
  }
  const inner = toolbar.querySelector<HTMLElement>('.toolbar-inner');
  if (inner) inner.appendChild(form);
}

document
  .querySelectorAll<HTMLElement>('.item-link.smart-select')
  .forEach((element) => element.addEventListener('smartselect:open', relocateSmartSelectSearchbar));