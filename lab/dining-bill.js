
/**
 * 分帳計算（純函式，方便測試）
 * mode 'even'：{total, people}；mode 'items'：{items:[{name, amount}], shared}
 * 回傳 {rows:[{name, amount}], subtotal, service, grand, collected, extra}
 */
function validPeople(n) { return Number.isInteger(n) && n >= 1 && n <= 100; }
function calcSplit(opts) {
    const rate = opts.service ? 0.1 : 0;
    const fix = (n) => Math.round(n * 100) / 100;
    const pay = (n) => opts.roundUp ? Math.ceil(fix(n)) : fix(n);
    let rows = [];
    let subtotal = 0;
    if (opts.mode === 'items') {
        const items = (opts.items || []).filter(p => p);
        const n = items.length;
        if (!n) return null;
        const num = (v) => Math.max(0, Number(v) || 0);
        // 自己點的：amounts 陣列（多道菜）或單一 amount
        const own = items.map(p => Array.isArray(p.amounts) ? p.amounts.reduce((s, v) => s + num(v), 0) : num(p.amount));
        // 共用的：數字＝全部人分；陣列 [{amount, who:[索引]}]，who 空的話＝全部人分
        const dishes = Array.isArray(opts.shared) ? opts.shared : [{ amount: opts.shared }];
        const share = new Array(n).fill(0);
        let sharedTotal = 0;
        dishes.forEach(d => {
            const amt = num(d && d.amount);
            if (!amt) return;
            let who = (d.who || []).filter(i => i >= 0 && i < n);
            if (!who.length) who = items.map((_, i) => i);
            who.forEach(i => { share[i] += amt / who.length; });
            sharedTotal += amt;
        });
        subtotal = own.reduce((s, v) => s + v, 0) + sharedTotal;
        rows = items.map((p, i) => ({
            name: (p.name || '').trim() || '第 ' + (i + 1) + ' 位',
            own: fix(own[i]),
            share: fix(share[i]),
            amount: pay((own[i] + share[i]) * (1 + rate))
        }));
    } else {
        const people = Number(opts.people);
        const total = Number(opts.total);
        if (!validPeople(people) || !(total > 0)) return null;
        subtotal = total;
        if (opts.roundUp) {
            const each = pay(total * (1 + rate) / people);
            rows = Array.from({ length: people }, (_, i) => ({ name: '第 ' + (i + 1) + ' 位', amount: each }));
        } else {
            // 不進位：以「分」計算，除不盡的餘數給第 1 位，加總剛好等於應付總額
            const cents = Math.round(total * (1 + rate) * 100);
            const base = Math.floor(cents / people), rem = cents - base * people;
            rows = Array.from({ length: people }, (_, i) => ({ name: '第 ' + (i + 1) + ' 位', amount: (base + (i === 0 ? rem : 0)) / 100 }));
        }
    }
    if (!(subtotal > 0)) return null;
    const service = fix(subtotal * rate);
    const grand = fix(subtotal + service);
    const collected = fix(rows.reduce((s, r) => s + r.amount, 0));
    return { rows, subtotal: fix(subtotal), service, grand, collected, extra: fix(collected - grand) };
}
window.calcSplit = calcSplit;

const $ = (id) => document.getElementById(id);
const money = (n) => '$' + Number(n).toLocaleString('zh-TW', { maximumFractionDigits: 2 });
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let mode = 'even';
let lastText = '';

let pidSeq = 0;
function addItemInput(box, value = '') {
    const inp = document.createElement('input');
    inp.className = 'input p-amt'; inp.type = 'number'; inp.inputMode = 'decimal'; inp.min = '0'; inp.step = '1';
    inp.placeholder = '0'; inp.setAttribute('aria-label', '一道菜的金額'); inp.value = value;
    box.insertBefore(inp, box.querySelector('.add-item'));
    return inp;
}

