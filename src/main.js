import * as THREE from 'three';
import gsap from 'gsap';
import { PROFILE, PROJECTS } from './data.js';

// ─── Scene Setup ─────────────────────────────────────────────────────────────
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0808);
scene.fog = new THREE.Fog(0x0a0808, 18, 42);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 1.7, 12);
camera.lookAt(0, 1.7, 0);

// ─── State ────────────────────────────────────────────────────────────────────
const state = {
  phase: 'loading',   // loading | entering | walking | gallery
  playerPos: new THREE.Vector3(0, 1.7, 10),
  playerAngle: 0,
  keys: {},
  doorOpen: false,
  hoveredPanel: null,
  clickableObjects: [],
};

// ─── Textures / Canvas helpers ────────────────────────────────────────────────
function makeCanvasTexture(drawFn, w = 512, h = 512) {
  const cnv = document.createElement('canvas');
  cnv.width = w; cnv.height = h;
  const ctx = cnv.getContext('2d');
  drawFn(ctx, w, h);
  return new THREE.CanvasTexture(cnv);
}

const wallTex = makeCanvasTexture((ctx, w, h) => {
  ctx.fillStyle = '#1a1510';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#252015';
  ctx.lineWidth = 1;
  for (let row = 0; row < h / 32; row++) {
    const y = row * 32;
    const offset = row % 2 === 0 ? 0 : 64;
    for (let x = -64 + offset; x < w; x += 128) {
      ctx.strokeRect(x + 2, y + 2, 124, 28);
    }
  }
});
wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;

const floorTex = makeCanvasTexture((ctx, w, h) => {
  ctx.fillStyle = '#0d0b09';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#1a1510';
  ctx.lineWidth = 1;
  const tile = 64;
  for (let x = 0; x <= w; x += tile) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y <= h; y += tile) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;

const ceilingTex = makeCanvasTexture((ctx, w, h) => {
  ctx.fillStyle = '#0f0d0b';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#191510';
  ctx.lineWidth = 2;
  for (let x = 0; x <= w; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y <= h; y += 128) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
});
ceilingTex.wrapS = ceilingTex.wrapT = THREE.RepeatWrapping;

const woodTex = makeCanvasTexture((ctx, w, h) => {
  ctx.fillStyle = '#3d2b1a';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#4a3520';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (h / 24) * i);
    ctx.lineTo(w, (h / 24) * i + (Math.random() * 8 - 4));
    ctx.stroke();
  }
});

// ─── Gallery Hall ─────────────────────────────────────────────────────────────
const HALL_LENGTH = 50;
const HALL_WIDTH = 8;
const HALL_HEIGHT = 5;
const Z_OFFSET = 12; // so entrance is at z≈11.5

