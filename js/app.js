import {
  CATEGORIES, PAYMENTS, NOTES, euro, parsePrice, hourText, cartLines, linesTotal, linesCount,
  addToCart, changeDue, defaultNote, makeSale, summarize, salesToCSV, planMerge, exportFile,
} from './engine.js';
import { load, save, newEvent, askPersistence, newDeviceId } from './store.js';

const APP_VERSION = '1.0.7';
const S = load();
const ui = { tab: 'caisse', cat: 'tout', pay: 'especes', received: null, scope: 'event' };
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICONS = ['chips', 'hotdog', 'jb', 'jf', 'cs', 'cn', 'gateau', 'biere', 'eau', 'soda', 'coca', 'icetea', 'orangina', 'cafe', 'carton', 'carton-sp', 'autre'];
const ic = (k, cls = '') => `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true"><use href="#i-${ICONS.includes(k) ? k : 'autre'}"/></svg>`;
const MASCOT = '<span class="mini"><img src="icons/mascotte.webp" alt=""></span>';
const event = () => S.events.find(e => e.id === S.current);
const eventSales = () => S.sales.filter(s => s.eventId === S.current);
// Ventes et Bilan peuvent consulter un autre événement sans changer celui de la caisse.
const viewedId = () => (ui.view && S.events.some(e => e.id === ui.view) ? ui.view : S.current);
const viewed = () => S.events.find(e => e.id === viewedId());
const viewedSales = () => S.sales.filter(s => s.eventId === viewedId());
const byDate = () => S.events.map((e, i) => [e, i]).sort((a, b) => (b[0].date || '').localeCompare(a[0].date || '') || b[1] - a[1]).map(x => x[0]);
const active = () => S.products.filter(p => !p.off);

document.documentElement.dataset.theme = S.theme;
setThemeColor();

function setThemeColor() {
  document.querySelector('meta[name=theme-color]').content = S.theme === 'sable' ? '#f3edda' : '#10130b';
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1800);
}

function eventLabel(e = event()) {
  if (!e) return '';
  const d = new Date(e.date + 'T12:00');
  return `${e.name} · ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;
}

function top(title, withEvent = true, hist = false) {
  const chip = hist ? `<button class="chip" data-act="hist">${esc(eventLabel(viewed()))} ▾</button>` : `<button class="chip" data-act="event">${esc(eventLabel())}</button>`;
  return `<header class="top"><h1>${title}</h1>${withEvent ? chip : ''}${MASCOT}</header>`;
}

// ---------- rail ----------
const TABS = [
  ['caisse', 'Caisse', 'M4 7h16M4 12h16M4 17h10'],
  ['ventes', 'Ventes', 'M5 4h14v16H5zM9 9h6M9 13h6'],
  ['bilan', 'Bilan', 'M5 19V11M12 19V5M19 19v-6'],
  ['articles', 'Articles', 'M12 3l8 4.5v9L12 21l-8-4.5v-9z'],
];
function drawRail() {
  $('#rail').innerHTML = TABS.map(([id, n, d]) => `<button data-tab="${id}" class="${ui.tab === id ? 'on' : ''}" aria-current="${ui.tab === id}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg>${n}</button>`).join('');
}

