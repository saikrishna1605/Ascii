(() => {
  'use strict';

  function createScene3D(canvas) {
    if (!window.THREE || !canvas) return null;

    const THREE = window.THREE;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
    camera.position.set(0, 0.2, 7.2);

    const ambient = new THREE.AmbientLight(0x88aaff, 0.55);
    scene.add(ambient);
    const lightA = new THREE.PointLight(0x00f5d4, 2.4, 40);
    lightA.position.set(-4, 3, 4);
    scene.add(lightA);
    const lightB = new THREE.PointLight(0xff2bd6, 2.1, 40);
    lightB.position.set(4, -2, 3);
    scene.add(lightB);
    const lightC = new THREE.PointLight(0xffe66d, 1.6, 35);
    lightC.position.set(0, 4, -2);
    scene.add(lightC);

    const group = new THREE.Group();
    scene.add(group);

    const solids = [];
    const geos = [
      new THREE.IcosahedronGeometry(0.55, 0),
      new THREE.OctahedronGeometry(0.48, 0),
      new THREE.TorusGeometry(0.42, 0.14, 16, 48),
      new THREE.TetrahedronGeometry(0.58, 0),
      new THREE.TorusKnotGeometry(0.34, 0.1, 80, 12),
    ];
    const colors = [0x00f5d4, 0xff2bd6, 0x7b61ff, 0xffe66d, 0x4cc9f0, 0xff6b6b];

    for (let i = 0; i < 14; i++) {
      const geo = geos[i % geos.length];
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        emissive: colors[i % colors.length],
        emissiveIntensity: 0.35,
        metalness: 0.35,
        roughness: 0.28,
        transparent: true,
        opacity: 0.88,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const angle = (i / 14) * Math.PI * 2;
      const radius = 2.2 + (i % 4) * 0.45;
      mesh.position.set(
        Math.cos(angle) * radius,
        Math.sin(angle * 1.7) * 1.35,
        Math.sin(angle) * radius * 0.55 - 1.2
      );
      mesh.rotation.set(angle, angle * 0.6, 0);
      mesh.userData = {
        spin: 0.25 + (i % 5) * 0.08,
        bob: 0.4 + (i % 3) * 0.15,
        phase: angle,
      };
      group.add(mesh);
      solids.push(mesh);
    }

    const count = 900;
    const positions = new Float32Array(count * 3);
    const pColors = new Float32Array(count * 3);
    const palette = [
      [0, 0.96, 0.83],
      [1, 0.17, 0.84],
      [1, 0.9, 0.43],
      [0.48, 0.38, 1],
      [0.3, 0.79, 0.94],
    ];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 12;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14 - 2;
      const c = palette[i % palette.length];
      pColors[i * 3] = c[0];
      pColors[i * 3 + 1] = c[1];
      pColors[i * 3 + 2] = c[2];
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.045,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(pGeo, pMat);
    scene.add(points);

    let raf = 0;
    let running = true;
    let width = 1;
    let height = 1;

    function resize() {
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    }

    function frame(t) {
      if (!running) return;
      const time = t * 0.001;
      group.rotation.y = time * 0.12;
      group.rotation.x = Math.sin(time * 0.2) * 0.08;

      for (let i = 0; i < solids.length; i++) {
        const mesh = solids[i];
        const d = mesh.userData;
        mesh.rotation.x += d.spin * 0.01;
        mesh.rotation.y += d.spin * 0.013;
        mesh.position.y += Math.sin(time * d.bob + d.phase) * 0.0025;
      }

      points.rotation.y = time * 0.04;
      const arr = points.geometry.attributes.position.array;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] += Math.sin(time + i) * 0.0015;
      }
      points.geometry.attributes.position.needsUpdate = true;

      lightA.position.x = Math.cos(time * 0.5) * 4;
      lightB.position.y = Math.sin(time * 0.4) * 3;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    }

    function start() {
      running = true;
      resize();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    function destroy() {
      stop();
      window.removeEventListener('resize', resize);
      geos.forEach((g) => g.dispose());
      solids.forEach((m) => m.material.dispose());
      pGeo.dispose();
      pMat.dispose();
      renderer.dispose();
    }

    window.addEventListener('resize', resize);
    start();

    return { start, stop, destroy, resize };
  }

  window.createScene3D = createScene3D;
})();
