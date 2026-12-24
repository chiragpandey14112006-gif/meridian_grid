import * as THREE from 'three';
import type { DataLens, VisualTheme } from '../engine/types';
import type { TileMeshBundle } from './StructureFactory';

export interface DaylightSample {
  sunX: number;
  sunY: number;
  sunZ: number;
  sunColorHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  skyHex: number;
  windowGlow: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpHex(hexA: number, hexB: number, t: number): number {
  const ar = (hexA >> 16) & 255;
  const ag = (hexA >> 8) & 255;
  const ab = hexA & 255;
  const br = (hexB >> 16) & 255;
  const bg = (hexB >> 8) & 255;
  const bb = hexB & 255;
  const r = Math.round(lerpNum(ar, br, t));
  const g = Math.round(lerpNum(ag, bg, t));
  const b = Math.round(lerpNum(ab, bb, t));
  return (r << 16) | (g << 8) | b;
}

/** Pure deterministic daylight curve mapped cleanly to 24h game minutes (never pitch-black) */
export function computeDaylightSample(clockMinutes: number, lockMidday: boolean): DaylightSample {
  const mins = lockMidday ? 750 : ((clockMinutes % 1440) + 1440) % 1440; // 750 = 12:30 PM midday
  const hr = mins / 60;

  // Azimuth glides smoothly from southeast morning (0.7) -> overhead midday -> southwest golden hour (-0.7)
  const dayT = clamp01((hr - 6) / 13); // 06:00 -> 19:00
  const azimuth = lerpNum(0.95, -0.55, dayT);
  const elev = hr >= 6 && hr <= 19
    ? lerpNum(24, 44, Math.sin(dayT * Math.PI))
    : 28;
  const radius = 48;
  const sunX = Math.cos(azimuth) * radius * 0.78;
  const sunZ = Math.sin(azimuth) * radius * 0.68 + 18;
  const sunY = elev;

  if (hr >= 6 && hr < 9.5) {
    // Crisp morning -> bright day
    const u = clamp01((hr - 6) / 3.5);
    return {
      sunX,
      sunY,
      sunZ,
      sunColorHex: lerpHex(0xffe4be, 0xfff3dc, u),
      sunIntensity: lerpNum(1.68, 2.02, u),
      hemiSkyHex: lerpHex(0xd4e6f7, 0xdceeff, u),
      hemiGroundHex: lerpHex(0x526046, 0x5e6b4f, u),
      hemiIntensity: lerpNum(0.72, 0.78, u),
      skyHex: lerpHex(0xc8c7c4, 0xb9c9ce, u),
      windowGlow: lerpNum(0.24, 0, u),
    };
  }

  if (hr >= 9.5 && hr < 15.5) {
    // Bright crisp architectural midday
    return {
      sunX,
      sunY,
      sunZ,
      sunColorHex: 0xfff3dc,
      sunIntensity: 2.04,
      hemiSkyHex: 0xdceeff,
      hemiGroundHex: 0x5e6b4f,
      hemiIntensity: 0.78,
      skyHex: 0xb9c9ce,
      windowGlow: 0,
    };
  }

  if (hr >= 15.5 && hr < 19) {
    // Warm golden hour afternoon -> dusk transition
    const u = clamp01((hr - 15.5) / 3.5);
    return {
      sunX,
      sunY,
      sunZ,
      sunColorHex: lerpHex(0xfff3dc, 0xffbe7a, u),
      sunIntensity: lerpNum(2.02, 1.38, u),
      hemiSkyHex: lerpHex(0xdceeff, 0xc4b8ca, u),
      hemiGroundHex: lerpHex(0x5e6b4f, 0x454e46, u),
      hemiIntensity: lerpNum(0.78, 0.68, u),
      skyHex: lerpHex(0xb9c9ce, 0xc8b2ab, u),
      windowGlow: lerpNum(0, 0.42, clamp01((u - 0.35) / 0.65)),
    };
  }

  // Clean readable architectural twilight (19:00 -> 06:00)
  const nightU = hr >= 19 ? clamp01((hr - 19) / 2) : clamp01(1 - (hr - 4) / 2);
  return {
    sunX: 30,
    sunY: 32,
    sunZ: 24,
    sunColorHex: lerpHex(0xffbe7a, 0xa8c6eb, nightU),
    sunIntensity: lerpNum(1.32, 1.06, nightU),
    hemiSkyHex: lerpHex(0xc4b8ca, 0x7a98bc, nightU),
    hemiGroundHex: lerpHex(0x454e46, 0x344350, nightU),
    hemiIntensity: lerpNum(0.68, 0.66, nightU),
    skyHex: lerpHex(0xc8b2ab, 0x677e99, nightU),
    windowGlow: lerpNum(0.42, 0.56, nightU),
  };
}

export class DaylightController {
  private readonly cSun = new THREE.Color();
  private readonly cSky = new THREE.Color();
  private readonly cHemiSky = new THREE.Color();
  private readonly cHemiGround = new THREE.Color();
  private readonly cWinEmissive = new THREE.Color(0xffc978);