// ---------- caisse ----------
function cartRows(lines) {
  return lines.map(l => `<div class="row"><span class="l">${ic(l.icon, 'ic')}<span>${esc(l.name)}<div class="sub">${euro(l.total)}</div></span></span><span class="step"><button data-minus="${l.id}" aria-label="Retirer un ${esc(l.name)}">−</button><b>${l.qty}</b><button data-plus="${l.id}" aria-label="Ajouter un ${esc(l.name)}">+</button></span></div>`).join('')
    || '<div class="empty">Touchez des articles</div>';
}
function viewCaisse() {
  const lines = cartLines(S.cart, S.products), tot = linesTotal(lines), nb = linesCount(lines);
  const lbl = nb ? `${nb} article${nb > 1 ? 's' : ''}` : 'Panier vide';
  const list = active().filter(p => ui.cat === 'tout' || p.cat === ui.cat);
  const bar = `<button class="bar" data-act="pay" ${nb ? '' : 'disabled'}><span><small>${lbl}</small>Encaisser</span><span class="tt">${euro(tot)}</span></button>`;
  return `${top('Caisse')}
  <div class="cols"><div class="left">
   <div class="tabs fill">${[['tout', 'Tout'], ...CATEGORIES.map(c => [c.id, c.name.replace(/^(Le|Les) /, '').replace(/^./, m => m.toUpperCase())])].map(([id, n]) => `<button data-cat="${id}" class="${ui.cat === id ? 'on' : ''}">${n}</button>`).join('')}</div>
   <div class="grid">${list.map(p => `<div class="cell"><button class="it" data-p="${p.id}" aria-label="${esc(p.name)}, ${euro(p.price)}">${ic(p.icon)}<span class="n">${esc(p.name)}</span><span class="p">${euro(p.price)}</span>${S.cart[p.id] ? `<span class="q">${S.cart[p.id]}</span>` : ''}</button>${S.cart[p.id] ? `<button class="minus" data-minus="${p.id}" aria-label="Retirer un ${esc(p.name)}">−</button>` : ''}</div>`).join('') || '<div class="empty">Aucun article ici. Ajoutez-en dans l\'onglet Articles.</div>'}</div>
   ${bar}
  </div>
  <aside class="cart"><div class="st" style="margin-top:0">Panier<span>${nb ? `<button data-act="clear">Vider</button>` : lbl}</span></div><div class="rows">${cartRows(lines)}</div>${bar}</aside>
  </div>`;
}

function sheetPay() {
  const lines = cartLines(S.cart, S.products), tot = linesTotal(lines), nb = linesCount(lines);
  if (!nb) return;
  if (ui.received == null || ui.received < tot) ui.received = defaultNote(tot);
  const ch = changeDue(tot, ui.received);
  openSheet(`<div class="sh"><h2>Encaisser</h2><button class="x" data-act="close" aria-label="Fermer">×</button></div>
   <div class="sub">Vente n° ${eventSales().length + 1} · ${nb} article${nb > 1 ? 's' : ''}</div>
   <div class="sec"><span>Panier</span></div>${cartRows(lines)}
   <div class="sec"><span>À encaisser</span></div><div class="big">${euro(tot)}</div>
   <div class="sec"><span>Paiement</span></div>
   <div class="seg">${PAYMENTS.map(p => `<button data-payment="${p.id}" class="${ui.pay === p.id ? 'on' : ''}">${p.name}</button>`).join('')}</div>
   ${ui.pay === 'especes' ? `<div class="cash">${NOTES.map(n => `<button data-note="${n}" class="${ui.received === n ? 'on' : ''}" ${n < tot ? 'disabled style="opacity:.35"' : ''}>${euro(n)}</button>`).join('')}</div>
   <div class="rendu">${ch != null ? `Reçu ${euro(ui.received)} · à rendre <b>${euro(ch)}</b>` : ''}</div>` : ''}
   <div class="btns"><button class="btn" data-act="close">Annuler</button><button class="btn p" data-act="save">Enregistrer</button></div>`, 'pay');
}

function saveSale() {
  const sale = makeSale({ cart: S.cart, products: S.products, payment: ui.pay, received: ui.received, eventId: S.current, device: S.device });
  if (!sale.lines.length) return;
  S.sales.push(sale);
  if (!save.sales(S.sales)) { S.sales.pop(); toast('Mémoire pleine : exportez les ventes'); return; }
  S.cart = {}; save.cart(S.cart); ui.received = null;
  render();
  sheetRecap(sale);
}

// Récap en gros pour la personne qui remet les tickets : ce qui a été commandé, en quantités.
function sheetRecap(sale) {
  const prod = id => S.products.find(p => p.id === id);
  openSheet(`<div class="sh"><h2>Vente enregistrée</h2><button class="x" data-act="close" aria-label="Fermer">×</button></div>
   <div class="sub">${hourText(sale.at)} · ${PAYMENTS.find(p => p.id === sale.payment)?.name}${sale.change != null ? ` · rendu ${euro(sale.change)}` : ''}</div>
   <div class="sec"><span>À remettre</span><span>${linesCount(sale.lines)} ticket${linesCount(sale.lines) > 1 ? 's' : ''}</span></div>
   ${sale.lines.map(l => `<div class="row recap"><span class="l">${ic(prod(l.id)?.icon, 'ic')}<span>${esc(l.name)}</span></span><b class="rq">${l.qty}</b></div>`).join('')}
   <div class="row"><span class="l"><b>Total</b></span><b>${euro(sale.total)}</b></div>
   <div class="foot"><button class="btn p" data-act="close">Client suivant</button></div>`, 'recap');
}