function buildHall() {
  const matWall = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0.05 });
  wallTex.repeat.set(8, 2);
  const matFloor = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.5, metalness: 0.3 });
  floorTex.repeat.set(12, 40);
  const matCeiling = new THREE.MeshStandardMaterial({ map: ceilingTex, roughness: 0.95 });
  ceilingTex.repeat.set(4, 16);

  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(HALL_WIDTH, HALL_LENGTH), matFloor);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.z = -HALL_LENGTH / 2 + Z_OFFSET;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(HALL_WIDTH, HALL_LENGTH), matCeiling);
  ceilMesh.rotation.x = Math.PI / 2;
  ceilMesh.position.set(0, HALL_HEIGHT, -HALL_LENGTH / 2 + Z_OFFSET);
  scene.add(ceilMesh);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(HALL_LENGTH, HALL_HEIGHT), matWall);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-HALL_WIDTH / 2, HALL_HEIGHT / 2, -HALL_LENGTH / 2 + Z_OFFSET);
  scene.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(HALL_LENGTH, HALL_HEIGHT), matWall);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(HALL_WIDTH / 2, HALL_HEIGHT / 2, -HALL_LENGTH / 2 + Z_OFFSET);
  scene.add(rightWall);

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(HALL_WIDTH, HALL_HEIGHT), matWall);
  backWall.position.set(0, HALL_HEIGHT / 2, -HALL_LENGTH + Z_OFFSET);
  scene.add(backWall);

  // Baseboard trims
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2a1e0f, roughness: 0.7 });
  for (const x of [-HALL_WIDTH / 2 + 0.05, HALL_WIDTH / 2 - 0.05]) {
    const btrim = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.25, HALL_LENGTH), trimMat);
    btrim.position.set(x, 0.125, -HALL_LENGTH / 2 + Z_OFFSET);
    scene.add(btrim);
    const ttrim = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.15, HALL_LENGTH), trimMat);
    ttrim.position.set(x, HALL_HEIGHT - 0.075, -HALL_LENGTH / 2 + Z_OFFSET);
    scene.add(ttrim);
  }

  // Ceiling light strips
  const stripMat = new THREE.MeshStandardMaterial({ color: 0xfff4e0, emissive: 0xfff4e0, emissiveIntensity: 1 });
  for (let z = 6; z > -HALL_LENGTH + Z_OFFSET + 4; z -= 8) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.05, 0.4), stripMat);
    strip.position.set(0, HALL_HEIGHT - 0.05, z);
    scene.add(strip);
    const light = new THREE.SpotLight(0xfff4e0, 2, 9, Math.PI / 4.5, 0.5);
    light.position.set(0, HALL_HEIGHT - 0.1, z);
    light.target.position.set(0, 0, z);
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    scene.add(light, light.target);
  }
}

// ─── Entrance Door ─────────────────────────────────────────────────────────────
const doorPivot = new THREE.Group();

function buildDoor() {
  const doorMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8, metalness: 0.1 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1a1208, roughness: 0.9 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a1510, roughness: 0.9 });

  // Door frame pillars + header
  const header = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 0.35), frameMat);
  header.position.set(0, 3.3, 11.5);
  scene.add(header);
  for (const x of [-1.5, 1.5]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.5, 0.35), frameMat);
    pillar.position.set(x, 1.65, 11.5);
    scene.add(pillar);
  }

  // Front wall panels beside door
  for (const [x, w] of [[-3.5, 1.3], [3.5, 1.3]]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w, HALL_HEIGHT, 0.35), wallMat);
    panel.position.set(x, HALL_HEIGHT / 2, 11.5);
    scene.add(panel);
  }
  const topPanel = new THREE.Mesh(new THREE.BoxGeometry(HALL_WIDTH, HALL_HEIGHT - 3.4, 0.35), wallMat);
  topPanel.position.set(0, HALL_HEIGHT - (HALL_HEIGHT - 3.4) / 2, 11.5);
  scene.add(topPanel);

  // Door panel (pivot at left edge)
  doorPivot.position.set(-1.4, 0, 11.5);
  scene.add(doorPivot);

  const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 0.08), doorMat);
  door.position.set(1.3, 1.6, 0);
  door.castShadow = true;
  doorPivot.add(door);

  // Decorative recessed panels on door
  const recMat = new THREE.MeshStandardMaterial({ color: 0x2a1a0a, roughness: 0.85 });
  for (const y of [2.4, 0.8]) {
    const rec = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.1, 0.04), recMat);
    rec.position.set(1.3, y, 0.05);
    doorPivot.add(rec);
  }

  // Door handle
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xc8a040, roughness: 0.3, metalness: 0.9 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.18, 12), handleMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(2.3, 1.5, 0.07);
  doorPivot.add(handle);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.06), handleMat);
  plate.position.set(2.3, 1.5, 0.04);
  doorPivot.add(plate);
}

