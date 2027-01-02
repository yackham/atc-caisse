// Moteur pur de la caisse : aucun accès à l'écran ni au stockage.
// Tous les montants sont en centimes pour éviter les erreurs d'arrondi.
// Chaque écran passe par ces fonctions : un seul calcul partout.

export const CATEGORIES = [
  { id: 'miam', name: 'Le Miam' },
  { id: 'douceurs', name: 'Les douceurs' },
  { id: 'boissons', name: 'Les boissons' },
  { id: 'loto', name: 'Le loto' },
];

// Tarifs de l'affiche du loto (janvier 2027). Une tuile par ticket imprimé (choix de Yann, 01/01/2027) :
// le détail (jambon beurre ou fromage, quel soda) se fait à la buvette.
export const DEFAULT_PRODUCTS = [
  { id: 'sandwich', name: 'Sandwich', price: 300, cat: 'miam', icon: 'jb' },
  { id: 'hotdog', name: 'Hot-dog', price: 300, cat: 'miam', icon: 'hotdog' },
  { id: 'chips', name: 'Chips', price: 100, cat: 'miam', icon: 'chips' },
  { id: 'crepe', name: 'Crêpe', price: 250, cat: 'douceurs', icon: 'cn' },
  { id: 'gateau', name: 'Gâteau', price: 100, cat: 'douceurs', icon: 'gateau' },
  { id: 'soda', name: 'Boisson', price: 200, cat: 'boissons', icon: 'soda' },
  { id: 'biere', name: 'Bière', price: 250, cat: 'boissons', icon: 'biere' },
  { id: 'eau', name: 'Eau', price: 100, cat: 'boissons', icon: 'eau' },
  { id: 'cafe', name: 'Café', price: 100, cat: 'boissons', icon: 'cafe' },
  { id: 'carton', name: 'Carton supplémentaire', price: 200, cat: 'loto', icon: 'carton' },
  { id: 'carton-sp', name: 'Carton partie spéciale', price: 500, cat: 'loto', icon: 'carton-sp' },
];

// Passage des appareils déjà installés au catalogue des tickets imprimés.
// v2 : les deux sandwichs deviennent « Sandwich ».
// v3 (02/01/2027) : les 8 tickets du club, plus le hot-dog gardé à la demande de Yann.
// Les deux crêpes deviennent « Crêpe » à 2,50 €, les noms suivent les tickets.
// On ne touche qu'à ce qui est encore d'origine ; le panier suit.
// v4 (02/01/2027) : les deux cartons de loto, ajoutés à la fin (demande de Yann).
export const CATALOG_VERSION = 4;
const TICKET_NAMES = { 'Gâteau (part)': 'Gâteau', 'Bière blonde': 'Bière', 'Eau 50 cl': 'Eau', 'Soda': 'Boisson' };
function fold(products, cart, fromIds, into) {
  const olds = fromIds.map(id => products.find(p => p.id === id));
  if (olds.some(p => !p) || products.some(p => p.id === into.id)) return { products, cart };
  const merged = { ...into, ...(olds.every(p => p.off) ? { off: true } : {}) };
  const next = [];
  for (const p of products) { if (p.id === fromIds[0]) next.push(merged); else if (!fromIds.includes(p.id)) next.push(p); }
  const c = { ...cart };
  const q = fromIds.reduce((n, id) => n + (c[id] || 0), 0);
  fromIds.forEach(id => delete c[id]);
  if (q) c[into.id] = (c[into.id] || 0) + q;
  return { products: next, cart: c };
}
export function migrateCatalog(products, cart = {}, from = 1) {
  let r = { products, cart };
  if (from < 2) {
    const jb = products.find(p => p.id === 'jb');
    r = fold(r.products, r.cart, ['jb', 'jf'], { id: 'sandwich', name: 'Sandwich', price: jb ? jb.price : 300, cat: jb ? jb.cat : 'miam', icon: 'jb' });
  }
  if (from < 3) {
    const cn = r.products.find(p => p.id === 'cn');
    r = fold(r.products, r.cart, ['cs', 'cn'], { id: 'crepe', name: 'Crêpe', price: cn ? cn.price : 250, cat: cn ? cn.cat : 'douceurs', icon: 'cn' });
    const c = { ...r.cart };
    const next = r.products.map(p => {
      return TICKET_NAMES[p.name] ? { ...p, name: TICKET_NAMES[p.name] } : p;
    });
    r = { products: next, cart: c };
  }
  if (from < 4) {
    const add = DEFAULT_PRODUCTS.filter(p => p.cat === 'loto' && !r.products.some(x => x.id === p.id)).map(p => ({ ...p }));
    if (add.length) r = { products: [...r.products, ...add], cart: r.cart };
  }
  return r;
}

