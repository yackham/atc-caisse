import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRODUCTS as P, euro, parsePrice, hourText, cartLines, linesTotal, linesCount,
  addToCart, changeDue, defaultNote, makeSale, summarize, salesToCSV, planMerge, exportFile, matchEvent, migrateCatalog,
} from '../js/engine.js';

test('euro écrit les montants à la française', () => {
  assert.equal(euro(250), '2,50 €');
  assert.equal(euro(300), '3 €');
  assert.equal(euro(113750), '1 137,50 €');
  assert.equal(euro(-100), '−1 €');
});

test('parsePrice lit les saisies des bénévoles', () => {
  assert.equal(parsePrice('2,5'), 250);
  assert.equal(parsePrice('2.50 €'), 250);
  assert.equal(parsePrice('3'), 300);
  assert.equal(parsePrice('abc'), null);
  assert.equal(parsePrice('2,555'), null);
});

test('hourText suit la règle « 18 h 30 »', () => {
  assert.equal(hourText(new Date(2027, 0, 17, 21, 0)), '21 h');
  assert.equal(hourText(new Date(2027, 0, 17, 18, 5)), '18 h 05');
});

test('panier : coca, 2 sandwichs, 4 crêpes', () => {
  let c = {};
  c = addToCart(c, 'soda', 1);
  c = addToCart(c, 'sandwich', 2);
  c = addToCart(c, 'crepe', 4);
  const L = cartLines(c, P);
  assert.equal(linesTotal(L), 200 + 600 + 1000);
  assert.equal(linesCount(L), 7);
  assert.deepEqual(L.map(l => l.id), ['sandwich', 'crepe', 'soda']);
});

test('retirer sous zéro enlève la ligne', () => {
  assert.deepEqual(addToCart({ eau: 1 }, 'eau', -1), {});
});

test('monnaie à rendre', () => {
  assert.equal(changeDue(1300, 2000), 700);
  assert.equal(changeDue(1300, 1000), null);
  assert.equal(defaultNote(1300), 2000);
  assert.equal(defaultNote(900), 1000);
  assert.equal(defaultNote(9000), 5000);
});

test('une vente garde le prix du moment', () => {
  const s = makeSale({ cart: { biere: 2 }, products: P, payment: 'especes', received: 1000, eventId: 'e1', now: 0, id: 'v1' });
  assert.equal(s.total, 500);
  assert.equal(s.change, 500);
  const changed = P.map(p => (p.id === 'biere' ? { ...p, price: 300 } : p));
  assert.equal(summarize([s]).total, 500);
  assert.equal(cartLines({ biere: 1 }, changed)[0].price, 300);
});

test('carte : pas de monnaie', () => {
  const s = makeSale({ cart: { cafe: 1 }, products: P, payment: 'carte', received: 2000, eventId: 'e1', now: 0 });
  assert.equal(s.received, null);
  assert.equal(s.change, null);
});

test('bilan : total, classement, heures, paiements, annulations', () => {
  const at = h => new Date(2027, 0, 17, h, 10).getTime();
  const sales = [
    makeSale({ cart: { biere: 2 }, products: P, payment: 'carte', eventId: 'e', now: at(20), id: 'a' }),
    makeSale({ cart: { crepe: 1, cafe: 1 }, products: P, payment: 'especes', received: 500, eventId: 'e', now: at(21), id: 'b' }),
    makeSale({ cart: { biere: 1 }, products: P, payment: 'especes', received: 500, eventId: 'e', now: at(21), id: 'c' }),
    { ...makeSale({ cart: { sandwich: 5 }, products: P, payment: 'carte', eventId: 'e', now: at(22), id: 'd' }), cancelled: true },
  ];
  const b = summarize(sales);
  assert.equal(b.total, 500 + 350 + 250);
  assert.equal(b.count, 3);
  assert.equal(b.items, 5);
  assert.equal(b.products[0].id, 'biere');
  assert.equal(b.products[0].qty, 3);
  assert.equal(b.peakHour, 21);
  assert.equal(b.byPayment.carte, 500);
  assert.equal(b.byPayment.especes, 600);
});

test('bilan vide', () => {
  const b = summarize([]);
  assert.equal(b.total, 0);
  assert.equal(b.average, 0);
  assert.equal(b.peakHour, null);
});

