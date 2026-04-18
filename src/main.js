import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { XRButton } from 'three/addons/webxr/XRButton.js';

const TOOL_DEFS = [
  { id: 'syringe', name: '注射器', key: '1', color: 0x95d8ff },
  { id: 'brush', name: '管腔刷', key: '2', color: 0xe6f26a },
  { id: 'waterJet', name: '水枪', key: '3', color: 0x48c6ef },
  { id: 'enzymeBath', name: '酶洗槽', key: '4', color: 0x7dde92 },
  { id: 'ultrasonic', name: '超声机', key: '5', color: 0xf2d06b },
  { id: 'airGun', name: '气枪', key: '6', color: 0xd7eef4 },
  { id: 'inspectionLight', name: '检查灯', key: '7', color: 0xfff0a3 },
  { id: 'none', name: '无需工具', key: '8', color: 0xb8c1c5 },
];

const TOOL_NAME = new Map(TOOL_DEFS.map((tool) => [tool.id, tool.name]));
const state = {
  procedure: null,
  stepIndex: 0,
  selectedTool: 'none',
  score: 100,
  stepElapsed: 0,
  startedAt: new Date().toISOString(),
  stepStartedAt: null,
  completedSteps: [],
  events: [],
  warnings: [],
  done: false,
  message: '',
  messageIsWarning: false,
  activityUntil: 0,
};

const dom = {
  sceneWrap: document.querySelector('#scene-wrap'),
  xrAnchor: document.querySelector('#xr-button-anchor'),
  toast: document.querySelector('#toast'),
  protocolNote: document.querySelector('#protocol-note'),
  meterFill: document.querySelector('#meter-fill'),
  stepCount: document.querySelector('#step-count'),
  selectedTool: document.querySelector('#selected-tool'),
  score: document.querySelector('#score'),
  stepTitle: document.querySelector('#step-title'),
  stepInstruction: document.querySelector('#step-instruction'),
  stepRisk: document.querySelector('#step-risk'),
  desktopConfirm: document.querySelector('#desktop-confirm'),
  downloadLog: document.querySelector('#download-log'),
  restart: document.querySelector('#restart'),
};

let scene;
let camera;
let renderer;
let controls;
let clock;
let raycaster;
let pointer;
let tempMatrix;
let panelContext;
let panelTexture;
let panelMesh;
let tubeInner;
let tubeOuter;
let confirmTarget;
let hoverObject = null;
let desktopHolding = false;
let panelNeedsUpdate = true;
let toastTimer = 0;
const controllers = [];
const interactiveObjects = [];
const toolStations = [];
const contaminants = [];
const flowDots = [];

loadProcedure().then(() => {
  initScene();
  initTraining();
  renderer.setAnimationLoop(render);
});

async function loadProcedure() {
  const fallback = {
    protocolName: '管腔器械清理 VR 训练流程',
    version: 'fallback',
    safetyNotice: '演示流程。真实清洗消毒必须按厂家 IFU 和本院 SOP 执行。',
    steps: [],
  };

  try {
    const response = await fetch(new URL('../data/procedure.zh-CN.json', import.meta.url));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.procedure = await response.json();
  } catch (error) {
    console.warn('Failed to load procedure JSON, using fallback.', error);
    state.procedure = fallback;
  }
}

function initScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0f12);

  camera = new THREE.PerspectiveCamera(62, 1, 0.01, 80);
  camera.position.set(0, 1.55, 3.55);
  camera.lookAt(0, 1.05, -1.7);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.xr.enabled = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  dom.sceneWrap.appendChild(renderer.domElement);
  dom.xrAnchor.appendChild(
    XRButton.createButton(renderer, {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
    }),
  );

  clock = new THREE.Clock();
  raycaster = new THREE.Raycaster();
  pointer = new THREE.Vector2();
  tempMatrix = new THREE.Matrix4();

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.05, -1.75);
  controls.enableDamping = true;
  controls.maxDistance = 6;
  controls.minDistance = 1.4;

  addLights();
  addRoom();
  addProcedurePanel();
  addTrainingObjects();
  addControllers();
  wireDomEvents();
  onResize();
  window.addEventListener('resize', onResize);
}

function addLights() {
  scene.add(new THREE.HemisphereLight(0xc9fff1, 0x202627, 1.8));

  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(-2, 4, 2);
  scene.add(key);

  const accent = new THREE.PointLight(0xf46666, 2.4, 5);
  accent.position.set(1.8, 1.6, -1.6);
  scene.add(accent);
}

