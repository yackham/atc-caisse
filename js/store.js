// Stockage local de l'appareil. Chaque vente est écrite tout de suite : rien ne se perd sans réseau.
import { DEFAULT_PRODUCTS, CATALOG_VERSION, migrateCatalog } from './engine.js';

const K = { products: 'atc.products', sales: 'atc.sales', events: 'atc.events', current: 'atc.current', theme: 'atc.theme', cart: 'atc.cart', device: 'atc.device', catalog: 'atc.catalog' };

function read(key, fallback) {
  try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export function newEvent(name, date = new Date()) {
  const d = new Date(date);
  return { id: 'e' + Date.now().toString(36), name: name || 'Buvette', date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
}

export function load() {
  let events = read(K.events, null);
  if (!Array.isArray(events) || !events.length) events = [newEvent('Loto')];
  let current = read(K.current, events[events.length - 1].id);
  if (!events.some(e => e.id === current)) current = events[events.length - 1].id;
  let products = read(K.products, null), cart = read(K.cart, {});
  if (!products) products = DEFAULT_PRODUCTS.map(p => ({ ...p }));
  else if ((read(K.catalog, 1)) < CATALOG_VERSION) {
    ({ products, cart } = migrateCatalog(products, cart, read(K.catalog, 1)));
    write(K.products, products); write(K.cart, cart);
  }
  write(K.catalog, CATALOG_VERSION);
  return {
    products,
    sales: read(K.sales, []),
    events,
    current,
    theme: read(K.theme, 'nuit'),
    cart,
    device: read(K.device, null), // { id, name } : nommé au premier lancement
  };
}

export const save = {
  products: v => write(K.products, v),
  sales: v => write(K.sales, v),
  events: v => write(K.events, v),
  current: v => write(K.current, v),
  theme: v => write(K.theme, v),
  cart: v => write(K.cart, v),
  device: v => write(K.device, v),
};

export const newDeviceId = () => 'd' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

// Demande au navigateur de ne pas effacer les données de l'app (Safari le fait pour les sites peu utilisés).
export async function askPersistence() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch {}
}
