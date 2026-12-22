
const $ = (id) => document.getElementById(id);
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const PHOTON = 'https://photon.komoot.io/reverse';
const KIND_LABEL = { restaurant: '餐廳', fast_food: '小吃速食', food_court: '美食街', cafe: '咖啡甜點', ice_cream: '冰品甜點' };
const CUISINE = { chinese: '中式', taiwanese: '台式', japanese: '日式', korean: '韓式', ramen: '拉麵', noodle: '麵食', burger: '漢堡', pizza: '披薩', italian: '義式', thai: '泰式', vietnamese: '越式', indian: '印度', american: '美式', coffee_shop: '咖啡', sushi: '壽司', hot_pot: '火鍋', bubble_tea: '手搖飲', breakfast: '早餐', dumpling: '水餃', vegetarian: '素食', chicken: '炸雞', seafood: '海鮮', curry: '咖哩', western: '西式' };
const state = { places: [], origin: null, radius: 500, kind: 'all', excluded: new Set(), source: 'none', custom: [], current: null };

function distance(a, b) {
    const R = 6371000, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}

function kindOf(amenity) {
    if (amenity === 'restaurant') return 'restaurant';
    if (amenity === 'cafe' || amenity === 'ice_cream') return 'cafe';
    return 'fast_food';
}

function withTimeout(ms) { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; }

/** Photon（komoot）：很快，但最多回傳最近的 50 家 */
async function fetchPhoton(lat, lon) {
    const tags = ['restaurant', 'fast_food', 'food_court', 'cafe', 'ice_cream'].map(t => '&osm_tag=amenity:' + t).join('');
    const res = await fetch(PHOTON + '?lat=' + lat + '&lon=' + lon + '&radius=1&limit=50' + tags, { signal: withTimeout(10000) });
    if (!res.ok) throw new Error('Photon HTTP ' + res.status);
    const data = await res.json();
    return (data.features || []).map(f => {
        const p = f.properties || {}, c = (f.geometry || {}).coordinates;
        const name = (p.name || '').trim();
        if (!c || !name) return null;
        const pt = { lat: c[1], lon: c[0] };
        return { name, lat: pt.lat, lon: pt.lon, amenity: p.osm_value, kind: kindOf(p.osm_value), cuisine: [], dist: distance({ lat, lon }, pt) };
    }).filter(Boolean);
}

/** Overpass：資料最完整（1 km 內全部），但公用伺服器常滿載，所以兩台同時問、誰先成功用誰 */
async function fetchOverpass(lat, lon) {
    const q = '[out:json][timeout:12];nwr(around:1000,' + lat + ',' + lon + ')["amenity"~"^(restaurant|fast_food|food_court|cafe|ice_cream)$"]["name"];out center 300;';
    const one = async (url) => {
        const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: withTimeout(12000) });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        return (data.elements || []).map(el => {
            const p = el.type === 'node' ? { lat: el.lat, lon: el.lon } : el.center;
            const t = el.tags || {};
            const name = (t['name:zh'] || t.name || '').trim();
            if (!p || !name) return null;
            const cuisine = (t.cuisine || '').split(';').map(c => CUISINE[c.trim()]).filter(Boolean);
            return { name, lat: p.lat, lon: p.lon, amenity: t.amenity, kind: kindOf(t.amenity), cuisine, dist: distance({ lat, lon }, p) };
        }).filter(Boolean);
    };
    return Promise.any(OVERPASS.map(one));
}

/** 合併兩邊資料：同名且相距 80 m 內視為同一家，保留資訊較多的那筆 */
function mergePlaces(...lists) {
    const out = [];
    lists.flat().forEach(p => {
        const dup = out.find(o => o.name === p.name && distance(o, p) < 80);
        if (!dup) out.push(p);
        else if ((p.cuisine || []).length > (dup.cuisine || []).length) Object.assign(dup, p);
    });
    return out.sort((a, b) => a.dist - b.dist);
}

function pool() {
    if (state.source === 'custom') return state.custom.filter(p => !state.excluded.has(p.name));
    return state.places.filter(p => p.dist <= state.radius && (state.kind === 'all' || p.kind === state.kind) && !state.excluded.has(p.name));
}

