const CONTENT = (() => {
  if (new URLSearchParams(window.location.search).has("editor-preview")) {
    try {
      const draft = JSON.parse(localStorage.getItem("sonata-content-draft-v1"));
      if (!draft) return window.SONATA_CONTENT;
      const locations = Object.fromEntries(Object.entries(draft.locations || window.SONATA_CONTENT.locations).map(([id, location], index) => {
        const original = window.SONATA_CONTENT.locations[id] || {};
        return [id, {
          ...location,
          mapX: location.mapX ?? original.mapX ?? 38 + (index % 3) * 16,
          mapY: location.mapY ?? original.mapY ?? 38 + Math.floor(index / 3) * 18,
          mapRevealRadius: location.mapRevealRadius ?? original.mapRevealRadius ?? window.SONATA_CONTENT.map?.defaultRevealRadius ?? 18
        }];
      }));
      return { ...window.SONATA_CONTENT, ...draft, map: { ...window.SONATA_CONTENT.map, ...(draft.map || {}) }, locations };
    }
    catch { return window.SONATA_CONTENT; }
  }
  return window.SONATA_CONTENT;
})();
const SAVE_KEY = "sonata-game-progress-v3";

const screens = [...document.querySelectorAll(".screen")];
const toast = document.querySelector("#toast");
const toastMessage = document.querySelector("#toast-message");
const toastAction = document.querySelector("#toast-action");
const soundToggle = document.querySelector("#sound-toggle");
const settingsSound = document.querySelector("#settings-sound");
const settingsMotion = document.querySelector("#settings-motion");
const sceneLayer = document.querySelector("#scene-layer");
const sceneArt = document.querySelector("#scene-art");
const scenePlaceholder = document.querySelector("#scene-placeholder");
const hotspotLayer = document.querySelector("#hotspot-layer");
const clueCard = document.querySelector("#clue-card");
const quillCursor = document.querySelector("#quill-cursor");
const batonCursor = document.querySelector("#baton-cursor");
const panels = [...document.querySelectorAll(".panel-layer")];
const mapPaper = document.querySelector("#map-paper");
const worldMapArt = document.querySelector("#world-map-art");
const mapShroud = document.querySelector("#map-shroud");
const mapPinLayer = document.querySelector("#map-pin-layer");

let audioContext = null;
let activeOscillator = null;
const backgroundMusic = new Audio("assets/ambient-deep-loop.mp3");
backgroundMusic.loop = true;
backgroundMusic.preload = "auto";
backgroundMusic.volume = 0.11;
let pendingCueTimer = null;
let toastTimer = null;
let currentLocation = null;
let currentSceneIndex = 0;
let zoom = 1;
let pan = { x: 0, y: 0 };
let activeTimelineModuleId = null;
let selectedEvidenceIds = new Set();
let mapRevealFrame = null;
let activeComicIndex = 0;
let comicContinuousMode = false;
let legendReturnTarget = null;
let publicationTruthView = false;
let publicationZoom = 1;
let lastLegendHoverAt = 0;

const defaultState = {
  sound: true,
  reduceMotion: false,
  foundClues: [],
  rumorSolved: false,
  correctedRumorModules: [],
  legendJudgments: [],
  dreamUnlocked: false,
  dreamPrompted: false,
  dreamGuidanceSeen: false,
  dreamUpdatePending: false,
  dreamLastKeyCount: 0,
  dreamVisited: false,
  dreamHotspotFound: false,
  dreamFoundForms: [],
  dreamFoundHotspots: [],
  dreamForm: CONTENT.dream.initialForm || "black",
  unlockedComicPages: [],
  comicFinalViewed: false,
  introComplete: false,
  investigationComplete: false,
  readLetters: [],
  anonymousMailUnlocked: false
};

let state = loadState();
// Older saves may have reached the credits via an unavailable comic action.
state.rumorSolved = areAllModulesSolved();
state.investigationComplete = state.investigationComplete && canFinishInvestigation();
state.dreamUpdatePending = state.dreamVisited && hasDreamUpdate();

function loadState() {
  try {
    const loaded = { ...JSON.parse(JSON.stringify(defaultState)), ...JSON.parse(localStorage.getItem(SAVE_KEY) || "{}") };
    if (!Array.isArray(loaded.foundClues)) loaded.foundClues = [];
    if (!Array.isArray(loaded.correctedRumorModules)) loaded.correctedRumorModules = [];
    if (!Array.isArray(loaded.legendJudgments)) loaded.legendJudgments = [];
    loaded.correctedRumorModules.forEach((moduleId) => {
      if (!loaded.legendJudgments.includes(moduleId)) loaded.legendJudgments.push(moduleId);
    });
    if (!Array.isArray(loaded.dreamFoundForms)) loaded.dreamFoundForms = [];
    if (!Array.isArray(loaded.dreamFoundHotspots)) loaded.dreamFoundHotspots = [];
    if (!Array.isArray(loaded.unlockedComicPages)) loaded.unlockedComicPages = [];
    if (!Array.isArray(loaded.readLetters)) loaded.readLetters = [];
    if (loaded.introComplete && !loaded.readLetters.includes("prologue")) loaded.readLetters.push("prologue");
    loaded.anonymousMailUnlocked = Boolean(loaded.anonymousMailUnlocked);
    return loaded;
  } catch {
    return JSON.parse(JSON.stringify(defaultState));
  }
}

function saveState() {
  state.rumorSolved = areAllModulesSolved();
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  updateProgressUI();
}

function showScreen(id) {
  clearToast();
  screens.forEach((screen) => screen.classList.toggle("is-active", screen.id === id));
}

function clearToast() {
  window.clearTimeout(toastTimer);
  toast.classList.remove("is-visible");
  toastAction.onclick = null;
}

function showToast(message, actionLabel = "", actionHandler = null) {
  if (document.querySelector("#credits-layer").classList.contains("is-open")) return;
  clearToast();
  toastMessage.textContent = message;
  toastAction.hidden = !actionLabel;
  toastAction.textContent = actionLabel;
  if (actionHandler) toastAction.onclick = () => { clearToast(); actionHandler(); };
  toast.classList.add("is-visible");
  toastTimer = window.setTimeout(clearToast, actionLabel ? 6200 : 2500);
}

function ensureAudio() {
  if (!audioContext) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioContext = new AudioContext();
  }
  if (audioContext?.state === "suspended") audioContext.resume();
}

function syncBackgroundMusic() {
  if (!state.sound) {
    backgroundMusic.pause();
    return;
  }
  backgroundMusic.play().catch(() => {
    // Browsers require the first playback to follow a player gesture.
  });
}

function playInkScratch(duration = 0.09, volume = 0.055) {
  if (!state.sound) return;
  ensureAudio();
  if (!audioContext) return;
  const now = audioContext.currentTime;
  const frameCount = Math.max(1, Math.floor(audioContext.sampleRate * duration));
  const buffer = audioContext.createBuffer(1, frameCount, audioContext.sampleRate);
  const samples = buffer.getChannelData(0);
  let last = 0;
  for (let index = 0; index < frameCount; index += 1) {
    const envelope = Math.sin((index / frameCount) * Math.PI);
    last = last * 0.28 + (Math.random() * 2 - 1) * 0.72;
    samples[index] = last * envelope;
  }
  const source = audioContext.createBufferSource();
  const highpass = audioContext.createBiquadFilter();
  const bandpass = audioContext.createBiquadFilter();
  const gain = audioContext.createGain();
  source.buffer = buffer;
  highpass.type = "highpass";
  highpass.frequency.setValueAtTime(520, now);
  bandpass.type = "bandpass";
  bandpass.frequency.setValueAtTime(1850, now);
  bandpass.frequency.linearRampToValueAtTime(2350, now + duration);
  bandpass.Q.setValueAtTime(0.38, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  source.connect(highpass).connect(bandpass).connect(gain).connect(audioContext.destination);
  source.start(now);
  source.stop(now + duration + 0.01);
}

function stopActiveTone() {
  window.clearTimeout(pendingCueTimer);
  pendingCueTimer = null;
  if (!activeOscillator) return;
  try { activeOscillator.stop(); } catch {}
  activeOscillator = null;
}

function playTone(frequency, duration = 0.11, volume = 0.045, bend = 1.006) {
  if (!state.sound) return;
  ensureAudio();
  if (!audioContext) return;
  if (activeOscillator) {
    try { activeOscillator.stop(); } catch {}
  }
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const filter = audioContext.createBiquadFilter();
  const real = new Float32Array([0, 0, 0, 0, 0, 0]);
  const imag = new Float32Array([0, 1, 0.46, 0.24, 0.12, 0.055]);
  oscillator.setPeriodicWave(audioContext.createPeriodicWave(real, imag, { disableNormalization: false }));
  oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(frequency * bend, audioContext.currentTime + duration * 0.42);
  oscillator.frequency.exponentialRampToValueAtTime(frequency, audioContext.currentTime + duration);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1450, audioContext.currentTime);
  filter.Q.setValueAtTime(0.8, audioContext.currentTime);
  gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(volume, audioContext.currentTime + 0.018);
  gain.gain.exponentialRampToValueAtTime(volume * 0.62, audioContext.currentTime + duration * 0.46);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + duration);
  oscillator.connect(filter).connect(gain).connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration + 0.02);
  activeOscillator = oscillator;
  oscillator.addEventListener("ended", () => { if (activeOscillator === oscillator) activeOscillator = null; });
}

function playPizzicato(frequency, volume = 0.032) {
  if (!state.sound) return;
  ensureAudio();
  if (!audioContext) return;
  if (activeOscillator) {
    try { activeOscillator.stop(); } catch {}
  }
  const now = audioContext.currentTime;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const filter = audioContext.createBiquadFilter();
  const real = new Float32Array([0, 0, 0, 0, 0, 0, 0]);
  const imag = new Float32Array([0, 1, 0.72, 0.42, 0.24, 0.12, 0.05]);
  oscillator.setPeriodicWave(audioContext.createPeriodicWave(real, imag));
  oscillator.frequency.setValueAtTime(frequency * 1.008, now);
  oscillator.frequency.exponentialRampToValueAtTime(frequency, now + 0.045);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(2400, now);
  filter.frequency.exponentialRampToValueAtTime(900, now + 0.17);
  filter.Q.setValueAtTime(0.65, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.003);
  gain.gain.exponentialRampToValueAtTime(volume * 0.35, now + 0.055);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
  oscillator.connect(filter).connect(gain).connect(audioContext.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.2);
  activeOscillator = oscillator;
  oscillator.addEventListener("ended", () => { if (activeOscillator === oscillator) activeOscillator = null; });
}