// ─── Profile Section ──────────────────────────────────────────────────────────
function buildProfileSection() {
  const profileTex = makeCanvasTexture((ctx, w, h) => {
    // Background
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#100c08');
    grad.addColorStop(1, '#0a0808');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Gold border
    ctx.strokeStyle = '#c8a96e';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.strokeStyle = '#c8a96e44';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    // Photo circle
    const cx = w / 2, cy = h * 0.33;
    ctx.beginPath();
    ctx.arc(cx, cy, 120, 0, Math.PI * 2);
    ctx.fillStyle = '#1e1810';
    ctx.fill();
    ctx.strokeStyle = '#c8a96e';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Silhouette
    ctx.fillStyle = '#2e2418';
    ctx.beginPath();
    ctx.arc(cx, cy - 15, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy + 58, 80, 62, 0, 0, Math.PI);
    ctx.fill();

    // Name
    ctx.fillStyle = '#c8a96e';
    ctx.font = 'bold 60px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(PROFILE.name, cx, h * 0.62);

    // Title bar
    ctx.fillStyle = '#c8a96e22';
    ctx.fillRect(w * 0.2, h * 0.655, w * 0.6, 2);
    ctx.fillStyle = '#a08060';
    ctx.font = 'italic 28px Georgia, serif';
    ctx.fillText(PROFILE.title, cx, h * 0.71);

    // Bio
    ctx.fillStyle = '#c0a888';
    ctx.font = '22px Georgia, serif';
    const lines = PROFILE.bio.split('\n');
    lines.forEach((line, i) => ctx.fillText(line.trim(), cx, h * 0.78 + i * 32));
  }, 1024, 1024);

  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 5.5),
    new THREE.MeshStandardMaterial({ map: profileTex, roughness: 0.7 })
  );
  plane.position.set(0, 2.75, -HALL_LENGTH + Z_OFFSET + 0.5);
  scene.add(plane);

  const glow = new THREE.PointLight(0xc8a040, 1.2, 7);
  glow.position.set(0, 2.75, -HALL_LENGTH + Z_OFFSET + 1.5);
  scene.add(glow);
}

// ─── Project Panels ────────────────────────────────────────────────────────────
const panelZPositions = [-2, -10, -18, -26];
const panelSides = ['left', 'right', 'left', 'right'];

function buildProjectPanels() {
  PROJECTS.forEach((project, i) => {
    const side = panelSides[i];
    const z = panelZPositions[i];
    const x = side === 'left' ? -HALL_WIDTH / 2 + 0.15 : HALL_WIDTH / 2 - 0.15;
    const rotY = side === 'left' ? Math.PI / 2 : -Math.PI / 2;

    // Panel artwork
    const panelTex = makeCanvasTexture((ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#181210');
      bg.addColorStop(1, '#0c0908');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Accent stripe
      ctx.fillStyle = project.color;
      ctx.fillRect(0, 0, 7, h);

      // Large faded number
      ctx.fillStyle = project.color + '28';
      ctx.font = 'bold 200px Georgia, serif';
      ctx.textAlign = 'right';
      ctx.fillText(`0${i + 1}`, w - 16, h * 0.67);

      // Title
      ctx.fillStyle = '#f0e6d3';
      ctx.font = 'bold 56px Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(project.title, 40, h * 0.36);

      // Divider
      ctx.fillStyle = project.color + '66';
      ctx.fillRect(40, h * 0.4, 200, 2);

      // Meta
      ctx.fillStyle = project.color;
      ctx.font = '26px Georgia, serif';
      ctx.fillText(project.meta, 40, h * 0.5);

      // Description
      ctx.fillStyle = '#a09080';
      ctx.font = '21px Georgia, serif';
      const desc = project.description.substring(0, 60) + '…';
      ctx.fillText(desc, 40, h * 0.63);

      // Tags
      let tx = 40;
      project.tags.slice(0, 3).forEach(tag => {
        const tagW = ctx.measureText(tag).width + 22;
        ctx.strokeStyle = project.color + '88';
        ctx.lineWidth = 1;
        ctx.strokeRect(tx, h * 0.72, tagW, 30);
        ctx.fillStyle = project.color;
        ctx.font = '17px Georgia, serif';
        ctx.fillText(tag, tx + 11, h * 0.72 + 21);
        tx += tagW + 10;
      });

      // Click hint
      ctx.fillStyle = '#5a4a3a';
      ctx.font = '18px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('[ 클릭하여 자세히 보기 ]', w / 2, h * 0.9);
    }, 768, 512);

    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.1),
      new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.8 })
    );
    panel.position.set(x, 2.1, z);
    panel.rotation.y = rotY;
    panel.userData = { type: 'project', project };
    scene.add(panel);
    state.clickableObjects.push(panel);

    // Frame around panel
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e1408, roughness: 0.7 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.4, 0.07), frameMat);
    frame.position.set(x + (side === 'left' ? 0.04 : -0.04), 2.1, z);
    frame.rotation.y = rotY;
    scene.add(frame);

    // Spotlight on panel
    const spotX = side === 'left' ? x + 1.8 : x - 1.8;
    const spot = new THREE.SpotLight(0xfff0d0, 1.5, 5.5, Math.PI / 6, 0.4);
    spot.position.set(spotX, 4.8, z);
    spot.target.position.set(x, 2.1, z);
    scene.add(spot, spot.target);

    // Caption below panel
    const captionTex = makeCanvasTexture((ctx, w, h) => {
      ctx.fillStyle = project.color;
      ctx.font = 'bold 46px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(project.title, w / 2, h * 0.68);
    }, 512, 100);
    const caption = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 0.45),
      new THREE.MeshStandardMaterial({ map: captionTex, transparent: true, roughness: 0.7 })
    );
    caption.position.set(x + (side === 'left' ? 0.12 : -0.12), 0.9, z);
    caption.rotation.y = rotY;
    scene.add(caption);
  });
}