function addRoom() {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshStandardMaterial({ color: 0x161d20, roughness: 0.92, metalness: 0.02 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const grid = new THREE.GridHelper(8, 16, 0x35d0a2, 0x2b3739);
  grid.position.y = 0.003;
  scene.add(grid);

  const table = new THREE.Mesh(
    new THREE.BoxGeometry(3.3, 0.08, 1.05),
    new THREE.MeshStandardMaterial({ color: 0x283235, roughness: 0.82 }),
  );
  table.position.set(0, 0.78, -1.55);
  scene.add(table);

  for (const x of [-1.45, 1.45]) {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.78, 12),
      new THREE.MeshStandardMaterial({ color: 0x3e4a4d, roughness: 0.68 }),
    );
    leg.position.set(x, 0.38, -1.15);
    scene.add(leg);
    const legBack = leg.clone();
    legBack.position.z = -1.95;
    scene.add(legBack);
  }
}

function addProcedurePanel() {
  const canvas = document.createElement('canvas');
  canvas.width = 1400;
  canvas.height = 900;
  panelContext = canvas.getContext('2d');
  panelTexture = new THREE.CanvasTexture(canvas);
  panelTexture.colorSpace = THREE.SRGBColorSpace;

  panelMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.12),
    new THREE.MeshBasicMaterial({ map: panelTexture, transparent: true }),
  );
  panelMesh.position.set(0, 1.78, -2.68);
  scene.add(panelMesh);

  confirmTarget = new THREE.Mesh(
    new THREE.SphereGeometry(0.105, 32, 16),
    new THREE.MeshStandardMaterial({
      color: 0x35d0a2,
      emissive: 0x0e4d3d,
      roughness: 0.36,
      metalness: 0.02,
    }),
  );
  confirmTarget.position.set(1.08, 1.28, -2.35);
  confirmTarget.userData = { kind: 'confirm' };
  interactiveObjects.push(confirmTarget);
  scene.add(confirmTarget);
  scene.add(createTextSprite('确认', { position: [1.08, 1.47, -2.35], width: 360, height: 160 }));
}

function addTrainingObjects() {
  const outerMaterial = new THREE.MeshStandardMaterial({
    color: 0x95d8ff,
    transparent: true,
    opacity: 0.26,
    roughness: 0.25,
    metalness: 0.03,
  });
  tubeOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.35, 48, 1, true), outerMaterial);
  tubeOuter.rotation.z = Math.PI / 2;
  tubeOuter.position.set(0, 1.04, -1.55);
  scene.add(tubeOuter);

  tubeInner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 2.18, 36),
    new THREE.MeshStandardMaterial({ color: 0x8b3e37, roughness: 0.5 }),
  );
  tubeInner.rotation.z = Math.PI / 2;
  tubeInner.position.copy(tubeOuter.position);
  scene.add(tubeInner);

  const target = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, 2.55, 32, 1, true),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  target.rotation.z = Math.PI / 2;
  target.position.copy(tubeOuter.position);
  target.userData = { kind: 'lumen' };
  interactiveObjects.push(target);
  scene.add(target);

  addContaminants();
  addFlowDots();
  addToolStations();
}

function addContaminants() {
  const material = new THREE.MeshStandardMaterial({
    color: 0xf46666,
    emissive: 0x260707,
    roughness: 0.72,
  });

  for (let i = 0; i < 46; i += 1) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.025 + (i % 4) * 0.004, 10, 8), material);
    const t = i / 45;
    const angle = i * 2.37;
    dot.position.set(
      THREE.MathUtils.lerp(-1.03, 1.03, t),
      1.04 + Math.sin(angle) * 0.052,
      -1.55 + Math.cos(angle) * 0.052,
    );
    contaminants.push(dot);
    scene.add(dot);
  }
}

function addFlowDots() {
  const material = new THREE.MeshBasicMaterial({ color: 0x6ee8c0 });
  for (let i = 0; i < 34; i += 1) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), material);
    dot.visible = false;
    flowDots.push(dot);
    scene.add(dot);
  }
}

