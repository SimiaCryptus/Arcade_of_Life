/**
 * games/aol/catalog-display.js
 * Custom 3D catalog backdrop for The Arcade of Life:
 * Live Conway's Game of Life gliders and living pixel clusters intercepting
 * descending missile streaks in the arcade hall backdrop.
 */

export function createCatalogDisplay({ THREE, group, accentColor, palette }) {
  const cellColor = accentColor.clone();
  const missileColor = new THREE.Color('#ff4d6d');
  const burstColor = new THREE.Color('#ffd166');

  const boxGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  const cellMat = new THREE.MeshStandardMaterial({
    color: cellColor,
    emissive: cellColor,
    emissiveIntensity: palette.isLight ? 0.45 : 0.85,
    roughness: 0.3,
    transparent: true,
    opacity: 0.82,
  });

  // Classic Conway glider & pulsar motifs drifting diagonally
  const GLIDER = [
    [1, 0],
    [2, 1],
    [0, 2],
    [1, 2],
    [2, 2],
  ];
  const LWSS = [
    [1, 0],
    [4, 0],
    [0, 1],
    [0, 2],
    [4, 2],
    [0, 3],
    [1, 3],
    [2, 3],
    [3, 3],
  ];

  const formations = [];
  for (let i = 0; i < 10; i++) {
    const pattern = i % 3 === 0 ? LWSS : GLIDER;
    const fGroup = new THREE.Group();
    for (const [gx, gy] of pattern) {
      const m = new THREE.Mesh(boxGeo, cellMat);
      m.position.set(gx * 0.34, -gy * 0.34, 0);
      fGroup.add(m);
    }
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (3.6 + (i % 4) * 1.9);
    const y = 0.6 + (i % 5) * 1.25;
    const z = -3.8 - (i % 4) * 1.4;
    fGroup.position.set(x, y, z);
    fGroup.rotation.z = side > 0 ? -0.15 : 0.15;
    fGroup.userData = {
      vx: -side * (0.45 + (i % 3) * 0.22),
      vy: 0.25 + (i % 3) * 0.12,
      phase: i * 0.9,
      stepTimer: 0,
    };
    group.add(fGroup);
    formations.push(fGroup);
  }

  // Descending missile streaks + intercept spark rings
  const missileGeo = new THREE.CylinderGeometry(0.03, 0.06, 0.9, 6);
  const missileMat = new THREE.MeshBasicMaterial({
    color: missileColor,
    transparent: true,
    opacity: 0.78,
  });
  const ringGeo = new THREE.RingGeometry(0.2, 0.34, 16);
  const ringMat = new THREE.MeshBasicMaterial({
    color: burstColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.0,
  });

  const missiles = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(missileGeo, missileMat);
    const ring = new THREE.Mesh(ringGeo, ringMat.clone());
    const x = -8 + i * 3.2 + (i % 2) * 0.6;
    const z = -4.5 - (i % 3) * 1.2;
    m.position.set(x, 4 + (i % 3) * 1.8, z);
    m.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.18;
    ring.position.set(x, 1.2, z);
    group.add(m, ring);
    missiles.push({
      mesh: m,
      ring,
      vx: -Math.sin(m.rotation.z) * 1.2,
      vy: -(1.2 + (i % 3) * 0.35),
      burstAge: 1,
    });
  }

  return {
    update(dt, t) {
      for (const f of formations) {
        f.position.x += f.userData.vx * dt;
        f.position.y += f.userData.vy * dt;
        if (f.position.x > 11) f.position.x = -11;
        if (f.position.x < -11) f.position.x = 11;
        if (f.position.y > 7.2) f.position.y = -0.2;
        const pulse = 1 + Math.sin(t * 3.2 + f.userData.phase) * 0.08;
        f.scale.setScalar(pulse);
      }

      for (const ms of missiles) {
        ms.mesh.position.x += ms.vx * dt;
        ms.mesh.position.y += ms.vy * dt;
        if (ms.mesh.position.y < 0.8) {
          ms.ring.position.copy(ms.mesh.position);
          ms.burstAge = 0;
          ms.mesh.position.y = 7.4;
          ms.mesh.position.x = (Math.random() - 0.5) * 17;
        }
        if (ms.burstAge < 1) {
          ms.burstAge = Math.min(1, ms.burstAge + dt * 1.8);
          ms.ring.scale.setScalar(0.5 + ms.burstAge * 3.2);
          ms.ring.material.opacity = (1 - ms.burstAge) * 0.8;
        }
      }
    },
    onThemeChange(nextPalette) {
      cellMat.emissiveIntensity = nextPalette.isLight ? 0.45 : 0.85;
    },
  };
}