function addPerson(name = '', amounts = ['']) {
    const row = document.createElement('div');
    row.className = 'person';
    row.dataset.pid = String(++pidSeq);
    const idx = $('people-list').children.length + 1;
    row.innerHTML = '<div class="p-head"><input class="input p-name" type="text" maxlength="12" aria-label="名字" placeholder="第 ' + idx + ' 位">' +
        '<span class="p-sub">小計 $0</span><button type="button" class="icon-btn" aria-label="移除這個人">×</button></div>' +
        '<div class="p-items"><button type="button" class="add-item">＋ 再一道</button></div>';
    row.querySelector('.p-name').value = name;
    const box = row.querySelector('.p-items');
    amounts.forEach(v => addItemInput(box, v));
    box.querySelector('.add-item').addEventListener('click', () => { addItemInput(box).focus(); });
    row.querySelector('.icon-btn').addEventListener('click', () => {
        if ($('people-list').children.length > 1) { row.remove(); syncWho(); render(); }
    });
    $('people-list').appendChild(row);
    syncWho();
}

function addDish(name = '', amount = '') {
    const row = document.createElement('div');
    row.className = 'dish';
    row.dataset.who = 'all';
    row.innerHTML = '<div class="d-head"><input class="input d-name" type="text" maxlength="12" aria-label="共用項目名稱" placeholder="例如 鍋底">' +
        '<input class="input d-amt" type="number" inputmode="decimal" min="0" step="1" aria-label="共用金額" placeholder="0">' +
        '<button type="button" class="icon-btn" aria-label="移除這道">×</button></div><div class="who" role="group" aria-label="誰要分這道"></div>';
    row.querySelector('.d-name').value = name;
    row.querySelector('.d-amt').value = amount;
    row.querySelector('.icon-btn').addEventListener('click', () => { row.remove(); render(); });
    $('dish-list').appendChild(row);
    syncWho();
}

/** 依目前的人名，重畫每道共用菜的「誰要分」按鈕（用 pid 記住選擇，刪人不會錯位） */
function syncWho() {
    const people = [...document.querySelectorAll('.person')].map((r, i) => ({ pid: r.dataset.pid, name: r.querySelector('.p-name').value.trim() || '第 ' + (i + 1) + ' 位' }));
    document.querySelectorAll('.dish').forEach(d => {
        const sel = d.dataset.who === 'all' ? null : new Set(d.dataset.who.split(',').filter(Boolean));
        const box = d.querySelector('.who'); box.innerHTML = '';
        people.forEach(p => {
            const b = document.createElement('button');
            b.type = 'button'; b.textContent = p.name; b.dataset.pid = p.pid;
            b.setAttribute('aria-pressed', String(!sel || sel.has(p.pid)));
            b.addEventListener('click', () => {
                b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
                const on = [...box.querySelectorAll('button[aria-pressed="true"]')].map(x => x.dataset.pid);
                d.dataset.who = on.length === people.length ? 'all' : on.join(',');
                render();
            });
            box.appendChild(b);
        });
    });
}

function readOpts() {
    const persons = [...document.querySelectorAll('.person')];
    const pids = persons.map(r => r.dataset.pid);
    return {
        mode,
        total: $('total').value,
        people: $('people').value,
        items: persons.map(r => ({ name: r.querySelector('.p-name').value, amounts: [...r.querySelectorAll('.p-amt')].map(i => i.value) })),
        shared: [...document.querySelectorAll('.dish')].map(d => ({
            amount: d.querySelector('.d-amt').value,
            who: d.dataset.who === 'all' ? [] : d.dataset.who.split(',').filter(Boolean).map(pid => pids.indexOf(pid)).filter(i => i >= 0)
        })),
        service: $('service').checked,
        roundUp: $('roundup').checked
    };
}

