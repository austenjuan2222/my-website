// 依三視圖的像素比例建模。腳底 y = 0，頭頂 y = 594，正面朝 +z。
// 環狀截面連成完整輪廓，手肘和膝蓋沿空間曲線彎曲，不需貼圖或外部模型。
import { steps, BUDDY_SECONDS } from './yellow-steps.js?v=20261222y1';
import { streetSteps, STREET_SECONDS } from './yellow-street.js?v=20261222y3';
export { BUDDY_SECONDS, STREET_SECONDS };

const profile = [ // y、半寬、前後半徑、中心 z
  [154, .1, .1, 3], [156, 32, 40, 3], [164, 66, 76, 2],
  [178, 96, 105, 1], [200, 117, 123, 0], [231, 133, 136, -1],
  [268, 141, 143, -1], [304, 140, 142, 1], [356, 131, 129, 0],
  [410, 116, 105, -4], [450, 99, 86, -9], [488, 73, 74, -7],
  [519, 64, 72, 7], [534, 61, 77, 15], [552, 56, 69, 17],
  [569, 47, 56, 18], [582, 34, 40, 19], [591, 18, 21, 20], [594, .1, .1, 20],
];
const TAU = Math.PI * 2;
const sat = k => Math.min(1, Math.max(0, k));
function blend(a, b, k) {
  const x = sat((k - a) / (b - a));
  return x * x * (3 - 2 * x);
}

function interpolate(points, subdivisions) {
  const result = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(i - 1, 0)], b = points[i];
    const c = points[i + 1], d = points[Math.min(i + 2, points.length - 1)];
    for (let j = 0; j < subdivisions; j++) {
      const t = j / subdivisions;
      result.push(b.map((v, k) => v + .5 * t * (c[k] - a[k] + t *
        (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k])))));
    }
  }
  result.push(points.at(-1));
  return result;
}