test('export tableur', () => {
  const s = makeSale({ cart: { biere: 2, chips: 1 }, products: P, payment: 'carte', eventId: 'e', now: new Date(2027, 0, 17, 20, 41).getTime(), id: 'v' });
  const csv = salesToCSV([s], [{ id: 'e', name: 'Loto; 2027' }]);
  const lines = csv.replace('\ufeff', '').split('\r\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[1], '17/01/2027;20:41;"Loto; 2027";;v;Chips;1;1,00;1,00;Carte;');
});

// ---------- cumul de deux appareils ----------
const IPH = { id: 'dA', name: 'iPhone du club' }, TAB = { id: 'dB', name: 'Tablette du bar' };
const at = m => new Date(2027, 0, 17, 20, m).getTime();
function twoDevices() {
  const local = { events: [{ id: 'eA', name: 'Loto', date: '2027-01-17' }], sales: [
    makeSale({ cart: { biere: 2 }, products: P, payment: 'carte', eventId: 'eA', device: IPH, now: at(1) }),
    makeSale({ cart: { cafe: 1 }, products: P, payment: 'carte', eventId: 'eA', device: IPH, now: at(5) }),
  ] };
  const tabSales = [
    makeSale({ cart: { crepe: 2 }, products: P, payment: 'especes', received: 500, eventId: 'eB', device: TAB, now: at(2) }),
    makeSale({ cart: { soda: 1 }, products: P, payment: 'carte', eventId: 'eB', device: TAB, now: at(3) }),
  ];
  const file = exportFile({ sales: tabSales, events: [{ id: 'eB', name: 'loto ', date: '2027-01-17' }, { id: 'eZ', name: 'Autre', date: '2027-01-10' }], device: TAB, now: at(30) });
  return { local, file };
}

test('les identifiants de vente portent l\'appareil', () => {
  const s = makeSale({ cart: { eau: 1 }, products: P, payment: 'carte', eventId: 'e', device: TAB, now: 0 });
  assert.ok(s.id.startsWith('dB-'));
  assert.deepEqual(s.device, TAB);
});

test('fusion : la soirée de la tablette rejoint le Loto de l\'iPhone', () => {
  const { local, file } = twoDevices();
  assert.equal(file.events.length, 1);            // seul l'événement utilisé part
  const r = planMerge(local, JSON.parse(JSON.stringify(file)));
  assert.equal(r.add.length, 2);
  assert.equal(r.addTotal, 500 + 200);
  assert.equal(r.linked.length, 1);
  assert.equal(r.created.length, 0);
  assert.equal(r.sales.length, 4);
  assert.ok(r.sales.every(s => s.eventId === 'eA'));
  const b = summarize(r.sales.filter(s => s.eventId === 'eA'));
  assert.equal(b.total, 500 + 100 + 500 + 200);
  assert.deepEqual(b.devices.map(d => [d.name, d.total]), [['Tablette du bar', 700], ['iPhone du club', 600]]);
});

test('réimporter le même fichier ne crée aucun doublon', () => {
  const { local, file } = twoDevices();
  const once = planMerge(local, file);
  const twice = planMerge({ events: once.events, sales: once.sales }, file);
  assert.equal(twice.add.length, 0);
  assert.equal(twice.same, 2);
  assert.equal(twice.sales.length, 4);
});

test('une annulation faite après coup sur l\'autre appareil est reprise', () => {
  const { local, file } = twoDevices();
  const once = planMerge(local, file);
  const f2 = { ...file, sales: file.sales.map((s, i) => (i === 0 ? { ...s, cancelled: true, updatedAt: at(40) } : s)) };
  const r = planMerge({ events: once.events, sales: once.sales }, f2);
  assert.equal(r.update.length, 1);
  assert.equal(r.sales.find(s => s.id === file.sales[0].id).cancelled, true);
});

test('un événement inconnu est créé, pas mélangé', () => {
  const { local } = twoDevices();
  const file = exportFile({ sales: [makeSale({ cart: { eau: 1 }, products: P, payment: 'carte', eventId: 'eT', device: TAB, now: at(9) })], events: [{ id: 'eT', name: 'Tournoi', date: '2027-02-06' }], device: TAB });
  const r = planMerge(local, file);
  assert.equal(r.created.length, 1);
  assert.equal(r.sales.find(s => s.eventId === 'eT').device.name, 'Tablette du bar');
});

test('un fichier étranger est refusé', () => {
  assert.throws(() => planMerge({ events: [], sales: [] }, { app: 'autre' }), /caisse ATC/);
});

test('matchEvent ignore majuscules et accents', () => {
  assert.equal(matchEvent([{ id: 'a', name: 'Tournoi été', date: '2027-07-01' }], { id: 'b', name: 'TOURNOI ETE', date: '2027-07-01' }).id, 'a');
  assert.equal(matchEvent([{ id: 'a', name: 'Loto', date: '2027-01-17' }], { id: 'b', name: 'Loto', date: '2027-01-18' }), null);
});

test('une tuile par ticket : un seul Sandwich', () => {
  assert.equal(P.filter(p => /sandwich|jambon/i.test(p.name)).length, 1);
  assert.equal(P.find(p => p.id === 'sandwich').price, 300);
});

const noLoto = r => ({ ...r, products: r.products.filter(p => p.cat !== 'loto') });
test('migration : les deux sandwichs deviennent Sandwich, le panier suit', () => {
  const old = [{ id: 'chips', name: 'Chips', price: 100, cat: 'miam' }, { id: 'jb', name: 'Jambon beurre', price: 320, cat: 'miam', icon: 'jb' }, { id: 'jf', name: 'Jambon fromage', price: 300, cat: 'miam', icon: 'jf' }, { id: 'eau', name: 'Eau', price: 100, cat: 'boissons' }];
  const r = noLoto(migrateCatalog(old, { jb: 1, jf: 2, eau: 1 }));
  assert.deepEqual(r.products.map(p => p.id), ['chips', 'sandwich', 'eau']);
  assert.equal(r.products[1].price, 320);          // garde le prix réglé sur l'appareil
  assert.deepEqual(r.cart, { eau: 1, sandwich: 3 });
  const again = noLoto(migrateCatalog(r.products, r.cart));  // rien ne bouge la deuxième fois
  assert.deepEqual(again.products, r.products);
});

test('migration : un catalogue déjà modifié (un seul sandwich) n\'est pas touché', () => {
  const custom = [{ id: 'jb', name: 'Jambon beurre', price: 300, cat: 'miam' }];
  assert.deepEqual(noLoto(migrateCatalog(custom, {})).products, custom);
});

test('catalogue = les 8 tickets imprimés du club, plus le hot-dog', () => {
  assert.deepEqual(P.map(p => [p.name, p.price]), [['Sandwich', 300], ['Hot-dog', 300], ['Chips', 100], ['Crêpe', 250], ['Gâteau', 100], ['Boisson', 200], ['Bière', 250], ['Eau', 100], ['Café', 100], ['Carton supplémentaire', 200], ['Carton partie spéciale', 500]]);
});

test('migration v3 : crêpes réunies, hot-dog gardé, noms des tickets', () => {
  const v2 = [
    { id: 'chips', name: 'Chips', price: 100, cat: 'miam', icon: 'chips' },
    { id: 'hotdog', name: 'Hot-dog', price: 300, cat: 'miam', icon: 'hotdog' },
    { id: 'sandwich', name: 'Sandwich', price: 300, cat: 'miam', icon: 'jb' },
    { id: 'cs', name: 'Crêpe sucre', price: 200, cat: 'douceurs', icon: 'cs' },
    { id: 'cn', name: 'Crêpe nutella / confiture', price: 250, cat: 'douceurs', icon: 'cn' },
    { id: 'gateau', name: 'Gâteau (part)', price: 100, cat: 'douceurs', icon: 'gateau' },
    { id: 'biere', name: 'Bière blonde', price: 250, cat: 'boissons', icon: 'biere' },
    { id: 'eau', name: 'Eau 50 cl', price: 100, cat: 'boissons', icon: 'eau' },
    { id: 'soda', name: 'Soda', price: 200, cat: 'boissons', icon: 'soda' },
    { id: 'cafe', name: 'Café', price: 100, cat: 'boissons', icon: 'cafe' },
  ];
  const r = migrateCatalog(v2, { cs: 1, cn: 2, hotdog: 1, soda: 1 }, 2);
  const onSale = r.products.filter(p => !p.off);
  assert.deepEqual(onSale.map(p => p.name).sort(), P.map(p => p.name).sort());
  assert.deepEqual(r.products.slice(-2).map(p => p.id), ['carton', 'carton-sp']);   // à la fin
  assert.equal(r.products.find(p => p.id === 'crepe').price, 250);
  assert.ok(!r.products.find(p => p.id === 'hotdog').off);
  assert.deepEqual(r.cart, { hotdog: 1, soda: 1, crepe: 3 });
  assert.deepEqual(migrateCatalog(r.products, r.cart, 2).products, r.products);
});

test('migration v3 : un nom modifié à la main est gardé', () => {
  const mine = [{ id: 'biere', name: 'Bière ATC', price: 300, cat: 'boissons' }];
  assert.deepEqual(noLoto(migrateCatalog(mine, {}, 2)).products, mine);
});

test('migration v4 : les cartons arrivent une seule fois, à la fin', () => {
  const mine = [{ id: 'biere', name: 'Bière', price: 250, cat: 'boissons' }];
  const r = migrateCatalog(mine, {}, 3);
  assert.deepEqual(r.products.map(p => p.id), ['biere', 'carton', 'carton-sp']);
  assert.deepEqual(migrateCatalog(r.products, {}, 3).products, r.products);
});
