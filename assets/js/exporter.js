/**
 * Client-side 1200x1680 HD Elemental Spectrum Specimen Card PNG exporter.
 */
window.OmniSpecimenExporter = (() => {
  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function exportSpecimenPng(person, atlas, lang, theme) {
    const W = 1200;
    const H = 1680;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const isPaper = theme === "paper";
    const t = window.OMNI_I18N[lang];
    const bands = atlas.bands;
    const primaryBand = bands[person.primaryBand];
    const bandColor = (b) => (isPaper ? b.lightColor : b.color);

    const bg = isPaper ? "#F4F1EA" : "#0B0C0F";
    const cardBg = isPaper ? "#FAF8F3" : "#111318";
    const insetBg = isPaper ? "#E8E3D8" : "#08090C";
    const line = isPaper ? "#D4CEC0" : "#252934";
    const lineStrong = isPaper ? "#9F9888" : "#3E4454";
    const ink = isPaper ? "#17191E" : "#ECEAE2";
    const muted = isPaper ? "#565A63" : "#9398A6";
    const dim = isPaper ? "#81858F" : "#626776";

    // Outer canvas backdrop
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle millimeter grid in outer margin
    ctx.strokeStyle = isPaper ? "rgba(23,25,30,0.045)" : "rgba(236,234,226,0.035)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 30) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 30) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Main specimen plate frame
    const pad = 64;
    const plateX = pad;
    const plateY = pad;
    const plateW = W - pad * 2;
    const plateH = H - pad * 2;

    ctx.fillStyle = cardBg;
    ctx.fillRect(plateX, plateY, plateW, plateH);
    ctx.strokeStyle = lineStrong;
    ctx.lineWidth = 2;
    ctx.strokeRect(plateX, plateY, plateW, plateH);
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.strokeRect(plateX + 12, plateY + 12, plateW - 24, plateH - 24);

    const innerX = plateX + 64;
    const innerW = plateW - 128;
    let y = plateY + 86;

    // Header kicker
    ctx.fillStyle = ink;
    ctx.font = '500 36px "EB Garamond", "Noto Serif SC", Georgia, serif';
    ctx.fillText(`SGLang-Omni · ${t.brandSub}`, innerX, y);

    ctx.fillStyle = muted;
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.textAlign = "right";
    ctx.fillText(`${atlas.meta.d0.slice(0, 4)}–2027`, innerX + innerW, y - 4);
    ctx.textAlign = "left";

    y += 26;
    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(innerX, y);
    ctx.lineTo(innerX + innerW, y);
    ctx.stroke();

    // Rank & Class row
    y += 46;
    ctx.fillStyle = muted;
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.fillText(`No. ${String(person.rank).padStart(3, "0")} / ${atlas.meta.contributors}`, innerX, y);

    ctx.fillStyle = ink;
    ctx.textAlign = "right";
    ctx.fillText(`${t.classPrefix} ${person.tier}  ·  ${t.indexLabel} ${person.score.toFixed(1)}`, innerX + innerW, y);
    ctx.textAlign = "left";

    // Element Tile + Identity Hero
    y += 44;
    const tileSize = 186;
    ctx.fillStyle = insetBg;
    ctx.fillRect(innerX, y, tileSize, tileSize);
    ctx.strokeStyle = bandColor(primaryBand);
    ctx.lineWidth = 2.5;
    ctx.strokeRect(innerX, y, tileSize, tileSize);

    ctx.fillStyle = dim;
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText(`#${String(person.joinOrder).padStart(3, "0")}`, innerX + 14, y + 28);

    ctx.fillStyle = ink;
    ctx.font = '500 94px "EB Garamond", Georgia, serif';
    ctx.textAlign = "center";
    ctx.fillText(person.symbol, innerX + tileSize / 2, y + 124);

    ctx.fillStyle = bandColor(primaryBand);
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText(`${primaryBand.nm} nm`, innerX + tileSize / 2, y + 168);
    ctx.textAlign = "left";

    // Right of tile: Handle, Role, Span, Tagline
    const idX = innerX + tileSize + 38;
    ctx.fillStyle = ink;
    ctx.font = '600 38px "JetBrains Mono", monospace';
    ctx.fillText(`@${person.login}`, idX, y + 48);

    const roleObj = atlas.roles[person.role] || atlas.roles.pipeline;
    ctx.fillStyle = ink;
    ctx.font = '500 34px "EB Garamond", "Noto Serif SC", Georgia, serif';
    ctx.fillText(lang === "zh" ? roleObj.zh : roleObj.en, idX, y + 100);

    ctx.fillStyle = muted;
    ctx.font = '400 20px "JetBrains Mono", monospace';
    ctx.fillText(
      `${person.firstDate.slice(0, 7).replace("-", ".")} → ${person.lastDate.slice(0, 7).replace("-", ".")}  ·  ${t.joinPrefix} #${person.joinOrder}`,
      idX,
      y + 138
    );

    ctx.fillStyle = dim;
    ctx.font = '400 18px "JetBrains Mono", monospace';
    const tagText = lang === "zh" ? roleObj.tagZh : roleObj.tagEn;
    ctx.fillText(tagText.slice(0, 48), idX, y + 174);

    // Personal Emission Spectrum Strip
    y += tileSize + 56;
    ctx.fillStyle = muted;
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText(t.lblPersonalSpectrum, innerX, y);

    y += 18;
    const specH = 128;
    ctx.fillStyle = insetBg;
    ctx.fillRect(innerX, y, innerW, specH);
    ctx.strokeStyle = lineStrong;
    ctx.lineWidth = 2;
    ctx.strokeRect(innerX, y, innerW, specH);

    // Draw proportional spectral lines along the emission strip
    const totalTouches = person.bandTouches.reduce((a, b) => a + b, 0) || 1;
    bands.forEach((b, bi) => {
      const touches = person.bandTouches[bi];
      if (!touches) return;
      const share = touches / totalTouches;
      const centerRatio = (bi + 0.5) / bands.length;
      const cx = innerX + centerRatio * innerW;
      const col = bandColor(b);

      // Soft aura
      const aura = ctx.createLinearGradient(cx - 42, 0, cx + 42, 0);
      aura.addColorStop(0, "transparent");
      aura.addColorStop(0.5, col);
      aura.addColorStop(1, "transparent");
      ctx.save();
      ctx.globalAlpha = Math.min(0.45, 0.14 + share * 0.65);
      ctx.fillStyle = aura;
      ctx.fillRect(cx - 42, y + 2, 84, specH - 4);
      ctx.restore();

      // Primary + fine harmonic Fraunhofer sub-lines
      const lineCount = Math.max(1, Math.min(5, Math.ceil(share * 8)));
      for (let k = 0; k < lineCount; k++) {
        const offset = (k - (lineCount - 1) / 2) * 14;
        ctx.fillStyle = col;
        ctx.globalAlpha = k === Math.floor(lineCount / 2) ? 1.0 : 0.65;
        const lw = k === Math.floor(lineCount / 2) ? 5 : 2.5;
        ctx.fillRect(cx + offset - lw / 2, y + 2, lw, specH - 4);
      }
      ctx.globalAlpha = 1;
    });

    // Wavelength ruler ticks below spectrum
    y += specH + 26;
    ctx.fillStyle = dim;
    ctx.font = '400 17px "JetBrains Mono", monospace';
    ["656 nm", "589 nm", "546 nm", "486 nm", "410 nm"].forEach((lbl, idx, arr) => {
      const tx = innerX + (idx / (arr.length - 1)) * innerW;
      ctx.textAlign = idx === 0 ? "left" : idx === arr.length - 1 ? "right" : "center";
      ctx.fillText(lbl, tx, y);
    });
    ctx.textAlign = "left";

    // 51-Week Cadence Chart
    y += 48;
    ctx.fillStyle = muted;
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText(t.lblWeeklyOrbit, innerX, y);

    y += 18;
    const wkH = 82;
    ctx.fillStyle = insetBg;
    ctx.fillRect(innerX, y, innerW, wkH);
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(innerX, y, innerW, wkH);

    const maxWk = Math.max(1, ...person.weeks);
    const gap = 4;
    const barW = (innerW - 24 - gap * (person.weeks.length - 1)) / person.weeks.length;
    person.weeks.forEach((cnt, wi) => {
      const bx = innerX + 12 + wi * (barW + gap);
      const bh = cnt > 0 ? Math.max(8, (cnt / maxWk) * (wkH - 20)) : 3;
      ctx.fillStyle = cnt > 0 ? bandColor(primaryBand) : line;
      ctx.globalAlpha = cnt > 0 ? 0.92 : 0.45;
      ctx.fillRect(bx, y + wkH - 10 - bh, barW, bh);
    });
    ctx.globalAlpha = 1;

    // Scientific Dossier Table
    y += wkH + 54;
    const topBandNames = bands
      .map((b, i) => ({ name: lang === "zh" ? b.zh : b.en, count: person.bandTouches[i] }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3)
      .map((x) => x.name)
      .join(" · ");

    const rows = [
      [t.dtFirstEmission, `${person.firstDate}  (${person.genesisSha})`],
      [t.dtCommits, `${person.commits} ${t.contributionsUnit}  ·  ${person.activeWeeks} ${t.weeksUnit}`],
      [t.dtFootprint, `${person.files} ${t.filesUnit}  ·  +${person.added.toLocaleString()} / -${person.deleted.toLocaleString()}`],
      [t.dtPrimaryBands, topBandNames],
    ];

    rows.forEach(([k, v]) => {
      ctx.strokeStyle = line;
      ctx.beginPath();
      ctx.moveTo(innerX, y);
      ctx.lineTo(innerX + innerW, y);
      ctx.stroke();

      ctx.fillStyle = muted;
      ctx.font = '500 18px "JetBrains Mono", monospace';
      ctx.fillText(k, innerX, y + 38);

      ctx.fillStyle = ink;
      ctx.font = '500 21px "JetBrains Mono", monospace';
      ctx.textAlign = "right";
      ctx.fillText(v, innerX + innerW, y + 38);
      ctx.textAlign = "left";
      y += 60;
    });

    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(innerX, y);
    ctx.lineTo(innerX + innerW, y);
    ctx.stroke();

    // Badges row
    y += 42;
    let bx = innerX;
    person.badges.forEach((bKey) => {
      const lbl = t.badges[bKey] || bKey.toUpperCase();
      ctx.font = '500 17px "JetBrains Mono", monospace';
      const bw = ctx.measureText(lbl).width + 28;
      drawRoundedRect(ctx, bx, y - 24, bw, 36, 0);
      ctx.strokeStyle = lineStrong;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.fillText(lbl, bx + 14, y);
      bx += bw + 14;
    });

    // Genesis commit preview & footer stamp
    y = plateY + plateH - 122;
    ctx.fillStyle = dim;
    ctx.font = '400 17px "JetBrains Mono", monospace';
    ctx.fillText(`${t.lblGenesisCommit}: ${person.genesisSha} — ${person.genesisMsg.slice(0, 62)}`, innerX, y);

    y += 46;
    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(innerX, y - 24);
    ctx.lineTo(innerX + innerW, y - 24);
    ctx.stroke();

    ctx.fillStyle = muted;
    ctx.font = '400 18px "JetBrains Mono", monospace';
    ctx.fillText(
      `${atlas.meta.repo}  ·  ${atlas.meta.starsLive.toLocaleString()}★  ·  ${atlas.meta.headShort}  ·  ${atlas.meta.d1}`,
      innerX,
      y + 12
    );

    const a = document.createElement("a");
    a.download = `sglang-omni-specimen-${person.login}.png`;
    a.href = canvas.toDataURL("image/png");
    a.click();
  }

  return { exportSpecimenPng };
})();