export const PAYMENTS = [
  { id: 'carte', name: 'Carte' },
  { id: 'especes', name: 'Espèces' },
  { id: 'cheque', name: 'Chèque' },
];

export const NOTES = [500, 1000, 2000, 5000];

// "2,50 €", "3 €", "−1 €"
export function euro(cents) {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const e = Math.floor(abs / 100), c = abs % 100;
  const txt = c ? `${e},${String(c).padStart(2, '0')}` : String(e);
  return `${neg ? '−' : ''}${txt.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} €`;
}

// Prix saisi par un bénévole : "2,5", "2.50", "3" → centimes. null si illisible.
export function parsePrice(text) {
  const t = String(text ?? '').trim().replace(/\s|€/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100);
}

// Heures écrites "21 h", "21 h 30".
export function hourText(date) {
  const d = new Date(date);
  const m = d.getMinutes();
  return `${d.getHours()} h${m ? ' ' + String(m).padStart(2, '0') : ''}`;
}

// Panier { idProduit: quantité } → lignes lisibles, dans l'ordre des produits.
export function cartLines(cart, products) {
  return products
    .filter(p => cart[p.id] > 0)
    .map(p => ({ id: p.id, name: p.name, icon: p.icon, price: p.price, qty: cart[p.id], total: p.price * cart[p.id] }));
}

export const linesTotal = lines => lines.reduce((s, l) => s + l.total, 0);
export const linesCount = lines => lines.reduce((s, l) => s + l.qty, 0);

export function addToCart(cart, id, delta) {
  const next = { ...cart };
  const q = (next[id] || 0) + delta;
  if (q > 0) next[id] = q; else delete next[id];
  return next;
}

// Monnaie à rendre, ou null si le billet ne suffit pas.
export function changeDue(total, received) {
  if (received == null || received < total) return null;
  return received - total;
}

// Plus petit billet qui couvre le total (ou le plus gros si aucun).
export function defaultNote(total) {
  return NOTES.find(n => n >= total) ?? NOTES[NOTES.length - 1];
}

