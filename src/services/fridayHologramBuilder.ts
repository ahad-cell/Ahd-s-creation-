import * as THREE from 'three';

export interface FridayUpdateParams {
  time: number;
  aiLevel: number;
  userLevel: number;
  isSpeaking: boolean;
  isInterrupted: boolean;
  isSleepMode: boolean;
  isRedAlert: boolean;
  isLightningGold: boolean;
  primaryColor: THREE.Color;
  secondaryColor: THREE.Color;
  dimFactor: number;
  mouseX: number;
  mouseY: number;
  visibilityWeight: number; // 0..1 smooth crossfade weight
}

export interface FridayHologramRig {
  group: THREE.Group;
  update: (params: FridayUpdateParams) => void;
  dispose: () => void;
}

// --- GLSL SIMPLEX / VALUE 3D NOISE HELPERS FOR CYBER-SMOKE & ORGANIC HAIR FLOW ---
const GLSL_NOISE_CHUNK = /* glsl */ `
  float hash31(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  float noise3D(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);

    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);

    float nxy0 = mix(nx00, nx10, f.y);
    float nxy1 = mix(nx01, nx11, f.y);

    return mix(nxy0, nxy1, f.z);
  }

  float fbm3D(vec3 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 3; i++) {
      v += a * noise3D(p);
      p = p * 2.04 + vec3(1.7, -2.3, 1.1);
      a *= 0.48;
    }
    return v;
  }
`;

// 1. ETHEREAL FRESNEL SILHOUETTE SHADER (NO BULB EXPANSION, FINE HOLOGRAPHIC SCANLINES, CYBER-SMOKE BASE DISSOLVE)
const SILHOUETTE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vLocalPos = position;

    // Subtle serene human breathing in upper chest/shoulders ONLY — zero whole-mesh bulb inflation!
    vec3 displaced = position;
    float breath = sin(uTime * 1.45) * 0.0045;
    float chestMask = smoothstep(0.05, -0.45, position.y) * smoothstep(-1.05, -0.35, position.y);
    displaced.y += breath * chestMask;
    displaced.z += breath * 0.65 * chestMask;

    vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
    vec4 mvPos = viewMatrix * worldPos;

    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);

    gl_Position = projectionMatrix * mvPos;
  }
`;

const SILHOUETTE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uVoiceLevel;
  uniform float uUserLevel;
  uniform float uDimFactor;
  uniform float uOpacityScale;
  uniform float uAlertPulse;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uAccentMagenta;
  uniform vec3 uInterruptColor;
  uniform float uInterrupted;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  varying vec2 vUv;

  ${GLSL_NOISE_CHUNK}

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    vec3 WN = normalize(vWorldNormal);

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float rimFactor = 1.0 - ndotv;

    // Crisp outer Fresnel rim glow + soft inner volumetric falloff (hollow translucent glass-energy feel)
    float fresnelSharp = pow(rimFactor, 2.85);
    float fresnelMid = pow(rimFactor, 1.75);
    float fresnelSoft = pow(rimFactor, 1.15);

    // Sculpted lighting accents on cheekbones, jawline, slender neck, and collarbones
    vec3 keyLightDir = normalize(vec3(0.78, 0.22, 0.58));
    vec3 fillLightDir = normalize(vec3(-0.65, 0.15, 0.45));
    float keyLight = smoothstep(-0.05, 0.92, dot(WN, keyLightDir));
    float fillLight = smoothstep(0.0, 0.90, dot(WN, fillLightDir));

    // Distinct shadow under the chin/jaw so head and slender neck never merge into a bulb
    float underChinMask = smoothstep(-0.04, 0.14, vLocalPos.y) * (1.0 - smoothstep(0.14, 0.25, vLocalPos.y));
    float underChinShadow = underChinMask * clamp(-WN.y, 0.0, 1.0) * smoothstep(-0.05, 0.20, vLocalPos.z);

    // Fine holographic scanning lines + traveling voice energy ripple along the rim
    float fineScanlines = 0.86 + 0.14 * sin(vLocalPos.y * 195.0 - uTime * 7.5);
    float microScan = 0.92 + 0.08 * cos(vLocalPos.y * 420.0 + uTime * 14.0);
    float scanBand = pow(0.5 + 0.5 * sin(vLocalPos.y * 7.5 - uTime * (2.6 + uVoiceLevel * 3.5)), 4.0);

    // Audio-reactive ripple travels purely as luminous energy along the Fresnel rim & scanlines
    float voiceRipple = (uVoiceLevel * 1.15 + uUserLevel * 0.35 + uAlertPulse) *
      (0.55 + 0.45 * sin(vLocalPos.y * 16.0 - uTime * 11.0));

    // CYBER-SMOKE DIGITAL NOISE DISSOLVE AT BOTTOM OF CHEST / SHOULDERS
    // Instead of a hard horizontal border, 3D FBM noise erodes the bottom into floating digital smoke
    vec3 smokeCoord = vec3(vLocalPos.x * 3.8, vLocalPos.y * 3.4 - uTime * 0.55, vLocalPos.z * 3.8 + uTime * 0.25);
    float smokeNoise = fbm3D(smokeCoord);
    float radialDist = length(vLocalPos.xz);
    float heightMask = smoothstep(-1.06, -0.44, vLocalPos.y + (smokeNoise - 0.48) * 0.34 - radialDist * 0.12);
    float smokeEdgeGlow = smoothstep(0.02, 0.28, heightMask) * (1.0 - smoothstep(0.28, 0.65, heightMask));

    if (heightMask < 0.01) discard;

    vec3 baseCyan = mix(uPrimaryColor, uInterruptColor, uInterrupted * 0.55);
    vec3 hotWhiteCyan = mix(baseCyan, vec3(0.95, 0.995, 1.0), 0.78);

    // Subtle indigo/magenta iridescent shimmer on grazing rim and lower cyber-smoke edge
    float iridMask = pow(rimFactor, 2.2) * (0.35 + 0.65 * fillLight) + smokeEdgeGlow * 0.65;
    vec3 iridTint = mix(uSecondaryColor, uAccentMagenta, 0.42);

    // Deep translucent dark interior so silhouette feels like a hollow volumetric hologram, not a solid mannequin
    vec3 interiorVoid = vec3(0.005, 0.018, 0.042) * (1.0 - underChinShadow * 0.75);

    float rimIntensity =
      fresnelSharp * (1.45 + voiceRipple * 0.95) +
      fresnelMid * (0.42 + keyLight * 0.55 + scanBand * 0.35) +
      keyLight * fresnelSoft * (0.48 + voiceRipple * 0.45) +
      smokeEdgeGlow * (0.65 + voiceRipple * 0.40);

    rimIntensity *= (1.0 - underChinShadow * 0.68) * fineScanlines * microScan;

    vec3 col = interiorVoid;
    col += baseCyan * rimIntensity * 0.95;
    col += iridTint * iridMask * (0.34 + voiceRipple * 0.28);
    col += hotWhiteCyan * pow(clamp(fresnelSharp * 0.95 + keyLight * fresnelMid * 0.75, 0.0, 1.4), 2.1) * (0.68 + voiceRipple * 0.45);

    // Translucent center (0.28..0.42) and bright rim (up to 0.94) so volumetric point cloud shines through
    float alpha = (0.30 + fresnelMid * 0.52 + fresnelSharp * 0.35 + keyLight * 0.18) * heightMask;
    alpha *= (0.88 + 0.12 * fineScanlines) * uDimFactor * uOpacityScale;

    gl_FragColor = vec4(col * uDimFactor, clamp(alpha, 0.0, 0.95));
  }
`;

