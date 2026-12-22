// Shared by the static game, the workbench and the offline regression checks.
const Sonata = (() => {
  const draftKey = "sonata-content-draft-v2";
  const legacyDraftKey = "sonata-content-draft-v1";
  const saveKey = "sonata-game-progress-v4";
  const oldSaveKey = "sonata-game-progress-v3";
  const list = value => Array.isArray(value) ? [...new Set(value.filter(id => typeof id === "string"))] : [];
  const copy = value => JSON.parse(JSON.stringify(value));
  const object = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};

  function serialize(data) {
    return "window.SONATA_CONTENT = " + JSON.stringify(data, null, 2) + ";\n";
  }
  function parseContent(raw) {
    const source = JSON.parse(raw.trim().replace(/^window\.SONATA_CONTENT\s*=\s*/, "").replace(/;\s*$/, ""));
    if (!Object.keys(object(source?.locations)).length || !source.dream) throw Error("invalid");
    return source;
  }

  function content(base, supplied) {
    const data = copy(supplied || base);
    const defaults = copy(base);
    const old = Number(data.schemaVersion || 1) < 7;
    const result = { ...defaults, ...data };
    for (const field of ["legend", "prologue", "map", "dream", "guidance", "feedback", "rewards", "comics", "credits"]) {
      result[field] = { ...defaults[field], ...data[field] };
    }
    result.dream.encounters = { ...defaults.dream.encounters, ...data.dream?.encounters };
    result.dream.hotspots = { ...defaults.dream.hotspots, ...data.dream?.hotspots };
    result.correspondence = { ...defaults.correspondence, ...data.correspondence };
    for (const key of ["anonymous", "mentorFollowup"]) {
      result.correspondence[key] = { ...defaults.correspondence[key], ...data.correspondence?.[key] };
    }
    result.rumorModules = (data.rumorModules || defaults.rumorModules).map(m => {
      const standard = defaults.rumorModules.find(item => m.id === item.id);
      const merged = { supportIds: [], choices: ["", "", ""], answer: 0, ...standard, ...m };
      if (old && !m.choices && !standard) merged.choices[0] = m.correction || "";
      return merged;
    });
    // The older editor had no final-record type. Preserve the author's island scene and text.
    const coast = result.locations?.["nameless-island"]?.scenes || [];
    for (const scene of coast) for (const spot of scene.hotspots || []) {
      if (spot.id === "nameless-island-trace") spot.kind = "final";
    }
    if (old) {
      // Only replace unedited starter fields. Never write back to the original draft key.
      upgradeStarter(result, defaults);
    }
    result.schemaVersion = Math.max(7, Number(result.schemaVersion || 0));
    return result;
  }

  function upgradeStarter(result, defaults) {
    const before = {
      "legend": "传说中，《黑暗协奏曲》是魔王所作。\n人类一旦演奏或是聆听，便不可避免地遭到无法想象的可怕灾难。\n\n有关灾难的记载各不相同。有人说，乐曲中藏着某种无法看见的存在；它没有形体，只在协奏曲响起时出现。\n没有人知道它究竟是什么，也没有人能够听完乐曲后说出答案。\n\n人类历史上最严重的战争，正是因《黑暗协奏曲》而起。那场战争摧毁了大片土地，也毁去了大部分与曲谱有关的记录。人们已经无法查清它如何引发战争，只知道所有残存记载都将灾难指向了这部协奏曲。\n\n战争结束后，《黑暗协奏曲》被列为禁曲，各地开始搜缴并销毁它的抄本。\n然而直到今天，仍有部分乐师受它蛊惑，私下誊抄并传递曲谱。",
      "claims": [
        {
          "id": "origin",
          "title": "第一则 · 生来为灾",
          "rumor": "“琴”从诞生起便是一部只会伤害演奏者的禁曲。",
          "legendExcerpt": "人类一旦演奏或是聆听，便不可避免地遭到无法想象的可怕灾难。",
          "correction": "早期档案并未把它归入灾厄记录；后世认知很可能遮蔽了它原本的用途。"
        },
        {
          "id": "reputation",
          "title": "第二则 · 从未受敬",
          "rumor": "战争以前，人们同样畏惧这份曲谱，并禁止公开演奏。",
          "legendExcerpt": "人类历史上最严重的战争，正是因《黑暗协奏曲》而起。",
          "correction": "战前演出资料证明，它曾被公开演奏并得到完全不同的评价。"
        },
        {
          "id": "rupture",
          "title": "第三则 · 乐谱未变",
          "rumor": "后世演奏的版本与最初曲谱完全相同，灾难足以证明它的本质。",
          "legendExcerpt": "然而直到今天，仍有部分乐师受它蛊惑，私下誊抄并传递曲谱。",
          "correction": "战争中的转移与记录断裂说明，后世接触到的很可能只是缺失部分乐章的残谱。"
        }
      ],
      "mail": {
        "term": "秋季学期 · 研究进度回复",
        "sender": "音乐史系研究项目指导办公室",
        "subject": "关于第一阶段史料核对结果及后续调查范围的补充意见",
        "body": "已收到你提交的第一项传闻勘误及所附档案目录摘录。现有材料足以说明，后世对《黑暗协奏曲》早期用途的概括存在偏差；该结论可以暂列为阶段性判断，但尚不足以解释其声誉转变的具体时间与原因。\n请继续核对战前公开演出记录、节目单及相关评论，并重点留意曲谱转移、版本缺页与战争时期资料中断之间是否存在连续关系。后续记录应区分原始文献、战后转述与个人证言，不宜合并处理。\n旧歌剧院与战前报刊档案或可提供进一步材料。相关阅览事项请按既定程序自行申请。",
        "signature": "导师办公室"
      },
      "excerpts": {
        "archive-ledger": "纸张下面仍能辨认出旧分类：它曾被列入典礼与赐礼演奏，并不属于灾厄或禁曲目录。",
        "archive-review": "评论者曾用“赐予”形容这首作品。这与后世的危险传闻并不一致。",
        "theatre-program": "演出单证明，这份曲谱在战争前并不被视为灾厄。它曾经拥有完全不同的评价。",
        "theatre-score": "记录停在战争开始前夕。最后一行提到：曲谱的抄本将被转移至北部。",
        "cemetery-route": "占位摘要：在此填写能够连接战争、曲谱转移与幸存者去向的关键记录。",
        "refuge-cache": "占位摘要：在此填写疑似携带曲谱者最终留下的证据。",
        "refuge-room": "占位摘要：这里曾有人在风雪中短暂停留。"
      }
    };
    if (result.prologue.rumor === "“琴”从被创作出来时，就是一部只会招致灾难的曲谱。")
      result.prologue.rumor = defaults.prologue.rumor;
    if (result.legend.body === before.legend) result.legend.body = defaults.legend.body;
    for (const m of result.rumorModules) {
      const ref = before.claims.find(x => x.id === m.id);
      const after = defaults.rumorModules.find(x => x.id === m.id);
      if (!ref || !after) continue;
      if (m.legendExcerpt === ref.legendExcerpt) {
        // Migrate unchanged passages even if the author has added other paragraphs.
        const oldText = m.id === "reputation" ? before.legend.split("\n\n")[2] : ref.legendExcerpt;
        const newText = m.id === "reputation" ? defaults.legend.body.split("\n\n")[2] :
          (m.id === "rupture" ? oldText : "") + after.legendExcerpt;
        if (!result.legend.body.includes(after.legendExcerpt) && result.legend.body.includes(oldText) && newText)
          result.legend.body = result.legend.body.replace(oldText, () => newText);
        if (result.legend.body.includes(after.legendExcerpt)) m.legendExcerpt = after.legendExcerpt;
      }
      for (const k of ["title","rumor","correction"]) {
        if (m[k] === ref[k]) m[k] = after[k];
      }
    }
    const current = result.correspondence.mentorFollowup;
    for (const k of Object.keys(before.mail))
      if (current[k] === before.mail[k]) current[k] = defaults.correspondence.mentorFollowup[k];
    const records = locs => Object.values(locs).flatMap(l => (l.scenes || [l]).flatMap(scene => scene.hotspots || []));
    const starter = records(defaults.locations);
    for (const spot of records(result.locations)) {
      const replacement = starter.find(c => c.id === spot.id);
      if (replacement && spot.text === before.excerpts[spot.id]) spot.text = replacement.text;
    }
    if (result.locations.cemetery?.requiredKeyClues === 4) result.locations.cemetery.requiredKeyClues = 3;
  }

  function create(config) {
    const cases = config.rumorModules;
    const pages = config.comics.pages;
    const locations = Object.entries(config.locations);
    const unique = items => [...new Map(items.map(item => [item.id, item])).values()];
    const clues = unique(locations.flatMap(([locationId, loc]) =>
      (loc.scenes || [loc]).flatMap(scene => (scene.hotspots || []).map(spot =>
        ({ ...spot, locationId, locationName: loc.name, sceneTitle: scene.title || loc.sceneTitle })))));
    const keys = clues.filter(c => c.kind === "key");
    const core = [...new Set(cases.flatMap(m => m.evidenceIds))];
    const quota = Number(config.keyClueGoal) || core.length;
    const island = "nameless-island";
    const last = clues.filter(c => c.locationId === island && c.kind === "final");
    const afterMail = id => id === island || config.locations[id].unlockType === "anonymousMail";
    let reachable = 0;
    const accessible = id => Number(config.locations[id].requiredKeyClues || 0) <= reachable;
    while (true) {
      const next = keys.filter(c => !afterMail(c.locationId) && accessible(c.locationId)).length;
      if (next === reachable) break;
      reachable = next;
    }
    const attainable = clues.filter(c => afterMail(c.locationId) || accessible(c.locationId));
    const supplemental = attainable.filter(c => c.kind === "optional");
    const spots = form => config.dream.hotspots[form] || [];
    const attainableSpots = unique(["black", "white"].flatMap(spots).filter(s => (s.requiredKeyClues || 0) <= reachable));
    const collected = unique([...attainable, ...attainableSpots]);
    const has = (s, id) => s.foundClues.includes(id);
    const solved = (s, m) => !!m && s.correctedRumorModules.includes(m.id);
    const keyCount = s => keys.filter(c => has(s, c.id)).length;
    const allEvidence = s => core.length > 0 && core.every(id => has(s, id)) && keyCount(s) >= quota;
    const allSolved = s => cases.length > 0 && cases.every(m => solved(s, m));
    const isComplete = (s, id) => {
      const at = clues.filter(c => c.locationId === id);
      return at.length > 0 && at.every(c => has(s, c.id));
    };
    function check(m, ids) {
      if (ids.some(id => !m.evidenceIds.includes(id) && !m.supportIds.includes(id))) return "irrelevant";
      if (!m.evidenceIds.length || m.evidenceIds.some(id => !ids.includes(id))) return "missing";
      return "ok";
    }
    function restore(raw) {
      const data = object(raw);
      const legacy = Number(data.version || 0) < 4;
      const s = {
        version: 4, sound: data.sound !== false, reduceMotion: !!data.reduceMotion,
        introComplete: !!data.introComplete, legendRead: !!(data.legendRead || data.introComplete),
        dreamForm: data.dreamForm === "white" ? "white" : "black", attempts: {},
        flipped: !!data.flipped, flipShown: !!data.flipShown,
        comicFinalViewed: !legacy && !!data.comicFinalViewed,
        historyRead: !legacy && !!data.historyRead, investigationComplete: !!data.investigationComplete,
        advice: object(data.advice), reward: !!data.reward, pageSources: object(data.pageSources),
        currentCase: data.currentCase, activePage: data.activePage, continuous: !!data.continuous
      };
      for (const k of ["foundClues","correctedRumorModules","legendJudgments","readLetters","encounters",
        "dreamFoundHotspots","seenSpots","unlockedComicPages","readPages"]) s[k] = list(data[k]);
      if (s.introComplete && !s.readLetters.includes("prologue")) s.readLetters.push("prologue");
      for (const m of cases) {
        if (solved(s,m) && !s.legendJudgments.includes(m.id)) s.legendJudgments.push(m.id);
        const old = object(data.attempts?.[m.id]);
        const selected = list(old.selected).filter(id => has(s,id));
        const passed = !!old.passed && check(m, selected) === "ok";
        s.attempts[m.id] = { selected, passed, choice: passed && Number.isInteger(old.choice) ? old.choice : null };
      }
      for (const id of s.unlockedComicPages) s.pageSources[id] ||= "found";
      if (legacy) {
        const white = data.dreamVisited && data.dreamForm === "white" ||
          spots("white").some(p => s.dreamFoundHotspots.includes(p.id)) || list(data.dreamFoundForms).includes("white");
        if (data.dreamVisited || s.dreamFoundHotspots.length || white) s.encounters.push("black");
        if (white) s.encounters.push("white");
        s.seenSpots = [...s.dreamFoundHotspots];
        // An old credit flag alone is unreliable. These were the actual v3 end requirements.
        const validEnd = s.investigationComplete && s.introComplete && allEvidence(s) && allSolved(s)
          && data.anonymousMailUnlocked && s.readLetters.includes("anonymous")
          && last.length > 0 && last.every(c => has(s, c.id));
        if (validEnd) {
          s.encounters = ["black", "white"];
          s.readPages = pages.map(p => p.id);
          s.comicFinalViewed = s.historyRead = s.flipped = s.flipShown = true;
        }
      }
      advance(s);
      return s;
    }
    function locationOpen(s, id, count = keyCount(s)) {
      const location = config.locations[id];
      if (!location) return false;
      if (afterMail(id))
        return historyDone(s) && s.readLetters.includes("anonymous");
      return count >= Number(location.requiredKeyClues || 0);
    }
    function eligible(s) {
      return s.introComplete && s.legendRead && allSolved(s) && allEvidence(s)
        && ["black", "white"].every(form => s.encounters.includes(form));
    }
    const continuous = s => eligible(s) && s.flipped && pages.length > 0 && pages.every(p => s.unlockedComicPages.includes(p.id));
    const completeRead = s => continuous(s) && pages.every(p => s.readPages.includes(p.id));
    const historyOpen = s => completeRead(s) && s.comicFinalViewed;
    const historyDone = s => historyOpen(s) && s.historyRead;
    const canEnd = s => locationOpen(s,island) && last.length > 0 && last.every(c => has(s,c.id));
    function earned(s,page) {
      const u = page.unlock || {};
      switch (u.type) {
        case "rumor": return cases.some(m => m.id === u.id && solved(s,m));
        case "location": return isComplete(s,u.id);
        case "dream": return s.dreamFoundHotspots.includes(u.id);
        case "key": return keyCount(s) >= Number(u.count || u.id);
        default: return u.type === "always";
      }
    }
    function view(s) {
      const pending = cases.find(m => !solved(s, m));
      const count = keyCount(s);
      const black = solved(s,cases[0]);
      const white = black && solved(s,cases[1]) && s.encounters.includes("black");
      const forms = white ? ["black","white"] : black ? ["black"] : [];
      const nextDream = forms.find(f => !s.encounters.includes(f));
      const newSpot = forms.find(f => spots(f).some(p => count >= (p.requiredKeyClues || 0) && !s.seenSpots.includes(p.id)));
      const missing = pending ? pending.evidenceIds.filter(id => !has(s,id)) : core.filter(id => !has(s,id));
      const marked = !!pending && s.legendJudgments.includes(pending.id);
      const ready = marked && !missing.length && count >= (pending.requiredKeyClues || 0);
      const total = collected.length;
      const found = collected.filter(c => has(s,c.id) || s.dreamFoundHotspots.includes(c.id)).length;
      let phase;
      if (!s.readLetters.includes("prologue")) phase = "mail";
      else if (pending && !marked) phase = "mark";
      else if (pending && s.attempts[pending.id].passed) phase = "reasoning";
      else if (pending && ready) phase = "evidence";
      else if (pending || !allEvidence(s)) phase = pending?.id || "rupture";
      else if (nextDream) phase = nextDream;
      else if (!historyOpen(s)) phase = "comic";
      else if (!historyDone(s)) phase = "history";
      else if (!s.readLetters.includes("anonymous")) phase = "anonymous";
      else if (!canEnd(s)) phase = "island";
      else phase = s.investigationComplete ? "free" : "end";
      return { pending, count, marked, ready, missing, phase, forms, nextDream, newSpot,
        finalCount:last.filter(c => has(s,c.id)).length, finalTotal:last.length,
        total, found, extra: supplemental.filter(c => has(s,c.id)).length, extraTotal:supplemental.length,
        allSolved:allSolved(s), continuous:continuous(s), completeRead:completeRead(s),
        historyOpen:historyOpen(s), historyDone:historyDone(s), canEnd:canEnd(s) };
    }
    // Every successful state transition goes through here before it is persisted.
    function advance(s) {
      const fill = eligible(s);
      const added = [];
      for (const p of pages) {
        if (s.unlockedComicPages.includes(p.id)) continue;
        const normal = earned(s,p);
        if (!normal && !fill) continue;
        s.unlockedComicPages.push(p.id);
        s.pageSources[p.id] = normal ? "found" : "restored";
        added.push(p.id);
      }
      s.flipped = fill;
      if (!fill) s.flipShown = false;
      s.continuous = s.continuous && continuous(s);
      s.comicFinalViewed = s.comicFinalViewed && completeRead(s);
      s.historyRead = historyDone(s);
      s.investigationComplete = s.investigationComplete && canEnd(s);
      const progress = view(s);
      const newReward = !s.reward && progress.total > 0 && progress.total === progress.found;
      if (newReward) s.reward = true;
      return { progress, added, newReward };
    }
    function submit(s, id) {
      const m = view(s).pending;
      if (!m || m.id !== id || !s.legendJudgments.includes(id)) return "locked";
      const attempt = s.attempts[id];
      const result = check(m, attempt.selected);
      if (result !== "ok") return result;
      if (!view(s).ready || !attempt.selected.every(cid => has(s,cid))) return "missing";
      if (!attempt.passed) {
        attempt.passed = true;
        attempt.choice = null;
        return "passed";
      }
      if (attempt.choice !== m.answer || !m.choices[attempt.choice]) return "wrong";
      s.correctedRumorModules.push(id);
      return "solved";
    }
    return { restore, advance, view, submit, check, locationOpen, isComplete, clues, core, quota, spots, attainableSpots, reachable };
  }
  return { create, content, serialize, parseContent, draftKey, legacyDraftKey, saveKey, oldSaveKey };
})();
if (typeof module !== "undefined") module.exports = Sonata;
