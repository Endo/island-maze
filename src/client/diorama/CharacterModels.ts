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
  eyeMeshes: THREE.Object3D[];
  materials: AnimalRigMaterials;
  applyColors: (appearance: CharacterAppearance) => void;
  dispose: () => void;
}

function resolveFurPalette(appearance: CharacterAppearance): FurPalette {
  const list = FUR_PALETTES[appearance.species];
  return list.find((p) => p.id === appearance.furPaletteId) ?? list[0];
}

function computeColors(appearance: CharacterAppearance, isTwin: boolean) {
  const palette = resolveFurPalette(appearance);
  const furMain = new THREE.Color(palette.main);
  const furAccent = new THREE.Color(palette.accent);
  const vest = new THREE.Color(appearance.vestColor);
  const hasHeadband = appearance.headbandColor !== 'none';
  const headband = new THREE.Color(hasHeadband ? appearance.headbandColor : '#ef476f');

  if (isTwin) {
    const spiritMint = new THREE.Color(0x72efdd);
    const spiritLight = new THREE.Color(0xd8fff9);
    const spiritCyan = new THREE.Color(0x48bfe3);
    furMain.lerp(spiritMint, 0.58);
    furAccent.lerp(spiritLight, 0.62);
    vest.lerp(spiritCyan, 0.55);
    headband.lerp(spiritMint, 0.48);
  }

  return { furMain, furAccent, vest, headband, hasHeadband };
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
        roughness,
        metalness: 0.04,
        transparent: isTwin,
        opacity: isTwin ? 0.85 : 1,
        emissive: isTwin ? 0x2ec4b6 : 0x000000,
        emissiveIntensity: isTwin ? 0.28 : 0,
      })
    );

  const furMainMat = makeSlotMat('FurMain', initial.furMain, 0.6);
  const furAccentMat = makeSlotMat('FurAccent', initial.furAccent, 0.56);
  const headbandMat = makeSlotMat('Headband', initial.headband, 0.45);
  const vestMat = makeSlotMat('Vest', initial.vest, 0.58);

  const darkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d1e2c,
      roughness: 0.22,
      transparent: isTwin,
      opacity: isTwin ? 0.9 : 1,
    })
  );
  const bootMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isTwin ? 0x4b7f82 : 0x6d4c3d,
      roughness: 0.75,
      transparent: isTwin,
      opacity: isTwin ? 0.85 : 1,
    })
  );
  const whiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.35,
    })
  );
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xffb703,
      emissiveIntensity: 0.25,
      roughness: 0.3,
      metalness: 0.45,
    })
  );

  const root = new THREE.Group();
  root.name = `Character_${appearance.species}`;

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'bodyGroup';
  root.add(bodyGroup);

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
        color: isTwin ? 0x90f1ef : 0xffe066,
        emissive: isTwin ? 0x38d9c8 : 0xffc300,
        emissiveIntensity: 0.85,
        roughness: 0.2,
      })
    );
    const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
    arrowMesh.position.set(0, 0.018, -0.35);
    root.add(arrowMesh);
  }

  // Helper for headband knot + ribbons
  const addHeadbandRibbons = (backZ: number, y: number) => {
    const knotGeo = trackGeo(new THREE.SphereGeometry(0.038, 8, 8));
    const knot = new THREE.Mesh(knotGeo, headbandMat);
    knot.position.set(0, y, backZ);
    headbandGroup.add(knot);

    const ribbonGeo = trackGeo(new RoundedBoxGeometry(0.045, 0.018, 0.13, 1, 0.008));
    const leftRib = new THREE.Mesh(ribbonGeo, headbandMat);
    leftRib.position.set(-0.042, y - 0.025, backZ + 0.065);
    leftRib.rotation.set(0.45, -0.35, 0);
    headbandGroup.add(leftRib);

    const rightRib = new THREE.Mesh(ribbonGeo, headbandMat);
    rightRib.position.set(0.042, y - 0.03, backZ + 0.065);
    rightRib.rotation.set(0.55, 0.35, 0);
    headbandGroup.add(rightRib);
  };

  if (appearance.species === 'fox') {
    // Boots
    const bootGeo = trackGeo(new RoundedBoxGeometry(0.115, 0.095, 0.15, 1, 0.03));
    const lBoot = new THREE.Mesh(bootGeo, bootMat);
    lBoot.position.set(-0.1, 0.048, -0.02);
    lBoot.castShadow = true;
    bodyGroup.add(lBoot);

    const rBoot = new THREE.Mesh(bootGeo, bootMat);
    rBoot.position.set(0.1, 0.048, -0.02);
    rBoot.castShadow = true;
    bodyGroup.add(rBoot);

    // Adventurer Vest / Tunic torso
    const vestGeo = trackGeo(new THREE.CylinderGeometry(0.175, 0.225, 0.25, 12));
    const torso = new THREE.Mesh(vestGeo, vestMat);
    torso.position.set(0, 0.205, 0);
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Cream chest fluff peeking above vest
    const chestGeo = trackGeo(new RoundedBoxGeometry(0.14, 0.08, 0.08, 1, 0.03));
    const chest = new THREE.Mesh(chestGeo, furAccentMat);
    chest.position.set(0, 0.295, -0.15);
    bodyGroup.add(chest);

    // Belt + brass buckle
    const beltGeo = trackGeo(new THREE.CylinderGeometry(0.208, 0.214, 0.042, 12));
    const belt = new THREE.Mesh(beltGeo, bootMat);
    belt.position.set(0, 0.15, 0);
    bodyGroup.add(belt);

    const buckleGeo = trackGeo(new RoundedBoxGeometry(0.065, 0.055, 0.03, 1, 0.01));
    const buckle = new THREE.Mesh(buckleGeo, goldMat);
    buckle.position.set(0, 0.15, -0.205);
    bodyGroup.add(buckle);

    // Arms
    const armGeo = trackGeo(new RoundedBoxGeometry(0.088, 0.17, 0.088, 1, 0.03));
    const lArm = new THREE.Mesh(armGeo, furMainMat);
    lArm.position.set(-0.22, 0.22, 0);
    lArm.rotation.z = 0.26;
    lArm.castShadow = true;
    bodyGroup.add(lArm);

    const rArm = new THREE.Mesh(armGeo, furMainMat);
    rArm.position.set(0.22, 0.22, 0);
    rArm.rotation.z = -0.26;
    rArm.castShadow = true;
    bodyGroup.add(rArm);

    // Head Group
    headGroup.position.set(0, 0.34, 0);
    const headGeo = trackGeo(new RoundedBoxGeometry(0.38, 0.28, 0.34, 3, 0.1));
    const head = new THREE.Mesh(headGeo, furMainMat);
    head.position.set(0, 0.15, 0);
    head.castShadow = true;
    headGroup.add(head);

    // Fluffy Fox Cheek Puffs
    const cheekGeo = trackGeo(new RoundedBoxGeometry(0.12, 0.1, 0.15, 2, 0.04));
    const lCheek = new THREE.Mesh(cheekGeo, furAccentMat);
    lCheek.position.set(-0.165, 0.095, -0.08);
    lCheek.rotation.y = 0.28;
    headGroup.add(lCheek);

    const rCheek = new THREE.Mesh(cheekGeo, furAccentMat);
    rCheek.position.set(0.165, 0.095, -0.08);
    rCheek.rotation.y = -0.28;
    headGroup.add(rCheek);

    // Tapered Fox Snout + Dark Nose
    const snoutGeo = trackGeo(new RoundedBoxGeometry(0.175, 0.11, 0.16, 2, 0.045));
    const snout = new THREE.Mesh(snoutGeo, furAccentMat);
    snout.position.set(0, 0.095, -0.185);
    snout.castShadow = true;
    headGroup.add(snout);

    const noseGeo = trackGeo(new THREE.SphereGeometry(0.036, 8, 8));
    const nose = new THREE.Mesh(noseGeo, darkMat);
    nose.position.set(0, 0.132, -0.265);
    headGroup.add(nose);

    // Expressive Eyes
    const eyeGeo = trackGeo(new THREE.SphereGeometry(0.045, 10, 10));
    const catchGeo = trackGeo(new THREE.SphereGeometry(0.016, 6, 6));
    for (const side of [-1, 1] as const) {
      const eyeHolder = new THREE.Group();
      eyeHolder.position.set(side * 0.095, 0.185, -0.155);
      const eye = new THREE.Mesh(eyeGeo, darkMat);
      const catchlight = new THREE.Mesh(catchGeo, whiteMat);
      catchlight.position.set(side * 0.012, 0.016, -0.038);
      eyeHolder.add(eye, catchlight);
      headGroup.add(eyeHolder);
      eyeMeshes.push(eyeHolder);
    }

    // Headband
    const bandGeo = trackGeo(new RoundedBoxGeometry(0.405, 0.055, 0.365, 2, 0.024));
    const band = new THREE.Mesh(bandGeo, headbandMat);
    band.position.set(0, 0.235, 0);
    band.castShadow = true;
    headbandGroup.add(band);
    addHeadbandRibbons(0.19, 0.235);

    // Oversized Pointed Fox Ears
    earsGroup.position.set(0, 0.275, 0.01);
    const earGeo = trackGeo(new THREE.ConeGeometry(0.095, 0.24, 5));
    const earInGeo = trackGeo(new THREE.ConeGeometry(0.052, 0.14, 4));
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.135, 0.085, 0);
      ear.rotation.z = -side * 0.25;
      const outer = new THREE.Mesh(earGeo, furMainMat);
      outer.castShadow = true;
      const inner = new THREE.Mesh(earInGeo, furAccentMat);
      inner.position.set(0, -0.015, -0.044);
      ear.add(outer, inner);
      earsGroup.add(ear);
    }

    // Big Fluffy White-Tipped Tail
    tailGroup.position.set(0, 0.14, 0.18);
    const tailAnchor = new THREE.Group();
    tailAnchor.rotation.x = 0.72;
    const tailBaseGeo = trackGeo(new THREE.ConeGeometry(0.115, 0.28, 7));
    const tailBase = new THREE.Mesh(tailBaseGeo, furMainMat);
    tailBase.position.y = 0.13;
    tailBase.rotation.x = Math.PI;
    tailBase.castShadow = true;
    const tailTipGeo = trackGeo(new THREE.SphereGeometry(0.098, 9, 9));
    const tailTip = new THREE.Mesh(tailTipGeo, furAccentMat);
    tailTip.position.y = 0.26;
    tailAnchor.add(tailBase, tailTip);
    tailGroup.add(tailAnchor);
  } else if (appearance.species === 'cat') {
    // Sleek Cat Paws
    const pawGeo = trackGeo(new RoundedBoxGeometry(0.095, 0.085, 0.135, 1, 0.03));
    const lPaw = new THREE.Mesh(pawGeo, furAccentMat);
    lPaw.position.set(-0.09, 0.043, -0.02);
    lPaw.castShadow = true;
    bodyGroup.add(lPaw);

    const rPaw = new THREE.Mesh(pawGeo, furAccentMat);
    rPaw.position.set(0.09, 0.043, -0.02);
    rPaw.castShadow = true;
    bodyGroup.add(rPaw);

    // Sleek Vest Torso
    const vestGeo = trackGeo(new THREE.CylinderGeometry(0.155, 0.195, 0.245, 12));
    const torso = new THREE.Mesh(vestGeo, vestMat);
    torso.position.set(0, 0.2, 0);
    torso.castShadow = true;
    bodyGroup.add(torso);

    const chestGeo = trackGeo(new RoundedBoxGeometry(0.12, 0.08, 0.07, 1, 0.03));
    const chest = new THREE.Mesh(chestGeo, furAccentMat);
    chest.position.set(0, 0.285, -0.135);
    bodyGroup.add(chest);

    const beltGeo = trackGeo(new THREE.CylinderGeometry(0.182, 0.188, 0.038, 12));
    const belt = new THREE.Mesh(beltGeo, bootMat);
    belt.position.set(0, 0.145, 0);
    bodyGroup.add(belt);

    // Sleek Arms
    const armGeo = trackGeo(new RoundedBoxGeometry(0.078, 0.165, 0.078, 1, 0.03));
    const lArm = new THREE.Mesh(armGeo, furMainMat);
    lArm.position.set(-0.195, 0.22, 0);
    lArm.rotation.z = 0.22;
    lArm.castShadow = true;
    bodyGroup.add(lArm);

    const rArm = new THREE.Mesh(armGeo, furMainMat);
    rArm.position.set(0.195, 0.22, 0);
    rArm.rotation.z = -0.22;
    rArm.castShadow = true;
    bodyGroup.add(rArm);

    // Cat Head
    headGroup.position.set(0, 0.335, 0);
    const headGeo = trackGeo(new RoundedBoxGeometry(0.36, 0.275, 0.32, 3, 0.115));
    const head = new THREE.Mesh(headGeo, furMainMat);
    head.position.set(0, 0.145, 0);
    head.castShadow = true;
    headGroup.add(head);

    // Rounded Cat Muzzle Puffs + Cute Nose
    const puffGeo = trackGeo(new THREE.SphereGeometry(0.056, 10, 10));
    const lPuff = new THREE.Mesh(puffGeo, furAccentMat);
    lPuff.position.set(-0.048, 0.092, -0.15);
    const rPuff = new THREE.Mesh(puffGeo, furAccentMat);
    rPuff.position.set(0.048, 0.092, -0.15);
    headGroup.add(lPuff, rPuff);

    const catNoseMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isTwin ? 0x90f1ef : 0xff7aa2,
        roughness: 0.35,
      })
    );
    const noseGeo = trackGeo(new THREE.ConeGeometry(0.028, 0.032, 3));
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, catNoseMat);
    nose.position.set(0, 0.118, -0.195);
    headGroup.add(nose);

    // Cute Subtle Whisker Stubs
    const whiskerGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.11, 5));
    whiskerGeo.rotateZ(Math.PI / 2);
    for (const side of [-1, 1] as const) {
      const wTop = new THREE.Mesh(whiskerGeo, darkMat);
      wTop.position.set(side * 0.155, 0.112, -0.14);
      wTop.rotation.z = side * 0.12;
      wTop.rotation.y = -side * 0.2;
      const wBot = new THREE.Mesh(whiskerGeo, darkMat);
      wBot.position.set(side * 0.15, 0.082, -0.14);
      wBot.rotation.z = -side * 0.1;
      wBot.rotation.y = -side * 0.2;
      headGroup.add(wTop, wBot);
    }

    // Bright Cat Eyes
    const eyeGeo = trackGeo(new THREE.SphereGeometry(0.048, 10, 10));
    const catchGeo = trackGeo(new THREE.SphereGeometry(0.017, 6, 6));
    for (const side of [-1, 1] as const) {
      const eyeHolder = new THREE.Group();
      eyeHolder.position.set(side * 0.09, 0.18, -0.145);
      const eye = new THREE.Mesh(eyeGeo, darkMat);
      const catchlight = new THREE.Mesh(catchGeo, whiteMat);
      catchlight.position.set(side * 0.012, 0.017, -0.04);
      eyeHolder.add(eye, catchlight);
      headGroup.add(eyeHolder);
      eyeMeshes.push(eyeHolder);
    }

    // Headband
    const bandGeo = trackGeo(new RoundedBoxGeometry(0.385, 0.052, 0.345, 2, 0.024));
    const band = new THREE.Mesh(bandGeo, headbandMat);
    band.position.set(0, 0.23, 0);
    band.castShadow = true;
    headbandGroup.add(band);
    addHeadbandRibbons(0.18, 0.23);

    // Perky Cat Ears
    earsGroup.position.set(0, 0.265, 0.0);
    const earGeo = trackGeo(new THREE.ConeGeometry(0.08, 0.17, 4));
    const earInGeo = trackGeo(new THREE.ConeGeometry(0.045, 0.1, 4));
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.125, 0.06, 0);
      ear.rotation.z = -side * 0.22;
      const outer = new THREE.Mesh(earGeo, furMainMat);
      outer.rotation.y = Math.PI / 4;
      outer.castShadow = true;
      const inner = new THREE.Mesh(earInGeo, catNoseMat);
      inner.rotation.y = Math.PI / 4;
      inner.position.set(0, -0.01, -0.032);
      ear.add(outer, inner);
      earsGroup.add(ear);
    }

    // Upright S-Curved Cat Tail
    tailGroup.position.set(0, 0.15, 0.16);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.08, 0.11),
      new THREE.Vector3(0, 0.24, 0.15),
      new THREE.Vector3(0, 0.39, 0.09),
      new THREE.Vector3(0, 0.44, 0.15),
    ]);
    const tailTubeGeo = trackGeo(new THREE.TubeGeometry(tailCurve, 14, 0.038, 8, false));
    const tailMesh = new THREE.Mesh(tailTubeGeo, furMainMat);
    tailMesh.castShadow = true;
    const tipGeo = trackGeo(new THREE.SphereGeometry(0.044, 8, 8));
    const tip = new THREE.Mesh(tipGeo, furAccentMat);
    tip.position.set(0, 0.44, 0.15);
    tailGroup.add(tailMesh, tip);
  } else {
    // 'capybara' — Iconic chubby chill Capybara silhouette!
    // Stubby legs
    const legGeo = trackGeo(new RoundedBoxGeometry(0.11, 0.09, 0.13, 1, 0.03));
    const lLeg = new THREE.Mesh(legGeo, furAccentMat);
    lLeg.position.set(-0.11, 0.045, -0.01);
    lLeg.castShadow = true;
    bodyGroup.add(lLeg);

    const rLeg = new THREE.Mesh(legGeo, furAccentMat);
    rLeg.position.set(0.11, 0.045, -0.01);
    rLeg.castShadow = true;
    bodyGroup.add(rLeg);

    // Stout Chubby Body in Vest
    const bodyBaseGeo = trackGeo(new RoundedBoxGeometry(0.38, 0.24, 0.4, 3, 0.1));
    const bodyBase = new THREE.Mesh(bodyBaseGeo, furMainMat);
    bodyBase.position.set(0, 0.19, 0.01);
    bodyBase.castShadow = true;
    bodyGroup.add(bodyBase);

    const vestGeo = trackGeo(new RoundedBoxGeometry(0.4, 0.19, 0.34, 3, 0.08));
    const vestMesh = new THREE.Mesh(vestGeo, vestMat);
    vestMesh.position.set(0, 0.185, -0.01);
    vestMesh.castShadow = true;
    bodyGroup.add(vestMesh);

    const beltGeo = trackGeo(new RoundedBoxGeometry(0.415, 0.038, 0.355, 1, 0.015));
    const belt = new THREE.Mesh(beltGeo, bootMat);
    belt.position.set(0, 0.135, -0.01);
    bodyGroup.add(belt);

    // Stubby Paws
    const pawGeo = trackGeo(new RoundedBoxGeometry(0.085, 0.13, 0.09, 1, 0.03));
    const lPaw = new THREE.Mesh(pawGeo, furMainMat);
    lPaw.position.set(-0.22, 0.185, -0.04);
    lPaw.rotation.z = 0.18;
    lPaw.castShadow = true;
    bodyGroup.add(lPaw);

    const rPaw = new THREE.Mesh(pawGeo, furMainMat);
    rPaw.position.set(0.22, 0.185, -0.04);
    rPaw.rotation.z = -0.18;
    rPaw.castShadow = true;
    bodyGroup.add(rPaw);

    // Capybara Head + Iconic Long Boxy-Rounded Rectangular Snout
    headGroup.position.set(0, 0.31, -0.02);
    const craniumGeo = trackGeo(new RoundedBoxGeometry(0.35, 0.25, 0.32, 3, 0.09));
    const cranium = new THREE.Mesh(craniumGeo, furMainMat);
    cranium.position.set(0, 0.135, 0.02);
    cranium.castShadow = true;
    headGroup.add(cranium);

    const snoutGeo = trackGeo(new RoundedBoxGeometry(0.255, 0.185, 0.24, 3, 0.065));
    const snout = new THREE.Mesh(snoutGeo, furMainMat);
    snout.position.set(0, 0.105, -0.155);
    snout.castShadow = true;
    headGroup.add(snout);

    const muzzleCapGeo = trackGeo(new RoundedBoxGeometry(0.21, 0.135, 0.065, 2, 0.03));
    const muzzleCap = new THREE.Mesh(muzzleCapGeo, furAccentMat);
    muzzleCap.position.set(0, 0.1, -0.258);
    headGroup.add(muzzleCap);

    // Cute Nostrils
    const nostrilGeo = trackGeo(new THREE.SphereGeometry(0.017, 6, 6));
    nostrilGeo.scale(1.1, 0.85, 0.8);
    for (const side of [-1, 1] as const) {
      const nostril = new THREE.Mesh(nostrilGeo, darkMat);
      nostril.position.set(side * 0.052, 0.132, -0.292);
      headGroup.add(nostril);
    }

    // Relaxed Half-Lidded Chill Capybara Eyes + Catchlights
    const eyeGeo = trackGeo(new THREE.SphereGeometry(0.042, 10, 10));
    const catchGeo = trackGeo(new THREE.SphereGeometry(0.015, 6, 6));
    const lidGeo = trackGeo(new RoundedBoxGeometry(0.09, 0.036, 0.075, 1, 0.012));
    for (const side of [-1, 1] as const) {
      const eyeHolder = new THREE.Group();
      eyeHolder.position.set(side * 0.138, 0.185, -0.09);

      const eye = new THREE.Mesh(eyeGeo, darkMat);
      const catchlight = new THREE.Mesh(catchGeo, whiteMat);
      catchlight.position.set(side * 0.014, 0.005, -0.035);

      const lid = new THREE.Mesh(lidGeo, furMainMat);
      lid.position.set(0, 0.024, -0.008);
      lid.rotation.z = -side * 0.08;

      eyeHolder.add(eye, catchlight, lid);
      headGroup.add(eyeHolder);
      eyeMeshes.push(eyeHolder);
    }

    // Headband right below the ears
    const bandGeo = trackGeo(new RoundedBoxGeometry(0.372, 0.05, 0.342, 2, 0.022));
    const band = new THREE.Mesh(bandGeo, headbandMat);
    band.position.set(0, 0.215, 0.02);
    band.castShadow = true;
    headbandGroup.add(band);
    addHeadbandRibbons(0.195, 0.215);

    // Tiny Round Ears set high & back on head
    earsGroup.position.set(0, 0.255, 0.1);
    const earGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.036, 10));
    earGeo.rotateX(Math.PI / 2);
    const earInGeo = trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 10));
    earInGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.135, 0.03, 0);
      ear.rotation.y = side * 0.35;
      const outer = new THREE.Mesh(earGeo, furMainMat);
      outer.castShadow = true;
      const inner = new THREE.Mesh(earInGeo, furAccentMat);
      inner.position.z = -0.006;
      ear.add(outer, inner);
      earsGroup.add(ear);
    }

    // Cute Stubby Nub Tail
    tailGroup.position.set(0, 0.13, 0.21);
    const nubGeo = trackGeo(new THREE.SphereGeometry(0.055, 8, 8));
    const nub = new THREE.Mesh(nubGeo, furAccentMat);
    nub.scale.set(1, 0.9, 1.15);
    tailGroup.add(nub);
  }

  const applyColors = (next: CharacterAppearance) => {
    const c = computeColors(next, isTwin);
    furMainMat.color.copy(c.furMain);
    furAccentMat.color.copy(c.furAccent);
    vestMat.color.copy(c.vest);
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
    eyeMeshes,
    materials: {
      furMain: furMainMat,
      furAccent: furAccentMat,
      headband: headbandMat,
      vest: vestMat,
    },
    applyColors,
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
  private emoteDuration = 0.75;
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
    this.emoteDuration = this.currentAppearance.species === 'fox' ? 0.72 : 0.68;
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
    this.scene.background = new THREE.Color(0xe9f6f8);

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    this.camera.position.set(0.16, 0.72, 2.05);
    this.camera.lookAt(0, 0.34, 0);

    // Soft sunny studio lighting
    const hemi = new THREE.HemisphereLight(0xf6fcff, 0xd8c3a5, 1.05);
    this.scene.add(hemi);

    const keySun = new THREE.DirectionalLight(0xfff6df, 1.9);
    keySun.position.set(2.2, 3.8, 2.8);
    keySun.castShadow = true;
    keySun.shadow.mapSize.set(512, 512);
    keySun.shadow.camera.near = 0.5;
    keySun.shadow.camera.far = 12;
    keySun.shadow.camera.left = -1.2;
    keySun.shadow.camera.right = 1.2;
    keySun.shadow.camera.top = 1.2;
    keySun.shadow.camera.bottom = -1.2;
    keySun.shadow.bias = -0.0005;
    this.scene.add(keySun);

    const rimLight = new THREE.DirectionalLight(0xbbeeff, 0.65);
    rimLight.position.set(-2.0, 1.8, -1.6);
    this.scene.add(rimLight);

    // Turntable group (faces character slightly front-3/4 toward user at +Z)
    this.turntableGroup = new THREE.Group();
    this.turntableGroup.rotation.y = Math.PI - 0.22;
    this.scene.add(this.turntableGroup);

    // Warm sunlit circular stone turntable pedestal
    const topGeo = new THREE.CylinderGeometry(0.5, 0.54, 0.08, 28);
    const topMat = new THREE.MeshStandardMaterial({ color: 0xf4e3c1, roughness: 0.7 });
    const topMesh = new THREE.Mesh(topGeo, topMat);
    topMesh.position.y = -0.04;
    topMesh.receiveShadow = true;
    this.turntableGroup.add(topMesh);

    const trimGeo = new THREE.CylinderGeometry(0.55, 0.58, 0.07, 28);
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xc99c6b, roughness: 0.84 });
    const trimMesh = new THREE.Mesh(trimGeo, trimMat);
    trimMesh.position.y = -0.115;
    trimMesh.receiveShadow = true;
    this.turntableGroup.add(trimMesh);

    const ringGeo = new THREE.RingGeometry(0.39, 0.44, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xffb703,
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.002;
    this.turntableGroup.add(ringMesh);

    this.pedestalGeos.push(topGeo, trimGeo, ringGeo);
    this.pedestalMats.push(topMat, trimMat, ringMat);

    // 3D curved bidirectional spin-orbit arrow floating around the front of the pedestal
    this.spinCueGroup = new THREE.Group();
    this.scene.add(this.spinCueGroup);

    const cueRadius = 0.65;
    const cueY = 0.015;
    const halfArc = 0.64;
    const arcPts: THREE.Vector3[] = [];
    const segs = 20;
    for (let i = 0; i <= segs; i++) {
      const th = -halfArc + (2 * halfArc * i) / segs;
      arcPts.push(
        new THREE.Vector3(
          cueRadius * Math.sin(th),
          cueY,
          cueRadius * Math.cos(th)
        )
      );
    }
    const arcCurve = new THREE.CatmullRomCurve3(arcPts);
    const arcTubeGeo = new THREE.TubeGeometry(arcCurve, 24, 0.019, 10, false);
    const cueMat = new THREE.MeshStandardMaterial({
      color: 0x2684eb,
      emissive: 0x12529e,
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.12,
    });
    const arcMesh = new THREE.Mesh(arcTubeGeo, cueMat);
    arcMesh.castShadow = true;
    this.spinCueGroup.add(arcMesh);

    const coneGeo = new THREE.ConeGeometry(0.052, 0.11, 12);
    const upAxis = new THREE.Vector3(0, 1, 0);

    const leftTipTheta = -halfArc;
    const leftTangent = new THREE.Vector3(
      -Math.cos(leftTipTheta),
      0,
      Math.sin(leftTipTheta)
    ).normalize();
    const leftCone = new THREE.Mesh(coneGeo, cueMat);
    leftCone.position.set(
      cueRadius * Math.sin(leftTipTheta),
      cueY,
      cueRadius * Math.cos(leftTipTheta)
    );
    leftCone.quaternion.setFromUnitVectors(upAxis, leftTangent);
    leftCone.castShadow = true;
    this.spinCueGroup.add(leftCone);

    const rightTipTheta = halfArc;
    const rightTangent = new THREE.Vector3(
      Math.cos(rightTipTheta),
      0,
      -Math.sin(rightTipTheta)
    ).normalize();
    const rightCone = new THREE.Mesh(coneGeo, cueMat);
    rightCone.position.set(
      cueRadius * Math.sin(rightTipTheta),
      cueY,
      cueRadius * Math.cos(rightTipTheta)
    );
    rightCone.quaternion.setFromUnitVectors(upAxis, rightTangent);
    rightCone.castShadow = true;
    this.spinCueGroup.add(rightCone);

    this.pedestalGeos.push(arcTubeGeo, coneGeo);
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

    // Trigger cute bouncy spring pop
    this.popScale = 0.82;
    this.popVelocity = 3.8;
  }

  public resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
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

    // Optional tap-emote overlay (per-species happy reaction)
    let emoteSpinY = 0;
    let emoteHopY = 0;
    let emoteTiltZ = 0;
    let emotePitchX = 0;
    let emoteHeadY = 0;
    let emoteHeadZ = 0;
    let emoteTailBoost = 1;
    let emoteEarZ = 0;
    let forceHappySquint = false;

    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
      const p = 1 - this.emoteTimer / this.emoteDuration; // 0 -> 1
      const env = Math.sin(p * Math.PI); // smooth 0 -> 1 -> 0 envelope

      if (this.currentAppearance.species === 'fox') {
        // Fox: energetic 360° celebratory hop-spin + rapid tail wag!
        const easedSpin = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        emoteSpinY = easedSpin * Math.PI * 2;
        emoteHopY = Math.sin(p * Math.PI) * 0.19;
        emoteTailBoost = 3.2;
        emoteEarZ = env * 0.18;
        forceHappySquint = env > 0.35;
      } else if (this.currentAppearance.species === 'cat') {
        // Cat: playful double pounce-hop + sassy head tilt & fast tail flick!
        emoteHopY = Math.abs(Math.sin(p * Math.PI * 2)) * 0.13 * env;
        emoteHeadZ = Math.sin(p * Math.PI * 2) * 0.26 * env;
        emoteHeadY = Math.sin(p * Math.PI) * 0.22;
        emoteTiltZ = Math.sin(p * Math.PI * 2) * 0.09 * env;
        emoteTailBoost = 2.8;
        forceHappySquint = env > 0.25;
      } else {
        // Capybara: chill comedic proud chest-puff + happy side-to-side shimmy!
        emoteHopY = Math.sin(p * Math.PI) * 0.07;
        emotePitchX = -env * 0.14;
        emoteSpinY = Math.sin(p * Math.PI * 5) * 0.24 * env;
        emoteTiltZ = Math.sin(p * Math.PI * 5) * 0.08 * env;
        emoteEarZ = Math.sin(p * Math.PI * 6) * 0.2 * env;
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

    // 3. Gentle breathing bob, head tilt, tail sway, blink & ear twitch
    this.rig.bodyGroup.position.y = Math.sin(this.clockTime * 2.8) * 0.015;
    this.rig.headGroup.rotation.y = Math.sin(this.clockTime * 1.3) * 0.09 + emoteHeadY;
    this.rig.headGroup.rotation.z = Math.sin(this.clockTime * 1.8) * 0.04 + emoteHeadZ;
    this.rig.headGroup.rotation.x = Math.sin(this.clockTime * 2.2) * 0.03;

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
  }
}