function render() {
    const opts = readOpts();
    document.querySelectorAll('.person').forEach((row, i) => {
        const sum = opts.items[i].amounts.reduce((t, v) => t + (Math.max(0, Number(v) || 0)), 0);
        row.querySelector('.p-sub').textContent = '小計 ' + money(sum);
    });
    const r = calcSplit(opts);
    const payer = $('payer').value.trim();
    if (!r) {
        const badPeople = mode === 'even' && $('people').value !== '' && !validPeople(Number($('people').value));
        $('result-body').innerHTML = '<p class="muted">' + (badPeople ? '人數要是 1 到 100 的整數喔。' : mode === 'even' ? '輸入總金額和人數（至少 1 人）。' : '輸入每個人點的金額。') + '</p>';
        $('copy').disabled = true; $('share').hidden = true; lastText = '';
        return;
    }
    const same = r.rows.every(x => x.amount === r.rows[0].amount);
    let html = '';
    if (same) {
        html += '<p class="muted" style="font-size:14px">每人付</p><p class="big">' + money(r.rows[0].amount) + '</p>' +
            '<p class="muted" style="margin-top:6px;font-size:14px">共 ' + r.rows.length + ' 人</p>';
    } else {
        html += '<ul class="lines">' + r.rows.map(x => '<li><span>' + esc(x.name) + (x.share ? '<small>自己 ' + money(x.own) + ' ＋ 共用 ' + money(x.share) + '</small>' : '') + '</span><b>' + money(x.amount) + '</b></li>').join('') + '</ul>';
    }
    html += '<hr><ul class="lines muted">' +
        '<li><span>餐點金額</span><span>' + money(r.subtotal) + '</span></li>' +
        (r.service ? '<li><span>服務費 10%</span><span>' + money(r.service) + '</span></li>' : '') +
        '<li><span>應付總額</span><span>' + money(r.grand) + '</span></li>' +
        (r.extra > 0 ? '<li><span>進位後多收（可當零錢／小費）</span><span>' + money(r.extra) + '</span></li>' : '') +
        '</ul>';
    if (payer) html += '<p style="margin-top:12px;font-weight:700">請把錢轉給 ' + esc(payer) + ' 🙏</p>';
    $('result-body').innerHTML = html;

    const lines = ['🧾 聚餐分帳', '應付總額 ' + money(r.grand) + (r.service ? '（含 10% 服務費）' : '')];
    if (same) lines.push('每人 ' + money(r.rows[0].amount) + ' × ' + r.rows.length + ' 人');
    else r.rows.forEach(x => lines.push('・' + x.name + '：' + money(x.amount)));
    if (payer) lines.push('請轉給 ' + payer);
    lines.push('', '用這個算的 👉 https://austenjuan2222.github.io/my-website/table.html#bill');
    lastText = lines.join('\n');
    $('copy').disabled = false;
    $('share').hidden = !navigator.share;
}

document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
    mode = b.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    $('even-form').classList.toggle('hidden', mode !== 'even');
    $('items-form').classList.toggle('hidden', mode !== 'items');
    render();
}));
$('add-person').addEventListener('click', () => { addPerson(); $('people-list').lastElementChild.querySelector('.p-name').focus(); });
$('add-dish').addEventListener('click', () => { addDish(); $('dish-list').lastElementChild.querySelector('.d-amt').focus(); });
document.addEventListener('input', render);
document.getElementById('bill').addEventListener('change', render);

$('copy').addEventListener('click', async () => {
    if (!lastText) return;
    let ok = false;
    try { await navigator.clipboard.writeText(lastText); ok = true; } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = lastText; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
        ta.remove();
    }
    $('copy-status').textContent = ok ? '已複製，貼到 LINE 群組就好了 ✅' : '無法自動複製，請手動選取上面的文字。';
    if (ok && window.gtag) gtag('event', 'split_copy', { mode });
});
$('share').addEventListener('click', () => {
    navigator.share({ title: '聚餐分帳', text: lastText }).catch(() => {});
});