function playHoverCue(kind) {
  stopActiveTone();
  playPizzicato(kind === "key" ? 659.25 : 523.25, kind === "key" ? 0.03 : 0.026);
}

function playConfirmCue() {
  playInkScratch(0.105, 0.052);
}

function playLegendHoverCue() {
  const now = performance.now();
  if (now - lastLegendHoverAt < 240) return;
  lastLegendHoverAt = now;
  playInkScratch(0.055, 0.014);
}

function playLegendUnderlineCue(characterCount = 24) {
  const duration = Math.min(1.05, 0.24 + Math.max(1, characterCount) * 0.018);
  playInkScratch(duration, 0.036);
}

function playTimelineSuccessCue() {
  stopActiveTone();
  playTone(523.25, 0.09, 0.028, 1.002);
  window.setTimeout(() => playTone(659.25, 0.13, 0.03, 1.002), 92);
}

function renderPrologue() {
  const prologue = CONTENT.prologue || {};
  const legend = CONTENT.legend || {};
  const title = CONTENT.title || "琴";
  const subtitle = CONTENT.subtitle || "仪式的和弦";
  document.querySelector("#game-title").textContent = title;
  document.querySelector("#game-subtitle").textContent = subtitle;
  document.title = `${title}：${subtitle}`;
  const sender = prologue.sender || "音乐史系导师";
  const subject = prologue.subject || "关于你提交的研究申请";
  document.querySelector("#mail-summary-sender").textContent = sender;
  document.querySelector("#mail-summary-subject").textContent = subject;
  document.querySelector("#mail-sender").textContent = sender;
  document.querySelector("#mail-subject").textContent = subject;
  document.querySelector("#mail-term").textContent = prologue.term || "秋季学期 · 独立研究许可";
  document.querySelector("#mail-signature").textContent = prologue.signature || sender;
  const paragraphs = String(prologue.body || "你的研究申请已经通过。请从中央档案馆开始调查。").split(/\n\s*\n/).filter(Boolean);
  document.querySelector("#mail-body").innerHTML = paragraphs.map((paragraph) => `<p>${paragraph.replace(/\n/g, "<br>")}</p>`).join("");
  document.querySelector("#legend-eyebrow").textContent = legend.eyebrow || "A LEGEND PASSED DOWN";
  document.querySelector("#legend-title").textContent = legend.title || "关于“琴”的传说";
  document.querySelector("#legend-note").textContent = legend.note || "这只是流传下来的说法。你的调查将从核对它开始。";
  document.querySelector("#enter-map").textContent = legend.action || "记下传说，开始调查";
  renderLegendPassages();
  const legendArt = document.querySelector("#legend-art");
  const legendArtwork = String(legend.artwork || "").trim();
  const legendDisplay = legend.artworkDisplay || {};
  legendArt.classList.toggle("has-image", Boolean(legendArtwork));
  legendArt.style.backgroundImage = legendArtwork ? `url("${legendArtwork.replace(/"/g, "%22")}")` : "";
  legendArt.style.backgroundSize = legendDisplay.fit === "cover" ? "cover" : "contain";
  legendArt.style.backgroundPosition = `${Number(legendDisplay.x ?? 50)}% ${Number(legendDisplay.y ?? 50)}%`;
  legendArt.setAttribute("aria-label", legend.alt || "关于琴的传说形象");
}

function openLegend(returnTarget = null) {
  legendReturnTarget = returnTarget;
  closePanels();
  hideScene();
  const action = document.querySelector("#enter-map");
  action.textContent = returnTarget === "map-screen" ? "返回地图" : returnTarget ? "返回传闻勘误" : (CONTENT.legend?.action || "记下传说，开始调查");
  renderLegendPassages();
  showScreen("legend-screen");
}

function openErrataFromLegend() {
  legendReturnTarget = null;
  showScreen("map-screen");
  openPanel("timeline-panel");
}

function resetMailView() {
  document.querySelector("#mail-inbox").classList.remove("is-read");
  document.querySelector("#mentor-letter").classList.remove("is-open");
  document.querySelector("#mentor-letter").setAttribute("aria-hidden", "true");
}

function openPanel(id) {
  if (id === "history-panel" && !areAllModulesSolved()) return;
  if (id === "comic-panel" && !unlockedPages().length) return;
  if (id === "dream-panel" && !state.dreamUnlocked) return;
  clearToast();
  hideScene();
  document.body.classList.toggle("custom-cursor-active", id === "dream-panel");
  panels.forEach((panel) => {
    const open = panel.id === id;
    if (open) panel.scrollTop = 0;
    panel.classList.toggle("is-open", open);
    panel.setAttribute("aria-hidden", String(!open));
  });
  if (id === "notebook-panel") renderNotebook("records");
  if (id === "timeline-panel") {
    const active = getTimelineModules().find((module) => module.id === activeTimelineModuleId);
    const next = nextReadyModule();
    if (next && (!active || !isModuleUnlocked(active) || isModuleSolved(active.id))) {
      activeTimelineModuleId = next.id;
      selectedEvidenceIds.clear();
    }
    renderTimeline();
  }
  if (id === "dream-panel") renderDream();
  if (id === "comic-panel") renderComics();
  if (id === "history-panel") renderHistory();
}

function closePanels() {
  clearToast();
  panels.forEach((panel) => {
    panel.classList.remove("is-open");
    panel.setAttribute("aria-hidden", "true");
  });
  document.body.classList.remove("custom-cursor-active");
}

function getAllClues() {
  return Object.entries(CONTENT.locations).flatMap(([locationId, location]) =>
    getScenes(location).flatMap((scene) => scene.hotspots.map((clue) => ({ ...clue, locationId, locationName: location.name, sceneTitle: scene.title })))
  );
}

function getScenes(location) {
  return location.scenes || [{ id: `${location.name}-scene`, title: location.sceneTitle, artwork: location.artwork, placeholderTone: location.placeholderTone, hotspots: location.hotspots || [] }];
}

function getTimelineModules() {
  return CONTENT.rumorModules || [];
}

function getLegendParagraphs() {
  return String(CONTENT.legend?.body || "").split(/\n\s*\n/).map((item) => item.trim()).filter(Boolean);
}

function getLegendClaims() {
  const paragraphs = getLegendParagraphs();
  return getTimelineModules().map((module, index) => ({
    module,
    excerpt: String(module.legendExcerpt || paragraphs[index] || "").trim()
  })).filter((item) => item.excerpt);
}

function isLegendJudged(moduleId) {
  return state.legendJudgments.includes(moduleId);
}

function areAllLegendClaimsFound() {
  const modules = getTimelineModules();
  return modules.length > 0 && modules.every((module) => isLegendJudged(module.id));
}

function getErrataEvidenceIds() {
  return [...new Set(getTimelineModules().flatMap((module) => module.evidenceIds || []))];
}

function isModuleUnlocked(module) {
  return isLegendJudged(module.id)
    && getKeyCount() >= Number(module.requiredKeyClues || 0)
    && (module.evidenceIds || []).every((id) => state.foundClues.includes(id));
}

function nextReadyModule() {
  return getTimelineModules().find((module) => !isModuleSolved(module.id) && isModuleUnlocked(module));
}

function moduleLockReason(module) {
  if (!isLegendJudged(module.id)) return "尚未标记这处疑点";
  const missing = (module.evidenceIds || []).filter((id) => !state.foundClues.includes(id)).length;
  if (missing) return `还缺 ${missing} 条对应记录`;
  const needed = Number(module.requiredKeyClues || 0) - getKeyCount();
  return needed > 0 ? `还需 ${needed} 条关键线索` : "";
}

function explainModuleLock(module) {
  if (!isLegendJudged(module.id)) {
    showToast("请先在传说中标记这处疑点。", "重读传说", () => openLegend("timeline-panel"));
  } else {
    showToast(moduleLockReason(module));
  }
}

function markLegendClaim(moduleId) {
  if (isLegendJudged(moduleId)) {
    showToast("这处疑点已经记入传闻勘误。");
    return;
  }
  const firstJudgment = state.legendJudgments.length === 0;
  state.legendJudgments.push(moduleId);
  saveState();
  const selectedClaim = getLegendClaims().find((claim) => claim.module.id === moduleId);
  playLegendUnderlineCue(selectedClaim?.excerpt.length || 24);
  renderLegendPassages(moduleId);

  const actionLabel = state.introComplete ? "前往勘误" : "";
  const actionHandler = state.introComplete ? openErrataFromLegend : null;
  if (areAllLegendClaimsFound()) {
    showToast("【传说文本已全部搜索完毕】所有可疑之处均已记入传闻勘误，仍需史料加以验证。", actionLabel, actionHandler);
  } else if (firstJudgment) {
    showToast("【传闻勘误已解锁】已将第一处疑点记入调查。", actionLabel, actionHandler);
  } else {
    showToast(`【发现一处疑点】传说搜索进度 ${state.legendJudgments.length} / ${getTimelineModules().length}`);
  }
}

function markLegendMiss(event, paragraph) {
  if (event.target.closest(".legend-claim")) return;
  const rect = paragraph.getBoundingClientRect();
  const mark = document.createElement("i");
  mark.className = "legend-miss-mark";
  mark.setAttribute("aria-hidden", "true");
  mark.style.left = `${Math.max(4, Math.min(rect.width - 58, event.clientX - rect.left - 24))}px`;
  mark.style.top = `${Math.max(8, Math.min(rect.height - 8, event.clientY - rect.top + 3))}px`;
  paragraph.appendChild(mark);
  playInkScratch(0.14, 0.026);
  showToast("这段文字暂时无法列为疑点。");
  window.setTimeout(() => mark.remove(), state.reduceMotion ? 80 : 720);
}

