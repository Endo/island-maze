import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  CharacterAppearance,
  FUR_PALETTES,
  FurPalette,
} from '../types';

export interface BuildRigOptions {
  isTwin?: boolean;
  showDirectionArrow?: boolean;
}

export interface AnimalRigMaterials {
  furMain: THREE.MeshStandardMaterial;
  furAccent: THREE.MeshStandardMaterial;
  headband: THREE.MeshStandardMaterial;
  vest: THREE.MeshStandardMaterial;
}

export interface AnimalRigResult {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  tailGroup: THREE.Group;
  earsGroup: THREE.Group;
  headbandGroup: THREE.Group;
  leftArmGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  leftLegGroup: THREE.Group;
  rightLegGroup: THREE.Group;
  eyeMeshes: THREE.Object3D[];
  materials: AnimalRigMaterials;
  applyColors: (appearance: CharacterAppearance) => void;
  updateAura?: (time: number) => void;
  dispose: () => void;
}

let sharedSpiritAuraTex: THREE.CanvasTexture | null = null;
function getSpiritAuraTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (sharedSpiritAuraTex) return sharedSpiritAuraTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0.0, 'rgba(130, 228, 255, 0.44)');
  grad.addColorStop(0.4, 'rgba(72, 192, 255, 0.26)');
  grad.addColorStop(0.7, 'rgba(42, 152, 255, 0.09)');
  grad.addColorStop(1.0, 'rgba(32, 130, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedSpiritAuraTex = tex;
  return tex;
}

function resolveFurPalette(appearance: CharacterAppearance): FurPalette {
  const list = FUR_PALETTES[appearance.species];
  return list.find((p) => p.id === appearance.furPaletteId) ?? list[0];
}

function computeColors(appearance: CharacterAppearance, isTwin: boolean) {
  const palette = resolveFurPalette(appearance);
  const furMain = new THREE.Color(palette.main);
  const furAccent = new THREE.Color(palette.accent);
  const furStripe = furMain.clone().multiplyScalar(0.52);
  const vest = new THREE.Color(appearance.vestColor);
  const vestTrim = vest.clone().multiplyScalar(0.75);
  const hasHeadband = appearance.headbandColor !== 'none';
  const headband = new THREE.Color(hasHeadband ? appearance.headbandColor : '#4d9057');

  if (isTwin) {
    const spiritBlue = new THREE.Color(0x5ec8ff);
    const spiritGlow = new THREE.Color(0xd2f1ff);
    const spiritDeep = new THREE.Color(0x2d7ef7);
    furMain.lerp(spiritBlue, 0.8);
    furAccent.lerp(spiritGlow, 0.84);
    furStripe.lerp(spiritDeep, 0.78);
    vest.lerp(spiritDeep, 0.76);
    vestTrim.lerp(spiritBlue, 0.76);
    headband.lerp(spiritBlue, 0.74);
  }

  return { furMain, furAccent, furStripe, vest, vestTrim, headband, hasHeadband };
}

