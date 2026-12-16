// dist/og-src.json → dist/og.jpg (1200x630, 카카오톡 미리보기용)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const out = process.argv[2]; const o = JSON.parse(fs.readFileSync(path.join(out, 'og-src.json'), 'utf8'));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const img = o.img ? (/^https:/.test(o.img) ? o.img : 'file://' + path.resolve(out, o.img)) : null;
const font = 'file://' + path.resolve(out, 'fonts/NanumBarunpenB.woff2');
const bg = img ? `url("${img}") center/cover` : `linear-gradient(160deg, ${o.point}, #3b3533)`;
const page = `<html><head><style>@font-face{font-family:BP;src:url(${font})}</style></head><body style="margin:0"><div style="width:1200px;height:630px;background:${bg};position:relative;font-family:BP,'Noto Sans CJK KR',sans-serif">
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.35),rgba(0,0,0,0) 35%)"></div>
<div style="position:absolute;left:0;right:0;top:46px;text-align:center;color:#fff;font-size:44px;font-weight:700;letter-spacing:.2em;text-shadow:0 2px 12px rgba(0,0,0,.35)">${esc(o.names[0])}&nbsp;&nbsp;<span style="font-family:serif;font-style:italic;font-weight:400">&amp;</span>&nbsp;&nbsp;${esc(o.names[1])}</div>
${img ? '' : `<div style="position:absolute;left:0;right:0;bottom:60px;text-align:center;color:rgba(255,255,255,.85);font-size:30px">${esc(o.desc)}</div>`}
</div></body></html>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  const tmp = path.resolve(out, 'og-tmp.html'); fs.writeFileSync(tmp, page); await p.goto('file://' + tmp, { waitUntil: 'networkidle' }); fs.unlinkSync(tmp); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(out, 'og.jpg'), type: 'jpeg', quality: 86 });
  await b.close(); fs.renameSync(path.join(out, 'og-src.json'), path.join(out, 'og-meta.json')); console.log('og.jpg done');
})();