function renderLegendPassages(animatedModuleId = "") {
  const body = document.querySelector("#legend-body");
  const status = document.querySelector("#legend-search-status");
  if (!body || !status) return;
  const paragraphs = getLegendParagraphs();
  const claims = getLegendClaims();
  body.innerHTML = "";
  quillCursor?.classList.remove("is-poised");

  paragraphs.forEach((paragraph) => {
    const element = document.createElement("p");
    element.className = "legend-passage";
    element.addEventListener("click", (event) => markLegendMiss(event, element));
    const matches = claims.map((claim) => ({
      ...claim,
      start: paragraph.indexOf(claim.excerpt)
    })).filter((claim) => claim.start >= 0).sort((a, b) => a.start - b.start || b.excerpt.length - a.excerpt.length);
    let cursor = 0;
    matches.forEach((claim) => {
      if (claim.start < cursor) return;
      element.append(document.createTextNode(paragraph.slice(cursor, claim.start)));
      const button = document.createElement("button");
      const judged = isLegendJudged(claim.module.id);
      button.type = "button";
      button.className = "legend-claim";
      button.classList.toggle("is-judged", judged);
      button.classList.toggle("is-inking", judged && claim.module.id === animatedModuleId);
      button.setAttribute("aria-pressed", String(judged));
      button.setAttribute("aria-label", judged ? `${claim.excerpt}，已记为疑点` : claim.excerpt);
      Array.from(claim.excerpt).forEach((character, characterIndex) => {
        const characterMark = document.createElement("span");
        characterMark.className = "legend-ink-char";
        characterMark.setAttribute("aria-hidden", "true");
        characterMark.style.setProperty("--ink-order", characterIndex);
        characterMark.textContent = character === " " ? "\u00a0" : character;
        button.appendChild(characterMark);
      });
      button.addEventListener("pointerenter", () => {
        playLegendHoverCue();
        quillCursor?.classList.add("is-poised");
      });
      button.addEventListener("pointerleave", () => quillCursor?.classList.remove("is-poised"));
      button.addEventListener("click", () => markLegendClaim(claim.module.id));
      element.appendChild(button);
      cursor = claim.start + claim.excerpt.length;
    });
    element.append(document.createTextNode(paragraph.slice(cursor)));
    body.appendChild(element);
  });

  const foundCount = getTimelineModules().filter((module) => isLegendJudged(module.id)).length;
  const total = getTimelineModules().length;
  status.textContent = areAllLegendClaimsFound()
    ? `传说文本已全部搜索完毕 · ${foundCount} / ${total}`
    : `已标记疑点 ${foundCount} / ${total}`;
}

function getComicPages() {
  return CONTENT.comics?.pages || [];
}

function isModuleSolved(moduleId) { return state.correctedRumorModules.includes(moduleId); }
function areAllModulesSolved() {
  const modules = getTimelineModules();
  return modules.length > 0 && modules.every((module) => isModuleSolved(module.id));
}

function canFinishInvestigation() {
  return areAllModulesSolved() && state.anonymousMailUnlocked
    && state.readLetters.includes("anonymous") && isLocationComplete("nameless-island");
}

function clueLabel(clue) {
  if (clue.locationId === "nameless-island") return "终章记录";
  return clue.kind === "key" ? "关键线索" : "补充记录";
}

function getFoundClues() { return getAllClues().filter((clue) => state.foundClues.includes(clue.id)); }
function getKeyCount() { return getFoundClues().filter((clue) => clue.kind === "key").length; }
function getLocationClues(locationId) { return getAllClues().filter((clue) => clue.locationId === locationId); }
function isLocationComplete(locationId) {
  const clues = getLocationClues(locationId);
  return clues.length > 0 && clues.every((clue) => state.foundClues.includes(clue.id));
}
function isLocationUnlocked(locationId, keyCount = getKeyCount()) {
  const location = CONTENT.locations[locationId];
  if (!location) return false;
  if (location.unlockType === "anonymousMail") return isLetterAvailable("anonymous") && state.readLetters.includes("anonymous");
  return keyCount >= (location.requiredKeyClues || 0);
}

function getArchivedLetter(letterId) {
  if (letterId === "prologue") return {
    term: CONTENT.prologue?.term,
    sender: CONTENT.prologue?.sender,
    subject: CONTENT.prologue?.subject,
    body: CONTENT.prologue?.body,
    signature: CONTENT.prologue?.signature
  };
  return CONTENT.correspondence?.[letterId] || null;
}

function isLetterAvailable(letterId) {
  if (letterId === "prologue") return state.introComplete;
  if (letterId === "mentorFollowup") {
    const modules = getTimelineModules();
    const origin = modules.find((module) => module.id === "origin") || modules[0];
    return Boolean(origin && isModuleSolved(origin.id));
  }
  if (letterId === "anonymous") return state.anonymousMailUnlocked && areAllModulesSolved();
  return false;
}

function renderResourceShelf() {
  document.querySelectorAll("[data-letter-id]").forEach((button) => {
    const letterId = button.dataset.letterId;
    const available = isLetterAvailable(letterId);
    button.classList.toggle("is-hidden", !available);
    button.classList.toggle("is-unread", available && !state.readLetters.includes(letterId));
    const status = button.querySelector("small");
    if (status && available) status.textContent = state.readLetters.includes(letterId) ? "已归档 · 点击重读" : "新邮件 · 点击拆阅";
  });
}

function updateCurrentObjective() {
  const title = document.querySelector("#current-objective-title");
  const copy = document.querySelector("#current-objective-copy");
  const note = document.querySelector("#current-objective-note");
  if (!title || !copy || !note) return;
  const action = document.querySelector("#objective-action");
  action.hidden = true;
  action.onclick = null;
  const offer = (label, handler) => {
    action.hidden = false;
    action.textContent = label;
    action.onclick = handler;
  };
  const ready = nextReadyModule();
  if (state.investigationComplete && canFinishInvestigation()) {
    title.textContent = "本阶段调查已完成";
    copy.textContent = "可重读复原稿，或回到地图补全记录。";
    note.textContent = "曲未终。";
    offer("重播片尾", openCredits);
  } else if (ready) {
    title.textContent = "核对传闻";
    copy.textContent = ready.title;
    note.textContent = "对应的调查记录已齐备。";
    offer("前往勘误", openErrataFromLegend);
  } else if (!areAllLegendClaimsFound()) {
    offer("重读传说", () => openLegend("map-screen"));
    title.textContent = "标记传说中的可疑之处";
    copy.textContent = "重读传说正文，点击需要核对的字句。疑点可以在任何阶段继续寻找。";
    note.textContent = "先判断哪里值得怀疑，再寻找能够反驳它的记录。";
  } else if (!areAllModulesSolved()) {
    title.textContent = "收集能够反驳传闻的史料";
    copy.textContent = "调查地图上已经开放的地点。关键记录会自动收入调查簿。";
    note.textContent = "疑点已经留下墨线，但结论仍需证据。";
  } else if (!state.anonymousMailUnlocked) {
    offer("阅读复原稿", () => openPanel("history-panel"));
    title.textContent = "阅读已经复原的历史";
    copy.textContent = "传闻已经逐一更正。阅读完整复原稿，整理本阶段结论。";
    note.textContent = "有些记录，或许只差最后一个注脚。";
  } else if (!state.readLetters.includes("anonymous")) {
    title.textContent = "查阅来历不明的邮件";
    copy.textContent = "资料匣中出现了一封无法核验寄件信息的来信。";
    note.textContent = "信封上没有署名，也没有学院的收发印章。";
  } else if (!isLocationComplete("nameless-island")) {
    title.textContent = "前往无名岛";
    copy.textContent = "依照匿名来信的指引，调查东南外海刚刚显现的地点。";
    note.textContent = "陆地上的记录已经到了尽头。";
  } else {
    offer("返回复原稿", () => openPanel("history-panel"));
    title.textContent = "整理最后的调查记录";
    copy.textContent = "无名岛的发现已经收入调查簿，可以结束本阶段调查。";
    note.textContent = "曲未终。";
  }
}

function openArchivedLetter(letterId) {
  if (!isLetterAvailable(letterId)) return;
  const letter = getArchivedLetter(letterId);
  if (!letter) return;
  const firstRead = !state.readLetters.includes(letterId);
  if (firstRead) state.readLetters.push(letterId);
  if (firstRead) saveState();
  document.querySelector("#archived-letter-term").textContent = letter.term || "CORRESPONDENCE";
  document.querySelector("#archived-letter-subject").textContent = letter.subject || "无主题";
  document.querySelector("#archived-letter-sender").textContent = letter.sender || "未署名";
  document.querySelector("#archived-letter-status").textContent = letterId === "anonymous" ? "未登记 · 请谨慎核验" : "个人研究资料";
  document.querySelector("#archived-letter-signature").textContent = letter.signature || letter.sender || "未署名";
  document.querySelector("#archived-letter-body").innerHTML = String(letter.body || "").split(/\n\s*\n/).filter(Boolean).map((paragraph) => `<p>${paragraph.replace(/\n/g, "<br>")}</p>`).join("");
  const action = document.querySelector("#archived-letter-action");
  action.hidden = letterId !== "anonymous";
  action.dataset.letterAction = letterId;
  if (letterId === "anonymous" && firstRead) {
    renderMapPins();
    updateProgressUI();
  }
  openPanel("letter-panel");
}

function unlockedPages() {
  return getComicPages().filter((page) => state.unlockedComicPages.includes(page.id));
}

function canReadContinuously() {
  const pages = getComicPages();
  return pages.length > 0 && pages.every((page) => state.unlockedComicPages.includes(page.id));
}

function comicProgressText() {
  const count = unlockedPages().length;
  const total = getComicPages().length;
  if (!total) return "";
  return canReadContinuously() ? "全部残页已复原，可连续阅读。" : `图像残页已复原 ${count} / ${total}，集齐后可连续阅读。`;
}

function isComicMilestoneComplete(page) {
  const unlock = page.unlock || {};
  if (unlock.type === "rumor") {
    // The concluding page must not appear if the last case was solved out of order.
    if (page === getComicPages().at(-1) && unlock.id === getTimelineModules().at(-1)?.id) return areAllModulesSolved();
    return isModuleSolved(unlock.id);
  }
  if (unlock.type === "location") return isLocationComplete(unlock.id);
  if (unlock.type === "dream") return state.dreamFoundHotspots.includes(unlock.id);
  if (unlock.type === "key") return getKeyCount() >= Number(unlock.count || unlock.id || 0);
  return unlock.type === "always";
}

function syncComicUnlocks() {
  state.unlockedComicPages ||= [];
  const newlyUnlocked = getComicPages().filter((page) => isComicMilestoneComplete(page) && !state.unlockedComicPages.includes(page.id));
  if (!newlyUnlocked.length) return [];
  state.unlockedComicPages.push(...newlyUnlocked.map((page) => page.id));
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  updateProgressUI();
  return newlyUnlocked;
}

function renderMapPins() {
  if (!mapPinLayer) return;
  mapPinLayer.innerHTML = "";
  Object.entries(CONTENT.locations).forEach(([locationId, location], index) => {
    if (location.unlockType === "anonymousMail" && !isLocationUnlocked(locationId)) return;
    const pin = document.createElement("button");
    pin.type = "button";
    pin.className = "map-pin";
    pin.dataset.location = locationId;
    pin.style.left = `${Number(location.mapX ?? 50)}%`;
    pin.style.top = `${Number(location.mapY ?? 50)}%`;
    pin.innerHTML = `<span class="pin-dot"></span><span class="pin-label"><b>${location.name || "未命名地点"}</b><small>等待确认</small></span>`;
    pin.addEventListener("pointerenter", () => {
      if (!isLocationUnlocked(locationId)) return;
      stopActiveTone();
      playPizzicato([523.25, 587.33, 466.16, 659.25][index % 4], .024);
    });
    pin.addEventListener("click", () => openScene(locationId));
    mapPinLayer.appendChild(pin);
  });
}