// ---------- ventes ----------
function pastNote() {
  if (viewedId() === S.current) return '';
  return `<div class="card"><button class="row" data-act="now"><span class="l"><span>Ancien événement, en lecture<div class="sub">La caisse continue sur ${esc(eventLabel())}</div></span></span><span class="chip">Revenir</span></button></div>`;
}
function viewVentes() {
  const list = viewedSales().slice().reverse();
  const ok = list.filter(s => !s.cancelled);
  const multi = new Set(list.map(s => s.device?.id)).size > 1;
  return `${top('Ventes', true, true)}<div class="scr">${pastNote()}
   <div class="st">${ok.length} vente${ok.length > 1 ? 's' : ''}<span>${euro(summarize(list).total)}</span></div>
   <div class="card">${list.map(s => `<button class="row ${s.cancelled ? 'cx' : ''}" data-sale="${s.id}"><span class="l"><span><b style="font-size:14px">${hourText(s.at)}</b>${multi ? ` <span class="sub">· ${esc(s.device?.name ?? 'appareil inconnu')}</span>` : ''}<div class="sub">${esc(s.lines.map(l => `${l.qty} ${l.name}`).join(', '))}</div></span></span><b>${euro(s.total)}</b><span class="chev">›</span></button>`).join('') || '<div class="empty">Aucune vente pour cet événement.</div>'}</div></div>`;
}
function sheetSale(id) {
  const s = S.sales.find(x => x.id === id); if (!s) return;
  const pay = PAYMENTS.find(p => p.id === s.payment)?.name ?? s.payment;
  openSheet(`<div class="sh"><h2>Vente de ${hourText(s.at)}</h2><button class="x" data-act="close" aria-label="Fermer">×</button></div>
   <div class="sub">${esc(s.device?.name ?? 'Appareil inconnu')} · ${pay}${s.received != null ? ` · reçu ${euro(s.received)}, rendu ${euro(s.change ?? 0)}` : ''}${s.cancelled ? ' · annulée' : ''}</div>
   <div class="sec"><span>Articles</span></div>
   ${s.lines.map(l => `<div class="row"><span class="l"><span class="qq">${l.qty}×</span> ${esc(l.name)}</span><b>${euro(l.total)}</b></div>`).join('')}
   <div class="row"><span class="l"><b>Total</b></span><b>${euro(s.total)}</b></div>
   <div style="margin-top:20px">${s.cancelled ? `<button class="btn" data-restore="${s.id}">Rétablir la vente</button>` : `<button class="btn d" data-cancel="${s.id}">Annuler cette vente</button>`}</div>`);
}

