const express = require('express');
const multer = require('multer');
const cloud = require('cloudinary').v2; // a CLOUDINARY_URL változót magától olvassa

const JELSZO = process.env.ADMIN_PASSWORD;
if (!JELSZO || !process.env.CLOUDINARY_URL) {
  console.error('Add meg az ADMIN_PASSWORD és a CLOUDINARY_URL változót!');
  process.exit(1);
}

const app = express();
app.use(express.urlencoded({ extended: false }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 },
  // jó jelszó nélkül a fájlt be sem olvassa (a jelszó mező az űrlap elején van)
  fileFilter: (req, file, cb) => cb(null, hibas < 20 && req.body.jelszo === JELSZO) });

let hibas = 0;
setInterval(() => (hibas = 0), 15 * 60000).unref();

// Minden módosításhoz meg kell adni a jelszót, a böngésző nem jegyzi meg
function vedett(req, res, next) {
  if (hibas >= 20) return res.status(429).send('Túl sok próbálkozás, várj 15 percet.');
  if (req.body?.jelszo === JELSZO) return next();
  hibas++;
  res.status(401).send('Hibás jelszó. <a href="/admin">Vissza</a>');
}

const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

let tar = null; // 1 percig megjegyzi a listát, hogy ne fogyjon el a Cloudinary kerete
async function lista() {
  if (tar && Date.now() - tar.ido < 60000) return tar.kepek;
  const { resources } = await cloud.api.resources({ type: 'upload', prefix: 'kepfal/', context: true, max_results: 500 });
  const kepek = resources.sort((a, b) => b.created_at.localeCompare(a.created_at));
  tar = { ido: Date.now(), kepek };
  return kepek;
}

const STILUS = `
:root{color-scheme:light dark;--bg:#e9eef0;--card:#fff;--ink:#13262f;--muted:#5b7079;--accent:#1f6f8b;--on:#fff;--line:#c5d1d6}
@media(prefers-color-scheme:dark){:root{--bg:#0f1a20;--card:#182831;--ink:#e6eff2;--muted:#9bb0b9;--accent:#6cc0da;--on:#08222b;--line:#2c434e}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
main{max-width:75rem;margin:auto;padding:1.25rem}
header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:end;gap:.5rem;border-bottom:3px solid var(--accent)}
h1{margin:0;font-size:clamp(2rem,9vw,4.5rem);line-height:1.1;letter-spacing:-.04em}a{color:var(--accent)}
button,input,select,.gomb{font:inherit;padding:.5rem .8rem;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);max-width:100%;cursor:pointer;text-decoration:none}
.fo{background:var(--accent);border-color:var(--accent);color:var(--on)}.veszely{color:#d0453a}
.sor{display:flex;flex-wrap:wrap;gap:.5rem;margin:.8rem 0}.sor input[type=search]{flex:1;min-width:12rem}
.fal{columns:17rem;column-gap:1rem}
figure{margin:0 0 1rem;break-inside:avoid;background:var(--card);border-radius:12px;overflow:hidden;box-shadow:0 2px 10px #0002;transition:transform .2s}
figure:hover{transform:translateY(-3px)}figure>img{display:block;width:100%;cursor:zoom-in}
figcaption,.also{padding:.5rem .8rem;overflow-wrap:anywhere}small{color:var(--muted)}figure .sor{margin:0;padding:0 .8rem .8rem}
dialog{border:0;background:none;padding:0;max-width:96vw;text-align:center;color:#fff}dialog::backdrop{background:#000d}
#fel{position:fixed;right:1rem;bottom:1rem}
button.aktiv{background:var(--accent);color:var(--on)}figcaption button{float:right;padding:.1rem .5rem}
#jd{background:var(--card);color:var(--ink);border-radius:12px;padding:1rem}
dialog img{max-width:94vw;max-height:80vh;display:block;margin:auto}[hidden]{display:none}
@media(prefers-reduced-motion:reduce){figure{transition:none}}`;