// ─── Decorative Pedestals ─────────────────────────────────────────────────────
function buildDetails() {
  const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x1a1208, roughness: 0.8, metalness: 0.2 });
  const sphereMat = new THREE.MeshStandardMaterial({ color: 0xc8a040, roughness: 0.25, metalness: 0.85 });
  for (const z of [-5, -13, -21]) {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.8, 16), pedestalMat);
    ped.position.set(0, 0.4, z);
    ped.castShadow = true;
    scene.add(ped);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.16, 32, 32), sphereMat);
    sphere.position.set(0, 1.0, z);
    sphere.castShadow = true;
    scene.add(sphere);
  }
}

// ─── Lighting ─────────────────────────────────────────────────────────────────
function setupLighting() {
  scene.add(new THREE.AmbientLight(0x1a1208, 0.4));
  const entrance = new THREE.PointLight(0xffaa44, 1.8, 9);
  entrance.position.set(0, 3.5, 9);
  scene.add(entrance);
}

// ─── Build World ──────────────────────────────────────────────────────────────
buildHall();
buildDoor();
buildProfileSection();
buildProjectPanels();
buildDetails();
setupLighting();

// ─── Door Animation ───────────────────────────────────────────────────────────
function openDoor() {
  if (state.doorOpen) return;
  state.doorOpen = true;
  gsap.to(doorPivot.rotation, {
    y: -Math.PI * 0.75,
    duration: 1.8,
    ease: 'power2.inOut',
    onComplete: startWalking,
  });
}

function startWalking() {
  state.phase = 'walking';
  const walkTarget = { z: -1.5 };
  gsap.to(walkTarget, {
    z: -1.5,
    duration: 0,
    onStart: () => {
      gsap.to(state.playerPos, {
        z: -1.5,
        duration: 4,
        ease: 'power1.inOut',
        onComplete: () => {
          state.phase = 'gallery';
          document.getElementById('controls-hint').classList.add('visible');
        },
      });
    },
  });
}

// ─── Input ────────────────────────────────────────────────────────────────────
document.addEventListener('keydown', e => { state.keys[e.key] = true; });
document.addEventListener('keyup', e => { state.keys[e.key] = false; });

// ─── Raycaster ────────────────────────────────────────────────────────────────
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
document.addEventListener('mousemove', e => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
});

canvas.addEventListener('click', () => {
  if (state.phase !== 'gallery') return;
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(state.clickableObjects);
  if (hits.length) openProjectOverlay(hits[0].object.userData.project);
});

