import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../lab/lib/three/three.module.min.js';
import { BUDDY_SECONDS, createBuddy } from '../lab/yellow-buddy.js';
import { steps } from '../lab/yellow-steps.js';
import { streetSteps, STREET_SECONDS } from '../lab/yellow-street.js';

test('小黃從待機起舞，轉一圈後回到原位', () => {
  assert.equal(BUDDY_SECONDS, 8);
  const start = steps({ danceTime: 0 });
  const end = steps({ danceTime: BUDDY_SECONDS });
  for (const pose of [start, end]) {
    for (const key of ['hip', 'lean', 'height', 'rise', 'hold', 'open', 'smile']) {
      assert.ok(Math.abs(pose[key]) < 1e-6, key);
    }
    assert.ok(pose.feet.every(foot => foot.up === 0));
  }
  assert.ok(Math.abs(start.turn) < 1e-6);
  assert.ok(Math.abs(end.turn - 2 * Math.PI) < 1e-6);
});

test('抱頭與張臂段都左右交替換腳，重心移往支撐腳', () => {
  for (const [left, right, gesture] of [[1.25, 1.75, 'hold'], [4.25, 4.75, 'open'], [7.25, 6.75, 'hold']]) {
    const a = steps({ danceTime: left });
    const b = steps({ danceTime: right });
    assert.ok(a[gesture] > .9 && b[gesture] > .9);
    assert.ok(a.feet[0].up > 0 && a.feet[1].up === 0 && a.hip > 0);
    assert.ok(b.feet[1].up > 0 && b.feet[0].up === 0 && b.hip < 0);
  }
});

test('減少動態時雙腳落地，無轉圈、跳躍或大幅擺動', () => {
  for (let i = 0; i <= BUDDY_SECONDS * 30; i++) {
    const p = steps({ danceTime: i / 30, time: i / 30, reduce: true, lookX: 1, lookY: -1 });
    assert.ok(p.feet.every(foot => foot.up === 0));
    assert.equal(p.rise, 0);
    assert.ok(Math.abs(p.turn) < .05 && Math.abs(p.lean) < .05 && Math.abs(p.hip) < 6);
  }
});

test('街舞從音軌時間決定姿勢，副歌重複交叉手，間奏左右勾腳與側踢', () => {
  assert.equal(STREET_SECONDS, 31.7);
  const at = beat => streetSteps(.136 + beat * 60 / 121);
  for (const beat of [.36, 4.36, 48.36, 52.36]) {
    const pose = at(beat);
    assert.ok(pose.arms.every(a => a[3] < 0 && a[4] > 460));
    assert.ok(at(beat + 2).arms.every(a => a[3] > 100 && a[4] > 500));
  }
  assert.ok(at(8.35).feet[0].forward < -80 && at(9.34).feet[1].forward < -80);
  assert.ok(at(32).turn < -.8 && at(32).feet[0].forward > 120);
  assert.ok(at(63).pitch > .7);
  for (const time of [-.1, 0, STREET_SECONDS, 32]) {
    const p = streetSteps(time);
    assert.ok(p.feet.every(f => f.up === 0 && f.out === 0));
    assert.ok(p.arms.every(a => a[3] === 68 && a[4] === 320));
    assert.ok(Math.abs(p.height) + Math.abs(p.lean) + Math.abs(p.turn) + Math.abs(p.rise) < .001);
  }
});

const firstHits = [2.1,6.1,21.55,50.1,54.1];
const seconds = beat => .136 + beat * 60 / 121;

test('五段各在兩拍內前擺四下，左、右、左、右輪流出手', () => {
  const at = beat => streetSteps(seconds(beat));
  for (const first of firstHits) {
    for (let i=0; i<4; i++) {
      const push = first + i*.5, side = i%2;
      const ready = at(push-(i ? .5 : .24)).arms[side];
      const [front,back] = [at(push).arms[side],at(push).arms[1-side]];
      assert.ok(ready[4] > 540 && ready[4]-front[4] >= 74, '正面看得出抬高與下擺');
      assert.ok(front[5] >= 225 && front[5] > front[2] && front[8] > .9, '保留大幅前擺與張掌');
      assert.ok(back[5] < -60 && back[2] < 0 && back[4] > front[4]+60, '另一手在肩後並保持抬高');
      assert.ok(at(push+.2).arms[side][5] < front[5]-25, '出手後收回');
    }
    for (let t=first-.24; t<first+1.65; t+=.01) {
      const [l,r] = at(t).arms;
      assert.ok(Math.min(l[5],r[5]) < 95, '換手時沒有雙掌一起往前推');
    }
  }
});

test('原速及每秒 12 幀的備援圖集都看得出四次交替', () => {
  for (const start of firstHits) {
    for (const fps of [12,30,60]) {
      const hits = [];
      for (let n=Math.ceil(seconds(start-.2)*fps); n/fps<seconds(start+1.7); n++) {
        // 圖集在 30 fps 的原始畫格中選取最接近的時間，半格時取偶數。
        const frame = fps === 12 ? Math.floor(n*2.5) + (n%4 === 3 ? 1 : 0) : n;
        const [l,r] = streetSteps(frame/(fps === 12 ? 30 : fps)).arms;
        const side = l[5]-r[5] > 185 ? '左' : r[5]-l[5] > 185 ? '右' : null;
        if (side && hits.at(-1) !== side) hits.push(side);
      }
      assert.deepEqual(hits,['左','右','左','右'], `第 ${start} 拍，${fps} fps`);
    }
  }
});

for (const [routine, duration] of [['classic', BUDDY_SECONDS], ['street', STREET_SECONDS]]) {
test(`整段 3D 舞步的角色頂點都有有限座標，且完整落在相機內（${routine}）`, () => {
  const { scene, camera, pose } = createBuddy(THREE);
  assert.ok(camera.isOrthographicCamera);
  camera.updateMatrixWorld();
  const view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const transform = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const meshes = [];
  scene.traverse(obj => {
    if (obj.isMesh && !obj.material.transparent) meshes.push(obj);
  });
  assert.ok(meshes.length > 0);
  for (let i = 0; i <= duration * 30; i++) {
    const t = i / 30;
    pose({ danceTime: t, time: t, routine });
    scene.updateMatrixWorld();
    for (const mesh of meshes) {
      transform.multiplyMatrices(view, mesh.matrixWorld);
      const positions = mesh.geometry.attributes.position;
      for (let j = 0; j < positions.count; j++) {
        point.fromBufferAttribute(positions, j).applyMatrix4(transform);
        // 正規化裝置座標須在 [-1, 1]，也可攔下 NaN 與無限值。
        if (!(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) <= 1)) {
          assert.fail(`第 ${t} 秒 mesh ${mesh.id} 頂點 ${j} 超出相機範圍：${point.toArray()}`);
        }
      }
    }
  }
});
}
