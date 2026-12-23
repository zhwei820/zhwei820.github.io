import { type ActionId, type ToolId } from './tools'

const INK = '#211d3c'

const svg = (body: string) =>
  `<svg viewBox="0 0 48 48" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`

const petals = Array.from({ length: 8 }, (_, i) =>
  `<ellipse cx="24" cy="10.5" rx="3" ry="5" fill="#fdf8ee" transform="rotate(${i * 45} 24 17)"/>`).join('')

const rays = Array.from({ length: 8 }, (_, i) =>
  `<path d="M24 8V4.5" stroke="#f6cf5e" stroke-width="2.6" transform="rotate(${i * 45} 24 24)"/>`).join('')

export const ICONS: Record<ToolId | ActionId | 'sun', string> = {
  grass: svg(`<path fill="#3f6b35" d="M10 39C11 30 9 24 7 19c6 5 8 12 9 20zM38 39c-1-9 1-15 3-20-6 5-8 12-9 20z"/><path fill="#5b8d42" d="M14 40c0-12-1-19-4-27 7 7 10 16 10 27zM34 40c0-12 1-19 4-27-7 7-10 16-10 27z"/><path fill="#86b554" d="M19 40c0-14 1-24 5-33 4 9 5 19 5 33z"/>`),
  flower: svg(`<path d="M24 22v20" stroke="#4d7a3a" stroke-width="3"/><path fill="#5b8d42" d="M24 38c-7 1-10-2-11-7 6 0 10 2 11 7zM24 41c6 0 9-3 10-7-6 0-9 2-10 7z"/>${petals}<circle cx="24" cy="17" r="3.8" fill="#f2b632"/>`),
  bush: svg(`<path fill="#5a8544" d="M8 33c-4-4-1-10 3-11 0-7 7-10 12-7 5-5 13-2 14 4 6 1 7 9 3 13-1 5-7 7-11 5-5 3-11 2-13-1-4 1-7 0-8-3z"/><path stroke="#a9cc6c" d="M16 23l2-1M25 20l2 1M32 26l2-1M20 31l2 1M29 33l1-1"/>`),
  tree: svg(`<path fill="#a5603f" d="M21 43c1-6 1-11 1-17h5c0 6 0 11 1 17z"/><path fill="#4d7a3a" d="M9 24c-3-6 2-11 7-10 2-7 14-9 17-1 6 0 9 6 6 11-2 4-7 4-9 2-3 3-9 3-11 0-4 2-8 1-10-2z"/><path stroke="#a9cc6c" d="M16 19c2-2 4-2 5-1M27 15c2-1 4 0 5 1"/>`),
  rock: svg(`<path fill="#a99bd0" d="M7 36c0-9 3-18 13-21 9-1 15 7 16 21z"/><path fill="#7fa04a" d="M11 24c2-5 6-9 11-9 5 0 9 3 11 8-3-1-4 2-7 0s-4 3-7 1-5 2-8 0z"/><path fill="#8c7cba" d="M31 37c0-5 3-8 6-8 4 0 6 4 6 8z"/>`),
  animal: svg(`<path fill="#f4eee6" d="M15 21c-3-8-3-15 0-17 4 1 5 9 5 15zM33 21c3-8 3-15 0-17-4 1-5 9-5 15z"/><path fill="#f2b4c0" stroke="none" d="M16 18c-1-5-1-9 0-11 2 1 2 6 2 10zM32 18c1-5 1-9 0-11-2 1-2 6-2 10z"/><ellipse cx="24" cy="30" rx="13" ry="11.5" fill="#f4eee6"/><circle cx="19" cy="28" r="1.8" fill="#211d3c" stroke="none"/><circle cx="29" cy="28" r="1.8" fill="#211d3c" stroke="none"/><path fill="#e98a9c" d="M22.5 32h3l-1.5 2z"/><path d="M24 34v2M21 37c1.5 1 4.5 1 6 0" stroke-width="1.4"/><circle cx="15.5" cy="33" r="2.4" fill="#f6bcc4" stroke="none"/><circle cx="32.5" cy="33" r="2.4" fill="#f6bcc4" stroke="none"/>`),
  feed: svg(`<path fill="#f0802c" d="M30 14c4 1 6 5 4 8L15 41c-2 1-3 0-2-2L26 16c1-2 2-2 4-2z"/><path stroke="#c55f1b" stroke-width="1.4" d="M20 29l3 2M17 35l2 1.5M25 22l3 2"/><path fill="#6ea443" d="M31 15c0-5 2-9 6-10-1 4-2 7-4 10 3-3 7-4 10-3-3 3-6 5-10 5z"/>`),
  path: svg(`<path fill="#eaa679" d="M27 5c5 4 3 9-2 13s-9 8-2 12 5 9-3 14h13c6-7 5-12-2-17s-1-7 3-11 4-9-1-11z"/>`),
  water: svg(`<path fill="#7cc4c4" d="M24 5c6 10 12 17 12 25 0 8-5 13-12 13s-12-5-12-13c0-8 6-15 12-25z"/><path stroke="#dff6ee" stroke-width="2.4" d="M17 30c0 4 2 7 5 8"/>`),
  erase: svg(`<g transform="rotate(-28 24 24)"><rect x="6" y="16" width="36" height="16" rx="4" fill="#efa9b8"/><path fill="#f4eee6" d="M10 16h9v16h-9a4 4 0 0 1-4-4v-8a4 4 0 0 1 4-4z"/></g>`),
  undo: svg(`<path stroke-width="8" d="M13 27c2-9 9-13 16-11 7 3 9 10 7 18"/><path stroke="#f7ece0" stroke-width="4.6" d="M13 27c2-9 9-13 16-11 7 3 9 10 7 18"/><path fill="#f7ece0" d="M6 21l5 13 11-8z"/>`),
  light: svg(`<path d="M18 11c0-8 12-8 12 0" stroke-width="2.4"/><path fill="#3c3a78" d="M16 12h16l2 5H14zM14 37h20v5H14z"/><path fill="#fbd96b" d="M16 17h16v20H16z"/><path d="M21 17v20M27 17v20"/><path stroke="#fff6cf" stroke-width="2.6" d="M24 22v9"/>`),
  wind: svg(`<g stroke="#c5ece0" stroke-width="2.8"><path d="M7 19h22c7 0 7-9 1-9-4 0-5 4-2 5"/><path d="M5 26h34"/><path d="M10 33h18c6 0 6 8 1 8-3 0-4-3-2-4"/></g><path fill="#7fb356" d="M36 38c1-5 4-7 8-7 0 5-3 8-8 7z"/>`),
  daynight: svg(`<path fill="#f7e08a" d="M29 7c-6 4-8 11-5 18s10 10 17 8c-4 7-13 10-21 6S9 26 12 18 21 6 29 7z"/><path fill="#fff" stroke="none" d="M37 10l1.4 3.6L42 15l-3.6 1.4L37 20l-1.4-3.6L32 15l3.6-1.4z"/>`),
  sun: svg(`${rays}<circle cx="24" cy="24" r="10" fill="#f9c94e"/>`),
  weather: svg(`<circle cx="32" cy="15" r="7.5" fill="#f9c94e"/><path fill="#e6eaf6" d="M12 32c-6 0-8-9-1-11 1-8 12-10 16-3 7-2 12 3 11 8 4 2 2 6-2 6z"/><path stroke="#a9d8f2" stroke-width="2.8" d="M15 37l-2 5M24 37l-2 5M33 37l-2 5"/>`),
  worlds: svg(`<path fill="#9d8cd0" d="M8 22c5 9 10 14 17 22 6-8 11-13 15-22z"/><path fill="#7fae4b" d="M5 21c4-5 11-6 19-6s16 2 19 6c-4 5-11 6-19 6s-15-1-19-6z"/><path d="M28 18v-6" stroke="#6b4030" stroke-width="2.6"/><circle cx="28" cy="9" r="5" fill="#4d7a3a"/>`),
}
