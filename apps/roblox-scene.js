const THREE_URL = 'https://esm.sh/three@0.180.0';
const ASSETS = new URL('./roblox/assets/', import.meta.url);

export async function createRobloxScene() {
  const THREE = await import(THREE_URL);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(1);
  renderer.setSize(640, 960, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8ec9f4');
  scene.fog = new THREE.Fog('#8ec9f4', 34, 90);
  const camera = new THREE.PerspectiveCamera(51, 2 / 3, 0.1, 110);
  const ambient = new THREE.HemisphereLight('#e8f6ff', '#586d45', 2.0);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight('#fff5df', 2.6);
  sun.position.set(-11, 20, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(768, 768);
  sun.shadow.camera.left = -24;
  sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 28;
  sun.shadow.camera.bottom = -28;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const loader = new THREE.TextureLoader();
  let grass, face, logo, sky;
  try {
    [grass, face, logo, sky] = await Promise.all([
      loader.loadAsync(new URL('grass.jpg', ASSETS).href),
      loader.loadAsync(new URL('face.png', ASSETS).href),
      loader.loadAsync(new URL('roblox-logo.png', ASSETS).href),
      new THREE.CubeTextureLoader().loadAsync([
        'rt', 'lf', 'up', 'dn', 'ft', 'bk',
      ].map(faceName => new URL(`sky-${faceName}.jpg`, ASSETS).href)),
    ]);
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  grass.colorSpace = THREE.SRGBColorSpace;
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(18, 18);
  grass.anisotropy = renderer.capabilities.getMaxAnisotropy();
  face.colorSpace = THREE.SRGBColorSpace;
  logo.colorSpace = THREE.SRGBColorSpace;
  sky.colorSpace = THREE.SRGBColorSpace;
  scene.background = sky;

  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(40, 0.5, 40),
    new THREE.MeshStandardMaterial({ map: grass, color: '#d4efc0', roughness: 1 }),
  );
  ground.position.y = -0.25;
  ground.receiveShadow = true;
  ground.castShadow = true;
  scene.add(ground);

  const studGeometry = new THREE.CylinderGeometry(0.15, 0.15, 0.1, 8);
  const studMaterial = new THREE.MeshStandardMaterial({ color: '#6b9944', roughness: 0.9 });
  const studCount = 15 * 15;
  const studs = new THREE.InstancedMesh(studGeometry, studMaterial, studCount);
  const dummy = new THREE.Object3D();
  let studIndex = 0;
  for (let x = -17.5; x <= 17.5; x += 2.5) {
    for (let z = -17.5; z <= 17.5; z += 2.5) {
      dummy.position.set(x, 0.035, z);
      dummy.updateMatrix();
      studs.setMatrixAt(studIndex++, dummy.matrix);
    }
  }
  studs.count = studIndex;
  studs.receiveShadow = true;
  scene.add(studs);

  const platforms = [{ x: 0, z: 0, top: 0, width: 40, depth: 40 }];
  function addPlatform(x, z, top, width, depth, color, height = 0.7) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({ color, roughness: 0.66, flatShading: true }),
    );
    mesh.position.set(x, top - height / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    platforms.push({ x, z, top, width, depth });
    return mesh;
  }

  addPlatform(0, -8, 1.25, 4.2, 4.2, '#2876e7', 1.25);
  addPlatform(2.1, -13.1, 2.0, 3.5, 3.5, '#ed4b42', 0.7);
  addPlatform(-1.8, -18, 2.8, 3.5, 3.5, '#f4c42f', 0.7);
  addPlatform(0.7, -22.8, 3.6, 3.5, 3.5, '#33a95d', 0.7);
  addPlatform(0, -28, 4.35, 7, 6, '#3679d5', 0.75);

  const archMaterial = new THREE.MeshStandardMaterial({ color: '#ffcf3d', roughness: 0.55 });
  for (const x of [-2.5, 2.5]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.4, 0.45), archMaterial);
    post.position.set(x, 5.55, -29.4);
    post.castShadow = true;
    scene.add(post);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.45, 0.45, 0.45), archMaterial);
  lintel.position.set(0, 6.73, -29.4);
  lintel.castShadow = true;
  scene.add(lintel);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.9, 1),
    new THREE.MeshBasicMaterial({ map: logo, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
  );
  sign.position.set(0, 7.7, -29.1);
  scene.add(sign);

  const avatar = new THREE.Group();
  scene.add(avatar);
  const yellow = new THREE.MeshStandardMaterial({ color: '#ffcf28', roughness: 0.78 });
  const blue = new THREE.MeshStandardMaterial({ color: '#1768de', roughness: 0.75, flatShading: true });
  const green = new THREE.MeshStandardMaterial({ color: '#427c38', roughness: 0.82, flatShading: true });

  function part(parent, geometry, material, position, castShadow = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  part(avatar, new THREE.BoxGeometry(2, 2, 1), blue, [0, 3, 0]);
  const head = part(avatar, new THREE.SphereGeometry(0.5, 20, 14), yellow, [0, 4.5, 0]);
  head.scale.set(2, 1, 1);
  const faceMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.83, 0.83),
    new THREE.MeshBasicMaterial({ map: face, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
  );
  faceMesh.position.set(0, 4.5, 0.51);
  avatar.add(faceMesh);

  const armPivots = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.5, 4, 0);
    avatar.add(pivot);
    part(pivot, new THREE.BoxGeometry(1, 2, 1), yellow, [0, -1, 0]);
    armPivots.push(pivot);
  }
  const legPivots = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.5, 2, 0);
    avatar.add(pivot);
    part(pivot, new THREE.BoxGeometry(1, 2, 1), green, [0, -1, 0]);
    legPivots.push(pivot);
  }

  const player = { x: 0, z: 1, y: 0, vx: 0, vz: 0, vy: 0, grounded: true };
  const look = { yaw: 0, pitch: 0.28 };
  let elapsed = 0;
  const jumpSound = new Audio(new URL('jump.mp3', ASSETS).href);
  jumpSound.volume = 0.22;
  const footstepSound = new Audio(new URL('footsteps.mp3', ASSETS).href);
  footstepSound.volume = 0.13;
  footstepSound.loop = true;
  const canvas = renderer.domElement;
  canvas.className = 'roblox-renderer';
  canvas.style.visibility = 'hidden';
  const stage = document.querySelector('#stage');
  stage?.append(canvas);
  const fitCanvas = () => {
    const screen = document.querySelector('.fullscreen-screen');
    if (!screen || !stage) return;
    const screenRect = screen.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    canvas.style.left = `${screenRect.left - stageRect.left}px`;
    canvas.style.top = `${screenRect.top - stageRect.top}px`;
    canvas.style.width = `${screenRect.width}px`;
    canvas.style.height = `${screenRect.height}px`;
  };
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  function isOn(platform, x, z) {
    return Math.abs(x - platform.x) <= platform.width / 2 + 0.18
      && Math.abs(z - platform.z) <= platform.depth / 2 + 0.18;
  }

  function jump() {
    if (!player.grounded) return;
    player.vy = 7.4;
    player.grounded = false;
    try { jumpSound.currentTime = 0; jumpSound.play().catch(() => {}); } catch {}
  }

  function step(dt, input) {
    elapsed += dt;
    const forwardX = -Math.sin(look.yaw), forwardZ = -Math.cos(look.yaw);
    const rightX = Math.cos(look.yaw), rightZ = -Math.sin(look.yaw);
    let dx = rightX * input.x + forwardX * input.z;
    let dz = rightZ * input.x + forwardZ * input.z;
    const magnitude = Math.hypot(dx, dz);
    if (magnitude > 1) { dx /= magnitude; dz /= magnitude; }
    const speed = 6.5;
    const acceleration = player.grounded ? 11 : 4;
    player.vx += (dx * speed - player.vx) * Math.min(1, acceleration * dt);
    player.vz += (dz * speed - player.vz) * Math.min(1, acceleration * dt);
    player.x += player.vx * dt;
    player.z += player.vz * dt;

    const wasGrounded = player.grounded;
    const previousY = player.y;
    player.grounded = false;
    player.vy -= 19 * dt;
    player.y += player.vy * dt;
    let landedOn = null;
    if (player.vy <= 0) {
      for (const platform of platforms) {
        if (isOn(platform, player.x, player.z)
          && previousY >= platform.top - 0.08
          && player.y <= platform.top) {
          if (!landedOn || platform.top > landedOn.top) landedOn = platform;
        }
      }
    }
    if (wasGrounded && !landedOn) {
      landedOn = platforms.find(platform =>
        Math.abs(previousY - platform.top) < 0.08 && isOn(platform, player.x, player.z));
    }
    if (landedOn) {
      player.y = landedOn.top;
      player.vy = 0;
      player.grounded = true;
    }
    if (player.y < -18) {
      player.x = 0; player.z = 1; player.y = 0;
      player.vx = 0; player.vz = 0; player.vy = 0; player.grounded = true;
    }

    const isMoving = Math.hypot(player.vx, player.vz) > 0.8 && player.grounded;
    avatar.position.set(player.x, player.y, player.z);
    if (isMoving) {
      avatar.rotation.y = Math.atan2(player.vx, player.vz);
      if (footstepSound.paused) footstepSound.play().catch(() => {});
    } else if (!footstepSound.paused) {
      footstepSound.pause();
    }
    const swing = isMoving ? Math.sin(elapsed * 10) * 0.58 : Math.sin(elapsed * 1.6) * 0.025;
    armPivots[0].rotation.x = swing * 0.8;
    armPivots[1].rotation.x = -swing * 0.8;
    legPivots[0].rotation.x = -swing;
    legPivots[1].rotation.x = swing;

    const distance = 12.8;
    const cameraX = player.x + Math.sin(look.yaw) * distance;
    const cameraZ = player.z + Math.cos(look.yaw) * distance;
    const cameraY = player.y + 2.6 + Math.sin(look.pitch) * distance;
    camera.position.lerp(new THREE.Vector3(cameraX, cameraY, cameraZ), 0.14);
    camera.lookAt(player.x, player.y + 2.2, player.z);
  }

  function orbit(dx, dy) {
    look.yaw -= dx * 0.008;
    look.pitch = Math.max(0.08, Math.min(0.72, look.pitch + dy * 0.006));
  }

  return {
    canvas,
    step,
    jump,
    orbit,
    render() {
      renderer.render(scene, camera);
      canvas.style.visibility = 'visible';
    },
    dispose() {
      footstepSound.pause();
      jumpSound.pause();
      window.removeEventListener('resize', fitCanvas);
      canvas.remove();
      scene.traverse(object => {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
        else object.material?.dispose();
      });
      renderer.dispose();
      grass.dispose();
      face.dispose();
      logo.dispose();
      sky.dispose();
    },
  };
}
