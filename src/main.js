import * as THREE from 'three';
import { creatures, makeCreature } from './creatures.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const defaults = { nectar: 0, bond: 0, caught: [], tapPower: 1, autoRate: 0, encounter: 0, tapLevel: 0, autoLevel: 0 };
let state = { ...defaults };
let toastTimer;
let saveTimer;
let saveQueue = Promise.resolve();
let authenticated = false;
let currentCreature = creatures[state.encounter % creatures.length];
const $ = (id) => document.getElementById(id);

function save() {
  if (!authenticated) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const snapshot = { ...state, caught: state.caught.map((entry) => ({ ...entry })) };
    saveQueue = saveQueue.catch(() => {}).then(async () => {
      const response = await fetch('/api/progress', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(snapshot),
      });
      if (response.status === 401) {
        authenticated = false;
        window.location.assign('/');
        return;
      }
      if (!response.ok) throw new Error('Could not save your field journal.');
    }).catch((error) => showToast(error.message));
  }, 250);
}

function setAuthStatus(message, isError = false) {
  const status = $('auth-status');
  status.textContent = message;
  status.classList.toggle('error', isError);
}

function showSignIn(message, isError = false) {
  authenticated = false;
  $('game-app').hidden = true;
  $('auth-screen').hidden = false;
  setAuthStatus(message, isError);
}

function setupProviderButtons(providers) {
  const enabled = new Set(providers.filter((provider) => provider.enabled).map((provider) => provider.id));
  document.querySelectorAll('.provider-button').forEach((button) => {
    const provider = button.dataset.provider;
    if (enabled.has(provider)) {
      button.href = `/auth/${provider}`;
      button.removeAttribute('aria-disabled');
      button.removeAttribute('tabindex');
    } else {
      button.removeAttribute('href');
      button.setAttribute('aria-disabled', 'true');
      button.tabIndex = -1;
    }
  });
  if (enabled.size === 0) {
    setAuthStatus('Sign-in providers are not configured yet. Add the provider credentials to .env to enable sign-in.', true);
  } else {
    setAuthStatus('Choose a provider to continue.');
  }
}

function startGame(session) {
  state = { ...defaults, ...session.progress, caught: session.progress?.caught || [] };
  currentCreature = creatures[state.encounter % creatures.length];
  $('account-name').textContent = session.user.email || session.user.displayName;
  $('auth-screen').hidden = true;
  $('game-app').hidden = false;
  authenticated = true;
  renderUI();
  setupScene();
}

