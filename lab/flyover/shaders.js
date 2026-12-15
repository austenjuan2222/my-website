// 飛越真實台灣：共用 GLSL。
// 天空採 Preetham 解析天空（三方 three.js Sky.js 的公式，MIT），
// 地形、海面、天空都用同一個 skyRadiance() 算大氣透視顏色，遠景才會和天空接得起來。

export const common = /* glsl */`
uniform vec3 uSunDir;
uniform vec3 uBetaR;
uniform vec3 uBetaM;
uniform float uSunE;
uniform float uSunfade;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform float uTime;
uniform float uFogDensity;   // 海平面消光係數（1/m）
uniform float uMist;          // 雲霧量 0..1
uniform float uCloud;         // 高空雲量 0..1
uniform int uMistSteps;
uniform float uCinematic;     // 手動飛行的暖光與遠景層次

const float PI = 3.141592653589793;

float rayleighPhase(float c) { return 0.05968310365946075 * (1.0 + c * c); }
float hgPhase(float c, float g) {
  float g2 = g * g;
  return 0.07957747154594767 * (1.0 - g2) / pow(1.0 - 2.0 * g * c + g2, 1.5);
}

vec3 skyRadiance(vec3 dir) {
  vec3 up = vec3(0.0, 1.0, 0.0);
  float zenithAngle = acos(max(0.0, dot(up, dir)));
  float inv = 1.0 / (cos(zenithAngle) + 0.15 * pow(93.885 - ((zenithAngle * 180.0) / PI), -1.253));
  float sR = 8.4E3 * inv;
  float sM = 1.25E3 * inv;
  vec3 Fex = exp(-(uBetaR * sR + uBetaM * sM));
  float cosTheta = dot(dir, uSunDir);
  vec3 betaRTheta = uBetaR * rayleighPhase(cosTheta * 0.5 + 0.5);
  vec3 betaMTheta = uBetaM * hgPhase(cosTheta, 0.8);
  vec3 Lin = pow(uSunE * ((betaRTheta + betaMTheta) / (uBetaR + uBetaM)) * (1.0 - Fex), vec3(1.5));
  Lin *= mix(vec3(1.0), pow(uSunE * ((betaRTheta + betaMTheta) / (uBetaR + uBetaM)) * Fex, vec3(0.5)),
             clamp(pow(1.0 - dot(up, uSunDir), 5.0), 0.0, 1.0));
  vec3 L0 = vec3(0.1) * Fex;
  vec3 c = (Lin + L0) * 0.04 + vec3(0.0, 0.0003, 0.00075);
  return pow(c, vec3(1.0 / (1.2 + 1.2 * uSunfade)));
}

float lowSun() {
  return smoothstep(-0.015, 0.12, uSunDir.y) * (1.0 - smoothstep(0.24, 0.66, uSunDir.y));
}

vec3 sunHalo(vec3 dir) {
  float angle = max(dot(dir, uSunDir), 0.0);
  float glow = pow(angle, 16.0) * 0.12 + pow(angle, 90.0) * 0.38;
  return uSunColor * vec3(1.0, 0.80, 0.58) * glow * lowSun();
}

// ---- 雜訊 ----
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x),
             mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p, int oct) {
  float s = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++) {
    if (i >= oct) break;
    s += a * vnoise(p);
    p = m * p; a *= 0.5;
  }
  return s;
}

// ---- 高空雲（y = 4300 m 的薄層）----
const float CLOUD_Y = 4300.0;
float cloudDensity(vec2 xz, int oct) {
  vec2 p = xz / 9000.0 + vec2(uTime * 0.0018, uTime * 0.0007);
  float n = fbm(p, oct);
  float cov = mix(0.78, 0.42, uCloud);
  return smoothstep(cov, cov + 0.22, n);
}
// 地面某點被雲遮的程度（雲影）
float cloudShadow(vec3 wp) {
  if (uCloud < 0.01) return 1.0;
  float t = (CLOUD_Y - wp.y) / max(uSunDir.y, 0.05);
  vec2 q = wp.xz + uSunDir.xz * t;
  return 1.0 - 0.7 * cloudDensity(q, 4);
}

// ---- 大氣透視：指數高度霧（解析積分）----
vec3 aerial(vec3 col, vec3 ro, vec3 wp) {
  vec3 d = wp - ro;
  float dist = max(length(d), 0.01);
  vec3 rd = d / dist;
  float b = 1.0 / 1600.0;
  float fy = rd.y;
  float f;
  if (abs(fy) < 1e-4) f = uFogDensity * exp(-ro.y * b) * dist;
  else f = uFogDensity * exp(-ro.y * b) * (1.0 - exp(-dist * fy * b)) / (fy * b);
  if (uCinematic > 0.5) {
    // 高空仍保留分隔遠山的薄層，不把近處地形洗白。
    float altitude = max((ro.y + wp.y) * 0.5, 0.0);
    f += min(dist * 0.0000035, 0.32) / (1.0 + altitude / 6500.0);
  }
  vec3 T = exp(-f * vec3(0.72, 0.9, 1.18));
  vec3 skyDir = normalize(vec3(rd.x, max(rd.y, 0.0) * 0.35 + 0.03, rd.z));
  vec3 ins = skyRadiance(skyDir);
  if (uCinematic > 0.5) ins += sunHalo(skyDir);
  return col * T + ins * (1.0 - T);
}

// ---- 谷霧／雲海：沿視線在 MIST 層內步進 ----
const float MIST_LO = 120.0;
const float MIST_HI = 1300.0;
float mistDensity(vec3 p) {
  vec2 q = p.xz / 2600.0 + vec2(uTime * 0.004, -uTime * 0.002);
  float n = fbm(q, 4);
  float top = mix(MIST_LO + 220.0, MIST_LO + 380.0 + 650.0 * uMist, n);   // 雲頂高度隨雜訊起伏
  float prof = (1.0 - smoothstep(top - 220.0, top, p.y)) * smoothstep(MIST_LO - 150.0, MIST_LO + 100.0, p.y);
  float cov = mix(0.85, 0.38, uMist);
  float d = smoothstep(cov, cov + 0.25, fbm(q * 2.7 + 13.1, 4));
  return d * prof;
}
vec3 mist(vec3 col, vec3 ro, vec3 rd, float tMax) {
  if (uMist < 0.01) return col;
  // 與 [MIST_LO-200, MIST_HI] 水平層求交
  float y0 = MIST_LO - 150.0, y1 = MIST_HI;
  float t0, t1;
  if (abs(rd.y) < 1e-4) {
    if (ro.y < y0 || ro.y > y1) return col;
    t0 = 0.0; t1 = tMax;
  } else {
    float a = (y0 - ro.y) / rd.y, b = (y1 - ro.y) / rd.y;
    t0 = max(min(a, b), 0.0); t1 = min(max(a, b), tMax);
  }
  t1 = min(t1, 16000.0);   // 遠處不步進，避免雜訊在地平線附近產生條紋
  if (t1 <= t0) return col;
  float dt = (t1 - t0) / float(uMistSteps);
  float trans = 1.0;
  vec3 acc = vec3(0.0);
  float phase = 0.55 + 0.9 * hgPhase(dot(rd, uSunDir), 0.55) * 4.0 * PI * 0.25;
  vec3 lightCol = uSunColor * phase * 0.38 + uAmbient * 1.25;
  if (uCinematic > 0.5) lightCol += sunHalo(rd) * 0.42;
  float j = 0.5;
  for (int i = 0; i < 12; i++) {
    if (i >= uMistSteps) break;
    float ti = t0 + (float(i) + j) * dt;
    vec3 p = ro + rd * ti;
    float den = mistDensity(p) * 0.0011 * (1.0 - smoothstep(7000.0, 16000.0, ti));
    float a = 1.0 - exp(-den * dt);
    acc += trans * a * lightCol;
    trans *= 1.0 - a;
    if (trans < 0.02) break;
  }
  return col * trans + acc;
}
`;