// 記住上次的人數、服務費、進位設定（只存在這台瀏覽器）
const PREF = 'split-prefs';
try {
    const p = JSON.parse(localStorage.getItem(PREF) || 'null');
    if (p) { if (validPeople(p.people)) $('people').value = p.people; $('service').checked = !!p.service; $('roundup').checked = p.roundUp !== false; }
} catch (e) { /* 無痕模式 */ }
document.getElementById('bill').addEventListener('change', () => {
    try { localStorage.setItem(PREF, JSON.stringify({ people: Number($('people').value), service: $('service').checked, roundUp: $('roundup').checked })); } catch (e) { /* 存不了就算了 */ }
});
// 聚餐協商桌帶入估算，仍可依實際帳單修改。
const sharedPlan = new URLSearchParams(location.search);
const sharedPeople = Number(sharedPlan.get('people'));
const sharedTotal = Number(sharedPlan.get('total'));
if (sharedPlan.has('people') && validPeople(sharedPeople)) $('people').value = sharedPeople;
if (sharedPlan.has('total') && Number.isFinite(sharedTotal) && sharedTotal > 0 && sharedTotal <= 80000) $('total').value = sharedTotal;
for (let i = 0; i < 3; i++) addPerson();
addDish();
document.getElementById('people-list').addEventListener('input', (e) => { if (e.target.classList.contains('p-name')) syncWho(); });
render();

window.addEventListener('dining-bill',event=>{const {names,total}=event.detail;mode='even';document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode==='even')));$('even-form').classList.remove('hidden');$('items-form').classList.add('hidden');$('people').value=names.length;$('total').value=total;$('people-list').replaceChildren();$('dish-list').replaceChildren();names.forEach(name=>addPerson(name));addDish();render();$('total').focus();});

// 2026-12-21 新版收據：日期、更新動畫、存成圖片
(() => {
    const date = $('receipt-date');
    if (date) date.textContent = new Date().toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
    const body = $('result-body'), save = $('save-receipt');
    if (!body || !save) return;
    let last = '';
    new MutationObserver(() => {
        save.disabled = !lastText;
        if (lastText === last) return;
        last = lastText;
        body.classList.remove('pop'); void body.offsetWidth; body.classList.add('pop');
    }).observe(body, { childList: true, subtree: true });
    save.addEventListener('click', () => {
        if (!lastText) return;
        const lines = lastText.split('\n').filter(l => !l.startsWith('用這個算的'));
        const W = 720, pad = 56, lh = 46;
        const c = document.createElement('canvas');
        c.width = W * 2; c.height = (250 + lines.length * lh) * 2;
        const x = c.getContext('2d'); x.scale(2, 2);
        const H = c.height / 2;
        x.fillStyle = '#f5efe4'; x.fillRect(0, 0, W, H);
        x.fillStyle = '#fffdf8'; x.fillRect(28, 28, W - 56, H - 56);
        x.fillStyle = '#1d1a16'; x.textAlign = 'center';
        x.font = '900 30px "Noto Serif TC", serif'; x.fillText('COMMON TABLE', W / 2, 96);
        x.font = '600 14px ui-monospace, monospace'; x.fillStyle = '#776c5e';
        x.fillText('RECEIPT · ' + (date ? date.textContent : ''), W / 2, 124);
        x.setLineDash([6, 6]); x.strokeStyle = '#1d1a1640'; x.lineWidth = 2;
        x.beginPath(); x.moveTo(pad, 150); x.lineTo(W - pad, 150); x.stroke();
        x.textAlign = 'left';
        lines.forEach((l, i) => {
            const y = 200 + i * lh;
            x.fillStyle = i === 0 ? '#c63b23' : '#1d1a16';
            x.font = (i === 0 ? '800 26px ' : '500 22px ') + 'system-ui, "PingFang TC", "Microsoft JhengHei", sans-serif';
            x.fillText(l, pad, y, W - pad * 2);
        });
        x.textAlign = 'center'; x.font = '500 13px ui-monospace, monospace'; x.fillStyle = '#776c5e';
        x.fillText('austenjuan2222.github.io/my-website/table.html', W / 2, H - 50);
        c.toBlob(blob => {
            if (!blob) { $('copy-status').textContent = '無法產生圖片，請改用複製結果。'; return; }
            const url = URL.createObjectURL(blob), a = document.createElement('a');
            a.href = url; a.download = '聚餐分帳.png'; a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            $('copy-status').textContent = '收據圖片已下載 ✅';
        }, 'image/png');
    });
})();