function addToolStations() {
  const positions = [
    [-1.44, 0.98, -0.95],
    [-0.98, 0.98, -0.95],
    [-0.52, 0.98, -0.95],
    [-0.06, 0.98, -0.95],
    [0.4, 0.98, -0.95],
    [0.86, 0.98, -0.95],
    [1.32, 0.98, -0.95],
    [1.58, 0.98, -1.55],
  ];

  TOOL_DEFS.forEach((tool, index) => {
    const material = new THREE.MeshStandardMaterial({
      color: tool.color,
      roughness: 0.42,
      metalness: 0.04,
      emissive: 0x000000,
    });
    const geometry =
      tool.id === 'brush'
        ? new THREE.CapsuleGeometry(0.055, 0.28, 6, 12)
        : tool.id === 'waterJet' || tool.id === 'airGun'
          ? new THREE.ConeGeometry(0.085, 0.28, 18)
          : tool.id === 'none'
            ? new THREE.IcosahedronGeometry(0.12, 1)
            : new THREE.BoxGeometry(0.22, 0.16, 0.22);

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...positions[index]);
    mesh.userData = { kind: 'tool', tool: tool.id };
    interactiveObjects.push(mesh);
    scene.add(mesh);

    const label = createTextSprite(`${tool.key} ${tool.name}`, {
      position: [positions[index][0], positions[index][1] + 0.25, positions[index][2]],
      width: 520,
      height: 150,
      fontSize: 52,
    });
    scene.add(label);

    toolStations.push({
      id: tool.id,
      mesh,
      material,
      baseColor: new THREE.Color(tool.color),
      name: tool.name,
    });
  });
}

function addControllers() {
  for (let i = 0; i < 2; i += 1) {
    const controller = renderer.xr.getController(i);
    controller.userData.isSelecting = false;
    controller.addEventListener('selectstart', () => {
      controller.userData.isSelecting = true;
      activateHit(getControllerHit(controller));
    });
    controller.addEventListener('selectend', () => {
      controller.userData.isSelecting = false;
    });
    scene.add(controller);

    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: 0x35d0a2, transparent: true, opacity: 0.78 }),
    );
    line.name = 'aim-line';
    line.scale.z = 3.5;
    controller.add(line);
    controllers.push(controller);
  }
}

function wireDomEvents() {
  renderer.domElement.addEventListener('pointermove', (event) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
  });

  renderer.domElement.addEventListener('click', () => {
    raycaster.setFromCamera(pointer, camera);
    activateHit(firstHit());
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const tool = TOOL_DEFS.find((item) => item.key === event.key);
    if (tool) selectTool(tool.id, 'keyboard');
    if (event.code === 'Space') desktopHolding = true;
    if (event.code === 'Enter' || event.key.toLowerCase() === 'n') confirmStep('keyboard');
    if (event.key.toLowerCase() === 'r') restartTraining();
  });

  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space') desktopHolding = false;
  });

  dom.desktopConfirm.addEventListener('click', () => confirmStep('desktop'));
  dom.downloadLog.addEventListener('click', () => downloadLog());
  dom.restart.addEventListener('click', () => restartTraining());
}

function initTraining() {
  state.startedAt = new Date().toISOString();
  state.stepIndex = 0;
  state.score = 100;
  state.stepElapsed = 0;
  state.selectedTool = 'none';
  state.completedSteps = [];
  state.events = [];
  state.warnings = [];
  state.done = false;
  state.message = '选择正确工具后，在管腔模型上按住扳机执行。';
  state.messageIsWarning = false;
  logEvent('session_start', '训练开始');
  startStep();
}

function startStep() {
  state.stepElapsed = 0;
  state.stepStartedAt = new Date().toISOString();
  const step = currentStep();
  logEvent('step_start', `${step.id}: ${step.title}`);
  setMessage(`开始：${step.title}`, false);
  panelNeedsUpdate = true;
  syncHud();
}

function currentStep() {
  return state.procedure.steps[state.stepIndex] ?? {
    id: 'empty',
    title: '未配置流程',
    instruction: '请检查 data/procedure.zh-CN.json。',
    requiredTool: 'none',
    requiredTarget: 'confirm',
    minSeconds: 0,
    riskNote: '',
  };
}

function selectTool(toolId, source = 'controller') {
  state.selectedTool = toolId;
  logEvent('tool_select', `${source}: ${TOOL_NAME.get(toolId) ?? toolId}`);
  setMessage(`已选择：${TOOL_NAME.get(toolId) ?? toolId}`, false);
  panelNeedsUpdate = true;
  syncHud();
}

function activateHit(hit) {
  if (!hit || !hit.object.userData.kind) return;
  const kind = hit.object.userData.kind;

  if (kind === 'tool') {
    selectTool(hit.object.userData.tool, 'ray');
  } else if (kind === 'confirm') {
    confirmStep('ray');
  }
}