// A böngészőben futó rész: azonnali keresés, rendezés, nagyítás lapozással
const SCRIPT = `
const fal = document.querySelector('.fal'), q = document.getElementById('q'), d = document.querySelector('dialog');
let akt = 0;
const lathato = () => [...fal.querySelectorAll('figure:not([hidden])')];
const el = id => document.getElementById(id);
let kedvencek = [], csakKedv = false;
try { kedvencek = JSON.parse(localStorage.getItem('kedvencek')) || []; } catch {}
function szur() {
  const s = q.value.trim().toLocaleLowerCase('hu'), t = el('tajolas').value, h = el('honap').value, k = el('tipus')?.value;
  for (const f of fal.querySelectorAll('figure')) f.hidden =
    !f.dataset.j.toLocaleLowerCase('hu').includes(s) || (t && f.dataset.t !== t) ||
    (h && f.dataset.h !== h) || (k && f.dataset.k !== k) || (csakKedv && !kedvencek.includes(f.dataset.id));
  el('db').textContent = lathato().length + ' kép';
  for (const b of el('cimkek').children) b.classList.toggle('aktiv', b.textContent.toLocaleLowerCase('hu') === s);
  el('kedv').classList.toggle('aktiv', csakKedv);
}
function mutat(n) {
  const l = lathato(); akt = (n + l.length) % l.length;
  d.querySelector('img').src = l[akt].dataset.url;
  d.querySelector('p').textContent = l[akt].dataset.j;
}
q.oninput = szur;
document.getElementById('rend').onclick = e => {
  fal.append(...[...fal.querySelectorAll('figure')].reverse());
  e.target.textContent = e.target.textContent === 'Legújabb elöl' ? 'Legrégebbi elöl' : 'Legújabb elöl';
};
fal.onclick = e => { if (e.target.tagName === 'IMG') { mutat(lathato().indexOf(e.target.closest('figure'))); d.showModal(); } };
d.onclick = e => {
  const l = e.target.dataset.l;
  if (l) mutat(akt + Number(l));
  else if (e.target.id === 'masol') navigator.clipboard.writeText(lathato()[akt].dataset.url)
    .then(() => e.target.textContent = 'Kimásolva!', () => e.target.textContent = 'Nem sikerült');
  else d.close();
};
// Képméret váltása, a böngésző megjegyzi
const meretek = ['17rem', '11rem', '28rem'];
let m = 0;
try { m = Number(localStorage.getItem('meret')) || 0; } catch {}
fal.style.columnWidth = meretek[m];
document.getElementById('meret').onclick = () => {
  m = (m + 1) % meretek.length; fal.style.columnWidth = meretek[m];
  try { localStorage.setItem('meret', m); } catch {}
};
document.getElementById('fel').onclick = () => scrollTo({ top: 0, behavior: 'smooth' });
// #címkék a jegyzetben: kattintásra szűr
for (const f of fal.querySelectorAll('figure')) {
  const c = f.querySelector('figcaption'), elso = c.firstChild;
  if (!f.dataset.j.includes('#') || elso.nodeType !== 3) continue;
  elso.replaceWith(...f.dataset.j.split(/(#[^\\s#]+)/).map(t => {
    if (t[0] !== '#' || t.length < 2) return document.createTextNode(t);
    const a = document.createElement('a'); a.href = '#'; a.textContent = t;
    a.onclick = e => { e.preventDefault(); q.value = t; szur(); };
    return a;
  }));
}
d.onkeydown = e => { if (e.key === 'ArrowLeft') mutat(akt - 1); if (e.key === 'ArrowRight') mutat(akt + 1); };
// Hónapok, címkék és kedvencek
const kepek = [...fal.querySelectorAll('figure')];
for (const h of [...new Set(kepek.map(f => f.dataset.h))].sort().reverse())
  el('honap').add(new Option(new Date(h + '-01').toLocaleDateString('hu-HU', { year: 'numeric', month: 'long' }), h));
for (const c of new Set(kepek.flatMap(f => f.dataset.j.toLocaleLowerCase('hu').match(/#[^\\s#]+/g) || []))) {
  const b = document.createElement('button'); b.textContent = c;
  b.onclick = () => { q.value = q.value.toLocaleLowerCase('hu') === c ? '' : c; szur(); };
  el('cimkek').append(b);
}
for (const f of kepek) {
  const b = document.createElement('button');
  const rajzol = () => { const van = kedvencek.includes(f.dataset.id); b.textContent = van ? '♥' : '♡'; b.ariaLabel = van ? 'Törlés a kedvencekből' : 'Kedvencnek jelölés'; };
  b.onclick = () => {
    kedvencek = kedvencek.includes(f.dataset.id) ? kedvencek.filter(x => x !== f.dataset.id) : [...kedvencek, f.dataset.id];
    try { localStorage.setItem('kedvencek', JSON.stringify(kedvencek)); } catch {}
    rajzol(); szur();
  };
  rajzol(); f.querySelector('figcaption').append(b);
}
el('tajolas').onchange = el('honap').onchange = szur;
if (el('tipus')) el('tipus').onchange = szur;
el('kedv').onclick = () => { csakKedv = !csakKedv; szur(); };
el('torol').onclick = () => { if (el('tipus')) el('tipus').value = ''; q.value = el('tajolas').value = el('honap').value = ''; csakKedv = false; szur(); };
// Jelszókérés minden feltöltés, mentés és törlés előtt
const jd = el('jd');
if (jd) {
  let urlap;
  document.addEventListener('submit', e => {
    if (e.target.method !== 'post') return;
    e.preventDefault(); urlap = e.target;
    jd.querySelector('p').textContent = urlap.dataset.kerdes || 'Add meg a rendszergazda jelszót.';
    el('jm').value = ''; jd.returnValue = ''; jd.showModal();
  });
  jd.onclose = () => {
    if (jd.returnValue !== 'ok') return;
    const h = urlap.querySelector('[name=jelszo]') || Object.assign(document.createElement('input'), { type: 'hidden', name: 'jelszo' });
    h.value = el('jm').value; el('jm').value = '';
    urlap.prepend(h); urlap.submit();
  };
}
szur();`;