export function buildAnimalCharacterRig(
  appearance: CharacterAppearance,
  options: BuildRigOptions = {}
): AnimalRigResult {
  const isTwin = Boolean(options.isTwin);
  const showDirectionArrow = options.showDirectionArrow !== false;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const initial = computeColors(appearance, isTwin);
  const makeSlotMat = (
    slotName: string,
    color: THREE.Color,
    roughness: number
  ): THREE.MeshStandardMaterial =>
    trackMat(
      new THREE.MeshStandardMaterial({
        name: slotName,
        color,
        roughness: isTwin ? 0.34 : roughness,
        metalness: isTwin ? 0.08 : 0.03,
        transparent: isTwin,
        opacity: isTwin ? 0.58 : 1,
        emissive: isTwin ? 0x2c96ff : 0x000000,
        emissiveIntensity: isTwin ? 0.52 : 0,
      })
    );

  const furMainMat = makeSlotMat('FurMain', initial.furMain, 0.68);
  const furAccentMat = makeSlotMat('FurAccent', initial.furAccent, 0.64);
  const furStripeMat = makeSlotMat('FurStripe', initial.furStripe, 0.7);
  const headbandMat = makeSlotMat('Headband', initial.headband, 0.82);
  const vestMat = makeSlotMat('Vest', initial.vest, 0.62);
  const vestTrimMat = makeSlotMat('VestTrim', initial.vestTrim, 0.66);

  const darkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0x0f2d5e : 0x181722,
      emissive: isTwin ? 0x1c64d4 : 0x000000,
      emissiveIntensity: isTwin ? 0.35 : 0,
      roughness: 0.18,
      transparent: isTwin,
      opacity: isTwin ? 0.76 : 1,
    })
  );
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0x3b86e8 : 0x744428,
      emissive: isTwin ? 0x2274e6 : 0x000000,
      emissiveIntensity: isTwin ? 0.45 : 0,
      roughness: isTwin ? 0.36 : 0.65,
      transparent: isTwin,
      opacity: isTwin ? 0.56 : 1,
    })
  );
  const darkLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0x2463c4 : 0x4e2d1a,
      emissive: isTwin ? 0x1b5fd4 : 0x000000,
      emissiveIntensity: isTwin ? 0.42 : 0,
      roughness: isTwin ? 0.38 : 0.72,
      transparent: isTwin,
      opacity: isTwin ? 0.56 : 1,
    })
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color:
        appearance.species === 'capybara'
          ? isTwin
            ? 0x4ea3f5
            : 0x9b8461
          : isTwin
            ? 0x2f72d9
            : 0x4a382b,
      emissive: isTwin ? 0x2176eb : 0x000000,
      emissiveIntensity: isTwin ? 0.44 : 0,
      roughness: isTwin ? 0.38 : 0.78,
      transparent: isTwin,
      opacity: isTwin ? 0.56 : 1,
    })
  );
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color:
        appearance.species === 'cat'
          ? isTwin
            ? 0x60bdff
            : 0x4b774e
          : isTwin
            ? 0x8cd8ff
            : 0xcab38b,
      emissive: isTwin ? 0x3098ff : 0x000000,
      emissiveIntensity: isTwin ? 0.48 : 0,
      roughness: isTwin ? 0.36 : 0.72,
      transparent: isTwin,
      opacity: isTwin ? 0.56 : 1,
    })
  );
  const scarfMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0x357fe0 : 0x3d2e26,
      emissive: isTwin ? 0x2270e0 : 0x000000,
      emissiveIntensity: isTwin ? 0.44 : 0,
      roughness: isTwin ? 0.4 : 0.84,
      transparent: isTwin,
      opacity: isTwin ? 0.58 : 1,
    })
  );
  const whiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0xe8f9ff : 0xffffff,
      emissive: isTwin ? 0x8ce2ff : 0xffffff,
      emissiveIntensity: isTwin ? 0.85 : 0.35,
      roughness: 0.2,
      transparent: isTwin,
      opacity: isTwin ? 0.86 : 1,
    })
  );
  const featherTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0xa3e4ff : 0xd45d3a,
      emissive: isTwin ? 0x3fa9ff : 0x000000,
      emissiveIntensity: isTwin ? 0.55 : 0,
      roughness: isTwin ? 0.34 : 0.55,
      transparent: isTwin,
      opacity: isTwin ? 0.62 : 1,
    })
  );
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0x9ce2ff : 0xf4c152,
      emissive: isTwin ? 0x42b0ff : 0xd99100,
      emissiveIntensity: isTwin ? 0.62 : 0.18,
      roughness: 0.26,
      metalness: isTwin ? 0.2 : 0.52,
      transparent: isTwin,
      opacity: isTwin ? 0.68 : 1,
    })
  );
  const mouthInsideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0x1a4b9c : 0x4a1622,
      emissive: isTwin ? 0x1652b8 : 0x000000,
      emissiveIntensity: isTwin ? 0.3 : 0,
      roughness: 0.75,
      transparent: isTwin,
      opacity: isTwin ? 0.62 : 1,
    })
  );
  const tongueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0x7dd3fc : 0xe86f88,
      emissive: isTwin ? 0x38bdf8 : 0x000000,
      emissiveIntensity: isTwin ? 0.45 : 0,
      roughness: 0.45,
      transparent: isTwin,
      opacity: isTwin ? 0.64 : 1,
    })
  );
  const pinkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0x93d5ff : 0xf08ca2,
      emissive: isTwin ? 0x389bff : 0x000000,
      emissiveIntensity: isTwin ? 0.48 : 0,
      roughness: 0.48,
      transparent: isTwin,
      opacity: isTwin ? 0.6 : 1,
    })
  );
  const amberIrisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0x8ce8ff : 0xd99b26,
      emissive: isTwin ? 0x38c0ff : 0x6b4400,
      emissiveIntensity: isTwin ? 0.85 : 0.18,
      roughness: 0.2,
      transparent: isTwin,
      opacity: isTwin ? 0.84 : 1,
    })
  );
  const snoutTaupeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0x59b2f5 : 0x6f5c53,
      emissive: isTwin ? 0x2682eb : 0x000000,
      emissiveIntensity: isTwin ? 0.45 : 0,
      roughness: isTwin ? 0.36 : 0.62,
      transparent: isTwin,
      opacity: isTwin ? 0.58 : 1,
    })
  );

  const root = new THREE.Group();
  root.name = `Character_${appearance.species}`;

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'bodyGroup';
  root.add(bodyGroup);

  const leftLegGroup = new THREE.Group();
  leftLegGroup.name = 'leftLegGroup';
  bodyGroup.add(leftLegGroup);

  const rightLegGroup = new THREE.Group();
  rightLegGroup.name = 'rightLegGroup';
  bodyGroup.add(rightLegGroup);

  const leftArmGroup = new THREE.Group();
  leftArmGroup.name = 'leftArmGroup';
  bodyGroup.add(leftArmGroup);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.name = 'rightArmGroup';
  bodyGroup.add(rightArmGroup);

  const headGroup = new THREE.Group();
  headGroup.name = 'headGroup';
  bodyGroup.add(headGroup);

  const earsGroup = new THREE.Group();
  earsGroup.name = 'earsGroup';
  headGroup.add(earsGroup);

  const headbandGroup = new THREE.Group();
  headbandGroup.name = 'headbandGroup';
  headbandGroup.visible = initial.hasHeadband;
  headGroup.add(headbandGroup);

  const tailGroup = new THREE.Group();
  tailGroup.name = 'tailGroup';
  bodyGroup.add(tailGroup);

  const eyeMeshes: THREE.Object3D[] = [];

  // Optional glowing foot direction pointer (local -Z is forward)
  if (showDirectionArrow) {
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.14);
    arrowShape.lineTo(-0.12, -0.05);
    arrowShape.lineTo(0, -0.01);
    arrowShape.lineTo(0.12, -0.05);
    arrowShape.closePath();

    const arrowGeo = trackGeo(
      new THREE.ExtrudeGeometry(arrowShape, {
        depth: 0.022,
        bevelEnabled: false,
      })
    );
    arrowGeo.rotateX(-Math.PI / 2);
    const arrowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isTwin ? 0x8be2ff : 0xffe066,
        emissive: isTwin ? 0x269aff : 0xffc300,
        emissiveIntensity: isTwin ? 1.15 : 0.85,
        roughness: 0.2,
      })
    );
    const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
    arrowMesh.position.set(0, 0.018, -0.37);
    root.add(arrowMesh);
  }

  // Soft ethereal blue body-hugging spectral aura & orbiting wisps around Twin Spirit
  let updateAura: ((time: number) => void) | undefined;
  if (isTwin) {
    const auraShellGeo = trackGeo(new THREE.CapsuleGeometry(0.275, 0.17, 14, 24));
    const auraShellMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColorCore: { value: new THREE.Color(0x38a8ff) },
          uColorRim: { value: new THREE.Color(0xa6f0ff) },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying float vLocalY;
          void main() {
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = projectionMatrix[2][3] == 0.0 ? vec3(0.0, 0.0, 1.0) : normalize(-mvPos.xyz);
            vLocalY = position.y;
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColorCore;
          uniform vec3 uColorRim;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying float vLocalY;
          void main() {
            float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
            float rim = pow(1.0 - ndotv, 1.35) * smoothstep(0.0, 0.34, ndotv);
            float shimmer = 0.86 + 0.14 * sin(vLocalY * 14.0 - uTime * 3.2);
            float pulse = 0.90 + 0.10 * sin(uTime * 2.4);
            float alpha = clamp(rim * 0.92 * shimmer * pulse, 0.0, 0.72);
            vec3 col = mix(uColorCore, uColorRim, smoothstep(0.14, 0.52, rim));
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        side: THREE.FrontSide,
      })
    );
    const auraShellMesh = new THREE.Mesh(auraShellGeo, auraShellMat);
    auraShellMesh.position.set(0, 0.37, 0);
    auraShellMesh.renderOrder = 2;
    bodyGroup.add(auraShellMesh);

    const auraTex = getSpiritAuraTexture();
    let haloSprite: THREE.Sprite | null = null;
    if (auraTex) {
      const haloMat = trackMat(
        new THREE.SpriteMaterial({
          map: auraTex,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          blending: THREE.NormalBlending,
        })
      );
      haloSprite = new THREE.Sprite(haloMat);
      haloSprite.position.set(0, 0.37, 0);
      haloSprite.scale.set(0.86, 0.96, 1);
      haloSprite.renderOrder = 1;
      bodyGroup.add(haloSprite);
    }

    const wispGeo = trackGeo(new THREE.SphereGeometry(0.02, 8, 8));
    const wispEntries: {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      phase: number;
      radius: number;
      speed: number;
      baseY: number;
    }[] = [];
    for (let i = 0; i < 4; i++) {
      const wispMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xb5f2ff : 0x6cd4ff,
          transparent: true,
          opacity: 0.76,
          depthWrite: false,
        })
      );
      const wisp = new THREE.Mesh(wispGeo, wispMat);
      const phase = (i / 4) * Math.PI * 2;
      const radius = 0.27 + (i % 2) * 0.045;
      const baseY = 0.24 + i * 0.085;
      wisp.position.set(Math.cos(phase) * radius, baseY, Math.sin(phase) * radius);
      wisp.renderOrder = 3;
      bodyGroup.add(wisp);
      wispEntries.push({
        mesh: wisp,
        mat: wispMat,
        phase,
        radius,
        speed: 1.15 + (i % 2) * 0.35,
        baseY,
      });
    }

    updateAura = (time: number) => {
      auraShellMat.uniforms.uTime.value = time;
      const pulse = 1 + Math.sin(time * 2.4) * 0.035;
      auraShellMesh.scale.set(pulse, 1 + Math.sin(time * 2.4 + 0.6) * 0.025, pulse);
      if (haloSprite) {
        const hs = 0.86 + Math.sin(time * 2.2) * 0.05;
        haloSprite.scale.set(hs, hs * 1.12, 1);
      }
      for (const w of wispEntries) {
        const angle = time * w.speed + w.phase;
        const bob = Math.sin(time * 2.8 + w.phase) * 0.065;
        w.mesh.position.set(
          Math.cos(angle) * w.radius,
          w.baseY + bob,
          Math.sin(angle) * w.radius
        );
        w.mat.opacity = 0.45 + 0.38 * (0.5 + 0.5 * Math.sin(time * 3.4 + w.phase));
      }
    };
  }

  // Shared helper: Build articulated adventurer leg + cuffed laced leather boot
  const buildAdventurerLegs = (hipX: number, hipY: number, scale = 1) => {
    leftLegGroup.position.set(-hipX, hipY, 0);
    rightLegGroup.position.set(hipX, hipY, 0);

    const thighGeo = trackGeo(new THREE.CylinderGeometry(0.056 * scale, 0.05 * scale, 0.085, 12));
    const cuffGeo = trackGeo(new THREE.CylinderGeometry(0.055 * scale, 0.058 * scale, 0.036, 12));
    const bootFootGeo = trackGeo(
      new RoundedBoxGeometry(0.102 * scale, 0.064, 0.142 * scale, 2, 0.026)
    );
    const soleGeo = trackGeo(
      new RoundedBoxGeometry(0.108 * scale, 0.02, 0.15 * scale, 1, 0.008)
    );
    const laceGeo = trackGeo(new THREE.BoxGeometry(0.048 * scale, 0.01, 0.014));

    for (const [legGrp, side] of [
      [leftLegGroup, -1],
      [rightLegGroup, 1],
    ] as const) {
      const thigh = new THREE.Mesh(thighGeo, pantsMat);
      thigh.position.set(0, -0.035, 0);
      thigh.castShadow = true;
      legGrp.add(thigh);

      const cuff = new THREE.Mesh(cuffGeo, leatherMat);
      cuff.position.set(0, -0.072, 0);
      cuff.castShadow = true;
      legGrp.add(cuff);

      const foot = new THREE.Mesh(bootFootGeo, leatherMat);
      foot.position.set(side * 0.004, -0.105, -0.018);
      foot.castShadow = true;
      legGrp.add(foot);

      const sole = new THREE.Mesh(soleGeo, darkLeatherMat);
      sole.position.set(side * 0.004, -0.132, -0.018);
      legGrp.add(sole);

      const lace1 = new THREE.Mesh(laceGeo, darkLeatherMat);
      lace1.position.set(side * 0.004, -0.084, -0.062);
      const lace2 = new THREE.Mesh(laceGeo, darkLeatherMat);
      lace2.position.set(side * 0.004, -0.098, -0.074);
      legGrp.add(lace1, lace2);
    }
  };

  // Shared helper: Build articulated adventurer arms + rolled sleeve + optional bracer + paw with digits
  const buildAdventurerArms = (opts: {
    shoulderX: number;
    shoulderY: number;
    sleeveMat: THREE.Material;
    hasBracer: boolean;
    pawMat: THREE.Material;
    pinkPads?: boolean;
  }) => {
    leftArmGroup.position.set(-opts.shoulderX, opts.shoulderY, -0.01);
    rightArmGroup.position.set(opts.shoulderX, opts.shoulderY, -0.01);

    const sleeveGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.062, 0.072, 12));
    const sleeveCuffGeo = trackGeo(new THREE.TorusGeometry(0.056, 0.013, 8, 14));
    sleeveCuffGeo.rotateX(Math.PI / 2);
    const armGeo = trackGeo(new THREE.CapsuleGeometry(0.044, 0.095, 6, 10));
    const bracerGeo = trackGeo(new THREE.CylinderGeometry(0.049, 0.045, 0.062, 12));
    const pawGeo = trackGeo(new THREE.SphereGeometry(0.05, 12, 10));
    const toeGeo = trackGeo(new THREE.SphereGeometry(0.017, 8, 8));
    const padGeo = trackGeo(new THREE.SphereGeometry(0.022, 8, 8));

    for (const [armGrp, side] of [
      [leftArmGroup, -1],
      [rightArmGroup, 1],
    ] as const) {
      const pivotTilt = new THREE.Group();
      // Positive Z rotates downward -Y vector toward +X (outward on right); negative toward -X (outward on left)
      pivotTilt.rotation.z = side * 0.56;
      pivotTilt.rotation.x = -0.12;
      armGrp.add(pivotTilt);

      const sleeve = new THREE.Mesh(sleeveGeo, opts.sleeveMat);
      sleeve.position.set(0, -0.028, 0);
      sleeve.castShadow = true;
      pivotTilt.add(sleeve);

      const cuff = new THREE.Mesh(sleeveCuffGeo, opts.sleeveMat);
      cuff.position.set(0, -0.062, 0);
      pivotTilt.add(cuff);

      const forearm = new THREE.Mesh(armGeo, furMainMat);
      forearm.position.set(0, -0.108, 0);
      forearm.castShadow = true;
      pivotTilt.add(forearm);

      if (opts.hasBracer) {
        const bracer = new THREE.Mesh(bracerGeo, darkLeatherMat);
        bracer.position.set(0, -0.122, 0);
        bracer.castShadow = true;
        pivotTilt.add(bracer);
      }

      const paw = new THREE.Mesh(pawGeo, opts.pawMat);
      paw.scale.set(1.02, 0.88, 0.94);
      paw.position.set(0, -0.174, -0.005);
      paw.castShadow = true;
      pivotTilt.add(paw);

      for (const tx of [-0.024, 0, 0.024]) {
        const toe = new THREE.Mesh(toeGeo, opts.pawMat);
        toe.position.set(tx, -0.196, -0.026);
        pivotTilt.add(toe);
      }

      if (opts.pinkPads) {
        const pad = new THREE.Mesh(padGeo, pinkMat);
        pad.scale.set(1, 0.85, 0.45);
        pad.position.set(0, -0.178, -0.046);
        pivotTilt.add(pad);
      }
    }
  };

  // Shared helper: Build belt + brass frame buckle + diagonal crossbody strap + hip satchel
  const buildExplorerBeltAndSatchel = (
    beltRadiusTop: number,
    beltRadiusBot: number,
    beltY: number,
    opts?: { hasCoinPouch?: boolean; hasCompass?: boolean }
  ) => {
    const beltGeo = trackGeo(
      new THREE.CylinderGeometry(beltRadiusTop, beltRadiusBot, 0.038, 18)
    );
    const belt = new THREE.Mesh(beltGeo, leatherMat);
    belt.position.set(0, beltY, 0);
    belt.castShadow = true;
    bodyGroup.add(belt);

    // Brass buckle frame + dark center
    const buckleOuterGeo = trackGeo(new RoundedBoxGeometry(0.068, 0.052, 0.024, 1, 0.008));
    const buckleOuter = new THREE.Mesh(buckleOuterGeo, goldMat);
    buckleOuter.position.set(0, beltY, -beltRadiusBot - 0.004);
    bodyGroup.add(buckleOuter);

    const buckleInGeo = trackGeo(new THREE.BoxGeometry(0.038, 0.028, 0.028));
    const buckleIn = new THREE.Mesh(buckleInGeo, darkLeatherMat);
    buckleIn.position.set(0, beltY, -beltRadiusBot - 0.004);
    bodyGroup.add(buckleIn);

    // Diagonal crossbody satchel strap across chest & back (scaled to torso radius so it never clips the vest)
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-beltRadiusTop * 0.66, beltY + 0.178, -beltRadiusTop * 0.48),
      new THREE.Vector3(-0.02, beltY + 0.098, -beltRadiusTop - 0.018),
      new THREE.Vector3(beltRadiusTop * 0.96, beltY + 0.015, -beltRadiusTop * 0.56),
      new THREE.Vector3(beltRadiusBot + 0.016, beltY - 0.004, 0.04),
      new THREE.Vector3(0.02, beltY + 0.095, beltRadiusTop + 0.016),
      new THREE.Vector3(-beltRadiusTop * 0.66, beltY + 0.178, beltRadiusTop * 0.42),
    ], true);
    const strapGeo = trackGeo(new THREE.TubeGeometry(strapCurve, 28, 0.015, 7, true));
    const strap = new THREE.Mesh(strapGeo, leatherMat);
    strap.castShadow = true;
    bodyGroup.add(strap);

    // Small diagonal brass strap buckle on chest
    const chestBuckleGeo = trackGeo(new RoundedBoxGeometry(0.042, 0.036, 0.016, 1, 0.005));
    const chestBuckle = new THREE.Mesh(chestBuckleGeo, goldMat);
    chestBuckle.position.set(-0.015, beltY + 0.096, -beltRadiusTop - 0.021);
    chestBuckle.rotation.z = -0.62;
    bodyGroup.add(chestBuckle);

    // Left-hip 3D leather satchel bag (+X is character's left hip when facing -Z)
    const satchelGroup = new THREE.Group();
    satchelGroup.position.set(beltRadiusBot + 0.022, beltY - 0.012, -0.02);
    satchelGroup.rotation.z = -0.14;
    satchelGroup.rotation.y = 0.22;

    const bagGeo = trackGeo(new RoundedBoxGeometry(0.068, 0.095, 0.105, 2, 0.022));
    const bag = new THREE.Mesh(bagGeo, leatherMat);
    bag.castShadow = true;
    satchelGroup.add(bag);

    const flapGeo = trackGeo(new RoundedBoxGeometry(0.074, 0.048, 0.11, 2, 0.018));
    const flap = new THREE.Mesh(flapGeo, darkLeatherMat);
    flap.position.set(0.003, 0.026, 0);
    satchelGroup.add(flap);

    const studGeo = trackGeo(new THREE.SphereGeometry(0.011, 8, 8));
    const stud = new THREE.Mesh(studGeo, goldMat);
    stud.position.set(0.038, 0.006, 0);
    satchelGroup.add(stud);
    bodyGroup.add(satchelGroup);

    // Right-hip small pouch
    const rPouchGeo = trackGeo(new RoundedBoxGeometry(0.052, 0.072, 0.078, 2, 0.018));
    const rPouch = new THREE.Mesh(rPouchGeo, darkLeatherMat);
    rPouch.position.set(-beltRadiusBot - 0.014, beltY - 0.008, -0.02);
    rPouch.rotation.z = 0.12;
    bodyGroup.add(rPouch);

    if (opts?.hasCoinPouch) {
      const sackGeo = trackGeo(new THREE.SphereGeometry(0.034, 10, 10));
      const sack = new THREE.Mesh(sackGeo, shirtMat);
      sack.scale.set(0.95, 1.18, 0.95);
      sack.position.set(0.088, beltY - 0.028, -beltRadiusBot + 0.01);
      const neckGeo = trackGeo(new THREE.ConeGeometry(0.02, 0.024, 8));
      const neck = new THREE.Mesh(neckGeo, shirtMat);
      neck.rotation.x = Math.PI;
      neck.position.set(0.088, beltY + 0.012, -beltRadiusBot + 0.01);
      bodyGroup.add(sack, neck);
    }

    if (opts?.hasCompass) {
      const compGroup = new THREE.Group();
      compGroup.position.set(0.095, beltY - 0.028, -beltRadiusBot - 0.002);
      compGroup.rotation.y = -0.35;
      const rimGeo = trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.014, 16));
      rimGeo.rotateX(Math.PI / 2);
      const rim = new THREE.Mesh(rimGeo, goldMat);
      const faceGeo = trackGeo(new THREE.CircleGeometry(0.026, 16));
      const face = new THREE.Mesh(faceGeo, whiteMat);
      face.position.z = -0.008;
      face.rotation.y = Math.PI;
      const needleGeo = trackGeo(new THREE.BoxGeometry(0.006, 0.032, 0.004));
      const needle = new THREE.Mesh(needleGeo, featherTipMat);
      needle.position.z = -0.01;
      needle.rotation.z = 0.45;
      compGroup.add(rim, face, needle);
      bodyGroup.add(compGroup);
    }
  };

  // Shared helper: Build happy open smiling chibi mouth
  const buildHappyMouth = (
    parent: THREE.Group,
    y: number,
    z: number,
    widthScale = 1,
    hasFangs = true
  ) => {
    const mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, y, z);

    const cavityGeo = trackGeo(new THREE.SphereGeometry(0.044, 12, 10));
    const cavity = new THREE.Mesh(cavityGeo, mouthInsideMat);
    cavity.scale.set(1.15 * widthScale, 0.78, 0.42);
    mouthGroup.add(cavity);

    const tongueGeo = trackGeo(new THREE.SphereGeometry(0.031, 10, 8));
    const tongue = new THREE.Mesh(tongueGeo, tongueMat);
    tongue.scale.set(1.05 * widthScale, 0.55, 0.48);
    tongue.position.set(0, -0.012, -0.006);
    mouthGroup.add(tongue);

    if (hasFangs) {
      const fangGeo = trackGeo(new THREE.ConeGeometry(0.008, 0.019, 5));
      for (const side of [-1, 1] as const) {
        const fang = new THREE.Mesh(fangGeo, whiteMat);
        fang.rotation.x = Math.PI;
        fang.position.set(side * 0.026 * widthScale, 0.016, -0.014);
        mouthGroup.add(fang);
      }
    }

    parent.add(mouthGroup);
  };

  // ===========================================================================
  // SPECIES 1: FOX RANGER (Feathered Knotted Headband, Cowl Scarf, Ranger Tunic, Plush Tail)
  // ===========================================================================
  if (appearance.species === 'fox') {
    buildAdventurerLegs(0.088, 0.145, 1.0);

    // Flared Ranger Tunic (smooth Lathe bell silhouette)
    const tunicPts = [
      new THREE.Vector2(0.001, 0.09),
      new THREE.Vector2(0.205, 0.095),
      new THREE.Vector2(0.182, 0.165),
      new THREE.Vector2(0.175, 0.255),
      new THREE.Vector2(0.145, 0.335),
      new THREE.Vector2(0.001, 0.34),
    ];
    const tunicGeo = trackGeo(new THREE.LatheGeometry(tunicPts, 20));
    const tunic = new THREE.Mesh(tunicGeo, vestMat);
    tunic.castShadow = true;
    tunic.receiveShadow = true;
    bodyGroup.add(tunic);

    // Notched V-cut jagged ranger skirt tabs around tunic hem + under-tunic peek
    const underHemGeo = trackGeo(new THREE.CylinderGeometry(0.185, 0.195, 0.035, 16));
    const underHem = new THREE.Mesh(underHemGeo, shirtMat);
    underHem.position.set(0, 0.092, 0);
    bodyGroup.add(underHem);

    const tabGeo = trackGeo(new THREE.ConeGeometry(0.042, 0.055, 4));
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.15;
      const tab = new THREE.Mesh(tabGeo, vestMat);
      tab.rotation.x = Math.PI;
      tab.rotation.y = -ang;
      tab.position.set(Math.sin(ang) * 0.192, 0.088, Math.cos(ang) * 0.192);
      bodyGroup.add(tab);
    }

    // Chest V-opening & criss-cross lacing
    const laceBarGeo = trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.065, 5));
    laceBarGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 2; i++) {
      const x1 = new THREE.Mesh(laceBarGeo, darkLeatherMat);
      x1.position.set(0, 0.25 - i * 0.034, -0.176);
      x1.rotation.z = 0.42;
      const x2 = new THREE.Mesh(laceBarGeo, darkLeatherMat);
      x2.position.set(0, 0.25 - i * 0.034, -0.176);
      x2.rotation.z = -0.42;
      bodyGroup.add(x1, x2);
    }

    // Draped Dark Woven Neck Scarf / Cowl
    const cowl1Geo = trackGeo(new THREE.TorusGeometry(0.132, 0.034, 10, 20));
    cowl1Geo.rotateX(Math.PI / 2 + 0.14);
    const cowl1 = new THREE.Mesh(cowl1Geo, scarfMat);
    cowl1.position.set(0, 0.332, -0.012);
    cowl1.castShadow = true;

    const cowl2Geo = trackGeo(new THREE.TorusGeometry(0.148, 0.028, 10, 20));
    cowl2Geo.rotateX(Math.PI / 2 + 0.22);
    const cowl2 = new THREE.Mesh(cowl2Geo, scarfMat);
    cowl2.position.set(0, 0.305, -0.022);
    cowl2.castShadow = true;
    bodyGroup.add(cowl1, cowl2);

    buildExplorerBeltAndSatchel(0.184, 0.19, 0.165, { hasCoinPouch: true });

    buildAdventurerArms({
      shoulderX: 0.185,
      shoulderY: 0.298,
      sleeveMat: vestMat,
      hasBracer: true,
      pawMat: darkLeatherMat,
      pinkPads: true,
    });

    // Organic Sculpted Fox Chibi Head (smooth spheres + swept cheek-ruff cones, zero box edges!)
    headGroup.position.set(0, 0.355, 0);

    const craniumGeo = trackGeo(new THREE.SphereGeometry(0.205, 24, 20));
    const cranium = new THREE.Mesh(craniumGeo, furMainMat);
    cranium.scale.set(1.16, 0.94, 0.98);
    cranium.position.set(0, 0.175, 0.01);
    cranium.castShadow = true;
    headGroup.add(cranium);

    // Wide Cream Lower Face Mask + Swept Cheek Ruffs
    const lowerMaskGeo = trackGeo(new THREE.SphereGeometry(0.185, 22, 18));
    const lowerMask = new THREE.Mesh(lowerMaskGeo, furAccentMat);
    lowerMask.scale.set(1.26, 0.62, 0.98);
    lowerMask.position.set(0, 0.112, -0.022);
    lowerMask.castShadow = true;
    headGroup.add(lowerMask);

    // Signature pointed outward fox cheek tufts
    const ruffConeGeo = trackGeo(new THREE.ConeGeometry(0.088, 0.165, 12));
    const upperRuffGeo = trackGeo(new THREE.ConeGeometry(0.068, 0.13, 10));
    for (const side of [-1, 1] as const) {
      const ruff = new THREE.Mesh(ruffConeGeo, furAccentMat);
      ruff.position.set(side * 0.225, 0.115, -0.015);
      ruff.rotation.z = -side * (Math.PI / 2 + 0.18);
      ruff.rotation.y = -side * 0.18;
      ruff.scale.set(0.75, 1, 1.15);
      ruff.castShadow = true;
      headGroup.add(ruff);

      const upperRuff = new THREE.Mesh(upperRuffGeo, furMainMat);
      upperRuff.position.set(side * 0.215, 0.155, -0.01);
      upperRuff.rotation.z = -side * (Math.PI / 2 + 0.08);
      upperRuff.scale.set(0.68, 1, 1.05);
      headGroup.add(upperRuff);
    }

    // Smooth Tapered Fox Muzzle Bridge + Glossy Dark Nose + Happy Open Smile
    const snoutBridgeGeo = trackGeo(new THREE.SphereGeometry(0.095, 16, 14));
    const snoutBridge = new THREE.Mesh(snoutBridgeGeo, furAccentMat);
    snoutBridge.scale.set(1.08, 0.72, 1.18);
    snoutBridge.position.set(0, 0.122, -0.155);
    snoutBridge.castShadow = true;
    headGroup.add(snoutBridge);

    const upperBridgeGeo = trackGeo(new THREE.SphereGeometry(0.068, 14, 12));
    const upperBridge = new THREE.Mesh(upperBridgeGeo, furMainMat);
    upperBridge.scale.set(0.95, 0.62, 1.25);
    upperBridge.position.set(0, 0.156, -0.152);
    headGroup.add(upperBridge);

    const noseGeo = trackGeo(new THREE.SphereGeometry(0.032, 12, 10));
    const nose = new THREE.Mesh(noseGeo, darkMat);
    nose.scale.set(1.18, 0.85, 0.92);
    nose.position.set(0, 0.152, -0.256);
    headGroup.add(nose);

    buildHappyMouth(headGroup, 0.088, -0.196, 1.05, true);

    // Swept 3-prong Fluffy Forehead Hair Tuft peeking above the headband!
    const tuftGroup = new THREE.Group();
    tuftGroup.position.set(0.01, 0.345, -0.05);
    const lockGeo = trackGeo(new THREE.ConeGeometry(0.046, 0.135, 8));
    const locks = [
      { x: -0.035, y: 0.02, z: 0, rz: -0.45, rx: -0.25, s: 0.88 },
      { x: 0.008, y: 0.04, z: -0.01, rz: -0.32, rx: -0.22, s: 1.08 },
      { x: 0.05, y: 0.018, z: 0.005, rz: -0.52, rx: -0.18, s: 0.82 },
    ];
    for (const lk of locks) {
      const m = new THREE.Mesh(lockGeo, furMainMat);
      m.position.set(lk.x, lk.y, lk.z);
      m.rotation.set(lk.rx, 0, lk.rz);
      m.scale.setScalar(lk.s);
      m.castShadow = true;
      tuftGroup.add(m);
    }
    headGroup.add(tuftGroup);

    // Glossy Dark Oval Eyes + Dual Catchlights
    const eyeGeo = trackGeo(new THREE.SphereGeometry(0.042, 14, 12));
    const catchBigGeo = trackGeo(new THREE.SphereGeometry(0.015, 8, 8));
    const catchSmallGeo = trackGeo(new THREE.SphereGeometry(0.008, 6, 6));
    for (const side of [-1, 1] as const) {
      const eyeHolder = new THREE.Group();
      eyeHolder.position.set(side * 0.095, 0.195, -0.178);
      const eye = new THREE.Mesh(eyeGeo, darkMat);
      eye.scale.set(0.84, 1.18, 0.75);
      const c1 = new THREE.Mesh(catchBigGeo, whiteMat);
      c1.position.set(-0.01, 0.018, -0.028);
      const c2 = new THREE.Mesh(catchSmallGeo, whiteMat);
      c2.position.set(0.012, -0.014, -0.028);
      eyeHolder.add(eye, c1, c2);
      headGroup.add(eyeHolder);
      eyeMeshes.push(eyeHolder);
    }

    // Form-Fitting Sculpted Cloth Ranger Bandana (conforms snugly to cranium with subtle fabric folds)
    const buildFittedHeadbandGeo = (): THREE.BufferGeometry => {
      const segU = 44; // around the head
      const segV = 6; // bottom hem -> folded cloth body -> top hem
      const cx = 0;
      const cy = 0.175;
      const cz = 0.01;
      const rx = 0.205 * 1.16;
      const ry = 0.205 * 0.94;
      const rz = 0.205 * 0.98;
      const knotTheta = 1.28; // back-left (+X, slightly +Z)

      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let iv = 0; iv <= segV; iv++) {
        const vNorm = iv / segV; // 0 = bottom edge, 1 = top edge
        const t = vNorm * 2 - 1; // -1..1
        // Smooth tucked cloth hem profile: zero gap at edges, soft fabric thickness in middle
        const hemLift = Math.pow(Math.max(0, 1 - t * t), 0.65);

        for (let iu = 0; iu <= segU; iu++) {
          const uNorm = iu / segU;
          const theta = uNorm * Math.PI * 2; // 0 = back (+Z), PI = forehead (-Z)

          // Distance to knot for subtle cloth pinching/gathering
          let dKnot = Math.abs(theta - knotTheta);
          if (dKnot > Math.PI) dKnot = Math.PI * 2 - dKnot;
          const knotGather = Math.exp(-dKnot * dKnot * 4.5);

          // Band sits cleanly above the eyes in front, sloping gently down toward the back knot
          const phiCenter = 0.39 - 0.11 * Math.cos(theta) - 0.025 * knotGather;
          const halfHeight = (0.122 - 0.016 * Math.cos(theta)) * (1 - 0.28 * knotGather);
          // Subtle organic cloth wave along the brow/sides
          const edgeWave = 0.009 * Math.sin(theta * 3 + 0.6) + 0.005 * Math.cos(theta * 5 - 0.4);
          const phi = phiCenter + t * halfHeight + edgeWave;

          // Subtle diagonal fabric fold creases (stronger near the gathered knot)
          const foldRipple =
            (0.0022 * Math.sin(theta * 6 + t * 2.4) +
              0.0014 * Math.cos(theta * 11 - t * 3.0)) *
            (0.75 + 0.95 * knotGather) *
            hemLift;

          // Tightly hug the cranium: 0.0025 at tucked hem edges, ~0.0095 in the cloth body
          const radialOffset = 0.0025 + 0.0072 * hemLift + foldRipple;

          const cosPhi = Math.cos(phi);
          const sinPhi = Math.sin(phi);
          const sinT = Math.sin(theta);
          const cosT = Math.cos(theta);

          // Outward unit-ish surface normal scaling for ellipsoid
          const bx = rx * cosPhi * sinT;
          const by = ry * sinPhi;
          const bz = rz * cosPhi * cosT;
          const nx = bx / (rx * rx);
          const ny = by / (ry * ry);
          const nz = bz / (rz * rz);
          const nLen = Math.hypot(nx, ny, nz) || 1;

          positions.push(
            cx + bx + (nx / nLen) * radialOffset,
            cy + by + (ny / nLen) * radialOffset,
            cz + bz + (nz / nLen) * radialOffset,
          );
          uvs.push(uNorm, vNorm);
        }
      }

      const stride = segU + 1;
      for (let iv = 0; iv < segV; iv++) {
        for (let iu = 0; iu < segU; iu++) {
          const a = iv * stride + iu;
          const b = a + 1;
          const c = (iv + 1) * stride + iu;
          const d = c + 1;
          indices.push(a, b, d, a, d, c);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    const bandMesh = new THREE.Mesh(trackGeo(buildFittedHeadbandGeo()), headbandMat);
    bandMesh.castShadow = true;
    headbandGroup.add(bandMesh);

    // Subtle folded center seam crease on the bandana for tactile cloth depth
    const seamGeo = trackGeo(new THREE.TorusGeometry(0.016, 0.006, 6, 12));
    const knotMain = new THREE.Mesh(seamGeo, headbandMat);
    knotMain.position.set(0.214, 0.232, 0.062);
    knotMain.rotation.set(0.35, 1.15, 0.25);
    knotMain.scale.set(1.25, 0.88, 1.1);
    const knotWrap = new THREE.Mesh(seamGeo, headbandMat);
    knotWrap.position.set(0.217, 0.236, 0.066);
    knotWrap.rotation.set(-0.4, 1.35, 0.9);
    knotWrap.scale.set(1.05, 0.85, 1.0);
    headbandGroup.add(knotMain, knotWrap);

    // Flat tapered cloth ribbon tails fluttering neatly behind the knot
    const ribbonTailGeo = trackGeo(new THREE.ConeGeometry(0.024, 0.095, 6));
    const rib1 = new THREE.Mesh(ribbonTailGeo, headbandMat);
    rib1.position.set(0.248, 0.214, 0.088);
    rib1.rotation.set(0.45, -0.35, -1.28);
    rib1.scale.set(1.05, 1.0, 0.26);
    const rib2 = new THREE.Mesh(ribbonTailGeo, headbandMat);
    rib2.position.set(0.242, 0.184, 0.096);
    rib2.rotation.set(0.55, -0.38, -1.62);
    rib2.scale.set(0.92, 0.92, 0.24);
    headbandGroup.add(rib1, rib2);

    // Tucked Two-Tone Explorer Feather nestled neatly into the cloth fold
    const featherGroup = new THREE.Group();
    featherGroup.position.set(0.205, 0.256, 0.045);
    featherGroup.rotation.set(-0.18, -0.25, -0.68);
    const fBaseGeo = trackGeo(new THREE.ConeGeometry(0.022, 0.098, 8));
    const fBase = new THREE.Mesh(fBaseGeo, furAccentMat);
    fBase.rotation.x = Math.PI;
    fBase.position.y = 0.048;
    fBase.scale.set(1, 1, 0.26);
    const fTipGeo = trackGeo(new THREE.ConeGeometry(0.022, 0.085, 8));
    const fTip = new THREE.Mesh(fTipGeo, featherTipMat);
    fTip.position.y = 0.136;
    fTip.scale.set(1, 1, 0.26);
    featherGroup.add(fBase, fTip);
    headbandGroup.add(featherGroup);

    // Oversized Pointed Fox Ears with Cream Inner Fluff & Dark Tips
    earsGroup.position.set(0, 0.29, 0.02);
    const earOuterGeo = trackGeo(new THREE.ConeGeometry(0.095, 0.23, 12));
    const earInnerGeo = trackGeo(new THREE.ConeGeometry(0.058, 0.15, 10));
    const earTipGeo = trackGeo(new THREE.ConeGeometry(0.036, 0.075, 10));
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.175, 0.065, 0);
      ear.rotation.z = -side * 0.52;
      ear.rotation.x = 0.08;

      const outer = new THREE.Mesh(earOuterGeo, furMainMat);
      outer.scale.set(1, 1, 0.58);
      outer.castShadow = true;

      const tip = new THREE.Mesh(earTipGeo, darkLeatherMat);
      tip.scale.set(1, 1, 0.6);
      tip.position.y = 0.078;

      const inner = new THREE.Mesh(earInnerGeo, furAccentMat);
      inner.scale.set(1, 1, 0.4);
      inner.position.set(0, -0.018, -0.032);

      ear.add(outer, tip, inner);
      earsGroup.add(ear);
    }

    // Giant Plush Teardrop Fox Tail (Smooth 2-part LatheGeometry: Orange Base + Scalloped White Tip!)
    tailGroup.position.set(0, 0.155, 0.175);
    const tailAnchor = new THREE.Group();
    tailAnchor.rotation.set(0.76, 0.16, 0.12);

    const orangeTailPts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.055, 0.04),
      new THREE.Vector2(0.115, 0.12),
      new THREE.Vector2(0.145, 0.21),
      new THREE.Vector2(0.138, 0.28),
      new THREE.Vector2(0.001, 0.285),
    ];
    const whiteTipPts = [
      new THREE.Vector2(0.001, 0.255),
      new THREE.Vector2(0.141, 0.275),
      new THREE.Vector2(0.122, 0.34),
      new THREE.Vector2(0.075, 0.405),
      new THREE.Vector2(0.024, 0.455),
      new THREE.Vector2(0.001, 0.475),
    ];
    const tailOrangeGeo = trackGeo(new THREE.LatheGeometry(orangeTailPts, 18));
    const tailWhiteGeo = trackGeo(new THREE.LatheGeometry(whiteTipPts, 18));
    const tailOrange = new THREE.Mesh(tailOrangeGeo, furMainMat);
    tailOrange.castShadow = true;
    const tailWhite = new THREE.Mesh(tailWhiteGeo, furAccentMat);
    tailWhite.castShadow = true;
    tailAnchor.add(tailOrange, tailWhite);
    tailGroup.add(tailAnchor);

  // ===========================================================================
  // SPECIES 2: TABBY CAT ROGUE (Leather Jerkin + Under-Tunic, Pauldrons, Compass, Striped Tail)
  // ===========================================================================
  } else if (appearance.species === 'cat') {
    buildAdventurerLegs(0.084, 0.145, 0.96);

    // Green Under-Tunic Collar & Lower Skirt Split
    const underTunicGeo = trackGeo(new THREE.CylinderGeometry(0.142, 0.188, 0.24, 18));
    const underTunic = new THREE.Mesh(underTunicGeo, shirtMat);
    underTunic.position.set(0, 0.21, 0);
    underTunic.castShadow = true;
    bodyGroup.add(underTunic);

    // Sculpted Open-Front Leather Adventurer Jerkin / Vest over Green Under-Tunic
    const jerkinPts = [
      new THREE.Vector2(0.001, 0.108),
      new THREE.Vector2(0.194, 0.114),
      new THREE.Vector2(0.178, 0.178),
      new THREE.Vector2(0.174, 0.262),
      new THREE.Vector2(0.152, 0.326),
      new THREE.Vector2(0.001, 0.328),
    ];
    const jerkinGeo = trackGeo(new THREE.LatheGeometry(jerkinPts, 18));
    const jerkin = new THREE.Mesh(jerkinGeo, vestMat);
    jerkin.castShadow = true;
    jerkin.receiveShadow = true;
    bodyGroup.add(jerkin);

    // Prominent Green Under-Tunic Center Front Panel & Split Hem Peek (clearly distinguishes from Fox!)
    const centerTunicGeo = trackGeo(new RoundedBoxGeometry(0.068, 0.225, 0.036, 1, 0.01));
    const centerTunic = new THREE.Mesh(centerTunicGeo, shirtMat);
    centerTunic.position.set(0, 0.205, -0.17);
    bodyGroup.add(centerTunic);

    // Cream chest fluff peeking at top of green collar
    const chestFluffGeo = trackGeo(new THREE.SphereGeometry(0.066, 12, 10));
    const chestFluff = new THREE.Mesh(chestFluffGeo, furAccentMat);
    chestFluff.scale.set(1.05, 0.72, 0.55);
    chestFluff.position.set(0, 0.318, -0.14);
    bodyGroup.add(chestFluff);

    // Visible Cream/Tan Leather Cross-Stitching down both left & right seams of the leather vest!
    const stitchMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isTwin ? 0xd8fff9 : 0xe8cfa8,
        roughness: 0.65,
      })
    );
    const stitchGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.007, 0.012));
    for (const side of [-1, 1] as const) {
      for (let k = 0; k < 5; k++) {
        const sy = 0.292 - k * 0.036;
        const st1 = new THREE.Mesh(stitchGeo, stitchMat);
        st1.position.set(side * 0.072, sy, -0.168);
        st1.rotation.y = -side * 0.38;
        st1.rotation.z = 0.45;
        const st2 = new THREE.Mesh(stitchGeo, stitchMat);
        st2.position.set(side * 0.072, sy, -0.168);
        st2.rotation.y = -side * 0.38;
        st2.rotation.z = -0.45;
        bodyGroup.add(st1, st2);
      }
    }

    // Bigger Smooth Sculpted Layered Leather Shoulder Pauldrons (blending smoothly over the shoulder joint!)
    const pauldronDomeGeo = trackGeo(new THREE.SphereGeometry(0.088, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62));
    const pauldronRimGeo = trackGeo(new THREE.TorusGeometry(0.08, 0.011, 8, 18));
    pauldronRimGeo.rotateX(Math.PI / 2);
    const rivetGeo = trackGeo(new THREE.SphereGeometry(0.009, 6, 6));
    for (const side of [-1, 1] as const) {
      const pGrp = new THREE.Group();
      pGrp.position.set(side * 0.168, 0.296, -0.008);
      pGrp.rotation.z = -side * 0.44;
      pGrp.scale.set(1.05, 0.78, 1.12);

      const dome = new THREE.Mesh(pauldronDomeGeo, vestTrimMat);
      dome.castShadow = true;
      pGrp.add(dome);

      const rim = new THREE.Mesh(pauldronRimGeo, darkLeatherMat);
      rim.position.y = 0.012;
      pGrp.add(rim);

      for (const ang of [-0.55, 0, 0.55]) {
        const riv = new THREE.Mesh(rivetGeo, goldMat);
        riv.position.set(Math.sin(ang) * 0.068, 0.044, -Math.cos(ang) * 0.068);
        pGrp.add(riv);
      }
      bodyGroup.add(pGrp);
    }

    // Twin Horizontal Leather Chest Clasp Straps across the green under-tunic split
    const chestStrapGeo = trackGeo(new RoundedBoxGeometry(0.118, 0.02, 0.022, 1, 0.006));
    const miniBuckleGeo = trackGeo(new RoundedBoxGeometry(0.03, 0.026, 0.026, 1, 0.005));
    for (const sy of [0.272, 0.222]) {
      const cs = new THREE.Mesh(chestStrapGeo, darkLeatherMat);
      cs.position.set(0, sy, -0.184);
      const mb = new THREE.Mesh(miniBuckleGeo, goldMat);
      mb.position.set(0, sy, -0.188);
      bodyGroup.add(cs, mb);
    }

    // Cat's Unique Double-Layered Studded Utility Belt (completely distinct from Fox's belt & satchel!)
    const catBeltMainGeo = trackGeo(new THREE.CylinderGeometry(0.186, 0.194, 0.046, 20));
    const catBeltMain = new THREE.Mesh(catBeltMainGeo, darkLeatherMat);
    catBeltMain.position.set(0, 0.158, 0);
    catBeltMain.castShadow = true;
    bodyGroup.add(catBeltMain);

    const catBeltTrimGeo = trackGeo(new THREE.TorusGeometry(0.192, 0.008, 6, 24));
    catBeltTrimGeo.rotateX(Math.PI / 2);
    const topTrim = new THREE.Mesh(catBeltTrimGeo, leatherMat);
    topTrim.position.y = 0.178;
    const botTrim = new THREE.Mesh(catBeltTrimGeo, leatherMat);
    botTrim.position.y = 0.138;
    bodyGroup.add(topTrim, botTrim);

    // Gold-Rimmed Oval Rogue Belt Buckle + Brass Belt Studs
    const ovalRimGeo = trackGeo(new THREE.TorusGeometry(0.032, 0.009, 8, 18));
    const ovalRim = new THREE.Mesh(ovalRimGeo, goldMat);
    ovalRim.scale.set(1.22, 0.88, 1);
    ovalRim.position.set(0, 0.158, -0.195);
    const ovalGemGeo = trackGeo(new THREE.SphereGeometry(0.02, 10, 8));
    const ovalGem = new THREE.Mesh(ovalGemGeo, shirtMat);
    ovalGem.scale.set(1.15, 0.8, 0.45);
    ovalGem.position.set(0, 0.158, -0.194);
    bodyGroup.add(ovalRim, ovalGem);

    for (const studAng of [-0.55, 0.55, -1.15, 1.15, 2.5, -2.5]) {
      const st = new THREE.Mesh(rivetGeo, goldMat);
      st.position.set(Math.sin(studAng) * 0.196, 0.158, -Math.cos(studAng) * 0.196);
      bodyGroup.add(st);
    }

    // Opposite-Angle Stitched Bandolier Chest Strap
    const bandolierCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.115, 0.32, -0.075),
        new THREE.Vector3(0.015, 0.252, -0.194),
        new THREE.Vector3(-0.145, 0.165, -0.085),
        new THREE.Vector3(-0.178, 0.15, 0.045),
        new THREE.Vector3(-0.01, 0.25, 0.19),
        new THREE.Vector3(0.115, 0.32, 0.065),
      ],
      true
    );
    const bandolierGeo = trackGeo(new THREE.TubeGeometry(bandolierCurve, 24, 0.017, 6, true));
    const bandolier = new THREE.Mesh(bandolierGeo, leatherMat);
    bandolier.castShadow = true;
    bodyGroup.add(bandolier);

    // Twin Compact Hip Utility Pouches (left & right)
    const hipPouchGeo = trackGeo(new RoundedBoxGeometry(0.056, 0.078, 0.082, 2, 0.018));
    const hipFlapGeo = trackGeo(new RoundedBoxGeometry(0.062, 0.036, 0.086, 2, 0.014));
    for (const side of [-1, 1] as const) {
      const pg = new THREE.Group();
      pg.position.set(side * 0.205, 0.148, -0.01);
      pg.rotation.z = -side * 0.12;
      const pb = new THREE.Mesh(hipPouchGeo, leatherMat);
      pb.castShadow = true;
      const pf = new THREE.Mesh(hipFlapGeo, darkLeatherMat);
      pf.position.y = 0.022;
      const pStud = new THREE.Mesh(rivetGeo, goldMat);
      pStud.position.set(side * 0.032, 0.008, 0);
      pg.add(pb, pf, pStud);
      bodyGroup.add(pg);
    }

    // Little Corked Glass Adventure Potion Bottle tucked on right hip (-X, distinct from Fox!)
    const potionGlassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38d9a9,
        emissive: 0x12b886,
        emissiveIntensity: 0.3,
        roughness: 0.18,
      })
    );
    const bottleGeo = trackGeo(new THREE.SphereGeometry(0.028, 10, 10));
    const bottle = new THREE.Mesh(bottleGeo, potionGlassMat);
    bottle.scale.set(0.95, 1.18, 0.95);
    bottle.position.set(-0.175, 0.195, -0.075);
    const corkGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.01, 0.022, 8));
    const cork = new THREE.Mesh(corkGeo, stitchMat);
    cork.position.set(-0.175, 0.23, -0.075);
    bodyGroup.add(bottle, cork);

    // Prominent Gleaming Brass Explorer Compass hanging at front-right hip (-X, opposite of Fox's pouch!)
    const compGroup = new THREE.Group();
    compGroup.position.set(-0.105, 0.126, -0.192);
    compGroup.rotation.y = 0.38;
    const compRimGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.016, 18));
    compRimGeo.rotateX(Math.PI / 2);
    const compRim = new THREE.Mesh(compRimGeo, goldMat);
    const compFaceGeo = trackGeo(new THREE.CircleGeometry(0.031, 18));
    const compFace = new THREE.Mesh(compFaceGeo, whiteMat);
    compFace.position.z = -0.009;
    compFace.rotation.y = Math.PI;
    const compNeedleGeo = trackGeo(new THREE.BoxGeometry(0.007, 0.038, 0.004));
    const compNeedle = new THREE.Mesh(compNeedleGeo, featherTipMat);
    compNeedle.position.z = -0.011;
    compNeedle.rotation.z = 0.45;
    compGroup.add(compRim, compFace, compNeedle);
    bodyGroup.add(compGroup);

    buildAdventurerArms({
      shoulderX: 0.182,
      shoulderY: 0.295,
      sleeveMat: shirtMat,
      hasBracer: true,
      pawMat: furAccentMat,
      pinkPads: true,
    });

    // Plump Round Sculpted Tabby Cat Head
    headGroup.position.set(0, 0.345, 0);

    const headSphereGeo = trackGeo(new THREE.SphereGeometry(0.205, 24, 20));
    const headMesh = new THREE.Mesh(headSphereGeo, furMainMat);
    headMesh.scale.set(1.16, 0.96, 0.98);
    headMesh.position.set(0, 0.178, 0.005);
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    // Soft Cream Lower Cheek & Chin Ruff + Cheek FluffCones
    const chinMaskGeo = trackGeo(new THREE.SphereGeometry(0.175, 20, 16));
    const chinMask = new THREE.Mesh(chinMaskGeo, furAccentMat);
    chinMask.scale.set(1.18, 0.56, 0.94);
    chinMask.position.set(0, 0.106, -0.025);
    headGroup.add(chinMask);

    const cheekTuftGeo = trackGeo(new THREE.ConeGeometry(0.068, 0.115, 10));
    for (const side of [-1, 1] as const) {
      const ct = new THREE.Mesh(cheekTuftGeo, furMainMat);
      ct.position.set(side * 0.222, 0.132, -0.01);
      ct.rotation.z = -side * (Math.PI / 2 + 0.15);
      ct.scale.set(0.68, 1, 1.05);
      headGroup.add(ct);
    }

    // Smooth Painted-On Tabby Forehead "M", Crown & Cheek Markings (conforms to head curvature with subtle bevel)
    const buildCatFurStripe = (
      pts: readonly [number, number][],
      maxHalfWidth: number,
      peakLift = 0.0036,
    ): THREE.BufferGeometry => {
      const cx = 0;
      const cy = 0.178;
      const cz = 0.005;
      const rx = 0.205 * 1.16;
      const ry = 0.205 * 0.96;
      const rz = 0.205 * 0.98;

      const curvePts = pts.map(([theta, phi]) => new THREE.Vector2(theta, phi));
      const curve = new THREE.SplineCurve(curvePts);
      const segS = 14;
      const segT = 4;

      const evalEllipsoid = (theta: number, phi: number) => {
        const cosPhi = Math.cos(phi);
        const sinPhi = Math.sin(phi);
        const bx = rx * cosPhi * Math.sin(theta);
        const by = ry * sinPhi;
        const bz = rz * cosPhi * Math.cos(theta);
        const n = new THREE.Vector3(bx / (rx * rx), by / (ry * ry), bz / (rz * rz)).normalize();
        return { p: new THREE.Vector3(bx, by, bz), n };
      };

      const projectToEllipsoid = (v: THREE.Vector3) => {
        const k = Math.hypot(v.x / rx, v.y / ry, v.z / rz) || 1;
        const p = v.clone().divideScalar(k);
        const n = new THREE.Vector3(p.x / (rx * rx), p.y / (ry * ry), p.z / (rz * rz)).normalize();
        return { p, n };
      };

      const positions: number[] = [];
      const indices: number[] = [];

      for (let is = 0; is <= segS; is++) {
        const s = is / segS;
        const uv = curve.getPoint(s);
        const uvPrev = curve.getPoint(Math.max(0, s - 0.02));
        const uvNext = curve.getPoint(Math.min(1, s + 0.02));

        const { p: pMid, n: nMid } = evalEllipsoid(uv.x, uv.y);
        const { p: pPrev } = evalEllipsoid(uvPrev.x, uvPrev.y);
        const { p: pNext } = evalEllipsoid(uvNext.x, uvNext.y);

        const tangent = pNext.sub(pPrev).normalize();
        const binormal = new THREE.Vector3().crossVectors(nMid, tangent).normalize();

        // Smooth tapered brush stroke ends
        const endTaper = Math.sin(s * Math.PI);
        const widthFactor = 0.28 + 0.72 * Math.pow(endTaper, 0.55);
        const halfW = maxHalfWidth * widthFactor;

        for (let it = 0; it <= segT; it++) {
          const t = (it / segT) * 2 - 1; // -1..1
          const rawPos = pMid.clone().addScaledVector(binormal, t * halfW);
          const { p: surfP, n: surfN } = projectToEllipsoid(rawPos);
          // Subtle plush bevel: hugs fur tightly at edges, gentle 3.6mm peak in center
          const edgeSoft = Math.max(0, 1 - t * t);
          const lift = 0.0009 + peakLift * edgeSoft * (0.45 + 0.55 * endTaper);
          positions.push(
            cx + surfP.x + surfN.x * lift,
            cy + surfP.y + surfN.y * lift,
            cz + surfP.z + surfN.z * lift,
          );
        }
      }

      const stride = segT + 1;
      for (let is = 0; is < segS; is++) {
        for (let it = 0; it < segT; it++) {
          const a = is * stride + it;
          const b = a + 1;
          const c = (is + 1) * stride + it;
          const d = c + 1;
          indices.push(a, c, d, a, d, b);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    const addCatStripe = (
      pts: readonly [number, number][],
      halfWidth: number,
      peakLift = 0.0034,
    ) => {
      const m = new THREE.Mesh(trackGeo(buildCatFurStripe(pts, halfWidth, peakLift)), furStripeMat);
      m.castShadow = false;
      headGroup.add(m);
    };

    // Crisp, sleek painted forehead "M" (4 gently tapered brush strokes hugging the brow)
    addCatStripe(
      [
        [Math.PI + 0.30, 0.36],
        [Math.PI + 0.25, 0.56],
        [Math.PI + 0.21, 0.76],
      ],
      0.0115,
    );
    addCatStripe(
      [
        [Math.PI + 0.21, 0.76],
        [Math.PI + 0.10, 0.61],
        [Math.PI, 0.45],
      ],
      0.0105,
    );
    addCatStripe(
      [
        [Math.PI, 0.45],
        [Math.PI - 0.10, 0.61],
        [Math.PI - 0.21, 0.76],
      ],
      0.0105,
    );
    addCatStripe(
      [
        [Math.PI - 0.21, 0.76],
        [Math.PI - 0.25, 0.56],
        [Math.PI - 0.30, 0.36],
      ],
      0.0115,
    );

    // 3 Top-Crown Tabby Stripes sweeping smoothly over the top of the head
    addCatStripe(
      [
        [Math.PI, 0.94],
        [Math.PI, 1.18],
        [Math.PI, 1.40],
      ],
      0.014,
    );
    for (const side of [-1, 1] as const) {
      addCatStripe(
        [
          [Math.PI + side * 0.42, 0.92],
          [Math.PI + side * 0.38, 1.14],
          [Math.PI + side * 0.32, 1.34],
        ],
        0.012,
      );
      // 2 sleek side cheek tabby markings per cheek
      addCatStripe(
        [
          [Math.PI + side * 1.05, -0.02],
          [Math.PI + side * 1.24, -0.05],
          [Math.PI + side * 1.42, -0.08],
        ],
        0.0095,
        0.0028,
      );
      addCatStripe(
        [
          [Math.PI + side * 1.06, -0.18],
          [Math.PI + side * 1.25, -0.21],
          [Math.PI + side * 1.42, -0.24],
        ],
        0.009,
        0.0028,
      );
    }

    // Plump Cream Muzzle Pads + Pink Triangle Nose + Happy Cat Grin + Fine Light Whiskers
    const muzzlePuffGeo = trackGeo(new THREE.SphereGeometry(0.052, 14, 12));
    for (const side of [-1, 1] as const) {
      const mp = new THREE.Mesh(muzzlePuffGeo, furAccentMat);
      mp.scale.set(1.08, 0.84, 0.88);
      mp.position.set(side * 0.044, 0.125, -0.175);
      headGroup.add(mp);
    }

    const noseGeo = trackGeo(new THREE.ConeGeometry(0.026, 0.028, 4));
    noseGeo.rotateX(Math.PI / 2);
    noseGeo.rotateZ(Math.PI / 4);
    const nose = new THREE.Mesh(noseGeo, pinkMat);
    nose.scale.set(1.15, 0.85, 0.8);
    nose.position.set(0, 0.148, -0.222);
    headGroup.add(nose);

    buildHappyMouth(headGroup, 0.088, -0.186, 0.96, true);

    // Fine white whiskers
    const whiskerGeo = trackGeo(new THREE.CylinderGeometry(0.0035, 0.002, 0.125, 5));
    whiskerGeo.rotateZ(Math.PI / 2);
    for (const side of [-1, 1] as const) {
      for (const [wy, wzRot] of [
        [0.134, 0.1],
        [0.114, -0.08],
      ] as const) {
        const w = new THREE.Mesh(whiskerGeo, whiteMat);
        w.position.set(side * 0.165, wy, -0.155);
        w.rotation.z = side * wzRot;
        w.rotation.y = -side * 0.25;
        headGroup.add(w);
      }
    }

    // Big Golden-Amber Puss-in-Boots Eyes (Eyeliner + Golden Iris + Large Dark Pupil + Catchlights!)
    const rimEyeGeo = trackGeo(new THREE.SphereGeometry(0.056, 16, 14));
    const irisGeo = trackGeo(new THREE.SphereGeometry(0.051, 16, 14));
    const pupilGeo = trackGeo(new THREE.SphereGeometry(0.039, 14, 12));
    const catchBigGeo = trackGeo(new THREE.SphereGeometry(0.017, 8, 8));
    const catchSmallGeo = trackGeo(new THREE.SphereGeometry(0.008, 6, 6));

    for (const side of [-1, 1] as const) {
      const eyeHolder = new THREE.Group();
      eyeHolder.position.set(side * 0.095, 0.188, -0.166);

      const liner = new THREE.Mesh(rimEyeGeo, darkMat);
      liner.scale.set(1.04, 1.08, 0.55);

      const iris = new THREE.Mesh(irisGeo, amberIrisMat);
      iris.scale.set(1.0, 1.02, 0.58);
      iris.position.z = -0.005;

      const pupil = new THREE.Mesh(pupilGeo, darkMat);
      pupil.scale.set(0.92, 0.98, 0.62);
      pupil.position.z = -0.015;

      const c1 = new THREE.Mesh(catchBigGeo, whiteMat);
      c1.position.set(-0.015, 0.019, -0.038);
      const c2 = new THREE.Mesh(catchSmallGeo, whiteMat);
      c2.position.set(0.016, -0.016, -0.038);

      eyeHolder.add(liner, iris, pupil, c1, c2);
      headGroup.add(eyeHolder);
      eyeMeshes.push(eyeHolder);
    }

    // Small Double-Folded Leather Explorer Hat (both sides turned up & pinned + sweeping top feather!)
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.342, -0.008);
    hatGroup.rotation.set(-0.08, 0, 0.05);

    // Compact tapered leather crown with soft pinched top
    const crownPts = [
      new THREE.Vector2(0.095, 0.0),
      new THREE.Vector2(0.098, 0.025),
      new THREE.Vector2(0.091, 0.068),
      new THREE.Vector2(0.078, 0.104),
      new THREE.Vector2(0.048, 0.114),
      new THREE.Vector2(0.001, 0.106),
    ];
    const crownGeo = trackGeo(new THREE.LatheGeometry(crownPts, 24));
    const crownMesh = new THREE.Mesh(crownGeo, leatherMat);
    crownMesh.scale.set(0.96, 1, 1.08);
    crownMesh.castShadow = true;
    hatGroup.add(crownMesh);

    // Sculpted solid double-folded brim: front & back dip slightly, BOTH left & right sides fold up & inward!
    const buildFoldedLeatherBrimGeo = (): THREE.BufferGeometry => {
      const segU = 44;
      const segR = 6;
      const halfThick = 0.007;

      const evalBrimPoint = (theta: number, rNorm: number, sideSign: number): THREE.Vector3 => {
        const sinT = Math.sin(theta); // ±1 at left/right sides (±X)
        const cosT = Math.cos(theta); // -1 at front (-Z), +1 at back (+Z)
        const sideWeight = Math.pow(Math.abs(sinT), 1.65); // strong fold on both sides
        const frontBackWeight = Math.pow(Math.abs(cosT), 2.0);

        const rIn = 0.088;
        const rOut = 0.168 + 0.022 * frontBackWeight;
        const baseR = rIn + (rOut - rIn) * rNorm;

        // Progressive upward + inward curl on both left and right sides
        const curlT = Math.pow(rNorm, 1.45) * sideWeight;
        const radialPullIn = 0.048 * curlT;
        const r = Math.max(rIn * 0.92, baseR - radialPullIn);

        const foldLiftY = 0.082 * curlT;
        const frontBackDipY = -0.016 * Math.pow(rNorm, 1.3) * frontBackWeight;
        const y = 0.012 + foldLiftY + frontBackDipY;

        // Approximate surface normal for clean solid thickness
        const x = r * sinT;
        const z = r * cosT;
        const nx = -sinT * curlT * 0.72;
        const ny = 1.0 - curlT * 0.45;
        const nz = cosT * frontBackWeight * 0.18;
        const nLen = Math.hypot(nx, ny, nz) || 1;

        return new THREE.Vector3(
          x + (nx / nLen) * halfThick * sideSign,
          y + (ny / nLen) * halfThick * sideSign,
          z + (nz / nLen) * halfThick * sideSign,
        );
      };

      const positions: number[] = [];
      const indices: number[] = [];
      const stride = segU + 1;

      // Top face (sideSign = +1)
      for (let ir = 0; ir <= segR; ir++) {
        const rNorm = ir / segR;
        for (let iu = 0; iu <= segU; iu++) {
          const theta = (iu / segU) * Math.PI * 2;
          const p = evalBrimPoint(theta, rNorm, 1);
          positions.push(p.x, p.y, p.z);
        }
      }
      // Bottom face (sideSign = -1)
      const botOffset = (segR + 1) * stride;
      for (let ir = 0; ir <= segR; ir++) {
        const rNorm = ir / segR;
        for (let iu = 0; iu <= segU; iu++) {
          const theta = (iu / segU) * Math.PI * 2;
          const p = evalBrimPoint(theta, rNorm, -1);
          positions.push(p.x, p.y, p.z);
        }
      }

      // Top triangles (outward +Y)
      for (let ir = 0; ir < segR; ir++) {
        for (let iu = 0; iu < segU; iu++) {
          const a = ir * stride + iu;
          const b = a + 1;
          const c = (ir + 1) * stride + iu;
          const d = c + 1;
          indices.push(a, c, d, a, d, b);
        }
      }
      // Bottom triangles (outward -Y)
      for (let ir = 0; ir < segR; ir++) {
        for (let iu = 0; iu < segU; iu++) {
          const a = botOffset + ir * stride + iu;
          const b = a + 1;
          const c = botOffset + (ir + 1) * stride + iu;
          const d = c + 1;
          indices.push(a, d, c, a, b, d);
        }
      }
      // Outer rim stitch connecting top edge (ir=segR) to bottom edge
      const topOuterStart = segR * stride;
      const botOuterStart = botOffset + segR * stride;
      for (let iu = 0; iu < segU; iu++) {
        const tA = topOuterStart + iu;
        const tB = tA + 1;
        const bA = botOuterStart + iu;
        const bB = bA + 1;
        indices.push(tA, bA, bB, tA, bB, tB);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    const brimMesh = new THREE.Mesh(trackGeo(buildFoldedLeatherBrimGeo()), darkLeatherMat);
    brimMesh.castShadow = true;
    hatGroup.add(brimMesh);

    // Colored Hatband Ribbon (uses selectable Head Gear swatch) + Mini Brass Front-Left Buckle
    const hatBandGeo = trackGeo(new THREE.CylinderGeometry(0.097, 0.102, 0.025, 24));
    const hatBand = new THREE.Mesh(hatBandGeo, headbandMat);
    hatBand.scale.set(0.96, 1, 1.08);
    hatBand.position.y = 0.026;
    hatGroup.add(hatBand);

    const hatBuckleGeo = trackGeo(new RoundedBoxGeometry(0.026, 0.028, 0.012, 1, 0.004));
    const hatBuckle = new THREE.Mesh(hatBuckleGeo, goldMat);
    hatBuckle.position.set(-0.044, 0.027, -0.101);
    hatBuckle.rotation.y = 0.42;
    hatGroup.add(hatBuckle);

    // Two tiny brass pins holding BOTH folded-up sides neatly to the crown
    const pinStudGeo = trackGeo(new THREE.SphereGeometry(0.011, 8, 8));
    for (const side of [-1, 1] as const) {
      const pin = new THREE.Mesh(pinStudGeo, goldMat);
      pin.position.set(side * 0.122, 0.072, 0.0);
      pin.scale.set(0.55, 1, 1);
      hatGroup.add(pin);
    }

    // Sweeping Explorer Plume Feather arching gracefully over the top of the hat!
    const plumeGroup = new THREE.Group();
    plumeGroup.position.set(0.068, 0.055, -0.022);
    plumeGroup.rotation.set(-0.1, 0.24, -0.22);

    const quillCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.018, 0.068, 0.018),
      new THREE.Vector3(0.012, 0.132, 0.072),
      new THREE.Vector3(-0.014, 0.156, 0.148),
      new THREE.Vector3(-0.036, 0.138, 0.205),
    ]);
    const quillGeo = trackGeo(new THREE.TubeGeometry(quillCurve, 14, 0.0045, 6, false));
    const quillMesh = new THREE.Mesh(quillGeo, stitchMat);
    plumeGroup.add(quillMesh);

    const vaneGeo = trackGeo(new THREE.SphereGeometry(0.034, 10, 8));
    const vaneSpecs = [
      { t: 0.34, sx: 0.38, sy: 1.45, sz: 0.95, mat: headbandMat },
      { t: 0.56, sx: 0.42, sy: 1.65, sz: 1.12, mat: headbandMat },
      { t: 0.78, sx: 0.36, sy: 1.45, sz: 1.0, mat: headbandMat },
      { t: 0.94, sx: 0.28, sy: 1.08, sz: 0.8, mat: furAccentMat },
    ];
    for (const vs of vaneSpecs) {
      const pt = quillCurve.getPoint(vs.t);
      const tan = quillCurve.getTangent(vs.t);
      const vane = new THREE.Mesh(vaneGeo, vs.mat);
      vane.position.copy(pt);
      vane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      vane.scale.set(vs.sx, vs.sy, vs.sz);
      vane.castShadow = true;
      plumeGroup.add(vane);
    }
    hatGroup.add(plumeGroup);

    headbandGroup.add(hatGroup);

    // Perky Wide-Base Pointed Cat Ears with Soft Pink Inner Ears
    earsGroup.position.set(0, 0.295, 0.01);
    const catEarGeo = trackGeo(new THREE.ConeGeometry(0.088, 0.185, 12));
    const catEarInGeo = trackGeo(new THREE.ConeGeometry(0.054, 0.125, 10));
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.155, 0.062, 0);
      ear.rotation.z = -side * 0.38;

      const outer = new THREE.Mesh(catEarGeo, furMainMat);
      outer.scale.set(1, 1, 0.56);
      outer.castShadow = true;

      const inner = new THREE.Mesh(catEarInGeo, pinkMat);
      inner.scale.set(1, 1, 0.38);
      inner.position.set(0, -0.014, -0.03);

      ear.add(outer, inner);
      earsGroup.add(ear);
    }

    // Striped Upward-Curling Cat Tail with Fluffy White Tip
    tailGroup.position.set(0, 0.15, 0.165);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.04, 0.05, 0.11),
      new THREE.Vector3(0.09, 0.17, 0.17),
      new THREE.Vector3(0.11, 0.31, 0.14),
      new THREE.Vector3(0.08, 0.41, 0.19),
    ]);
    const tailTubeGeo = trackGeo(new THREE.TubeGeometry(tailCurve, 20, 0.04, 10, false));
    const tailMesh = new THREE.Mesh(tailTubeGeo, furMainMat);
    tailMesh.castShadow = true;
    tailGroup.add(tailMesh);

    const ringStripeGeo = trackGeo(new THREE.TorusGeometry(0.039, 0.009, 6, 12));
    for (const tPos of [0.28, 0.5, 0.72]) {
      const pt = tailCurve.getPoint(tPos);
      const tan = tailCurve.getTangent(tPos);
      const ring = new THREE.Mesh(ringStripeGeo, furStripeMat);
      ring.position.copy(pt);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
      tailGroup.add(ring);
    }

    const tailTipGeo = trackGeo(new THREE.SphereGeometry(0.046, 12, 10));
    const tailTip = new THREE.Mesh(tailTipGeo, furAccentMat);
    tailTip.scale.set(1, 1.25, 1);
    tailTip.position.set(0.08, 0.425, 0.195);
    tailGroup.add(tailTip);

  // ===========================================================================
  // SPECIES 3: CAPYBARA SAFARI EXPLORER (Safari Boonie Hat, Collared Pocketed Vest, Satchel)
  // ===========================================================================
  } else {
    buildAdventurerLegs(0.096, 0.14, 1.06);

    // Khaki Explorer Under-Shirt + Open-Front Safari Vest (LatheGeometry chubby torso)
    const safariPts = [
      new THREE.Vector2(0.001, 0.095),
      new THREE.Vector2(0.218, 0.105),
      new THREE.Vector2(0.222, 0.18),
      new THREE.Vector2(0.205, 0.265),
      new THREE.Vector2(0.168, 0.33),
      new THREE.Vector2(0.001, 0.334),
    ];
    const vestBodyGeo = trackGeo(new THREE.LatheGeometry(safariPts, 20));
    const vestBody = new THREE.Mesh(vestBodyGeo, vestMat);
    vestBody.castShadow = true;
    vestBody.receiveShadow = true;
    bodyGroup.add(vestBody);

    // Khaki Shirt Center Placket, Buttons & Folded Shirt Collar Flaps
    const placketGeo = trackGeo(new RoundedBoxGeometry(0.068, 0.19, 0.025, 1, 0.008));
    const placket = new THREE.Mesh(placketGeo, shirtMat);
    placket.position.set(0, 0.225, -0.204);
    bodyGroup.add(placket);

    const collarFlapGeo = trackGeo(new RoundedBoxGeometry(0.082, 0.042, 0.028, 1, 0.008));
    for (const side of [-1, 1] as const) {
      const flap = new THREE.Mesh(collarFlapGeo, shirtMat);
      flap.position.set(side * 0.062, 0.326, -0.168);
      flap.rotation.set(0.35, -side * 0.28, -side * 0.38);
      bodyGroup.add(flap);
    }

    // Two 3D Safari Chest Flap Pockets with Brass Buttons!
    const pocketGeo = trackGeo(new RoundedBoxGeometry(0.064, 0.062, 0.026, 1, 0.008));
    const pocketFlapGeo = trackGeo(new RoundedBoxGeometry(0.068, 0.024, 0.03, 1, 0.006));
    const btnGeo = trackGeo(new THREE.SphereGeometry(0.008, 6, 6));
    for (const side of [-1, 1] as const) {
      const px = side * 0.095;
      const pkt = new THREE.Mesh(pocketGeo, vestTrimMat);
      pkt.position.set(px, 0.245, -0.195);
      pkt.rotation.y = -side * 0.36;

      const pFlap = new THREE.Mesh(pocketFlapGeo, vestMat);
      pFlap.position.set(px, 0.268, -0.198);
      pFlap.rotation.y = -side * 0.36;

      const btn = new THREE.Mesh(btnGeo, goldMat);
      btn.position.set(px, 0.262, -0.212);
      bodyGroup.add(pkt, pFlap, btn);
    }

    buildExplorerBeltAndSatchel(0.215, 0.22, 0.158);

    buildAdventurerArms({
      shoulderX: 0.204,
      shoulderY: 0.295,
      sleeveMat: shirtMat,
      hasBracer: false,
      pawMat: darkLeatherMat,
    });

    // Pear-Shaped Chubby Capybara Head (Plump Lower Cheeks + Broad Rounded Snout + Happy Smile!)
    headGroup.position.set(0, 0.34, -0.01);

    // Upper Cranium
    const upperHeadGeo = trackGeo(new THREE.SphereGeometry(0.188, 22, 18));
    const upperHead = new THREE.Mesh(upperHeadGeo, furMainMat);
    upperHead.scale.set(1.12, 0.96, 1.04);
    upperHead.position.set(0, 0.195, 0.01);
    upperHead.castShadow = true;
    headGroup.add(upperHead);

    // Wide Chubby Pear Lower Cheeks
    const cheekLobeGeo = trackGeo(new THREE.SphereGeometry(0.135, 18, 16));
    for (const side of [-1, 1] as const) {
      const lobe = new THREE.Mesh(cheekLobeGeo, furMainMat);
      lobe.scale.set(1.05, 0.85, 0.98);
      lobe.position.set(side * 0.105, 0.125, -0.035);
      lobe.castShadow = true;
      headGroup.add(lobe);
    }

    // Broad Soft Rounded Capybara Muzzle + Lighter Cheek Pads + Taupe Snout Nose Bridge
    const muzzleGeo = trackGeo(new THREE.SphereGeometry(0.138, 20, 16));
    const muzzle = new THREE.Mesh(muzzleGeo, furAccentMat);
    muzzle.scale.set(1.12, 0.84, 1.05);
    muzzle.position.set(0, 0.132, -0.125);
    muzzle.castShadow = true;
    headGroup.add(muzzle);

    // Iconic Grey-Taupe Capybara Nose Pad & Nostrils
    const nosePadGeo = trackGeo(new THREE.SphereGeometry(0.068, 16, 14));
    const nosePad = new THREE.Mesh(nosePadGeo, snoutTaupeMat);
    nosePad.scale.set(1.08, 0.88, 0.72);
    nosePad.position.set(0, 0.172, -0.228);
    headGroup.add(nosePad);

    const nostrilGeo = trackGeo(new THREE.SphereGeometry(0.015, 8, 8));
    for (const side of [-1, 1] as const) {
      const nost = new THREE.Mesh(nostrilGeo, darkMat);
      nost.scale.set(0.95, 1.15, 0.7);
      nost.position.set(side * 0.03, 0.172, -0.272);
      headGroup.add(nost);
    }

    // Philtrum vertical groove + happy open smile with rosy tongue!
    const philtrumGeo = trackGeo(new THREE.CapsuleGeometry(0.005, 0.038, 4, 6));
    const philtrum = new THREE.Mesh(philtrumGeo, snoutTaupeMat);
    philtrum.position.set(0, 0.132, -0.258);
    headGroup.add(philtrum);

    buildHappyMouth(headGroup, 0.088, -0.212, 0.98, false);

    // Warm Glossy Dark-Brown Eyes with Friendly Catchlights
    const eyeGeo = trackGeo(new THREE.SphereGeometry(0.04, 14, 12));
    const catchBigGeo = trackGeo(new THREE.SphereGeometry(0.014, 8, 8));
    const catchSmallGeo = trackGeo(new THREE.SphereGeometry(0.007, 6, 6));
    for (const side of [-1, 1] as const) {
      const eyeHolder = new THREE.Group();
      eyeHolder.position.set(side * 0.118, 0.21, -0.155);
      const eye = new THREE.Mesh(eyeGeo, darkMat);
      eye.scale.set(0.92, 1.06, 0.85);
      const c1 = new THREE.Mesh(catchBigGeo, whiteMat);
      c1.position.set(-0.01, 0.015, -0.03);
      const c2 = new THREE.Mesh(catchSmallGeo, whiteMat);
      c2.position.set(0.011, -0.012, -0.03);
      eyeHolder.add(eye, c1, c2);
      headGroup.add(eyeHolder);
      eyeMeshes.push(eyeHolder);
    }

    // Cute Rounded Capybara Ears peeking right under the Safari Hat brim
    earsGroup.position.set(0, 0.275, 0.035);
    const capEarGeo = trackGeo(new THREE.SphereGeometry(0.048, 12, 10));
    const capEarInGeo = trackGeo(new THREE.SphereGeometry(0.03, 10, 8));
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.175, 0.015, 0);
      ear.rotation.z = -side * 0.35;
      ear.rotation.y = side * 0.25;

      const outer = new THREE.Mesh(capEarGeo, furMainMat);
      outer.scale.set(0.85, 1.08, 0.45);
      outer.castShadow = true;

      const inner = new THREE.Mesh(capEarInGeo, pinkMat);
      inner.scale.set(0.8, 0.95, 0.35);
      inner.position.set(0, -0.004, -0.014);

      ear.add(outer, inner);
      earsGroup.add(ear);
    }

    // Sculpted Explorer Safari Bucket / Boonie Hat (colored by Headband/Hat swatch!)
    const hatHolder = new THREE.Group();
    hatHolder.position.set(0, 0.248, 0.008);
    hatHolder.rotation.x = -0.1; // tilted slightly back to show friendly eyes & brow!

    const hatPts = [
      new THREE.Vector2(0.285, -0.018),
      new THREE.Vector2(0.292, -0.004),
      new THREE.Vector2(0.235, 0.024),
      new THREE.Vector2(0.192, 0.032),
      new THREE.Vector2(0.174, 0.105),
      new THREE.Vector2(0.142, 0.142),
      new THREE.Vector2(0.065, 0.132),
      new THREE.Vector2(0.001, 0.128),
    ];
    const hatGeo = trackGeo(new THREE.LatheGeometry(hatPts, 26));
    const hatMesh = new THREE.Mesh(hatGeo, headbandMat);
    hatMesh.scale.set(1.06, 1.0, 1.08);
    hatMesh.castShadow = true;
    hatHolder.add(hatMesh);

    // Contrasting Leather Hatband + Side Brass Button + Tucked Explorer Feather
    const hatBandGeo = trackGeo(new THREE.CylinderGeometry(0.186, 0.196, 0.03, 24));
    const hatBand = new THREE.Mesh(hatBandGeo, leatherMat);
    hatBand.scale.set(1.06, 1, 1.08);
    hatBand.position.y = 0.044;
    hatHolder.add(hatBand);

    const hatBtnGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12));
    hatBtnGeo.rotateZ(Math.PI / 2);
    const hatBtn = new THREE.Mesh(hatBtnGeo, shirtMat);
    hatBtn.position.set(0.198, 0.046, -0.04);
    hatHolder.add(hatBtn);

    const capFeatherGeo = trackGeo(new THREE.ConeGeometry(0.02, 0.095, 8));
    const capFeather = new THREE.Mesh(capFeatherGeo, shirtMat);
    capFeather.position.set(0.196, 0.088, -0.02);
    capFeather.rotation.set(0.28, 0, -0.32);
    capFeather.scale.set(1, 1, 0.3);
    hatHolder.add(capFeather);

    headbandGroup.add(hatHolder);

    // Cute Stubby Nub Tail
    tailGroup.position.set(0, 0.135, 0.215);
    const nubGeo = trackGeo(new THREE.SphereGeometry(0.048, 10, 10));
    const nub = new THREE.Mesh(nubGeo, furMainMat);
    nub.scale.set(1, 0.9, 1.15);
    tailGroup.add(nub);
  }

  const applyColors = (next: CharacterAppearance) => {
    const c = computeColors(next, isTwin);
    furMainMat.color.copy(c.furMain);
    furAccentMat.color.copy(c.furAccent);
    furStripeMat.color.copy(c.furStripe);
    vestMat.color.copy(c.vest);
    vestTrimMat.color.copy(c.vestTrim);
    headbandMat.color.copy(c.headband);
    headbandGroup.visible = c.hasHeadband;
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
  };

  return {
    root,
    bodyGroup,
    headGroup,
    tailGroup,
    earsGroup,
    headbandGroup,
    leftArmGroup,
    rightArmGroup,
    leftLegGroup,
    rightLegGroup,
    eyeMeshes,
    materials: {
      furMain: furMainMat,
      furAccent: furAccentMat,
      headband: headbandMat,
      vest: vestMat,
    },
    applyColors,
    updateAura,
    dispose,
  };
}