function applyWork(deltaSeconds, source, hit) {
  if (state.done) return;
  const step = currentStep();
  if (step.requiredTarget === 'confirm') {
    warn('confirm-required', '此步骤需要确认。请指向绿色“确认”球并按扳机，或按 Enter。', 0);
    return;
  }

  if (!toolMatches(step)) {
    const required = TOOL_NAME.get(step.requiredTool) ?? step.requiredTool;
    warn(`wrong-tool-${step.id}`, `工具不匹配：本步骤应选择“${required}”。`, 5);
    return;
  }

  if (step.requiredTarget === 'lumen') {
    const isLumen = hit?.object?.userData?.kind === 'lumen' || source === 'desktop';
    if (!isLumen) {
      warn(`wrong-target-${step.id}`, '请把射线对准透明管腔模型，并按住扳机持续执行。', 2);
      return;
    }
  }

  state.stepElapsed = Math.min(step.minSeconds, state.stepElapsed + deltaSeconds);
  state.activityUntil = clock.elapsedTime + 0.15;
  panelNeedsUpdate = true;
  syncHud();

  if (state.stepElapsed >= step.minSeconds) {
    completeStep();
  }
}

function confirmStep(source = 'controller') {
  if (state.done) return;
  const step = currentStep();

  if (!toolMatches(step)) {
    const required = TOOL_NAME.get(step.requiredTool) ?? step.requiredTool;
    warn(`confirm-wrong-tool-${step.id}`, `确认前需要先选择“${required}”。`, 5);
    return;
  }

  if (step.requiredTarget !== 'confirm' && step.minSeconds > 0 && state.stepElapsed < step.minSeconds) {
    warn(`too-early-${step.id}`, '本步骤还没有达到训练计时要求，请继续执行。', 3);
    return;
  }

  logEvent('confirm', `${source}: ${step.id}`);
  completeStep();
}

function completeStep() {
  const step = currentStep();
  const completedAt = new Date().toISOString();
  const started = new Date(state.stepStartedAt).getTime();
  const ended = new Date(completedAt).getTime();

  state.completedSteps.push({
    id: step.id,
    title: step.title,
    startedAt: state.stepStartedAt,
    completedAt,
    secondsInStep: Math.max(0, Math.round((ended - started) / 1000)),
    activeSeconds: Number(state.stepElapsed.toFixed(1)),
    selectedTool: state.selectedTool,
  });
  logEvent('step_complete', `${step.id}: ${step.title}`);

  if (state.stepIndex >= state.procedure.steps.length - 1) {
    finishSession();
    return;
  }

  state.stepIndex += 1;
  startStep();
}

function finishSession() {
  state.done = true;
  logEvent('session_complete', `完成，得分 ${state.score}`);
  setMessage(`训练完成，得分 ${state.score}。可导出 JSON 记录。`, false);
  localStorage.setItem('lumenCleaner.latestLog', JSON.stringify(buildLog()));
  panelNeedsUpdate = true;
  syncHud();
}

function toolMatches(step) {
  return step.requiredTool === 'none' || state.selectedTool === step.requiredTool;
}

function warn(code, message, penalty = 0) {
  const now = performance.now();
  let last = null;
  for (let i = state.warnings.length - 1; i >= 0; i -= 1) {
    if (state.warnings[i].code === code) {
      last = state.warnings[i];
      break;
    }
  }
  if (last && now - last.timeMs < 1800) return;

  if (penalty > 0) state.score = Math.max(0, state.score - penalty);
  state.warnings.push({
    code,
    message,
    penalty,
    stepId: currentStep().id,
    timeMs: now,
    at: new Date().toISOString(),
  });
  logEvent('warning', `${code}: ${message}`);
  setMessage(message, true);
  syncHud();
}

function setMessage(message, isWarning) {
  state.message = message;
  state.messageIsWarning = isWarning;
  dom.toast.textContent = message;
  dom.toast.classList.add('visible');
  toastTimer = performance.now() + 2600;
  panelNeedsUpdate = true;
}

function logEvent(type, detail) {
  state.events.push({
    type,
    detail,
    stepId: currentStep().id,
    at: new Date().toISOString(),
  });
}

function restartTraining() {
  initTraining();
  updateTubeVisuals();
}

function firstHit() {
  const hits = raycaster.intersectObjects(interactiveObjects, false);
  return hits[0] ?? null;
}

