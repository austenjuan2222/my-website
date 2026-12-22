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
uniform int uOceanOct;        // 海面倍頻數（手機減量）
uniform float uLite;          // 1 = 手機：略過最細的程序細節
uniform float uCinematic;     // 手動飛行的暖光與遠景層次
uniform float uCliffPreview;  // 清水斷崖航線
uniform float uCliffPhotoLight; // 清水斷崖實拍照的晴朗上午色調
uniform float uNight;         // 0 白天 → 1 天文夜（太陽低於 -12°）

const float PI = 3.141592653589793;

// 對數深度：近 8 m、遠 40 萬 m 的 24 位元深度在遠處只剩數十公尺精度，
// 海岸平原（1–5 m）與海面（1 m）會互相閃爍。三方內建材質自動處理，自訂 shader 要自己寫。
#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
uniform float logDepthBufFC;
varying float vFragDepth;
#define WRITE_LOG_DEPTH gl_FragDepth = log2(vFragDepth) * logDepthBufFC * 0.5;
#else
#define WRITE_LOG_DEPTH
#endif

float rayleighPhase(float c) { return 0.05968310365946075 * (1.0 + c * c); }
float hgPhase(float c, float g) {
  float g2 = g * g;
  return 0.07957747154594767 * (1.0 - g2) / pow(1.0 - 2.0 * g * c + g2, 1.5);
}