// -----------------------------------------------------------------------------
// Live 3D Character Turntable Preview (for Customize Drawer)
// -----------------------------------------------------------------------------

export class CharacterTurntablePreview {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private turntableGroup: THREE.Group;
  private spinCueGroup: THREE.Group;
  private popGroup: THREE.Group;
  private currentAppearance: CharacterAppearance;
  private rig: AnimalRigResult;

  private pedestalGeos: THREE.BufferGeometry[] = [];
  private pedestalMats: THREE.Material[] = [];
  private pedestalTextures: THREE.Texture[] = [];

  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;

  private clockTime = 0;
  private lastFrameMs = 0;
  private popScale = 1;
  private popVelocity = 0;

  private isDragging = false;
  private pointerDownX = 0;
  private pointerDownTime = 0;
  private lastPointerX = 0;
  private dragYaw = 0;
  private idleSinceDrag = 5;
  private emoteTimer = 0;
  private emoteDuration = 0.85;
  private onTapCallback?: (species: CharacterAppearance['species']) => void;

  private readonly onPointerDown = (e: PointerEvent) => {
    this.isDragging = true;
    this.pointerDownX = e.clientX;
    this.pointerDownTime = performance.now();
    this.lastPointerX = e.clientX;
    this.idleSinceDrag = 0;
    this.renderer.domElement.style.cursor = 'grabbing';
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointerId
    }
  };

  private readonly onPointerMove = (e: PointerEvent) => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    this.dragYaw += dx * 0.014;
    this.idleSinceDrag = 0;
  };

  private readonly onPointerUp = (e: PointerEvent) => {
    if (!this.isDragging) return;
    this.isDragging = false;
    this.renderer.domElement.style.cursor = 'grab';
    try {
      this.renderer.domElement.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if not captured
    }

    const totalMove = Math.abs(e.clientX - this.pointerDownX);
    const heldMs = performance.now() - this.pointerDownTime;
    if (totalMove < 7 && heldMs < 320) {
      this.triggerTapEmote();
    }
  };

  public triggerTapEmote(): void {
    this.emoteDuration = this.currentAppearance.species === 'fox' ? 0.85 : 0.82;
    this.emoteTimer = this.emoteDuration;
    this.popScale = 0.9;
    this.popVelocity = 3.2;
    this.onTapCallback?.(this.currentAppearance.species);
  }

  constructor(
    private container: HTMLElement,
    initial: CharacterAppearance,
    onTap?: (species: CharacterAppearance['species']) => void
  ) {
    this.onTapCallback = onTap;
    this.currentAppearance = { ...initial };

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'grab';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe5f4f8);

    this.camera = new THREE.PerspectiveCamera(31, 1, 0.1, 20);
    this.camera.position.set(0.14, 0.78, 2.22);
    this.camera.lookAt(0, 0.37, 0);

    // Soft sunny forest-glade studio lighting
    const hemi = new THREE.HemisphereLight(0xf8fdff, 0xc8dca8, 1.08);
    this.scene.add(hemi);

    const keySun = new THREE.DirectionalLight(0xfff5dc, 1.92);
    keySun.position.set(2.2, 3.9, 2.9);
    keySun.castShadow = true;
    keySun.shadow.mapSize.set(1024, 1024);
    keySun.shadow.camera.near = 0.5;
    keySun.shadow.camera.far = 12;
    keySun.shadow.camera.left = -1.2;
    keySun.shadow.camera.right = 1.2;
    keySun.shadow.camera.top = 1.2;
    keySun.shadow.camera.bottom = -1.2;
    keySun.shadow.bias = -0.0005;
    this.scene.add(keySun);

    const rimLight = new THREE.DirectionalLight(0xbbeeff, 0.7);
    rimLight.position.set(-2.0, 1.9, -1.6);
    this.scene.add(rimLight);

    // Turntable group (faces character slightly front-3/4 toward user at +Z)
    this.turntableGroup = new THREE.Group();
    this.turntableGroup.rotation.y = Math.PI - 0.22;
    this.scene.add(this.turntableGroup);

    // Weathered Ancient-Ruin Carved Stone Pedestal (seeded procedural cracks, grain, & masonry relief)
    const makeSeededRng = (seed: number) => {
      let s = seed >>> 0;
      return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
    };

    const buildRuinStoneTextures = (
      variant: 'top' | 'base',
    ): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } => {
      const size = 256;
      const colorCanvas = document.createElement('canvas');
      colorCanvas.width = size;
      colorCanvas.height = size;
      const cctx = colorCanvas.getContext('2d')!;

      const bumpCanvas = document.createElement('canvas');
      bumpCanvas.width = size;
      bumpCanvas.height = size;
      const bctx = bumpCanvas.getContext('2d')!;

      const rng = makeSeededRng(variant === 'top' ? 4109 : 8821);

      // Base warm sandstone (top) vs cooler weathered limestone/ashlar stone (base)
      cctx.fillStyle = variant === 'top' ? '#dfd0b0' : '#968f82';
      cctx.fillRect(0, 0, size, size);
      bctx.fillStyle = '#888888';
      bctx.fillRect(0, 0, size, size);

      // Broad tonal weathering patches (sun-bleached & aged mineral zones)
      for (let i = 0; i < 65; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = 14 + rng() * 38;
        const light = rng() > 0.45;
        const alpha = 0.04 + rng() * 0.08;
        cctx.fillStyle =
          variant === 'top'
            ? light
              ? `rgba(248, 238, 212, ${alpha})`
              : `rgba(138, 118, 86, ${alpha})`
            : light
              ? `rgba(196, 189, 174, ${alpha})`
              : `rgba(74, 70, 62, ${alpha})`;
        cctx.beginPath();
        cctx.arc(x, y, r, 0, Math.PI * 2);
        cctx.fill();

        bctx.fillStyle = light
          ? `rgba(165, 165, 165, ${alpha * 1.1})`
          : `rgba(98, 98, 98, ${alpha * 1.1})`;
        bctx.beginPath();
        bctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
        bctx.fill();
      }

      // Fine mineral speckle & pitted stone pores
      for (let i = 0; i < 420; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = 0.8 + rng() * 2.1;
        const dark = rng() > 0.38;
        cctx.fillStyle = dark
          ? `rgba(68, 58, 44, ${0.07 + rng() * 0.14})`
          : `rgba(255, 248, 232, ${0.07 + rng() * 0.11})`;
        cctx.fillRect(x, y, r, r);

        bctx.fillStyle = dark ? 'rgba(55, 55, 55, 0.25)' : 'rgba(185, 185, 185, 0.2)';
        bctx.fillRect(x, y, r, r);
      }

      if (variant === 'top') {
        // Radial carved stone slab joints on the circular top
        const cx = size / 2;
        const cy = size / 2;
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + 0.25 + (rng() - 0.5) * 0.12;
          const x0 = cx + Math.cos(ang) * 18;
          const y0 = cy + Math.sin(ang) * 18;
          const x1 = cx + Math.cos(ang) * (size * 0.52);
          const y1 = cy + Math.sin(ang) * (size * 0.52);
          cctx.strokeStyle = 'rgba(104, 88, 64, 0.28)';
          cctx.lineWidth = 1.6;
          cctx.beginPath();
          cctx.moveTo(x0, y0);
          cctx.lineTo(x1, y1);
          cctx.stroke();

          bctx.strokeStyle = 'rgba(38, 38, 38, 0.65)';
          bctx.lineWidth = 2.0;
          bctx.beginPath();
          bctx.moveTo(x0, y0);
          bctx.lineTo(x1, y1);
          bctx.stroke();
        }
      } else {
        // Staggered ashlar ruin stone blocks on the plinth base
        const rows = 4;
        const rowH = size / rows;
        for (let row = 0; row < rows; row++) {
          const y = row * rowH;
          cctx.strokeStyle = 'rgba(54, 50, 44, 0.48)';
          cctx.lineWidth = 2.2;
          cctx.beginPath();
          cctx.moveTo(0, y);
          cctx.lineTo(size, y);
          cctx.stroke();

          bctx.strokeStyle = 'rgba(30, 30, 30, 0.8)';
          bctx.lineWidth = 2.6;
          bctx.beginPath();
          bctx.moveTo(0, y);
          bctx.lineTo(size, y);
          bctx.stroke();

          const cols = 5;
          const offset = (row % 2) * (size / cols) * 0.5;
          for (let col = 0; col < cols; col++) {
            const x = (col * (size / cols) + offset) % size;
            // Subtle per-block tonal shift
            const tint = (rng() - 0.5) * 24;
            cctx.fillStyle =
              tint > 0
                ? `rgba(220, 212, 196, ${Math.abs(tint) / 220})`
                : `rgba(58, 54, 48, ${Math.abs(tint) / 200})`;
            cctx.fillRect(x + 2, y + 2, size / cols - 4, rowH - 4);

            cctx.strokeStyle = 'rgba(52, 48, 42, 0.45)';
            cctx.lineWidth = 2;
            cctx.beginPath();
            cctx.moveTo(x, y);
            cctx.lineTo(x, y + rowH);
            cctx.stroke();

            bctx.strokeStyle = 'rgba(32, 32, 32, 0.78)';
            bctx.lineWidth = 2.4;
            bctx.beginPath();
            bctx.moveTo(x, y);
            bctx.lineTo(x, y + rowH);
            bctx.stroke();
          }
        }
      }

      // Organic branching weathered hairline cracks
      const crackCount = variant === 'top' ? 7 : 6;
      for (let c = 0; c < crackCount; c++) {
        let px = rng() * size;
        let py = rng() * size;
        let ang = rng() * Math.PI * 2;
        const steps = 6 + Math.floor(rng() * 6);
        cctx.strokeStyle =
          variant === 'top' ? 'rgba(82, 68, 48, 0.42)' : 'rgba(42, 38, 34, 0.52)';
        cctx.lineWidth = 1.15;
        bctx.strokeStyle = 'rgba(24, 24, 24, 0.82)';
        bctx.lineWidth = 1.6;
        cctx.beginPath();
        bctx.beginPath();
        cctx.moveTo(px, py);
        bctx.moveTo(px, py);
        for (let s = 0; s < steps; s++) {
          ang += (rng() - 0.5) * 0.85;
          px += Math.cos(ang) * (7 + rng() * 9);
          py += Math.sin(ang) * (7 + rng() * 9);
          cctx.lineTo(px, py);
          bctx.lineTo(px, py);
        }
        cctx.stroke();
        bctx.stroke();
      }

      const map = new THREE.CanvasTexture(colorCanvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;
      if (variant === 'base') map.repeat.set(3, 1);

      const bump = new THREE.CanvasTexture(bumpCanvas);
      bump.wrapS = THREE.RepeatWrapping;
      bump.wrapT = THREE.RepeatWrapping;
      if (variant === 'base') bump.repeat.set(3, 1);

      this.pedestalTextures.push(map, bump);
      return { map, bump };
    };

    const topStoneTex = buildRuinStoneTextures('top');
    const baseStoneTex = buildRuinStoneTextures('base');

    // Chiseled beveled sandstone top slab (organic subtle rim chipping)
    const topProfile = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.495, 0.0),
      new THREE.Vector2(0.522, -0.014),
      new THREE.Vector2(0.532, -0.042),
      new THREE.Vector2(0.518, -0.078),
      new THREE.Vector2(0.001, -0.078),
    ];
    const topGeo = new THREE.LatheGeometry(topProfile, 28);
    const topPos = topGeo.attributes.position;
    for (let i = 0; i < topPos.count; i++) {
      const vx = topPos.getX(i);
      const vy = topPos.getY(i);
      const vz = topPos.getZ(i);
      const r = Math.hypot(vx, vz);
      if (r > 0.35) {
        const ang = Math.atan2(vz, vx);
        const chisel = 1 + 0.012 * Math.sin(ang * 7 + 0.4) + 0.008 * Math.cos(ang * 13 - 0.8);
        topPos.setX(i, vx * chisel);
        topPos.setZ(i, vz * chisel);
        if (vy < -0.002 && vy > -0.075) {
          topPos.setY(i, vy + 0.003 * Math.sin(ang * 9));
        }
      }
    }
    topGeo.computeVertexNormals();
    // Planar top-down UVs on the circular top slab so cracks & radial slab seams map cleanly without polar stretching
    const topUv = topGeo.attributes.uv;
    for (let i = 0; i < topPos.count; i++) {
      const vx = topPos.getX(i);
      const vy = topPos.getY(i);
      const vz = topPos.getZ(i);
      if (vy > -0.018) {
        topUv.setXY(i, vx / 1.06 + 0.5, vz / 1.06 + 0.5);
      }
    }
    topUv.needsUpdate = true;

    const topMat = new THREE.MeshStandardMaterial({
      map: topStoneTex.map,
      bumpMap: topStoneTex.bump,
      bumpScale: 0.014,
      roughness: 0.86,
      metalness: 0.02,
    });
    const topMesh = new THREE.Mesh(topGeo, topMat);
    topMesh.receiveShadow = true;
    this.turntableGroup.add(topMesh);

    // Stepped weathered ashlar stone plinth base (replaces flat brown cylinder!)
    const baseProfile = [
      new THREE.Vector2(0.001, -0.076),
      new THREE.Vector2(0.505, -0.076),
      new THREE.Vector2(0.545, -0.092),
      new THREE.Vector2(0.558, -0.132),
      new THREE.Vector2(0.592, -0.146),
      new THREE.Vector2(0.602, -0.188),
      new THREE.Vector2(0.001, -0.188),
    ];
    const trimGeo = new THREE.LatheGeometry(baseProfile, 24);
    const trimPos = trimGeo.attributes.position;
    for (let i = 0; i < trimPos.count; i++) {
      const vx = trimPos.getX(i);
      const vz = trimPos.getZ(i);
      const r = Math.hypot(vx, vz);
      if (r > 0.35) {
        const ang = Math.atan2(vz, vx);
        const chisel = 1 + 0.014 * Math.sin(ang * 6 - 0.5) + 0.009 * Math.cos(ang * 11 + 1.1);
        trimPos.setX(i, vx * chisel);
        trimPos.setZ(i, vz * chisel);
      }
    }
    trimGeo.computeVertexNormals();

    const trimMat = new THREE.MeshStandardMaterial({
      map: baseStoneTex.map,
      bumpMap: baseStoneTex.bump,
      bumpScale: 0.018,
      roughness: 0.92,
      metalness: 0.02,
    });
    const trimMesh = new THREE.Mesh(trimGeo, trimMat);
    trimMesh.receiveShadow = true;
    this.turntableGroup.add(trimMesh);

    // Inlaid weathered golden rune ring recessed cleanly on the sandstone slab
    const ringGeo = new THREE.RingGeometry(0.39, 0.435, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xe6b84c,
      emissive: 0xc98a18,
      emissiveIntensity: 0.16,
      roughness: 0.58,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.0018;
    this.turntableGroup.add(ringMesh);

    this.pedestalGeos.push(topGeo, trimGeo, ringGeo);
    this.pedestalMats.push(topMat, trimMat, ringMat);

    // Small beveled 3D dual-arrow rotate indicator floating cleanly off to the right of the pedestal
    this.spinCueGroup = new THREE.Group();
    this.spinCueGroup.position.set(0.76, 0.05, 0.12);
    this.spinCueGroup.rotation.set(0.24, 0, 0);
    this.scene.add(this.spinCueGroup);

    const buildRotateArrowGeo = (): THREE.ExtrudeGeometry => {
      const rIn = 0.056;
      const rOut = 0.076;
      const rMid = (rIn + rOut) * 0.5;
      const startA = 0.34;
      const headBaseA = 2.46;
      const tipA = 2.86;
      const arcSteps = 22;

      const shape = new THREE.Shape();
      // Start at inner tail
      shape.moveTo(Math.cos(startA) * rIn, Math.sin(startA) * rIn);
      // Outer tail corner -> sweep outer arc to arrowhead base
      shape.lineTo(Math.cos(startA) * rOut, Math.sin(startA) * rOut);
      for (let i = 1; i <= arcSteps; i++) {
        const a = startA + ((headBaseA - startA) * i) / arcSteps;
        shape.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
      }
      // Crisp 3D arrowhead flare + tip
      shape.lineTo(Math.cos(headBaseA) * (rOut + 0.017), Math.sin(headBaseA) * (rOut + 0.017));
      shape.lineTo(Math.cos(tipA) * rMid, Math.sin(tipA) * rMid);
      shape.lineTo(Math.cos(headBaseA) * (rIn - 0.017), Math.sin(headBaseA) * (rIn - 0.017));
      // Sweep inner arc back to tail
      for (let i = arcSteps; i >= 0; i--) {
        const a = startA + ((headBaseA - startA) * i) / arcSteps;
        shape.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      }
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.014,
        bevelEnabled: true,
        bevelThickness: 0.0045,
        bevelSize: 0.0038,
        bevelSegments: 3,
      });
      // Center thickness on Y=0 and lay flat in XZ plane
      geo.translate(0, 0, -0.007);
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    const cueArrowGeo = buildRotateArrowGeo();
    const cueMat = new THREE.MeshStandardMaterial({
      color: 0x2bb8d6,
      emissive: 0x126b88,
      emissiveIntensity: 0.16,
      roughness: 0.34,
      metalness: 0.08,
    });

    const arrowA = new THREE.Mesh(cueArrowGeo, cueMat);
    const arrowB = new THREE.Mesh(cueArrowGeo, cueMat);
    arrowB.rotation.y = Math.PI;
    this.spinCueGroup.add(arrowA, arrowB);

    this.pedestalGeos.push(cueArrowGeo);
    this.pedestalMats.push(cueMat);

    this.popGroup = new THREE.Group();
    this.turntableGroup.add(this.popGroup);

    this.rig = buildAnimalCharacterRig(this.currentAppearance, {
      isTwin: false,
      showDirectionArrow: false,
    });
    this.popGroup.add(this.rig.root);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.disposed) this.resize();
      });
      this.resizeObserver.observe(this.container);
    }

    this.resize();
    this.lastFrameMs = performance.now();
    this.startLoop();
  }

  public setAppearance(appearance: CharacterAppearance): void {
    const speciesChanged = appearance.species !== this.currentAppearance.species;
    this.currentAppearance = { ...appearance };

    if (speciesChanged) {
      this.popGroup.remove(this.rig.root);
      this.rig.dispose();
      this.rig = buildAnimalCharacterRig(this.currentAppearance, {
        isTwin: false,
        showDirectionArrow: false,
      });
      this.popGroup.add(this.rig.root);
    } else {
      this.rig.applyColors(this.currentAppearance);
    }

    // Trigger cute bouncy spring pop + cheerful greeting wave!
    this.popScale = 0.84;
    this.popVelocity = 3.6;
  }

  public resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    // Keep the small 3D rotate indicator cleanly off to the right of the pedestal
    const maxVisX = 0.14 + Math.tan((this.camera.fov * Math.PI) / 360) * 2.1 * this.camera.aspect - 0.12;
    this.spinCueGroup.position.x = Math.min(0.78, Math.max(0.64, maxVisX * 0.92));
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);

    this.rig.dispose();
    for (const g of this.pedestalGeos) g.dispose();
    for (const m of this.pedestalMats) m.dispose();
    for (const t of this.pedestalTextures) t.dispose();

    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, Math.max(0, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;
      this.clockTime += dt;

      this.updateFrame(dt);
      this.renderer.render(this.scene, this.camera);

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private updateFrame(dt: number): void {
    // 1. Ease turntable back toward facing the user when idle
    if (!this.isDragging) {
      this.idleSinceDrag += dt;
      if (this.idleSinceDrag > 1.1) {
        this.dragYaw *= Math.exp(-dt * 4.5);
      }
    }
    const baseYaw = Math.PI - 0.22 + Math.sin(this.clockTime * 0.9) * 0.06;

    // Optional tap-emote overlay (per-species happy reaction + waving hand!)
    let emoteSpinY = 0;
    let emoteHopY = 0;
    let emoteTiltZ = 0;
    let emotePitchX = 0;
    let emoteHeadY = 0;
    let emoteHeadZ = 0;
    let emoteTailBoost = 1;
    let emoteEarZ = 0;
    let waveAngleZ = 0;
    let forceHappySquint = false;

    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
      const p = 1 - this.emoteTimer / this.emoteDuration; // 0 -> 1
      const env = Math.sin(p * Math.PI); // smooth 0 -> 1 -> 0 envelope

      // Cheerful overhead paw wave (like the concept art pose!)
      waveAngleZ = env * (1.85 + Math.sin(p * Math.PI * 6) * 0.35);

      if (this.currentAppearance.species === 'fox') {
        const easedSpin = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        emoteSpinY = easedSpin * Math.PI * 2;
        emoteHopY = Math.sin(p * Math.PI) * 0.17;
        emoteTailBoost = 3.0;
        emoteEarZ = env * 0.16;
        forceHappySquint = env > 0.35;
      } else if (this.currentAppearance.species === 'cat') {
        emoteHopY = Math.abs(Math.sin(p * Math.PI * 2)) * 0.12 * env;
        emoteHeadZ = Math.sin(p * Math.PI * 2) * 0.24 * env;
        emoteHeadY = Math.sin(p * Math.PI) * 0.2;
        emoteTiltZ = Math.sin(p * Math.PI * 2) * 0.08 * env;
        emoteTailBoost = 2.6;
        forceHappySquint = env > 0.25;
      } else {
        emoteHopY = Math.sin(p * Math.PI) * 0.07;
        emotePitchX = -env * 0.12;
        emoteSpinY = Math.sin(p * Math.PI * 5) * 0.22 * env;
        emoteTiltZ = Math.sin(p * Math.PI * 5) * 0.07 * env;
        emoteEarZ = Math.sin(p * Math.PI * 6) * 0.18 * env;
        forceHappySquint = env > 0.2;
      }
    }

    this.turntableGroup.rotation.y = baseYaw + this.dragYaw + emoteSpinY;

    // Gentle 3D orbit-arrow swing cue along the pedestal rim
    this.spinCueGroup.rotation.y = this.isDragging
      ? Math.max(-0.28, Math.min(0.28, this.dragYaw * 0.18))
      : Math.sin(this.clockTime * 2.1) * 0.16;
    this.spinCueGroup.position.y = Math.sin(this.clockTime * 2.8) * 0.008;

    // 2. Bouncy scale spring on appearance changes
    const stiffness = 140;
    const damping = 14;
    const force = (1 - this.popScale) * stiffness - this.popVelocity * damping;
    this.popVelocity += force * dt;
    this.popScale += this.popVelocity * dt;
    const s = Math.max(0.5, this.popScale);
    this.popGroup.scale.set(s, s, s);
    this.popGroup.position.y = emoteHopY;
    this.popGroup.rotation.z = emoteTiltZ;
    this.popGroup.rotation.x = emotePitchX;

    // 3. Gentle breathing bob, arm sway / wave, head tilt, tail sway, blink & ear twitch
    const breath = Math.sin(this.clockTime * 2.8);
    this.rig.bodyGroup.position.y = breath * 0.012;
    this.rig.headGroup.rotation.y = Math.sin(this.clockTime * 1.3) * 0.09 + emoteHeadY;
    this.rig.headGroup.rotation.z = Math.sin(this.clockTime * 1.8) * 0.04 + emoteHeadZ;
    this.rig.headGroup.rotation.x = Math.sin(this.clockTime * 2.2) * 0.028;

    // Articulated arm breathing + happy overhead wave on tap (negative Z lifts left arm, positive Z lifts right arm)
    const armBreath = Math.sin(this.clockTime * 2.8 + 0.6) * 0.06;
    if (this.currentAppearance.species === 'cat') {
      // Cat waves left paw (+X) like the Cat concept illustration!
      this.rig.rightArmGroup.rotation.z = waveAngleZ > 0 ? waveAngleZ : armBreath;
      this.rig.leftArmGroup.rotation.z = -armBreath;
    } else {
      // Fox & Capybara wave right paw (-X) like their concept illustrations!
      this.rig.leftArmGroup.rotation.z = waveAngleZ > 0 ? -waveAngleZ : -armBreath;
      this.rig.rightArmGroup.rotation.z = armBreath;
    }

    this.rig.tailGroup.rotation.y =
      Math.sin(this.clockTime * 4.2 * emoteTailBoost) * (0.22 * Math.min(1.8, emoteTailBoost));
    this.rig.tailGroup.rotation.z = Math.cos(this.clockTime * 3.1) * 0.08;

    // Occasional ear twitch
    const twitchCycle = this.clockTime % 4.4;
    const twitch =
      twitchCycle < 0.22
        ? Math.sin((twitchCycle / 0.22) * Math.PI * 2) * 0.12
        : 0;
    this.rig.earsGroup.rotation.z = twitch + emoteEarZ;

    // Occasional cute blink (or happy squint during tap emote)
    const blinkCycle = this.clockTime % 3.4;
    const eyeScaleY = forceHappySquint ? 0.22 : blinkCycle < 0.13 ? 0.15 : 1;
    for (const eye of this.rig.eyeMeshes) {
      eye.scale.y = eyeScaleY;
    }

    // Gentle continuous spin & subtle float on the 3D rotate indicator beside the pedestal
    this.spinCueGroup.rotation.y = this.clockTime * 0.7;
    this.spinCueGroup.position.y = 0.05 + Math.sin(this.clockTime * 2.2) * 0.008;
  }
}