// ---------- bilan ----------
function viewBilan() {
  const sales = ui.scope === 'event' ? viewedSales() : S.sales;
  const b = summarize(sales);
  const mx = b.products[0]?.revenue || 1;
  const prod = id => S.products.find(p => p.id === id);
  const hmax = Math.max(1, ...b.hours.map(h => h.count));
  return `${top('Bilan', true, ui.scope === 'event')}<div class="scr">${ui.scope === 'event' ? pastNote() : ''}
   <div class="tabs" style="padding:0 0 4px"><button data-scope="event" class="${ui.scope === 'event' ? 'on' : ''}">Un événement</button><button data-scope="all" class="${ui.scope === 'all' ? 'on' : ''}">Tous les événements</button></div>
   <div class="card" style="margin-top:10px"><div class="sub">${ui.scope === 'event' ? 'Ventes de ' + esc(viewed()?.name ?? '') : 'Ventes depuis le début'}</div><div class="big">${euro(b.total)}</div>
    <div class="kp"><div><b>${b.count}</b><span>clients</span></div><div><b>${euro(b.average)}</b><span>panier moyen</span></div><div><b>${b.peakHour == null ? '–' : b.peakHour + ' h'}</b><span>le pic</span></div></div></div>
   ${b.count ? `<div class="st">Ce qui rapporte le plus<span>recette</span></div>
   <div class="card">${b.products.slice(0, 10).map(p => `<div class="hb">${ic(prod(p.id)?.icon)}<span>${esc(p.name)} <span class="sub">× ${p.qty}</span></span><i style="width:${p.revenue / mx * 100}%"></i><b>${euro(p.revenue)}</b></div>`).join('')}</div>
   <div class="st">Par heure<span>clients</span></div>
   <div class="card"><div class="hrs">${b.hours.map(h => `<i style="height:${h.count / hmax * 100}%" title="${h.count}"></i>`).join('')}</div><div class="hl">${b.hours.map(h => `<span>${h.hour} h</span>`).join('')}</div></div>
   <div class="st">Par paiement</div>
   <div class="card">${PAYMENTS.map(p => `<div class="row"><span>${p.name}</span><b>${euro(b.byPayment[p.id] || 0)}</b></div>`).join('')}</div>
   ${b.devices.length > 1 ? `<div class="st">Par appareil</div><div class="card">${b.devices.map(d => `<div class="row"><span class="l">${esc(d.name)} <span class="sub">· ${d.count} vente${d.count > 1 ? 's' : ''}</span></span><b>${euro(d.total)}</b></div>`).join('')}</div>` : ''}` : '<div class="empty">Le bilan se remplit dès la première vente.</div>'}
   <div class="st">Réunir et exporter</div>
   <div class="card"><button class="row" data-act="json"><span class="l"><span>Envoyer les ventes vers un autre appareil<div class="sub">Fichier .json, avec le nom de cet appareil</div></span></span><span class="chev">›</span></button>
    <button class="row" data-act="import"><span class="l"><span>Ajouter les ventes d'un autre appareil<div class="sub">Sans doublon, même si on importe deux fois</div></span></span><span class="chev">›</span></button>
    <button class="row" data-act="csv"><span class="l">Tableur des ventes (.csv)</span><span class="chev">›</span></button></div>
  </div>`;
}

