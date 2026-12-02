/**
 * 格鬥遊戲排行榜 API（Google Apps Script）
 * 前端：game.html 的 API_URL
 *   GET  ?action=getTop10           → { status:'success', data:[{name, score}] }
 *   POST {"name":"小明","score":5}  → { status:'success' } 或 { status:'error', message }
 *
 * 安全：暱稱只留文字（去掉 < > & " ' 和控制字元，最多 10 字）、分數必須是 1–MAX_SCORE 的整數、
 * 同一個暱稱 30 秒內只能上傳一次、全站每分鐘最多 30 次上傳；同名只保留最高分。
 * 部署步驟見 apps-script/README.md。
 */
var SHEET_NAME = '排行榜';
var MAX_SCORE = 200;          // 連勝超過這個數字視為偽造
var NAME_COOLDOWN_SEC = 30;
var GLOBAL_LIMIT_PER_MIN = 30;

function setupLeaderboard() {
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('SPREADSHEET_ID')) {
    var ss = SpreadsheetApp.create('格鬥遊戲排行榜');
    ss.getSheets()[0].setName(SHEET_NAME);
    ss.getSheets()[0].appendRow(['name', 'score', 'updated']);
    p.setProperty('SPREADSHEET_ID', ss.getId());
  }
  console.log(SpreadsheetApp.openById(p.getProperty('SPREADSHEET_ID')).getUrl());
}
function sheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Run setupLeaderboard first');
  return SpreadsheetApp.openById(id).getSheetByName(SHEET_NAME);
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function cleanName_(raw) {
  return (typeof raw === 'string' ? raw : '').replace(/[<>&"'`\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 10);
}

function validScore_(score) {
  return typeof score === 'number' && isFinite(score) && Math.floor(score) === score && score >= 1 && score <= MAX_SCORE;
}

function doGet(e) {
  if (!e || !e.parameter || e.parameter.action !== 'getTop10') return json_({ status: 'error', message: 'unknown action' });
  var rows = sheet_().getDataRange().getValues().slice(1)
    .filter(function (r) { return cleanName_(r[0]) && validScore_(r[1]); })
    .map(function (r) { return { name: cleanName_(r[0]), score: r[1] }; })
    .sort(function (a, b) { return b.score - a.score; })
    .slice(0, 10);
  return json_({ status: 'success', data: rows });
}

function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ status: 'error', message: '格式錯誤' }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json_({ status: 'error', message: '格式錯誤' });
  var name = cleanName_(body.name);
  var score = body.score;
  if (!name) return json_({ status: 'error', message: '請輸入暱稱' });
  if (/^=/.test(name)) return json_({ status: 'error', message: '暱稱不可用等號開頭' });
  if (!validScore_(score)) return json_({ status: 'error', message: '分數不合理' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return json_({ status: 'error', message: '伺服器忙碌，請再試一次' });
  try {
    var cache = CacheService.getScriptCache();
    var nameKey = 'n:' + name;
    if (cache.get(nameKey)) return json_({ status: 'error', message: '上傳太頻繁，請 30 秒後再試' });
    var minuteKey = 'g:' + Math.floor(Date.now() / 60000);
    var count = Number(cache.get(minuteKey) || 0);
    if (count >= GLOBAL_LIMIT_PER_MIN) return json_({ status: 'error', message: '目前上傳的人太多，請稍後再試' });
    cache.put(nameKey, '1', NAME_COOLDOWN_SEC);
    cache.put(minuteKey, String(count + 1), 120);
    var sh = sheet_();
    var values = sh.getDataRange().getValues();
    for (var i = 1; i < values.length; i++) {
      if (cleanName_(values[i][0]) === name) {
        if (score > Number(values[i][1])) sh.getRange(i + 1, 2, 1, 2).setValues([[score, new Date()]]);
        return json_({ status: 'success' });
      }
    }
    sh.appendRow([name, score, new Date()]);
    return json_({ status: 'success' });
  } finally {
    lock.releaseLock();
  }
}
