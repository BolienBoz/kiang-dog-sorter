(() => {
  "use strict";

  const DOGS = [
    {
      id: "gift",
      name: "禮物狗",
      home: "禮物窩",
      icon: "🎁",
      color: "#ff9dc6",
      image: "assets/dogs/gift-dog.png",
      key: "1"
    },
    {
      id: "balloon",
      name: "氣球狗",
      home: "氣球窩",
      icon: "🎈",
      color: "#65b8ff",
      image: "assets/dogs/balloon-dog.png",
      key: "2"
    },
    {
      id: "party",
      name: "歡呼狗",
      home: "歡呼窩",
      icon: "🙌",
      color: "#ffd93d",
      image: "assets/dogs/party-dog.png",
      key: "3"
    },
    {
      id: "horn",
      name: "吹笛狗",
      home: "吹笛窩",
      icon: "🎺",
      color: "#67d5b5",
      image: "assets/dogs/horn-dog.png",
      key: "4"
    }
  ];

  const DOG_BY_ID = Object.fromEntries(DOGS.map((dog) => [dog.id, dog]));
  const TYPE_BY_KEY = Object.fromEntries(DOGS.map((dog) => [dog.key, dog.id]));
  const DIFFICULTIES = {
    beginner: {
      id: "beginner",
      label: "初新者",
      initialBurst: 1
    },
    expert: {
      id: "expert",
      label: "專家",
      initialBurst: 1
    },
    master: {
      id: "master",
      label: "超級高手",
      initialBurst: 5
    }
  };
  const LEADERBOARD_API = String(window.KIANG_DOG_CONFIG?.apiBase || "").replace(/\/+$/, "");

  const titleScreen = document.querySelector("#title-screen");
  const gameScreen = document.querySelector("#game-screen");
  const resultScreen = document.querySelector("#result-screen");
  const startButton = document.querySelector("#start-button");
  const againButton = document.querySelector("#again-button");
  const homeButton = document.querySelector("#home-button");
  const resultHomeButton = document.querySelector("#result-home-button");
  const soundButton = document.querySelector("#sound-button");
  const guideButton = document.querySelector("#guide-button");
  const titleGuideButton = document.querySelector("#title-guide-button");
  const leaderboardButton = document.querySelector("#leaderboard-button");
  const resultLeaderboardButton = document.querySelector("#result-leaderboard-button");
  const guideDialog = document.querySelector("#guide-dialog");
  const leaderboardDialog = document.querySelector("#leaderboard-dialog");
  const leaderboardClose = document.querySelector("#leaderboard-close");
  const leaderboardRefresh = document.querySelector("#leaderboard-refresh");
  const leaderboardStatus = document.querySelector("#leaderboard-status");
  const leaderboardDate = document.querySelector("#leaderboard-date");
  const leaderboardList = document.querySelector("#leaderboard-list");
  const boardDifficultyButtons = [...document.querySelectorAll("[data-board-difficulty]")];
  const boardPeriodButtons = [...document.querySelectorAll("[data-board-period]")];
  const playerNameInput = document.querySelector("#player-name");
  const playerNameError = document.querySelector("#player-name-error");
  const onlineScoreStatus = document.querySelector("#online-score-status");
  const arena = document.querySelector("#arena");
  const dogLayer = document.querySelector("#dog-layer");
  const selectHint = document.querySelector("#select-hint");
  const scoreValue = document.querySelector("#score-value");
  const timeValue = document.querySelector("#time-value");
  const stageValue = document.querySelector("#stage-value");
  const resultReason = document.querySelector("#result-reason");
  const resultDifficulty = document.querySelector("#result-difficulty");
  const resultTotal = document.querySelector("#result-total");
  const resultTallies = document.querySelector("#result-tallies");
  const bestScore = document.querySelector("#best-score");
  const targets = [...document.querySelectorAll("[data-target]")];
  const difficultyButtons = [...document.querySelectorAll("[data-difficulty]")];

  const game = {
    mode: "title",
    total: 0,
    counts: emptyCounts(),
    dogs: new Map(),
    sequence: 0,
    startAt: 0,
    nextSpawnAt: 0,
    lastFrameAt: 0,
    animationFrame: 0,
    selectedId: null,
    lastType: null,
    spawnBag: [],
    spawnPoolKey: "",
    difficultyId: "beginner",
    playerName: "",
    runId: "",
    endedAt: 0,
    paused: false,
    pausedAt: 0,
    hiddenAt: 0,
    hasSorted: false
  };

  let soundEnabled = readSetting("kiang-dog-sound", true);
  const savedDifficulty = readSetting("kiang-dog-difficulty", "beginner");
  game.difficultyId = DIFFICULTIES[savedDifficulty] ? savedDifficulty : "beginner";
  game.playerName = normalizePlayerName(readSetting("kiang-dog-player-name", ""));
  const board = {
    difficultyId: game.difficultyId,
    period: "daily",
    requestId: 0
  };
  let audioContext = null;

  function emptyCounts() {
    return Object.fromEntries(DOGS.map((dog) => [dog.id, 0]));
  }

  function readSetting(key, fallback) {
    try {
      const saved = localStorage.getItem(key);
      return saved === null ? fallback : JSON.parse(saved);
    } catch {
      return fallback;
    }
  }

  function saveSetting(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // The game remains fully playable when storage is unavailable.
    }
  }

  function normalizePlayerName(value) {
    return Array.from(String(value || "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim())
      .slice(0, 12)
      .join("");
  }

  function createRunId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
  }

  async function apiRequest(path, options = {}) {
    if (!LEADERBOARD_API) throw new Error("not_configured");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(LEADERBOARD_API + path, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...(options.headers || {})
        },
        signal: controller.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "request_failed");
      return data;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function setScreen(name) {
    titleScreen.hidden = name !== "title";
    gameScreen.hidden = name !== "game";
    resultScreen.hidden = name !== "result";
    homeButton.hidden = name === "title";
  }

  function updateSoundButton() {
    soundButton.setAttribute("aria-pressed", String(soundEnabled));
    soundButton.setAttribute("aria-label", soundEnabled ? "關閉音效" : "開啟音效");
    soundButton.textContent = soundEnabled ? "♪" : "×";
  }

  function getAudioContext() {
    if (!soundEnabled) return null;
    if (!audioContext) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      audioContext = new AudioContextClass();
    }
    if (audioContext.state === "suspended") audioContext.resume();
    return audioContext;
  }

  function playTone(frequency, duration, wave, volume, delay) {
    const context = getAudioContext();
    if (!context) return;
    const start = context.currentTime + (delay || 0);
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = wave || "sine";
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume || 0.05, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  function soundStart() {
    playTone(392, 0.1, "square", 0.035, 0);
    playTone(523, 0.14, "square", 0.035, 0.1);
  }

  function soundCorrect() {
    playTone(620, 0.08, "sine", 0.045, 0);
    playTone(880, 0.12, "sine", 0.045, 0.07);
  }

  function soundWrong() {
    playTone(180, 0.25, "sawtooth", 0.035, 0);
    playTone(125, 0.34, "sawtooth", 0.03, 0.13);
  }

  function currentStage(elapsed) {
    if (game.difficultyId === "expert") {
      const speedMultiplier = Math.min(3.5, 1.25 + Math.max(0, game.sequence - 5) * 0.08);
      return {
        name: "專家 " + speedMultiplier.toFixed(2) + "×",
        types: DOGS,
        interval: Math.max(720, 1450 - elapsed * 10),
        maximum: 8,
        speedMultiplier
      };
    }
    if (game.difficultyId === "master") {
      const speedMultiplier = Math.min(5, 2.5 + Math.max(0, game.sequence - 5) * 0.12);
      return {
        name: "超級 " + speedMultiplier.toFixed(2) + "×",
        types: DOGS,
        interval: Math.max(520, 900 - elapsed * 7),
        maximum: 10,
        speedMultiplier
      };
    }
    if (elapsed < 18) {
      return {
        name: "暖身",
        types: DOGS.slice(0, 2),
        interval: Math.max(1800, 2600 - elapsed * 35),
        maximum: 4,
        speedMultiplier: 0.95 + elapsed / 18 * 0.2
      };
    }
    if (elapsed < 38) {
      return {
        name: "加速",
        types: DOGS.slice(0, 3),
        interval: Math.max(1250, 1900 - (elapsed - 18) * 24),
        maximum: 6,
        speedMultiplier: 1.25 + (elapsed - 18) / 20 * 0.3
      };
    }
    return {
      name: "全員失控",
      types: DOGS,
      interval: Math.max(780, 1350 - (elapsed - 38) * 10),
      maximum: 8,
      speedMultiplier: Math.min(2.8, 1.7 + (elapsed - 38) * 0.022)
    };
  }

  function startGame() {
    const playerName = normalizePlayerName(playerNameInput.value || game.playerName);
    if (!playerName) {
      playerNameError.hidden = false;
      if (game.mode !== "title") goHome();
      playerNameInput.focus({ preventScroll: true });
      return;
    }
    game.playerName = playerName;
    game.runId = createRunId();
    game.endedAt = 0;
    playerNameInput.value = playerName;
    playerNameError.hidden = true;
    saveSetting("kiang-dog-player-name", playerName);
    cancelAnimationFrame(game.animationFrame);
    clearDogs();
    game.mode = "playing";
    game.total = 0;
    game.counts = emptyCounts();
    game.sequence = 0;
    game.selectedId = null;
    game.lastType = null;
    game.spawnBag = [];
    game.spawnPoolKey = "";
    game.paused = false;
    game.hasSorted = false;
    const now = performance.now();
    game.startAt = now;
    game.lastFrameAt = now;
    const startingStage = currentStage(0);
    const firstRefillDelay = game.difficultyId === "master" ? 2000 : startingStage.interval;
    game.nextSpawnAt = now + firstRefillDelay;
    scoreValue.textContent = "0";
    timeValue.textContent = "00:00";
    stageValue.textContent = startingStage.name;
    selectHint.textContent = "拖曳狗狗到正確的窩";
    selectHint.classList.remove("faded");
    targets.forEach((target) => {
      target.classList.remove("correct", "wrong", "active-drop");
      const counter = target.querySelector(".target-count");
      counter.textContent = "0";
    });
    setScreen("game");
    getAudioContext();
    soundStart();
    requestAnimationFrame(() => {
      const initialBurst = DIFFICULTIES[game.difficultyId].initialBurst;
      for (let index = 0; index < initialBurst; index += 1) {
        spawnDog(startingStage.types);
      }
      game.animationFrame = requestAnimationFrame(update);
    });
  }

  function update(now) {
    if (game.mode !== "playing") return;
    if (game.paused) {
      game.lastFrameAt = now;
      game.animationFrame = requestAnimationFrame(update);
      return;
    }

    const delta = Math.min(0.04, (now - game.lastFrameAt) / 1000);
    game.lastFrameAt = now;
    const elapsed = (now - game.startAt) / 1000;
    const stage = currentStage(elapsed);
    stageValue.textContent = stage.name;
    timeValue.textContent = formatTime(elapsed);

    if (now >= game.nextSpawnAt && game.dogs.size < stage.maximum) {
      spawnDog(stage.types);
      game.nextSpawnAt = now + stage.interval;
    }

    const arenaRect = arena.getBoundingClientRect();
    for (const dog of game.dogs.values()) {
      if (!dog.active || dog.dragging) continue;
      dog.x += dog.baseSpeed * stage.speedMultiplier * dog.direction * delta;
      if (dog.x < -dog.size * 0.12) {
        dog.x = -dog.size * 0.12;
        dog.direction = 1;
      } else if (dog.x > arenaRect.width - dog.size * 0.88) {
        dog.x = arenaRect.width - dog.size * 0.88;
        dog.direction = -1;
      }
      const bob = Math.sin((now - dog.bornAt) / 190 + dog.phase) * 5;
      dog.displayY = dog.baseY + bob;
      renderDog(dog);
    }

    game.animationFrame = requestAnimationFrame(update);
  }

  function formatTime(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    const minutes = String(Math.floor(whole / 60)).padStart(2, "0");
    const remaining = String(whole % 60).padStart(2, "0");
    return minutes + ":" + remaining;
  }

  function chooseType(available) {
    const pool = available || currentStage((performance.now() - game.startAt) / 1000).types;
    const poolKey = pool.map((dog) => dog.id).join("|");
    if (game.spawnPoolKey !== poolKey) {
      game.spawnPoolKey = poolKey;
      game.spawnBag = [];
    }
    if (game.spawnBag.length === 0) {
      const nextBag = [...pool];
      for (let index = nextBag.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [nextBag[index], nextBag[swapIndex]] = [nextBag[swapIndex], nextBag[index]];
      }
      if (nextBag.length > 1 && nextBag.at(-1).id === game.lastType) {
        const swapIndex = nextBag.findIndex((dog) => dog.id !== game.lastType);
        [nextBag[swapIndex], nextBag[nextBag.length - 1]] = [nextBag[nextBag.length - 1], nextBag[swapIndex]];
      }
      game.spawnBag = nextBag;
    }
    const type = game.spawnBag.pop();
    game.lastType = type.id;
    return type;
  }

  function spawnDog(available) {
    if (game.mode !== "playing") return;
    const type = chooseType(available);
    const id = "dog-" + (++game.sequence);
    const element = document.createElement("button");
    element.type = "button";
    element.className = "dog";
    element.dataset.dogId = id;
    element.setAttribute("aria-label", type.name + "，拖到" + type.home + "，或按數字 " + type.key);
    element.style.setProperty("--dog-accent", type.color);

    const image = document.createElement("img");
    image.src = type.image;
    image.alt = "";
    image.draggable = false;
    const badge = document.createElement("span");
    badge.className = "dog-badge";
    badge.setAttribute("aria-hidden", "true");
    badge.textContent = type.icon;
    element.append(image, badge);
    dogLayer.append(element);

    const arenaRect = arena.getBoundingClientRect();
    const size = element.getBoundingClientRect().width || 120;
    const direction = Math.random() < 0.5 ? 1 : -1;
    const laneTop = arenaRect.height * 0.36;
    const laneBottom = arenaRect.height * 0.64 - size;
    const baseY = Math.max(0, laneTop + Math.random() * Math.max(10, laneBottom - laneTop));
    const dog = {
      id,
      type: type.id,
      element,
      active: true,
      dragging: false,
      pointerId: null,
      moved: false,
      startPointerX: 0,
      startPointerY: 0,
      grabX: size / 2,
      grabY: size / 2,
      x: direction > 0 ? -size * 0.08 : arenaRect.width - size * 0.92,
      baseY,
      displayY: baseY,
      dragY: baseY,
      size,
      direction,
      baseSpeed: 26 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
      bornAt: performance.now()
    };
    game.dogs.set(id, dog);
    renderDog(dog);

    element.addEventListener("pointerdown", onDogPointerDown);
    element.addEventListener("pointermove", onDogPointerMove);
    element.addEventListener("pointerup", onDogPointerUp);
    element.addEventListener("pointercancel", onDogPointerCancel);
    element.addEventListener("focus", () => selectDog(id));
    element.addEventListener("click", () => {
      if (dog.active && !dog.moved) selectDog(id);
      dog.moved = false;
    });
  }

  function renderDog(dog) {
    const y = dog.dragging ? dog.dragY : dog.displayY;
    dog.element.style.transform = "translate(" + dog.x + "px, " + y + "px)";
    dog.element.style.setProperty("--dog-x", dog.x + "px");
    dog.element.style.setProperty("--dog-y", y + "px");
    dog.element.style.zIndex = String(20 + Math.round(y));
  }

  function dogFromEvent(event) {
    return game.dogs.get(event.currentTarget.dataset.dogId);
  }

  function onDogPointerDown(event) {
    const dog = dogFromEvent(event);
    if (!dog || !dog.active || game.mode !== "playing" || game.paused) return;
    event.preventDefault();
    selectDog(dog.id);
    const arenaRect = arena.getBoundingClientRect();
    dog.dragging = true;
    dog.pointerId = event.pointerId;
    dog.moved = false;
    dog.startPointerX = event.clientX;
    dog.startPointerY = event.clientY;
    dog.grabX = event.clientX - arenaRect.left - dog.x;
    dog.grabY = event.clientY - arenaRect.top - dog.displayY;
    dog.dragY = dog.displayY;
    dog.element.classList.add("dragging");
    dog.element.setPointerCapture(event.pointerId);
  }

  function onDogPointerMove(event) {
    const dog = dogFromEvent(event);
    if (!dog || !dog.dragging || dog.pointerId !== event.pointerId) return;
    event.preventDefault();
    const arenaRect = arena.getBoundingClientRect();
    dog.x = clamp(event.clientX - arenaRect.left - dog.grabX, -dog.size * 0.08, arenaRect.width - dog.size * 0.92);
    dog.dragY = clamp(event.clientY - arenaRect.top - dog.grabY, -dog.size * 0.08, arenaRect.height - dog.size * 0.92);
    if (Math.hypot(event.clientX - dog.startPointerX, event.clientY - dog.startPointerY) > 5) {
      dog.moved = true;
    }
    renderDog(dog);
    highlightTargetAt(event.clientX, event.clientY);
  }

  function onDogPointerUp(event) {
    const dog = dogFromEvent(event);
    if (!dog || !dog.dragging || dog.pointerId !== event.pointerId) return;
    event.preventDefault();
    finishPointerCapture(dog, event.pointerId);
    const target = targetAt(event.clientX, event.clientY);
    clearTargetHighlights();
    if (target) {
      sortDog(dog, target.dataset.target);
      return;
    }
    const arenaRect = arena.getBoundingClientRect();
    const laneTop = arenaRect.height * 0.34;
    const laneBottom = arenaRect.height * 0.66 - dog.size;
    dog.baseY = clamp(dog.dragY, laneTop, Math.max(laneTop, laneBottom));
    dog.displayY = dog.baseY;
    renderDog(dog);
  }

  function onDogPointerCancel(event) {
    const dog = dogFromEvent(event);
    if (!dog || !dog.dragging) return;
    finishPointerCapture(dog, event.pointerId);
    clearTargetHighlights();
    dog.displayY = dog.baseY;
    renderDog(dog);
  }

  function finishPointerCapture(dog, pointerId) {
    dog.dragging = false;
    dog.pointerId = null;
    dog.element.classList.remove("dragging");
    if (dog.element.hasPointerCapture(pointerId)) {
      dog.element.releasePointerCapture(pointerId);
    }
  }

  function targetAt(clientX, clientY) {
    return targets.find((target) => {
      const rect = target.getBoundingClientRect();
      return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
    }) || null;
  }

  function highlightTargetAt(clientX, clientY) {
    const active = targetAt(clientX, clientY);
    targets.forEach((target) => target.classList.toggle("active-drop", target === active));
  }

  function clearTargetHighlights() {
    targets.forEach((target) => target.classList.remove("active-drop"));
  }

  function selectDog(id) {
    if (game.mode !== "playing") return;
    const dog = game.dogs.get(id);
    if (!dog || !dog.active) return;
    game.selectedId = id;
    for (const candidate of game.dogs.values()) {
      candidate.element.classList.toggle("selected", candidate.id === id);
    }
    selectHint.textContent = "已選 " + DOG_BY_ID[dog.type].name + "：按 1–4 或點一個窩";
    selectHint.classList.remove("faded");
  }

  function sortDog(dog, targetType) {
    if (!dog || !dog.active || game.mode !== "playing") return;
    dog.dragging = false;
    dog.element.classList.remove("dragging");
    const target = targets.find((candidate) => candidate.dataset.target === targetType);
    if (dog.type !== targetType) {
      target.classList.remove("wrong");
      void target.offsetWidth;
      target.classList.add("wrong");
      dog.element.classList.add("mistake");
      endGame(DOG_BY_ID[dog.type], DOG_BY_ID[targetType]);
      return;
    }

    dog.active = false;
    game.dogs.delete(dog.id);
    if (game.selectedId === dog.id) game.selectedId = null;
    game.total += 1;
    game.counts[dog.type] += 1;
    game.hasSorted = true;
    scoreValue.textContent = String(game.total);
    document.querySelector('[data-count="' + dog.type + '"]').textContent = String(game.counts[dog.type]);
    target.classList.remove("correct");
    void target.offsetWidth;
    target.classList.add("correct");
    dog.element.classList.remove("selected");
    dog.element.classList.add("sorted");
    selectHint.classList.add("faded");
    soundCorrect();
    window.setTimeout(() => dog.element.remove(), 280);
  }

  function endGame(actualDog, chosenHome) {
    if (game.mode !== "playing") return;
    game.mode = "ending";
    cancelAnimationFrame(game.animationFrame);
    game.endedAt = performance.now();
    clearTargetHighlights();
    soundWrong();
    resultReason.textContent = actualDog.name + "跑進了「" + chosenHome.home + "」，派對現場大亂！";
    window.setTimeout(showResult, 650);
  }

  function showResult() {
    clearDogs();
    game.mode = "result";
    resultDifficulty.textContent = "難度：" + DIFFICULTIES[game.difficultyId].label;
    resultTotal.textContent = String(game.total);
    const localBests = readSetting("kiang-dog-best-by-difficulty", {});
    const previousBest = Number(localBests[game.difficultyId] || 0);
    const nextBest = Math.max(previousBest, game.total);
    if (nextBest !== previousBest) {
      localBests[game.difficultyId] = nextBest;
      saveSetting("kiang-dog-best-by-difficulty", localBests);
    }
    bestScore.textContent = game.total > previousBest && game.total > 0 ? "新紀錄！最佳 " + nextBest : "最佳 " + nextBest;
    resultTallies.innerHTML = "";
    DOGS.forEach((dog) => {
      const item = document.createElement("div");
      item.className = "result-tally";
      item.style.background = dog.color;
      const icon = document.createElement("span");
      icon.textContent = dog.icon;
      const count = document.createElement("strong");
      count.textContent = String(game.counts[dog.id]);
      const label = document.createElement("small");
      label.textContent = dog.name;
      item.append(icon, count, label);
      resultTallies.append(item);
    });
    onlineScoreStatus.className = "online-score-status";
    onlineScoreStatus.textContent = game.total > 0
      ? (LEADERBOARD_API ? "正在送出線上成績…" : "線上排行榜尚未連線；本機最佳紀錄已保存。")
      : "得到 1 分以上才會送入排行榜。";
    setScreen("result");
    againButton.focus({ preventScroll: true });
    if (game.total > 0 && LEADERBOARD_API) submitScore();
  }

  async function submitScore() {
    try {
      const durationMs = Math.max(0, (game.endedAt || performance.now()) - game.startAt);
      const data = await apiRequest("/scores", {
        method: "POST",
        body: JSON.stringify({
          name: game.playerName,
          difficulty: game.difficultyId,
          score: game.total,
          durationMs,
          runId: game.runId
        })
      });
      onlineScoreStatus.className = "online-score-status success";
      onlineScoreStatus.textContent = data.accepted
        ? "成績已上傳" + (data.rank ? "，目前是今日第 " + data.rank + " 名！" : "！")
        : "本次成績未進入今日前 10 名，本機最佳紀錄仍已保存。";
    } catch {
      onlineScoreStatus.className = "online-score-status error";
      onlineScoreStatus.textContent = "排行榜目前無法連線；遊戲與本機最佳紀錄不受影響。";
    }
  }

  function pauseForDialog() {
    if (game.mode === "playing" && !game.paused) {
      game.paused = true;
      game.pausedAt = performance.now();
    }
  }

  function showDialog(dialog) {
    pauseForDialog();
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  function updateBoardTabs() {
    boardDifficultyButtons.forEach((button) => {
      const selected = button.dataset.boardDifficulty === board.difficultyId;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    boardPeriodButtons.forEach((button) => {
      const selected = button.dataset.boardPeriod === board.period;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function renderLeaderboard(entries) {
    leaderboardList.replaceChildren();
    entries.forEach((entry) => {
      const row = document.createElement("li");
      row.className = "leaderboard-row";
      const name = document.createElement("span");
      name.className = "leaderboard-name";
      name.textContent = entry.name;
      const score = document.createElement("strong");
      score.className = "leaderboard-score";
      score.textContent = entry.score + " 分";
      row.append(name, score);
      leaderboardList.append(row);
    });
  }

  async function loadLeaderboard() {
    const requestId = ++board.requestId;
    updateBoardTabs();
    leaderboardList.replaceChildren();
    leaderboardDate.textContent = "";
    leaderboardStatus.hidden = false;
    leaderboardStatus.textContent = LEADERBOARD_API ? "正在讀取排行榜…" : "尚未連接免費雲端排行榜；完成 Cloudflare 設定後即可共用紀錄。";
    leaderboardRefresh.disabled = !LEADERBOARD_API;
    if (!LEADERBOARD_API) return;

    try {
      const query = new URLSearchParams({ difficulty: board.difficultyId, period: board.period });
      const data = await apiRequest("/leaderboard?" + query.toString());
      if (requestId !== board.requestId) return;
      const entries = Array.isArray(data.entries) ? data.entries : [];
      leaderboardDate.textContent = board.period === "daily"
        ? "台灣時間 " + String(data.date || "").replaceAll("-", "/")
        : "歷史最高紀錄";
      if (!entries.length) {
        leaderboardStatus.textContent = "目前還沒有紀錄，第一名等你來拿！";
        return;
      }
      leaderboardStatus.hidden = true;
      renderLeaderboard(entries);
    } catch {
      if (requestId !== board.requestId) return;
      leaderboardStatus.hidden = false;
      leaderboardStatus.textContent = "排行榜暫時無法讀取，請稍後再試。";
    }
  }

  function openLeaderboard() {
    board.difficultyId = game.difficultyId;
    updateBoardTabs();
    showDialog(leaderboardDialog);
    loadLeaderboard();
  }

  function clearDogs() {
    for (const dog of game.dogs.values()) dog.element.remove();
    game.dogs.clear();
    dogLayer.replaceChildren();
    game.selectedId = null;
  }

  function goHome() {
    cancelAnimationFrame(game.animationFrame);
    clearDogs();
    game.mode = "title";
    game.paused = false;
    setScreen("title");
    startButton.focus({ preventScroll: true });
  }

  function openGuide() {
    showDialog(guideDialog);
  }

  function selectDifficulty(difficultyId) {
    if (!DIFFICULTIES[difficultyId] || game.mode !== "title") return;
    game.difficultyId = difficultyId;
    saveSetting("kiang-dog-difficulty", difficultyId);
    difficultyButtons.forEach((button) => {
      const selected = button.dataset.difficulty === difficultyId;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function resumeAfterDialog() {
    if (game.mode === "playing" && game.paused) {
      if (guideDialog.open || leaderboardDialog.open) return;
      const now = performance.now();
      const pausedFor = now - game.pausedAt;
      game.startAt += pausedFor;
      game.nextSpawnAt += pausedFor;
      game.lastFrameAt = now;
      game.paused = false;
    }
  }

  startButton.addEventListener("click", startGame);
  againButton.addEventListener("click", startGame);
  homeButton.addEventListener("click", goHome);
  resultHomeButton.addEventListener("click", goHome);
  guideButton.addEventListener("click", openGuide);
  titleGuideButton.addEventListener("click", openGuide);
  leaderboardButton.addEventListener("click", openLeaderboard);
  resultLeaderboardButton.addEventListener("click", openLeaderboard);
  leaderboardClose.addEventListener("click", () => leaderboardDialog.close());
  leaderboardRefresh.addEventListener("click", loadLeaderboard);
  guideDialog.addEventListener("close", resumeAfterDialog);
  guideDialog.addEventListener("cancel", resumeAfterDialog);
  leaderboardDialog.addEventListener("close", resumeAfterDialog);
  leaderboardDialog.addEventListener("cancel", resumeAfterDialog);

  boardDifficultyButtons.forEach((button) => {
    button.addEventListener("click", () => {
      board.difficultyId = button.dataset.boardDifficulty;
      loadLeaderboard();
    });
  });

  boardPeriodButtons.forEach((button) => {
    button.addEventListener("click", () => {
      board.period = button.dataset.boardPeriod;
      loadLeaderboard();
    });
  });

  playerNameInput.addEventListener("input", () => {
    const name = normalizePlayerName(playerNameInput.value);
    playerNameError.hidden = Boolean(name);
    if (name) {
      game.playerName = name;
      saveSetting("kiang-dog-player-name", name);
    }
  });

  soundButton.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    saveSetting("kiang-dog-sound", soundEnabled);
    updateSoundButton();
    if (soundEnabled) playTone(660, 0.12, "sine", 0.04, 0);
  });

  difficultyButtons.forEach((button) => {
    button.addEventListener("click", () => selectDifficulty(button.dataset.difficulty));
  });

  targets.forEach((target) => {
    target.addEventListener("click", () => {
      const selected = game.dogs.get(game.selectedId);
      if (selected && selected.active) sortDog(selected, target.dataset.target);
    });
  });

  document.addEventListener("keydown", (event) => {
    if (game.mode !== "playing" || game.paused) return;
    const type = TYPE_BY_KEY[event.key];
    if (!type) return;
    const focused = document.activeElement && document.activeElement.dataset
      ? game.dogs.get(document.activeElement.dataset.dogId)
      : null;
    const selected = focused || game.dogs.get(game.selectedId);
    if (!selected || !selected.active) return;
    event.preventDefault();
    sortDog(selected, type);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && game.mode === "playing" && !game.paused) {
      game.hiddenAt = performance.now();
      game.paused = true;
      game.pausedAt = game.hiddenAt;
    } else if (!document.hidden && game.mode === "playing" && game.hiddenAt) {
      const now = performance.now();
      const hiddenFor = now - game.hiddenAt;
      game.startAt += hiddenFor;
      game.nextSpawnAt += hiddenFor;
      game.lastFrameAt = now;
      game.hiddenAt = 0;
      game.paused = false;
    }
  });

  window.addEventListener("resize", () => {
    if (game.mode !== "playing") return;
    const rect = arena.getBoundingClientRect();
    for (const dog of game.dogs.values()) {
      dog.size = dog.element.getBoundingClientRect().width || dog.size;
      dog.x = clamp(dog.x, -dog.size * 0.08, rect.width - dog.size * 0.92);
      dog.baseY = clamp(dog.baseY, rect.height * 0.3, Math.max(rect.height * 0.3, rect.height * 0.7 - dog.size));
      dog.displayY = dog.baseY;
      renderDog(dog);
    }
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // Offline support is an enhancement; online play remains available.
      });
    });
  }

  updateSoundButton();
  playerNameInput.value = game.playerName;
  selectDifficulty(game.difficultyId);
  updateBoardTabs();
  setScreen("title");
})();