function drawMapShroud(revealingLocationId = "", revealProgress = 1) {
  if (!mapPaper || !mapShroud) return;
  const rect = mapPaper.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const density = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(rect.width);
  const height = Math.round(rect.height);
  const pixelWidth = Math.round(width * density);
  const pixelHeight = Math.round(height * density);
  if (mapShroud.width !== pixelWidth || mapShroud.height !== pixelHeight) {
    mapShroud.width = pixelWidth;
    mapShroud.height = pixelHeight;
  }
  const context = mapShroud.getContext("2d");
  context.setTransform(density, 0, 0, density, 0, 0);
  context.clearRect(0, 0, width, height);
  const opacity = Math.max(0, Math.min(0.86, Number(CONTENT.map?.shroudOpacity ?? 0.62)));
  const shade = context.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "rgba(16,18,18,0)");
  shade.addColorStop(.13, `rgba(16,18,18,${opacity * .28})`);
  shade.addColorStop(.22, `rgba(16,18,18,${opacity})`);
  shade.addColorStop(.93, `rgba(16,18,18,${opacity})`);
  shade.addColorStop(1, `rgba(16,18,18,${opacity * .18})`);
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "destination-out";
  Object.entries(CONTENT.locations).forEach(([locationId, location]) => {
    if (!isLocationUnlocked(locationId)) return;
    const progress = locationId === revealingLocationId ? revealProgress : 1;
    const baseRadius = Number(location.mapRevealRadius ?? CONTENT.map?.defaultRevealRadius ?? 18) / 100 * width;
    const radius = Math.max(2, baseRadius * Math.max(.04, progress));
    const x = Number(location.mapX ?? 50) / 100 * width;
    const y = Number(location.mapY ?? 50) / 100 * height;
    const glow = context.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, "rgba(0,0,0,1)");
    glow.addColorStop(.58, "rgba(0,0,0,.96)");
    glow.addColorStop(.82, "rgba(0,0,0,.56)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    context.fillStyle = glow;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  });
  context.globalCompositeOperation = "source-over";
}

function queueMapShroud() {
  window.requestAnimationFrame(() => drawMapShroud());
}

function animateMapReveal(locationId) {
  if (!locationId || !isLocationUnlocked(locationId)) return;
  const pin = mapPinLayer?.querySelector(`[data-location="${locationId}"]`);
  pin?.classList.add("is-unlocking");
  if (state.reduceMotion) {
    drawMapShroud();
    window.setTimeout(() => pin?.classList.remove("is-unlocking"), 40);
    return;
  }
  window.cancelAnimationFrame(mapRevealFrame);
  const startedAt = performance.now();
  const duration = 980;
  const step = (now) => {
    const raw = Math.min(1, (now - startedAt) / duration);
    const eased = 1 - Math.pow(1 - raw, 3);
    drawMapShroud(locationId, eased);
    if (raw < 1) mapRevealFrame = window.requestAnimationFrame(step);
    else {
      pin?.classList.remove("is-unlocking");
      drawMapShroud();
    }
  };
  mapRevealFrame = window.requestAnimationFrame(step);
}

function updateProgressUI() {
  document.querySelector("#clue-count").textContent = `${getKeyCount()} / ${CONTENT.keyClueGoal}`;
  soundToggle.textContent = state.sound ? "♫" : "♩";
  soundToggle.setAttribute("aria-label", state.sound ? "关闭声音" : "开启声音");
  settingsSound.checked = state.sound;
  settingsMotion.checked = state.reduceMotion;
  document.body.classList.toggle("reduce-motion", state.reduceMotion);
  const timelineButton = document.querySelector("#timeline-nav-button");
  const timelineDeskItem = document.querySelector("#timeline-desk-item");
  timelineButton.classList.remove("is-hidden");
  timelineDeskItem.classList.remove("is-hidden");
  const dreamButton = document.querySelector('[data-view="dream"]');
  const dreamDeskItem = document.querySelector("#dream-desk-item");
  const comicButton = document.querySelector('[data-view="comics"]');
  const comicDeskItem = document.querySelector("#comic-desk-item");
  dreamButton.classList.toggle("is-hidden", !state.dreamUnlocked);
  dreamDeskItem.classList.toggle("is-hidden", !state.dreamUnlocked);
  dreamButton.classList.toggle("has-update", state.dreamUpdatePending);
  dreamButton.setAttribute("aria-label", state.dreamUpdatePending ? "梦境记录，有新变化" : "梦境记录");
  dreamDeskItem.querySelector("small").textContent = state.dreamUpdatePending ? "有新的细节显现" : "随时重新进入";
  const comicCount = unlockedPages().length;
  const hasComicPages = comicCount > 0;
  comicButton.classList.toggle("is-hidden", !hasComicPages);
  comicDeskItem.classList.toggle("is-hidden", !hasComicPages);
  comicDeskItem.querySelector("small").textContent = hasComicPages ? `已复原 ${comicCount} / ${getComicPages().length} 页` : "查看逐步复原的黑白漫画";
  renderResourceShelf();
  updateCurrentObjective();
  document.querySelectorAll(".map-pin[data-location]").forEach((pin) => {
    const location = CONTENT.locations[pin.dataset.location];
    const locationUnlocked = isLocationUnlocked(pin.dataset.location);
    pin.classList.toggle("is-locked", !locationUnlocked);
    pin.setAttribute("aria-disabled", String(!locationUnlocked));
    if (!location) {
      const unavailableStatus = pin.querySelector("small");
      if (unavailableStatus) unavailableStatus.textContent = "尚未解锁";
      return;
    }
    const clues = getLocationClues(pin.dataset.location);
    if (!locationUnlocked) {
      const lockedStatus = pin.querySelector("small");
      if (lockedStatus) lockedStatus.textContent = `还需 ${Math.max(0, (location.requiredKeyClues || 0) - getKeyCount())} 条关键线索`;
      return;
    }
    if (!clues.length) return;
    const keyClues = clues.filter((clue) => clue.kind === "key");
    const allComplete = clues.every((clue) => state.foundClues.includes(clue.id));
    const mainComplete = keyClues.length > 0 && keyClues.every((clue) => state.foundClues.includes(clue.id));
    pin.classList.toggle("is-complete", allComplete);
    pin.classList.toggle("is-main-complete", mainComplete && !allComplete);
    const status = pin.querySelector("small");
    if (status) status.textContent = allComplete ? "全部调查完成" : mainComplete ? "主要调查完成" : "可调查";
  });
  queueMapShroud();
}

function hideClue() {
  clueCard.classList.remove("is-open");
  clueCard.setAttribute("aria-hidden", "true");
  clueCard.inert = true;
}

function hideScene() {
  hideClue();
  sceneLayer.classList.remove("is-open");
  sceneLayer.setAttribute("aria-hidden", "true");
  document.body.classList.remove("custom-cursor-active");
}

function openScene(locationId, sceneIndex = 0) {
  const location = CONTENT.locations[locationId];
  if (!location) { showToast("这里暂时没有可调查的场景。"); return; }
  if (!isLocationUnlocked(locationId)) { showToast(`【${location.name}尚未解锁】先完成当前地点的调查。`); return; }
  hideClue();
  const scenes = getScenes(location);
  const scene = scenes[Math.max(0, Math.min(sceneIndex, scenes.length - 1))];
  currentLocation = locationId;
  currentSceneIndex = scenes.indexOf(scene);
  zoom = 1;
  pan = { x: 0, y: 0 };
  document.querySelector("#scene-location-label").textContent = location.name;
  document.querySelector("#scene-title").textContent = scene.title;
  document.querySelector("#scene-page").textContent = `${currentSceneIndex + 1} / ${scenes.length}`;
  document.querySelector("#scene-prev").disabled = currentSceneIndex === 0;
  document.querySelector("#scene-next").disabled = currentSceneIndex === scenes.length - 1;
  scenePlaceholder.dataset.tone = scene.placeholderTone || "archive";
  scenePlaceholder.hidden = Boolean(scene.artwork);
  sceneArt.style.backgroundImage = scene.artwork ? `url("${scene.artwork}")` : "none";
  sceneArt.style.backgroundSize = "contain";
  sceneArt.style.backgroundPosition = "center";
  sceneArt.style.backgroundRepeat = "no-repeat";
  hotspotLayer.innerHTML = "";
  scene.hotspots.forEach((clue) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "hotspot";
    if (state.foundClues.includes(clue.id)) button.classList.add("is-found");
    button.style.left = `${clue.x}%`;
    button.style.top = `${clue.y}%`;
    button.style.setProperty("--size", `${clue.size || 7}%`);
    button.setAttribute("aria-label", `调查点：${clue.title}`);
    button.addEventListener("pointerenter", () => playHoverCue(clue.kind));
    button.addEventListener("click", () => discoverClue({ ...clue, locationId }, button));
    hotspotLayer.appendChild(button);
  });
  applySceneTransform();
  closePanels();
  sceneLayer.classList.add("is-open");
  sceneLayer.setAttribute("aria-hidden", "false");
  document.body.classList.add("custom-cursor-active");
}

