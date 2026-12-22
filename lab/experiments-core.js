export function escapePlan(place, { minutes, stay, buffer, budget, maxWalk, now = Date.now() }) {
  const walk = Number(place.walk);
  const cost = place.cost === null || place.cost === '' ? null : Number(place.cost);
  const total = walk * 2 + stay + buffer;
  const reasons = [];
  if (walk > maxWalk) reasons.push('超過步行上限');
  if (total > minutes) reasons.push(`少 ${Math.ceil(total - minutes)} 分鐘`);
  if (budget !== null && cost === null) reasons.push('待確認價格');
  else if (budget !== null && cost > budget) reasons.push('超過預算');
  return { ...place, total, reasons, feasible: reasons.length === 0,
    leaveAt: now + (minutes - buffer - walk) * 60000, slack: minutes - total };
}

// 依每個人的預算、步行上限、不吃的料理比對一家店。
// reasons＝確定被排除的原因；unknown＝店家資料不足、無法判斷的條件（不猜，照實列出）。
export function groupMatch(place, members) {
  const reasons = [], unknown = [];
  const text = `${place.type || ''} ${place.kind || ''} ${place.name || ''}`.toLowerCase();
  const typeKnown = place.typeKnown !== false;
  for (const member of members) {
    if (place.cost === null || place.cost === undefined) { if (!unknown.includes('沒有價格資料，無法判斷預算')) unknown.push('沒有價格資料，無法判斷預算'); }
    else if (place.cost > member.budget) reasons.push(`${member.name} 的預算不足`);
    if (place.walk > member.walk) reasons.push(`${member.name} 不想走那麼遠`);
    const banned = member.avoid.split(/[,，、]/).map(s => s.trim().toLowerCase()).filter(Boolean);
    if (banned.some(tag => text.includes(tag))) reasons.push(`${member.name} 不吃這類料理`);
    else if (banned.length && !typeKnown) unknown.push(`沒有料理標示，無法確認是不是 ${member.name} 不吃的「${banned.join('、')}」`);
  }
  const status = reasons.length ? 'out' : unknown.length ? 'check' : 'ok';
  return { ...place, reasons, unknown, status, feasible: status === 'ok' };
}

export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}
// 教學用的單一數值聯邦平均：各節點觀測合成車速，裁剪更新、加高斯雜訊再平均。
// 沒有訓練神經網路、沒有安全聚合；noise 不是 epsilon 或正式 DP 保證。
export function simulate({ nodes, noise, dropout, seed = 42 }) {
  const random = seededRandom(seed), rounds = 24, truth = [], prediction = [], active = [], clients = [];
  let estimate = 60, error = 0, totalActive = 0;
  const normal = () => Math.sqrt(-2 * Math.log(Math.max(1e-8, random()))) * Math.cos(2 * Math.PI * random());
  for (let t = 0; t < rounds; t++) {
    const target = 63 + Math.sin(t / 3) * 12 - (t > 10 && t < 16 ? 18 : 0);
    let sum = 0, count = 0, participating = [];
    for (let i = 0; i < nodes; i++) {
      if (random() < dropout / 100) continue;
      const observation = target + normal() * 6;
      const update = Math.max(-15, Math.min(15, observation - estimate));
      sum += update + normal() * noise;
      count++;
      participating.push(i);
    }
    if (count) estimate += sum / count;
    truth.push(target); prediction.push(estimate); active.push(count); clients.push(participating);
    totalActive += count; error += Math.abs(target - estimate);
  }
  return { truth, prediction, active, clients, mae: error / rounds, participation: totalActive / (nodes * rounds) * 100 };
}
