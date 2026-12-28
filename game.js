const $ = selector => document.querySelector(selector);
const preview = new URLSearchParams(location.search).has("editor-preview");
const readLocal = key => {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
};
const draft = preview && (readLocal(Sonata.draftKey) || readLocal(Sonata.legacyDraftKey));
const CONTENT = Sonata.content(window.SONATA_CONTENT, draft);
const SAVE_KEY = Sonata.saveKey + (preview ? "-preview" : "");
const book = Sonata.create(CONTENT);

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
const backgroundMusic = new Audio();
backgroundMusic.loop = true;
backgroundMusic.preload = "none";
backgroundMusic.volume = 0.11;
let pendingCueTimer = null;
let toastTimer = null;
let currentLocation = null;
let currentSceneIndex = 0;
let zoom = 1;
let pan = { x: 0, y: 0 };
let activeTimelineModuleId = null;
let mapRevealFrame = null;
let activeComicIndex = 0;
let legendReturnTarget = null;
let publicationTruthView = false;
let publicationZoom = 1;
let lastLegendHoverAt = 0;

let state = book.restore(readLocal(SAVE_KEY) || (!preview && readLocal(Sonata.oldSaveKey)));
let progress = book.view(state);
let enteringDream = false;
let dreamTimer;
activeTimelineModuleId = state.currentCase;
activeComicIndex = Math.max(0, CONTENT.comics.pages.findIndex(p => p.id === state.activePage));
publicationTruthView = state.flipped;
function saveState() {
  const change = book.advance(state);
  progress = change.progress;
  if (state.flipped && !state.flipShown) publicationTruthView = true;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }
  catch { $("#storage-warning").hidden = false; }
  updateProgressUI();
  return change;
}

function shieldMap(flag) {
  document.querySelectorAll(".game-header, .game-layout, .game-nav").forEach(item => item.inert = flag);
}

function showScreen(id) {
  clearToast();
  screens.forEach((screen) => screen.classList.toggle("is-active", screen.id === id));
  if (id === "map-screen") loadMapArtwork();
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
  if (!backgroundMusic.src) backgroundMusic.src = "assets/ambient-deep-loop.mp3";
  backgroundMusic.play().catch(() => {
    // Browsers require the first playback to follow a player gesture.
  });
}