  apply(
    clockMinutes: number,
    lockMidday: boolean,
    desatMix: number,
    theme: VisualTheme,
    lens: DataLens,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    scene: THREE.Scene,
    tileBundles: Array<TileMeshBundle | null>,
    isTileEnabled: (tileIndex: number) => boolean,
  ): void {
    const sample = computeDaylightSample(clockMinutes, lockMidday);

    if (theme === 'blueprint') {
      // Blueprint mode keeps cool architectural drafting lighting
      sunLight.position.set(34, 42, 28);
      sunLight.intensity = 1.08 + (1.18 - 1.08) * desatMix;
      sunLight.color.setHex(0xcbe2f7).lerp(this.cSun.setHex(0xffffff), desatMix);
      hemiLight.intensity = 0.72 + (0.96 - 0.72) * desatMix;
      hemiLight.color.setHex(0x88b4e0).lerp(this.cHemiSky.setHex(0xf4f5f7), desatMix);
      hemiLight.groundColor.setHex(0x162435).lerp(this.cHemiGround.setHex(0xa8aeb5), desatMix);
      this.updateWindows(tileBundles, 0, isTileEnabled);
      return;
    }

    sunLight.position.set(sample.sunX, sample.sunY, sample.sunZ);
    sunLight.intensity = sample.sunIntensity + (1.18 - sample.sunIntensity) * desatMix;
    sunLight.color.setHex(sample.sunColorHex).lerp(this.cSun.setHex(0xffffff), desatMix);

    hemiLight.intensity = sample.hemiIntensity + (0.96 - sample.hemiIntensity) * desatMix;
    hemiLight.color.setHex(sample.hemiSkyHex).lerp(this.cHemiSky.setHex(0xf4f5f7), desatMix);
    hemiLight.groundColor.setHex(sample.hemiGroundHex).lerp(this.cHemiGround.setHex(0xa8aeb5), desatMix);

    this.cSky.setHex(sample.skyHex).lerp(this.cSun.setHex(0xd5d8dc), desatMix);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(this.cSky);
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(this.cSky);
    }

    const glow = lens === 'none' ? sample.windowGlow : 0;
    this.updateWindows(tileBundles, glow, isTileEnabled);
  }

  private updateWindows(
    tileBundles: Array<TileMeshBundle | null>,
    glow: number,
    isTileEnabled: (tileIndex: number) => boolean,
  ): void {
    for (let i = 0; i < tileBundles.length; i++) {
      const b = tileBundles[i];
      if (!b || b.windowMats.length === 0) continue;
      const effGlow = isTileEnabled(i) ? glow : 0;
      for (let m = 0; m < b.windowMats.length; m++) {
        const wm = b.windowMats[m];
        if (wm.emissiveIntensity !== effGlow) {
          wm.emissive.copy(this.cWinEmissive);
          wm.emissiveIntensity = effGlow;
        }
      }
    }
  }
}