// 用柔和的頂光、暖色反光和邊光塑形。手掌靠近肚皮、手臂靠近臉時才加深接觸陰影。
// 配色與輸出都用 sRGB，讓兩種角色切換時不受場景曝光設定影響。
const vertex = `
  varying vec3 vN, pos, pigment;
  varying vec2 coord;
  attribute vec3 tint;
  void main() {
    coord = uv;
    vN = normalMatrix * normal;
    pos = position;
    pigment = tint;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;
const fragment = `
  varying vec3 vN, pos, pigment;
  varying vec2 coord;
  uniform vec3 swatch;
  uniform float gloss;
  uniform bool body, graded;
  uniform vec3 palms[2], elbows[2], knees[2];
  void main() {
    vec3 n = normalize(vN);
    vec3 base = graded ? pigment : swatch;
    float shade = 0.;
    if (body) {
      // 橢圓肚皮的下緣繞向兩側。
      vec2 oval = vec2(coord.x / (1.12 - .0022 * (coord.y - 320.)), (coord.y - 337.) / 98.);
      float belly = 1. - smoothstep(.976, 1.012, length(oval));
      base = mix(base, vec3(.99, .878, .69), belly * .94);
      shade += .09 * (1. - smoothstep(4., 46., abs(coord.y - 513.))) * smoothstep(0., 80., pos.z);
      shade += .16 * (1. - smoothstep(12., 23., length(vec2((coord.x-.65)*60.,coord.y-557.))));
      shade += .05 * (1. - smoothstep(160., 305., coord.y));
      for (int i = 0; i < 2; i++) {
        shade += .275 * (1. - smoothstep(9., 54., distance(pos, palms[i])));
        shade += .284 * (1. - smoothstep(26., 75., distance(pos, elbows[i])));
        shade += .14 * (1. - smoothstep(48., 90., distance(pos, knees[i])));
      }
    }
    vec3 key = normalize(vec3(.48, .82, .66));
    float diffuse = dot(n, key);
    float top = clamp(.56 * diffuse + .43, 0., 1.);
    float rim = pow(1. - abs(n.z), 2.);
    vec3 rgb = base * mix(vec3(.72, .505, .34), vec3(1.027, 1.032, 1.04), top);
    rgb += vec3(.076, .06, .026) * pow(max(0., dot(n, normalize(vec3(-.7, -.24, .42)))), 2.);
    rgb += vec3(.14, .109, .054) * max(-n.y, 0.);
    rgb += vec3(1., .9, .74) * (.23 * rim * (n.y * .35 + .65) +
      gloss * pow(max(0., dot(n, normalize(key + vec3(0.,0.,1.)))), 13.));
    rgb *= 1. - clamp(shade, 0., .64) * vec3(.87, 1., 1.08);
    gl_FragColor = vec4(rgb, 1.);
  }`;

export function createBuddy(T) {
  const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-340, 340, 340, -340, 1, 4000);
  camera.position.set(0, 495, 2000);
  camera.lookAt(0, 313, 0);
  const root = new T.Group(), trunk = new T.Group(), head = new T.Group();
  scene.add(root);
  root.add(trunk);
  trunk.add(head);
  const contacts = { palms: [vec(), vec()], elbows: [vec(), vec()], knees: [vec(), vec()] };
  const golden = vec(1, .807, .302), brown = vec(.454, .33, .163), tips = vec(.32, .24, .121);

  function finish(swatch, gloss = .055, body = false) {
    return new T.ShaderMaterial({
      uniforms: { swatch: {value: swatch || golden}, graded: {value: !swatch}, body: {value: body},
        gloss: {value: gloss}, palms: {value: contacts.palms}, elbows: {value: contacts.elbows},
        knees: {value: contacts.knees} },
      vertexShader: vertex, fragmentShader: fragment,
    });
  }
  const skin = finish(null);
  const sphere = new T.SphereGeometry(1, 28, 18);
  function add(parent, geometry, material) {
    const mesh = new T.Mesh(geometry, material);
    parent.add(mesh);
    return mesh;
  }
  function ball(parent, material, point, size) {
    const m = add(parent, sphere, material);
    m.position.set(...point);
    m.scale.set(...size);
    return m;
  }
  const solid = color => new T.MeshBasicMaterial({color});

  // 同一張網格重用索引和座標緩衝。首尾經線相接，法線不留接縫。
  function surface(parent, material, rows, columns) {
    const geo = new T.BufferGeometry(), indices = [];
    function attribute(name, width) {
      const attr = new T.BufferAttribute(new Float32Array(rows * columns * width), width);
      geo.setAttribute(name, attr);
      return attr;
    }
    const xyz = attribute('position', 3), uv = attribute('uv', 2), tint = attribute('tint', 3);
    xyz.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < columns; j++) {
      const a = i * columns + j, b = i * columns + (j + 1) % columns;
      indices.push(a, b, a + columns, b, b + columns, a + columns);
    }
    geo.setIndex(indices);
    const mesh = add(parent, geo, material);
    mesh.frustumCulled = false;
    function updated() {
      xyz.needsUpdate = true;
      geo.computeVertexNormals();
    }
    return {xyz, uv, tint, updated};
  }

  const rings = interpolate(profile, 4), sides = 64;
  const body = surface(trunk, finish(golden, .048, true), rings.length, sides);
  const rest = [], bend = vec(0, 455, 0);
  const pivot = vec(0, 232, 0);
  for (const [y, rx, rz, center] of rings) {
    for (let j = 0; j < sides; j++) {
      const a = (j / sides - .5) * TAU;
      body.uv.setXY(rest.length, Math.abs(a), y);
      rest.push(vec(rx * Math.sin(a), y, center + rz * Math.cos(a)));
    }
  }

  // 頭和身體共用表面，透過頸部逐漸加權。五官使用同一個局部座標系。
  const socket = finish(vec(.68,.65,.34));
  const iris = finish(vec(.51,.69,.53), .105);
  const pupil = solid(0x101818);
  const gleam = solid(0xfffbed);
  const eyes = [-1,1].map(s => {
    const eye = new T.Group();
    eye.position.set(33.6 * s, 557, 68);
    eye.rotation.set(-.24, s * .438, 0, 'YXZ');
    head.add(eye);
    ball(eye, socket, [0,0,-2], [17,17,9]);
    ball(eye, iris, [0,.65,1], [15.6,15.7,9]);
    ball(eye, pupil, [-2.1 * s,-.8,6], [10.7,11.2,6.4]);
    ball(eye, gleam, [3-2*s,4.4,11.9], [2.35,2.35,1.1]);
    ball(eye, solid(0x98b9ae), [-4-2*s, -5.5, 11.65], [1.05,1.1,.62]);
    ball(head, solid(0x935820), [s*5.5,548,88.1], [.92,1.48,.94]);
    return eye;
  });

  // 嘴角圍著口鼻弧面滑動，張嘴時露出舌尖。
  function mouthPatch(color, tongue) {
    const g = new T.BufferGeometry(), seg = 36, idx = [];
    const attr = new T.BufferAttribute(new Float32Array((seg + 1) * 6), 3);
    g.setAttribute('position', attr);
    for (let i = 0; i < seg * 2; i += 2) idx.push(i, i+2, i+1, i+1, i+2, i+3);
    g.setIndex(idx);
    add(head, g, solid(color)).frustumCulled = false;
    return smile => {
      for (let i = 0; i <= seg; i++) {
        const x = (i / seg * 2 - 1) * (tongue ? .68 : 1);
        const w = x * (28 + smile * 7);
        const arch = Math.sqrt(1 - x*x);
        const z = 15 + 77 * Math.sqrt(1 - (w / 61) ** 2) + 2.3 + (tongue ? .8 : 0);
        const mid = 530 + x*x * (smile * 11 - 1.95);
        const low = mid - arch * (1.4 + smile * 19);
        const high = tongue ? low + (1 - (x / .68) ** 2) * 7 * smile : mid + arch * (1.5 + smile * 3);
        attr.setXYZ(2*i, w, low, z - smile * arch * 8);
        attr.setXYZ(2*i+1, w, high, z - (tongue ? smile * arch * 6 : 0));
      }
      attr.needsUpdate = true;
    };
  }
  const mouth = mouthPatch(0x451d15, false), tongue = mouthPatch(0xe26e5a, true);


  // 管狀肢體沿切線平行搬移局部座標，保持手肘和膝蓋的弧面連續。
  function limb(parent, count, isArm) {
    const columns = 20, rows = (count - 1) * 4 + 1;
    const {xyz,tint,updated} = surface(parent, skin, rows, columns);
    const tangent = vec(), u = vec(), v = vec(), color = vec();
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1);
      color.copy(golden).lerp(brown, blend(isArm ? .73 : .52, isArm ? .943 : .93, t));
      if (!isArm) color.multiplyScalar(.78 + .22 * blend(.1, .52, t));
      for (let j = 0; j < columns; j++) tint.setXYZ(i * columns + j, color.x, color.y, color.z);
    }
    const circle = Array.from({length:columns}, (_, j) => [Math.cos(TAU*j/columns), Math.sin(TAU*j/columns)]);
    return points => {
      const curve = interpolate(points, 4);
      u.set(0, 0, 1);
      for (let i = 0; i < rows; i++) {
        const a = curve[Math.max(i-1,0)], b = curve[Math.min(i+1,rows-1)];
        tangent.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]).normalize();
        if (Math.abs(u.dot(tangent)) > .995) u.set(1, 0, 0);
        v.crossVectors(tangent, u).normalize();
        u.crossVectors(v, tangent).normalize();
        const [x,y,z,r] = curve[i];
        for (let j = 0; j < columns; j++) {
          const c = r * circle[j][0], s = r * circle[j][1];
          xyz.setXYZ(i * columns + j, x + u.x*c + v.x*s, y + u.y*c + v.y*s, z + u.z*c + v.z*s);
        }
      }
      updated();
    };
  }
  const knuckle = finish(brown,.023), fingertip = finish(vec(.41,.309,.15),.018);
  function arm(side, index) {
    const updateArm = limb(trunk, 8, true);
    const hand = new T.Group();
    trunk.add(hand);
    // 手掌的局部 +x 朝指尖，+y 朝拇指。
    ball(hand, knuckle, [0,0,0], [23.4,26,13.5]);
    const fingers = [];
    for (let i = -1; i <= 1; i++) {
      const finger = ball(hand, fingertip, [25 - (i===-1?5:0), 13.3 * i-4,0], [19 - (i===-1?3:0),7.7,8.6]);
      fingers.push(finger);
    }
    const thumb = ball(hand, fingertip, [13,22,0], [18,8,8.4]);
    const wristRotation = new T.Quaternion(), angles = new T.Euler();
    const elbow = contacts.elbows[index], palm = contacts.palms[index];
    const pt = (x,y,z) => vec(side*x,y,z);
    const row = (p,r) => [p.x,p.y,p.z,r];
    return p => {
      const shoulder = pt(75, 422, 5);
      if (p.arms) {
        const [x,y,z,px,py,pz] = p.arms[index];
        elbow.set(side*x,y,z);
        palm.set(side*px,py,pz);
        return drawArm(shoulder, 1, p.arms[index]);
      }
      // 每隻手從肚皮向外繞過臉側，再收到腦後。張臂時手肘微屈。
      const h = p.hold, o = p.open, reach = h+o;
      const sweep = Math.sin(Math.PI * reach);
      const arc = Math.sin(Math.PI * o);
      function target(out, rest, hold, open) {
        return out.copy(rest).multiplyScalar(1-reach).addScaledVector(hold,h).addScaledVector(open,o);
      }
      target(elbow, pt(139,352,56), pt(118,543+side*p.groove*9,3), pt(182,404+side*p.groove*14,14));
      elbow.x += side * (45 * sweep + 15 * arc);
      elbow.z += 24 * sweep + 8 * arc;
      const behind = pt(54,553,-26).applyQuaternion(head.quaternion).add(head.position);
      target(palm, pt(68,320+p.hands,131), behind, pt(255,398+side*p.groove*44,46));
      palm.x += side * (73 * sweep + 9 * arc);
      palm.y += 57 * arc;
      palm.z += 72 * sweep - 64 * arc;
      drawArm(shoulder, reach);
    };
    function drawArm(shoulder, reach, target) {
      // 轉為貼合肚皮的角度，舞動中手腕方向配合前臂。
      const dir = palm.clone().sub(elbow).normalize();
      const forward = pt(-.89, -.19, .43).lerp(dir, reach).normalize();
      // 向上揮手時逐漸轉出掌心，避免前臂與垂直軸平行時手掌翻面。
      const axis = vec(-side * blend(.65,.93,forward.y),1,0);
      const normal = vec().crossVectors(forward, axis).normalize();
      const up = vec().crossVectors(normal, forward);
      hand.position.copy(palm);
      hand.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(forward,up,normal));
      // 翻腕時掌心可以朝向觀眾。手指張開幅度與手臂伸出的距離各自控制。
      const weight = target?.[9] ?? 0;
      const spread = weight ? target[8] * weight : 0;
      if (weight) {
        const angle = T.MathUtils.degToRad(target[6]);
        const roll = side * T.MathUtils.degToRad(target[7]);
        angles.set(roll, 0, side === 1 ? angle : Math.PI-angle, 'ZXY');
        hand.quaternion.slerp(wristRotation.setFromEuler(angles), weight);
      }
      for (let j=0;j<fingers.length;j++) fingers[j].rotation.z = (j-1) * (.07 + .28*spread);
      thumb.rotation.z = .43 + .34*spread;
      // 正交相機下保留近大遠小的提示，回到待機時還原手掌比例。
      hand.scale.setScalar(1 + .17*spread*blend(120,220,palm.z));
      const wrist = palm.clone().addScaledVector(dir, -17);
      const before = elbow.clone().lerp(shoulder,.31);
      const after = elbow.clone().lerp(wrist,.32);
      const round = elbow.clone().lerp(before,.23).lerp(after,.23);
      updateArm([row(shoulder,.1),row(shoulder.clone().lerp(elbow,.18),31),
        row(shoulder.clone().lerp(elbow,.4),34), row(before,31),row(round,31),
        row(after,31),row(wrist,21),row(palm,12)]);
    }
  }
  const ankleColor = finish(vec(.585,.402,.18),.02);
  const toeColor = finish(tips,.027);
  const toBody = new T.Matrix4();
  function leg(side, index) {
    const updateLeg = limb(root, 8, false);
    const foot = new T.Group();
    root.add(foot);
    ball(foot,ankleColor,[0,-13,11],[25,17.5,43]);
    for (let j=-1;j<=1;j++) {
      const toe = new T.Group();
      toe.position.set(19*j, -19, 38 - j*j*4);
      toe.rotation.y = .19*j;
      foot.add(toe);
      ball(toe,knuckle,[0,0,0],[15.2,13.6,28]);
      ball(toe,toeColor,[0,-2,16],[14,11.4,16]);
    }
    return p => {
      const f = p.feet[index];
      const ankle = vec((68 + f.out) * side, 32 + f.up, 4 + f.forward);
      const hip = vec(67*side,226,3).applyMatrix4(trunk.matrix);
      const knee = hip.clone().lerp(ankle,.54);
      knee.x += side * (4 + f.lift * 10);
      knee.z += 9 + 46*f.lift + 1.2*Math.max(0,-p.height);
      contacts.knees[index].copy(hip).lerp(knee,.42).applyMatrix4(toBody);
      foot.position.copy(ankle);
      foot.rotation.set(f.angle ?? -.49*f.lift, side*(.7 - f.lift*.18), .05*side*f.lift, 'YXZ');
      const row = (a,b,k,r) => [...a.clone().lerp(b,k).toArray(),r];
      updateLeg([row(hip,knee,-.12,29),row(hip,knee,.13,51),row(hip,knee,.51,47),
        row(hip,knee,.81,42),row(hip,knee,1,37),row(knee,ankle,.48,25),
        row(knee,ankle,.89,13),row(knee,ankle,1.14,20)]);
    };
  }

  // 地面接觸影隨腳尖離地淡出。使用程序化柔邊，不要額外的陰影貼圖。
  function floorShadow(width, depth, opacity) {
    const shadow = add(scene, new T.PlaneGeometry(width, depth), new T.ShaderMaterial({
      transparent:true, depthWrite:false, uniforms:{alpha:{value:opacity}},
      vertexShader:`varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`varying vec2 v; uniform float alpha;
      void main(){ gl_FragColor=vec4(.105,.045,.014,alpha*pow(max(0.,1.-dot(v,v)),3.)); }`,
    }));
    shadow.rotation.x = -Math.PI/2;
    return shadow;
  }
  const shade = floorShadow(540,460,.21);
  const limbs = [-1,1].map((s,i) => ({arm:arm(s,i), leg:leg(s,i), shadow:floorShadow(194,175,.49)}));
  const tmp = vec();
  function pose(options = {}) {
    const street = options.routine === 'street' && options.danceTime >= 0;
    const p = street && !options.reduce ? streetSteps(options.danceTime) : steps(
      street ? {...options, danceTime: options.danceTime * BUDDY_SECONDS / STREET_SECONDS} : options
    );
    root.rotation.y = p.turn;
    root.position.y = p.rise;
    trunk.rotation.set(p.pitch || 0, 0, p.lean, 'ZXY');
    trunk.scale.set(1/Math.sqrt(p.stretch), p.stretch, 1/Math.sqrt(p.stretch));
    trunk.position.copy(pivot).sub(tmp.copy(pivot).multiply(trunk.scale).applyQuaternion(trunk.quaternion));
    trunk.position.x += p.hip;
    trunk.position.y += p.height;
    trunk.updateMatrix();
    toBody.copy(trunk.matrix).invert();
    head.rotation.set(p.nod, p.glance, -.27*p.lean, 'YXZ');
    head.position.copy(bend).sub(tmp.copy(bend).applyQuaternion(head.quaternion));
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i], k = blend(416,530,a.y);
      tmp.copy(a).applyQuaternion(head.quaternion).add(head.position).lerp(a,1-k);
      body.xyz.setXYZ(i,tmp.x,tmp.y,tmp.z);
    }
    body.updated();
    for (const eye of eyes) eye.scale.y = 1 - sat(options.blink || 0) * .93;
    mouth(p.smile);
    tongue(p.smile);
    shade.position.x = p.hip;
    for (const [i,part] of limbs.entries()) {
      part.arm(p);
      part.leg(p);
      const f = p.feet[i];
      part.shadow.position.set((i*2-1)*(79+f.out),0,23+f.forward).applyQuaternion(root.quaternion);
      part.shadow.material.uniforms.alpha.value = .38 * Math.exp(-(p.rise + f.up)/31);
    }
  }
  pose();
  return { scene, camera, pose };
}