// 2. VOLUMETRIC HOLOGRAPHIC SURFACE POINT-CLOUD SHADER (FINE RIM & CONTOUR PARTICLES THAT DANCE WITH VOICE)
const SURFACE_POINTS_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uVoiceLevel;
  uniform float uUserLevel;
  uniform float uPixelRatio;

  attribute float aPhase;
  attribute float aRimWeight;

  varying float vAlpha;
  varying float vColorMix;
  varying vec3 vLocalPos;

  ${GLSL_NOISE_CHUNK}

  void main() {
    vLocalPos = position;

    vec3 pos = position;

    // Gentle organic shimmer along surface normals — particles dance with audio volume without bloating the head
    float wave = sin(pos.y * 12.0 - uTime * 6.5 + aPhase * 6.2831);
    float audioDance = (uVoiceLevel * 0.024 + uUserLevel * 0.009) * wave * aRimWeight;
    pos += normal * audioDance;

    // Cyber-smoke upward drift at the lower chest/shoulder base (y < -0.52)
    float smokeZone = smoothstep(-0.48, -0.98, position.y);
    if (smokeZone > 0.001) {
      float cycle = fract(uTime * 0.22 + aPhase);
      pos.y -= cycle * 0.14 * smokeZone;
      pos.x += sin(uTime * 1.4 + aPhase * 9.0) * 0.045 * smokeZone;
      pos.z += cos(uTime * 1.2 + aPhase * 7.0) * 0.045 * smokeZone;
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    vec3 viewN = normalize(normalMatrix * normal);
    vec3 viewV = normalize(-mvPos.xyz);
    float grazing = pow(1.0 - clamp(abs(dot(viewN, viewV)), 0.0, 1.0), 1.6);

    float scanPulse = 0.65 + 0.35 * sin(pos.y * 160.0 - uTime * 8.0);
    float voiceSpark = 1.0 + (uVoiceLevel * 0.95 + uUserLevel * 0.35) * (0.5 + 0.5 * wave);

    // Fade out at bottom with cyber-smoke noise
    float n = noise3D(pos * 3.5 + vec3(0.0, -uTime * 0.4, 0.0));
    float bottomFade = smoothstep(-1.08, -0.45, pos.y + (n - 0.5) * 0.28);

    vAlpha = clamp((0.18 + grazing * 0.78) * scanPulse * voiceSpark * bottomFade, 0.0, 1.0);
    vColorMix = clamp(grazing * 0.65 + (1.0 - bottomFade) * 0.5 + 0.25 * sin(aPhase * 12.0 + uTime * 2.0), 0.0, 1.0);

    float ptSize = (2.2 + grazing * 2.4 + uVoiceLevel * 1.8) * uPixelRatio * (3.5 / max(1.0, -mvPos.z));
    gl_PointSize = ptSize;
  }
`;

const SURFACE_POINTS_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uAccentMagenta;
  uniform float uDimFactor;
  uniform float uOpacityScale;

  varying float vAlpha;
  varying float vColorMix;
  varying vec3 vLocalPos;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r2 = dot(c, c);
    if (r2 > 0.25) discard;

    float glow = exp(-r2 * 18.0);
    vec3 col = mix(uPrimaryColor, mix(uSecondaryColor, uAccentMagenta, 0.38), vColorMix * 0.55);
    col = mix(col, vec3(0.94, 0.99, 1.0), exp(-r2 * 48.0) * 0.65);

    float alpha = glow * vAlpha * uDimFactor * uOpacityScale * 0.75;
    if (alpha < 0.005) discard;

    gl_FragColor = vec4(col * uDimFactor, alpha);
  }
`;

// 3. ORGANIC FLOWING DIGITAL ENERGY HAIR STRANDS SHADER (SILKY CURVES CASCADING BACKWARDS & DOWNWARDS + EMBER DISINTEGRATION)
const HAIR_STRAND_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uVoiceLevel;
  uniform float uUserLevel;

  attribute float aAlong;       // 0 at scalp root -> 1 at strand tip
  attribute float aStrandPhase; // per-strand random phase
  attribute float aLayer;       // 0 = core lock, 1 = outer gossamer filament

  varying float vAlong;
  varying float vStrandPhase;
  varying float vLayer;
  varying float vVoiceWave;

  void main() {
    vAlong = aAlong;
    vStrandPhase = aStrandPhase;
    vLayer = aLayer;

    vec3 pos = position;

    // Pin smoothly at the scalp (aAlong = 0) and flow organically backwards & downwards toward the tips
    float flex = smoothstep(0.05, 0.92, aAlong) * pow(aAlong, 1.25);

    // Audio-reactive traveling energy wave running down each hair strand from crown to tips
    float waveSpeed = 2.1 + uVoiceLevel * 2.8 + uUserLevel * 0.8;
    float phase = aAlong * 5.2 - uTime * waveSpeed + aStrandPhase * 6.2831;
    float wave1 = sin(phase);
    float wave2 = cos(aAlong * 8.5 - uTime * (waveSpeed * 1.25) + aStrandPhase * 11.3);

    vVoiceWave = 0.5 + 0.5 * sin(aAlong * 9.0 - uTime * (4.5 + uVoiceLevel * 5.0) + aStrandPhase * 6.2831);

    // Gentle ethereal breeze + smooth audio-reactive ripple (never rigid wings!)
    float amp = (0.026 + aLayer * 0.016) + (uVoiceLevel * 0.052 + uUserLevel * 0.018) * (0.6 + 0.4 * vVoiceWave);

    float sideSign = sign(pos.x + 0.0001);
    pos.x += (wave1 * 0.75 + wave2 * 0.25 * sideSign) * amp * flex;
    pos.y += (wave2 * 0.40 + uVoiceLevel * 0.022) * amp * flex;
    pos.z += (wave1 * 0.45 - 0.15 * uVoiceLevel) * amp * flex;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HAIR_STRAND_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uVoiceLevel;
  uniform float uUserLevel;
  uniform float uDimFactor;
  uniform float uOpacityScale;
  uniform float uAlertPulse;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uAccentMagenta;
  uniform vec3 uInterruptColor;
  uniform float uInterrupted;

  varying float vAlong;
  varying float vStrandPhase;
  varying float vLayer;
  varying float vVoiceWave;

  void main() {
    // Smooth root fade-in at scalp and soft ember disintegration toward the tips (vAlong -> 1.0)
    float rootFade = smoothstep(0.0, 0.10, vAlong);
    float tipDissolve = 1.0 - smoothstep(0.52, 0.98, vAlong);

    // Fine traveling digital energy packets disintegrating near the tips
    float packetNoise = 0.5 + 0.5 * sin(vAlong * 28.0 - uTime * (4.2 + uVoiceLevel * 5.5) + vStrandPhase * 19.0);
    float emberBreakup = mix(1.0, smoothstep(0.22, 0.85, packetNoise), smoothstep(0.45, 0.95, vAlong));

    float voiceEnergy = uVoiceLevel * (0.85 + 0.65 * vVoiceWave) + uUserLevel * 0.30 + uAlertPulse;

    vec3 mainCyan = mix(uPrimaryColor, uInterruptColor, uInterrupted * 0.5);
    // Blend from luminous cyan at crown/mid-locks into subtle indigo/magenta highlights toward the disintegrating tips
    float tipTintFactor = smoothstep(0.35, 0.92, vAlong) * (0.45 + 0.35 * sin(vStrandPhase * 9.0 + uTime));
    vec3 col = mix(mainCyan, mix(uSecondaryColor, uAccentMagenta, 0.52), tipTintFactor);

    // Hot white-cyan energy pulses dancing down the hair when FRIDAY speaks
    float pulseCrest = pow(vVoiceWave, 2.4) * (0.35 + uVoiceLevel * 0.95);
    col = mix(col, vec3(0.94, 0.995, 1.0), clamp(pulseCrest + (1.0 - vAlong) * 0.25, 0.0, 0.85));

    float baseAlpha = mix(0.44, 0.26, vLayer);
    float alpha = rootFade * tipDissolve * emberBreakup * baseAlpha * (0.78 + voiceEnergy * 0.72) * uDimFactor * uOpacityScale;

    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col * (0.92 + voiceEnergy * 0.55) * uDimFactor, clamp(alpha, 0.0, 0.90));
  }
`;

// 4. SOFT GOSSAMER HAIR VEIL RIBBON SHADER (TRANSLUCENT VOLUMETRIC MIST BETWEEN THE FINE STRANDS)
const HAIR_VEIL_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uVoiceLevel;
  uniform float uUserLevel;

  attribute float aPhase;

  varying vec2 vUv;
  varying float vPhase;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vUv = uv;
    vPhase = aPhase;

    vec3 pos = position;
    float flex = smoothstep(0.05, 0.95, uv.x) * pow(uv.x, 1.2);
    float speed = 1.65 + uVoiceLevel * 1.9 + uUserLevel * 0.5;
    float t = uTime * speed + aPhase;

    float wave1 = sin(uv.x * 4.2 - t);
    float wave2 = cos(uv.x * 7.0 - t * 1.25 + uv.y * 2.0);
    float amp = 0.032 + uVoiceLevel * 0.048 + uUserLevel * 0.015;

    pos.x += wave1 * amp * flex * 0.85;
    pos.y += wave2 * amp * flex * 0.42;
    pos.z += (wave1 * 0.45 + wave2 * 0.35) * amp * flex;

    vLocalPos = pos;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);

    gl_Position = projectionMatrix * mvPos;
  }
`;

const HAIR_VEIL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uVoiceLevel;
  uniform float uUserLevel;
  uniform float uDimFactor;
  uniform float uOpacityScale;
  uniform float uAlertPulse;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uAccentMagenta;
  uniform vec3 uInterruptColor;
  uniform float uInterrupted;

  varying vec2 vUv;
  varying float vPhase;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  ${GLSL_NOISE_CHUNK}

  void main() {
    // Soft feathering across width and dissolving into mist at tips
    float widthEnv = pow(sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265), 1.65);
    float rootEnv = smoothstep(0.0, 0.12, vUv.x);
    float tipEnv = 1.0 - smoothstep(0.45, 0.96, vUv.x);

    // Fine multi-strand silk texture inside the gossamer veil
    float flow = uTime * (1.8 + uVoiceLevel * 2.4) + vPhase;
    float fineFilaments = 0.5 + 0.5 * sin(vUv.y * 34.0 + sin(vUv.x * 5.0 - flow * 0.7) * 1.5);
    fineFilaments = pow(fineFilaments, 1.85);

    // Disintegrate lower tips with 3D noise so there are zero solid ribbon edges
    float tipNoise = noise3D(vLocalPos * 4.5 + vec3(0.0, uTime * 0.8, -uTime * 0.5));
    float noiseMask = smoothstep(0.18, 0.75, tipNoise + (1.0 - vUv.x) * 0.45);

    float travelWave = 0.5 + 0.5 * sin(vUv.x * 7.5 - uTime * (3.5 + uVoiceLevel * 4.2) + vPhase * 2.0);
    float voiceBoost = uVoiceLevel * (0.75 + 0.55 * travelWave) + uUserLevel * 0.25 + uAlertPulse;

    vec3 mainCol = mix(uPrimaryColor, uInterruptColor, uInterrupted * 0.5);
    vec3 tipCol = mix(uSecondaryColor, uAccentMagenta, 0.48);
    vec3 col = mix(mainCol, tipCol, smoothstep(0.35, 0.92, vUv.x) * 0.6);
    col = mix(col, vec3(0.92, 0.99, 1.0), fineFilaments * (0.28 + voiceBoost * 0.35));

    float alpha = widthEnv * rootEnv * tipEnv * noiseMask * (0.14 + fineFilaments * 0.22);
    alpha *= (0.80 + voiceBoost * 0.65) * uDimFactor * uOpacityScale;

    if (alpha < 0.003) discard;
    gl_FragColor = vec4(col * uDimFactor, clamp(alpha, 0.0, 0.72));
  }