async function boot() {
  const providerResponse = await fetch('/api/auth/providers', { credentials: 'same-origin' });
  if (!providerResponse.ok) throw new Error('The sign-in service is unavailable.');
  const { providers } = await providerResponse.json();
  setupProviderButtons(providers);

  const authError = new URLSearchParams(window.location.search).get('authError');
  if (authError) {
    const messages = {
      cancelled: 'Sign-in was cancelled. You can try again.',
      callback: 'Sign-in could not be completed. Please try again.',
      expired: 'That sign-in link expired. Please start again.',
      'not-configured': 'That sign-in provider is not configured yet.',
      provider: 'Could not connect to that provider. Please try again.',
    };
    setAuthStatus(messages[authError] || 'Sign-in failed. Please try again.', true);
    window.history.replaceState({}, '', '/');
  }

  const sessionResponse = await fetch('/api/auth/session', { credentials: 'same-origin' });
  if (!sessionResponse.ok) throw new Error('Could not check your account session.');
  const session = await sessionResponse.json();
  if (!session.authenticated) {
    $('auth-screen').hidden = false;
    return;
  }
  startGame(session);
}
    function costTap() { return Math.floor(18 * Math.pow(1.65, state.tapLevel)); }
    function costAuto() { return Math.floor(35 * Math.pow(1.75, state.autoLevel)); }
    function showToast(message) {
      const toast = $('toast'); toast.textContent = message; toast.classList.add('show');
      clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 1900);
    }

    function renderUI() {
      currentCreature = creatures[state.encounter % creatures.length];
      $('nectar').textContent = Math.floor(state.nectar).toLocaleString();
      $('species').textContent = currentCreature.species;
      $('creature-name').textContent = currentCreature.name;
      $('creature-habitat').textContent = currentCreature.habitat;
      $('bond-count').textContent = `${Math.min(state.bond, currentCreature.need)} / ${currentCreature.need}`;
      $('bond-fill').style.width = `${Math.min(100, state.bond / currentCreature.need * 100)}%`;
      $('tap-power').textContent = `+${state.tapPower}`;
      $('caught-count').textContent = state.caught.length;
      $('nav-caught').textContent = String(state.caught.length).padStart(2, '0');
      $('discovery-count').textContent = `${new Set(state.caught.map((entry) => entry.name)).size} / 6`;
      $('journal-fill').style.width = `${Math.min(100, state.caught.length / 6 * 100)}%`;
      $('bond-strength').textContent = state.caught.length ? `${Math.min(99, 40 + state.caught.length * 8)}%` : '—';
      $('auto-rate').textContent = state.autoRate ? `${state.autoRate} / SEC` : 'OFF';
      $('tap-upgrade-desc').textContent = `Lure power +${state.tapPower + 1}`;
      $('auto-upgrade-desc').textContent = `Auto lure · ${state.autoRate + 1} / sec`;
      $('buy-tap').textContent = `${costTap()} ✳`;
      $('buy-auto').textContent = `${costAuto()} ✳`;
      $('buy-tap').disabled = state.nectar < costTap();
      $('buy-auto').disabled = state.nectar < costAuto();
      $('next-upgrade').textContent = `${Math.min(costTap(), costAuto())} ✳`;
      $('upgrade-level').textContent = String(Math.max(state.tapLevel, state.autoLevel) + 1).padStart(2, '0');
      $('day-count').textContent = String(Math.floor(state.encounter / 3) + 1).padStart(2, '0');
      $('encounter-note').textContent = String(state.encounter + 1).padStart(3, '0');
      $('auto-hint').textContent = state.autoRate ? `Firefly scouts are bringing ${state.autoRate} lure${state.autoRate === 1 ? '' : 's'} each second` : 'A little kindness goes a long way';
      $('team-count').textContent = `${Math.min(3, state.caught.length)} / 3`;
      $('team-list').innerHTML = Array.from({ length: 3 }, (_, index) => {
        const friend = state.caught[state.caught.length - 1 - index];
        return friend ? `<div class="team-slot"><div class="team-avatar">${friend.icon}</div><div><div class="team-name">${friend.name}</div><div class="team-kind">${friend.kind.toUpperCase()} FRIEND</div></div></div>` : `<div class="team-slot"><div class="team-avatar empty">＋</div><div><div class="team-name" style="color:#8c998d">Open field slot</div><div class="team-kind">AWAITING A FRIEND</div></div></div>`;
      }).join('');
      $('tap-label').textContent = state.bond >= currentCreature.need ? 'WELCOME, FRIEND' : 'SEND A LURE';
      save();
    }

    let scene, camera, renderer, creatureGroup, creatureRoot, sceneReady = false;
    let creatureVersion = 0;
    const modelLoader = new GLTFLoader();
    const modelCache = new Map();
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const animatedParts = [];
    const material = (color, roughness = .8) => new THREE.MeshStandardMaterial({ color, roughness });
    function addMesh(parent, geometry, mat, position, scale, rotation) {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.position.set(...position); mesh.scale.set(...scale);
      if (rotation) mesh.rotation.set(...rotation);
      mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
    }

    function disposeLocalCreature(group) {
      group.traverse((object) => {
        if (!object.isMesh) return;
        object.geometry.dispose();
        if (Array.isArray(object.material)) object.material.forEach((mat) => mat.dispose());
        else object.material.dispose();
      });
    }
    function clearCreature() {
      if (!creatureGroup) return;
      creatureRoot.remove(creatureGroup);
      if (!creatureGroup.userData.externalAsset) disposeLocalCreature(creatureGroup);
      animatedParts.length = 0;
    }
    function addFlower(x, z, color, size = 1) {
      const flower = new THREE.Group(); flower.position.set(x, 0, z); flower.scale.setScalar(size);
      const stem = material('#63854c'); const petal = material(color); const center = material('#f4d56d');
      addMesh(flower, new THREE.CylinderGeometry(.025, .04, .5, 6), stem, [0, .25, 0], [1, 1, 1]);
      for (let i = 0; i < 5; i++) { const angle = i * Math.PI * 2 / 5; addMesh(flower, new THREE.SphereGeometry(.12, 10, 8), petal, [Math.cos(angle) * .1, .52, Math.sin(angle) * .1], [.8, .65, .8]); }
      addMesh(flower, new THREE.SphereGeometry(.075, 10, 8), center, [0, .53, 0], [1, 1, 1]); scene.add(flower);
    }
    function addTree(x, z, size = 1) {
      const tree = new THREE.Group(); tree.position.set(x, 0, z); tree.scale.setScalar(size);
      addMesh(tree, new THREE.CylinderGeometry(.2, .32, 2.2, 8), material('#92684c'), [0, 1.1, 0], [1, 1, 1]);
      addMesh(tree, new THREE.SphereGeometry(1, 16, 12), material('#61946a'), [0, 2.6, 0], [1.35, 1.3, 1.15]);
      addMesh(tree, new THREE.SphereGeometry(1, 16, 12), material('#78a976'), [-.55, 2.4, .15], [.82, .82, .8]);
      addMesh(tree, new THREE.SphereGeometry(1, 16, 12), material('#83b47a'), [.55, 2.65, -.12], [.8, .9, .8]);
      scene.add(tree);
    }
    function setupScene() {
      const canvas = $('scene');
      scene = new THREE.Scene(); scene.background = new THREE.Color('#add9dc'); scene.fog = new THREE.Fog('#add9dc', 13, 30);
      camera = new THREE.PerspectiveCamera(36, 1, .1, 80); camera.position.set(0, 3.4, 9.5); camera.lookAt(0, 1.05, 0);
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false }); renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
      scene.add(new THREE.HemisphereLight('#f0fff2', '#628b68', 2.2));
      const sun = new THREE.DirectionalLight('#fff0d0', 3.1); sun.position.set(-4, 9, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -8; sun.shadow.camera.right = 8; sun.shadow.camera.top = 8; sun.shadow.camera.bottom = -8; scene.add(sun);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), material('#7aa76d')); ground.rotation.x = -Math.PI / 2; ground.position.y = -.13; ground.receiveShadow = true; scene.add(ground);
      const hillMat = material('#83b477');
      for (const [x, z, sx, sy, sz] of [[-5,-3,4,1.3,2],[5,-5,4,1.6,2.4],[-7,-9,4,2,2],[7,-10,5,2,2]]) addMesh(scene,new THREE.SphereGeometry(1,24,16),hillMat,[x,-.3,z],[sx,sy,sz]);
      const stage = new THREE.Mesh(new THREE.CircleGeometry(2.15, 64), material('#9cc481')); stage.rotation.x = -Math.PI / 2; stage.position.y = -.105; stage.receiveShadow = true; scene.add(stage);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(2.14, .035, 8, 90), material('#c7d893')); rim.rotation.x = Math.PI / 2; rim.position.y = -.09; scene.add(rim);
      addTree(-4.9, -1.5, 1.25); addTree(4.5, -2.7, 1.35); addTree(-6, -7, 1.7); addTree(6.6, -8, 1.7);
      const rockMat = material('#a6aa8a');
      for (const [x,z,s] of [[-2.9,-1.6,.6],[3.1,-.9,.45],[-3.4,-5,.8],[3.8,-5.7,.7]]) addMesh(scene,new THREE.DodecahedronGeometry(1,0),rockMat,[x,.15,z],[s,.35*s,s*.72],[.2,.3,.1]);
      const flowerColors = ['#f3d16f','#f3a18d','#f2f1d9'];
      for (let i = 0; i < 26; i++) { const angle = i * 2.4; const radius = 2.8 + (i % 5) * .22; addFlower(Math.cos(angle) * radius, Math.sin(angle) * radius - 1, flowerColors[i % flowerColors.length], .6 + (i % 3) * .16); }
      const moteGeo = new THREE.SphereGeometry(.035, 8, 6); const moteMat = new THREE.MeshBasicMaterial({ color: '#fff2b0', transparent: true, opacity: .8 });
      for (let i=0;i<24;i++) { const mote = new THREE.Mesh(moteGeo,moteMat); mote.position.set((Math.random()-.5)*12, .5+Math.random()*3, (Math.random()-.5)*8-1); mote.userData.phase=Math.random()*6.28; scene.add(mote); motes.push(mote); }
      creatureRoot = new THREE.Group(); scene.add(creatureRoot); rebuildCreature();
      resizeObserver = new ResizeObserver(resizeScene); resizeObserver.observe($('scene-wrap')); resizeScene(); sceneReady = true;
      canvas.addEventListener('pointerdown', onCanvasTap);
      renderer.setAnimationLoop(animate);
    }
    const motes = [];
    let resizeObserver;
    function rebuildCreature() {
      const version = ++creatureVersion;
      clearCreature(); creatureGroup = makeCreature(currentCreature, animatedParts); creatureRoot.add(creatureGroup); creatureGroup.scale.setScalar(1); creatureGroup.position.y = -.08;
      if (!currentCreature.modelPath) return;
      const fallbackGroup = creatureGroup;
      const modelPath = currentCreature.modelPath;
      let modelPromise = modelCache.get(modelPath);
      if (!modelPromise) {
        modelPromise = new Promise((resolve, reject) => modelLoader.load(modelPath, resolve, undefined, reject));
        modelCache.set(modelPath, modelPromise);
      }
      modelPromise.then((gltf) => {
        if (version !== creatureVersion || currentCreature.modelPath !== modelPath) return;
        const model = cloneSkinned(gltf.scene);
        model.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(model);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        const modelHeight = size.y > .001 ? size.y : Math.max(size.x, size.z);
        const scale = 2.65 / modelHeight;
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
        const loadedGroup = new THREE.Group();
        loadedGroup.userData.externalAsset = true;
        loadedGroup.userData.hitTargets = [];
        model.traverse((object) => {
          if (!object.isMesh) return;
          object.castShadow = true;
          object.receiveShadow = true;
          loadedGroup.userData.hitTargets.push(object);
        });
        loadedGroup.add(model);
        const hitProxy = new THREE.Mesh(
          new THREE.BoxGeometry(size.x * scale, size.y * scale, size.z * scale),
          new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 })
        );
        hitProxy.position.y = size.y * scale / 2;
        loadedGroup.add(hitProxy);
        loadedGroup.userData.hitTargets.push(hitProxy);
        creatureRoot.remove(fallbackGroup);
        disposeLocalCreature(fallbackGroup);
        creatureGroup = loadedGroup;
        creatureGroup.position.y = -.08;
        creatureRoot.add(creatureGroup);
      }).catch((error) => console.error('Unable to load supplied Squirtle GLB; using procedural fallback.', error));
    }
    function resizeScene() {
      if (!renderer) return;
      const rect = $('scene-wrap').getBoundingClientRect(); renderer.setSize(rect.width, rect.height, false); camera.aspect = rect.width / rect.height; camera.updateProjectionMatrix();
      const mobile = rect.width < 520; camera.position.set(0, mobile ? 3.2 : 3.4, mobile ? 9.1 : 8.6); camera.lookAt(0, 1.05, 0);
    }
    function animate(time) {
      const t = time * .001;
      if (creatureGroup) { creatureGroup.position.y = -.08 + Math.sin(t * 2.1) * .055; creatureGroup.rotation.y = Math.sin(t * .55) * .13; for (const part of animatedParts) { if (part.kind === 'ear') part.mesh.rotation.z = part.sign * (.2 + Math.sin(t * 2.1 + part.sign) * .035); if (part.kind === 'leaf') part.mesh.rotation.z = -.35 + Math.sin(t * 2.6) * .08; if (part.kind === 'arm') part.mesh.rotation.z = part.sign * (.32 + Math.sin(t * 2.1 + part.sign) * .06); if (part.kind === 'tail') part.mesh.rotation.z = -.45 + Math.sin(t * 3) * .16; } }
      for (const mote of motes) { mote.position.y += Math.sin(t + mote.userData.phase) * .0008; mote.position.x += Math.sin(t * .4 + mote.userData.phase) * .0008; }
      renderer.render(scene, camera);
    }
    function onCanvasTap(event) {
      const rect = $('scene').getBoundingClientRect(); pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1; pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const targets = creatureGroup?.userData.hitTargets || [];
      if (raycaster.intersectObjects(targets, false).length) { tapCreature(event.clientX, event.clientY); }
    }
    function tapCreature(x, y, automatic = false) {
      if (state.bond >= currentCreature.need) return;
      state.bond = Math.min(currentCreature.need, state.bond + state.tapPower);
      state.nectar += Math.max(1, Math.floor(state.tapPower / 2));
      renderUI();
      if (!automatic) {
        const rect = $('scene-wrap').getBoundingClientRect();
        const float = document.createElement('span'); float.className = 'click-float'; float.textContent = `+${state.tapPower} bond`; float.style.left = `${x - rect.left}px`; float.style.top = `${y - rect.top}px`; $('scene-wrap').appendChild(float); setTimeout(() => float.remove(), 750);
      }
      if (state.bond >= currentCreature.need) befriendCreature();
    }
    function befriendCreature() {
      const found = currentCreature;
      state.caught.push({ name: found.name, kind: found.kind, icon: found.icon });
      state.nectar += found.reward;
      state.encounter += 1; state.bond = 0;
      renderUI(); rebuildCreature();
      showToast(`${found.name} joined your field journal  ·  +${found.reward} nectar`);
    }
    $('tap-btn').addEventListener('click', () => tapCreature(window.innerWidth / 2, window.innerHeight * .74));
    $('buy-tap').addEventListener('click', () => {
      const cost = costTap(); if (state.nectar < cost) return;
      state.nectar -= cost; state.tapLevel += 1; state.tapPower += 1; renderUI(); showToast(`Lure power increased to ${state.tapPower}`);
    });
    $('buy-auto').addEventListener('click', () => {
      const cost = costAuto(); if (state.nectar < cost) return;
      state.nectar -= cost; state.autoLevel += 1; state.autoRate += 1; renderUI(); showToast(`Firefly scout upgraded  ·  ${state.autoRate} lure / sec`);
    });
    setInterval(() => { if (state.autoRate > 0) { for (let i = 0; i < state.autoRate; i++) tapCreature(0, 0, true); } }, 1000);
    document.querySelectorAll('.nav-item').forEach((item) => item.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach((entry) => entry.classList.remove('active')); item.classList.add('active');
      if (item.textContent.includes('Field journal')) showToast(`${state.caught.length} friend${state.caught.length === 1 ? '' : 's'} recorded in your journal`);
      if (item.textContent.includes('Habitats')) showToast('Three habitats found nearby: grove, ember and tide');
      if (item.textContent.includes('Wild encounter')) showToast('You are exploring the Sunlit Clearing');
    }));
    $('signout-btn').addEventListener('click', async () => {
      clearTimeout(saveTimer);
      await saveQueue.catch(() => {});
      const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      if (response.ok) window.location.assign('/');
      else showToast('Could not sign out. Please try again.');
    });
    boot().catch((error) => {
      showSignIn(error.message || 'The sign-in service is unavailable.', true);
    });