function playInkScratch(duration = 0.09, volume = 0.055, pageTurn = false) {
  if (!state.sound) return;
  ensureAudio();
  if (!audioContext) return;
  const now = audioContext.currentTime;
  const frameCount = Math.max(1, Math.floor(audioContext.sampleRate * duration));
  const buffer = audioContext.createBuffer(1, frameCount, audioContext.sampleRate);
  const samples = buffer.getChannelData(0);
  let last = 0;
  for (let index = 0; index < frameCount; index += 1) {
    const t = index / frameCount;
    const envelope = Math.sin(t * Math.PI) * (pageTurn ? .72 + .28 * Math.cos(10 * t) : 1);
    last = last * 0.28 + (Math.random() * 2 - 1) * 0.72;
    samples[index] = last * envelope;
  }
  const source = audioContext.createBufferSource();
  const highpass = audioContext.createBiquadFilter();
  const bandpass = audioContext.createBiquadFilter();
  const gain = audioContext.createGain();
  source.buffer = buffer;
  highpass.type = "highpass";
  highpass.frequency.setValueAtTime(pageTurn ? 280 : 520, now);
  bandpass.type = "bandpass";
  bandpass.frequency.setValueAtTime(pageTurn ? 930 : 1850, now);
  if (pageTurn) bandpass.frequency.linearRampToValueAtTime(3100, now + duration * .38);
  bandpass.frequency.linearRampToValueAtTime(pageTurn ? 1250 : 2350, now + duration);
  bandpass.Q.setValueAtTime(0.38, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  source.connect(highpass).connect(bandpass).connect(gain).connect(audioContext.destination);
  source.start(now);
  source.stop(now + duration + 0.01);
}

function turnLeaf(element, backwards = false) {
  if (state.reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  element.animate?.([
    { opacity: .68, transformOrigin: backwards ? "right" : "left",
      transform: "perspective(1100px) rotateY(" + (backwards ? -5 : 5) + "deg)" },
    { opacity: 1, transformOrigin: backwards ? "right" : "left", transform: "none" }
  ], { duration: 240, easing: "ease-out" });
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
}

function renderLegendArt() {
  const legend = CONTENT.legend || {};
  const legendArt = document.querySelector("#legend-art");
  const legendArtwork = String(legend.artwork || "").trim();
  const legendDisplay = legend.artworkDisplay || {};
  legendArt.classList.toggle("has-image", Boolean(legendArtwork));
  SonataArt.display(legendArt, legendArtwork, () => legendArt.classList.remove("has-image"));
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
  renderLegendArt();
  $(".legend-page").scrollTop = 0;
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

// Only the open scroll pane can request more images. A queued callback from an
// earlier pane must not download pages after a close or a reader mode switch.
let panelObserver = null;
function stopPanelImages() {
  panelObserver?.disconnect();
  panelObserver = null;
}

function watchPanelImages(panel) {
  const images = panel.querySelectorAll("img[data-src]");
  if (!images.length) return;
  function load(img) {
    SonataArt.display(img, img.dataset.src);
    delete img.dataset.src;
  }
  if (!window.IntersectionObserver) {
    images.forEach(img => {
      img.loading = "lazy";
      load(img);
    });
    return;
  }
  panelObserver = new IntersectionObserver((entries, observer) => {
    if (observer !== panelObserver) return;
    for (const entry of entries) {
      if (!entry.isIntersecting || !entry.target.dataset.src) continue;
      observer.unobserve(entry.target);
      load(entry.target);
    }
  }, { root: panel, rootMargin: "120px 0px" });
  images.forEach(img => panelObserver.observe(img));
}

function panelImage(src, alt, onError) {
  const img = new Image();
  img.alt = alt;
  img.decoding = "async";
  img.dataset.src = src;
  img.className = "is-pending";
  img.onload = () => img.classList.remove("is-pending");
  img.onerror = () => { img.remove(); onError?.(); };
  return img;
}

// Keep the map shortcuts available while reading. Immersive scenes stay separate.
function setPaperNavigation(id) {
  const view = {
    "desk-panel": "desk", "notebook-panel": "notebook", "clue-detail-panel": "notebook",
    "reward-panel": "notebook", "timeline-panel": "timeline", "comic-panel": "comics",
    "history-panel": "comics", "letter-panel": "letters"
  }[id];
  $("#map-screen").classList.toggle("has-paper", !!view);
  if (view) $(".game-nav").inert = false;
  for (const button of document.querySelectorAll(".game-nav button")) {
    const current = button.dataset.view === (view || "map");
    button.classList.toggle("is-current", current);
    if (current) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
}

function openPanel(id) {
  if (!state.introComplete || enteringDream || $("#credits-layer").classList.contains("is-open")) return;
  if (id === "history-panel" && !progress.historyOpen) return;
  if (id === "comic-panel" && !unlockedPages().length) return;
  if (id === "dream-panel" && !progress.forms.includes(state.dreamForm)) return;
  if (id === "reward-panel" && !state.reward) return;
  stopPanelImages();
  clearToast();
  hideScene();
  shieldMap(true);
  setPaperNavigation(id);
  document.body.classList.toggle("custom-cursor-active", id === "dream-panel");
  panels.forEach((panel) => {
    const open = panel.id === id;
    panel.classList.toggle("is-open", open);
    if (open) panel.scrollTop = 0;
    panel.setAttribute("aria-hidden", String(!open));
  });
  if (id === "notebook-panel") renderNotebook("records");
  if (id === "timeline-panel") {
    const active = CONTENT.rumorModules.find(m => m.id === activeTimelineModuleId);
    if (!active || (progress.pending && active !== progress.pending)) activeTimelineModuleId = progress.pending?.id || CONTENT.rumorModules.at(-1)?.id;
    renderTimeline();
  }
  if (id === "dream-panel") renderDream();
  if (id === "comic-panel") renderComics();
  if (id === "history-panel") renderHistory();
  if (id === "reward-panel") renderReward();
}

function closePanels() {
  stopPanelImages();
  clearToast();
  shieldMap(false);
  setPaperNavigation(null);
  panels.forEach((panel) => {
    panel.classList.remove("is-open");
    panel.setAttribute("aria-hidden", "true");
  });
  document.body.classList.remove("custom-cursor-active");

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


function lockReason(m) {
  if (isModuleSolved(m.id)) return "";
  if (m !== progress.pending) return "先完成前一则勘误";
  return isLegendJudged(m.id) ? "" : "尚未标记这处疑点";
}
function explainLock(m) {
  if (m !== progress.pending) showToast(lockReason(m));
  else showToast("请先在传说中标记这处疑点。", "重读传说", () => openLegend("timeline-panel"));
}
function markLegendClaim(moduleId) {
  if (isLegendJudged(moduleId)) {
    showToast("这处疑点已经记入传闻勘误。");
    return;
  }
  state.legendJudgments.push(moduleId);
  saveState();
  const selectedClaim = getLegendClaims().find((claim) => claim.module.id === moduleId);
  playLegendUnderlineCue(selectedClaim?.excerpt.length || 24);
  renderLegendPassages(moduleId);

  const actionLabel = state.introComplete ? "前往勘误" : "";
  const actionHandler = state.introComplete ? openErrataFromLegend : null;
  if (areAllLegendClaimsFound()) {
    showToast("【传说文本已全部搜索完毕】所有可疑之处均已记入传闻勘误，仍需史料加以验证。", actionLabel, actionHandler);
  } else if (progress.pending?.id === moduleId) {
    showToast("【传闻勘误已解锁】这处疑点已记入调查。", actionLabel, actionHandler);
  } else if (progress.pending && !progress.marked) {
    showToast("疑点已记下。尚有更早的传闻待核对，可以稍后重读传说。");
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
    ? `已标记全部疑点 ${foundCount} / ${total}`
    : `已标记疑点 ${foundCount} / ${total}`;
}

function getComicPages() {
  return CONTENT.comics?.pages || [];
}

function isModuleSolved(id) { return state.correctedRumorModules.includes(id); }
function clueLabel(c) { return c.kind === "final" ? "终章记录" : c.kind === "key" ? "关键线索" : "补充记录"; }
function getFoundClues() {
  return book.clues.filter(c => state.foundClues.includes(c.id) &&
    (c.locationId !== "nameless-island" || isLocationUnlocked(c.locationId)));
}
function getKeyCount() { return progress.count; }
function getLocationClues(id) { return book.clues.filter(c => c.locationId === id); }
function isLocationUnlocked(id,count) { return book.locationOpen(state,id,count); }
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

function isLetterAvailable(id) {
  if (id === "prologue") return state.readLetters.includes(id);
  return ["mentorFollowup", "anonymous"].includes(id) && progress.historyDone;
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

function research() {
  const { phase, pending, missing } = progress;
  const lines = [...(CONTENT.guidance[phase] || CONTENT.guidance.evidence)];
  if (phase === "mark" && pending) lines[0] += " · " + pending.title.split(" · ")[0];
  if (pending && ["evidence","reasoning"].includes(phase)) lines[0] = pending.title;
  const target = book.clues.find(c => missing.includes(c.id) && isLocationUnlocked(c.locationId))
    || book.clues.find(c => c.kind === "key" && !state.foundClues.includes(c.id) && isLocationUnlocked(c.locationId));
  if (target && (phase === pending?.id || (!pending && progress.count < book.quota))) {
    lines[2] += " 可留意" + target.locationName + "尚未核对的材料。";
  }
  return { lines, key: [phase, pending?.id, ...missing].join("/") };
}

function updateCurrentObjective() {
  const {phase, pending} = progress;
  const [title,copy] = research().lines;
  $("#current-objective-title").textContent = title;
  $("#current-objective-copy").textContent = copy;
  $("#current-objective-note").textContent = "勘误 " + state.correctedRumorModules.filter(id => state.attempts[id]).length + " / " + CONTENT.rumorModules.length
    + "　补充 " + progress.extra + " / " + progress.extraTotal + (state.reward ? "　✦ 全收集" : "");
  const action = $("#objective-action");
  const links = {
    mark:["重读传说", () => openLegend("map-screen")],
    comic:["查看图像残页", () => openPanel("comic-panel")],
    history:["阅读复原稿", () => openPanel("history-panel")],
    anonymous:["拆阅匿名来信", () => openArchivedLetter("anonymous")],
    end:["结束调查", openCredits], free:["重播片尾", openCredits],
    black:["休息片刻", rest], white:["休息片刻", rest]
  };
  const link = links[phase] || (pending && progress.marked && ["evidence","reasoning"].includes(phase) ? ["前往勘误",openErrataFromLegend] : null);
  action.hidden = !link;
  action.textContent = link?.[0] || "";
  action.onclick = link?.[1] || null;
}

function askMentor() {
  if (!state.introComplete) return;
  $(".archived-letter-page").classList.remove("anonymous-letter");
  const { key, lines } = research();
  const level = Math.min(3, (Number(state.advice[key]) || 0) + 1);
  state.advice[key] = level;
  saveState();
  $("#archived-letter-term").textContent = "研究答疑 · " + level + " / 3";
  $("#archived-letter-subject").textContent = lines[0];
  $("#archived-letter-sender").textContent = CONTENT.prologue.sender;
  $("#archived-letter-signature").textContent = CONTENT.prologue.signature;
  $("#archived-letter-status").textContent = "个人请教";
  const body = $("#archived-letter-body");
  body.replaceChildren();
  lines.slice(1,level+1).forEach(line => {
    const p = document.createElement("p");
    p.textContent = line;
    body.appendChild(p);
  });
  $("#archived-letter-action").hidden = true;
  $("#mentor-ask").hidden = level === 3;
  $("#mentor-ask").textContent = "再请教一步";
  openPanel("letter-panel");
}
function openArchivedLetter(letterId) {
  if (!isLetterAvailable(letterId)) return;
  const letter = getArchivedLetter(letterId);
  if (!letter) return;
  $(".archived-letter-page").classList.toggle("anonymous-letter", letterId === "anonymous");
  const firstRead = !state.readLetters.includes(letterId);
  if (firstRead) state.readLetters.push(letterId);
  if (firstRead) saveState();
  document.querySelector("#archived-letter-term").textContent = letter.term || "CORRESPONDENCE";
  document.querySelector("#archived-letter-subject").textContent = letter.subject || "无主题";
  document.querySelector("#archived-letter-sender").textContent = letter.sender || "未署名";
  document.querySelector("#archived-letter-status").textContent = letterId === "anonymous" ? "未登记 · 请谨慎核验" : "个人研究资料";
  document.querySelector("#archived-letter-signature").textContent = letter.signature || letter.sender || "未署名";
  document.querySelector("#archived-letter-body").innerHTML = String(letter.body || "").split(/\n\s*\n/).filter(Boolean).map((paragraph) => `<p>${paragraph.replace(/\n/g, "<br>")}</p>`).join("");
  $("#mentor-ask").hidden = letterId === "anonymous";
  $("#mentor-ask").textContent = "向导师请教";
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

function announcePages(ids) {
  if (!ids.length) return;
  const numbers = ids.map(id => getComicPages().findIndex(p => p.id === id) + 1);
  showToast("【图像残页已复原 · 第 " + numbers.join("、") + " 页】");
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

function drawMapShroud(revealingIds = [], revealProgress = 1) {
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
    const progress = revealingIds.includes(locationId) ? revealProgress : 1;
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

function loadMapArtwork() {
  if (worldMapArt.hasAttribute("src")) return;
  worldMapArt.alt = CONTENT.map?.alt || "调查地图";
  worldMapArt.onload = () => {
    worldMapArt.hidden = false;
    queueMapShroud();
  };
  worldMapArt.onerror = () => {
    worldMapArt.removeAttribute("src");
    showToast("地图暂时未加载，可直接点击地点继续调查。", "重试", loadMapArtwork);
  };
  SonataArt.display(worldMapArt, CONTENT.map?.artwork?.trim() || worldMapArt.dataset.src);
}

function queueMapShroud() {
  window.requestAnimationFrame(() => drawMapShroud());
}

function animateMapReveal(...locations) {
  const ids = locations.filter(id => isLocationUnlocked(id));
  if (!ids.length) return;
  window.cancelAnimationFrame(mapRevealFrame);
  const clear = () => mapPinLayer.querySelectorAll(".is-unlocking").forEach(pin => pin.classList.remove("is-unlocking"));
  clear();
  if (state.reduceMotion) {
    drawMapShroud();
    return;
  }
  for (const id of ids) mapPinLayer.querySelector(`[data-location="${id}"]`)?.classList.add("is-unlocking");
  const startedAt = performance.now();
  const duration = 980;
  const step = (now) => {
    const raw = Math.min(1, (now - startedAt) / duration);
    const eased = 1 - Math.pow(1 - raw, 3);
    drawMapShroud(ids, eased);
    if (raw < 1) mapRevealFrame = window.requestAnimationFrame(step);
    else {
      clear();
      drawMapShroud();
    }
  };
  mapRevealFrame = window.requestAnimationFrame(step);
}

function updateProgressUI() {
  $("#cover-sound").setAttribute("aria-label", state.sound ? "关闭声音" : "开启声音");
  $("#cover-sound").classList.toggle("muted", !state.sound);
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
  const update = progress.nextDream || progress.newSpot;
  dreamButton.classList.toggle("is-hidden", !progress.forms.length);
  dreamDeskItem.classList.toggle("is-hidden", !progress.forms.length);
  dreamButton.classList.toggle("has-update", !!update);
  dreamButton.setAttribute("aria-label", update ? "休息，有新梦境" : "休息");
  dreamDeskItem.querySelector("small").textContent = update ? "有新的细节显现" : "随时重新进入";
  $("#credit-replay").hidden = !progress.canEnd;
  $("#credit-replay").textContent = state.investigationComplete ? "重播片尾" : "结束调查";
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

function showSceneProgress() {
  const found = hotspotLayer.querySelectorAll(".is-found").length;
  $("#scene-progress").textContent = "已调查　" + found + " / " + hotspotLayer.children.length;
}

function openScene(locationId, sceneIndex = 0) {
  if (!state.introComplete) return;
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
  $(".scene-header-actions").classList.toggle("single-scene", scenes.length < 2);
  scenePlaceholder.dataset.tone = scene.placeholderTone || "archive";
  scenePlaceholder.hidden = Boolean(scene.artwork);
  SonataArt.display(sceneArt, scene.artwork, () => { scenePlaceholder.hidden = false; });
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
  showSceneProgress();
  closePanels();
  shieldMap(true);
  sceneLayer.classList.add("is-open");
  sceneLayer.setAttribute("aria-hidden", "false");
  document.body.classList.add("custom-cursor-active");
}

// A document keeps its paper when moved from the scene to a record or an exhibit.
// Use stable IDs, so an author can change titles without changing the material.
const paperById = new Map([
  ["archive-letter", "note"], ["archive-review", "newsprint"],
  ["theatre-program", "programme"], ["theatre-score", "worn"],
  ["cemetery-route", "ledger"], ["archive-ledger", "ledger"],
  ["refuge-cache", "worn"]
]);

function discoverClue(clue, button) {
  if (!sceneLayer.classList.contains("is-open") || currentLocation !== clue.locationId || !isLocationUnlocked(currentLocation) || !button.isConnected) return;
  clearToast();
  const isNew = !state.foundClues.includes(clue.id);
  const previousKeyCount = getKeyCount();
  let change;
  if (isNew) {
    state.foundClues.push(clue.id);
    button.classList.add("is-found");
    showSceneProgress();
    change = saveState();
  }
  playConfirmCue();
  $("#clue-type").textContent = clueLabel(clue);
  $("#island-to-history").hidden = clue.kind !== "final" || !progress.canEnd;
  $("#island-to-history").textContent = state.investigationComplete ? "重读复原稿 →" : "结束调查 →";
  $("#island-detail").hidden = clue.kind !== "final";
  $("#island-detail").onclick = () => openClueDetail(clue.id);
  clueCard.dataset.paper = paperById.get(clue.id) || "archive";
  clueCard.inert = false;
  clueCard.scrollTop = 0;
  document.querySelector("#clue-title").textContent = clue.title;
  document.querySelector("#clue-text").textContent = clue.text;
  const clueCardImage = document.querySelector("#clue-card-image");
  clueCardImage.textContent = clue.artwork ? "" : "线索图片";
  SonataArt.display(clueCardImage, clue.artwork, () => {
    clueCardImage.classList.remove("has-image");
    clueCardImage.textContent = "线索图片";
  });
  clueCardImage.classList.toggle("has-image", Boolean(clue.artwork));
  clueCard.classList.add("is-open");
  clueCard.setAttribute("aria-hidden", "false");
  if (!isNew) return;
  const keyCount = getKeyCount();
  const locations = Object.entries(CONTENT.locations).filter(([id]) =>
    !isLocationUnlocked(id, previousKeyCount) && isLocationUnlocked(id, keyCount));
  animateMapReveal(...locations.map(([id]) => id));

  if (change.newReward) showToast("【全收集】纪念藏页已收入调查簿。");
  else if (change.added.length) announcePages(change.added);
  else if (locations.length) showToast("【" + locations.map(([,l]) => l.name).join("、") + "已解锁】");
  else if (clue.kind === "optional") showToast("补充记录已自动收入调查簿。");
}

function applySceneTransform() {
  sceneArt.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`;
  document.querySelector("#zoom-value").textContent = `${Math.round(zoom * 100)}%`;
}

let notebookReturn = null;
function filterRecords() {
  const words = $("#note-search").value.trim().toLowerCase().split(/\s+/);
  let count = 0;
  for (const group of document.querySelectorAll("#notebook-content .record-group")) {
    let matched = 0;
    for (const record of group.querySelectorAll(".record-entry")) {
      const text = (group.querySelector("h3").textContent + record.textContent).toLowerCase();
      record.hidden = !words.every(word => text.includes(word));
      if (!record.hidden) matched++;
    }
    group.hidden = !matched;
    count += matched;
  }
  $("#note-count").textContent = count ? count + " 条" : "没有匹配记录";
}
$("#note-search").addEventListener("input", filterRecords);

function renderNotebook(tab) {
  const content = $("#notebook-content");
  $("#notebook-panel").scrollTop = 0;
  $(".index-search").hidden = true;
  $("#note-search").value = "";
  document.querySelectorAll("[data-note-tab]").forEach((button) => {
    button.classList.toggle("is-current", button.dataset.noteTab === tab);
    button.setAttribute("aria-pressed", String(button.dataset.noteTab === tab));
  });
  if (tab === "collection") { renderCollection(content); return; }
  if (tab === "records") {
    const found = getFoundClues();
    if (!found.length) {
      content.innerHTML = '<div class="empty-state"><p>还没有调查记录。<br>前往地图寻找第一个地点。</p></div>';
      return;
    }
    const grouped = Object.entries(CONTENT.locations).map(([id, location]) => ({ location, clues: found.filter((clue) => clue.locationId === id) })).filter((group) => group.clues.length);
    content.innerHTML = grouped.map(({ location, clues }) => `<section class="record-group"><h3>${location.name}</h3>${clues.map((clue) => `<div class="record-entry"><b>${clueLabel(clue)}</b><div><strong>${clue.title}</strong><p>${clue.text}</p><button class="record-link" data-clue-record="${clue.id}" type="button">阅读完整记录 <span>→</span></button></div></div>`).join("")}</section>`).join("");
    $(".index-search").hidden = false;
    filterRecords();
    content.querySelectorAll("[data-clue-record]").forEach((button) => button.addEventListener("click", () => openClueDetail(button.dataset.clueRecord)));
  } else if (tab === "history") {
    const solvedModules = getTimelineModules().filter((module) => isModuleSolved(module.id));
    content.innerHTML = solvedModules.length
      ? `<div class="record-group"><h3>第一阶段：传闻勘误</h3>${solvedModules.map((module) => `<div class="record-entry"><b>已更正</b><div><strong>${module.title}</strong><p>${module.correction}</p></div></div>`).join("")}${progress.historyOpen ? '<div class="record-entry"><b>完整</b><div><strong>全部传闻已经完成勘误</strong><p>完整的研究稿已经可以阅读。</p><button class="text-button" data-read-history type="button">阅读复原稿</button></div></div>' : ""}</div>`
      : '<div class="empty-state"><p>尚未更正任何传闻。<br>先在现实中收集能够相互印证的记录。</p></div>';
    content.querySelector("[data-read-history]")?.addEventListener("click", () => openPanel("history-panel"));
  } else {
    content.replaceChildren();
    const head = document.createElement("h3");
    head.textContent = state.encounters.length ? "无日期梦境" : "没有可以确认的梦境记录。";
    content.appendChild(head);
    for (const form of progress.forms) {
      if (!state.encounters.includes(form)) continue;
      const row = document.createElement("div");
      row.className = "record-group";
      const button = document.createElement("button");
      button.className = "record-link";
      button.textContent = form === "black" ? "重温黑色梦境 →" : "重温白色梦境 →";
      button.onclick = () => rest(form);
      row.appendChild(button);
      for (const spot of book.spots(form).filter(x => state.dreamFoundHotspots.includes(x.id))) {
        const p = document.createElement("p");
        p.textContent = spot.title + "　" + spot.text;
        row.appendChild(p);
      }
      content.appendChild(row);
    }
  }
}

function renderCollection(container) {
  const {found,total,extra,extraTotal,count} = progress;
  container.innerHTML = '<section class="record-group"><h3 id="collection-count"></h3><p id="collection-breakdown"></p><div id="missing-notes"></div>'
    + '<button class="record-link" id="view-reward" hidden>✦ 全收集纪念 · 查看藏页 →</button></section>';
  $("#collection-count").textContent = "资料收集　" + found + " / " + total;
  $("#collection-breakdown").textContent = "核心 " + count + " / " + book.quota + "　补充 " + extra + " / " + extraTotal
    + "　梦境 " + book.attainableSpots.filter(c => state.dreamFoundHotspots.includes(c.id)).length + " / " + book.attainableSpots.length
    + "　终章 " + (progress.historyDone ? progress.finalCount + " / " + progress.finalTotal : "待调查");
  const line = text => {
    const p = document.createElement("p");
    p.textContent = text;
    $("#missing-notes").appendChild(p);
  };
  for (const [id,loc] of Object.entries(CONTENT.locations)) {
    if (!isLocationUnlocked(id)) continue;
    const missing = getLocationClues(id).filter(c => !state.foundClues.includes(c.id));
    if (missing.length) line(loc.name + " · 还有 " + missing.length + " 处未曾细看。");
  }
  if (book.attainableSpots.some(p => !state.dreamFoundHotspots.includes(p.id))) line("梦中仍有未记下的细节。");
  if (!progress.historyDone) line("尚有未展开的卷页。");
  if (state.reward) {
    $("#view-reward").hidden = false;
    $("#view-reward").onclick = () => openPanel("reward-panel");
  }
}
function renderReward() {
  if (!state.reward) return;
  const reward = CONTENT.rewards;
  $("#reward-title").textContent = reward.title || "卷末藏页";
  const body = $("#reward-body");
  body.replaceChildren();
  const note = document.createElement("p");
  note.textContent = reward.note || "✦ 现存调查资料已全部归档。";
  body.appendChild(note);
  for (const item of reward.items) {
    const section = document.createElement("section");
    section.className = "comic-continuous-page";
    if (item.artwork?.trim()) {
      const img = panelImage(item.artwork, item.title || "纪念稿件");
      img.onclick = () => showImage(item.artwork, img.alt);
      section.appendChild(img);
    }
    const h = document.createElement("h3");
    h.textContent = item.title;
    const p = document.createElement("p");
    p.textContent = item.text;
    section.append(h,p);
    body.appendChild(section);
  }
  watchPanelImages($("#reward-panel"));
}
function openClueDetail(clueId) {
  const clue = getFoundClues().find((item) => item.id === clueId);
  if (!clue) return;
  $(".clue-detail-page").dataset.paper = paperById.get(clue.id) || "archive";
  const notes = $("#notebook-panel");
  notebookReturn = notes.classList.contains("is-open")
    ? { query: $("#note-search").value, top: notes.scrollTop, clueId } : null;
  document.querySelector("#clue-detail-meta").textContent = clue.kind === "final" ? "FINAL RECORD" : clue.kind === "key" ? "KEY INVESTIGATION RECORD" : "SUPPLEMENTARY RECORD";
  document.querySelector("#clue-detail-title").textContent = clue.title;
  document.querySelector("#clue-detail-location").textContent = `${clue.locationName} · ${clue.sceneTitle}`;
  const figure = document.querySelector("#clue-detail-figure");
  figure.classList.toggle("has-image", Boolean(clue.artwork));
  SonataArt.display(figure, clue.artwork, () => {
    figure.classList.remove("has-image");
    figure.querySelector(".clue-detail-placeholder").hidden = false;
  });
  figure.querySelector(".clue-detail-placeholder").hidden = Boolean(clue.artwork);
  const body = document.querySelector("#clue-detail-body");
  body.innerHTML = "";
  String(clue.fullText || clue.text || "").split(/\n\s*\n/).filter(Boolean).forEach((paragraph) => {
    const element = document.createElement("p");
    element.textContent = paragraph;
    body.appendChild(element);
  });
  $("#detail-end").hidden = clue.kind !== "final" || !progress.canEnd || state.investigationComplete;
  openPanel("clue-detail-panel");
}

function renderRumorPublication() {
  const legend = CONTENT.legend || {};
  const modules = getTimelineModules();
  const solvedCount = modules.filter((module) => isModuleSolved(module.id)).length;
  const complete = progress.continuous;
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
    ? (showingTruth ? "真相图像 · 可切换至原始刊物" : "全部勘误完成 · 点击图像查看另一面")
    : progress.allSolved ? "已更正 " + solvedCount + " / " + modules.length + " · " + research().lines[1]
    : `已更正 ${solvedCount} / ${modules.length} · 每完成一项，刊物上会留下新的阴影`;

  visual.disabled = !complete;
  visual.classList.toggle("is-complete", complete);
  visual.classList.toggle("is-truth", showingTruth);
  visual.classList.toggle("has-image", Boolean(artwork));
  SonataArt.display(visual, artwork, () => {
    visual.classList.remove("has-image");
    placeholder.hidden = false;
  });
  visual.style.backgroundSize = artworkDisplay.fit === "cover" ? "cover" : "contain";
  visual.style.backgroundPosition = `${Number(artworkDisplay.x ?? 50)}% ${Number(artworkDisplay.y ?? 50)}%`;
  visual.setAttribute("aria-label", complete
    ? (showingTruth ? (legend.correctedAlt || "完成勘误后显现的真相图像") : `${legend.alt || "关于琴的传说形象"}，点击切换图像`)
    : `${legend.alt || "关于琴的传说形象"}，已完成 ${solvedCount} 项勘误`);
  placeholder.textContent = showingTruth ? "真相图像" : "传说配图";
  placeholder.hidden = Boolean(artwork);
  switchMark.textContent = complete ? (showingTruth ? "点击放大观赏真相图" : "点击翻到刊物的另一面") : "调查与梦境相印证后可切换";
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
  if (!progress.continuous) return;
  showImage(CONTENT.legend.correctedArtwork, CONTENT.legend.correctedAlt);
}
function showImage(artwork, alt) {
  if (!artwork) return showToast("这幅图像尚待装裱。");
  const image = $("#publication-lightbox-image");
  image.onerror = () => { closePublicationLightbox(); showToast("这幅图像暂时无法显示。"); };
  SonataArt.display(image, artwork);
  image.alt = alt || "图像放大";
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
  const modules = CONTENT.rumorModules;
  const active = modules.find(m => m.id === activeTimelineModuleId) || progress.pending || modules[0];
  if (!active) return;
  activeTimelineModuleId = active.id;
  const solved = isModuleSolved(active.id);
  const locked = !!lockReason(active);
  const attempt = state.attempts[active.id];
  const reasoning = !solved && attempt.passed;
  $("#errata-judgment-progress").textContent = modules.filter(m => isLegendJudged(m.id)).length + " / " + modules.length;
  $("#errata-evidence-progress").textContent = progress.count + " / " + book.quota;
  $("#errata-readiness").classList.toggle("is-ready", progress.ready || progress.allSolved);
  $("#errata-readiness-note").textContent = research().lines[1];
  $("#timeline-history").hidden = !progress.historyOpen;
  $("#timeline-comics").hidden = !progress.continuous;
  $("#timeline-rest").hidden = !(progress.allSolved && progress.nextDream);
  const tabs = $("#timeline-modules");
  tabs.replaceChildren();
  for (const m of modules) {
    const button = document.createElement("button");
    button.className = "timeline-module";
    button.classList.toggle("is-current", active === m);
    button.classList.toggle("is-solved", isModuleSolved(m.id));
    button.classList.toggle("is-locked", !!lockReason(m));
    const title = document.createElement("b");
    const parts = m.title.split(" · ");
    if (parts.length === 2) {
      const number = document.createElement("span");
      number.className = "case-number";
      number.textContent = parts[0];
      const divider = document.createElement("span");
      divider.className = "case-divider";
      divider.textContent = " · ";
      title.append(number, divider, document.createTextNode(parts[1]));
    } else {
      title.textContent = m.title;
    }
    const status = document.createElement("small");
    status.textContent = lockReason(m) || (isModuleSolved(m.id) ? "更正已经归档" :
      state.attempts[m.id].passed ? "等待写下结论" : "等待核对证据");
    button.append(title,status);
    button.setAttribute("aria-label", m.title + " " + status.textContent);
    if (active === m) button.setAttribute("aria-current", "step");
    button.onclick = () => {
      if (lockReason(m)) return explainLock(m);
      activeTimelineModuleId = state.currentCase = m.id;
      saveState();
      renderTimeline();
    };
    tabs.appendChild(button);
  }
  $("#rumor-statement").textContent = locked ? "疑点尚待核对。" : active.rumor;
  $("#rumor-statement").classList.toggle("is-corrected", solved);
  $("#timeline-intro").textContent = locked ? lockReason(active) : solved ? "本则勘误已收入调查簿。" :
    reasoning ? "二 · 根据已核对的记录，选择一项有据可依的判断。" :
    "一 · 勾选能共同检验这句话的记录，旁证可以一并附上。";
  const result = $("#correction-result");
  result.hidden = !solved;
  result.replaceChildren();
  if (solved) {
    const heading = document.createElement("span");
    heading.textContent = "更正后的结论";
    const p = document.createElement("p");
    p.textContent = active.correction;
    result.append(heading,p);
  }
  const cards = $("#timeline-cards");
  cards.replaceChildren();
  const found = getFoundClues();
  const selected = attempt.selected.length || !solved ? attempt.selected : active.evidenceIds;
  const count = $("#selection-count");
  count.hidden = locked || solved || reasoning;
  count.textContent = "已选 " + selected.length + " 条";
  if (!found.length && !locked) cards.textContent = "还没有可以核对的调查记录。";
  for (const clue of found) {
    if (locked || ((reasoning || solved) && !selected.includes(clue.id))) continue;
    const card = document.createElement("button");
    card.className = "evidence-card";
    card.dataset.paper = paperById.get(clue.id) || "archive";
    card.disabled = solved || reasoning;
    const checked = selected.includes(clue.id);
    card.classList.toggle("is-selected", checked);
    card.setAttribute("aria-pressed", String(checked));
    card.innerHTML = "<span>调查记录</span><div><h3></h3><p></p><small></small></div>";
    card.querySelector("h3").textContent = clue.title;
    card.querySelector("p").textContent = clue.text;
    card.querySelector("small").textContent = clue.locationName + " · " + clue.sceneTitle;
    card.onclick = () => {
      if (active !== progress.pending || attempt.passed || lockReason(active)) return;
      const was = attempt.selected.includes(clue.id);
      attempt.selected = was ? attempt.selected.filter(id => id !== clue.id) : [...attempt.selected,clue.id];
      card.classList.toggle("is-selected", !was);
      card.setAttribute("aria-pressed", String(!was));
      $("#timeline-submit").disabled = !attempt.selected.length;
      count.textContent = "已选 " + attempt.selected.length + " 条";
      $("#errata-feedback").textContent = "";
      saveState();
    };
    cards.appendChild(card);
  }
  const choices = $("#conclusion-options");
  choices.replaceChildren();
  choices.hidden = !reasoning;
  if (reasoning) {
    const heading = document.createElement("legend");
    heading.textContent = "二 · 写下推理结论";
    choices.appendChild(heading);
    active.choices.forEach((option, i) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "reasoning";
      input.checked = attempt.choice === i;
      input.onchange = () => {
        if (active !== progress.pending || !attempt.passed) return;
        attempt.choice = i;
        $("#errata-feedback").textContent = "";
        $("#timeline-submit").disabled = false;
        saveState();
      };
      label.append(input,document.createTextNode(option));
      choices.appendChild(label);
    });
  }
  $("#errata-feedback").textContent = "";
  const submit = $("#timeline-submit");
  submit.hidden = locked || solved;
  submit.textContent = reasoning ? "提交结论" : "提交证据";
  submit.disabled = reasoning ? attempt.choice === null : !selected.length;
  $("#timeline-hint").hidden = solved && !progress.pending;
  $("#next-errata").hidden = !solved || !progress.pending;
  $("#next-errata").textContent = progress.marked ? "下一则勘误" : "重读传说并标记";
}

function submitTimeline() {
  if (!$("#timeline-panel").classList.contains("is-open")) return;
  const status = book.submit(state, activeTimelineModuleId);
  if (status === "locked") return;
  if (!["passed","solved"].includes(status)) {
    const p = $("#errata-feedback");
    p.textContent = CONTENT.feedback[status];
    p.animate?.([{opacity:.45},{opacity:1}],{duration:state.reduceMotion ? 0 : 250});
    return;
  }
  const change = saveState();
  playTimelineSuccessCue();
  renderTimeline();
  const target = status === "passed" ? $("#conclusion-options") : $("#correction-result");
  target.scrollIntoView({block:"center"});
  if (progress.continuous && !state.flipShown) showFlip();
  else if (change.added.length) announcePages(change.added);
}

function showFlip() {
  if (!progress.continuous || state.flipShown) return;
  if (!$("#timeline-panel").classList.contains("is-open")) openPanel("timeline-panel");
  publicationTruthView = true;
  renderRumorPublication();
  $("#timeline-panel").scrollTop = 0;
  $("#publication-visual").classList.add("turn-page");
  state.flipShown = true;
  saveState();
  showToast("图像残页已齐备。", "连续阅读", startReading);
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

function rest(requested) {
  if (enteringDream || !state.introComplete || !progress.forms.length) return;
  const form = progress.forms.includes(requested) && state.encounters.includes(requested)
    ? requested : progress.nextDream || progress.newSpot || (progress.forms.includes(state.dreamForm) ? state.dreamForm : "black");
  state.dreamForm = form;
  if (state.encounters.includes(form)) return openPanel("dream-panel");
  enteringDream = true;
  closePanels();
  hideScene();
  shieldMap(true);
  const layer = $("#dream-intro-layer");
  layer.classList.add("is-open");
  layer.setAttribute("aria-hidden","false");
  const duration = playDreamPrelude();
  dreamTimer = window.setTimeout(() => {
    enteringDream = false;
    layer.classList.remove("is-open");
    layer.setAttribute("aria-hidden","true");
    openPanel("dream-panel");
  },state.reduceMotion ? Math.min(1800,duration) : duration);
}

function renderDream() {
  const form = state.dreamForm;
  if (!progress.forms.includes(form)) return;
  if (!state.encounters.includes(form)) state.encounters.push(form);
  const clues = dreamSpots(form,getKeyCount());
  for (const spot of clues) if (!state.seenSpots.includes(spot.id)) state.seenSpots.push(spot.id);
  saveState();
  const fallback = form === "black" ? "他没有开口。远处却传来一段无法辨认的旋律。" : "光向外铺开，原本被黑暗藏起的轮廓逐渐显现。";
  $("#dream-caption").textContent = (CONTENT.dream.dialogueEnabled && CONTENT.dream.encounters[form]) || fallback;
  const dream = document.querySelector("#dream-scene");
  dream.classList.toggle("is-black", state.dreamForm === "black");
  dream.classList.toggle("is-white", state.dreamForm === "white");
  const dreamFigure = dream.querySelector(".dream-figure");
  const dreamArtwork = state.dreamForm === "black" ? CONTENT.dream.blackArtwork : CONTENT.dream.whiteArtwork;
  SonataArt.display(dreamFigure, dreamArtwork, () => dreamFigure.classList.remove("has-image"));
  dreamFigure.classList.toggle("has-image", Boolean(dreamArtwork));
  const light = document.querySelector("#light-switch");
  light.disabled = !progress.forms.includes("white");
  light.querySelector("span").textContent = light.disabled ? "光点尚未回应" : form === "black" ? "放出光点" : "收回光点";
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
  if (!$("#dream-panel").classList.contains("is-open") || !dreamSpots(state.dreamForm,getKeyCount()).includes(clue)) return;
  if (!state.dreamFoundHotspots.includes(clue.id)) state.dreamFoundHotspots.push(clue.id);
  const change = saveState();
  playConfirmCue();
  $("#dream-caption").textContent = clue.text || "梦境中留下了一处无法解释的细节。";
  if (change.newReward) showToast("【全收集】纪念藏页已收入调查簿。");
  else announcePages(change.added);
}

function startReading() {
  if (!progress.continuous) return;
  state.continuous = true;
  saveState();
  openPanel("comic-panel");
}

function pageSource(item) {
  return state.pageSources[item.id] === "restored" ? "复原补页" : "调查所得";
}

function displayReadingProgress() {
  const total = getComicPages().length;
  const missing = getComicPages().find(p => !state.readPages.includes(p.id));
  const button = $("#comic-to-history");
  button.hidden = !(progress.historyOpen || (state.continuous && progress.completeRead));
  const next = $("#comic-resume");
  next.hidden = !state.continuous || !missing;
  if (missing) next.textContent = "接读第 " + (getComicPages().indexOf(missing)+1) + " 页 →";
  const count = unlockedPages().length;
  $("#comic-progress").textContent = state.continuous ? "连读进度　" + (total - getComicPages().filter(p => !state.readPages.includes(p.id)).length) + " / " + total
    : "图像残页已复原 " + count + " / " + total + (progress.continuous ? "，可连续阅读。" : "。");
}

// Count only pages actually brought into the visible, continuous reader.
function trackReading() {
  if (!state.continuous || !progress.continuous || !$("#comic-panel").classList.contains("is-open")) return;
  const reader = $("#comic-continuous");
  const { top, bottom } = reader.getBoundingClientRect();
  if (bottom <= top) return;
  let changed = false;
  for (const page of reader.children) {
    if (state.readPages.includes(page.dataset.page)) continue;
    if (page.querySelector("img.is-pending")) break;
    const rect = page.getBoundingClientRect();
    const overlap = Math.min(rect.bottom,bottom) - Math.max(rect.top,top);
    // Scrolling straight to the controls must not credit a later page out of order.
    if (rect.height <= 0 || overlap < Math.min(rect.height,bottom - top) * .35) break;
    state.readPages.push(page.dataset.page);
    changed = true;
  }
  if (changed) { saveState(); displayReadingProgress(); }
}

function renderComics() {
  stopPanelImages();
  const pages = getComicPages();
  const unlockedIds = new Set(state.unlockedComicPages || []);
  const unlockedIndexes = pages.map((page, index) => unlockedIds.has(page.id) ? index : -1).filter((index) => index >= 0);
  if (!unlockedIndexes.length) { closePanels(); return; }
  const allUnlocked = progress.continuous;
  if (!allUnlocked) state.continuous = false;

  if (!unlockedIndexes.includes(activeComicIndex)) activeComicIndex = unlockedIndexes[0];
  const page = pages[activeComicIndex];
  document.querySelector("#comic-panel-title").textContent = CONTENT.comics?.title || "图像残页";
  document.querySelector("#comic-page-count").textContent = `${activeComicIndex + 1} / ${pages.length} · ${pageSource(page)}`;
  document.querySelector("#comic-page-title").textContent = page.title || `残页 ${activeComicIndex + 1}`;
  document.querySelector("#comic-caption").textContent = page.caption || "";
  const image = document.querySelector("#comic-image");
  const placeholder = document.querySelector("#comic-placeholder");
  const artwork = state.continuous ? "" : page.artwork?.trim();
  image.hidden = !artwork;
  const enlarge = $("#comic-enlarge");
  enlarge.hidden = !artwork;
  enlarge.onclick = image.onclick = () => {
    if (unlockedPages().includes(page)) showImage(page.artwork,page.title);
  };
  image.onerror = () => { image.hidden = enlarge.hidden = true; placeholder.hidden = false; };
  placeholder.hidden = Boolean(artwork);
  if (artwork) {
    image.alt = page.title || `图像残页第 ${activeComicIndex + 1} 页`;
    SonataArt.display(image, artwork);
  } else {
    SonataArt.display(image, "");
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
    if (unlocked) button.addEventListener("click", () => { choosePage(index); });
    strip.appendChild(button);
  });
  const currentUnlockedPosition = unlockedIndexes.indexOf(activeComicIndex);
  document.querySelector("#comic-prev").disabled = currentUnlockedPosition <= 0 || state.continuous;
  document.querySelector("#comic-next").disabled = currentUnlockedPosition >= unlockedIndexes.length - 1 || state.continuous;
  const continuousToggle = document.querySelector("#comic-continuous-toggle");
  continuousToggle.hidden = !allUnlocked;
  continuousToggle.textContent = state.continuous ? "返回单页" : "连续阅读";
  const reader = document.querySelector("#comic-reader");
  const continuous = document.querySelector("#comic-continuous");
  reader.hidden = state.continuous;
  continuous.hidden = !state.continuous;
  $("#comic-panel").classList.toggle("is-reading", state.continuous);
  continuous.innerHTML = "";
  if (state.continuous) {
    pages.forEach((item, index) => {
      const section = document.createElement("section");
      section.className = "comic-continuous-page";
      section.dataset.page = item.id;
      const figure = document.createElement("figure");
      const showPlaceholder = () => {
        const empty = $("#comic-placeholder").cloneNode(true);
        empty.removeAttribute("id");
        empty.hidden = false;
        empty.querySelector("b").textContent = item.title || "残页 " + (index + 1);
        figure.replaceChildren(empty);
      };
      if (item.artwork?.trim()) {
        const pageImage = panelImage(item.artwork, item.title || `图像残页第 ${index + 1} 页`, showPlaceholder);
        pageImage.onclick = () => showImage(item.artwork,item.title);
        figure.appendChild(pageImage);
      } else {
        showPlaceholder();
      }
      const heading = document.createElement("h3");
      heading.textContent = (item.title || "残页 " + (index + 1)) + " · " + pageSource(item);
      const caption = document.createElement("p");
      caption.textContent = item.caption || "";
      section.append(figure, heading, caption);
      continuous.appendChild(section);
    });
    continuous.scrollTop = 0;
    watchPanelImages(continuous);
  }

  displayReadingProgress();
  if (state.continuous) window.requestAnimationFrame(trackReading);
}
function choosePage(index) {
  const page = getComicPages()[index];
  if (!page || !unlockedPages().includes(page)) return;
  const backwards = index < activeComicIndex;
  activeComicIndex = index;
  state.activePage = page.id;
  state.continuous = false;
  saveState();
  renderComics();
  $("#comic-panel").scrollTop = 0;
  turnLeaf($("#comic-figure"), backwards);
}
function renderHistory() {
  if (!progress.historyOpen) return;
  $("#finish-investigation").textContent = !state.historyRead ? "读毕，寄出复原稿" :
    state.investigationComplete ? "重播片尾" : progress.canEnd ? "结束调查" :
    state.readLetters.includes("anonymous") ? "返回地图调查" : "查阅匿名来信";
  const article = $("#history-article");
  article.replaceChildren();
  for (const block of CONTENT.history) {
    const section = document.createElement("section");
    section.className = "history-block";
    const figure = document.createElement("div");
    figure.className = "history-image";
    const showPlaceholder = () => { figure.textContent = "章节配图"; };
    if (block.artwork?.trim()) {
      figure.appendChild(panelImage(block.artwork, block.title || "章节配图", showPlaceholder));
    } else {
      showPlaceholder();
    }
    const copy = document.createElement("div");
    copy.className = "history-copy";
    const title = document.createElement("h3");
    title.textContent = block.title;
    const paragraph = document.createElement("p");
    paragraph.textContent = block.text || "";
    copy.append(title, paragraph);
    section.append(figure, copy);
    article.appendChild(section);
  }
  watchPanelImages($("#history-panel"));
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
  if (!progress.canEnd || $("#credits-layer").classList.contains("is-open")) return;
  hideScene();
  state.investigationComplete = true;
  saveState();
  renderCredits();
  closePanels();
  shieldMap(true);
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
  const continued = state.introComplete || state.readLetters.includes("prologue");
  $("#start-game").textContent = state.investigationComplete ? "继续游戏 · 自由探索" : continued ? "继续调查" : "开始调查";
  $("#new-game").hidden = !continued;
}
$("#start-game").addEventListener("click", () => {
  ensureAudio();
  if (state.introComplete) {
    showScreen("map-screen");
    updateProgressUI();
    if (progress.continuous && !state.flipShown) showFlip();
    return;
  }
  resetMailView();
  if (state.readLetters.includes("prologue")) { openLegend(); return; }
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
  if (!progress.continuous) return;
  if (publicationTruthView) {
    openPublicationLightbox();
    return;
  }
  publicationTruthView = true;
  playTone(659.25, 0.12, 0.028, 1.002);
  renderRumorPublication();
});
document.querySelector("#publication-toggle").addEventListener("click", () => {
  if (!progress.continuous) return;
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
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  if ($("#publication-lightbox").classList.contains("is-open")) {
    if (event.key === "Escape") closePublicationLightbox();
    return;
  }
  if (event.key === "Escape") {
    if (event.target === $("#note-search") && event.target.value) return;
    if ($("#legend-screen").classList.contains("is-active") && legendReturnTarget) $("#enter-map").click();
    else if (clueCard.classList.contains("is-open")) $("#clue-close").click();
    else if (sceneLayer.classList.contains("is-open")) $("#scene-back").click();
    else $(".panel-layer.is-open :is(.panel-close, #clue-detail-back, #reward-back)")?.click();
    return;
  }
  if (event.target.matches("input, textarea, select, [contenteditable]")) return;
  const dir = event.key === "ArrowLeft" ? "prev" : event.key === "ArrowRight" ? "next" : "";
  if (!dir) return;
  if (sceneLayer.classList.contains("is-open") && !clueCard.classList.contains("is-open")) $("#scene-" + dir).click();
  else if ($("#comic-panel").classList.contains("is-open") && !state.continuous) $("#comic-" + dir).click();
});
document.querySelector("#enter-map").addEventListener("click", () => {
  if (legendReturnTarget) {
    const target = legendReturnTarget;
    legendReturnTarget = null;
    showScreen("map-screen");
    if (target !== "map-screen") openPanel(target);
    return;
  }
  if (!state.readLetters.includes("prologue")) return;
  state.legendRead = true;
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
});
document.querySelector("#scene-back").addEventListener("click", () => {
  hideScene();
  shieldMap(false);
  clearToast();
});
document.querySelector("#scene-prev").addEventListener("click", () => openScene(currentLocation, currentSceneIndex - 1));
document.querySelector("#scene-next").addEventListener("click", () => openScene(currentLocation, currentSceneIndex + 1));
document.querySelector("#clue-close").addEventListener("click", () => {
  hideClue();
  clearToast();
});
document.querySelector("#zoom-in").addEventListener("click", () => { zoom = Math.min(2.5, zoom + .2); applySceneTransform(); });
document.querySelector("#zoom-out").addEventListener("click", () => { zoom = Math.max(1, zoom - .2); if (zoom === 1) pan = { x: 0, y: 0 }; applySceneTransform(); });
document.querySelector("#zoom-reset").addEventListener("click", () => { zoom = 1; pan = { x: 0, y: 0 }; applySceneTransform(); });
document.querySelector("#observe-toggle").addEventListener("click", (event) => {
  const active = sceneLayer.classList.toggle("observe-mode");
  event.currentTarget.classList.toggle("is-active", active);
  event.currentTarget.setAttribute("aria-pressed", String(active));
});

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
    if (view === "dream") return rest();
    if (view === "comics" && !(state.unlockedComicPages || []).length) return;
    const target = { desk: "desk-panel", notebook: "notebook-panel", timeline: "timeline-panel", comics: "comic-panel", dream: "dream-panel" }[view];
    if (target && !document.getElementById(target).classList.contains("is-open")) openPanel(target);
  });
});
document.querySelectorAll("[data-open-panel]").forEach((button) => button.addEventListener("click", () => {
  if (button.dataset.openPanel === "dream-panel") return rest();
  if (button.dataset.openPanel === "comic-panel" && !(state.unlockedComicPages || []).length) return;
  openPanel(button.dataset.openPanel);
}));

document.querySelectorAll(".panel-close").forEach((button) => button.addEventListener("click", () => {
  const waking = !!button.closest("#dream-panel");
  closePanels();
  if (waking) showFlip();
}));
document.querySelectorAll("[data-note-tab]").forEach((button) => button.onclick = () => {
  if (button.classList.contains("is-current")) return;
  renderNotebook(button.dataset.noteTab);
  turnLeaf($("#notebook-content"));
});
$("#clue-detail-back").onclick = () => {
  openPanel("notebook-panel");
  if (!notebookReturn) return;
  $("#note-search").value = notebookReturn.query;
  filterRecords();
  $("#notebook-panel").scrollTop = notebookReturn.top;
  const last = [...document.querySelectorAll("[data-clue-record]")].find(b => b.dataset.clueRecord === notebookReturn.clueId);
  last?.focus({ preventScroll: true });
  notebookReturn = null;
};
$("#reward-back").onclick = () => { openPanel("notebook-panel"); renderNotebook("collection"); };
$("#ask-mentor").onclick = $("#mentor-ask").onclick = askMentor;
$("#credit-replay").onclick = $("#detail-end").onclick = openCredits;
$("#timeline-submit").onclick = submitTimeline;
$("#timeline-rest").onclick = () => rest();
$("#timeline-hint").onclick = () => showToast(research().lines[1]);
$("#next-errata").onclick = () => {
  if (!progress.pending) return;
  if (!progress.marked) return openLegend("timeline-panel");
  activeTimelineModuleId = state.currentCase = progress.pending.id;
  saveState();
  renderTimeline();
  $("#timeline-modules").scrollIntoView({block:"start"});
};
$("#light-switch").onclick = () => {
  if (!progress.forms.includes("white") || !$("#dream-panel").classList.contains("is-open")) return;
  state.dreamForm = state.dreamForm === "black" ? "white" : "black";
  playTone(state.dreamForm === "white" ? 698.46 : 349.23, .18, .035);
  renderDream();
};
function shiftPage(n) {
  const pages = unlockedPages();
  const index = pages.indexOf(getComicPages()[activeComicIndex]);
  if (index >= 0 && pages[index+n]) choosePage(getComicPages().indexOf(pages[index+n]));
}
$("#comic-prev").onclick = () => shiftPage(-1);
$("#comic-next").onclick = () => shiftPage(1);
const comicScroll = $("#comic-continuous");
comicScroll.addEventListener("scroll", trackReading, { passive:true });
// Re-evaluate visibility once the illustration or its fallback has settled.
for (const event of ["load", "error"]) {
  comicScroll.addEventListener(event, () => requestAnimationFrame(trackReading), true);
}
window.addEventListener("resize",trackReading);
$("#comic-resume").onclick = () => {
  if (!state.continuous || !progress.continuous) return;
  const target = [...$("#comic-continuous").children].find(page => !state.readPages.includes(page.dataset.page));
  target?.scrollIntoView({block:"start"});
  trackReading();
};
$("#comic-continuous-toggle").onclick = () => {
  if (!progress.continuous) return;
  state.continuous = !state.continuous;
  saveState();
  renderComics();
  $("#comic-panel").scrollTop = 0;
};
$("#timeline-comics").onclick = startReading;
$("#timeline-history").onclick = () => openPanel("history-panel");
$("#island-to-history").onclick = () => {
  if (!progress.canEnd) return;
  if (state.investigationComplete) openPanel("history-panel");
  else openCredits();
};
$("#comic-to-history").onclick = () => {
  if (!progress.completeRead || !$("#comic-panel").classList.contains("is-open") || !(state.continuous || progress.historyOpen)) return;
  state.comicFinalViewed = true;
  state.continuous = false;
  saveState();
  openPanel("history-panel");
  $("#history-panel").classList.add("is-revealing");
  window.setTimeout(() => $("#history-panel").classList.remove("is-revealing"),900);
};
function toggleSound() {
  state.sound = !state.sound;
  saveState();
  syncBackgroundMusic();
  if (state.sound) playTone(440, .09);
  showToast(state.sound ? "声音已开启" : "声音已关闭");
}
soundToggle.addEventListener("click", toggleSound);
$("#cover-sound").addEventListener("click", toggleSound);
document.querySelector("#settings-open").addEventListener("click", () => openPanel("settings-panel"));
settingsSound.addEventListener("change", () => { state.sound = settingsSound.checked; saveState(); syncBackgroundMusic(); if (state.sound) playTone(440, .09); });
settingsMotion.addEventListener("change", () => { state.reduceMotion = settingsMotion.checked; saveState(); });

function newGame() {
  if (!window.confirm("重新开始会覆盖本次调查的进度。确定开始新游戏吗？")) return;
  window.clearTimeout(dreamTimer);
  enteringDream = false;
  state = book.restore({ sound: state.sound, reduceMotion: state.reduceMotion });
  activeTimelineModuleId = null;
  publicationTruthView = false;
  activeComicIndex = 0;
  legendReturnTarget = null;
  $("#publication-visual").classList.remove("turn-page");
  $("#history-article").replaceChildren();
  $("#comic-continuous").replaceChildren();
  closePanels();
  hideScene();
  renderMapPins();
  saveState();
  updateStartButton();
  renderPrologue();
  showScreen("opening");
}
$("#new-game").onclick = $("#reset-progress").onclick = newGame;
$("#finish-investigation").onclick = () => {
  if (!progress.historyOpen || !$("#history-panel").classList.contains("is-open")) return;
  if (!progress.historyDone) {
    state.historyRead = true;
    saveState();
    closePanels();
    showToast("【资料匣】收到导师回信和一封匿名来信。", "查阅匿名来信", () => openArchivedLetter("anonymous"));
  } else if (!state.readLetters.includes("anonymous")) openArchivedLetter("anonymous");
  else if (!progress.canEnd) {
    closePanels();
    showToast("无名岛仍有尚未调查的痕迹。");
  } else openCredits();
};
function returnToTitle() {
  const credits = $("#credits-layer");
  if (!credits.classList.contains("is-open")) return;
  saveState();
  credits.classList.remove("is-open");
  credits.setAttribute("aria-hidden","true");
  shieldMap(false);
  showScreen("opening");
  updateStartButton();
}
$("#credits-skip").onclick = $("#credits-return").onclick = returnToTitle;
document.addEventListener("click", (event) => {
  if (!event.target.closest("#cover-sound, #sound-toggle, #settings-sound")) syncBackgroundMusic();
  const interactive = event.target.closest("button, a");
  if (!interactive || interactive.disabled || interactive.matches(".hotspot, .dream-hotspot, .legend-claim")) return;
  if (interactive.matches(`
    #open-mail, #open-legend, #header-open-legend, #open-publication-legend,
    [data-resource-legend], [data-letter-id], [data-clue-record], [data-note-tab]:not(.is-current),
    #comic-prev, #comic-next, #comic-page-strip button, #comic-resume, #comic-to-history,
    #timeline-history, [data-read-history], #next-errata
  `)) {
    playInkScratch(.27, .042, true);
    return;
  }
  playInkScratch();
}, true);

// Limit casual saving to artwork surfaces. Leave text, touch scrolling, scene
// panning, pinch zoom and the editor's own export controls alone.
const artSurface = "img, #map-paper, #scene-art, #clue-card-image, #clue-detail-figure, #legend-art, #publication-visual, .dream-figure, #dream-hotspot-layer";
for (const type of ["contextmenu", "dragstart"]) {
  document.querySelector("#game").addEventListener(type, event => {
    if (event.target.closest(artSurface)) event.preventDefault();
  }, true);
}

const finePointer = window.matchMedia("(pointer: fine) and (min-width: 761px)");
const quillImage = quillCursor.querySelector("img");
function updateCursor() {
  document.body.classList.toggle("has-fine-pointer", finePointer.matches && quillImage.naturalWidth > 0);
}
quillImage.onload = updateCursor;
finePointer.addEventListener?.("change", updateCursor);
document.addEventListener("pointermove", (event) => {
  if (!finePointer.matches || event.pointerType === "touch") return;
  if (!quillImage.hasAttribute("src")) quillImage.src = quillImage.dataset.src;
  quillCursor.style.left = `${event.clientX}px`;
  quillCursor.style.top = `${event.clientY}px`;
  batonCursor.style.left = `${event.clientX}px`;
  batonCursor.style.top = `${event.clientY}px`;
});

window.addEventListener("resize", queueMapShroud);
renderMapPins();
renderPrologue();

updateProgressUI();
updateStartButton();