// ---------- articles ----------
function viewArticles() {
  return `${top('Articles', false)}<div class="scr">
   ${CATEGORIES.map(c => `<div class="st">${c.name}<button data-add="${c.id}">Ajouter</button></div><div class="card">${S.products.filter(p => p.cat === c.id).map(p => `<button class="row ${p.off ? 'cx' : ''}" data-edit="${p.id}"><span class="l">${ic(p.icon, 'ic')}<span>${esc(p.name)}</span></span><b>${euro(p.price)}</b><span class="chev">›</span></button>`).join('') || '<div class="empty">Aucun article</div>'}</div>`).join('')}
   <div class="st">Événement</div>
   <div class="card"><button class="row" data-act="event"><span class="l">${esc(eventLabel())}</span><span class="chev">›</span></button></div>
   <div class="st">Réglages</div>
   <div class="card"><div class="sec" style="margin-top:4px">Thème</div><div class="seg" style="grid-template-columns:1fr 1fr;margin-bottom:6px"><button data-th="nuit" class="${S.theme === 'nuit' ? 'on' : ''}">Nuit</button><button data-th="sable" class="${S.theme === 'sable' ? 'on' : ''}">Sable</button></div>
    <button class="row" data-act="device"><span class="l"><span>Nom de cet appareil<div class="sub">${esc(S.device?.name ?? '')}</div></span></span><span class="chev">›</span></button></div>
   <p class="sub" style="text-align:center;margin:20px 0">Les ventes sont gardées sur cet appareil. Exportez-les à la fin de chaque événement.<br>Version ${APP_VERSION}</p>
  </div>`;
}
function sheetProduct(id, cat) {
  const p = id ? S.products.find(x => x.id === id) : { id: null, name: '', price: 100, cat, icon: 'autre' };
  ui.editIcon = p.icon;
  openSheet(`<div class="sh"><h2>${id ? 'Modifier l\'article' : 'Nouvel article'}</h2><button class="x" data-act="close" aria-label="Fermer">×</button></div>
   <form id="pf" data-id="${id ?? ''}">
    <label class="lbl" for="pn">Nom</label><input id="pn" value="${esc(p.name)}" maxlength="40" required autocomplete="off">
    <label class="lbl" for="pp">Prix en euros</label><input id="pp" value="${(p.price / 100).toFixed(2).replace('.', ',')}" inputmode="decimal" autocomplete="off">
    <label class="lbl" for="pc">Rubrique</label><select id="pc">${CATEGORIES.map(c => `<option value="${c.id}" ${c.id === p.cat ? 'selected' : ''}>${c.name}</option>`).join('')}</select>
    <span class="lbl">Dessin</span><div class="icons">${ICONS.map(k => `<button type="button" data-icon="${k}" class="${k === p.icon ? 'on' : ''}" aria-label="${k}">${ic(k)}</button>`).join('')}</div>
    ${id ? `<label class="sw"><span>En vente ce soir</span><input type="checkbox" id="pa" ${p.off ? '' : 'checked'}></label>` : ''}
    ${id ? `<div style="margin-top:16px"><button type="button" class="btn d" data-del="${id}">Supprimer l'article</button></div>` : ''}
    <div class="btns"><button type="button" class="btn" data-act="close">Annuler</button><button class="btn p">Enregistrer</button></div>
   </form>`);
}
function submitProduct(form) {
  const name = $('#pn').value.trim(), price = parsePrice($('#pp').value);
  if (!name) return toast('Donnez un nom à l\'article');
  if (price == null) return toast('Prix illisible, ex. 2,50');
  const id = form.dataset.id;
  const data = { name, price, cat: $('#pc').value, icon: ui.editIcon, off: id ? !$('#pa').checked : false };
  if (id) Object.assign(S.products.find(p => p.id === id), data);
  else S.products.push({ id: 'p' + Date.now().toString(36), ...data });
  save.products(S.products); closeSheet(); render(); toast('Article enregistré');
}

// ---------- événement ----------
function sheetEvent() {
  const today = newEvent('').date;
  openSheet(`<div class="sh"><h2>Événement</h2><button class="x" data-act="close" aria-label="Fermer">×</button></div>
   <div class="sub">Les ventes sont rangées par événement : loto, tournoi, TMC…</div>
   <div class="sec"><span>En cours</span></div>
   ${byDate().map(e => `<button class="row" data-ev="${e.id}"><span class="l">${esc(eventLabel(e))}</span><span class="${e.id === S.current ? 'chip' : 'chev'}">${e.id === S.current ? 'en cours' : '›'}</span></button>`).join('')}
   <form id="ef"><div class="sec"><span>Nouvel événement</span></div>
    <label class="lbl" for="en">Nom</label><input id="en" placeholder="Tournoi, TMC, Loto…" maxlength="30" autocomplete="off">
    <label class="lbl" for="ed">Date</label><input id="ed" type="date" value="${today}">
    <div class="foot"><button class="btn p">Commencer cet événement</button></div></form>`);
}

function sheetHistory() {
  openSheet(`<div class="sh"><h2>Historique</h2><button class="x" data-act="close" aria-label="Fermer">×</button></div>
   <div class="sub">Consulter les ventes d'un événement. La caisse reste sur ${esc(eventLabel())}</div>
   <div class="sec"><span>Événements</span><span>${S.events.length}</span></div>
   ${byDate().map(e => { const b = summarize(S.sales.filter(s => s.eventId === e.id)); return `<button class="row" data-view-ev="${e.id}"><span class="l"><span>${esc(eventLabel(e))}<div class="sub">${b.count} vente${b.count > 1 ? 's' : ''} · ${euro(b.total)}</div></span></span>${e.id === S.current ? '<span class="chip">en cours</span>' : ''}${e.id === viewedId() ? '<b>✓</b>' : '<span class="chev">›</span>'}</button>`; }).join('')}`, 'hist');
}

// ---------- export ----------
async function shareFile(name, type, text) {
  const file = new File([text], name, { type });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const stamp = () => newEvent('').date;
function exportCSV() {
  const sales = ui.scope === 'event' ? viewedSales() : S.sales;
  if (!sales.length) return toast('Aucune vente à exporter');
  const slug = (ui.scope === 'event' ? viewed()?.name : 'toutes') || 'ventes';
  shareFile(`ventes-atc-${slug.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${stamp()}.csv`, 'text/csv', salesToCSV(sales, S.events));
}
function exportJSON() {
  const sales = ui.scope === 'event' ? viewedSales() : S.sales;
  if (!sales.length) return toast('Aucune vente à envoyer');
  const name = (S.device?.name || 'appareil').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');
  shareFile(`ventes-atc-${name}-${stamp()}.json`, 'application/json', JSON.stringify(exportFile({ sales, events: S.events, device: S.device })));
}
function pickImport() {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => {
    try { ui.plan = planMerge(S, JSON.parse(await i.files[0].text())); sheetImport(); }
    catch (e) { toast(e.message.startsWith('Ce fichier') ? e.message : 'Fichier illisible'); }
  };
  i.click();
}
// Aperçu avant fusion : d'où vient le fichier, ce qui sera ajouté, ce qui est déjà là.
function sheetImport() {
  const r = ui.plan, from = r.fromDevice;
  const self = from && from.id === S.device?.id;
  const when = r.exportedAt ? new Date(r.exportedAt) : null;
  const evName = id => esc(eventLabel(r.events.find(e => e.id === id)));
  const groups = {};
  for (const s of r.add) (groups[s.eventId] ??= []).push(s);
  openSheet(`<div class="sh"><h2>Ajouter des ventes</h2><button class="x" data-act="close" aria-label="Fermer">×</button></div>
   <div class="sub">Fichier de <b>${esc(from?.name ?? 'appareil inconnu')}</b>${when ? `, exporté le ${when.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${hourText(when)}` : ''}</div>
   ${self ? '<div class="sec" style="color:var(--red)"><span>Ce fichier vient de cet appareil</span></div>' : ''}
   <div class="sec"><span>À ajouter</span><span>${euro(r.addTotal)}</span></div>
   ${Object.entries(groups).map(([id, l]) => `<div class="row"><span class="l">${evName(id)}</span><b>${l.length} vente${l.length > 1 ? 's' : ''}</b></div>`).join('') || '<div class="empty" style="padding:12px">Rien de nouveau dans ce fichier.</div>'}
   ${r.update.length ? `<div class="row"><span class="l">Annulations ou rétablissements repris</span><b>${r.update.length}</b></div>` : ''}
   ${r.same ? `<div class="row"><span class="l">Déjà présentes, ignorées</span><b>${r.same}</b></div>` : ''}
   ${r.linked.length ? `<div class="sec"><span>Rattachement</span></div>${r.linked.map(x => `<div class="row"><span class="l">${esc(x.from.name)} de l'autre appareil → ${esc(eventLabel(x.to))} d'ici</span></div>`).join('')}` : ''}
   ${r.created.length ? `<div class="sec"><span>Nouveaux événements</span></div>${r.created.map(e => `<div class="row"><span class="l">${esc(eventLabel(e))}</span></div>`).join('')}` : ''}
   ${r.add.length || r.update.length ? '<div class="btns"><button class="btn" data-act="close">Annuler</button><button class="btn p" data-act="merge">Ajouter</button></div>' : '<div class="foot"><button class="btn" data-act="close">Fermer</button></div>'}`);
}
function doMerge() {
  const r = ui.plan; if (!r) return;
  S.sales = r.sales; S.events = r.events; save.sales(S.sales); save.events(S.events);
  ui.plan = null; closeSheet(); ui.tab = 'bilan'; render();
  toast(`${r.add.length} vente${r.add.length > 1 ? 's' : ''} ajoutée${r.add.length > 1 ? 's' : ''}`);
}

// ---------- appareil ----------
function sheetDevice(first) {
  const sugg = ['iPhone du club', 'Tablette du bar', 'Téléphone de la caisse 2'];
  openSheet(`<div class="sh"><h2>${first ? 'Bienvenue à la buvette' : 'Nom de cet appareil'}</h2>${first ? '' : '<button class="x" data-act="close" aria-label="Fermer">×</button>'}</div>
   <div class="sub">Chaque vente garde le nom de l'appareil qui l'a saisie : en réunissant deux appareils, on sait d'où vient chaque vente.</div>
   <form id="df"><label class="lbl" for="dn">Nom de cet appareil</label><input id="dn" value="${esc(S.device?.name ?? '')}" maxlength="30" placeholder="iPhone du club" autocomplete="off">
    <div class="tabs" style="padding:10px 0 0;flex-wrap:wrap">${sugg.map(n => `<button type="button" data-dname="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    <div class="foot"><button class="btn p">${first ? 'Commencer' : 'Enregistrer'}</button></div></form>`, first ? 'first' : '');
}

// ---------- feuilles ----------
function openSheet(html, kind = '') {
  const had = !!$('#layer .veil');
  const old = $('#layer .sheet');
  const top = old && old.dataset.kind === kind ? old.scrollTop : 0;
  $('#layer').innerHTML = `<div class="veil" data-veil><div class="sheet" role="dialog" aria-modal="true" data-kind="${kind}"><div class="grab"></div>${html}</div></div>`;
  document.body.style.overflow = 'hidden';
  if (had) { const sh = $('#layer .sheet'); sh.style.animation = 'none'; $('#layer .veil').style.animation = 'none'; sh.scrollTop = top; }
  else history.pushState({ sheet: 1 }, '');
}
function closeSheet(fromHistory) {
  if (!$('#layer .veil')) return;
  $('#layer').innerHTML = '';
  document.activeElement?.blur?.();
  document.body.classList.remove('typing');
  if (!fromHistory && history.state?.sheet) history.back();
}
addEventListener('popstate', () => { if ($('.sheet[data-kind=first]')) { history.pushState({ sheet: 1 }, ''); return; } closeSheet(true); });

// Glisser la feuille vers le bas la ferme.
let drag = null;
document.addEventListener('touchstart', e => {
  const sh = e.target.closest('.sheet');
  if (sh && sh.dataset.kind !== 'first' && sh.scrollTop <= 0) drag = { sh, y: e.touches[0].clientY, dy: 0 };
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!drag) return;
  drag.dy = Math.max(0, e.touches[0].clientY - drag.y);
  drag.sh.style.transform = `translateY(${drag.dy}px)`;
}, { passive: true });
document.addEventListener('touchend', () => {
  if (!drag) return;
  if (drag.dy > 110) { if (document.activeElement?.matches('input')) document.activeElement.blur(); else closeSheet(); }
  else drag.sh.style.transform = '';
  drag = null;
});

// ---------- rendu ----------
// Redessiner l'écran sans le faire remonter : on garde la position de chaque zone qui défile.
const SCROLLERS = ['.grid', '.scr', '.cart .rows', '.tabs'];
function render() {
  const v = { caisse: viewCaisse, ventes: viewVentes, bilan: viewBilan, articles: viewArticles }[ui.tab];
  const same = $('#view').dataset.view === ui.tab;
  const keep = same ? SCROLLERS.map(sel => [...document.querySelectorAll('#view ' + sel)].map(e => [e.scrollTop, e.scrollLeft])) : null;
  $('#view').innerHTML = v();
  $('#view').dataset.view = ui.tab;
  if (keep) SCROLLERS.forEach((sel, i) => document.querySelectorAll('#view ' + sel).forEach((e, j) => { const k = keep[i][j]; if (k) { e.scrollTop = k[0]; e.scrollLeft = k[1]; } }));
  drawRail();
}
function refreshPay() { if ($('.sheet[data-kind=pay]')) sheetPay(); }

// Appui long sur une tuile : retire un article.
let press = null;
document.addEventListener('pointerdown', e => {
  const t = e.target.closest('.it'); if (!t) return;
  press = { id: t.dataset.p, done: false, timer: setTimeout(() => { press.done = true; change(t.dataset.p, -1); navigator.vibrate?.(15); }, 450) };
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(n => document.addEventListener(n, () => press && clearTimeout(press.timer)));
document.addEventListener('contextmenu', e => { if (e.target.closest('.it')) e.preventDefault(); });

function change(id, d) { S.cart = addToCart(S.cart, id, d); save.cart(S.cart); render(); }

document.addEventListener('click', e => {
  const t = e.target, c = s => t.closest(s);
  let el;
  if ((el = c('.it'))) { if (!press?.done) change(el.dataset.p, 1); press = null; return; }
  if ((el = c('[data-minus]'))) { change(el.dataset.minus, -1); refreshPay(); if (!Object.keys(S.cart).length) closeSheet(); return; }
  if ((el = c('[data-plus]'))) { change(el.dataset.plus, 1); refreshPay(); return; }
  if ((el = c('[data-veil]')) && t === el) return $('.sheet[data-kind=first]') ? null : closeSheet();
  if ((el = c('[data-dname]'))) { $('#dn').value = el.dataset.dname; return; }
  if ((el = c('[data-tab]'))) { ui.tab = el.dataset.tab; render(); $('#view .scr, #view .grid')?.scrollTo(0, 0); return; }
  if ((el = c('[data-cat]'))) { ui.cat = el.dataset.cat; render(); return; }
  if ((el = c('[data-scope]'))) { ui.scope = el.dataset.scope; render(); return; }
  if ((el = c('[data-payment]'))) { ui.pay = el.dataset.payment; refreshPay(); return; }
  if ((el = c('[data-note]'))) { ui.received = +el.dataset.note; refreshPay(); return; }
  if ((el = c('[data-sale]'))) return sheetSale(el.dataset.sale);
  if ((el = c('[data-cancel]'))) { Object.assign(S.sales.find(s => s.id === el.dataset.cancel), { cancelled: true, updatedAt: Date.now() }); save.sales(S.sales); closeSheet(); render(); toast('Vente annulée'); return; }
  if ((el = c('[data-restore]'))) { Object.assign(S.sales.find(s => s.id === el.dataset.restore), { cancelled: false, updatedAt: Date.now() }); save.sales(S.sales); closeSheet(); render(); return; }
  if ((el = c('[data-edit]'))) return sheetProduct(el.dataset.edit);
  if ((el = c('[data-add]'))) return sheetProduct(null, el.dataset.add);
  if ((el = c('[data-icon]'))) { ui.editIcon = el.dataset.icon; document.querySelectorAll('[data-icon]').forEach(b => b.classList.toggle('on', b === el)); return; }
  if ((el = c('[data-del]'))) {
    if (el.dataset.confirm) { S.products = S.products.filter(p => p.id !== el.dataset.del); save.products(S.products); delete S.cart[el.dataset.del]; save.cart(S.cart); closeSheet(); render(); toast('Article supprimé'); }
    else { el.dataset.confirm = 1; el.textContent = 'Toucher encore pour supprimer'; }
    return;
  }
  if ((el = c("[data-th]"))) { S.theme = el.dataset.th; save.theme(S.theme); document.documentElement.dataset.theme = S.theme; setThemeColor(); render(); return; }
  if ((el = c('[data-view-ev]'))) { ui.view = el.dataset.viewEv; ui.scope = 'event'; closeSheet(); render(); return; }
  if ((el = c('[data-ev]'))) { S.current = el.dataset.ev; ui.view = null; save.current(S.current); closeSheet(); render(); return; }
  const act = c('[data-act]')?.dataset.act;
  if (act === 'pay') return sheetPay();
  if (act === 'save') return saveSale();
  if (act === 'close') return closeSheet();
  if (act === 'clear') { S.cart = {}; save.cart(S.cart); render(); return; }
  if (act === 'event') return sheetEvent();
  if (act === 'hist') return sheetHistory();
  if (act === 'now') { ui.view = null; render(); return; }
  if (act === 'csv') return exportCSV();
  if (act === 'json') return exportJSON();
  if (act === 'import') return pickImport();
  if (act === 'merge') return doMerge();
  if (act === 'device') return sheetDevice(false);
});

document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'pf') return submitProduct(e.target);
  if (e.target.id === 'df') {
    const name = $('#dn').value.trim();
    if (!name) return toast('Donnez un nom à cet appareil');
    S.device = { id: S.device?.id ?? newDeviceId(), name };
    // Les ventes déjà faites ici prennent ce nom.
    S.sales.forEach(s => { if (!s.device || s.device.id === S.device.id) s.device = { ...S.device }; });
    save.device(S.device); save.sales(S.sales);
    closeSheet(); render(); toast(`Appareil : ${name}`); return;
  }
  if (e.target.id === 'ef') {
    const name = $('#en').value.trim();
    if (!name) return toast('Donnez un nom à l\'événement');
    const ev = newEvent(name, $('#ed').value ? $('#ed').value + 'T12:00' : new Date());
    S.events.push(ev); S.current = ev.id; ui.view = null; save.events(S.events); save.current(S.current);
    closeSheet(); ui.tab = 'caisse'; render(); toast(`${name} commence`);
  }
});

// Barres du bas cachées pendant la saisie, page remise en place à la fermeture du clavier.
document.addEventListener('focusin', e => { if (e.target.matches('input:not([type=checkbox]),select')) document.body.classList.add('typing'); });
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('input,select')) { document.body.classList.remove('typing'); scrollTo(0, 0); } }, 50));

render();
if (!S.device) sheetDevice(true);
askPersistence();
// Mises à jour : on vérifie à chaque retour sur l'app ; la nouvelle version s'installe et la page se recharge
// seule, sauf si un panier est en cours (elle attend alors la prochaine ouverture).
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading || Object.keys(S.cart).length || $('#layer .veil')) return;
    reloading = true; location.reload();
  });
}