function discoverClue(clue, button) {
  clearToast();
  const isNew = !state.foundClues.includes(clue.id);
  const wasReady = new Set(getTimelineModules().filter(isModuleUnlocked).map((module) => module.id));
  const previousKeyCount = getKeyCount();
  if (isNew) {
    state.foundClues.push(clue.id);
    state.dreamUpdatePending = state.dreamVisited && hasDreamUpdate();
    button.classList.add("is-found");
    saveState();
  }
  playConfirmCue();
  document.querySelector("#clue-type").textContent = clueLabel(clue);
  document.querySelector("#island-to-history").hidden = clue.locationId !== "nameless-island" || !canFinishInvestigation();
  clueCard.inert = false;
  clueCard.scrollTop = 0;
  document.querySelector("#clue-title").textContent = clue.title;
  document.querySelector("#clue-text").textContent = clue.text;
  const clueCardImage = document.querySelector("#clue-card-image");
  clueCardImage.textContent = clue.artwork ? "" : "线索图片";
  clueCardImage.style.backgroundImage = clue.artwork ? `url("${clue.artwork}")` : "none";
  clueCardImage.classList.toggle("has-image", Boolean(clue.artwork));
  clueCard.classList.add("is-open");
  clueCard.setAttribute("aria-hidden", "false");
  if (!isNew) return;
  const keyCount = getKeyCount();
  const locations = Object.entries(CONTENT.locations).filter(([id]) =>
    !isLocationUnlocked(id, previousKeyCount) && isLocationUnlocked(id, keyCount));
  locations.forEach(([id]) => animateMapReveal(id));
  const pages = syncComicUnlocks();
  const ready = getTimelineModules().find((module) => !wasReady.has(module.id) && isModuleUnlocked(module) && !isModuleSolved(module.id));
  const notice = locations.length ? `【${locations.map(([, location]) => location.name).join("、")}已解锁】` : "";
  if (firstDreamDue() || clue.locationId === "nameless-island") return;
  if (ready) {
    showToast(notice + `${ready.title}的记录已齐备。`, "前往勘误", openErrataFromLegend);
  } else if (keyCount > previousKeyCount && keyCount >= CONTENT.keyClueGoal && !areAllLegendClaimsFound()) {
    showToast("【关键记录已齐全】还需回到传说页找出全部可疑之处。", "重读传说", () => openLegend("timeline-panel"));
  } else if (state.dreamUpdatePending && keyCount > previousKeyCount) {
    showToast(notice + "【梦境有新变化】", "前往梦境", () => openPanel("dream-panel"));
  } else if (pages.length) {
    showToast(notice + comicProgressText(), "查看残页", () => openPanel("comic-panel"));
  } else if (notice || clue.kind === "optional") {
    showToast(notice || "补充记录已自动收入调查簿。");
  }
}

function applySceneTransform() {
  sceneArt.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`;
  document.querySelector("#zoom-value").textContent = `${Math.round(zoom * 100)}%`;
}

function renderNotebook(tab) {
  const content = document.querySelector("#notebook-content");
  document.querySelectorAll("[data-note-tab]").forEach((button) => button.classList.toggle("is-current", button.dataset.noteTab === tab));
  if (tab === "records") {
    const found = getFoundClues();
    if (!found.length) {
      content.innerHTML = '<div class="empty-state"><p>还没有调查记录。<br>前往地图寻找第一个地点。</p></div>';
      return;
    }
    const grouped = Object.entries(CONTENT.locations).map(([id, location]) => ({ location, clues: found.filter((clue) => clue.locationId === id) })).filter((group) => group.clues.length);
    content.innerHTML = grouped.map(({ location, clues }) => `<section class="record-group"><h3>${location.name}</h3>${clues.map((clue) => `<div class="record-entry"><b>${clueLabel(clue)}</b><div><strong>${clue.title}</strong><p>${clue.text}</p><button class="record-link" data-clue-record="${clue.id}" type="button">阅读完整记录 <span>→</span></button></div></div>`).join("")}</section>`).join("");
    content.querySelectorAll("[data-clue-record]").forEach((button) => button.addEventListener("click", () => openClueDetail(button.dataset.clueRecord)));
  } else if (tab === "history") {
    const solvedModules = getTimelineModules().filter((module) => isModuleSolved(module.id));
    content.innerHTML = solvedModules.length
      ? `<div class="record-group"><h3>第一阶段：传闻勘误</h3>${solvedModules.map((module) => `<div class="record-entry"><b>已更正</b><div><strong>${module.title}</strong><p>${module.correction}</p></div></div>`).join("")}${state.rumorSolved ? '<div class="record-entry"><b>完整</b><div><strong>全部传闻已经完成勘误</strong><p>完整的研究稿已经可以阅读。</p><button class="text-button" data-read-history type="button">阅读复原稿</button></div></div>' : ""}</div>`
      : '<div class="empty-state"><p>尚未更正任何传闻。<br>先在现实中收集能够相互印证的记录。</p></div>';
    content.querySelector("[data-read-history]")?.addEventListener("click", () => openPanel("history-panel"));
  } else {
    content.innerHTML = state.dreamVisited
      ? '<div class="record-group"><h3>无日期梦境</h3><div class="record-entry"><b>可重看</b><div><strong>梦中的人</strong><p>人物没有开口。黑白两种形态保留着不同的调查点。</p><button class="text-button" data-replay-dream type="button">重新进入</button></div></div></div>'
      : '<div class="empty-state"><p>没有可以确认的梦境记录。</p></div>';
    content.querySelector("[data-replay-dream]")?.addEventListener("click", () => openPanel("dream-panel"));
  }
}

function openClueDetail(clueId) {
  const clue = getFoundClues().find((item) => item.id === clueId);
  if (!clue) return;
  document.querySelector("#clue-detail-meta").textContent = clue.locationId === "nameless-island" ? "FINAL RECORD" : clue.kind === "key" ? "KEY INVESTIGATION RECORD" : "SUPPLEMENTARY RECORD";
  document.querySelector("#clue-detail-title").textContent = clue.title;
  document.querySelector("#clue-detail-location").textContent = `${clue.locationName} · ${clue.sceneTitle}`;
  const figure = document.querySelector("#clue-detail-figure");
  figure.classList.toggle("has-image", Boolean(clue.artwork));
  figure.style.backgroundImage = clue.artwork ? `url("${clue.artwork}")` : "none";
  figure.querySelector(".clue-detail-placeholder").hidden = Boolean(clue.artwork);
  const body = document.querySelector("#clue-detail-body");
  body.innerHTML = "";
  String(clue.fullText || clue.text || "").split(/\n\s*\n/).filter(Boolean).forEach((paragraph) => {
    const element = document.createElement("p");
    element.textContent = paragraph;
    body.appendChild(element);
  });
  openPanel("clue-detail-panel");
}

function renderRumorPublication() {
  const legend = CONTENT.legend || {};
  const modules = getTimelineModules();
  const solvedCount = modules.filter((module) => isModuleSolved(module.id)).length;
  const complete = modules.length > 0 && solvedCount === modules.length;
  const visual = document.querySelector("#publication-visual");
  const placeholder = document.querySelector("#publication-placeholder");
  const shadows = document.querySelector("#publication-shadows");
  const switchMark = document.querySelector("#publication-switch-mark");
  const toggle = document.querySelector("#publication-toggle");
  const showingTruth = complete && publicationTruthView;
  const artwork = String(showingTruth ? (legend.correctedArtwork || "") : (legend.artwork || "")).trim();
  const artworkDisplay = showingTruth ? (legend.correctedArtworkDisplay || {}) : (legend.artworkDisplay || {});

  document.querySelector("#publication-title").textContent = legend.title || "关于“琴”的传说";
  document.querySelector("#publication-progress").textContent = complete
    ? (showingTruth ? "真相图像 · 点击可返回原始刊物" : "全部勘误完成 · 点击图像查看另一面")
    : `已更正 ${solvedCount} / ${modules.length} · 每完成一项，刊物上会留下新的阴影`;

  visual.disabled = !complete;
  visual.classList.toggle("is-complete", complete);
  visual.classList.toggle("is-truth", showingTruth);
  visual.classList.toggle("has-image", Boolean(artwork));
  visual.style.backgroundImage = artwork ? `url("${artwork.replace(/"/g, "%22")}")` : "";
  visual.style.backgroundSize = artworkDisplay.fit === "cover" ? "cover" : "contain";
  visual.style.backgroundPosition = `${Number(artworkDisplay.x ?? 50)}% ${Number(artworkDisplay.y ?? 50)}%`;
  visual.setAttribute("aria-label", complete
    ? (showingTruth ? (legend.correctedAlt || "完成勘误后显现的真相图像") : `${legend.alt || "关于琴的传说形象"}，点击切换图像`)
    : `${legend.alt || "关于琴的传说形象"}，已完成 ${solvedCount} 项勘误`);
  placeholder.textContent = showingTruth ? "真相图像" : "传说配图";
  placeholder.hidden = Boolean(artwork);
  switchMark.textContent = complete ? (showingTruth ? "点击放大观赏真相图" : "点击翻到刊物的另一面") : "勘误完成后可切换图像";
  toggle.hidden = !complete;
  toggle.innerHTML = showingTruth ? '返回原始传说图 <span>↔</span>' : '切换至真相图 <span>↔</span>';
  shadows.innerHTML = modules.map((module, index) =>
    `<i class="publication-shadow ${isModuleSolved(module.id) ? "is-visible" : ""}" style="--shadow-index:${index}" aria-hidden="true"></i>`
  ).join("");
}

function setPublicationZoom(nextZoom) {
  publicationZoom = Math.min(3, Math.max(1, nextZoom));
  document.querySelector("#publication-lightbox-image").style.transform = `scale(${publicationZoom})`;
  document.querySelector("#publication-zoom-value").textContent = `${Math.round(publicationZoom * 100)}%`;
  document.querySelector("#publication-zoom-out").disabled = publicationZoom <= 1;
  document.querySelector("#publication-zoom-in").disabled = publicationZoom >= 3;
}

function openPublicationLightbox() {
  const legend = CONTENT.legend || {};
  const artwork = String(legend.correctedArtwork || "").trim();
  if (!artwork) {
    showToast("请先在编辑页填写“完成勘误后的图”，即可放大查看。");
    return;
  }
  const image = document.querySelector("#publication-lightbox-image");
  image.src = artwork;
  image.alt = legend.correctedAlt || "完成勘误后显现的真相图像";
  setPublicationZoom(1);
  const lightbox = document.querySelector("#publication-lightbox");
  lightbox.classList.add("is-open");
  lightbox.setAttribute("aria-hidden", "false");
  document.querySelector("#publication-lightbox-close").focus();
}

function closePublicationLightbox() {
  const lightbox = document.querySelector("#publication-lightbox");
  lightbox.classList.remove("is-open");
  lightbox.setAttribute("aria-hidden", "true");
  setPublicationZoom(1);
}