function getControllerHit(controller) {
  tempMatrix.identity().extractRotation(controller.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
  return firstHit();
}

function syncHud() {
  const step = currentStep();
  const stepProgress = getStepProgress();
  const totalProgress = getOverallProgress();

  dom.protocolNote.textContent = `${state.procedure.protocolName} / ${state.procedure.version}。${state.procedure.safetyNotice}`;
  dom.meterFill.style.width = `${Math.round(totalProgress * 100)}%`;
  dom.stepCount.textContent = state.done
    ? '完成'
    : `${state.stepIndex + 1} / ${state.procedure.steps.length}`;
  dom.selectedTool.textContent = TOOL_NAME.get(state.selectedTool) ?? state.selectedTool;
  dom.score.textContent = String(state.score);
  dom.stepTitle.textContent = state.done ? '训练完成' : step.title;
  dom.stepInstruction.textContent = state.done
    ? '导出记录后，可按“重新开始”再次训练。'
    : `${step.instruction} ${formatRequirement(step, stepProgress)}`;
  dom.stepRisk.textContent = step.riskNote || state.procedure.safetyNotice;
}

function formatRequirement(step, stepProgress) {
  if (step.requiredTarget === 'confirm') {
    return `需要确认；工具要求：${TOOL_NAME.get(step.requiredTool) ?? step.requiredTool}。`;
  }
  const required = TOOL_NAME.get(step.requiredTool) ?? step.requiredTool;
  return `工具要求：${required}；进度：${Math.round(stepProgress * 100)}%。`;
}

function getStepProgress() {
  const step = currentStep();
  if (state.done) return 1;
  if (!step.minSeconds) return 0;
  return THREE.MathUtils.clamp(state.stepElapsed / step.minSeconds, 0, 1);
}

function getOverallProgress() {
  if (!state.procedure.steps.length) return 0;
  if (state.done) return 1;
  return THREE.MathUtils.clamp(
    (state.stepIndex + getStepProgress()) / state.procedure.steps.length,
    0,
    1,
  );
}

function updatePanelTexture() {
  if (!panelNeedsUpdate) return;
  panelNeedsUpdate = false;

  const ctx = panelContext;
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const step = currentStep();
  const progress = getStepProgress();
  const overall = getOverallProgress();
  ctx.clearRect(0, 0, width, height);

  roundRect(ctx, 0, 0, width, height, 40, '#121719');
  ctx.fillStyle = '#35d0a2';
  ctx.font = '700 44px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('管腔器械清理训练', 58, 80);

  ctx.fillStyle = '#eef5f1';
  ctx.font = '800 66px "PingFang SC", "Microsoft YaHei", sans-serif';
  wrapText(ctx, state.done ? '训练完成' : step.title, 58, 165, width - 116, 74, 2);

  ctx.fillStyle = '#cad7d1';
  ctx.font = '40px "PingFang SC", "Microsoft YaHei", sans-serif';
  wrapText(
    ctx,
    state.done ? '可在右侧面板导出 JSON 训练记录。' : step.instruction,
    58,
    285,
    width - 116,
    54,
    4,
  );

  ctx.fillStyle = state.messageIsWarning ? '#ffd9d9' : '#dffaf0';
  ctx.font = '700 38px "PingFang SC", "Microsoft YaHei", sans-serif';
  wrapText(ctx, state.message, 58, 542, width - 116, 50, 2);

  drawMeter(ctx, 58, 675, width - 116, 38, overall, '#273033', '#35d0a2');
  drawMeter(ctx, 58, 760, width - 116, 30, progress, '#273033', '#f46666');

  ctx.fillStyle = '#9fb0aa';
  ctx.font = '34px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`步骤 ${state.done ? state.procedure.steps.length : state.stepIndex + 1}/${state.procedure.steps.length}`, 58, 655);
  ctx.fillText(`本步进度`, 58, 745);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#eef5f1';
  ctx.font = '700 38px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`工具：${TOOL_NAME.get(state.selectedTool) ?? state.selectedTool}`, width - 58, 655);
  ctx.fillText(`得分：${state.score}`, width - 58, 745);
  ctx.textAlign = 'left';

  panelTexture.needsUpdate = true;
}

function updateTubeVisuals() {
  const overall = getOverallProgress();
  tubeInner.material.color.lerpColors(new THREE.Color(0x8b3e37), new THREE.Color(0x4ed6a8), overall);
  tubeOuter.material.opacity = 0.24 + overall * 0.2;

  contaminants.forEach((dot, index) => {
    const threshold = index / contaminants.length;
    dot.visible = threshold > overall;
    const scale = THREE.MathUtils.clamp(1.25 - overall * 1.1, 0.3, 1.25);
    dot.scale.setScalar(scale);
  });

  confirmTarget.material.emissiveIntensity = currentStep().requiredTarget === 'confirm' && !state.done ? 1.2 : 0.35;
}

function updateToolVisuals() {
  toolStations.forEach((station) => {
    const selected = state.selectedTool === station.id;
    const hovered = hoverObject === station.mesh;
    station.material.color.copy(station.baseColor);
    station.material.emissive.setHex(selected ? 0x0c6b55 : hovered ? 0x422323 : 0x000000);
    station.mesh.scale.setScalar(selected ? 1.18 : hovered ? 1.08 : 1);
  });
}

function updateFlowDots() {
  const active = clock.elapsedTime < state.activityUntil;
  const cleanColor = state.selectedTool === 'airGun' ? 0xd7eef4 : state.selectedTool === 'waterJet' ? 0x48c6ef : 0x6ee8c0;

  flowDots.forEach((dot, index) => {
    dot.visible = active;
    dot.material.color.setHex(cleanColor);
    if (!active) return;
    const t = (clock.elapsedTime * 1.35 + index / flowDots.length) % 1;
    const angle = index * 2.4 + clock.elapsedTime * 8;
    dot.position.set(
      THREE.MathUtils.lerp(-1.08, 1.08, t),
      1.04 + Math.sin(angle) * 0.045,
      -1.55 + Math.cos(angle) * 0.045,
    );
  });
}

function render() {
  const deltaSeconds = Math.min(clock.getDelta(), 0.08);
  controls.update();

  if (performance.now() > toastTimer) {
    dom.toast.classList.remove('visible');
  }

  hoverObject = null;
  controllers.forEach((controller) => {
    const hit = getControllerHit(controller);
    if (hit?.object) hoverObject = hit.object;
    if (controller.userData.isSelecting) {
      applyWork(deltaSeconds, 'controller', hit);
    }
  });

  if (desktopHolding) {
    applyWork(deltaSeconds, 'desktop', { object: { userData: { kind: 'lumen' } } });
  }

  updatePanelTexture();
  updateTubeVisuals();
  updateToolVisuals();
  updateFlowDots();
  renderer.render(scene, camera);
}

function buildLog() {
  return {
    protocolName: state.procedure.protocolName,
    protocolVersion: state.procedure.version,
    safetyNotice: state.procedure.safetyNotice,
    startedAt: state.startedAt,
    exportedAt: new Date().toISOString(),
    completed: state.done,
    score: state.score,
    selectedToolAtExport: state.selectedTool,
    completedSteps: state.completedSteps,
    warnings: state.warnings.map(({ timeMs, ...item }) => item),
    events: state.events,
  };
}

function downloadLog() {
  const log = buildLog();
  const blob = new Blob([JSON.stringify(log, null, 2)], { type: 'application/json;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = `lumen-cleaning-training-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  anchor.click();
  URL.revokeObjectURL(href);
}

function createTextSprite(text, options = {}) {
  const width = options.width ?? 512;
  const height = options.height ?? 180;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  roundRect(ctx, 8, 8, width - 16, height - 16, 22, 'rgba(12, 15, 18, 0.86)');
  ctx.fillStyle = '#eef5f1';
  ctx.font = `800 ${options.fontSize ?? 58}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.position.set(...(options.position ?? [0, 0, 0]));
  sprite.scale.set((options.scaleX ?? 0.56) * (width / 512), (options.scaleY ?? 0.2) * (height / 180), 1);
  return sprite;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const characters = Array.from(text);
  let line = '';
  let lines = 0;

  for (const character of characters) {
    const testLine = line + character;
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      lines += 1;
      line = character;
      if (lines >= maxLines) return;
    } else {
      line = testLine;
    }
  }

  if (line && lines < maxLines) {
    ctx.fillText(line, x, y);
  }
}

function drawMeter(ctx, x, y, width, height, value, background, fill) {
  roundRect(ctx, x, y, width, height, height / 2, background);
  roundRect(ctx, x, y, Math.max(height, width * value), height, height / 2, fill);
}

function roundRect(ctx, x, y, width, height, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
  ctx.fill();
}

function onResize() {
  const width = Math.max(1, dom.sceneWrap.clientWidth);
  const height = Math.max(1, dom.sceneWrap.clientHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