export const skyVert = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w;
}`;

export const skyFrag = /* glsl */`
${common}
varying vec3 vDir;
void main() {
  vec3 rd = normalize(vDir);
  vec3 d = vec3(rd.x, max(rd.y, 0.0), rd.z);
  vec3 col = skyRadiance(normalize(d + vec3(0.0, 0.0001, 0.0)));
  // 太陽盤
  float cosT = dot(rd, uSunDir);
  col += uSunColor * 6.0 * smoothstep(0.99996, 0.99999, cosT);
  if (uCinematic > 0.5) col += sunHalo(rd);
  // 高空雲
  if (rd.y > 0.0 && uCloud > 0.01) {
    float t = (CLOUD_Y - cameraPosition.y) / rd.y;
    if (t > 0.0) {
      vec2 xz = cameraPosition.xz + rd.xz * t;
      float den = cloudDensity(xz, 5);
      float thick = cloudDensity(xz + uSunDir.xz * 400.0, 4);
      vec3 lit = uSunColor * (0.75 - 0.45 * thick) * (0.6 + 0.6 * hgPhase(cosT, 0.6) * 12.0) + uAmbient * 1.6;
      if (uCinematic > 0.5) lit += sunHalo(rd) * (1.0 - thick) * 0.55;
      float fade = exp(-t / 60000.0) * smoothstep(0.03, 0.14, rd.y);
      col = mix(col, lit, den * fade * 0.92);
    }
  }
  col = mist(col, cameraPosition, rd, 40000.0);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const terrainVert = /* glsl */`
#ifdef DETAIL
attribute float coarseHeight;
uniform float uFade;
#endif
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  #ifdef DETAIL
    p.y = mix(coarseHeight, position.y, uFade);
  #endif
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const terrainFrag = /* glsl */`
${common}
uniform sampler2D uMap;
#ifdef DETAIL
uniform sampler2D uDetail;
uniform sampler2D uDetailNormal;
uniform float uFade;
#endif
uniform sampler2D uCorridor;
uniform sampler2D uCore;
uniform sampler2D uNormal;
uniform sampler2D uShadow;
uniform sampler2D uAO;
uniform vec4 uBounds;      // 本網格 xmin, xmax, zmin, zmax（法線貼圖範圍）
uniform vec4 uHole;        // 外圍網格要挖掉的內圈範圍
uniform vec4 uCorridorBounds;
uniform vec4 uCoreBounds;
uniform float uCorridorFeather;
uniform float uCoreFeather;
uniform float uLightNorm;
uniform float uIsOuter;
varying vec3 vWorld;
varying vec2 vUv;
vec3 blendOrtho(vec3 base, sampler2D detail, vec4 bounds, float feather) {
  if (feather <= 0.0) return base;
  vec2 offset = vWorld.xz - bounds.xz;
  vec2 size = bounds.yw - bounds.xz;
  vec2 edge = min(offset, size - offset);
  float alpha = smoothstep(0.0, feather, min(edge.x, edge.y));
  if (alpha <= 0.0) return base;
  vec2 uv = offset / size;
  return mix(base, texture2D(detail, vec2(uv.x, 1.0 - uv.y)).rgb, alpha);
}
void main() {
  if (uIsOuter > 0.5 && vWorld.x > uHole.x && vWorld.x < uHole.y && vWorld.z > uHole.z && vWorld.z < uHole.w) discard;
  // The sea plane is at 1 m. Do not let submerged terrain compete with it
  // in the depth buffer: at long distances 0 m and 1 m can quantize alike.
  if (vWorld.y < 1.0) discard;
  vec2 g = vec2((vWorld.x - uBounds.x) / (uBounds.y - uBounds.x), (vWorld.z - uBounds.z) / (uBounds.w - uBounds.z));
  vec3 n = normalize(texture2D(uNormal, g).xyz * 2.0 - 1.0);
  #ifdef PILOT
  vec3 alb = texture2D(uMap, vec2(g.x, 1.0 - g.y)).rgb;
  #ifdef DETAIL
    vec2 edge = min(vUv, 1.0 - vUv);
    float alpha = smoothstep(0.0, 0.025, min(edge.x, edge.y)) * uFade;
    alb = mix(alb, texture2D(uDetail, vUv).rgb, alpha);
    // DTM samples include both edges; sample texel centres, north first.
    vec2 dims = vec2(textureSize(uDetailNormal, 0));
    vec2 uv = (vec2(vUv.x, 1.0 - vUv.y) * (dims - 1.0) + 0.5) / dims;
    vec3 fineNormal = texture2D(uDetailNormal, uv).xyz * 2.0 - 1.0;
    n = normalize(mix(n, fineNormal, alpha));
  #endif
  #else
  vec3 alb = texture2D(uMap, vUv).rgb;
  alb = blendOrtho(alb, uCorridor, uCorridorBounds, uCorridorFeather);
  alb = blendOrtho(alb, uCore, uCoreBounds, uCoreFeather);
  #endif
  // 去除正射影像本身的薄霧，並微調飽和
  alb = max(alb - vec3(0.010, 0.013, 0.018), 0.0) * 1.1;
  float l = dot(alb, vec3(0.2126, 0.7152, 0.0722));
  alb = max(mix(vec3(l), alb, 0.92), 0.0);
  alb *= vec3(1.03, 1.0, 0.94);   // 正射影像偏青，往自然的橄欖綠修

  float sh = 1.0, ao = 1.0;
  if (uIsOuter < 0.5) {
    sh = texture2D(uShadow, g).r;
    ao = texture2D(uAO, g).r;
  }
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 direct = uSunColor * ndl * sh * cloudShadow(vWorld);
  vec3 amb = uAmbient * (0.55 + 0.45 * n.y) * ao;
  if (uCinematic > 0.5) {
    float warm = lowSun();
    direct *= mix(vec3(1.0), vec3(1.12, 1.01, 0.85), warm);
    amb *= mix(vec3(1.0), vec3(0.87, 0.94, 1.06), warm);
  }
  vec3 col = alb * (direct + amb) * uLightNorm;

  // 海面以下交給海面材質
  col = aerial(col, cameraPosition, vWorld);
  vec3 rd = vWorld - cameraPosition;
  float dist = length(rd);
  col = mist(col, cameraPosition, rd / dist, dist);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const waterFrag = /* glsl */`
${common}
varying vec3 vWorld;
varying vec2 vUv;
vec2 waveGrad(vec2 p) {
  vec2 g = vec2(0.0);
  float a = 1.0, f = 1.0 / 38.0;
  vec2 dir = vec2(0.8, 0.6);
  for (int i = 0; i < 5; i++) {
    float ph = dot(dir, p) * f + uTime * (1.3 + float(i) * 0.35);
    g += dir * cos(ph) * a * f;
    dir = mat2(0.6, -0.8, 0.8, 0.6) * dir;
    f *= 1.9; a *= 0.55;
  }
  return g;
}
void main() {
  vec3 rd0 = vWorld - cameraPosition;
  float dist = length(rd0);
  vec3 rd = rd0 / dist;
  float k = 1.0 / (1.0 + dist / 1800.0);   // 遠處降低波浪強度避免閃爍
  vec2 p1 = vWorld.xz / 9.0 + vec2(uTime * 0.35, uTime * 0.2);
  vec2 p2 = vWorld.xz / 3.7 - vec2(uTime * 0.25, -uTime * 0.4);
  float e = 0.35;
  vec2 gr = vec2(fbm(p1 + vec2(e, 0.0), 3) - fbm(p1 - vec2(e, 0.0), 3), fbm(p1 + vec2(0.0, e), 3) - fbm(p1 - vec2(0.0, e), 3)) * 0.22
          + vec2(vnoise(p2 + vec2(e, 0.0)) - vnoise(p2 - vec2(e, 0.0)), vnoise(p2 + vec2(0.0, e)) - vnoise(p2 - vec2(0.0, e))) * 0.08
          + waveGrad(vWorld.xz) * 0.25;
  gr *= k * (1.0 - smoothstep(2500.0, 12000.0, dist));
  vec3 n = normalize(vec3(-gr.x, 1.0, -gr.y));
  vec3 r = reflect(rd, n);
  r.y = abs(r.y);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
  vec3 deep = vec3(0.006, 0.028, 0.045) * (uAmbient * 1.4 + uSunColor * max(uSunDir.y, 0.0) * 0.35);
  vec3 col = mix(deep, skyRadiance(normalize(r + vec3(0.0, 0.02, 0.0))), fres * 0.9);
  float spec = pow(max(dot(r, uSunDir), 0.0), 900.0) * 30.0 + pow(max(dot(r, uSunDir), 0.0), 60.0) * 0.25;
  col += uSunColor * spec * cloudShadow(vWorld);
  col = aerial(col, cameraPosition, vWorld);
  col = mist(col, cameraPosition, rd, dist);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---- 一次性：地形自遮陰影（沿太陽方向在高度場上步進）----
export const quadVert = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const shadowFrag = /* glsl */`
uniform sampler2D uHeight;
uniform vec3 uSunDir;
uniform vec2 uSize;        // 範圍（公尺）x 寬、z 高
varying vec2 vUv;
float H(vec2 uv) { return texture2D(uHeight, uv).r; }
void main() {
  // 貼圖 v=0 為北（z 最小），與世界 z 同向
  vec2 uv = vUv;
  float h0 = H(uv) + 3.0;
  if (uSunDir.y <= 0.0) { gl_FragColor = vec4(0.0); return; }
  float horiz = max(length(uSunDir.xz), 1e-4);
  vec2 dirUv = vec2(uSunDir.x / uSize.x, uSunDir.z / uSize.y) / horiz;
  float tanA = uSunDir.y / horiz;
  float res = 1.0;
  float t = 25.0;
  for (int i = 0; i < 110; i++) {
    vec2 p = uv + dirUv * t;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) break;
    float rayH = h0 + tanA * t;
    float dh = rayH - H(p);
    res = min(res, 10.0 * dh / t);
    if (res < 0.0) break;
    t *= 1.055; t += 6.0;
  }
  float s = clamp(res, 0.0, 1.0);
  gl_FragColor = vec4(s * s * (3.0 - 2.0 * s), 0.0, 0.0, 1.0);
}`;

// ---- 一次性：環境遮蔽（8 方位地平角）----
export const aoFrag = /* glsl */`
uniform sampler2D uHeight;
uniform vec2 uSize;
varying vec2 vUv;
float H(vec2 uv) { return texture2D(uHeight, uv).r; }
void main() {
  float h0 = H(vUv);
  float occ = 0.0;
  for (int k = 0; k < 8; k++) {
    float a = float(k) * 0.7853981;
    vec2 d = vec2(cos(a), sin(a));
    float maxSlope = 0.0;
    float t = 40.0;
    for (int i = 0; i < 18; i++) {
      vec2 p = vUv + vec2(d.x / uSize.x, d.y / uSize.y) * t;
      float s = (H(clamp(p, 0.0, 1.0)) - h0) / t;
      maxSlope = max(maxSlope, s);
      t *= 1.35;
    }
    occ += sin(atan(maxSlope));
  }
  float ao = 1.0 - occ / 8.0;
  gl_FragColor = vec4(ao, 0.0, 0.0, 1.0);
}`;
