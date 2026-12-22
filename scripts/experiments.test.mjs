import assert from 'node:assert/strict';
import { escapePlan, groupMatch, simulate } from '../lab/experiments-core.js';
const place = { name:'店家',walk:5,cost:100,type:'拉麵' };
const opts = {minutes:35,stay:20,buffer:5,budget:100,maxWalk:5,now:0};
assert.equal(escapePlan(place,opts).feasible,true);
assert.equal(escapePlan(place,opts).leaveAt,25*60000);
assert.equal(escapePlan(place,{...opts,minutes:34}).feasible,false);
assert.equal(escapePlan({...place,cost:null},opts).feasible,false);
assert.equal(escapePlan({...place,cost:null},{...opts,budget:null}).feasible,true);
assert.equal(escapePlan(place,{...opts,maxWalk:4}).feasible,false);
const members=[{name:'A',budget:100,walk:5,avoid:''},{name:'B',budget:150,walk:10,avoid:'火鍋，拉麵'}];
assert.equal(groupMatch(place,members).feasible,false);
assert.equal(groupMatch({...place,type:'便當'},members).feasible,true);
assert.equal(groupMatch({...place,type:'便當',cost:101},members).feasible,false);
assert.equal(groupMatch({...place,type:'便當',walk:6},members).feasible,false);
assert.equal(groupMatch({...place,type:'便當',cost:null},members).feasible,false);
// 附近店家：價格未知→待確認，不算排除
const near={name:'巷口小館',type:'',typeKnown:false,kind:'餐廳',cost:null,walk:3};
assert.equal(groupMatch(near,members).status,'check');
assert.deepEqual(groupMatch(near,members).reasons,[]);
assert.equal(groupMatch(near,members).unknown.length,2);
assert.match(groupMatch(near,members).unknown[1],/B.*火鍋、拉麵/);
// 店名本身就有不吃的料理→確定排除
assert.equal(groupMatch({...near,name:'一蘭拉麵'},members).status,'out');
assert.deepEqual(groupMatch({...near,name:'一蘭拉麵'},members).reasons,['B 不吃這類料理']);
// 有料理標示且不衝突→只剩價格待確認
assert.deepEqual(groupMatch({...near,type:'台式',typeKnown:true},members).unknown,['沒有價格資料，無法判斷預算']);
// 走太遠仍確定排除
assert.equal(groupMatch({...near,walk:9},members).status,'out');
assert.equal(groupMatch({...place,type:'便當'},members).status,'ok');
const base=simulate({nodes:16,noise:0,dropout:0});
assert.deepEqual(base,simulate({nodes:16,noise:0,dropout:0}));
assert.equal(base.participation,100);
const offline=simulate({nodes:16,noise:10,dropout:100});
assert.equal(offline.participation,0);
assert.ok(offline.prediction.every(n=>n===60));
assert.ok(Number.isFinite(offline.mae));
assert.notDeepEqual(base.prediction,simulate({nodes:16,noise:20,dropout:0}).prediction);
const noisy=simulate({nodes:32,noise:20,dropout:60,seed:99}),control=simulate({nodes:32,noise:0,dropout:60,seed:99});
assert.deepEqual(noisy.clients,control.clients);
assert.ok(noisy.prediction.every(Number.isFinite));
assert.ok(noisy.clients.every((clients,i)=>clients.length===noisy.active[i]));
console.log('experiments: time/budget/unknown-price/group-veto/seed/dropout checks pass');