function renderTimeline() {
  renderRumorPublication();
  const container = document.querySelector("#timeline-cards");
  const intro = document.querySelector("#timeline-intro");
  const moduleContainer = document.querySelector("#timeline-modules");
  const rumor = document.querySelector("#rumor-statement");
  const result = document.querySelector("#correction-result");
  const modules = getTimelineModules();
  const judgmentCount = modules.filter((module) => isLegendJudged(module.id)).length;
  const evidenceIds = getErrataEvidenceIds();
  const evidenceCount = evidenceIds.filter((id) => state.foundClues.includes(id)).length;
  const readyForErrata = Boolean(nextReadyModule());
  document.querySelector("#errata-judgment-progress").textContent = `${judgmentCount} / ${modules.length}`;
  document.querySelector("#errata-evidence-progress").textContent = `${evidenceCount} / ${evidenceIds.length}`;
  document.querySelector("#errata-readiness").classList.toggle("is-ready", readyForErrata);
  document.querySelector("#errata-readiness-note").textContent = areAllModulesSolved()
    ? "全部传闻已经完成勘误。"
    : readyForErrata
      ? "可以核对标有“等待核对证据”的传闻。"
      : "每项传闻需标记对应疑点并收集相关史料。";
  document.querySelector("#timeline-history").hidden = !areAllModulesSolved();
  document.querySelector("#timeline-comics").hidden = !areAllModulesSolved() || !unlockedPages().length;
  if (!activeTimelineModuleId || !modules.some((module) => module.id === activeTimelineModuleId)) {
    activeTimelineModuleId = nextReadyModule()?.id || modules[0]?.id;
    selectedEvidenceIds = new Set();
  }
  moduleContainer.innerHTML = "";
  modules.forEach((module) => {
    const button = document.createElement("button");
    const unlocked = isModuleUnlocked(module);
    button.type = "button";
    button.className = "timeline-module";
    button.classList.toggle("is-current", module.id === activeTimelineModuleId);
    button.classList.toggle("is-solved", isModuleSolved(module.id));
    button.classList.toggle("is-locked", !unlocked);
    button.innerHTML = `<b>${module.title}</b><small>${unlocked ? (isModuleSolved(module.id) ? "更正已经归档" : "等待核对证据") : moduleLockReason(module)}</small>`;
    button.addEventListener("click", () => {
      if (!unlocked) return explainModuleLock(module);
      activeTimelineModuleId = module.id;
      selectedEvidenceIds = new Set();
      renderTimeline();
    });
    moduleContainer.appendChild(button);
  });
  const activeModule = modules.find((module) => module.id === activeTimelineModuleId) || modules[0];
  if (!activeModule) { container.innerHTML = ""; rumor.textContent = "尚未设置传闻。"; return; }
  const ready = isModuleUnlocked(activeModule);
  const solved = isModuleSolved(activeModule.id);
  rumor.textContent = activeModule.rumor;
  rumor.classList.toggle("is-corrected", solved);
  intro.textContent = solved
    ? (areAllModulesSolved() ? "全部传闻已经完成勘误。" : "这条传闻已经完成勘误。可以继续核对其他说法。")
    : ready
      ? "从已经收集的记录中，选出真正能够反驳这条传闻的证据。"
      : !isLegendJudged(activeModule.id)
        ? "传说正文仍有尚未找出的疑点。"
        : "关键记录尚未收集齐，暂时不能提交勘误。";
  result.hidden = !solved;
  result.innerHTML = solved ? `<span>更正后的结论</span><p>${activeModule.correction}</p>` : "";
  container.innerHTML = "";
  const found = getFoundClues();
  if (!found.length) container.innerHTML = '<div class="empty-state"><p>还没有能够用于核对的调查记录。</p></div>';
  found.forEach((clue) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "evidence-card";
    card.classList.toggle("is-selected", selectedEvidenceIds.has(clue.id));
    card.classList.toggle("is-confirmed", solved && (activeModule.evidenceIds || []).includes(clue.id));
    card.disabled = !ready || solved;
    card.innerHTML = `<span>${clue.locationId === "nameless-island" ? "终章记录" : clue.kind === "key" ? "关键记录" : "补充资料"}</span><div><h3>${clue.title}</h3><p>${clue.text}</p><small>${clue.locationName} · ${clue.sceneTitle}</small></div>`;
    card.addEventListener("click", () => {
      if (selectedEvidenceIds.has(clue.id)) selectedEvidenceIds.delete(clue.id);
      else selectedEvidenceIds.add(clue.id);
      renderTimeline();
    });
    container.appendChild(card);
  });
  document.querySelector("#timeline-submit").disabled = !ready || solved || !selectedEvidenceIds.size;
  document.querySelector("#timeline-submit").hidden = solved;
  document.querySelector("#timeline-hint").hidden = solved;
}

function submitTimeline() {
  const activeModule = getTimelineModules().find((module) => module.id === activeTimelineModuleId);
  if (!activeModule || isModuleSolved(activeModule.id) || !isModuleUnlocked(activeModule)) return;
  const correct = new Set(activeModule.evidenceIds || []);
  if (!correct.size || !selectedEvidenceIds.size) return;
  const selectionCorrect = correct.size === selectedEvidenceIds.size && [...correct].every((id) => selectedEvidenceIds.has(id));
  if (selectionCorrect) {
    const hadLetter = isLetterAvailable("mentorFollowup");
    state.correctedRumorModules.push(activeModule.id);
    selectedEvidenceIds.clear();
    saveState();
    playTimelineSuccessCue();
    const newComicPages = syncComicUnlocks();
    renderTimeline();
    document.querySelector("#correction-result").scrollIntoView({ block: "center" });
    const receivedLetter = !hadLetter && isLetterAvailable("mentorFollowup");
    if (receivedLetter) {
      showToast("【收到导师来函】第一阶段核对结果已获回复。", "阅读邮件", () => openArchivedLetter("mentorFollowup"));
    } else if (state.rumorSolved) {
      showToast("【完整故事页已解锁】" + comicProgressText());
    } else if (newComicPages.length) {
      showToast(comicProgressText(), "查看残页", () => openPanel("comic-panel"));
    } else {
      showToast(`${activeModule.title}已经更正，结论已收入调查簿。`);
    }
  } else {
    document.querySelectorAll(".evidence-card.is-selected").forEach((card) => {
      card.classList.remove("is-shaking");
      void card.offsetWidth;
      card.classList.add("is-shaking");
    });
    playTone(220, .1);
    const delta = selectedEvidenceIds.size - correct.size;
    showToast(delta > 0 ? "选入了多余的记录，请只保留直接证据。"
      : delta < 0 ? "证据数量不足，请再核对相关记录。" : "这些记录还不足以直接反驳传闻，再核对一次。");
  }
}

function playDreamPrelude() {
  if (!state.sound) return 3000;
  ensureAudio();
  if (!audioContext) return 3000;
  const now = audioContext.currentTime + 0.08;
  const notes = [392, 493.88, 587.33, 523.25, 659.25];
  notes.forEach((frequency, index) => {
    const start = now + index * 0.82;
    const duration = index === notes.length - 1 ? 1.45 : 1.15;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const filter = audioContext.createBiquadFilter();
    const real = new Float32Array([0, 0, 0, 0, 0, 0]);
    const imag = new Float32Array([0, 1, 0.42, 0.2, 0.09, 0.035]);
    oscillator.setPeriodicWave(audioContext.createPeriodicWave(real, imag));
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.frequency.linearRampToValueAtTime(frequency * 1.004, start + duration * 0.55);
    oscillator.frequency.linearRampToValueAtTime(frequency, start + duration);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1850, start);
    filter.Q.setValueAtTime(1.1, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.026, start + 0.16);
    gain.gain.setValueAtTime(0.021, start + duration * 0.68);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(filter).connect(gain).connect(audioContext.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  });
  return 4850;
}

function dreamSpots(form, count) {
  return (CONTENT.dream.hotspots?.[form] || []).filter((spot) => count >= (spot.requiredKeyClues || 0));
}

function canSwitchDream(count) {
  const initial = dreamSpots(CONTENT.dream.initialForm, count);
  return count >= (CONTENT.dream.secondFormRequiredKeyClues || CONTENT.keyClueGoal)
    && initial.length > 0 && initial.every((spot) => state.dreamFoundHotspots.includes(spot.id));
}

function hasDreamUpdate() {
  const before = state.dreamLastKeyCount;
  const now = getKeyCount();
  if (now <= before) return false;
  const canSwitch = canSwitchDream(now);
  if (canSwitch && !canSwitchDream(before)) return true;
  const forms = canSwitch ? ["black", "white"] : [CONTENT.dream.initialForm];
  return forms.some((form) => dreamSpots(form, now).some((spot) =>
    spot.requiredKeyClues > before && !state.dreamFoundHotspots.includes(spot.id)));
}

// Only interrupt between records, including when resuming from a saved game.
function firstDreamDue() {
  const threshold = CONTENT.dream.unlockAtKeyClues || Math.ceil(CONTENT.keyClueGoal / 2);
  return !state.dreamPrompted && !state.dreamUnlocked && getKeyCount() >= threshold;
}

function showDreamRestPrompt() {
  if (!firstDreamDue()) return;
  clearToast();
  const prompt = document.querySelector("#dream-rest-prompt");
  prompt.classList.add("is-open");
  prompt.setAttribute("aria-hidden", "false");
}

function beginDreamIntro() {
  const prompt = document.querySelector("#dream-rest-prompt");
  prompt.classList.remove("is-open");
  prompt.setAttribute("aria-hidden", "true");
  hideScene();
  closePanels();
  state.dreamUnlocked = true;
  state.dreamPrompted = true;
  state.dreamLastKeyCount = getKeyCount();
  state.dreamUpdatePending = false;
  saveState();
  const layer = document.querySelector("#dream-intro-layer");
  layer.classList.add("is-open");
  layer.setAttribute("aria-hidden", "false");
  const duration = playDreamPrelude();
  window.setTimeout(() => {
    layer.classList.remove("is-open");
    layer.setAttribute("aria-hidden", "true");
    openPanel("dream-panel");
  }, state.reduceMotion ? Math.min(duration, 1800) : duration);
}

function showDreamGuide() {
  const guide = document.querySelector("#dream-guide");
  guide.classList.add("is-open");
  guide.setAttribute("aria-hidden", "false");
}

function renderDream() {
  if (!state.dreamUnlocked) { closePanels(); return; }
  state.dreamVisited = true;
  state.dreamUpdatePending = false;
  state.dreamLastKeyCount = Math.max(state.dreamLastKeyCount, getKeyCount());
  saveState();
  const dream = document.querySelector("#dream-scene");
  dream.classList.toggle("is-black", state.dreamForm === "black");
  dream.classList.toggle("is-white", state.dreamForm === "white");
  const dreamFigure = dream.querySelector(".dream-figure");
  const dreamArtwork = state.dreamForm === "black" ? CONTENT.dream.blackArtwork : CONTENT.dream.whiteArtwork;
  dreamFigure.style.backgroundImage = dreamArtwork ? `url("${dreamArtwork}")` : "none";
  dreamFigure.classList.toggle("has-image", Boolean(dreamArtwork));
  const light = document.querySelector("#light-switch");
  const count = getKeyCount();
  light.disabled = !canSwitchDream(count);
  const needsInvestigation = dreamSpots(CONTENT.dream.initialForm, count).some((spot) => !state.dreamFoundHotspots.includes(spot.id));
  light.querySelector("span").textContent = needsInvestigation ? "光点尚未回应" : light.disabled ? "现实仍缺少一段回响" : (state.dreamForm === "black" ? "放出光点" : "收回光点");
  const clues = dreamSpots(state.dreamForm, count);
  const lightPosition = CONTENT.dream.lightPoint?.[state.dreamForm] || { x: 84, y: 84 };
  light.style.left = `${lightPosition.x}%`;
  light.style.top = `${lightPosition.y}%`;
  light.style.right = "auto";
  light.style.bottom = "auto";
  const hotspotLayer = document.querySelector("#dream-hotspot-layer");
  hotspotLayer.innerHTML = "";
  clues.forEach((clue) => {
    const hotspot = document.createElement("button");
    hotspot.type = "button";
    hotspot.className = "dream-hotspot";
    hotspot.style.left = `${clue.x}%`;
    hotspot.style.top = `${clue.y}%`;
    hotspot.setAttribute("aria-label", `调查梦境：${clue.title}`);
    hotspot.addEventListener("pointerenter", () => playHoverCue("key"));
    hotspot.addEventListener("click", () => discoverDreamClue(clue));
    hotspotLayer.appendChild(hotspot);
  });
  document.body.classList.add("custom-cursor-active");
}

