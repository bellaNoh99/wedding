/**
 * 모바일청첩장 서버 (구글 시트 + Apps Script)
 * - 청첩장 설정 저장/불러오기, 사진 업로드, RSVP, 방명록
 * 배포: 배포 > 새 배포 > 웹 앱 / 실행: 나 / 액세스: 모든 사용자
 */
const RSVP_HEAD = ['받은 시각', '구분', '참석 여부', '성함', '인원', '식사', '전하실 말'];
const GB_HEAD = ['id', '작성 시각', '이름', '메시지', '비밀번호(암호화)', '상태'];
const CFG_HEAD = ['설정(JSON) - 편집 화면이 관리해요. 직접 고치지 마세요', '저장 시각'];

const SHEET_ID = '1IbtuLrbn3Lmk0cS19s1KqNQEGo_R2n9mm-aaJ_-Kt0U';
function ss_() { return SpreadsheetApp.openById(SHEET_ID); }
function sheet_(name, head) {
  let s = ss_().getSheetByName(name);
  if (!s) { s = ss_().insertSheet(name); s.appendRow(head); s.setFrozenRows(1); }
  return s;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function clip_(v, n) { v = String(v == null ? '' : v).slice(0, n); return /^[=+\-@]/.test(v) ? "'" + v : v; }
function hash_(pw) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'wed:' + String(pw || ''))); }
const props_ = () => PropertiesService.getScriptProperties();

// 편집 비밀번호: 처음 한 번 정한 비밀번호만 통과. 틀리면 잠깐 지연
function isAdmin_(pw) {
  const h = props_().getProperty('ADMIN');
  if (h && pw && h === hash_(pw)) return true;
  Utilities.sleep(800);
  return false;
}
function photoFolder_() {
  const id = props_().getProperty('PHOTO_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const parent = DriveApp.getFileById(ss_().getId()).getParents().next();
  const f = parent.createFolder('청첩장 사진');
  props_().setProperty('PHOTO_FOLDER', f.getId());
  return f;
}
function readCfg_() {
  const s = sheet_('설정', CFG_HEAD);
  if (s.getLastRow() < 2) return null;
  const v = s.getRange(2, 1).getValue();
  return v ? JSON.parse(v) : null;
}

/** 권한 승인용: Apps Script 편집기에서 한 번 실행하면 시트·드라이브 권한을 승인받아요 */
function setup() {
  sheet_('참석의사', RSVP_HEAD); sheet_('방명록', GB_HEAD); sheet_('설정', CFG_HEAD);
  photoFolder_();
  const s1 = ss_().getSheetByName('시트1'); if (s1 && ss_().getSheets().length > 1 && s1.getLastRow() === 0) ss_().deleteSheet(s1);
  return 'ok';
}

function doGet(e) {
  const type = e && e.parameter && e.parameter.type;
  if (type === 'gb') {
    const rows = sheet_('방명록', GB_HEAD).getDataRange().getValues().slice(1);
    const items = rows.filter(r => r[0] && r[5] !== '삭제됨').reverse().slice(0, 300)
      .map(r => ({ id: String(r[0]), at: r[1] instanceof Date ? r[1].toISOString() : String(r[1]), name: String(r[2]), msg: String(r[3]) }));
    return out_({ ok: true, items: items });
  }
  if (type === 'config') return out_({ ok: true, config: readCfg_(), hasPw: !!props_().getProperty('ADMIN') });
  return out_({ ok: true });
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad json' }); }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    switch (b.type) {
      case 'rsvp':
        if (!b.name || !b.side || !b.att) return out_({ ok: false, error: 'missing' });
        sheet_('참석의사', RSVP_HEAD).appendRow([new Date(), clip_(b.side, 10), clip_(b.att, 10), clip_(b.name, 30), clip_(b.cnt, 10), clip_(b.meal, 10), clip_(b.memo, 300)]);
        return out_({ ok: true });
      case 'gb': {
        if (!b.name || !b.msg || !b.pw) return out_({ ok: false, error: 'missing' });
        const id = Utilities.getUuid().slice(0, 8);
        sheet_('방명록', GB_HEAD).appendRow([id, new Date(), clip_(b.name, 20), clip_(b.msg, 300), hash_(b.pw), '']);
        return out_({ ok: true, id: id });
      }
      case 'gbdel': {
        const s = sheet_('방명록', GB_HEAD), rows = s.getDataRange().getValues();
        for (let i = 1; i < rows.length; i++) if (String(rows[i][0]) === String(b.id)) {
          if (rows[i][4] !== hash_(b.pw) && !isAdmin_(b.pw)) return out_({ ok: false, error: 'pw' });
          s.getRange(i + 1, 6).setValue('삭제됨');
          return out_({ ok: true });
        }
        return out_({ ok: false, error: 'not found' });
      }
      case 'auth': {
        // 비밀번호가 아직 없으면 이번에 입력한 것으로 정한다 (처음 한 번만)
        if (!props_().getProperty('ADMIN')) {
          if (!b.pw || String(b.pw).length < 4) return out_({ ok: false, error: 'short' });
          props_().setProperty('ADMIN', hash_(b.pw));
          return out_({ ok: true, first: true });
        }
        return out_({ ok: isAdmin_(b.pw) });
      }
      case 'save': {
        if (!isAdmin_(b.pw)) return out_({ ok: false, error: 'pw' });
        const json = JSON.stringify(b.config || {});
        if (json.length > 45000) return out_({ ok: false, error: 'too big' });
        const s = sheet_('설정', CFG_HEAD);
        s.getRange(2, 1, 1, 2).setValues([[json, new Date()]]);
        return out_({ ok: true });
      }
      case 'photo': {
        if (!isAdmin_(b.pw)) return out_({ ok: false, error: 'pw' });
        const blob = Utilities.newBlob(Utilities.base64Decode(b.data), b.mime || 'image/jpeg', clip_(b.name || 'photo.jpg', 80));
        const f = photoFolder_().createFile(blob);
        f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        return out_({ ok: true, url: 'https://lh3.googleusercontent.com/d/' + f.getId() });
      }
    }
    return out_({ ok: false, error: 'unknown type' });
  } finally { lock.releaseLock(); }
}