// Une vente garde le nom et le prix du moment : changer un prix plus tard ne réécrit pas l'historique.
export function makeSale({ cart, products, payment, received, eventId, device, now = Date.now(), id }) {
  const lines = cartLines(cart, products).map(({ id, name, price, qty, total }) => ({ id, name, price, qty, total }));
  const total = linesTotal(lines);
  return {
    // L'identifiant commence par celui de l'appareil : deux appareils ne produisent jamais le même.
    id: id ?? `${device?.id ?? 'x'}-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    at: now,
    eventId,
    device: device ? { id: device.id, name: device.name } : null,
    lines,
    total,
    payment,
    received: payment === 'especes' && received != null ? received : null,
    change: payment === 'especes' ? changeDue(total, received) : null,
  };
}

// Bilan d'une liste de ventes (les ventes annulées sont exclues par l'appelant ou marquées cancelled).
export function summarize(sales) {
  const ok = sales.filter(s => !s.cancelled);
  const total = ok.reduce((s, v) => s + v.total, 0);
  const byProduct = new Map();
  const byHour = new Map();
  const byPayment = Object.fromEntries(PAYMENTS.map(p => [p.id, 0]));
  const byDevice = new Map();
  let items = 0;
  for (const s of ok) {
    const dk = s.device?.id ?? '?';
    const dv = byDevice.get(dk) || { id: dk, name: s.device?.name ?? 'Appareil inconnu', count: 0, total: 0 };
    dv.count++; dv.total += s.total; byDevice.set(dk, dv);
    byPayment[s.payment] = (byPayment[s.payment] || 0) + s.total;
    const h = new Date(s.at).getHours();
    byHour.set(h, (byHour.get(h) || 0) + 1);
    for (const l of s.lines) {
      const cur = byProduct.get(l.id) || { id: l.id, name: l.name, qty: 0, revenue: 0 };
      cur.qty += l.qty; cur.revenue += l.total; cur.name = l.name;
      byProduct.set(l.id, cur);
      items += l.qty;
    }
  }
  const products = [...byProduct.values()].sort((a, b) => b.revenue - a.revenue || b.qty - a.qty);
  const hours = [...byHour.entries()].sort((a, b) => a[0] - b[0]).map(([hour, count]) => ({ hour, count }));
  const peak = hours.reduce((best, h) => (!best || h.count > best.count ? h : best), null);
  return {
    total,
    count: ok.length,
    items,
    average: ok.length ? Math.round(total / ok.length) : 0,
    products,
    hours,
    peakHour: peak ? peak.hour : null,
    byPayment,
    devices: [...byDevice.values()].sort((a, b) => b.total - a.total),
  };
}

const sameDay = (a, b) => a.date === b.date;
const norm = t => String(t ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Un événement reçu d'un autre appareil est rattaché à celui d'ici s'il a le même nom et la même date.
export function matchEvent(localEvents, ev) {
  return localEvents.find(e => e.id === ev.id) || localEvents.find(e => sameDay(e, ev) && norm(e.name) === norm(ev.name)) || null;
}

// Prépare la fusion d'un fichier d'un autre appareil, sans rien modifier.
// Une vente déjà présente (même identifiant) n'est jamais ajoutée deux fois ;
// si elle a été annulée ou rétablie depuis, la version la plus récente l'emporte.
export function planMerge(local, file) {
  if (!file || file.app !== 'atc-caisse' || !Array.isArray(file.sales)) throw new Error('Ce fichier ne vient pas de la caisse ATC.');
  const events = [...local.events];
  const evMap = {};
  const linked = [], created = [];
  for (const ev of file.events || []) {
    const m = matchEvent(events, ev);
    if (m) { evMap[ev.id] = m.id; if (m.id !== ev.id) linked.push({ from: ev, to: m }); }
    else { const copy = { id: ev.id, name: ev.name, date: ev.date }; events.push(copy); evMap[ev.id] = copy.id; created.push(copy); }
  }
  const byId = new Map(local.sales.map(s => [s.id, s]));
  const add = [], update = [];
  let same = 0;
  for (const raw of file.sales) {
    const s = { ...raw, eventId: evMap[raw.eventId] ?? raw.eventId, device: raw.device ?? file.device ?? null };
    const cur = byId.get(s.id);
    if (!cur) add.push(s);
    else if ((s.updatedAt || 0) > (cur.updatedAt || 0)) update.push(s);
    else same++;
  }
  const upd = new Map(update.map(s => [s.id, s]));
  const sales = [...local.sales.map(s => upd.get(s.id) || s), ...add].sort((a, b) => a.at - b.at);
  return {
    sales, events, linked, created, add, update, same,
    addTotal: add.filter(s => !s.cancelled).reduce((t, s) => t + s.total, 0),
    fromDevice: file.device ?? null,
    exportedAt: file.exportedAt ?? null,
  };
}

// Fichier de transfert : ventes et événements, avec l'appareil d'origine.
export function exportFile({ sales, events, device, products, now = Date.now() }) {
  const used = new Set(sales.map(s => s.eventId));
  return {
    app: 'atc-caisse', version: 1, exportedAt: now, device,
    events: events.filter(e => used.has(e.id)),
    sales,
    ...(products ? { products } : {}),
  };
}

// Export tableur : une ligne par article vendu. Séparateur ";" pour Excel en français.
export function salesToCSV(sales, events = []) {
  const ev = Object.fromEntries(events.map(e => [e.id, e.name]));
  const esc = v => {
    const s = String(v ?? '');
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const num = c => (c / 100).toFixed(2).replace('.', ',');
  const rows = [['Date', 'Heure', 'Événement', 'Appareil', 'Vente', 'Article', 'Quantité', 'Prix unitaire', 'Total ligne', 'Paiement', 'Annulée']];
  for (const s of sales) {
    const d = new Date(s.at);
    const date = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    for (const l of s.lines) {
      rows.push([date, time, ev[s.eventId] ?? '', s.device?.name ?? '', s.id, l.name, l.qty, num(l.price), num(l.total), PAYMENTS.find(p => p.id === s.payment)?.name ?? s.payment, s.cancelled ? 'oui' : '']);
    }
  }
  return '\ufeff' + rows.map(r => r.map(esc).join(';')).join('\r\n');
}