function discoverDreamClue(clue) {
  if (!state.dreamFoundHotspots.includes(clue.id)) state.dreamFoundHotspots.push(clue.id);
  const formClues = dreamSpots(state.dreamForm, getKeyCount());
  if (formClues.length && formClues.every((spot) => state.dreamFoundHotspots.includes(spot.id)) && !state.dreamFoundForms.includes(state.dreamForm)) {
    state.dreamFoundForms.push(state.dreamForm);
  }
  state.dreamHotspotFound = true;
  saveState();
  playConfirmCue();
  document.querySelector("#dream-caption").textContent = clue.text || "梦境中留下了一处无法解释的细节。";
  const newComicPages = syncComicUnlocks();
  if (newComicPages.length) showToast(comicProgressText(), "查看残页", () => openPanel("comic-panel"));
  renderDream();
}

function renderComics() {
  const pages = getComicPages();
  const unlockedIds = new Set(state.unlockedComicPages || []);
  const unlockedIndexes = pages.map((page, index) => unlockedIds.has(page.id) ? index : -1).filter((index) => index >= 0);
  if (!unlockedIndexes.length) { closePanels(); return; }
  const allUnlocked = canReadContinuously();
  if (!allUnlocked) comicContinuousMode = false;
  document.querySelector("#comic-progress").textContent = comicProgressText();
  if (!unlockedIndexes.includes(activeComicIndex)) activeComicIndex = unlockedIndexes[0];
  const page = pages[activeComicIndex];
  document.querySelector("#comic-panel-title").textContent = CONTENT.comics?.title || "图像残页";
  document.querySelector("#comic-page-count").textContent = `${activeComicIndex + 1} / ${pages.length}`;
  document.querySelector("#comic-page-title").textContent = page.title || `残页 ${activeComicIndex + 1}`;
  document.querySelector("#comic-caption").textContent = page.caption || "";
  const image = document.querySelector("#comic-image");
  const placeholder = document.querySelector("#comic-placeholder");
  image.hidden = !page.artwork;
  placeholder.hidden = Boolean(page.artwork);
  if (page.artwork) {
    image.src = page.artwork;
    image.alt = page.title || `图像残页第 ${activeComicIndex + 1} 页`;
  } else {
    image.removeAttribute("src");
    image.alt = "";
  }
  const strip = document.querySelector("#comic-page-strip");
  strip.innerHTML = "";
  pages.forEach((item, index) => {
    const button = document.createElement("button");
    const unlocked = unlockedIds.has(item.id);
    button.type = "button";
    button.disabled = !unlocked;
    button.classList.toggle("is-current", index === activeComicIndex);
    button.classList.toggle("is-locked", !unlocked);
    button.textContent = unlocked ? String(index + 1).padStart(2, "0") : "×";
    button.setAttribute("aria-label", unlocked ? `阅读第 ${index + 1} 页` : `第 ${index + 1} 页尚未复原`);
    if (unlocked) button.addEventListener("click", () => { activeComicIndex = index; comicContinuousMode = false; renderComics(); });
    strip.appendChild(button);
  });
  const currentUnlockedPosition = unlockedIndexes.indexOf(activeComicIndex);
  document.querySelector("#comic-prev").disabled = currentUnlockedPosition <= 0 || comicContinuousMode;
  document.querySelector("#comic-next").disabled = currentUnlockedPosition >= unlockedIndexes.length - 1 || comicContinuousMode;
  const continuousToggle = document.querySelector("#comic-continuous-toggle");
  continuousToggle.hidden = !allUnlocked;
  continuousToggle.textContent = comicContinuousMode ? "返回单页" : "连续阅读";
  const reader = document.querySelector("#comic-reader");
  const continuous = document.querySelector("#comic-continuous");
  reader.hidden = comicContinuousMode;
  continuous.hidden = !comicContinuousMode;
  continuous.innerHTML = "";
  if (comicContinuousMode) {
    pages.forEach((item, index) => {
      const section = document.createElement("section");
      section.className = "comic-continuous-page";
      const figure = document.createElement("figure");
      if (item.artwork) {
        const pageImage = document.createElement("img");
        pageImage.src = item.artwork;
        pageImage.alt = item.title || `图像残页第 ${index + 1} 页`;
        figure.appendChild(pageImage);
      } else {
        const empty = document.createElement("div");
        empty.className = "comic-placeholder";
        empty.textContent = `第 ${index + 1} 页漫画图片`;
        figure.appendChild(empty);
      }
      const heading = document.createElement("h3");
      heading.textContent = item.title || `残页 ${index + 1}`;
      const caption = document.createElement("p");
      caption.textContent = item.caption || "";
      section.append(figure, heading, caption);
      continuous.appendChild(section);
    });
  }
  document.querySelector("#comic-to-history").hidden = !areAllModulesSolved();
}

function renderHistory() {
  document.querySelector("#finish-investigation").textContent = state.investigationComplete ? "重播片尾" : "调查完成";
  document.querySelector("#history-article").innerHTML = CONTENT.history.map((block) => `<section class="history-block"><div class="history-image" ${block.artwork ? `style="background-image:url('${block.artwork}')"` : ""}>${block.artwork ? "" : "章节配图"}</div><div class="history-copy"><h3>${block.title}</h3><p>${String(block.text || "").replace(/\n/g, "<br>")}</p></div></section>`).join("");
}

function renderCredits() {
  document.querySelector("#credits-title").textContent = CONTENT.title || "琴";
  document.querySelector("#credits-subtitle").textContent = CONTENT.subtitle || "仪式的和弦";
  const labels = { planning: "策划／原案", artists: "画师", writers: "文手", music: "音乐", thanks: "特别感谢" };
  const container = document.querySelector("#credits-content");
  container.innerHTML = "";
  Object.entries(labels).forEach(([key, label]) => {
    const names = CONTENT.credits?.[key] || [];
    if (!names.length) return;
    const heading = document.createElement("h3");
    heading.textContent = label;
    const list = document.createElement("p");
    list.textContent = names.join("\n");
    container.append(heading, list);
  });
}

function openCredits() {
  if (!canFinishInvestigation()) return;
  state.investigationComplete = true;
  saveState();
  renderCredits();
  closePanels();
  const credits = document.querySelector("#credits-layer");
  credits.classList.add("is-open");
  credits.scrollTop = 0;
  credits.setAttribute("aria-hidden", "false");
  const roll = document.querySelector("#credits-roll");
  roll.style.animation = "none";
  void roll.offsetWidth;
  roll.style.animation = "";
}

function updateStartButton() {
  const start = document.querySelector("#start-game");
  start.textContent = state.introComplete ? "继续调查" : "开始调查";
}

document.querySelector("#start-game").addEventListener("click", () => {
  ensureAudio();
  if (state.introComplete) {
    showScreen("map-screen");
    updateProgressUI();
    showDreamRestPrompt();
    return;
  }
  resetMailView();
  showScreen("prologue");
});
document.querySelector("#open-mail").addEventListener("click", () => {
  if (!state.readLetters.includes("prologue")) {
    state.readLetters.push("prologue");
    saveState();
  }
  document.querySelector("#mail-inbox").classList.add("is-read");
  document.querySelector("#mentor-letter").classList.add("is-open");
  document.querySelector("#mentor-letter").setAttribute("aria-hidden", "false");
});
document.querySelector("#open-legend").addEventListener("click", () => {
  openLegend(null);
});
document.querySelector("#header-open-legend").addEventListener("click", () => {
  openLegend("map-screen");
});
document.querySelectorAll("[data-resource-legend]").forEach((button) => button.addEventListener("click", () => openLegend("map-screen")));
document.querySelectorAll("[data-letter-id]").forEach((button) => button.addEventListener("click", () => openArchivedLetter(button.dataset.letterId)));
document.querySelector("#archived-letter-action").addEventListener("click", (event) => {
  if (event.currentTarget.dataset.letterAction !== "anonymous" || !isLocationUnlocked("nameless-island")) return;
  closePanels();
  showScreen("map-screen");
  renderMapPins();
  updateProgressUI();
  animateMapReveal("nameless-island");
  showToast("【无名岛已显现】匿名来信指向了东南外海。");
});
document.querySelector("#open-publication-legend").addEventListener("click", () => {
  openLegend("timeline-panel");
});
document.querySelector("#publication-visual").addEventListener("click", () => {
  if (!state.rumorSolved) return;
  if (publicationTruthView) {
    openPublicationLightbox();
    return;
  }
  publicationTruthView = true;
  playTone(659.25, 0.12, 0.028, 1.002);
  renderRumorPublication();
});
document.querySelector("#publication-toggle").addEventListener("click", () => {
  if (!state.rumorSolved) return;
  publicationTruthView = !publicationTruthView;
  playTone(publicationTruthView ? 659.25 : 523.25, 0.12, 0.028, 1.002);
  renderRumorPublication();
});
document.querySelector("#publication-lightbox-close").addEventListener("click", closePublicationLightbox);
document.querySelector("#publication-zoom-out").addEventListener("click", () => setPublicationZoom(publicationZoom - 0.25));
document.querySelector("#publication-zoom-in").addEventListener("click", () => setPublicationZoom(publicationZoom + 0.25));
document.querySelector("#publication-zoom-reset").addEventListener("click", () => setPublicationZoom(1));
document.querySelector("#publication-lightbox").addEventListener("click", (event) => {
  if (event.target === event.currentTarget) closePublicationLightbox();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.querySelector("#publication-lightbox").classList.contains("is-open")) closePublicationLightbox();
});
document.querySelector("#enter-map").addEventListener("click", () => {
  if (legendReturnTarget) {
    const target = legendReturnTarget;
    legendReturnTarget = null;
    showScreen("map-screen");
    if (target !== "map-screen") openPanel(target);
    return;
  }
  state.introComplete = true;
  saveState();
  updateStartButton();
  showScreen("map-screen");
  const firstId = CONTENT.prologue?.firstLocation || Object.keys(CONTENT.locations)[0];
  const firstLocation = CONTENT.locations[firstId];
  if (firstLocation) {
    animateMapReveal(firstId);
    showToast(`【${firstLocation.name}已解锁】导师建议先从这里开始。`);
  }
  showDreamRestPrompt();
});
document.querySelector("#scene-back").addEventListener("click", () => {
  hideScene();
  showDreamRestPrompt();
});
document.querySelector("#scene-prev").addEventListener("click", () => openScene(currentLocation, currentSceneIndex - 1));
document.querySelector("#scene-next").addEventListener("click", () => openScene(currentLocation, currentSceneIndex + 1));
document.querySelector("#clue-close").addEventListener("click", () => {
  hideClue();
  showDreamRestPrompt();
});
document.querySelector("#zoom-in").addEventListener("click", () => { zoom = Math.min(2.5, zoom + .2); applySceneTransform(); });
document.querySelector("#zoom-out").addEventListener("click", () => { zoom = Math.max(1, zoom - .2); if (zoom === 1) pan = { x: 0, y: 0 }; applySceneTransform(); });
document.querySelector("#zoom-reset").addEventListener("click", () => { zoom = 1; pan = { x: 0, y: 0 }; applySceneTransform(); });
document.querySelector("#observe-toggle").addEventListener("click", (event) => { event.currentTarget.classList.toggle("is-active"); sceneLayer.classList.toggle("observe-mode"); });