// -----------------------------------------------------------------------------
// Offscreen Live 3D Character Bust Portrait Snapshotter (Cached per Appearance)
// -----------------------------------------------------------------------------

const portraitCache = new Map<string, string>();
let portraitRenderer: THREE.WebGLRenderer | null = null;
let portraitScene: THREE.Scene | null = null;
let portraitCamera: THREE.PerspectiveCamera | null = null;

function ensurePortraitRig(): {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
} | null {
  if (typeof document === 'undefined') return null;
  if (portraitRenderer && portraitScene && portraitCamera) {
    return { renderer: portraitRenderer, scene: portraitScene, camera: portraitCamera };
  }
  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(160, 160, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xf8fdff, 0xc8dca8, 1.15);
    scene.add(hemi);

    const keySun = new THREE.DirectionalLight(0xfff5dc, 1.95);
    keySun.position.set(1.8, 3.2, 2.6);
    scene.add(keySun);

    const rimLight = new THREE.DirectionalLight(0xbbeeff, 0.75);
    rimLight.position.set(-2.0, 1.8, -1.5);
    scene.add(rimLight);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 10);
    // Warm 3/4 bust angle framing head, ears/hat, vest shoulders & gentle wave
    camera.position.set(-0.22, 0.57, 1.12);
    camera.lookAt(0, 0.46, 0);

    portraitRenderer = renderer;
    portraitScene = scene;
    portraitCamera = camera;
    return { renderer, scene, camera };
  } catch {
    return null;
  }
}

