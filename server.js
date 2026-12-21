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
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

let hibas = 0;
setInterval(() => (hibas = 0), 15 * 60000).unref();

// Jelszókérés: a felhasználónév bármi lehet
function vedett(req, res, next) {
  if (req.method === 'POST' && req.get('sec-fetch-site') === 'cross-site') return res.sendStatus(403);
  if (hibas >= 20) return res.status(429).send('Túl sok próbálkozás, várj 15 percet.');
  const adat = Buffer.from((req.headers.authorization || '').split(' ')[1] || '', 'base64').toString();
  if (adat.slice(adat.indexOf(':') + 1) === JELSZO) return next();
  if (adat) hibas++;
  res.set('WWW-Authenticate', 'Basic realm="Admin", charset="UTF-8"').status(401).send('Jelszó szükséges.');
}

async function oldal(admin) {
  const { resources } = await cloud.api.resources({ type: 'upload', prefix: 'kepfal/', max_results: 500 });
  const kepek = resources
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(k => `<figure><a href="${k.secure_url}"><img src="${k.secure_url}" alt="Feltöltött kép" loading="lazy"></a>${
      admin ? `<form method="post" action="/admin/torles"><input type="hidden" name="id" value="${k.public_id}"><button>Törlés</button></form>` : ''
    }</figure>`)
    .join('');
  return `<!doctype html><html lang="hu"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Képfal</title>
<style>:root{color-scheme:light dark}body{font-family:system-ui;max-width:70rem;margin:auto;padding:1rem}
.fal{columns:16rem}figure{margin:0 0 1rem;break-inside:avoid}img{width:100%}button,input{font:inherit;padding:.4rem}</style>
<h1>Képfal</h1>
${admin
  ? `<form method="post" action="/admin" enctype="multipart/form-data"><input type="file" name="kep" accept="image/*" required> <button>Feltöltés</button></form><p><a href="/">Vissza a képekhez</a></p>`
  : '<p><a href="/admin">Rendszergazda</a></p>'}
<div class="fal">${kepek || 'Még nincs kép.'}</div></html>`;
}

app.get('/', async (req, res) => res.send(await oldal(false)));
app.get('/admin', vedett, async (req, res) => res.send(await oldal(true)));

app.post('/admin', vedett, upload.single('kep'), (req, res, next) => {
  if (!req.file) return res.redirect('/admin');
  cloud.uploader
    .upload_stream(
      { public_id: 'kepfal/' + Date.now(), allowed_formats: ['jpg', 'png', 'gif', 'webp'] },
      hiba => (hiba ? next(hiba) : res.redirect('/admin')))
    .end(req.file.buffer);
});

app.post('/admin/torles', vedett, async (req, res) => {
  await cloud.uploader.destroy(String(req.body.id), { invalidate: true });
  res.redirect('/admin');
});

app.use((hiba, req, res, next) => {
  console.error(hiba);
  res.status(500).send('Nem sikerült (csak JPG, PNG, GIF, WEBP, max. 10 MB). <a href="/">Vissza</a>');
});

app.listen(process.env.PORT || 3000);