// Játékbeli (RP) okmánytípusok
const TIPUSOK = { jogositvany: 'Jogosítvány', szemelyi: 'Személyi igazolvány', fegyver: 'Fegyvertartási engedély' };
const tipusa = k => k.context?.custom?.tipus;
const okmany = k => Object.hasOwn(TIPUSOK, tipusa(k) || '');
const opciok = (ures, valasztott) => `<option value="">${ures}</option>` + Object.entries(TIPUSOK)
  .map(([ertek, nev]) => `<option value="${ertek}"${ertek === valasztott ? ' selected' : ''}>${nev}</option>`).join('');
const tipus = v => (Object.hasOwn(TIPUSOK, v) ? v : '');

async function oldal(admin) {
  const kepek = (await lista()).map(k => {
    const j = esc(k.context?.custom?.jegyzet || '');
    const png = k.secure_url.replace('/upload/', '/upload/f_png/').replace(/\.\w+$/, '.png'); // mindenhol PNG
    const kicsi = png.replace('/upload/', '/upload/w_600,c_limit/');
    const le = '/letoltes?id=' + encodeURIComponent(k.public_id);
    const urlap = admin
      ? `<form class="sor" method="post" action="/admin/jegyzet"><input type="hidden" name="id" value="${k.public_id}"><input name="jegyzet" value="${j}" maxlength="200" placeholder="Jegyzet"><select name="tipus" aria-label="Típus">${opciok('Nincs típus', tipusa(k))}</select> <button>Mentés</button></form>
<form class="sor" method="post" action="/admin/torles" data-kerdes="Biztosan törlöd? Ezt nem lehet visszavonni."><input type="hidden" name="id" value="${k.public_id}"><button class="veszely">Törlés</button></form>`
      : '';
    const t = k.width > k.height ? 'fekvo' : k.width < k.height ? 'allo' : 'negyzet';
    return `<figure data-id="${k.public_id}" data-t="${t}" data-h="${k.created_at.slice(0, 7)}" data-k="${okmany(k) ? tipusa(k) : ''}" data-j="${j}" data-url="${png}"><img src="${kicsi}" alt="${j || 'Feltöltött kép'}" loading="lazy">
<figcaption>${j}<br><small>${new Date(k.created_at).toLocaleDateString('hu-HU')}${okmany(k) ? ' · ' + TIPUSOK[tipusa(k)] : ''}</small> · <a href="${le}">⬇ PNG letöltése</a></figcaption>${urlap}</figure>`;
  }).join('');

  return `<!doctype html><html lang="hu"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Szuperszemélyi</title><style>${STILUS}</style>
<main><header><h1>Szuperszemélyi</h1><p>${admin ? '<a href="/">Látogatói nézet</a>' : '<a href="/admin">Rendszergazda</a>'}</p></header>
${admin ? `<form class="sor" method="post" action="/admin" enctype="multipart/form-data"><input type="file" name="kep" accept="image/*" multiple required><input name="jegyzet" maxlength="200" placeholder="Jegyzet"><select name="tipus" aria-label="Típus">${opciok('Nincs típus')}</select><button class="fo">Feltöltés (max. 10 kép)</button></form>` : ''}
<div class="sor"><input type="search" id="q" placeholder="Keresés a jegyzetekben"><button id="rend">Legújabb elöl</button><button id="meret">Képméret</button></div>
<div class="sor"><select id="tipus" aria-label="Szűrés típusra">${opciok('Minden típus')}</select><select id="tajolas" aria-label="Tájolás"><option value="">Minden tájolás</option><option value="fekvo">Fekvő</option><option value="allo">Álló</option><option value="negyzet">Négyzetes</option></select>
<select id="honap" aria-label="Hónap"><option value="">Minden hónap</option></select><button id="kedv">Csak kedvencek</button><button id="torol">Szűrők törlése</button></div>
<div class="sor" id="cimkek"></div>
<p><small id="db"></small></p>
<div class="fal">${kepek}</div></main>
<dialog><img alt=""><p></p><button data-l="-1">‹ Előző</button> <button>Bezárás</button> <button data-l="1">Következő ›</button> <button id="masol">Link másolása</button></dialog>
<button id="fel" aria-label="Vissza a tetejére">↑</button>
${admin ? '<dialog id="jd"><form method="dialog"><p></p><input type="password" id="jm" autocomplete="new-password" placeholder="Jelszó" aria-label="Jelszó" required> <button value="ok" class="fo">Rendben</button> <button value="" formnovalidate>Mégse</button></form></dialog>' : ''}
<script>${SCRIPT}</script></html>`;
}