export function renderCharacterPortraitDataUrl(appearance: CharacterAppearance): string {
  const key = `${appearance.species}|${appearance.furPaletteId}|${appearance.headbandColor}|${appearance.vestColor}`;
  const cached = portraitCache.get(key);
  if (cached) return cached;

  const ctx = ensurePortraitRig();
  if (!ctx) return '';

  const holder = new THREE.Group();
  // Face 3/4 right toward the speech bubble
  holder.rotation.y = Math.PI + 0.3;

  const rig = buildAnimalCharacterRig(appearance, {
    isTwin: false,
    showDirectionArrow: false,
  });

  // Give a subtle friendly head tilt & cheerful slight paw raise
  rig.headGroup.rotation.z = -0.04;
  rig.headGroup.rotation.x = -0.04;
  if (appearance.species === 'cat') {
    rig.rightArmGroup.rotation.z = 0.65;
  } else {
    rig.leftArmGroup.rotation.z = -0.65;
  }

  holder.add(rig.root);
  ctx.scene.add(holder);
  ctx.renderer.render(ctx.scene, ctx.camera);
  const dataUrl = ctx.renderer.domElement.toDataURL('image/png');
  ctx.scene.remove(holder);
  rig.dispose();

  portraitCache.set(key, dataUrl);
  return dataUrl;
}