`;

// 5. FLOATING PARTICLE EMBERS & CYBER-SMOKE DUST SHADER (CYAN #00F0FF + SUBTLE MAGENTA/INDIGO HIGHLIGHTS)
const EMBER_PARTICLES_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uVoiceLevel;
  uniform float uUserLevel;
  uniform float uPixelRatio;

  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aKind; // 0 = hair tip ember, 1 = cyber-smoke base mist, 2 = upward energy dust

  varying float vAlpha;
  varying float vKind;
  varying float vColorSeed;

  void main() {
    vKind = aKind;
    vColorSeed = fract(aPhase * 3.71);

    vec3 pos = position;
    float t = uTime * aSpeed + aPhase * 6.2831;
    float cycle = fract(uTime * 0.16 * aSpeed + aPhase);

    if (aKind < 0.5) {
      // Hair tip embers: detach from cascading hair locks, drift backwards/downwards & curl gently upward at the very end
      float drift = cycle;
      pos.x += sin(t * 1.1) * 0.045 + sign(pos.x) * drift * 0.11;
      pos.y += -drift * 0.14 + pow(drift, 2.2) * 0.18 + cos(t * 1.3) * 0.025;
      pos.z += -drift * 0.14 + sin(t * 0.9) * 0.04;

      // Dance in sync with audio waves
      float voiceDance = (uVoiceLevel * 0.075 + uUserLevel * 0.025) * sin(t * 3.2 + pos.y * 6.0);
      pos.xy += normalize(pos.xy + vec2(0.001)) * voiceDance;

      vAlpha = sin(cycle * 3.14159265) * (0.55 + uVoiceLevel * 0.55);
    } else if (aKind < 1.5) {
      // Cyber-smoke base particles: dissolve from lower shoulders/chest into ground plane ripples
      float drift = cycle;
      pos.x += sin(t * 0.8 + pos.z * 3.0) * 0.07 * (1.0 + drift * 0.5);
      pos.y += -drift * 0.18 + sin(t * 1.2) * 0.025;
      pos.z += cos(t * 0.75 + pos.x * 3.0) * 0.07 * (1.0 + drift * 0.5);

      vAlpha = sin(cycle * 3.14159265) * (0.48 + uVoiceLevel * 0.42);
    } else {
      // Floating holographic energy dust drifting serenely upward around the silhouette
      float rise = fract(uTime * 0.07 * aSpeed + aPhase);
      pos.y = -1.05 + rise * 2.15;
      pos.x += sin(t * 0.55 + rise * 4.0) * 0.065;
      pos.z += cos(t * 0.48 + rise * 4.0) * 0.065;

      vAlpha = sin(rise * 3.14159265) * (0.38 + 0.32 * sin(t * 2.4) + uVoiceLevel * 0.40);
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float audioScale = 1.0 + uVoiceLevel * 0.48 + uUserLevel * 0.18;
    gl_PointSize = aSize * audioScale * uPixelRatio * (3.6 / max(1.0, -mvPos.z));
  }
`;

const EMBER_PARTICLES_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uAccentMagenta;
  uniform vec3 uInterruptColor;
  uniform float uInterrupted;
  uniform float uVoiceLevel;
  uniform float uDimFactor;
  uniform float uOpacityScale;
  uniform float uAlertPulse;

  varying float vAlpha;
  varying float vKind;
  varying float vColorSeed;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r2 = dot(c, c);
    if (r2 > 0.25) discard;

    float softOrb = exp(-r2 * 16.0);
    float hotCenter = exp(-r2 * 52.0);

    // Mix primary cyan (#00f0ff) with subtle indigo/magenta ember highlights
    vec3 mainCol = mix(uPrimaryColor, uInterruptColor, uInterrupted * 0.5);
    vec3 highlightCol = mix(uSecondaryColor, uAccentMagenta, smoothstep(0.35, 0.85, vColorSeed));
    vec3 emberCol = mix(mainCol, highlightCol, smoothstep(0.42, 0.92, vColorSeed) * 0.68);
    emberCol = mix(emberCol, vec3(0.96, 1.0, 1.0), hotCenter * 0.75);

    float alpha = softOrb * vAlpha * (0.85 + uVoiceLevel * 0.45 + uAlertPulse) * uDimFactor * uOpacityScale;
    if (alpha < 0.004) discard;

    gl_FragColor = vec4(emberCol * uDimFactor, clamp(alpha, 0.0, 0.92));
  }