function setStatus(msg, err) { $('lunch-status').textContent = msg; $('lunch-status').classList.toggle('err', !!err); }
const walk = (m) => Math.max(1, Math.round(m / 80));

function renderList() {
    if (state.source !== 'osm') { $('nearby-panel').hidden = true; return; }
    const inRange = state.places.filter(p => p.dist <= state.radius && (state.kind === 'all' || p.kind === state.kind));
    $('nearby-panel').hidden = false;
    $('count').textContent = '（' + inRange.length + ' 家）';
    $('list').innerHTML = '';
    inRange.forEach(p => {
        const li = document.createElement('li');
        if (state.excluded.has(p.name)) li.className = 'out';
        const btn = document.createElement('button'); btn.type = 'button';
        btn.disabled = state.excluded.has(p.name);
        if (state.current && state.current.name === p.name) btn.setAttribute('aria-current', 'true');
        const a = document.createElement('span'); a.textContent = p.name;
        const k = document.createElement('small'); k.textContent = KIND_LABEL[p.amenity] || '餐飲';
        const b = document.createElement('span'); b.textContent = Math.round(p.dist) + ' m';
        a.append(k); btn.append(a, b);
        btn.setAttribute('aria-label', '選 ' + p.name + '，' + Math.round(p.dist) + ' 公尺');
        btn.addEventListener('click', () => {
            showPick(p); renderList();
            if (innerWidth < 900) $('lunch-result').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        });
        li.append(btn); $('list').appendChild(li);
    });
    const n = pool().length;
    $('draw').disabled = n === 0;
    publish(inRange);
    if (!inRange.length && state.loadingMore) setStatus('正在搜尋更多店家…');
    else if (!inRange.length) setStatus('這個範圍內沒找到符合的店，試試把距離拉大或改成「都可以」。', true);
    else setStatus('找到 ' + inRange.length + ' 家，按「幫我選」或直接點清單裡的一家！' + (state.loadingMore ? '（正在補更遠的店…）' : ''));
}

/** 把定位找到、目前範圍內（且沒被「不要這家」排除）的店交給第 02 步比對。OSM 沒有價格，料理標示也常缺，照實交出去不補猜。 */
function publish(inRange) {
    const list = inRange.filter(p => !state.excluded.has(p.name)).map(p => ({
        name: p.name.slice(0, 60), type: (p.cuisine || []).join('、').slice(0, 60), typeKnown: (p.cuisine || []).length > 0,
        kind: KIND_LABEL[p.amenity] || '餐飲', cost: null, walk: Math.min(120, walk(p.dist)), dist: Math.round(p.dist), lat: p.lat, lon: p.lon, source: 'nearby'
    }));
    window.dispatchEvent(new CustomEvent('dining-nearby-places', { detail: { places: list, radius: state.radius, loading: !!state.loadingMore } }));
}

function showPick(p) {
    state.current = p;
    $('use-for-group').disabled=false;
    $('pick-name').textContent = p.name;
    const tags = $('pick-tags'); tags.innerHTML = '';
    const add = (t) => { const s = document.createElement('span'); s.className = 'tag'; s.textContent = t; tags.appendChild(s); };
    if (p.dist != null) { add('📍 ' + Math.round(p.dist) + ' m'); add('🚶 約 ' + walk(p.dist) + ' 分鐘'); }
    if (p.amenity) add(KIND_LABEL[p.amenity] || '餐飲');
    (p.cuisine || []).slice(0, 3).forEach(add);
    if (p.lat != null) {
        $('nav').href = 'https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=' + p.lat + ',' + p.lon;
    } else {
        $('nav').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.name);
    }
    $('nav').classList.remove('hidden');
    $('skip').classList.remove('hidden');
}

