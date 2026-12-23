/**
 * Main controller for SGLang-Omni · 3D Spectral Atlas.
 */
(() => {
  const ATLAS = window.OMNI_SPECTRAL_ATLAS;
  const I18N = window.OMNI_I18N;
  const AUDIO = window.OmniOpticalAudio;

  const state = {
    lang: "en",
    theme: "dark",
    selectedLogin: ATLAS.people[0].login,
    isolatedBand: null,
    flipped: false,
    cardOpen: window.innerWidth > 900,
    modalTier: "ALL",
    modalBand: "ALL",
    modalQuery: "",
    searchActiveIdx: 0,
  };

  const byLogin = new Map(ATLAS.people.map((p) => [p.login.toLowerCase(), p]));
  const $ = (id) => document.getElementById(id);

  // Initialize telemetry counters
  $("tel-bands").textContent = ATLAS.bands.length;
  $("tel-contributors").textContent = ATLAS.meta.contributors.toLocaleString();
  $("tel-commits").textContent = ATLAS.meta.commits.toLocaleString();
  $("tel-stars").textContent = ATLAS.meta.starsLive.toLocaleString();

  // Check URL ?u=<handle> deep link
  const params = new URLSearchParams(window.location.search);
  const initialU = params.get("u");
  let startedFromDeepLink = false;
  if (initialU && byLogin.has(initialU.toLowerCase())) {
    state.selectedLogin = byLogin.get(initialU.toLowerCase()).login;
    startedFromDeepLink = true;
  }

  // Instantiate Full-Bleed 3D WebGL Optical Prism Chamber
  const bench = new window.OmniSpectralBench3D($("stage-3d"), $("overlay-3d"), $("bench-tooltip"), ATLAS, {
    onSelectPerson: (login) => {
      setCardOpen(true);
      selectPerson(login, true, true);
    },
    onIsolateBand: (bandIdx) => setIsolatedBand(bandIdx),
    onReplayUpdate: (replayState) => updateReplayUI(replayState),
  });

  function currentPerson() {
    return byLogin.get(state.selectedLogin.toLowerCase()) || ATLAS.people[0];
  }

  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.add("hidden"), 2200);
  }

  function bandColor(b) {
    return state.theme === "paper" ? b.lightColor : b.color;
  }

  function formatLoc(n) {
    if (n >= 1000000) return `${(n / 1000000).toFixed(2)}M`;
    if (n >= 1000) return `${Math.round(n / 1000)}K`;
    return n.toLocaleString();
  }

  function renderBandDossier() {
    const dossier = $("band-dossier");
    const hint = $("hud-hint");
    if (state.isolatedBand === null) {
      dossier.classList.add("hidden");
      hint.classList.remove("hidden");
      return;
    }
    const b = ATLAS.bands[state.isolatedBand];
    const t = I18N[state.lang];
    const col = bandColor(b);
    const name = state.lang === "zh" ? b.zh : b.en;
    dossier.style.borderLeftColor = col;
    $("band-dossier-swatch").style.background = col;
    $("band-dossier-title").textContent = `${b.nm}nm ${name}`;
    $("band-dossier-stats").textContent = t.bandDossierStats(b, formatLoc(b.linesAlive));
    $("btn-band-roster").textContent = t.btnBandRoster;
    dossier.classList.remove("hidden");
    hint.classList.add("hidden");
  }

  function setCardOpen(open) {
    state.cardOpen = Boolean(open);
    $("specimen-drawer").classList.toggle("collapsed", !state.cardOpen);
    $("btn-show-card").classList.toggle("hidden", state.cardOpen);
    bench.setCardOpen(state.cardOpen);
  }

  function syncTopbarHeight() {
    const tb = document.querySelector(".topbar");
    if (tb) {
      document.documentElement.style.setProperty("--topbar-h", `${Math.ceil(tb.getBoundingClientRect().height)}px`);
    }
  }
  window.addEventListener("resize", () => {
    syncTopbarHeight();
    const t = I18N[state.lang];
    const hintEl = document.querySelector(".hud-hint");
    if (hintEl) hintEl.textContent = window.innerWidth <= 900 ? t.hudHintMobile : t.hudHint;
  });

  function applyI18n() {
    const t = I18N[state.lang];
    document.documentElement.lang = state.lang === "zh" ? "zh-CN" : "en";
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key === "hudHint") {
        el.textContent = window.innerWidth <= 900 ? t.hudHintMobile : t.hudHint;
      } else if (typeof t[key] === "string") {
        el.textContent = t[key];
      }
    });
    $("search-input").placeholder = t.searchPlaceholder;
    $("btn-lang").textContent = state.lang === "en" ? "中" : "EN";
    $("btn-disperse").textContent = bench.replay.active ? t.btnDisperseStop : t.btnDisperse;
    syncTopbarHeight();
    renderBandDock();
    renderBandDossier();
    renderSpecimenCard();
    if (!$("index-modal").classList.contains("hidden")) {
      renderPeriodicModal();
    }
  }

  function selectPerson(login, playSound = false, flyCamera = true) {
    const p = byLogin.get(login.toLowerCase());
    if (!p) return;
    state.selectedLogin = p.login;
    bench.setSelected(p.login, flyCamera);
    renderSpecimenCard();

    const url = new URL(window.location.href);
    url.searchParams.set("u", p.login);
    window.history.replaceState({}, "", url.toString());

    if (playSound) {
      AUDIO.playSpecimenChord(p, ATLAS.bands);
    }
  }

  function setIsolatedBand(bandIdx) {
    state.isolatedBand = bandIdx;
    bench.setIsolatedBand(bandIdx);
    renderBandDock();
    renderBandDossier();
    AUDIO.playBandTick(bandIdx !== null ? ATLAS.bands[bandIdx].freq : null);
  }

  function renderBandDock() {
    const t = I18N[state.lang];
    const dock = $("band-dock");
    dock.innerHTML = "";

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = `band-chip ${state.isolatedBand === null ? "active" : ""}`;
    allBtn.textContent = `${t.allBands} (${ATLAS.meta.contributors})`;
    allBtn.addEventListener("click", () => setIsolatedBand(null));
    dock.appendChild(allBtn);

    ATLAS.bands.forEach((b) => {
      const name = state.lang === "zh" ? b.zh : b.en;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `band-chip ${state.isolatedBand === b.idx ? "active" : ""}`;
      btn.title = t.bandChipTitle(name, b);
      btn.innerHTML = `
        <span class="band-swatch" style="background:${bandColor(b)}"></span>
        <span>${b.nm}nm ${name}</span>
        <span class="band-chip-count">${b.primaryCount}</span>
      `;
      btn.addEventListener("click", () => {
        setIsolatedBand(state.isolatedBand === b.idx ? null : b.idx);
      });
      dock.appendChild(btn);
    });
  }

  function renderPersonalSpectrum(person) {
    const canvas = $("personal-spectrum-canvas");
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    const isPaper = state.theme === "paper";
    const bands = ATLAS.bands;
    const total = person.bandTouches.reduce((a, b) => a + b, 0) || 1;

    ctx.fillStyle = isPaper ? "#E6E1D5" : "#08090D";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = isPaper ? "rgba(23,25,30,0.08)" : "rgba(236,234,226,0.07)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, H);
      ctx.stroke();
    }

    const hitZones = [];
    bands.forEach((b, bi) => {
      const touches = person.bandTouches[bi];
      if (!touches) return;
      const share = touches / total;
      const slotW = W / bands.length;
      const cx = slotW * (bi + 0.5);
      const col = bandColor(b);

      const grad = ctx.createLinearGradient(cx - 28, 0, cx + 28, 0);
      grad.addColorStop(0, "transparent");
      grad.addColorStop(0.5, col);
      grad.addColorStop(1, "transparent");
      ctx.save();
      ctx.globalAlpha = Math.min(0.45, 0.14 + share * 0.65);
      ctx.fillStyle = grad;
      ctx.fillRect(cx - 28, 0, 56, H);
      ctx.restore();

      const count = Math.max(1, Math.min(5, Math.ceil(share * 8)));
      for (let k = 0; k < count; k++) {
        const off = (k - (count - 1) / 2) * 9;
        const lw = k === Math.floor(count / 2) ? 3.2 : 1.5;
        ctx.fillStyle = col;
        ctx.globalAlpha = k === Math.floor(count / 2) ? 1 : 0.68;
        ctx.fillRect(cx + off - lw / 2, 0, lw, H);
      }
      ctx.globalAlpha = 1;
      hitZones.push({ x0: bi * slotW, x1: (bi + 1) * slotW, band: b, share, touches });
    });

    canvas._hitZones = hitZones;
  }

  function renderWeeklyBars(person) {
    const container = $("weeks-bars");
    const t = I18N[state.lang];
    const pBand = ATLAS.bands[person.primaryBand];
    const col = bandColor(pBand);
    const maxW = Math.max(1, ...person.weeks);
    const d0Ms = new Date(ATLAS.meta.d0 + "T00:00:00Z").getTime();

    container.innerHTML = "";
    container.style.gridTemplateColumns = `repeat(${ATLAS.meta.weekCount}, minmax(0, 1fr))`;
    $("week-hover-info").textContent = `${person.activeWeeks} / ${ATLAS.meta.weekCount} ${t.weeksUnit}`;

    person.weeks.forEach((cnt, wi) => {
      const bar = document.createElement("div");
      bar.className = `week-bar ${cnt > 0 ? "active" : ""}`;
      const pct = cnt > 0 ? Math.max(14, Math.round((cnt / maxW) * 100)) : 8;
      bar.style.height = `${pct}%`;
      if (cnt > 0) bar.style.background = col;

      const wDate = new Date(d0Ms + wi * 7 * 86400000).toISOString().slice(0, 10);
      bar.addEventListener("mouseenter", () => {
        $("week-hover-info").textContent = t.weekLabel(wi, wDate, cnt);
      });
      bar.addEventListener("mouseleave", () => {
        $("week-hover-info").textContent = `${person.activeWeeks} / ${ATLAS.meta.weekCount} ${t.weeksUnit}`;
      });
      container.appendChild(bar);
    });
  }

  function renderSpecimenCard() {
    const p = currentPerson();
    const t = I18N[state.lang];
    const pBand = ATLAS.bands[p.primaryBand];
    const roleObj = ATLAS.roles[p.role] || ATLAS.roles.pipeline;
    const pCol = bandColor(pBand);

    $("show-card-label").textContent = `[${p.symbol}] @${p.login}`;

    $("card-rank").textContent = `No. ${String(p.rank).padStart(3, "0")} / ${ATLAS.meta.contributors}`;
    $("card-class").textContent = `${t.classPrefix} ${p.tier} · ${t.indexLabel} ${p.score.toFixed(1)}`;

    $("element-tile").style.borderColor = pCol;
    $("tile-join").textContent = `#${String(p.joinOrder).padStart(3, "0")}`;
    $("tile-symbol").textContent = p.symbol;
    $("tile-nm").textContent = `${pBand.nm}nm`;
    $("tile-nm").style.color = pCol;

    const handleEl = $("card-handle");
    handleEl.textContent = `@${p.login}`;
    handleEl.href = `https://github.com/${encodeURIComponent(p.login)}`;
    $("card-role").textContent = state.lang === "zh" ? roleObj.zh : roleObj.en;
    $("card-span").textContent = `${p.firstDate.slice(0, 7).replace("-", ".")} → ${p.lastDate.slice(0, 7).replace("-", ".")} · ${t.joinPrefix} #${p.joinOrder}`;
    $("card-tagline").textContent = state.lang === "zh" ? roleObj.tagZh : roleObj.tagEn;

    $("spectrum-hover-info").textContent = t.lblSpectrumHover;
    renderPersonalSpectrum(p);
    renderWeeklyBars(p);

    $("dd-first").textContent = `${p.firstDate} · ${p.genesisSha}`;
    $("dd-commits").textContent = `${p.commits} ${t.contributionsUnit} · ${p.activeWeeks} ${t.weeksUnit}`;
    $("dd-footprint").innerHTML = `${p.files} ${t.filesUnit} · <span class="delta-add">+${p.added.toLocaleString()}</span> / <span class="delta-del">-${p.deleted.toLocaleString()}</span>`;

    const topBands = ATLAS.bands
      .map((b, i) => ({ b, cnt: p.bandTouches[i] }))
      .filter((x) => x.cnt > 0)
      .sort((a, b) => b.cnt - a.cnt)
      .slice(0, 3)
      .map((x) => (state.lang === "zh" ? x.b.zh : x.b.en))
      .join(" · ");
    $("dd-bands").textContent = topBands;

    const badgeRow = $("card-badges");
    badgeRow.innerHTML = "";
    p.badges.forEach((bKey) => {
      const span = document.createElement("span");
      span.className = `spec-badge badge-${bKey}`;
      span.textContent = t.badges[bKey] || bKey;
      badgeRow.appendChild(span);
    });

    // Back face
    $("back-handle").textContent = `@${p.login}`;
    const axesList = $("axes-list");
    axesList.innerHTML = "";
    t.axes.forEach((ax, i) => {
      const val = p.axes[i];
      const pct = Math.min(100, (val / 25) * 100);
      const row = document.createElement("div");
      row.className = "axis-row";
      row.innerHTML = `
        <div class="axis-head">
          <span class="axis-name">${ax.label}</span>
          <span>${val.toFixed(1)} / 25</span>
        </div>
        <div class="axis-track"><div class="axis-fill" style="width:${pct}%;background:${pCol}"></div></div>
      `;
      axesList.appendChild(row);
    });

    $("formula-note").textContent = t.formulaNote(ATLAS.meta.scoreAnchors);

    const dirsEl = $("back-dirs");
    dirsEl.innerHTML = "";
    p.topDirs.forEach((d) => {
      const chip = document.createElement("span");
      chip.className = "dir-chip";
      chip.textContent = d;
      dirsEl.appendChild(chip);
    });

    let govLine = t.govContributor;
    if (p.badges.includes("lead")) govLine = t.govLead;
    else if (p.badges.includes("maintainer")) govLine = t.govMaintainer;
    if (p.codeownerPaths.length > 0) {
      govLine += ` · CODEOWNERS: ${p.codeownerPaths.join(", ")}`;
    }
    $("back-governance").textContent = govLine;

    const genLink = $("back-genesis-link");
    genLink.href = `https://github.com/${ATLAS.meta.repo}/commit/${p.genesisSha}`;
    $("back-genesis-meta").textContent = `${p.firstDate} · commit ${p.genesisSha}`;
    $("back-genesis-msg").textContent = p.genesisMsg;

    $("snapshot-stamp").textContent = `${ATLAS.meta.repo} · ${ATLAS.meta.starsLive.toLocaleString()}★ · ${ATLAS.meta.headShort} · ${ATLAS.meta.d1}`;
  }

  // Personal spectrum hover
  const pSpecCanvas = $("personal-spectrum-canvas");
  pSpecCanvas.addEventListener("pointermove", (e) => {
    const zones = pSpecCanvas._hitZones || [];
    const rect = pSpecCanvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * pSpecCanvas.width;
    const hit = zones.find((z) => x >= z.x0 && x <= z.x1);
    const t = I18N[state.lang];
    if (hit) {
      const name = state.lang === "zh" ? hit.band.zh : hit.band.en;
      $("spectrum-hover-info").textContent = t.bandShare(name, hit.band.nm, Math.round(hit.share * 100), hit.touches);
    } else {
      $("spectrum-hover-info").textContent = t.lblSpectrumHover;
    }
  });
  pSpecCanvas.addEventListener("pointerleave", () => {
    $("spectrum-hover-info").textContent = I18N[state.lang].lblSpectrumHover;
  });

  // ── Search Autocomplete ──────────────────────────────────────────────────
  const searchInput = $("search-input");
  const searchDropdown = $("search-results");

  function renderSearchDropdown() {
    const q = searchInput.value.trim().toLowerCase().replace(/^@/, "");
    if (!q) {
      searchDropdown.classList.add("hidden");
      return;
    }
    const matches = ATLAS.people
      .filter((p) => p.login.toLowerCase().includes(q) || p.symbol.toLowerCase() === q)
      .slice(0, 10);

    if (!matches.length) {
      searchDropdown.classList.add("hidden");
      return;
    }

    state.searchActiveIdx = Math.min(state.searchActiveIdx, matches.length - 1);
    searchDropdown.innerHTML = "";
    matches.forEach((p, idx) => {
      const b = ATLAS.bands[p.primaryBand];
      const opt = document.createElement("button");
      opt.type = "button";
      opt.className = `search-option ${idx === state.searchActiveIdx ? "active" : ""}`;
      opt.innerHTML = `
        <span class="search-opt-left">
          <span class="search-sym" style="border-color:${bandColor(b)}">${p.symbol}</span>
          <span class="search-login">@${p.login}</span>
        </span>
        <span class="search-opt-meta">#${p.rank} · ${p.tier} ${p.score.toFixed(1)}</span>
      `;
      opt.addEventListener("click", () => {
        setCardOpen(true);
        selectPerson(p.login, true, true);
        searchInput.value = "";
        searchDropdown.classList.add("hidden");
      });
      searchDropdown.appendChild(opt);
    });
    searchDropdown.classList.remove("hidden");
  }

  searchInput.addEventListener("input", () => {
    state.searchActiveIdx = 0;
    renderSearchDropdown();
  });

  searchInput.addEventListener("keydown", (e) => {
    const items = searchDropdown.querySelectorAll(".search-option");
    if (!items.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      state.searchActiveIdx = (state.searchActiveIdx + 1) % items.length;
      renderSearchDropdown();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.searchActiveIdx = (state.searchActiveIdx - 1 + items.length) % items.length;
      renderSearchDropdown();
    } else if (e.key === "Enter") {
      e.preventDefault();
      items[state.searchActiveIdx].click();
    } else if (e.key === "Escape") {
      searchDropdown.classList.add("hidden");
      searchInput.blur();
    }
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrap")) {
      searchDropdown.classList.add("hidden");
    }
  });

  // ── Replay Controls ──────────────────────────────────────────────────────
  const replayBar = $("replay-bar");
  const replayScrubber = $("replay-scrubber");
  replayScrubber.max = ATLAS.meta.totalDays;

  function updateReplayUI(r) {
    const t = I18N[state.lang];
    $("btn-disperse").classList.toggle("active", r.active);
    $("btn-disperse").textContent = r.active ? t.btnDisperseStop : t.btnDisperse;
    replayBar.classList.toggle("hidden", !r.active);
    if (!r.active) return;

    const dayIdx = Math.min(ATLAS.timeline.length - 1, Math.floor(r.day));
    const snap = ATLAS.timeline[dayIdx];
    $("replay-date").textContent = snap[1];
    $("replay-commits").textContent = snap[2].toLocaleString();
    $("replay-elements").textContent = snap[3].toLocaleString();
    $("replay-toggle").textContent = r.playing ? "⏸" : "▶";
    replayScrubber.value = dayIdx;

    const recent = [...ATLAS.milestones].reverse().find((m) => m.day <= dayIdx);
    $("replay-milestone").textContent = recent ? `${recent.tag} · ${state.lang === "zh" ? recent.zh : recent.en}` : "";
  }

  // When starting DISPERSE replay on mobile, auto-collapse specimen card so full 3D wavefront is visible!
  $("btn-disperse").addEventListener("click", () => {
    if (bench.replay.active) {
      AUDIO.playDisperse(false);
      bench.stopReplay();
    } else {
      AUDIO.playDisperse(true);
      if (window.innerWidth <= 900 && state.cardOpen) setCardOpen(false);
      document.querySelectorAll(".proj-btn[data-proj]").forEach((b) => b.classList.toggle("active", b.dataset.proj === "timeline"));
      bench.startReplay();
    }
  });
  $("replay-toggle").addEventListener("click", () => {
    AUDIO.playUiClick("tap");
    bench.toggleReplayPlay();
  });
  $("replay-close").addEventListener("click", () => {
    AUDIO.playDisperse(false);
    bench.stopReplay();
  });
  replayScrubber.addEventListener("input", (e) => bench.scrubReplay(Number(e.target.value)));

  // ── 3D Formation Morph Switcher ──────────────────────────────────────────
  document.querySelectorAll(".proj-btn[data-proj]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".proj-btn[data-proj]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      if (bench.replay.active && btn.dataset.proj !== "timeline") {
        bench.stopReplay();
      }
      AUDIO.playFormationMorph(btn.dataset.proj);
      bench.setFormation(btn.dataset.proj);
    });
  });

  $("btn-cam-reset").addEventListener("click", () => {
    AUDIO.playUiClick("tap");
    setIsolatedBand(null);
    bench.flyToOverview(false);
  });

  $("btn-band-clear").addEventListener("click", () => setIsolatedBand(null));
  $("btn-band-roster").addEventListener("click", () => {
    if (state.isolatedBand === null) return;
    AUDIO.playUiClick("open");
    state.modalBand = String(state.isolatedBand);
    state.modalTier = "ALL";
    state.modalQuery = "";
    $("modal-search").value = "";
    modal.classList.remove("hidden");
    renderPeriodicModal();
  });

  // ── Periodic Index Modal ─────────────────────────────────────────────────
  const modal = $("index-modal");

  function renderPeriodicModal() {
    const t = I18N[state.lang];
    const activeBandIdx = state.modalBand === "ALL" ? null : Number(state.modalBand);
    const activeBand = activeBandIdx !== null ? ATLAS.bands[activeBandIdx] : null;
    if (activeBand) {
      const bName = state.lang === "zh" ? activeBand.zh : activeBand.en;
      $("modal-sub").textContent = t.modalBandSub(activeBand, bName, formatLoc(activeBand.linesAlive));
    } else {
      $("modal-sub").textContent = t.modalSub(ATLAS.meta.contributors, ATLAS.meta.commits);
    }

    const bandPool =
      activeBandIdx === null
        ? ATLAS.people
        : ATLAS.people.filter((p) => p.bandTouches[activeBandIdx] > 0);

    const pillsEl = $("modal-tier-pills");
    pillsEl.innerHTML = "";
    const tierOptions = [{ id: "ALL", label: `${t.allTiers} (${bandPool.length})` }].concat(
      ATLAS.tiers.map((ti) => ({
        id: ti.id,
        label: `${t.classPrefix} ${ti.id} (${bandPool.filter((p) => p.tier === ti.id).length})`,
      }))
    );
    tierOptions.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tier-pill ${state.modalTier === opt.id ? "active" : ""}`;
      btn.textContent = opt.label;
      btn.addEventListener("click", () => {
        state.modalTier = opt.id;
        renderPeriodicModal();
      });
      pillsEl.appendChild(btn);
    });

    const bandSelect = $("modal-band-select");
    bandSelect.innerHTML = `<option value="ALL">${t.allBandsOpt}</option>`;
    ATLAS.bands.forEach((b) => {
      const opt = document.createElement("option");
      opt.value = String(b.idx);
      opt.textContent = `${b.nm}nm ${state.lang === "zh" ? b.zh : b.en} (${b.contributors})`;
      if (state.modalBand === String(b.idx)) opt.selected = true;
      bandSelect.appendChild(opt);
    });

    const q = state.modalQuery.trim().toLowerCase().replace(/^@/, "");
    const filtered = bandPool.filter((p) => {
      if (state.modalTier !== "ALL" && p.tier !== state.modalTier) return false;
      if (q && !p.login.toLowerCase().includes(q) && p.symbol.toLowerCase() !== q) return false;
      return true;
    });
    if (activeBandIdx !== null) {
      filtered.sort(
        (a, b) =>
          b.bandCommits[activeBandIdx] - a.bandCommits[activeBandIdx] ||
          b.bandTouches[activeBandIdx] - a.bandTouches[activeBandIdx] ||
          b.score - a.score
      );
    }

    const grid = $("periodic-grid");
    grid.innerHTML = "";
    filtered.forEach((p) => {
      const b = activeBand || ATLAS.bands[p.primaryBand];
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = `el-cell ${p.login === state.selectedLogin ? "selected" : ""}`;
      const rightTop =
        activeBandIdx !== null
          ? `${p.tier} · ${t.bandCommitTag(p.bandCommits[activeBandIdx])}`
          : p.tier;
      cell.innerHTML = `
        <div class="el-cell-top">
          <span>#${String(p.rank).padStart(3, "0")}</span>
          <span>${rightTop}</span>
        </div>
        <div class="el-cell-mid">
          <span class="el-cell-sym">${p.symbol}</span>
          <span class="el-cell-score">${p.score.toFixed(1)}</span>
        </div>
        <div class="el-cell-login">@${p.login}</div>
        <div class="el-cell-bar" style="background:${bandColor(b)}"></div>
      `;
      cell.addEventListener("click", () => {
        setCardOpen(true);
        selectPerson(p.login, true, true);
        modal.classList.add("hidden");
      });
      grid.appendChild(cell);
    });
  }

  $("btn-index").addEventListener("click", () => {
    AUDIO.playUiClick("open");
    state.modalBand = state.isolatedBand === null ? "ALL" : String(state.isolatedBand);
    modal.classList.remove("hidden");
    renderPeriodicModal();
  });
  $("modal-close").addEventListener("click", () => {
    AUDIO.playUiClick("close");
    modal.classList.add("hidden");
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      AUDIO.playUiClick("close");
      modal.classList.add("hidden");
    }
  });
  $("modal-band-select").addEventListener("change", (e) => {
    state.modalBand = e.target.value;
    renderPeriodicModal();
  });
  $("modal-search").addEventListener("input", (e) => {
    state.modalQuery = e.target.value;
    renderPeriodicModal();
  });

  // ── Buttons, Card Collapse, Flip, Export, Theme, Audio, Keys ─────────────
  $("brand-reset").addEventListener("click", () => {
    if (bench.replay.active) bench.stopReplay();
    setIsolatedBand(null);
    document.querySelectorAll(".proj-btn[data-proj]").forEach((b) => b.classList.toggle("active", b.dataset.proj === "timeline"));
    bench.setFormation("timeline");
    selectPerson(ATLAS.people[0].login, false, false);
    bench.flyToOverview(false);
  });

  $("btn-random").addEventListener("click", () => {
    const pool = state.isolatedBand === null
      ? ATLAS.people
      : ATLAS.people.filter((p) => p.bandTouches[state.isolatedBand] > 0);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) {
      AUDIO.playRandomDraw();
      setCardOpen(true);
      selectPerson(pick.login, true, true);
    }
  });

  $("btn-prev-el").addEventListener("click", () => {
    const idx = ATLAS.people.findIndex((p) => p.login === state.selectedLogin);
    const prev = ATLAS.people[(idx - 1 + ATLAS.people.length) % ATLAS.people.length];
    selectPerson(prev.login, true, true);
  });

  $("btn-next-el").addEventListener("click", () => {
    const idx = ATLAS.people.findIndex((p) => p.login === state.selectedLogin);
    const next = ATLAS.people[(idx + 1) % ATLAS.people.length];
    selectPerson(next.login, true, true);
  });

  $("btn-hide-card").addEventListener("click", () => {
    AUDIO.playUiClick("close");
    setCardOpen(false);
  });
  $("btn-show-card").addEventListener("click", () => {
    AUDIO.playUiClick("open");
    setCardOpen(true);
  });

  function setFlipped(next) {
    state.flipped = next;
    $("card-flipper").classList.toggle("is-flipped", next);
    AUDIO.playCardFlip(next);
  }
  $("btn-flip-back").addEventListener("click", () => setFlipped(true));
  $("btn-flip-front").addEventListener("click", () => setFlipped(false));

  function doExport() {
    AUDIO.playShutterExport();
    window.OmniSpecimenExporter.exportSpecimenPng(currentPerson(), ATLAS, state.lang, state.theme);
    showToast(I18N[state.lang].toastExported);
  }
  $("btn-export").addEventListener("click", doExport);
  $("btn-export-back").addEventListener("click", doExport);

  $("btn-copy-link").addEventListener("click", () => {
    const url = new URL(window.location.href);
    url.searchParams.set("u", currentPerson().login);
    navigator.clipboard.writeText(url.toString()).then(() => {
      AUDIO.playUiClick("confirm");
      showToast(I18N[state.lang].toastCopied);
    });
  });

  $("btn-lang").addEventListener("click", () => {
    AUDIO.playUiClick("tap");
    state.lang = state.lang === "en" ? "zh" : "en";
    bench.setLang(state.lang);
    applyI18n();
  });

  $("btn-theme").addEventListener("click", () => {
    AUDIO.playUiClick("tap");
    state.theme = state.theme === "dark" ? "paper" : "dark";
    document.documentElement.setAttribute("data-theme", state.theme);
    bench.setTheme(state.theme);
    renderBandDock();
    renderBandDossier();
    renderSpecimenCard();
    if (!modal.classList.contains("hidden")) renderPeriodicModal();
  });

  $("btn-audio").addEventListener("click", () => {
    const next = !AUDIO.isEnabled();
    AUDIO.setEnabled(next);
    $("btn-audio").classList.toggle("active", next);
    $("btn-audio").setAttribute("aria-pressed", String(next));
    showToast(next ? I18N[state.lang].toastAudioOn : I18N[state.lang].toastAudioOff);
    if (next) AUDIO.playSpecimenChord(currentPerson(), ATLAS.bands);
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    const typing = document.activeElement && ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName);
    if (e.key === "/" && !typing) {
      e.preventDefault();
      searchInput.focus();
      return;
    }
    if (e.key === "Escape") {
      modal.classList.add("hidden");
      searchDropdown.classList.add("hidden");
      return;
    }
    if (typing || !modal.classList.contains("hidden")) return;

    if (e.key === "ArrowRight") $("btn-next-el").click();
    else if (e.key === "ArrowLeft") $("btn-prev-el").click();
    else if (e.key === "r" || e.key === "R") $("btn-random").click();
    else if (e.key === " ") {
      e.preventDefault();
      if (bench.replay.active) bench.toggleReplayPlay();
      else $("btn-disperse").click();
    }
  });

  // Initial render + default-on optical ambient & foley audio
  // On mobile portrait without ?u= deep link, start with Specimen Card collapsed so 3D prism shines full-screen!
  const initialCardOpen = window.innerWidth > 900 || startedFromDeepLink;
  setCardOpen(initialCardOpen);
  AUDIO.initDefaultOn();
  $("btn-audio").classList.toggle("active", AUDIO.isEnabled());
  $("btn-audio").setAttribute("aria-pressed", String(AUDIO.isEnabled()));
  applyI18n();
  bench.setSelected(state.selectedLogin, startedFromDeepLink);
  if (!startedFromDeepLink) bench.flyToOverview(true);
})();