function openProjectOverlay(project) {
  document.getElementById('proj-title').textContent = project.title;
  document.getElementById('proj-meta').textContent = project.meta;
  document.getElementById('proj-desc').textContent = project.description;
  document.getElementById('proj-tags').innerHTML = project.tags.map(t => `<span class="tech-tag">${t}</span>`).join('');
  document.getElementById('project-overlay').classList.add('active');
}

document.getElementById('close-overlay').addEventListener('click', () => {
  document.getElementById('project-overlay').classList.remove('active');
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.getElementById('project-overlay').classList.remove('active');
});

// ─── Enter Button ─────────────────────────────────────────────────────────────
document.getElementById('enter-btn').addEventListener('click', () => {
  const screen = document.getElementById('loading-screen');
  screen.classList.add('fade-out');
  setTimeout(() => {
    screen.style.display = 'none';
    state.phase = 'entering';
    openDoor();
  }, 1000);
});

// ─── Player Movement ──────────────────────────────────────────────────────────
const MOVE_SPEED = 0.055;
const TURN_SPEED = 0.028;
const BOUNDS_X = HALL_WIDTH / 2 - 0.9;
const BOUNDS_Z_MIN = -HALL_LENGTH + Z_OFFSET + 0.8;
const BOUNDS_Z_MAX = 10.5;

function handleMovement(delta) {
  if (state.phase !== 'gallery') return;
  const spd = MOVE_SPEED * Math.min(delta * 60, 3);
  const turn = TURN_SPEED * Math.min(delta * 60, 3);

  if (state.keys['ArrowLeft'] || state.keys['a'] || state.keys['A']) state.playerAngle += turn;
  if (state.keys['ArrowRight'] || state.keys['d'] || state.keys['D']) state.playerAngle -= turn;

  const forward = new THREE.Vector3(-Math.sin(state.playerAngle), 0, -Math.cos(state.playerAngle));
  if (state.keys['ArrowUp'] || state.keys['w'] || state.keys['W']) state.playerPos.addScaledVector(forward, spd);
  if (state.keys['ArrowDown'] || state.keys['s'] || state.keys['S']) state.playerPos.addScaledVector(forward, -spd);

  state.playerPos.x = Math.max(-BOUNDS_X, Math.min(BOUNDS_X, state.playerPos.x));
  state.playerPos.z = Math.max(BOUNDS_Z_MIN, Math.min(BOUNDS_Z_MAX, state.playerPos.z));
}

// ─── Hover ────────────────────────────────────────────────────────────────────
function updateHover() {
  if (state.phase !== 'gallery') return;
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(state.clickableObjects);
  const hovered = hits.length ? hits[0].object : null;
  if (hovered !== state.hoveredPanel) {
    if (state.hoveredPanel) gsap.to(state.hoveredPanel.scale, { x: 1, y: 1, z: 1, duration: 0.3 });
    if (hovered) {
      gsap.to(hovered.scale, { x: 1.04, y: 1.04, z: 1.04, duration: 0.3 });
      canvas.style.cursor = 'pointer';
    } else {
      canvas.style.cursor = 'default';
    }
    state.hoveredPanel = hovered;
  }
}

// ─── Resize ───────────────────────────────────────────────────────────────────
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ─── Render Loop ──────────────────────────────────────────────────────────────
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  const t = clock.getElapsedTime();

  handleMovement(delta);
  updateHover();

  if (state.phase === 'loading') {
    // stay put
  } else if (state.phase === 'entering' || state.phase === 'walking') {
    camera.position.lerp(state.playerPos, 0.04);
    const ahead = new THREE.Vector3(state.playerPos.x, state.playerPos.y, state.playerPos.z - 5);
    camera.lookAt(ahead);
  } else if (state.phase === 'gallery') {
    camera.position.lerp(state.playerPos, 0.12);
    const lookAt = new THREE.Vector3(
      state.playerPos.x - Math.sin(state.playerAngle) * 5,
      state.playerPos.y + Math.sin(t * 1.2) * 0.006,
      state.playerPos.z - Math.cos(state.playerAngle) * 5,
    );
    camera.lookAt(lookAt);
  }

  renderer.render(scene, camera);
}

animate();