`;

// --- PROCEDURAL GEOMETRY BUILDERS ---

function smoothstepJS(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function gauss1D(val: number, center: number, sigma: number): number {
  const d = (val - center) / sigma;
  return Math.exp(-0.5 * d * d);
}

/**
 * Computes a natural, anatomically proportioned 3D human female head, slender neck, and shoulders point
 * for normalized height `v` (0..1) and azimuth `theta` (0..2PI, where cos(theta)=+1 is front face, sin(theta)=+1 is right).
 *
 * Key anatomical improvements to eliminate any "bulb/vase" shape:
 * 1. The head and neck are sculpted with a true human submental jawline overhang: the chin projects forward
 *    (`z ≈ +0.20`), while the slender cylindrical neck (`radius ≈ 0.112`) is centered behind the jaw (`z ≈ -0.045`),
 *    creating an unmistakable human chin-to-neck angle in front, 3/4, and profile views.
 * 2. Slender, graceful neck waist before sloping naturally down the trapezius into feminine clavicles & shoulders.
 * 3. Proportional human female facial planes: delicate oval chin, defined mandibular jawline, soft zygomatic
 *    cheekbones, gentle brow/forehead curve, and rounded occipital cranium.
 */
function sampleAnatomicalFemaleBust(v: number, theta: number, isCapRow: boolean): THREE.Vector3 {
  const yMin = -1.04;
  const yMax = 0.92;
  const y = yMin + v * (yMax - yMin);

  const sinT = Math.sin(theta); // -1 left, +1 right
  const cosT = Math.cos(theta); // +1 front face, -1 back of head

  // Anatomical landmarks along Y
  const yChin = 0.14;
  const yCollar = -0.24;

  // --- 1. COMPUTE SLENDER NECK & SHOULDER TORSO PROFILE ---
  let neckTorsoX = 0;
  let neckTorsoZ = 0;

  if (y >= yCollar) {
    // Slender human female neck (extends up to y = 0.24 inside the back of the jaw)
    const nt = Math.max(0, Math.min(1, (y - yCollar) / (0.22 - yCollar)));
    const neckWaist = Math.sin(nt * Math.PI); // narrowest in mid-neck
    const trapSlope = Math.pow(1.0 - nt, 2.35); // smooth trapezius flare at base of neck

    const rx = 0.114 - 0.012 * neckWaist + 0.115 * trapSlope;
    const rz = 0.118 - 0.010 * neckWaist + 0.065 * trapSlope;
    const zCenter = -0.048 - 0.014 * trapSlope;

    neckTorsoX = sinT * rx;
    neckTorsoZ = cosT * rz + zCenter;
  } else {
    // Graceful sloped shoulders, clavicles & upper bust (y: -1.04 .. -0.24)
    const st = (yCollar - y) / (yCollar - yMin); // 0 at collar -> 1 at bottom dissolve
    const shoulderReach = smoothstepJS(0.0, 0.34, st);
    const lowerTaper = 1.0 - 0.22 * smoothstepJS(0.45, 1.0, st);

    const rx = (0.229 + 0.56 * shoulderReach) * lowerTaper;
    const rz = (0.183 + 0.095 * Math.sin(Math.min(1.0, st * 1.1) * Math.PI * 0.85)) * (1.0 - 0.12 * st);
    const zCenter = -0.062 + 0.048 * smoothstepJS(0.10, 0.55, st);

    neckTorsoX = sinT * rx;
    neckTorsoZ = cosT * rz + zCenter;

    // Clavicle (collarbone) ridge & gentle upper chest contour on front hemisphere
    if (cosT > 0) {
      const clavicleRidge = gauss1D(st, 0.16, 0.07) * gauss1D(Math.abs(sinT), 0.55, 0.25);
      const chestPoise = gauss1D(st, 0.42, 0.22) * Math.pow(cosT, 1.3);
      neckTorsoZ += clavicleRidge * 0.028 + chestPoise * 0.046;
    }
    // Rounded deltoid shoulder cap
    const deltoidCap = gauss1D(st, 0.24, 0.12);
    neckTorsoX *= 1.0 + Math.abs(sinT) * deltoidCap * 0.065;
  }

  // Below the jawline region, return the slender neck / shoulder torso directly
  if (y < yChin - 0.04) {
    return new THREE.Vector3(neckTorsoX, y, neckTorsoZ);
  }

  // --- 2. COMPUTE PROPORTIONAL HUMAN FEMALE HEAD PROFILE (y: 0.14 chin -> 0.92 crown) ---
  const h = Math.max(0, Math.min(1, (y - yChin) / (yMax - yChin))); // 0 = chin tip, 1 = crown top

  // Cranial dome & oval chin vertical envelope
  const crownDome = Math.sqrt(Math.max(0.0001, 1.0 - Math.pow(Math.max(0, (h - 0.52) / 0.48), 2.05)));
  const chinEnvelope = Math.pow(smoothstepJS(0.0, 0.22, h), 0.65);

  // Frontal facial width: delicate chin tip -> V-taper mandible jaw -> sculpted cheekbones -> subtle temple taper -> forehead
  const chinW = 0.068 * (1.0 - smoothstepJS(0.0, 0.24, h));
  const mandibleW = 0.218 * smoothstepJS(0.02, 0.36, h) * (1.0 - 0.10 * smoothstepJS(0.58, 0.94, h));
  const zygomaW = 0.036 * gauss1D(h, 0.45, 0.12);
  const templeIn = -0.014 * gauss1D(h, 0.64, 0.09);
  const foreheadW = 0.016 * gauss1D(h, 0.74, 0.13);

  const headHalfWidth = (chinW + mandibleW + zygomaW + templeIn + foreheadW) * crownDome * (0.26 + 0.74 * chinEnvelope);

  // Cranial depth (front facial plane vs rounded back cranium)
  const frontDepth = (0.135 + 0.165 * smoothstepJS(0.0, 0.30, h)) * crownDome * (0.35 + 0.65 * chinEnvelope);
  const backDepth = (0.130 + 0.225 * smoothstepJS(0.10, 0.50, h)) * crownDome;

  // Subtle human female facial profile planes (graceful & faceless, never bumpy or blobby)
  const chinPoise = 0.032 * gauss1D(h, 0.07, 0.065);
  const lipPlane = 0.022 * gauss1D(h, 0.21, 0.075);
  const noseBridgePlane = 0.034 * gauss1D(h, 0.43, 0.13) * gauss1D(sinT, 0.0, 0.28);
  const orbitalSoftHollow = -0.015 * gauss1D(h, 0.54, 0.07) * gauss1D(Math.abs(sinT), 0.42, 0.22);
  const browForeheadCurve = 0.024 * gauss1D(h, 0.72, 0.15) - 0.022 * smoothstepJS(0.78, 0.98, h);

  // Cheekbone (zygomatic arch) & jawline 3D definition
  const cheekboneArch =
    cosT > -0.15
      ? 0.026 * gauss1D(h, 0.45, 0.11) * gauss1D(Math.abs(sinT), 0.66, 0.22) * Math.max(0, cosT + 0.15)
      : 0;
  const jawlineAngle =
    cosT > -0.35
      ? 0.016 * gauss1D(h, 0.20, 0.10) * gauss1D(Math.abs(sinT), 0.74, 0.20)
      : 0;

  // Back of skull (occipital bone roundness + nape inward curve)
  const occiput = 0.048 * gauss1D(h, 0.56, 0.22);
  const napeInward = -0.055 * (1.0 - smoothstepJS(0.0, 0.36, h));

  let headX = sinT * (headHalfWidth + cheekboneArch * 0.42 + jawlineAngle * 0.38);
  let headZ = 0;

  if (cosT >= 0) {
    const profileFocus = Math.pow(cosT, 0.85);
    const facialContour =
      (chinPoise + lipPlane + browForeheadCurve) * profileFocus +
      noseBridgePlane +
      orbitalSoftHollow +
      cheekboneArch * 0.72;
    headZ = cosT * frontDepth + facialContour + 0.032;
  } else {
    const backFocus = Math.pow(-cosT, 0.90);
    headZ = cosT * backDepth - (occiput + napeInward) * backFocus + 0.010;
  }

  if (isCapRow) {
    headX = sinT * 0.002;
    headZ = cosT * 0.002 - 0.012;
  }

  // --- 3. ANATOMICAL SUBMENTAL JAW-TO-NECK TRANSITION (ELIMINATES BULB/VASE NECK!) ---
  // Notice how the jaw slopes UP from the chin tip (y=0.14 at front cosT=+1) toward the gonial angle below the ear (y=0.23 at sides/back).
  const jawLineY = yChin + 0.085 * (1.0 - Math.max(0, cosT));
  const jawBlendWindow = 0.055;
  const headWeight = smoothstepJS(jawLineY - jawBlendWindow, jawLineY + jawBlendWindow * 0.65, y);

  const finalX = THREE.MathUtils.lerp(neckTorsoX, headX, headWeight);
  const finalZ = THREE.MathUtils.lerp(neckTorsoZ, headZ, headWeight);

  return new THREE.Vector3(finalX, y, finalZ);
}

/**
 * Builds both the smooth Fresnel silhouette mesh AND a volumetric surface point-cloud from the exact
 * anatomical female head, neck, and shoulders surface.
 */
function createAnatomicalFemaleBustAndPointCloud(): {
  bustGeo: THREE.BufferGeometry;
  surfacePointsGeo: THREE.BufferGeometry;
} {
  const ySegs = 116;
  const rSegs = 96;

  const vertices: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= ySegs; iy++) {
    const v = iy / ySegs;
    const isCap = iy === ySegs;

    for (let ix = 0; ix <= rSegs; ix++) {
      const u = ix / rSegs;
      const theta = u * Math.PI * 2;
      const pt = sampleAnatomicalFemaleBust(v, theta, isCap);

      vertices.push(pt.x, pt.y, pt.z);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < ySegs; iy++) {
    for (let ix = 0; ix < rSegs; ix++) {
      const a = iy * (rSegs + 1) + ix;
      const b = a + 1;
      const c = a + (rSegs + 1);
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const bustGeo = new THREE.BufferGeometry();
  bustGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  bustGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  bustGeo.setIndex(indices);
  bustGeo.computeVertexNormals();

  // Sample ~3,200 volumetric holographic points across the sculpted silhouette & rim
  const posAttr = bustGeo.attributes.position as THREE.BufferAttribute;
  const normAttr = bustGeo.attributes.normal as THREE.BufferAttribute;

  const ptPositions: number[] = [];
  const ptNormals: number[] = [];
  const ptPhases: number[] = [];
  const ptRimWeights: number[] = [];

  let seed = 918273;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Sample every 2nd ring and 2nd column with slight organic jitter + sub-surface depth points
  for (let iy = 1; iy < ySegs; iy += 2) {
    for (let ix = 0; ix < rSegs; ix += 2) {
      const vertIdx = iy * (rSegs + 1) + ix;
      const px = posAttr.getX(vertIdx);
      const py = posAttr.getY(vertIdx);
      const pz = posAttr.getZ(vertIdx);

      const nx = normAttr.getX(vertIdx);
      const ny = normAttr.getY(vertIdx);
      const nz = normAttr.getZ(vertIdx);

      // Slight sub-surface offset so point cloud has 3D volumetric thickness
      const depthJitter = (rand() - 0.42) * 0.014;
      ptPositions.push(px + nx * depthJitter, py + ny * depthJitter, pz + nz * depthJitter);
      ptNormals.push(nx, ny, nz);
      ptPhases.push(rand());

      // Higher rim weight on lateral edges & cheekbones
      const lateralWeight = 0.35 + 0.65 * Math.min(1.0, Math.abs(nx) * 1.25);
      ptRimWeights.push(lateralWeight);
    }
  }

  const surfacePointsGeo = new THREE.BufferGeometry();
  surfacePointsGeo.setAttribute('position', new THREE.Float32BufferAttribute(ptPositions, 3));
  surfacePointsGeo.setAttribute('normal', new THREE.Float32BufferAttribute(ptNormals, 3));
  surfacePointsGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(ptPhases, 1));
  surfacePointsGeo.setAttribute('aRimWeight', new THREE.Float32BufferAttribute(ptRimWeights, 1));

  return { bustGeo, surfacePointsGeo };
}

interface GuideLock {
  points: THREE.Vector3[];
  spreadRadius: number;
  fiberCount: number;
  veilWidth: number;
  twist: number;
  phase: number;
}

/**
 * Generates natural, graceful guide curves for FRIDAY's flowing digital energy hair.
 * Instead of sticking out sideways like rigid blue wings, these curves:
 * - Originate naturally from a soft center-right scalp parting (`x ≈ 0.04, y ≈ 0.89`) and the crown/temples
 * - Wrap around the rounded cranial volume (`r ≈ 0.25`)
 * - Cascade BACKWARDS (`-Z`) and DOWNWARDS (`-Y`) over the nape of her neck and behind/over her shoulders
 * - Gently sweep into soft S-waves that disintegrate into glowing particle embers at their tips
 */
function buildNaturalCascadingHairGuides(): {
  guides: GuideLock[];
  emberSpawnPoints: THREE.Vector3[];
} {
  const guides: GuideLock[] = [];
  const emberSpawnPoints: THREE.Vector3[] = [];

  // 1. LEFT CASCADING LOCKS (11 natural S-wave guide locks sweeping from the crown part over the left temple, behind the left ear/jaw, and cascading backwards & downwards over the left shoulder)
  const leftGuideConfigs = [
    // Front-left face-framing curtain wave (hugs left cheekbone at x≈-0.25, tucks softly past the jaw, drapes over front-left collarbone)
    {
      pts: [
        [0.03, 0.90, 0.09],
        [-0.17, 0.88, 0.14],
        [-0.27, 0.56, 0.12],
        [-0.31, 0.18, 0.06],
        [-0.43, -0.22, 0.10],
        [-0.54, -0.62, 0.06],
      ],
      spread: 0.055,
      fibers: 8,
      veilW: 0.14,
      twist: 0.25,
    },
    // Left temple wave sweeping gently backwards and downwards
    {
      pts: [
        [0.02, 0.91, 0.06],
        [-0.21, 0.89, 0.09],
        [-0.33, 0.54, 0.04],
        [-0.42, 0.14, -0.05],
        [-0.56, -0.28, -0.10],
        [-0.68, -0.72, -0.16],
      ],
      spread: 0.065,
      fibers: 9,
      veilW: 0.16,
      twist: -0.28,
    },
    // Soft wind-kissed upper-left energy lock (flows backwards at ~30 deg angle, max x ≈ -0.74 — never a horizontal wing!)
    {
      pts: [
        [0.01, 0.91, 0.03],
        [-0.23, 0.90, 0.04],
        [-0.39, 0.58, -0.04],
        [-0.54, 0.22, -0.15],
        [-0.68, -0.16, -0.26],
        [-0.78, -0.54, -0.36],
      ],
      spread: 0.07,
      fibers: 10,
      veilW: 0.17,
      twist: 0.32,
    },
    // Mid-crown left cascade flowing down behind left shoulder
    {
      pts: [
        [0.00, 0.91, 0.00],
        [-0.24, 0.88, -0.02],
        [-0.37, 0.50, -0.12],
        [-0.48, 0.10, -0.22],
        [-0.62, -0.34, -0.30],
        [-0.74, -0.78, -0.38],
      ],
      spread: 0.075,
      fibers: 10,
      veilW: 0.18,
      twist: -0.24,
    },
    // Lush left-back crown wave
    {
      pts: [
        [-0.01, 0.90, -0.04],
        [-0.22, 0.85, -0.10],
        [-0.34, 0.46, -0.20],
        [-0.44, 0.04, -0.29],
        [-0.55, -0.40, -0.36],
        [-0.64, -0.86, -0.44],
      ],
      spread: 0.08,
      fibers: 10,
      veilW: 0.20,
      twist: 0.22,
    },
    // Left nape & shoulder-draping lock
    {
      pts: [
        [0.02, 0.90, 0.04],
        [-0.19, 0.86, 0.05],
        [-0.30, 0.48, -0.02],
        [-0.36, 0.08, -0.06],
        [-0.48, -0.30, -0.04],
        [-0.60, -0.70, -0.08],
      ],
      spread: 0.06,
      fibers: 8,
      veilW: 0.15,
      twist: -0.20,
    },
    // Outer ethereal mist lock (softly trailing backwards at mid-shoulder height)
    {
      pts: [
        [0.01, 0.91, 0.02],
        [-0.25, 0.91, 0.01],
        [-0.43, 0.62, -0.09],
        [-0.60, 0.28, -0.22],
        [-0.75, -0.08, -0.35],
        [-0.86, -0.44, -0.48],
      ],
      spread: 0.075,
      fibers: 9,
      veilW: 0.16,
      twist: 0.35,
    },
    // Deep back-left waterfall cascade
    {
      pts: [
        [-0.03, 0.88, -0.08],
        [-0.20, 0.81, -0.18],
        [-0.31, 0.42, -0.27],
        [-0.39, -0.02, -0.34],
        [-0.48, -0.46, -0.41],
        [-0.56, -0.92, -0.48],
      ],
      spread: 0.08,
      fibers: 9,
      veilW: 0.21,
      twist: -0.18,
    },
  ];

  // 2. RIGHT CASCADING LOCKS (7 graceful locks sweeping from the parting over the right crown, leaving the glowing right cheekbone rim clean while cascading down onto and behind the right shoulder)
  const rightGuideConfigs = [
    // Right temple & cheek-framing lock (tucks behind the right cheekbone rim and drapes over the right collarbone)
    {
      pts: [
        [0.05, 0.90, 0.08],
        [0.21, 0.87, 0.10],
        [0.30, 0.54, 0.04],
        [0.34, 0.14, -0.02],
        [0.45, -0.26, 0.04],
        [0.56, -0.66, 0.02],
      ],
      spread: 0.055,
      fibers: 8,
      veilW: 0.14,
      twist: -0.24,
    },
    // Right mid-crown wave cascading backwards over right shoulder
    {
      pts: [
        [0.06, 0.90, 0.04],
        [0.24, 0.87, 0.04],
        [0.36, 0.52, -0.05],
        [0.44, 0.12, -0.14],
        [0.56, -0.30, -0.21],
        [0.68, -0.74, -0.28],
      ],
      spread: 0.065,
      fibers: 9,
      veilW: 0.16,
      twist: 0.28,
    },
    // Soft right-side backward energy lock
    {
      pts: [
        [0.06, 0.90, 0.00],
        [0.25, 0.88, -0.02],
        [0.40, 0.56, -0.12],
        [0.52, 0.18, -0.23],
        [0.64, -0.22, -0.33],
        [0.75, -0.62, -0.42],
      ],
      spread: 0.07,
      fibers: 9,
      veilW: 0.17,
      twist: -0.30,
    },
    // Right-back crown cascade
    {
      pts: [
        [0.05, 0.89, -0.05],
        [0.22, 0.84, -0.12],
        [0.34, 0.46, -0.22],
        [0.42, 0.04, -0.30],
        [0.52, -0.40, -0.37],
        [0.62, -0.84, -0.44],
      ],
      spread: 0.075,
      fibers: 9,
      veilW: 0.19,
      twist: 0.22,
    },
    // Deep right nape cascade
    {
      pts: [
        [0.04, 0.87, -0.09],
        [0.18, 0.80, -0.19],
        [0.28, 0.40, -0.28],
        [0.35, -0.04, -0.35],
        [0.43, -0.48, -0.42],
        [0.50, -0.92, -0.48],
      ],
      spread: 0.08,
      fibers: 8,
      veilW: 0.20,
      twist: -0.18,
    },
  ];

  // 3. CENTER-BACK CRANIAL WATERFALL LOCKS (5 lush back locks wrapping over the occiput and cascading straight down behind the neck & upper back)
  const backGuideConfigs = [
    {
      pts: [
        [-0.02, 0.88, -0.09],
        [-0.12, 0.78, -0.22],
        [-0.18, 0.38, -0.31],
        [-0.22, -0.06, -0.37],
        [-0.27, -0.50, -0.44],
        [-0.32, -0.94, -0.50],
      ],
      spread: 0.085,
      fibers: 9,
      veilW: 0.22,
      twist: 0.14,
    },
    {
      pts: [
        [0.01, 0.88, -0.10],
        [0.00, 0.77, -0.24],
        [0.00, 0.36, -0.33],
        [-0.01, -0.08, -0.39],
        [-0.02, -0.52, -0.46],
        [-0.03, -0.96, -0.52],
      ],
      spread: 0.09,
      fibers: 9,
      veilW: 0.24,
      twist: -0.12,
    },
    {
      pts: [
        [0.03, 0.88, -0.09],
        [0.12, 0.78, -0.22],
        [0.18, 0.38, -0.31],
        [0.22, -0.06, -0.37],
        [0.27, -0.50, -0.44],
        [0.32, -0.94, -0.50],
      ],
      spread: 0.085,
      fibers: 9,
      veilW: 0.22,
      twist: 0.15,
    },
  ];

  const allConfigs = [...leftGuideConfigs, ...rightGuideConfigs, ...backGuideConfigs];

  allConfigs.forEach((cfg, idx) => {
    const vectorPts = cfg.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    guides.push({
      points: vectorPts,
      spreadRadius: cfg.spread,
      fiberCount: cfg.fibers,
      veilWidth: cfg.veilW,
      twist: cfg.twist,
      phase: idx * 0.618,
    });

    // Save lower half curve points as natural spawn anchors for disintegrating particle embers
    const curve = new THREE.CatmullRomCurve3(vectorPts, false, 'catmullrom', 0.5);
    for (let s = 0.48; s <= 1.0; s += 0.065) {
      emberSpawnPoints.push(curve.getPoint(s));
    }
  });

  return { guides, emberSpawnPoints };
}

/**
 * Builds both:
 * 1) A multi-hundred fine flowing digital energy hair strand geometry (`THREE.LineSegments`) where each guide lock
 *    is composed of 8-10 organic micro-filaments that spiral and fan out softly at the tips.
 * 2) A soft gossamer hair veil ribbon geometry (`THREE.Mesh`) providing translucent volumetric glow between the strands.
 */
function createFlowingEnergyHairGeometries(guides: GuideLock[]): {
  strandLinesGeo: THREE.BufferGeometry;
  veilRibbonsGeo: THREE.BufferGeometry;
} {
  // --- PART A: FINE FLOWING ENERGY FILAMENT STRANDS ---
  const linePositions: number[] = [];
  const lineAlong: number[] = [];
  const linePhase: number[] = [];
  const lineLayer: number[] = [];

  let seed = 135791;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const stepsPerStrand = 44;
  const upRef = new THREE.Vector3(0, 1, 0);
  const altRef = new THREE.Vector3(0, 0, 1);
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const basePt = new THREE.Vector3();
  const prevVertex = new THREE.Vector3();
  const currVertex = new THREE.Vector3();

  for (const guide of guides) {
    const curve = new THREE.CatmullRomCurve3(guide.points, false, 'catmullrom', 0.5);

    for (let f = 0; f < guide.fiberCount; f++) {
      const strandPhaseVal = fractJS(guide.phase + f * 0.173 + rand() * 0.08);
      const isOuterWispy = f >= guide.fiberCount - 3 ? 1.0 : 0.0;

      const angle0 = (f / guide.fiberCount) * Math.PI * 2 + rand() * 0.45;
      const radialScale = (0.25 + 0.75 * (f / guide.fiberCount)) * (isOuterWispy > 0.5 ? 1.35 : 0.85);
      const curlFreq = 1.4 + rand() * 1.2;

      for (let i = 0; i <= stepsPerStrand; i++) {
        const u = i / stepsPerStrand;
        curve.getPoint(u, basePt);
        curve.getTangent(u, tangent).normalize();

        const ref = Math.abs(tangent.dot(altRef)) > 0.92 ? upRef : altRef;
        side.crossVectors(tangent, ref).normalize();
        binormal.crossVectors(side, tangent).normalize();

        // Tight at scalp root, gently expanding and fanning out into soft energy wisps toward the tips
        const rootPin = smoothstepJS(0.0, 0.18, u);
        const tipFan = 1.0 + Math.pow(u, 1.8) * 1.45;
        const radius = guide.spreadRadius * radialScale * rootPin * tipFan;

        const spiralAngle = angle0 + guide.twist * u * Math.PI * curlFreq;
        const offSide = Math.cos(spiralAngle) * radius;
        const offBinorm = Math.sin(spiralAngle) * radius * 0.65;

        currVertex
          .copy(basePt)
          .addScaledVector(side, offSide)
          .addScaledVector(binormal, offBinorm);

        if (i > 0) {
          linePositions.push(
            prevVertex.x,
            prevVertex.y,
            prevVertex.z,
            currVertex.x,
            currVertex.y,
            currVertex.z
          );
          lineAlong.push((i - 1) / stepsPerStrand, u);
          linePhase.push(strandPhaseVal, strandPhaseVal);
          lineLayer.push(isOuterWispy, isOuterWispy);
        }

        prevVertex.copy(currVertex);
      }
    }
  }

  const strandLinesGeo = new THREE.BufferGeometry();
  strandLinesGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  strandLinesGeo.setAttribute('aAlong', new THREE.Float32BufferAttribute(lineAlong, 1));
  strandLinesGeo.setAttribute('aStrandPhase', new THREE.Float32BufferAttribute(linePhase, 1));
  strandLinesGeo.setAttribute('aLayer', new THREE.Float32BufferAttribute(lineLayer, 1));

  // --- PART B: GOSSAMER VOLUMETRIC HAIR VEIL RIBBONS ---
  const veilPositions: number[] = [];
  const veilNormals: number[] = [];
  const veilUvs: number[] = [];
  const veilPhases: number[] = [];
  const veilIndices: number[] = [];

  const lenSegs = 36;
  const wSegs = 4;
  let vertexOffset = 0;
  const rotatedSide = new THREE.Vector3();
  const rotatedBinormal = new THREE.Vector3();
  const vPos = new THREE.Vector3();
  const vNorm = new THREE.Vector3();

  for (const guide of guides) {
    const curve = new THREE.CatmullRomCurve3(guide.points, false, 'catmullrom', 0.5);

    for (let i = 0; i <= lenSegs; i++) {
      const u = i / lenSegs;
      curve.getPoint(u, basePt);
      curve.getTangent(u, tangent).normalize();

      const ref = Math.abs(tangent.dot(altRef)) > 0.92 ? upRef : altRef;
      side.crossVectors(tangent, ref).normalize();
      binormal.crossVectors(side, tangent).normalize();

      const twistAngle = guide.twist * u;
      const cosTw = Math.cos(twistAngle);
      const sinTw = Math.sin(twistAngle);

      rotatedSide.copy(side).multiplyScalar(cosTw).addScaledVector(binormal, sinTw);
      rotatedBinormal.copy(binormal).multiplyScalar(cosTw).addScaledVector(side, -sinTw);

      // Taper smoothly at both scalp root and disintegrating tips
      const width =
        u < 0.35
          ? THREE.MathUtils.lerp(0.04, guide.veilWidth, smoothstepJS(0, 0.35, u))
          : THREE.MathUtils.lerp(guide.veilWidth, 0.05, smoothstepJS(0.35, 1.0, u));

      for (let j = 0; j <= wSegs; j++) {
        const v = j / wSegs;
        const wNorm = v * 2 - 1;
        const arch = (1 - wNorm * wNorm) * 0.022 * (width * 2.2);

        vPos
          .copy(basePt)
          .addScaledVector(rotatedSide, wNorm * width * 0.5)
          .addScaledVector(rotatedBinormal, arch);

        vNorm
          .copy(rotatedBinormal)
          .addScaledVector(rotatedSide, wNorm * 0.4)
          .normalize();

        veilPositions.push(vPos.x, vPos.y, vPos.z);
        veilNormals.push(vNorm.x, vNorm.y, vNorm.z);
        veilUvs.push(u, v);
        veilPhases.push(guide.phase);
      }
    }

    const rowStride = wSegs + 1;
    for (let i = 0; i < lenSegs; i++) {
      for (let j = 0; j < wSegs; j++) {
        const a = vertexOffset + i * rowStride + j;
        const b = a + 1;
        const c = a + rowStride;
        const d = c + 1;
        veilIndices.push(a, c, b);
        veilIndices.push(b, c, d);
      }
    }
    vertexOffset += (lenSegs + 1) * rowStride;
  }

  const veilRibbonsGeo = new THREE.BufferGeometry();
  veilRibbonsGeo.setAttribute('position', new THREE.Float32BufferAttribute(veilPositions, 3));
  veilRibbonsGeo.setAttribute('normal', new THREE.Float32BufferAttribute(veilNormals, 3));
  veilRibbonsGeo.setAttribute('uv', new THREE.Float32BufferAttribute(veilUvs, 2));
  veilRibbonsGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(veilPhases, 1));
  veilRibbonsGeo.setIndex(veilIndices);

  return { strandLinesGeo, veilRibbonsGeo };
}

function fractJS(x: number): number {
  return x - Math.floor(x);
}

/**
 * Creates 1,850 ethereal particles divided into:
 * - Kind 0 (950 particles): Hair-tip disintegrating particle embers spawning directly along the cascading hair locks
 * - Kind 1 (520 particles): Cyber-smoke digital dissolve particles at the base of the shoulders/chest blending into the ground plane ripples
 * - Kind 2 (380 particles): Upward-drifting holographic energy dust floating around FRIDAY's silhouette
 */
function createEmberAndCyberSmokeParticlesGeometry(emberSpawnPoints: THREE.Vector3[]): THREE.BufferGeometry {
  const hairEmberCount = 950;
  const cyberSmokeCount = 520;
  const floatingDustCount = 380;
  const total = hairEmberCount + cyberSmokeCount + floatingDustCount;

  const positions = new Float32Array(total * 3);
  const sizes = new Float32Array(total);
  const phases = new Float32Array(total);
  const speeds = new Float32Array(total);
  const kinds = new Float32Array(total);

  let seed = 543219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  let idx = 0;

  // 1. Hair-tip disintegrating embers (spawn along the actual cascading hair guide tips)
  const spawnLen = Math.max(1, emberSpawnPoints.length);
  for (let i = 0; i < hairEmberCount; i++) {
    const anchor = emberSpawnPoints[i % spawnLen];
    const spread = 0.085 + rand() * 0.11;

    positions[idx * 3] = anchor.x + (rand() - 0.5) * spread;
    positions[idx * 3 + 1] = anchor.y + (rand() - 0.5) * spread;
    positions[idx * 3 + 2] = anchor.z + (rand() - 0.5) * spread;

    sizes[idx] = 3.2 + rand() * 6.8;
    phases[idx] = rand();
    speeds[idx] = 0.65 + rand() * 0.85;
    kinds[idx] = 0.0;
    idx++;
  }

  // 2. Cyber-smoke base dissolve particles (around the bottom of chest/shoulders y ∈ [-1.06, -0.52], blending into ground plane rings)
  for (let i = 0; i < cyberSmokeCount; i++) {
    const angle = rand() * Math.PI * 2;
    const rx = 0.22 + rand() * 0.62;
    const rz = 0.14 + rand() * 0.34;

    positions[idx * 3] = Math.sin(angle) * rx;
    positions[idx * 3 + 1] = -0.52 - rand() * 0.52;
    positions[idx * 3 + 2] = Math.cos(angle) * rz - 0.04;

    sizes[idx] = 3.8 + rand() * 7.5;
    phases[idx] = rand();
    speeds[idx] = 0.55 + rand() * 0.75;
    kinds[idx] = 1.0;
    idx++;
  }

  // 3. Upward-floating holographic energy dust around the silhouette
  for (let i = 0; i < floatingDustCount; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 0.45 + Math.pow(rand(), 0.75) * 0.88;

    positions[idx * 3] = Math.cos(angle) * radius;
    positions[idx * 3 + 1] = (rand() - 0.5) * 2.0;
    positions[idx * 3 + 2] = Math.sin(angle) * radius * 0.75 - 0.10;

    sizes[idx] = 2.4 + rand() * 5.2;
    phases[idx] = rand();
    speeds[idx] = 0.40 + rand() * 0.65;
    kinds[idx] = 2.0;
    idx++;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
  return geo;
}

// --- MAIN BUILDER EXPORT ---

export function createFridayHologram(
  initialPrimary: THREE.Color,
  initialSecondary: THREE.Color,
  pixelRatio: number
): FridayHologramRig {
  const group = new THREE.Group();
  // Frame FRIDAY gracefully above the ground plane Arc Reactor rings
  group.position.set(0.0, 0.06, 0);

  // Inner pivot group with subtle serene 3/4 poise
  const figurePivot = new THREE.Group();
  figurePivot.rotation.set(0.02, 0.15, -0.015);
  group.add(figurePivot);

  const interruptColor = new THREE.Color(0xfbbf24);
  // Subtle magenta/indigo highlight color (#a855f7) that harmonizes with #00f0ff cyan
  const accentMagenta = new THREE.Color(0xa855f7);

  // 1. Proportional Human Female Head, Slender Neck & Shoulders (Fresnel Rim-Glow + Scanlines + Cyber-Smoke Dissolve)
  const { bustGeo, surfacePointsGeo } = createAnatomicalFemaleBustAndPointCloud();

  const silhouetteMat = new THREE.ShaderMaterial({
    vertexShader: SILHOUETTE_VERTEX_SHADER,
    fragmentShader: SILHOUETTE_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uVoiceLevel: { value: 0 },
      uUserLevel: { value: 0 },
      uDimFactor: { value: 1.0 },
      uOpacityScale: { value: 1.0 },
      uAlertPulse: { value: 0 },
      uPrimaryColor: { value: initialPrimary.clone() },
      uSecondaryColor: { value: initialSecondary.clone() },
      uAccentMagenta: { value: accentMagenta.clone() },
      uInterruptColor: { value: interruptColor.clone() },
      uInterrupted: { value: 0 },
    },
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
  });
  const bustMesh = new THREE.Mesh(bustGeo, silhouetteMat);
  bustMesh.renderOrder = 2;
  figurePivot.add(bustMesh);

  // 2. Volumetric Holographic Point-Cloud Overlay on Silhouette Rim & Contours
  const surfacePointsMat = new THREE.ShaderMaterial({
    vertexShader: SURFACE_POINTS_VERTEX_SHADER,
    fragmentShader: SURFACE_POINTS_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uVoiceLevel: { value: 0 },
      uUserLevel: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uPrimaryColor: { value: initialPrimary.clone() },
      uSecondaryColor: { value: initialSecondary.clone() },
      uAccentMagenta: { value: accentMagenta.clone() },
      uDimFactor: { value: 1.0 },
      uOpacityScale: { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const surfacePoints = new THREE.Points(surfacePointsGeo, surfacePointsMat);
  surfacePoints.renderOrder = 3;
  figurePivot.add(surfacePoints);

  // 3. Natural Flowing Digital Energy Hair Strands + Soft Gossamer Mist Veils (Cascading Backwards & Downwards)
  const { guides, emberSpawnPoints } = buildNaturalCascadingHairGuides();
  const { strandLinesGeo, veilRibbonsGeo } = createFlowingEnergyHairGeometries(guides);

  const hairVeilMat = new THREE.ShaderMaterial({
    vertexShader: HAIR_VEIL_VERTEX_SHADER,
    fragmentShader: HAIR_VEIL_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uVoiceLevel: { value: 0 },
      uUserLevel: { value: 0 },
      uDimFactor: { value: 1.0 },
      uOpacityScale: { value: 1.0 },
      uAlertPulse: { value: 0 },
      uPrimaryColor: { value: initialPrimary.clone() },
      uSecondaryColor: { value: initialSecondary.clone() },
      uAccentMagenta: { value: accentMagenta.clone() },
      uInterruptColor: { value: interruptColor.clone() },
      uInterrupted: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const hairVeilMesh = new THREE.Mesh(veilRibbonsGeo, hairVeilMat);
  hairVeilMesh.renderOrder = 4;
  figurePivot.add(hairVeilMesh);

  const hairStrandsMat = new THREE.ShaderMaterial({
    vertexShader: HAIR_STRAND_VERTEX_SHADER,
    fragmentShader: HAIR_STRAND_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uVoiceLevel: { value: 0 },
      uUserLevel: { value: 0 },
      uDimFactor: { value: 1.0 },
      uOpacityScale: { value: 1.0 },
      uAlertPulse: { value: 0 },
      uPrimaryColor: { value: initialPrimary.clone() },
      uSecondaryColor: { value: initialSecondary.clone() },
      uAccentMagenta: { value: accentMagenta.clone() },
      uInterruptColor: { value: interruptColor.clone() },
      uInterrupted: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const hairStrandsLines = new THREE.LineSegments(strandLinesGeo, hairStrandsMat);
  hairStrandsLines.renderOrder = 5;
  figurePivot.add(hairStrandsLines);

  // 4. Disintegrating Hair-Tip Embers, Cyber-Smoke Base Particles & Floating Upward Energy Dust
  const emberGeo = createEmberAndCyberSmokeParticlesGeometry(emberSpawnPoints);
  const emberMat = new THREE.ShaderMaterial({
    vertexShader: EMBER_PARTICLES_VERTEX_SHADER,
    fragmentShader: EMBER_PARTICLES_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uVoiceLevel: { value: 0 },
      uUserLevel: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uPrimaryColor: { value: initialPrimary.clone() },
      uSecondaryColor: { value: initialSecondary.clone() },
      uAccentMagenta: { value: accentMagenta.clone() },
      uInterruptColor: { value: interruptColor.clone() },
      uInterrupted: { value: 0 },
      uDimFactor: { value: 1.0 },
      uOpacityScale: { value: 1.0 },
      uAlertPulse: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  emberPoints.renderOrder = 6;
  figurePivot.add(emberPoints);

  // Smoothed internal animation state (zero allocations per frame)
  let smoothVoicePulse = 0;
  let smoothInterrupted = 0;

  const update = (params: FridayUpdateParams) => {
    const {
      time,
      aiLevel,
      userLevel,
      isSpeaking,
      isInterrupted,
      isSleepMode,
      isRedAlert,
      isLightningGold,
      primaryColor,
      secondaryColor,
      dimFactor,
      mouseX,
      mouseY,
      visibilityWeight,
    } = params;

    // Synthesize smooth, expressive voice level even when browser TTS doesn't emit raw PCM levels
    const syntheticSpeakLevel =
      !isSleepMode && isSpeaking && aiLevel < 0.02
        ? 0.28 + 0.22 * Math.sin(time * 9.5) + 0.14 * Math.cos(time * 16.2)
        : aiLevel;

    const targetVoice = isSleepMode ? 0 : Math.min(1.0, Math.max(0, syntheticSpeakLevel));
    smoothVoicePulse += (targetVoice - smoothVoicePulse) * 0.22;
    smoothInterrupted += ((isInterrupted ? 1 : 0) - smoothInterrupted) * 0.2;

    const alertPulse = isRedAlert
      ? 0.22 * (0.5 + 0.5 * Math.sin(time * 7.2))
      : isLightningGold
      ? 0.24 * (0.5 + 0.5 * Math.sin(time * 12.5) * Math.cos(time * 5.3))
      : 0;

    // Gentle ethereal head poise & pointer tracking — NO whole-bulb scale pulsing!
    const idleScale = isSleepMode ? 0.35 : 1.0;
    const speakNod = smoothVoicePulse * Math.sin(time * 5.2) * 0.022;
    const targetRotY = 0.15 + Math.sin(time * 0.48) * 0.09 * idleScale + mouseX * 0.80 * idleScale;
    const targetRotX = 0.02 + Math.cos(time * 0.36) * 0.024 * idleScale - mouseY * 0.60 * idleScale + speakNod;
    const targetRotZ = -0.015 + Math.sin(time * 0.60) * 0.016 * idleScale;

    figurePivot.rotation.y += (targetRotY - figurePivot.rotation.y) * 0.08;
    figurePivot.rotation.x += (targetRotX - figurePivot.rotation.x) * 0.08;
    figurePivot.rotation.z += (targetRotZ - figurePivot.rotation.z) * 0.08;

    // Gentle vertical float only; scale stays locked to crossfade weight (no bulb pumping!)
    group.position.y = 0.06 + Math.sin(time * (isSleepMode ? 0.65 : 1.15)) * 0.024;
    group.scale.setScalar(0.95 + 0.05 * visibilityWeight);

    const activeDim = Math.max(0.28, dimFactor);
    const activeUser = isSleepMode ? 0 : userLevel;

    // Update all shader uniforms cleanly (in-place .copy(), zero GC allocations)
    silhouetteMat.uniforms.uTime.value = time;
    silhouetteMat.uniforms.uVoiceLevel.value = smoothVoicePulse;
    silhouetteMat.uniforms.uUserLevel.value = activeUser;
    silhouetteMat.uniforms.uDimFactor.value = activeDim;
    silhouetteMat.uniforms.uOpacityScale.value = visibilityWeight;
    silhouetteMat.uniforms.uAlertPulse.value = alertPulse;
    silhouetteMat.uniforms.uPrimaryColor.value.copy(primaryColor);
    silhouetteMat.uniforms.uSecondaryColor.value.copy(secondaryColor);
    silhouetteMat.uniforms.uInterrupted.value = smoothInterrupted;

    surfacePointsMat.uniforms.uTime.value = time;
    surfacePointsMat.uniforms.uVoiceLevel.value = smoothVoicePulse;
    surfacePointsMat.uniforms.uUserLevel.value = activeUser;
    surfacePointsMat.uniforms.uDimFactor.value = activeDim;
    surfacePointsMat.uniforms.uOpacityScale.value = visibilityWeight;
    surfacePointsMat.uniforms.uPrimaryColor.value.copy(primaryColor);
    surfacePointsMat.uniforms.uSecondaryColor.value.copy(secondaryColor);

    hairVeilMat.uniforms.uTime.value = time;
    hairVeilMat.uniforms.uVoiceLevel.value = smoothVoicePulse;
    hairVeilMat.uniforms.uUserLevel.value = activeUser;
    hairVeilMat.uniforms.uDimFactor.value = activeDim;
    hairVeilMat.uniforms.uOpacityScale.value = visibilityWeight;
    hairVeilMat.uniforms.uAlertPulse.value = alertPulse;
    hairVeilMat.uniforms.uPrimaryColor.value.copy(primaryColor);
    hairVeilMat.uniforms.uSecondaryColor.value.copy(secondaryColor);
    hairVeilMat.uniforms.uInterrupted.value = smoothInterrupted;

    hairStrandsMat.uniforms.uTime.value = time;
    hairStrandsMat.uniforms.uVoiceLevel.value = smoothVoicePulse;
    hairStrandsMat.uniforms.uUserLevel.value = activeUser;
    hairStrandsMat.uniforms.uDimFactor.value = activeDim;
    hairStrandsMat.uniforms.uOpacityScale.value = visibilityWeight;
    hairStrandsMat.uniforms.uAlertPulse.value = alertPulse;
    hairStrandsMat.uniforms.uPrimaryColor.value.copy(primaryColor);
    hairStrandsMat.uniforms.uSecondaryColor.value.copy(secondaryColor);
    hairStrandsMat.uniforms.uInterrupted.value = smoothInterrupted;

    emberMat.uniforms.uTime.value = time;
    emberMat.uniforms.uVoiceLevel.value = smoothVoicePulse;
    emberMat.uniforms.uUserLevel.value = activeUser;
    emberMat.uniforms.uDimFactor.value = activeDim;
    emberMat.uniforms.uOpacityScale.value = visibilityWeight;
    emberMat.uniforms.uAlertPulse.value = alertPulse;
    emberMat.uniforms.uPrimaryColor.value.copy(primaryColor);
    emberMat.uniforms.uSecondaryColor.value.copy(secondaryColor);
    emberMat.uniforms.uInterrupted.value = smoothInterrupted;
  };

  const dispose = () => {
    bustGeo.dispose();
    surfacePointsGeo.dispose();
    strandLinesGeo.dispose();
    veilRibbonsGeo.dispose();
    emberGeo.dispose();
    silhouetteMat.dispose();
    surfacePointsMat.dispose();
    hairVeilMat.dispose();
    hairStrandsMat.dispose();
    emberMat.dispose();
  };

  return { group, update, dispose };
}