function draw() {
    const list = pool();
    if (!list.length) { setStatus('沒有可以抽的店了，換個條件或清掉「不要這家」。', true); return; }
    const final = list[Math.floor(Math.random() * list.length)];
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('draw').disabled = true;
    if (reduce || list.length === 1) { showPick(final); $('draw').disabled = false; track(final); return; }
    // 名字快速輪播後逐漸變慢停下，像抽籤
    const el = $('pick-name'); el.classList.add('rolling');
    let i = 0, delay = 45;
    const tick = () => {
        el.textContent = list[Math.floor(Math.random() * list.length)].name;
        i++; delay *= 1.12;
        if (i < 16) setTimeout(tick, delay);
        else { el.classList.remove('rolling'); showPick(final); $('draw').disabled = false; track(final); }
    };
    tick();
}
function track(p) { if (window.gtag) gtag('event', 'lunch_pick', { source: state.source }); }

$('locate').addEventListener('click', () => {
    if (!('geolocation' in navigator)) { setStatus('這個瀏覽器不支援定位，請用下方的自訂清單。', true); $('custom').open = true; return; }
    $('locate').disabled = true; setStatus('正在取得你的位置…');
    navigator.geolocation.getCurrentPosition(async (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        state.origin = { lat, lon };
        setStatus('正在搜尋附近的店…');
        const photon = fetchPhoton(lat, lon).catch(() => []);
        const overpass = fetchOverpass(lat, lon).catch(() => null);
        state.excluded.clear();
        const first = await photon;
        if (first.length) {
            state.places = first; state.source = 'osm'; state.loadingMore = true;
            renderList();
        }
        const more = await overpass;
        state.loadingMore = false;
        if (more || first.length) {
            state.places = mergePlaces(first, more || []); state.source = 'osm';
            renderList();
            if (!state.places.length) { setStatus('附近 1 公里內查不到店家資料，改用自訂清單吧。', true); $('custom').open = true; }
        } else {
            setStatus('店家資料暫時抓不到（可能是網路或服務忙碌），稍後再試，或先用自訂清單。', true);
            $('custom').open = true;
        }
        $('locate').disabled = false; $('locate').textContent = '🔄 重新定位';
    }, (err) => {
        $('locate').disabled = false;
        const msg = err.code === 1 ? '你沒有允許定位。可以到瀏覽器設定開啟，或直接用下方的自訂清單。' : '定位失敗，請到戶外或稍後再試，也可以用自訂清單。';
        setStatus(msg, true); $('custom').open = true;
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
});

function bindSeg(id, key, cast) {
    $(id).querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        state[key] = cast(b.dataset.v);
        if (state.source === 'osm') renderList();
    }));
}
bindSeg('radius', 'radius', Number);
bindSeg('kind', 'kind', String);

$('draw').addEventListener('click', draw);
$('skip').addEventListener('click', () => {
    if (state.current) state.excluded.add(state.current.name);
    renderList();
    if (pool().length) draw(); else { $('draw').disabled = true; setStatus('都被你排除了 😅 換個條件或重新定位。', true); }
});

const KEY = 'lunch-custom-list';
try { $('custom-list').value = localStorage.getItem(KEY) || ''; } catch (e) {}
$('use-custom').addEventListener('click', () => {
    const names = [...new Set($('custom-list').value.split('\n').map(s => s.trim()).filter(Boolean))];
    try { localStorage.setItem(KEY, names.join('\n')); } catch (e) {}
    if (!names.length) { setStatus('清單是空的，先寫幾家店。', true); return; }
    state.custom = names.map(name => ({ name }));
    state.source = 'custom'; state.excluded.clear();
    $('nearby-panel').hidden = true;
    $('draw').disabled = false;
    setStatus('改用你的口袋名單（' + names.length + ' 家），按「幫我選」！');
    draw();
});

window.__lunch = { distance, fetchPhoton, fetchOverpass, mergePlaces, state };

$('use-for-group').addEventListener('click',()=>{if(!state.current)return;window.dispatchEvent(new CustomEvent('dining-candidate',{detail:{...state.current,walk:state.current.dist==null?5:walk(state.current.dist)}}));document.getElementById('candidate-form').closest('details').open=true;document.getElementById('candidate-form').scrollIntoView({block:'center'});document.getElementById('candidate-cost').focus();});
