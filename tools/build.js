// 편집기 데이터(config.json) → 배포용 정적 사이트(dist/)
// 사용: node build.js <editor.html> <config.json> <outDir> <baseUrl> [apiUrl] [imgMap.json]
const fs = require('fs'), path = require('path');
const [editorPath, cfgPath, out, base, api = '', imgMapPath] = process.argv.slice(2);
const src = fs.readFileSync(editorPath, 'utf8');
const pick = re => { const m = src.match(re); if (!m) throw new Error('missing ' + re); return m[1]; };
const css = pick(/<style id="inv-css">([\s\S]*?)<\/style>/);
const js = pick(/<script id="inv-js">([\s\S]*?)<\/script>/);
const gf = pick(/<link id="gfonts" href="([^"]+)"/);
// 편집기의 기본값(DEF)과 합쳐서 예전에 저장된 데이터에도 새 항목이 채워지게 한다
const DEF = Function('return ' + pick(/const DEF=(\{[\s\S]*?\});\nconst LABEL/))();
const merge = (a, b) => { if (Array.isArray(a)) return Array.isArray(b) ? b.map((x, i) => i < a.length ? merge(a[i], x) : x) : a; if (a && typeof a === 'object') { const o = { ...a }; if (b && typeof b === 'object') for (const k in b) o[k] = k in a ? merge(a[k], b[k]) : b[k]; return o; } return b === undefined || (b === null && a !== null) ? a : b; };
const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const d = merge(DEF, raw);
d.order = [...new Set([...(raw.order || []), ...DEF.order])].filter(k => DEF.order.includes(k));
d.api = api;
// 편집기 asset 주소(/_blob/..)를 배포 폴더의 img/ 경로로 바꾼다
const map = imgMapPath ? JSON.parse(fs.readFileSync(imgMapPath, 'utf8')) : {};
const rw = u => (u && map[u]) || u;
d.photos = d.photos || {};
['cover', 'ending', 'share'].forEach(k => { d.photos[k] = rw(d.photos[k]); });
d.photos.gallery = (d.photos.gallery || []).map(rw);
for (const k of ['cover', 'ending', 'share']) if (d.photos[k] && d.photos[k].startsWith('/_blob/')) d.photos[k] = null;
d.photos.gallery = d.photos.gallery.filter(u => !u.startsWith('/_blob/'));

const WD = ['일', '월', '화', '수', '목', '금', '토'];
const [y, m, dd] = d.date.split('-').map(Number); const [hh, mi] = d.time.split(':').map(Number);
const dateKo = `${y}년 ${m}월 ${dd}일 ${WD[new Date(y, m - 1, dd).getDay()]}요일`;
const timeKo = `${hh < 12 ? '오전' : '오후'} ${hh % 12 || 12}시${mi ? ' ' + mi + '분' : ''}`;
const title = (d.share && d.share.title) || `${d.groom.name} ♥ ${d.bride.name} 결혼합니다`;
const desc = (d.share && d.share.desc) || `${dateKo} ${timeKo} ${d.venue.name} ${d.venue.hall}`.trim();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b = base.endsWith('/') ? base : base + '/';
const ogSrc = JSON.stringify({ title, desc, names: d.brideFirst ? [d.bride.name, d.groom.name] : [d.groom.name, d.bride.name], img: d.photos.share || d.photos.cover || null, point: d.point, bg: d.bg });
const ver = require('crypto').createHash('sha1').update(ogSrc).digest('hex').slice(0, 8);

const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="noindex,nofollow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(title)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${b}og.jpg?v=${ver}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="${b}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${esc(d.bg)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="${gf}" rel="stylesheet">
<style>html,body{margin:0;background:${esc(d.bg)}}body{-webkit-text-size-adjust:100%}.wrap{max-width:480px;margin:0 auto;min-height:100vh;box-shadow:0 0 40px rgba(0,0,0,.06)}</style>
<style>${css}</style>
</head>
<body>
<div class="wrap"><div class="inv" id="inv"></div></div>
<script id="data" type="application/json">${JSON.stringify(d).replace(/</g, '\\u003c')}</script>
<script>${js}</script>
<script>(function(){var D=JSON.parse(document.getElementById('data').textContent),W=document.querySelector('.wrap'),done=false;function go(c){if(done)return;done=true;INV.mountInv(document.getElementById('inv'),c,{live:true});W.style.visibility='';}if(!D.api)return go(D);W.style.visibility='hidden';setTimeout(function(){go(D)},4000);fetch(D.api+'?type=config').then(function(r){return r.json()}).then(function(j){if(j&&j.config){var c=j.config;c.api=D.api;document.title=c.share&&c.share.title||(c.groom.name+' \u2665 '+c.bride.name+' \uACB0\uD63C\uD569\uB2C8\uB2E4');go(c)}else go(D)}).catch(function(){go(D)});})();</script>
</body>
</html>
`;
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.writeFileSync(path.join(out, '.nojekyll'), '');
fs.writeFileSync(path.join(out, 'og-src.json'), ogSrc);
// 편집 화면 (사이트 안, 구글 시트에 저장)
const edit = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<style>html,body{margin:0;height:100%}img{max-width:100%}[hidden]{display:none!important}</style>
<script>window.SITE_API=${JSON.stringify(api)};</script>
${src.replace('<title>모바일청첩장 편집기</title>', '<title>청첩장 편집</title>')}
</html>
`;
fs.writeFileSync(path.join(out, 'edit.html'), edit);
console.log('built', out, '|', title, '|', desc);
