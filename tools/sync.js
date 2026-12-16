// GitHub Actions에서 1시간마다 실행: 구글 시트의 최신 설정으로 index.html / edit.html을 다시 만들고,
// 카톡 미리보기 정보(제목·설명·사진)가 바뀌었으면 og.jpg를 다시 만들도록 표시한다.
const fs = require('fs'), { execFileSync } = require('child_process');
const API = fs.readFileSync('tools/api.txt', 'utf8').trim();
const BASE = fs.readFileSync('tools/base.txt', 'utf8').trim();
(async () => {
  const r = await fetch(API + '?type=config', { redirect: 'follow' });
  const j = await r.json();
  const cfg = j.config || JSON.parse(fs.readFileSync('tools/sample-config.json', 'utf8'));
  fs.writeFileSync('/tmp/config.json', JSON.stringify(cfg));
  execFileSync('node', ['tools/build.js', 'tools/editor.html', '/tmp/config.json', '.', BASE, API], { stdio: 'inherit' });
  const now = fs.readFileSync('og-src.json', 'utf8');
  const prev = fs.existsSync('og-meta.json') ? fs.readFileSync('og-meta.json', 'utf8') : '';
  const needOg = now !== prev || !fs.existsSync('og.jpg');
  if (!needOg) fs.unlinkSync('og-src.json');
  // 저장소가 60일 넘게 조용하면 GitHub이 예약 작업을 멈추므로, 매달 1일에 기록을 하나 남긴다
  const d = new Date();
  if (d.getUTCDate() === 1 && d.getUTCHours() === 0) fs.writeFileSync('.keepalive', d.toISOString() + '\n');
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `og=${needOg ? 1 : 0}\n`);
  console.log('og needed:', needOg);
})().catch(e => { console.error(e); process.exit(1); });