vec3 skyRadiance(vec3 dir) {
  if (uCliffPhotoLight > 0.5) {
    return mix(vec3(0.58, 0.92, 1.65), vec3(0.11, 0.41, 1.26), smoothstep(0.0, 0.31, dir.y));
  }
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
  c = pow(c, vec3(1.0 / (1.2 + 1.2 * uSunfade)));
  // Preetham 在太陽沒入後會剩偏褐的底色；夜裡換成深藍夜空，地平線略亮
  vec3 night = mix(vec3(0.030, 0.050, 0.095), vec3(0.006, 0.011, 0.030), smoothstep(0.0, 0.45, dir.y));
  return mix(c, night, uNight);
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


// 高空雲層：回傳 rgb 與覆蓋度。天空與海面倒影共用，倒影才會有雲。
vec4 cloudLayer(vec3 ro, vec3 rd, int oct) {
  if (rd.y <= 0.0 || uCloud < 0.01) return vec4(0.0);
  float t = (CLOUD_Y - ro.y) / rd.y;
  if (t <= 0.0) return vec4(0.0);
  vec2 xz = ro.xz + rd.xz * t;
  float cosT = dot(rd, uSunDir);
  float den = cloudDensity(xz, oct);
  float thick = cloudDensity(xz + uSunDir.xz * 400.0, 4);
  vec3 lit = uSunColor * (0.75 - 0.45 * thick) * (0.6 + 0.6 * hgPhase(cosT, 0.6) * 12.0) + uAmbient * 1.6;
  if (uCinematic > 0.5) lit += sunHalo(rd) * (1.0 - thick) * 0.55;
  float fade = exp(-t / 60000.0) * smoothstep(0.03, 0.14, rd.y);
  return vec4(lit, den * fade * 0.92);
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
  vec4 cl = cloudLayer(cameraPosition, rd, 5);
  col = mix(col, cl.rgb, cl.a);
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
#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
varying float vFragDepth;
#endif
void main() {
  vUv = uv;
  vec3 p = position;
  #ifdef DETAIL
    p.y = mix(coarseHeight, position.y, uFade);
  #endif
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
  vFragDepth = 1.0 + gl_Position.w;
  #endif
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

// 將紋路固定在斷崖的側面，避免陡坡上只看得到拉長的正射影像。
// 回傳亮度顆粒、裂隙及用來計算受光法線的相對起伏，不改變高程。
vec3 cliffRock(vec3 p, float fp) {
  vec2 q = vec2(dot(p.xz, vec2(0.73, -0.67)), p.y + dot(p.xz, vec2(0.19, 0.13)));
  vec2 uv = q * vec2(0.023, 0.015);
  float beds, joints, grain;
  if (uLite > 0.5) {
    // 手機減少倍頻，保留大塊岩層的輪廓。
    uv += vnoise(uv * 0.67) - 0.5;
    beds = abs(fbm(uv * vec2(1.1, 3.3), 2) - 0.40);
    joints = abs(fbm(uv * vec2(4.5, 1.35), 2) - 0.37);
    grain = vnoise(q * 0.28);
  } else {
    uv += 1.75 * (vec2(fbm(uv * 0.67, 4), fbm(uv * 0.75 + 7.5, 4)) - 0.5);
    beds = abs(fbm(uv * vec2(1.1, 3.3), 5) - 0.52);
    joints = abs(fbm(uv * vec2(4.5, 1.35), 5) - 0.48);
    grain = fbm(q * 0.68, 4);
  }
  grain = mix(grain, 0.47, smoothstep(0.75, 3.5, fp));
  float fracture = smoothstep(0.008, 0.086, min(beds, joints));
  return vec3(grain, fracture, joints * 0.82 + beds * 0.48 + fracture * 0.14 + grain * 0.09);
}

void main() {
  // 每像素覆蓋的地面公尺數；要在任何 discard 之前取導數
  // 斜視時像素在地面上是長條；取面積平均的邊長，細紋才不會在斜視下全被濾掉
  vec3 dx = dFdx(vWorld), dy = dFdy(vWorld);
  vec2 fdx = dx.xz, fdy = dy.xz;
  float fp = max(sqrt(abs(fdx.x * fdy.y - fdx.y * fdy.x)), 0.05);
  float nearby = 0.0;
  vec3 rock = vec3(0.0);
  vec2 slope = vec2(0.0);
  if (uCliffPreview > 0.5 && uIsOuter < 0.5) {
    nearby = 1.0 - smoothstep(1400.0, 5500.0, distance(vWorld, cameraPosition));
    if (nearby > 0.0) rock = cliffRock(vWorld, fp);
    // 僅在整次繪製共用的 uniform 條件內取導數，避開逐像素分支及 discard。
    slope = vec2(dFdx(rock.z), dFdy(rock.z));
  }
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

  // ---- 程序細節：影像只有 28 m/像素，近處補上不超過像素解析度的細紋 ----
  // 每個波長只在「一個像素遠小於波長」時才加入，所以不會混疊閃爍。
  float nearK = 1.0 - smoothstep(5000.0, 14000.0, length(vWorld - cameraPosition));
  if (nearby > 0.0) {
    float cliff = 1.0 - smoothstep(0.48, 0.88, n.y);
    float rockBand = max(cliff, 0.82 * (1.0 - smoothstep(45.0, 185.0, vWorld.y))) * nearby;
    vec3 r1 = cross(dy, n), r2 = cross(n, dx);
    float det = dot(dx, r1);
    vec3 grad = sign(det) * (slope.x * r1 + slope.y * r2) / max(abs(det), 0.0001);
    n = normalize(n - (1.2 + rockBand * 1.4) * nearby * grad / max(1.0, length(grad)));
    vec3 stone = (vec3(l) * 0.77 + vec3(0.031, 0.036, 0.042))
      * (0.82 + 0.33 * smoothstep(0.30, 0.63, rock.x) + 0.36 * rock.y);
    float exposed = 1.0 - smoothstep(0.01, 0.08, alb.g - alb.r);
    alb = mix(alb, stone, 0.58 * exposed * rockBand) * (1.0 + nearby * (0.54 * (rock.x - 0.47) + 0.16 * (rock.y - 0.5)));
  }
  nearK *= 1.0 - nearby;
  if (nearK > 0.0) {
    float green = clamp((alb.g - alb.r) * 5.0, 0.0, 1.0);
    float w1 = smoothstep(2.5, 7.0, 24.0 / fp), w2 = smoothstep(2.5, 7.0, 8.0 / fp);
    vec2 q1 = vWorld.xz / 24.0, q2 = vWorld.xz / 8.0;
    float a1 = vnoise(q1), a2 = vnoise(q2);
    alb *= 1.0 + ((a1 - 0.5) * w1 * 0.7 + (a2 - 0.5) * w2 * 0.8 * (1.0 - uLite)) * mix(0.35, 0.9, green) * nearK;
    if (uLite < 0.5) {
      // 同一組雜訊傾斜法線，讓斜坡有林冠／岩面的起伏受光
      float e = 0.3;
      vec2 gd = vec2(vnoise(q1 + vec2(e, 0.0)) - a1, vnoise(q1 + vec2(0.0, e)) - a1) * w1 * 0.5
              + vec2(vnoise(q2 + vec2(e, 0.0)) - a2, vnoise(q2 + vec2(0.0, e)) - a2) * w2 * 0.7;
      n = normalize(n + vec3(-gd.x, 0.0, -gd.y) * nearK * 0.6);
    }
  }
  // 海岸：潮濕深色沙、白浪線（只在海拔 1–4.5 m 的窄帶）
  float shore = 1.0 - smoothstep(1.0, 4.5, vWorld.y);
  if (shore > 0.0) {
    float surge = fbm(vWorld.xz / 7.0 + vec2(uTime * 0.25, -uTime * 0.15), 2);
    float line = smoothstep(0.5, 0.8, surge + (1.0 - smoothstep(1.0, 2.0, vWorld.y)) * 0.55);
    float res = smoothstep(1.5, 5.0, 7.0 / fp);
    alb *= mix(1.0, 0.72, shore);
    alb = mix(alb, vec3(0.92, 0.95, 0.96), line * shore * res * 0.75);
  }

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
  if (uCliffPhotoLight > 0.5) col *= vec3(0.46, 0.52, 0.46);

  // 海面以下交給海面材質
  col = aerial(col, cameraPosition, vWorld);
  vec3 rd = vWorld - cameraPosition;
  float dist = length(rd);
  col = mist(col, cameraPosition, rd / dist, dist);
  gl_FragColor = vec4(col, 1.0);
  WRITE_LOG_DEPTH
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const waterFrag = /* glsl */`
${common}
uniform sampler2D uCoast;     // 到陸地的距離（0..6000 m 正規化）
uniform vec4 uCoastBounds;
uniform sampler2D uShore;     // 清水斷崖局部的高解析岸距
uniform vec4 uShoreBounds;
uniform float uShoreRange;
varying vec3 vWorld;
varying vec2 vUv;
// 海面斜率場：7 個倍頻的等向雜訊（波長 160 m → 2.5 m），每個倍頻旋轉方向並依色散速度漂移。
// 每個倍頻只在波長遠大於像素時才算入法線；沒解析的斜率變異不丟掉，而是累加成粗糙度（Toksvig 式），
// 所以遠處高光是變寬變柔而不是混疊閃爍，近處仍有穩定移動的細閃光。
// 回傳外觀法線斜率（較寬鬆）；gg 為太陽閃光法線斜率（較嚴格）。
vec2 oceanSlope(vec2 xz, float fp, out vec2 gg, out float lost) {
  vec2 gr = vec2(0.0);
  gg = vec2(0.0);
  lost = 0.0;
  float lam = 160.0;
  mat2 R = mat2(0.8, 0.6, -0.6, 0.8);
  vec2 dir = vec2(0.8, 0.6);
  vec2 p = xz;
  for (int i = 0; i < 7; i++) {
    if (i >= uOceanOct) { lost += 0.0017; continue; }   // 略過的倍頻當成粗糙度
    vec2 q = (p + dir * uTime * 0.75 * sqrt(lam)) / (lam * 0.5);
    float e = 0.25;
    vec2 g = vec2(vnoise(q + vec2(e, 0.0)) - vnoise(q - vec2(e, 0.0)),
                  vnoise(q + vec2(0.0, e)) - vnoise(q - vec2(0.0, e))) / (2.0 * e);
    g *= 0.05;                                    // 每倍頻斜率均方根約 0.035（平坦斜率譜）
    float w = smoothstep(2.0, 6.0, lam / fp);
    float wg = smoothstep(3.5, 10.0, lam / fp);
    gr += g * w;
    gg += g * wg;
    lost += (1.0 - wg) * 0.0017;                  // 該倍頻的期望斜率變異（Beckmann m²）
    p = R * p + 17.3;
    dir = R * dir;
    lam *= 0.5;
  }
  return gr;
}
void main() {
  vec3 rd0 = vWorld - cameraPosition;
  float dist = length(rd0);
  vec3 rd = rd0 / dist;
  vec2 dx = dFdx(vWorld.xz), dy = dFdy(vWorld.xz);
  float fp = max(max(length(dx), length(dy)), 0.05);   // 每像素覆蓋的水面公尺數
  vec2 gg; float lost;
  vec2 gr = oceanSlope(vWorld.xz, fp, gg, lost);
  vec2 shoreUv = vec2(0.0);
  float localSea = 0.0;
  if (uCliffPreview > 0.5 && uShoreRange > 0.0) {
    shoreUv = (vWorld.xz - uShoreBounds.xz) / (uShoreBounds.yw - uShoreBounds.xz);
    vec2 edge = min(shoreUv, 1.0 - shoreUv);
    // 圖幅邊緣和遠景都漸變回原有海面。
    localSea = smoothstep(0.0, 0.04, min(edge.x, edge.y)) * (1.0 - smoothstep(5500.0, 7200.0, dist));
    float calm = mix(1.0, 0.68, localSea);
    gr *= calm;
    gg *= calm;
  }
  float farFlat = 1.0 - smoothstep(8000.0, 30000.0, dist);   // 極遠處是平的，只剩天空倒影
  gr *= farFlat; gg *= farFlat;
  vec3 ng = normalize(vec3(-gg.x, 1.0, -gg.y));
  vec3 n = normalize(vec3(-gr.x, 1.0, -gr.y));
  vec3 r = reflect(rd, n);
  r.y = abs(r.y);
  float cosV = max(dot(n, -rd), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - cosV, 5.0);
  // 近岸淺水：由陸地距離場得到青綠色淺灘，外海深藍
  vec2 cuv = (vWorld.xz - uCoastBounds.xz) / (uCoastBounds.yw - uCoastBounds.xz);
  float coast = (cuv.x < 0.0 || cuv.x > 1.0 || cuv.y < 0.0 || cuv.y > 1.0) ? 1.0 : texture2D(uCoast, cuv).r;
  float shelf = exp(-coast * 6000.0 / 2200.0);
  vec3 lightK = uAmbient * 1.4 + uSunColor * max(uSunDir.y, 0.0) * 0.35;
  vec3 deep = vec3(0.006, 0.028, 0.045) * lightK;
  vec3 shallow = vec3(0.030, 0.150, 0.150) * lightK;
  vec3 body = mix(deep, shallow, shelf * 0.85);
  body = mix(body, vec3(0.004, 0.051, 0.093) * lightK, localSea);
  vec3 rg = reflect(rd, ng);
  rg.y = abs(rg.y);
  vec3 refl = skyRadiance(normalize(rg + vec3(0.0, 0.02, 0.0)));
  if (uLite < 0.5) {   // 手機省略雲倒影
    vec4 cl = cloudLayer(vWorld, r, 4);
    refl = mix(refl, cl.rgb, cl.a * (1.0 - localSea));
  }
  vec3 col = mix(body, refl, fres * 0.9);
  if (uCliffPhotoLight > 0.5) col = mix(vec3(0.001, 0.108, 0.288), refl, fres * 0.18);
  // 太陽高光：被濾掉的細浪使高光變寬變暗（能量守恆），遠處不再一閃一閃
  vec3 hv = normalize(uSunDir - rd);
  float ch = max(dot(ng, hv), 1e-3);
  float m2 = 0.002 + lost;                       // Beckmann 粗糙度（斜率變異）
  float D = exp(-(1.0 - ch * ch) / (ch * ch * m2)) / (3.14159 * m2 * ch * ch * ch * ch);
  float spec = D * 0.06 * smoothstep(0.0, 0.08, uSunDir.y);
  col += uSunColor * spec * cloudShadow(vWorld);
  if (localSea > 0.0) {
    float shore = textureLod(uShore, shoreUv, 0.0).r * uShoreRange;
    if (shore < 470.0) {
      vec2 p = vWorld.xz;
      float chop = fbm(p / vec2(17.0, 10.0) + vec2(uTime * 0.14, 0.0), uLite > 0.5 ? 2 : 4);
      float shoal = (1.0 - smoothstep(28.0, 470.0, shore)) * (0.67 + 0.57 * chop);
      vec3 shallowTint = mix(vec3(0.001, 0.085, 0.066), vec3(0.001, 0.043, 0.025), uCliffPhotoLight);
      col = mix(col, col * vec3(0.52, 1.42, 1.33) + shallowTint, localSea * shoal * 0.83);
      if (shore < 78.0) {
        float froth = fbm(p * 0.31 - vec2(0.18, 0.11) * uTime, uLite > 0.5 ? 2 : 3);
        float front = 0.5 + 0.5 * cos(shore * 0.23 + uTime * 1.6 + chop * 7.0);
        float foam = (1.0 - smoothstep(5.0, 78.0, shore))
          * smoothstep(0.65, 1.15, front * 0.60 + froth * 0.54 + chop * 0.38);
        col = mix(col, vec3(0.90, 0.94, 0.97), localSea * foam * 0.94);
      }
    }
  }
  col = aerial(col, cameraPosition, vWorld);
  col = mist(col, cameraPosition, rd, dist);
  gl_FragColor = vec4(col, 1.0);
  WRITE_LOG_DEPTH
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

// ---- 星空：真實星表（d3-celestial，≤5 等）依時間換算方位，太陽沒入地平線 6° 後漸亮 ----
export const starVert = /* glsl */`
${common}
attribute vec3 aColor;
attribute float aMag;
attribute float aSeed;
uniform float uStarFade;
uniform float uPixel;
varying vec3 vCol;
varying float vAlpha;
void main() {
  vec3 dir = normalize(position);
  float a = uStarFade * smoothstep(0.0, 0.06, dir.y);
  // 高空雲擋星：用天空同一層雲的覆蓋度
  if (uCloud > 0.01 && dir.y > 0.0) {
    float t = (CLOUD_Y - cameraPosition.y) / dir.y;
    if (t > 0.0) a *= 1.0 - 0.75 * cloudDensity(cameraPosition.xz + dir.xz * t, 3);
  }
  a *= 1.0 - 0.2 * uMist;
  float flux = pow(10.0, -0.4 * (aMag - 3.0));
  a *= clamp(0.9 + 0.9 * flux, 0.0, 3.2) * (0.86 + 0.14 * sin(uTime * (1.7 + aSeed * 2.3) + aSeed * 40.0));
  vCol = mix(aColor, vec3(1.0), 0.35);
  vAlpha = a;
  gl_PointSize = clamp(17.0 - 2.0 * aMag, 6.0, 20.0) * uPixel;
  gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + dir * 120000.0, 1.0);
  gl_Position.z = gl_Position.w;
}`;

export const starFrag = /* glsl */`
varying vec3 vCol;
varying float vAlpha;
void main() {
  if (vAlpha < 0.004) discard;
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c) * 2.0;
  // 亮核＋柔和光暈，小螢幕上也看得出來
  float core = smoothstep(0.30, 0.0, r) * 1.4;
  float halo = exp(-r * r * 5.0) * 0.7 * (1.0 - smoothstep(0.75, 1.0, r));
  gl_FragColor = vec4(vCol * vAlpha * (core + halo), 1.0);
}`;