let panStart = null;
document.querySelector("#scene-stage").addEventListener("pointerdown", (event) => {
  if (event.target.closest("button") || zoom <= 1) return;
  panStart = { pointerX: event.clientX, pointerY: event.clientY, x: pan.x, y: pan.y };
  event.currentTarget.setPointerCapture(event.pointerId);
});
document.querySelector("#scene-stage").addEventListener("pointermove", (event) => {
  if (!panStart) return;
  pan.x = panStart.x + event.clientX - panStart.pointerX;
  pan.y = panStart.y + event.clientY - panStart.pointerY;
  applySceneTransform();
});
document.querySelector("#scene-stage").addEventListener("pointerup", () => { panStart = null; });

document.querySelectorAll(".game-nav button").forEach((button) => {
  button.addEventListener("click", () => {
    const view = button.dataset.view;
    if (view === "map") { closePanels(); return; }
    if (view === "dream" && !state.dreamUnlocked) return;
    if (view === "comics" && !(state.unlockedComicPages || []).length) return;
    const target = { desk: "desk-panel", notebook: "notebook-panel", timeline: "timeline-panel", comics: "comic-panel", dream: "dream-panel" }[view];
    if (target) openPanel(target);
  });
});
document.querySelectorAll("[data-open-panel]").forEach((button) => button.addEventListener("click", () => {
  if (button.dataset.openPanel === "dream-panel" && !state.dreamUnlocked) return;
  if (button.dataset.openPanel === "comic-panel" && !(state.unlockedComicPages || []).length) return;
  openPanel(button.dataset.openPanel);
}));
document.querySelectorAll(".panel-close").forEach((button) => button.addEventListener("click", () => {
  const leavingFirstDream = Boolean(button.closest("#dream-panel")) && state.dreamVisited && !state.dreamGuidanceSeen;
  closePanels();
  document.body.classList.remove("custom-cursor-active");
  if (leavingFirstDream) {
    state.dreamGuidanceSeen = true;
    saveState();
    showDreamGuide();
  }
}));
document.querySelectorAll("[data-note-tab]").forEach((button) => button.addEventListener("click", () => renderNotebook(button.dataset.noteTab)));
document.querySelector("#clue-detail-back").addEventListener("click", () => openPanel("notebook-panel"));
document.querySelector("#timeline-submit").addEventListener("click", submitTimeline);
document.querySelector("#timeline-hint").addEventListener("click", () => {
  const activeModule = getTimelineModules().find((module) => module.id === activeTimelineModuleId);
  if (!activeModule) return;
  if (!isModuleUnlocked(activeModule)) return explainModuleLock(activeModule);
  showToast("对照传闻中的绝对说法，寻找能证明“并非一直如此”的记录。");
});
document.querySelector("#light-switch").addEventListener("click", () => {
  if (!canSwitchDream(getKeyCount())) return;
  state.dreamForm = state.dreamForm === "black" ? "white" : "black";
  saveState();
  playTone(state.dreamForm === "white" ? 698.46 : 349.23, .18, .035);
  renderDream();
  document.querySelector("#dream-caption").textContent = state.dreamForm === "white" ? "光向外铺开，原本被黑暗藏起的轮廓逐渐显现。" : "光重新收束成一点，白色的边界随之退去。";
});
document.querySelector("#comic-prev").addEventListener("click", () => {
  const unlockedIndexes = getComicPages().map((page, index) => (state.unlockedComicPages || []).includes(page.id) ? index : -1).filter((index) => index >= 0);
  const position = unlockedIndexes.indexOf(activeComicIndex);
  if (position > 0) { activeComicIndex = unlockedIndexes[position - 1]; renderComics(); }
});
document.querySelector("#comic-next").addEventListener("click", () => {
  const unlockedIndexes = getComicPages().map((page, index) => (state.unlockedComicPages || []).includes(page.id) ? index : -1).filter((index) => index >= 0);
  const position = unlockedIndexes.indexOf(activeComicIndex);
  if (position >= 0 && position < unlockedIndexes.length - 1) { activeComicIndex = unlockedIndexes[position + 1]; renderComics(); }
});
document.querySelector("#comic-continuous-toggle").addEventListener("click", () => {
  if (!canReadContinuously()) return;
  comicContinuousMode = !comicContinuousMode;
  renderComics();
  document.querySelector("#comic-panel").scrollTop = 0;
});
document.querySelector("#timeline-comics").addEventListener("click", () => openPanel("comic-panel"));
document.querySelector("#timeline-history").addEventListener("click", () => openPanel("history-panel"));
document.querySelector("#island-to-history").addEventListener("click", () => {
  if (canFinishInvestigation()) openPanel("history-panel");
});
document.querySelector("#comic-to-history").addEventListener("click", () => {
  if (!areAllModulesSolved()) return;
  state.comicFinalViewed = canReadContinuously();
  saveState();
  comicContinuousMode = false;
  openPanel("history-panel");
  document.querySelector("#history-panel").classList.add("is-revealing");
  window.setTimeout(() => document.querySelector("#history-panel").classList.remove("is-revealing"), 900);
});

soundToggle.addEventListener("click", () => { state.sound = !state.sound; saveState(); syncBackgroundMusic(); if (state.sound) playTone(440, .09); showToast(state.sound ? "声音已开启" : "声音已关闭"); });
document.querySelector("#settings-open").addEventListener("click", () => openPanel("settings-panel"));
settingsSound.addEventListener("change", () => { state.sound = settingsSound.checked; saveState(); syncBackgroundMusic(); if (state.sound) playTone(440, .09); });
settingsMotion.addEventListener("change", () => { state.reduceMotion = settingsMotion.checked; saveState(); });
document.querySelector("#reset-progress").addEventListener("click", () => {
  if (!window.confirm("确定清除这台设备上的全部调查进度吗？")) return;
  localStorage.removeItem(SAVE_KEY);
  state = JSON.parse(JSON.stringify(defaultState));
  selectedEvidenceIds = new Set();
  activeTimelineModuleId = null;
  publicationTruthView = false;
  comicContinuousMode = false;
  activeComicIndex = 0;
  renderMapPins();
  closePanels();
  updateProgressUI();
  updateStartButton();
  showScreen("opening");
  showToast("调查进度已经清除。");
});
document.querySelector("#dream-guide-close").addEventListener("click", () => {
  const guide = document.querySelector("#dream-guide");
  guide.classList.remove("is-open");
  guide.setAttribute("aria-hidden", "true");
});
document.querySelector("#dream-rest").addEventListener("click", beginDreamIntro);
document.querySelector("#finish-investigation").addEventListener("click", () => {
  if (!areAllModulesSolved()) return;
  if (!state.anonymousMailUnlocked) {
    state.anonymousMailUnlocked = true;
    saveState();
    closePanels();
    showScreen("map-screen");
    showToast("【收到匿名来信】寄件信息无法核验。", "拆阅邮件", () => openArchivedLetter("anonymous"));
    return;
  }
  if (!state.readLetters.includes("anonymous")) {
    showToast("先查看资料匣中新出现的匿名来信。", "拆阅邮件", () => openArchivedLetter("anonymous"));
    return;
  }
  if (!isLocationComplete("nameless-island")) {
    closePanels();
    showScreen("map-screen");
    showToast("无名岛仍有尚未调查的痕迹。");
    return;
  }
  openCredits();
});
document.querySelector("#credits-skip").addEventListener("click", () => {
  const credits = document.querySelector("#credits-layer");
  credits.classList.remove("is-open");
  credits.setAttribute("aria-hidden", "true");
  showToast("调查已经完成。你仍可以回到地图补全记录。");
});
document.querySelector("#credits-return").addEventListener("click", () => {
  const credits = document.querySelector("#credits-layer");
  credits.classList.remove("is-open");
  credits.setAttribute("aria-hidden", "true");
  showScreen("opening");
  updateStartButton();
});

document.addEventListener("click", (event) => {
  syncBackgroundMusic();
  const interactive = event.target.closest("button, a");
  if (!interactive || interactive.disabled || interactive.matches(".hotspot, .dream-hotspot, .legend-claim")) return;
  playInkScratch();
}, true);

const finePointer = window.matchMedia("(pointer: fine)").matches;
document.body.classList.toggle("has-fine-pointer", finePointer);
document.addEventListener("pointermove", (event) => {
  if (!finePointer) return;
  quillCursor.style.left = `${event.clientX}px`;
  quillCursor.style.top = `${event.clientY}px`;
  batonCursor.style.left = `${event.clientX}px`;
  batonCursor.style.top = `${event.clientY}px`;
});

if (worldMapArt && CONTENT.map?.artwork) {
  worldMapArt.src = CONTENT.map.artwork;
  worldMapArt.alt = CONTENT.map.alt || "调查地图";
  worldMapArt.addEventListener("load", queueMapShroud);
}
window.addEventListener("resize", queueMapShroud);
renderMapPins();
renderPrologue();
syncComicUnlocks();
renderCredits();
updateProgressUI();
updateStartButton();