const szoveg = v => String(v || '').trim().slice(0, 200);
const adatok = b => {
  const jegyzet = szoveg(b.jegyzet);
  return { tipus: tipus(b.tipus) || 'nincs', ...(jegyzet && { jegyzet }) };
};

app.get('/', async (req, res) => res.send(await oldal(false)));
// Letöltés a szerveren át: csak valódi PNG mehet ki
app.get('/letoltes', async (req, res) => {
  const k = (await lista()).find(x => x.public_id === req.query.id);
  if (!k) return res.sendStatus(404);
  const valasz = await fetch(k.secure_url.replace('/upload/', '/upload/f_png/').replace(/\.\w+$/, '.png'));
  const adat = Buffer.from(await valasz.arrayBuffer());
  if (!valasz.ok || adat.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a')
    throw new Error('Nem PNG jött: ' + valasz.status + ' ' + valasz.headers.get('content-type'));
  res.attachment(k.public_id.split('/').pop() + '.png').send(adat);
});

app.get('/admin', async (req, res) => res.send(await oldal(true)));

app.post('/admin', upload.array('kep', 10), vedett, async (req, res) => {
  const eredmeny = await Promise.allSettled((req.files || []).map((f, i) => new Promise((ok, baj) =>
    cloud.uploader
      .upload_stream(
        { public_id: 'kepfal/' + crypto.randomUUID(), allowed_formats: ['jpg', 'png', 'gif', 'webp'],
          context: adatok(req.body) },
        hiba => (hiba ? baj(hiba) : ok()))
      .end(f.buffer))));
  tar = null;
  const rossz = eredmeny.find(e => e.status === 'rejected');
  if (rossz) throw rossz.reason;
  res.redirect('/admin');
});

app.post('/admin/torles', vedett, async (req, res) => {
  await cloud.uploader.destroy(String(req.body.id), { invalidate: true });
  tar = null;
  res.redirect('/admin');
});

app.post('/admin/jegyzet', vedett, async (req, res) => {
  // egyetlen hívás írja felül a jegyzetet és a típust
  await cloud.uploader.explicit(String(req.body.id), { type: 'upload', context: adatok(req.body) });
  tar = null;
  res.redirect('/admin');
});

app.use((hiba, req, res, next) => {
  console.error(hiba);
  res.status(500).send('Nem sikerült (csak JPG, PNG, GIF, WEBP, max. 10 MB). <a href="/">Vissza</a>');
});

app.listen(process.env.PORT || 3000);
