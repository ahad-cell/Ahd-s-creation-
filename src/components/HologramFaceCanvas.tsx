import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { ThemeColor } from '../types/jarvis';
import { HudMode, HUD_MODE_THEMES } from '../services/jarvisAgentTools';
import { EmotionalTone } from '../services/jarvisCompanionEngine';

export interface FaceAudioLevels {
  aiLevel: number;
  userLevel: number;
}

interface HologramFaceCanvasProps {
  theme?: ThemeColor;
  hudMode?: HudMode;
  persona?: 'jarvis' | 'friday';
  emotionalTone?: EmotionalTone;
  isSpeaking?: boolean;
  isInterrupted?: boolean;
  getAudioLevels?: () => FaceAudioLevels;
  onClick?: () => void;
  title?: string;
  className?: string;
}

export const HologramFaceCanvas: React.FC<HologramFaceCanvasProps> = ({
  theme = 'cyan',
  hudMode,
  emotionalTone = 'neutral',
  isSpeaking = false,
  isInterrupted = false,
  getAudioLevels,
  onClick,
  title,
  className = 'w-full h-72 sm:h-84 rounded-xl cursor-pointer flex items-center justify-center relative group bg-black/50 border border-cyan-900/80 shadow-inner overflow-hidden',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const isSpeakingRef = useRef(isSpeaking);
  const isInterruptedRef = useRef(isInterrupted);
  const hudModeRef = useRef<HudMode | undefined>(hudMode);
  const emotionalToneRef = useRef<EmotionalTone>(emotionalTone);
  const getAudioLevelsRef = useRef(getAudioLevels);

  useEffect(() => {
    hudModeRef.current = hudMode;
  }, [hudMode]);

  useEffect(() => {
    emotionalToneRef.current = emotionalTone;
  }, [emotionalTone]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    isInterruptedRef.current = isInterrupted;
  }, [isInterrupted]);

  useEffect(() => {
    getAudioLevelsRef.current = getAudioLevels;
  }, [getAudioLevels]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const getThemeHexes = () => {
      switch (theme) {
        case 'crimson':
          return { primary: 0xef4444, secondary: 0xf87171, ring1: 0xef4444, ring2: 0x991b1b };
        case 'emerald':
          return { primary: 0x10b981, secondary: 0x34d399, ring1: 0x10b981, ring2: 0x065f46 };
        case 'amber':
          return { primary: 0xf59e0b, secondary: 0xfbbf24, ring1: 0xf59e0b, ring2: 0xb45309 };
        case 'lightning_gold':
          return { primary: 0xffea00, secondary: 0xfff8b0, ring1: 0xffea00, ring2: 0xffaa00 };
        case 'cyan':
        default:
          return { primary: 0x00f0ff, secondary: 0x38bdf8, ring1: 0x00f0ff, ring2: 0x0077ff };
      }
    };

    const themeHexes = getThemeHexes();

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x020617, 0.035);

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 340;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.05, 4.3);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    const headGroup = new THREE.Group();
    scene.add(headGroup);

    // Smooth Gaussian helper for realistic human facial muscles & features
    function gauss(x: number, x0: number, sx: number, y: number, y0: number, sy: number) {
      return Math.exp(-(((x - x0) * (x - x0)) / (2 * sx * sx) + ((y - y0) * (y - y0)) / (2 * sy * sy)));
    }

    // --- 1. ANATOMICAL 3D HUMAN FACE SCULPTING ---
    const cols = 140;
    const rows = 170;
    const numFacePts = cols * rows;
    const neckPts = 3000;
    const totalPts = numFacePts + neckPts;

    const positions = new Float32Array(totalPts * 3);
    const basePositions = new Float32Array(totalPts * 3);
    const colors = new Float32Array(totalPts * 3);
    const vertexHighlights = new Float32Array(totalPts);
    const mouthWeights = new Float32Array(totalPts);
    const upperLipWeights = new Float32Array(totalPts);

    const primaryColorObj = new THREE.Color(themeHexes.primary);

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      const y = (v - 0.48) * 1.95;

      let profileWidth = 0.78;
      if (y > 0.25) {
        profileWidth = 0.79 - Math.pow((y - 0.25) * 0.58, 1.8);
      } else if (y >= -0.25) {
        profileWidth = 0.78 + 0.06 * Math.cos(((y - 0.05) / 0.3) * (Math.PI / 2));
      } else {
        const jawFactor = Math.min(1, (-y - 0.25) / 0.72);
        profileWidth = 0.76 * (1 - 0.58 * Math.pow(jawFactor, 1.35));
      }

      for (let c = 0; c < cols; c++) {
        const u = (c / (cols - 1)) * 2 - 1;
        const angle = u * (Math.PI * 0.47);

        const x = Math.sin(angle) * profileWidth;
        let z = Math.cos(angle) * 0.72;
        z *= Math.cos(y * 0.42);

        z += 0.065 * gauss(x, 0, 0.48, y, 0.36, 0.055);
        z += 0.045 * gauss(Math.abs(x), 0.27, 0.13, y, 0.37, 0.025);

        const eyeX = 0.265;
        const eyeY = 0.20;
        z -= 0.16 * gauss(Math.abs(x), eyeX, 0.125, y, eyeY, 0.075);
        z += 0.055 * gauss(Math.abs(x), eyeX, 0.10, y, eyeY + 0.06, 0.015);
        z += 0.040 * gauss(Math.abs(x), eyeX, 0.10, y, eyeY - 0.055, 0.015);

        const noseBridge = 0.17 * gauss(x, 0, 0.055, y, 0.07, 0.17);
        const noseTip = 0.25 * gauss(x, 0, 0.062, y, -0.10, 0.065);
        const nostrils = 0.11 * gauss(Math.abs(x), 0.085, 0.04, y, -0.13, 0.038);
        const nostrilHoles = -0.06 * gauss(Math.abs(x), 0.055, 0.025, y, -0.155, 0.02);
        z += noseBridge + noseTip + nostrils + nostrilHoles;

        z += 0.095 * gauss(Math.abs(x), 0.36, 0.14, y, 0.01, 0.11);
        z -= 0.045 * gauss(Math.abs(x), 0.42, 0.12, y, -0.26, 0.11);

        const philtrum = -0.03 * gauss(x, 0, 0.025, y, -0.23, 0.04);
        const upperLip = 0.15 * gauss(x, 0, 0.18, y, -0.30, 0.032) * (1 - 0.22 * gauss(x, 0, 0.028, y, -0.28, 0.02));
        const mouthLine = -0.09 * gauss(x, 0, 0.19, y, -0.34, 0.012);
        const lowerLip = 0.165 * gauss(x, 0, 0.165, y, -0.385, 0.038);
        z += philtrum + upperLip + mouthLine + lowerLip;

        const chinGroove = -0.055 * gauss(x, 0, 0.16, y, -0.46, 0.035);
        const chinPoint = 0.135 * gauss(x, 0, 0.14, y, -0.57, 0.075);
        z += chinGroove + chinPoint;

        if (y < -0.335 && y > -0.68 && Math.abs(x) < 0.34) {
          mouthWeights[idx] = gauss(x, 0, 0.17, y, -0.44, 0.14);
        } else if (y >= -0.335 && y < -0.24 && Math.abs(x) < 0.28) {
          upperLipWeights[idx] = gauss(x, 0, 0.15, y, -0.30, 0.035) * 0.35;
        }

        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y + 0.22;
        positions[idx * 3 + 2] = z;

        basePositions[idx * 3] = x;
        basePositions[idx * 3 + 1] = y + 0.22;
        basePositions[idx * 3 + 2] = z;

        const featureHighlight = Math.min(1, Math.max(0.25, (z - 0.25) * 1.4));
        vertexHighlights[idx] = featureHighlight;
        colors[idx * 3] = primaryColorObj.r * featureHighlight;
        colors[idx * 3 + 1] = primaryColorObj.g * featureHighlight;
        colors[idx * 3 + 2] = primaryColorObj.b * featureHighlight;

        idx++;
      }
    }

    for (let i = 0; i < neckPts; i++) {
      const angle = (Math.random() - 0.5) * Math.PI * 1.1;
      const ny = -0.55 - Math.random() * 0.45;
      const nx = Math.sin(angle) * 0.42;
      const nz = Math.cos(angle) * 0.38 - 0.12;

      positions[idx * 3] = nx;
      positions[idx * 3 + 1] = ny + 0.22;
      positions[idx * 3 + 2] = nz;

      basePositions[idx * 3] = nx;
      basePositions[idx * 3 + 1] = ny + 0.22;
      basePositions[idx * 3 + 2] = nz;

      vertexHighlights[idx] = 0.5;
      colors[idx * 3] = primaryColorObj.r * 0.5;
      colors[idx * 3 + 1] = primaryColorObj.g * 0.5;
      colors[idx * 3 + 2] = primaryColorObj.b * 0.5;
      idx++;
    }

    const faceGeo = new THREE.BufferGeometry();
    faceGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    faceGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const faceMat = new THREE.PointsMaterial({
      size: 0.015,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });

    const facePoints = new THREE.Points(faceGeo, faceMat);
    headGroup.add(facePoints);

    // --- 1C. INTERNAL VOLUMETRIC FILL PARTICLES INSIDE THE FACE ---
    const internalPtsCount = 2500;
    const internalGeo = new THREE.BufferGeometry();
    const internalPos = new Float32Array(internalPtsCount * 3);
    const internalCols = new Float32Array(internalPtsCount * 3);
    for (let i = 0; i < internalPtsCount * 3; i += 3) {
      const ix = (Math.random() - 0.5) * 1.1;
      const iy = -0.3 + Math.random() * 0.9;
      const iz = -0.35 + Math.random() * 0.5;
      internalPos[i] = ix;
      internalPos[i + 1] = iy + 0.22;
      internalPos[i + 2] = iz;

      internalCols[i] = primaryColorObj.r * 0.7;
      internalCols[i + 1] = primaryColorObj.g * 0.7;
      internalCols[i + 2] = primaryColorObj.b * 0.7;
    }
    internalGeo.setAttribute('position', new THREE.BufferAttribute(internalPos, 3));
    internalGeo.setAttribute('color', new THREE.BufferAttribute(internalCols, 3));
    const internalMat = new THREE.PointsMaterial({
      size: 0.012,
      vertexColors: true,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
    });
    const internalMesh = new THREE.Points(internalGeo, internalMat);
    headGroup.add(internalMesh);

    // --- 1B. FLOATING HOLOGRAPHIC PARTICLE DOTS AURA ---
    const holoDotCount = 3500;
    const dotGeo = new THREE.BufferGeometry();
    const dotPos = new Float32Array(holoDotCount * 3);
    for (let i = 0; i < holoDotCount * 3; i += 3) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = 0.85 + Math.random() * 0.55;
      dotPos[i] = r * Math.sin(phi) * Math.cos(theta);
      dotPos[i + 1] = r * Math.sin(phi) * Math.sin(theta) * 1.15 + 0.22;
      dotPos[i + 2] = r * Math.cos(phi) * 0.85;
    }
    dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPos, 3));
    const dotMat = new THREE.PointsMaterial({
      color: themeHexes.primary,
      size: 0.022,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
    });
    const holoDots = new THREE.Points(dotGeo, dotMat);
    headGroup.add(holoDots);

    // --- 1D. DYNAMIC ENERGY WAKE TRAIL PARTICLES ---
    const wakeDotCount = 1500;
    const wakeGeo = new THREE.BufferGeometry();
    const wakePos = new Float32Array(wakeDotCount * 3);
    const wakeBasePos = new Float32Array(wakeDotCount * 3);
    for (let i = 0; i < wakeDotCount * 3; i += 3) {
      const angle = Math.random() * Math.PI * 2;
      const h = -0.6 + Math.random() * 1.2;
      const radius = 0.9 + Math.random() * 0.4;
      const x = Math.cos(angle) * radius;
      const y = h + 0.22;
      const z = Math.sin(angle) * radius * 0.8;
      wakePos[i] = x;
      wakePos[i + 1] = y;
      wakePos[i + 2] = z;
      wakeBasePos[i] = x;
      wakeBasePos[i + 1] = y;
      wakeBasePos[i + 2] = z;
    }
    wakeGeo.setAttribute('position', new THREE.BufferAttribute(wakePos, 3));
    const wakeMat = new THREE.PointsMaterial({
      color: themeHexes.secondary,
      size: 0.018,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    const wakeMesh = new THREE.Points(wakeGeo, wakeMat);
    headGroup.add(wakeMesh);

    // --- 2. HOLLOW HOLOGRAPHIC HUMAN EYES ---
    const primaryMaterials: Array<THREE.MeshBasicMaterial | THREE.PointsMaterial> = [dotMat];
    const secondaryMaterials: Array<THREE.MeshBasicMaterial | THREE.PointsMaterial> = [];

    function createRealEye(xPos: number) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(xPos, 0.42, 0.54);

      const eyeRingGeo = new THREE.RingGeometry(0.04, 0.09, 24);
      const eyeRingMat = new THREE.MeshBasicMaterial({
        color: themeHexes.primary,
        side: THREE.DoubleSide,
        wireframe: true,
        transparent: true,
        opacity: 0.85,
      });
      primaryMaterials.push(eyeRingMat);
      const eyeRing = new THREE.Mesh(eyeRingGeo, eyeRingMat);
      eyeGroup.add(eyeRing);

      const coreGeo = new THREE.CircleGeometry(0.02, 16);
      const coreMat = new THREE.MeshBasicMaterial({
        color: themeHexes.secondary,
        transparent: true,
        opacity: 0.9,
      });
      secondaryMaterials.push(coreMat);
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.z = 0.01;
      eyeGroup.add(core);

      return eyeGroup;
    }

    const leftEye = createRealEye(-0.265);
    const rightEye = createRealEye(0.265);
    headGroup.add(leftEye);
    headGroup.add(rightEye);

    // --- 2B. ADVANCED STARK-TECH HOLOGRAPHIC HUMAN EARS ---
    function createHolographicEar(isLeft: boolean) {
      const earGroup = new THREE.Group();
      earGroup.position.set(isLeft ? -0.76 : 0.76, 0.22, -0.06);
      earGroup.rotation.y = isLeft ? Math.PI / 2.2 : -Math.PI / 2.2;
      earGroup.rotation.z = isLeft ? -0.08 : 0.08;

      const helixGeo = new THREE.RingGeometry(0.10, 0.18, 32, 1, 0.05, Math.PI * 1.25);
      const helixMat = new THREE.MeshBasicMaterial({
        color: themeHexes.primary,
        side: THREE.DoubleSide,
        wireframe: true,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
      });
      primaryMaterials.push(helixMat);
      const helixMesh = new THREE.Mesh(helixGeo, helixMat);
      helixMesh.scale.set(0.8, 1.4, 1);
      earGroup.add(helixMesh);

      const antihelixGeo = new THREE.RingGeometry(0.05, 0.11, 24, 1, 0.2, Math.PI);
      const antihelixMat = new THREE.MeshBasicMaterial({
        color: themeHexes.secondary,
        side: THREE.DoubleSide,
        wireframe: true,
        transparent: true,
        opacity: 0.8,
      });
      secondaryMaterials.push(antihelixMat);
      const antihelixMesh = new THREE.Mesh(antihelixGeo, antihelixMat);
      antihelixMesh.position.set(0.02, 0.01, 0.01);
      antihelixMesh.scale.set(0.75, 1.2, 1);
      earGroup.add(antihelixMesh);

      const coreGeo = new THREE.CircleGeometry(0.025, 16);
      const coreMat = new THREE.MeshBasicMaterial({
        color: themeHexes.primary,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
      });
      primaryMaterials.push(coreMat);
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.position.set(0.03, -0.03, 0.03);
      earGroup.add(coreMesh);

      const lobeGeo = new THREE.RingGeometry(0.015, 0.045, 16);
      const lobeMat = new THREE.MeshBasicMaterial({
        color: themeHexes.secondary,
        side: THREE.DoubleSide,
        wireframe: true,
        transparent: true,
        opacity: 0.9,
      });
      secondaryMaterials.push(lobeMat);
      const lobeMesh = new THREE.Mesh(lobeGeo, lobeMat);
      lobeMesh.position.set(0.04, -0.11, 0.02);
      earGroup.add(lobeMesh);

      const earDotCount = 200;
      const earDotGeo = new THREE.BufferGeometry();
      const earDotPos = new Float32Array(earDotCount * 3);
      for (let i = 0; i < earDotCount * 3; i += 3) {
        const u = Math.random();
        const th = u * Math.PI * 1.35;
        const rad = 0.06 + Math.random() * 0.11;
        earDotPos[i] = Math.sin(th) * rad * 0.85 + 0.01;
        earDotPos[i + 1] = Math.cos(th) * rad * 1.35 - 0.04;
        earDotPos[i + 2] = (Math.random() - 0.5) * 0.08;
      }
      earDotGeo.setAttribute('position', new THREE.BufferAttribute(earDotPos, 3));
      const earDotMat = new THREE.PointsMaterial({
        color: themeHexes.primary,
        size: 0.014,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
      });
      primaryMaterials.push(earDotMat);
      const earDots = new THREE.Points(earDotGeo, earDotMat);
      earGroup.add(earDots);

      return earGroup;
    }

    const leftEar = createHolographicEar(true);
    const rightEar = createHolographicEar(false);
    headGroup.add(leftEar);
    headGroup.add(rightEar);

    // --- 3. ARC REACTOR BASE RINGS ---
    const reactorGroup = new THREE.Group();
    reactorGroup.position.y = -1.05;
    reactorGroup.rotation.x = Math.PI / 2.25;
    scene.add(reactorGroup);

    const rings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; speed: number; isPrimary: boolean }> = [];
    [0.42, 0.72, 1.02, 1.32].forEach((r, i) => {
      const rGeo = new THREE.RingGeometry(r, r + 0.035, 64, 1, 0, Math.PI * (i % 2 === 0 ? 1.65 : 1.85));
      const rMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? themeHexes.ring1 : themeHexes.ring2,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(rGeo, rMat);
      reactorGroup.add(ring);
      rings.push({ mesh: ring, mat: rMat, speed: (i % 2 === 0 ? 1 : -1) * (0.01 + i * 0.004), isPrimary: i % 2 === 0 });
    });

    // --- 4. RENDER & AUDIO-REACTIVE ANIMATION LOOP ---
    let animationId = 0;
    const clock = new THREE.Clock();

    let mouseX = 0;
    let mouseY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      mouseX = x * 0.4;
      mouseY = y * 0.3;
    };
    container.addEventListener('pointermove', handlePointerMove);

    let smoothAiLevel = 0;
    let smoothUserLevel = 0;
    let smoothDimFactor = 1.0;

    // Live color transition state so hudMode changes smoothly without tearing down WebGL
    const currentPrimary = new THREE.Color(themeHexes.primary);
    const currentSecondary = new THREE.Color(themeHexes.secondary);
    const currentRing1 = new THREE.Color(themeHexes.ring1);
    const currentRing2 = new THREE.Color(themeHexes.ring2);
    const targetPrimary = new THREE.Color(themeHexes.primary);
    const targetSecondary = new THREE.Color(themeHexes.secondary);
    const targetRing1 = new THREE.Color(themeHexes.ring1);
    const targetRing2 = new THREE.Color(themeHexes.ring2);
    const lastAppliedPrimary = new THREE.Color(themeHexes.primary);

    const animate = () => {
      animationId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      const activeHudMode = hudModeRef.current;
      const modeTheme = activeHudMode ? HUD_MODE_THEMES[activeHudMode] : null;
      const isSleepMode = activeHudMode === 'sleep';
      const isRedAlert = activeHudMode === 'red_alert';
      const isLightningGold = activeHudMode === 'lightning_gold' || theme === 'lightning_gold';

      targetPrimary.setHex(modeTheme ? modeTheme.primaryHexNum : themeHexes.primary);
      targetSecondary.setHex(modeTheme ? modeTheme.secondaryHexNum : themeHexes.secondary);
      targetRing1.setHex(modeTheme ? modeTheme.ring1Hex : themeHexes.ring1);
      targetRing2.setHex(modeTheme ? modeTheme.ring2Hex : themeHexes.ring2);

      currentPrimary.lerp(targetPrimary, 0.08);
      currentSecondary.lerp(targetSecondary, 0.08);
      currentRing1.lerp(targetRing1, 0.08);
      currentRing2.lerp(targetRing2, 0.08);

      const targetDim = modeTheme ? modeTheme.dimFactor : 1.0;
      smoothDimFactor += (targetDim - smoothDimFactor) * 0.07;

      // Update vertex colors only while transitioning between HUD modes (zero per-frame overhead at rest)
      const colorDelta =
        Math.abs(currentPrimary.r - lastAppliedPrimary.r) +
        Math.abs(currentPrimary.g - lastAppliedPrimary.g) +
        Math.abs(currentPrimary.b - lastAppliedPrimary.b);

      if (colorDelta > 0.002) {
        const faceColorAttr = faceGeo.attributes.color as THREE.BufferAttribute;
        const faceColArr = faceColorAttr.array as Float32Array;
        for (let i = 0; i < totalPts; i++) {
          const h = vertexHighlights[i];
          faceColArr[i * 3] = currentPrimary.r * h;
          faceColArr[i * 3 + 1] = currentPrimary.g * h;
          faceColArr[i * 3 + 2] = currentPrimary.b * h;
        }
        faceColorAttr.needsUpdate = true;

        const intColorAttr = internalGeo.attributes.color as THREE.BufferAttribute;
        const intColArr = intColorAttr.array as Float32Array;
        for (let i = 0; i < internalPtsCount * 3; i += 3) {
          intColArr[i] = currentPrimary.r * 0.7;
          intColArr[i + 1] = currentPrimary.g * 0.7;
          intColArr[i + 2] = currentPrimary.b * 0.7;
        }
        intColorAttr.needsUpdate = true;

        primaryMaterials.forEach((m) => m.color.copy(currentPrimary));
        secondaryMaterials.forEach((m) => m.color.copy(currentSecondary));
        rings.forEach((r) => r.mat.color.copy(r.isPrimary ? currentRing1 : currentRing2));

        lastAppliedPrimary.copy(currentPrimary);
      }

      const liveLevels = getAudioLevelsRef.current
        ? getAudioLevelsRef.current()
        : { aiLevel: 0, userLevel: 0 };

      smoothAiLevel += (liveLevels.aiLevel - smoothAiLevel) * 0.28;
      smoothUserLevel += (liveLevels.userLevel - smoothUserLevel) * 0.24;

      const speakingNow = !isSleepMode && (isSpeakingRef.current || smoothAiLevel > 0.02);
      const voiceEnergy = isSleepMode ? 0 : Math.max(smoothAiLevel, smoothUserLevel);
      const activeEmotion = emotionalToneRef.current;
      const emotionPulse =
        isSleepMode
          ? 0
          : activeEmotion === 'caring'
          ? 0.11 * (0.5 + 0.5 * Math.sin(t * 1.9)) // Soft, warm gentle breathing glow
          : activeEmotion === 'joyful'
          ? 0.14 * (0.5 + 0.5 * Math.sin(t * 9.5) * Math.cos(t * 3.8)) // Lively playful ripple
          : 0;
      const alertPulse = isRedAlert
        ? 0.14 * (0.5 + 0.5 * Math.sin(t * 7.2))
        : isLightningGold
        ? 0.16 * (0.5 + 0.5 * Math.sin(t * 12.5) * Math.cos(t * 5.3))
        : emotionPulse;

      // Subtle head movement + responsive pointer tracking + slight speaking nod
      const speakNod = smoothAiLevel > 0.02 ? Math.sin(t * 7.5) * smoothAiLevel * 0.045 : 0;
      const idleScale = isSleepMode ? 0.35 : 1.0;
      const targetY = Math.sin(t * 0.6) * 0.12 * idleScale + mouseX * idleScale;
      const targetX = (isSleepMode ? 0.08 : 0) + Math.cos(t * 0.4) * 0.03 * idleScale - mouseY * idleScale + speakNod;
      headGroup.rotation.y += (targetY - headGroup.rotation.y) * 0.09;
      headGroup.rotation.x += (targetX - headGroup.rotation.x) * 0.09;
      headGroup.position.y = Math.sin(t * (isSleepMode ? 0.7 : activeEmotion === 'caring' ? 0.9 : 1.2)) * 0.025 + smoothAiLevel * 0.02;

      const blink = isSleepMode ? 0.16 : t % 3.8 > 3.65 ? 0.08 : 1.0;
      leftEye.scale.y += (blink - leftEye.scale.y) * 0.25;
      rightEye.scale.y += (blink - rightEye.scale.y) * 0.25;

      // Audio-reactive glow, particle bloom & Arc Reactor spin
      const emotionRingMul =
        activeEmotion === 'joyful' ? 0.45 : activeEmotion === 'caring' ? -0.25 : 0;
      const ringSpeedMul = isSleepMode
        ? 0.25
        : Math.max(
            0.4,
            1 +
              smoothAiLevel * 2.6 +
              smoothUserLevel * 1.2 +
              (isRedAlert ? 0.6 : 0) +
              (isLightningGold ? 0.85 : 0) +
              emotionRingMul
          );
      rings.forEach((r) => {
        r.mesh.rotation.z += r.speed * ringSpeedMul;
        r.mat.opacity = Math.min(1.0, (0.85 + alertPulse) * smoothDimFactor);
      });
      holoDots.rotation.y +=
        (isSleepMode
          ? 0.0009
          : isLightningGold
          ? 0.0055
          : activeEmotion === 'joyful'
          ? 0.0046
          : activeEmotion === 'caring'
          ? 0.0021
          : 0.003) +
        voiceEnergy * 0.01;

      faceMat.opacity = Math.min(
        1.0,
        (0.8 + Math.sin(t * (activeEmotion === 'caring' ? 2.1 : 4)) * 0.08 + smoothAiLevel * 0.3 + smoothUserLevel * 0.12 + alertPulse) *
          Math.max(0.28, smoothDimFactor)
      );
      faceMat.size =
        (isSleepMode ? 0.012 : isLightningGold ? 0.0175 : 0.015) +
        smoothAiLevel * 0.0095 +
        smoothUserLevel * 0.003 +
        (activeEmotion === 'joyful' ? 0.0014 : 0);
      internalMat.opacity = Math.min(
        1.0,
        (0.5 + smoothAiLevel * 0.45 + smoothUserLevel * 0.2 + alertPulse) * smoothDimFactor
      );
      dotMat.opacity = Math.min(
        1.0,
        (0.65 + Math.cos(t * 3) * 0.15 + voiceEnergy * 0.35 + alertPulse) * smoothDimFactor
      );

      // Voice-synced lower lip & jaw lip-sync
      const posAttr = faceGeo.attributes.position as THREE.BufferAttribute;
      const jawOpen =
        smoothAiLevel > 0.015
          ? Math.min(0.125, smoothAiLevel * 0.135 + Math.abs(Math.sin(t * 24)) * smoothAiLevel * 0.03)
          : speakingNow
          ? (Math.abs(Math.sin(t * 18)) * 0.45 + Math.abs(Math.cos(t * 31)) * 0.35 + Math.sin(t * 43) * 0.2) * 0.09
          : 0;

      for (let i = 0; i < numFacePts; i++) {
        const mw = mouthWeights[i];
        const uw = upperLipWeights[i];
        if (mw > 0.001) {
          posAttr.setY(i, basePositions[i * 3 + 1] - jawOpen * mw);
          posAttr.setZ(i, basePositions[i * 3 + 2] - jawOpen * mw * 0.2);
        } else if (uw > 0.001) {
          posAttr.setY(i, basePositions[i * 3 + 1] + jawOpen * uw);
        }
      }
      posAttr.needsUpdate = true;

      // Dynamic wake trails react to BOTH AI voice and User mic voice
      const wakePosAttr = wakeGeo.attributes.position as THREE.BufferAttribute;
      const speechIntensity =
        isSleepMode
          ? 0.15
          : smoothAiLevel > 0.015
          ? 0.6 + smoothAiLevel * 2.4
          : speakingNow
          ? Math.abs(Math.sin(t * 22)) * 1.5 + 0.5
          : 0.3 + smoothUserLevel * 1.6;

      for (let i = 0; i < wakeDotCount; i++) {
        const bx = wakeBasePos[i * 3];
        const by = wakeBasePos[i * 3 + 1];
        const bz = wakeBasePos[i * 3 + 2];
        const angleOffset = t * (isSleepMode ? 0.4 : speakingNow ? 3.5 : 1.2 + smoothUserLevel * 2) + i;
        const wave = Math.sin(t * 5 + i * 0.1) * 0.08 * speechIntensity;
        wakePosAttr.setX(i, bx * (1 + wave) + Math.cos(angleOffset) * 0.05);
        wakePosAttr.setY(i, by + Math.sin(t * 4 + i * 0.05) * 0.06 * speechIntensity);
        wakePosAttr.setZ(i, bz * (1 + wave) + Math.sin(angleOffset) * 0.05);
      }
      wakePosAttr.needsUpdate = true;

      if (isInterruptedRef.current) {
        wakeMat.color.setHex(0xfbbf24);
      } else if (activeEmotion === 'caring') {
        wakeMat.color.copy(currentSecondary).lerp(new THREE.Color(0xffcc88), 0.38);
      } else if (activeEmotion === 'joyful') {
        wakeMat.color.copy(currentSecondary).lerp(new THREE.Color(0x67e8f9), 0.45);
      } else {
        wakeMat.color.copy(currentSecondary);
      }
      wakeMat.opacity = Math.min(
        1.0,
        ((speakingNow ? 0.72 + Math.sin(t * 15) * 0.15 : 0.48) +
          smoothAiLevel * 0.32 +
          smoothUserLevel * 0.3 +
          emotionPulse * 0.9) *
          smoothDimFactor
      );

      renderer.render(scene, camera);
    };

    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 340;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      container.removeEventListener('pointermove', handlePointerMove);
      resizeObserver.disconnect();
      cancelAnimationFrame(animationId);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [theme]);

  return (
    <div
      ref={mountRef}
      onClick={onClick}
      className={className}
      title={title}
    />
  );
};
