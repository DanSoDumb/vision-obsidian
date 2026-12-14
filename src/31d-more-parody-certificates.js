// ---------- seven more drawn certificates: four for passing, three for payouts (see CERT_SKINS' `use`) ----------

/** The account with its size, once: "50K Eval" already says 50K, "Express" becomes "$50K Express". */
function sizedAccount(w, data) {
  const account = String(data.account || '').trim(), bare = w.short.replace('$', '');
  return !account ? w.short : bare && account.toUpperCase().includes(bare.toUpperCase()) ? account : `${w.short} ${account}`.trim();
}

/** Truedias Propfirm (passing): a cream card in navy corners trimmed with gold ribbons, gold lettering, a gold seal. */
function drawTruediasCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data), cx = W / 2;
  const cream = g.createRadialGradient(cx, H * 0.45, 60, cx, H * 0.45, 900);
  cream.addColorStop(0, '#FFFEF8');
  cream.addColorStop(1, '#EDE3CB');
  g.fillStyle = cream;
  g.fillRect(0, 0, W, H);
  // fine gold lines fanning along the diagonals
  g.save();
  for (let i = 0; i < 9; i++) {
    g.strokeStyle = `rgba(190,150,70,${0.25 + (i % 3) * 0.1})`;
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(140 + i * 9, 190); g.lineTo(560 + i * 9, -10); g.stroke();
    g.beginPath(); g.moveTo(W - 60 - i * 9, 330); g.lineTo(W - 200 - i * 9, 930); g.stroke();
  }
  g.restore();
  // the navy corners, each trimmed with a ribbon of polished gold
  const corner = (pts, ribbon) => {
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.35)';
    g.shadowBlur = 22;
    poly(g, pts, metal(g, pts[0][0], pts[0][1], pts[2][0], pts[2][1], [['#1E2F63', 0], ['#14234D', 0.6], ['#0C1736', 1]]));
    g.restore();
    const [a, b] = ribbon, nx = (b[1] - a[1]), ny = -(b[0] - a[0]), len = Math.hypot(nx, ny), k = 16 / len;
    poly(g, [a, b, [b[0] + nx * k, b[1] + ny * k], [a[0] + nx * k, a[1] + ny * k]], metal(g, a[0], a[1], b[0], b[1], GOLD));
  };
  corner([[0, 0], [420, 0], [0, 380]], [[0, 380], [420, 0]]);
  corner([[W, 0], [W - 260, 0], [W, 420]], [[W - 260, 0], [W, 420]]);
  corner([[0, H], [0, 560], [330, H]], [[330, H], [0, 560]]);
  corner([[W, H], [W - 300, H], [W, 640]], [[W, 640], [W - 300, H]]);
  // the words
  g.textAlign = 'center';
  const goldText = (y0, y1) => metal(g, 0, y0, 0, y1, [['#8A6420', 0], ['#E8C46F', 0.45], ['#B48431', 0.7], ['#7A561B', 1]]);
  g.font = `400 150px ${CERT_FONTS.serif}`;
  g.fillStyle = goldText(60, 200);
  g.fillText('TP', cx, 195);
  g.font = `600 22px ${CERT_FONTS.serif}`;
  g.fillStyle = '#8A6420';
  g.letterSpacing = '4px';
  g.fillText(String(skin.name).toUpperCase(), cx, 152);
  g.letterSpacing = '0px';
  g.font = `800 76px ${SANS}`;
  g.fillStyle = goldText(250, 320);
  fitFont(g, 'CERTIFICATE OF EVALUATION', 800, 76, 1060);
  g.fillText('CERTIFICATE OF EVALUATION', cx, 320);
  g.fillStyle = '#1C1C1C';
  g.font = `500 42px ${SANS}`;
  g.fillText('Awarded to', cx, 430);
  g.save();
  g.shadowColor = 'rgba(90,60,15,0.35)';
  g.shadowOffsetY = 3;
  g.shadowBlur = 6;
  fitFont(g, w.name, 800, 118, 900);
  g.fillStyle = goldText(450, 560);
  g.fillText(w.name, cx, 560);
  g.restore();
  g.fillStyle = '#1C1C1C';
  g.font = `500 40px ${SANS}`;
  g.fillText(sizedAccount(w, data), cx, 640);
  g.textAlign = 'left';
  g.font = `500 34px ${SANS}`;
  g.fillText(`Issued on ${w.when}`, 340, 820);
  g.fillStyle = metal(g, 320, 0, 950, 0, GOLD);
  g.fillRect(320, 845, 620, 3);
  drawCertSignature(g, 360, 940, '', '#9A7128', 'rgba(110,80,30,0.7)');
  drawGoldSeal(g, 1210, 810, 108, 'TP', String(skin.name).toUpperCase());
  parodyFinePrint(g, 'rgba(60,45,20,0.5)');
  g.textAlign = 'left';
}

/** Trumos Funded (passing): black with a green haze drifting across, heavy grain, huge white words, a gold laurel. */
function drawTrumosCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data);
  g.fillStyle = '#050605';
  g.fillRect(0, 0, W, H);
  g.save();
  g.filter = blurPx(g, 90);
  g.translate(W * 0.45, H * 0.4);
  g.rotate(0.85);
  const haze = g.createLinearGradient(-500, 0, 500, 0);
  haze.addColorStop(0, 'rgba(60,110,10,0)');
  haze.addColorStop(0.5, 'rgba(110,170,20,0.75)');
  haze.addColorStop(1, 'rgba(60,110,10,0)');
  g.fillStyle = haze;
  g.fillRect(-500, -900, 1000, 1800);
  g.restore();
  const vignette = g.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 1000);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.7)');
  g.fillStyle = vignette;
  g.fillRect(0, 0, W, H);
  grain(g, 0, 0, W, H, 0.22, 9, 2);
  g.textAlign = 'left';
  const mw = firmMark(g, skin, 110, 120, 58, '#FFFFFF', '#FFFFFF');
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.fillRect(126 + mw, 78, 1.5, 54);
  g.fillStyle = '#FFFFFF';
  g.font = `500 20px ${SANS}`;
  g.letterSpacing = '4px';
  g.fillText('FUNDED', 142 + mw, 116);
  g.letterSpacing = '0px';
  g.font = `800 128px ${SANS}`;
  ['Trumos', 'Traded', 'Certified'].forEach((t, i) => g.fillText(t, 104, 290 + i * 128));
  drawLaurelStar(g, 1190, 260, 150, 't');
  g.textAlign = 'center';
  g.fillStyle = '#F5B800';
  g.font = `500 32px ${SANS}`;
  g.fillText('Certificate Of', 1190, 440);
  g.fillText('Achievement', 1190, 478);
  g.textAlign = 'left';
  g.fillStyle = 'rgba(255,255,255,0.65)';
  g.font = `300 34px ${SANS}`;
  g.fillText('This Certificate is proudly presented to:', 110, 690);
  g.fillStyle = '#FFFFFF';
  fitFont(g, w.name.toUpperCase(), 400, 86, 640);
  g.fillText(w.name.toUpperCase(), 110, 790);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.font = `400 26px ${SANS}`;
  wrapWords(g, `${w.story.lines.join(' ')} ${w.story.body.join(' ')} ${w.story.close}`, 600).slice(0, 6).forEach((line, i) => g.fillText(line, 800, 610 + i * 36));
  g.textAlign = 'center';
  g.font = `400 40px ${SANS}`;
  g.fillStyle = '#FFFFFF';
  g.fillText(w.when, 330, 935);
  g.fillRect(150, 955, 360, 1.5);
  g.font = `700 24px ${SANS}`;
  g.fillText('Date', 330, 995);
  drawCertSignature(g, 880, 940, '', '#FFFFFF', 'rgba(255,255,255,0.65)');
  parodyFinePrint(g, 'rgba(255,255,255,0.35)', W - 80, 'right');
  g.textAlign = 'left';
}

/** Truestep, proof of payout: a slate studio, a coin of spun steel standing on a stone block, the amount huge. */
function drawTruestepPayoutCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data);
  const bg = g.createRadialGradient(1100, 250, 60, 1000, 400, 1200);
  bg.addColorStop(0, '#5C6872');
  bg.addColorStop(0.45, '#2A3138');
  bg.addColorStop(1, '#0F1215');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // the stone: a block with a lit top and a rough face, a second one behind
  const block = (x, y, w2, h2, d) => {
    const topFace = [[x, y], [x + w2, y], [x + w2 + d, y - d * 0.35], [x + d, y - d * 0.35]];
    poly(g, [[x, y], [x + w2, y], [x + w2, y + h2], [x, y + h2]], metal(g, 0, y, 0, y + h2, [['#3A3F45', 0], ['#1D2024', 1]]));
    poly(g, topFace, metal(g, x, y, x + w2, y, [['#4E555C', 0], ['#6C747C', 0.6], ['#555C63', 1]]));
    poly(g, [[x + w2, y], [x + w2 + d, y - d * 0.35], [x + w2 + d, y + h2 - d * 0.35], [x + w2, y + h2]], '#16181B');
    grain(g, x, y - d * 0.35, w2 + d, h2 + d * 0.35, 0.3, Math.round(x), 2.2);
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w2, y); g.stroke();
  };
  block(1180, 560, 360, 520, 70);
  block(760, 760, 760, 340, 90);
  // the coin standing on the block, its shadow on the stone
  contactShadow(g, 1080, 735, 170, 18, 0.65, 10);
  drawChromeCoin(g, 1050, 410, 320, ['TRUE FUNDED', 'PAYOUT', 'TRADER'], 'TRUESTEP');
  const fog = g.createLinearGradient(0, H - 200, 0, H);
  fog.addColorStop(0, 'rgba(15,18,21,0)');
  fog.addColorStop(1, 'rgba(15,18,21,0.6)');
  g.fillStyle = fog;
  g.fillRect(0, H - 200, W, 200);
  // the words down the left
  g.textAlign = 'left';
  g.fillStyle = '#FFFFFF';
  g.font = `400 104px ${DISPLAY}`;
  g.fillText('TRUESTEP', 90, 180);
  g.lineWidth = 3;
  g.strokeStyle = '#FFFFFF';
  g.beginPath(); g.arc(112, 238, 18, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(103, 238); g.lineTo(110, 245); g.lineTo(122, 231); g.stroke();
  g.font = `600 38px ${SANS}`;
  g.fillText('Proof of Payout', 148, 251);
  g.font = `500 32px ${SANS}`;
  g.fillText('Issued to', 90, 470);
  fitFont(g, w.name, 700, 64, 620);
  g.fillText(w.name, 90, 540);
  g.font = `800 180px ${SANS}`;
  g.fillText(`$${(w.amount || 0).toLocaleString('en-US')}`, 84, 720);
  g.font = `500 32px ${SANS}`;
  g.fillText(`Truestep Trader since ${String(data.date || '').slice(0, 4)}`, 90, 800);
  g.strokeRect(92, 868, 26, 24);
  g.fillRect(92, 868, 26, 6);
  g.fillText(w.dmy, 136, 892);
  // the pill
  roundRect(g, 90, 940, 470, 72, 36);
  g.fillStyle = 'rgba(70,90,100,0.7)';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 1.5;
  g.stroke();
  spunMetal(g, 128, 976, 0, 24, 'silver', 4);
  g.fillStyle = '#FFFFFF';
  g.font = `600 30px ${SANS}`;
  fitFont(g, String(data.account || 'Express Funded Account'), 600, 30, 360);
  g.fillText(String(data.account || 'Express Funded Account'), 168, 987);
  g.fillStyle = '#FFFFFF';
  g.fillRect(W - 250, H - 260, 180, 180);
  drawDecorQr(g, W - 245, H - 255, 170, data.id || w.name);
  parodyFinePrint(g, 'rgba(255,255,255,0.35)', 90, 'left');
  g.textAlign = 'left';
}

/** The Tru5ers (passing): lilac, a tiled pattern of outlined 5s, a shield of enamel and metal, italic words. */
function drawTru5ersCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data);
  g.fillStyle = '#E6E0FA';
  g.fillRect(0, 0, W, H);
  g.save();
  g.strokeStyle = 'rgba(120,110,160,0.13)';
  g.lineWidth = 2;
  g.font = `800 260px ${SANS}`;
  g.textAlign = 'center';
  for (let y = 0; y < H + 300; y += 300) for (let x = (y / 300) % 2 ? 0 : 180; x < W + 300; x += 360) g.strokeText('5', x, y + 150);
  g.font = `800 60px ${SANS}`;
  for (let y = 120; y < H; y += 300) for (let x = 90; x < W; x += 360) g.strokeText('5', x + ((y / 300) % 2 ? 180 : 0), y);
  g.restore();
  drawShieldBadge(g, 380, 470, 430, '5');
  const cx = 1010;
  g.textAlign = 'center';
  g.fillStyle = '#121212';
  g.font = `500 36px ${SANS}`;
  g.fillText(w.when, cx, 250);
  g.font = `italic 300 110px ${SANS}`;
  fitFont(g, 'Officially Funded', 'italic 300', 110, 860);
  g.fillText('Officially Funded', cx, 390);
  g.fillText('Trader', cx, 500);
  const pill = sizedAccount(w, data) || 'High Stakes';
  g.font = `600 44px ${SANS}`;
  const pw = Math.min(700, g.measureText(pill).width + 70);
  roundRect(g, cx - pw / 2, 550, pw, 82, 20);
  g.fillStyle = '#0B0B0B';
  g.fill();
  g.fillStyle = '#FFFFFF';
  fitFont(g, pill, 600, 44, pw - 60);
  g.fillText(pill, cx, 606);
  g.fillStyle = '#0B0B0B';
  fitFont(g, w.name, 800, 60, 760);
  g.fillText(w.name, cx, 745);
  g.textAlign = 'left';
  g.fillStyle = '#0B0B0B';
  g.font = `900 120px ${CERT_FONTS.serif}`;
  g.fillText('5', 90, 1000);
  g.fillRect(150, 880, 6, 120);
  g.font = `700 30px ${SANS}`;
  g.fillText(String(skin.name), 180, 970);
  g.fillStyle = '#FFFFFF';
  g.fillRect(W - 260, H - 270, 190, 190);
  drawDecorQr(g, W - 255, H - 265, 180, data.id || w.name);
  drawCertSignature(g, 780, 960, '', '#121212', 'rgba(18,18,18,0.6)');
  parodyFinePrint(g, 'rgba(18,18,18,0.45)', cx);
  g.textAlign = 'left';
}

/** TJMO Reward (payout): charcoal, a lighter band below a teal slash, REWARD in tall capitals, the amount in teal. */
function drawTjmoRewardCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data), teal = skin.accent;
  g.fillStyle = '#1C1F22';
  g.fillRect(0, 0, W, H);
  grain(g, 0, 0, W, 430, 0.05, 2);
  poly(g, [[0, 430], [960, 430], [1080, 560], [W, 560], [W, H], [0, H]], '#24282B');
  poly(g, [[960, 430], [W, 430], [W, 560], [1080, 560]], metal(g, 960, 0, W, 0, [['rgba(20,90,100,0)', 0], ['rgba(20,110,120,0.55)', 0.5], ['#1A5D66', 1]]));
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(0, 430); g.lineTo(960, 430); g.lineTo(1080, 560); g.stroke();
  g.save();
  g.translate(140, 120);
  g.rotate(Math.PI / 4);
  g.strokeStyle = '#FFFFFF';
  g.lineWidth = 8;
  g.strokeRect(-22, -22, 44, 44);
  g.restore();
  g.fillStyle = '#FFFFFF';
  g.beginPath(); g.moveTo(130, 104); g.lineTo(152, 120); g.lineTo(130, 136); g.closePath(); g.fill();
  firmMark(g, skin, 186, 138, 52, '#FFFFFF', teal);
  g.textAlign = 'left';
  g.font = `400 190px ${DISPLAY}`;
  g.fillText(w.pass ? 'PASSED' : 'REWARD', 110, 370);
  g.font = `500 36px ${SANS}`;
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.fillText('Proudly presented to:', 110, 600);
  g.fillStyle = '#F5C97B';
  fitFont(g, w.name, 600, 60, 760);
  g.fillText(w.name, 110, 672);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.font = `500 36px ${SANS}`;
  g.fillText('Your reward', 110, 760);
  g.fillStyle = teal;
  g.font = `500 124px ${SANS}`;
  g.fillText(centsMoney(data.amount), 104, 880);
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.5)';
  g.shadowBlur = 20;
  roundRect(g, 1060, 600, 300, 300, 26);
  g.fillStyle = '#5A5E63';
  g.fill();
  g.restore();
  roundRect(g, 1074, 614, 272, 272, 18);
  g.fillStyle = '#FFFFFF';
  g.fill();
  drawDecorQr(g, 1090, 630, 240, data.id || w.name);
  g.textAlign = 'center';
  g.fillStyle = '#FFFFFF';
  g.font = `500 32px ${SANS}`;
  const d = new Date(`${data.date}T12:00:00`);
  g.fillText(isNaN(d) ? '' : `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`, 470, 965);
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.fillRect(270, 985, 400, 2);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.font = `500 22px ${SANS}`;
  g.fillText('Date', 470, 1022);
  drawCertSignature(g, 860, 960, '', '#FFFFFF', 'rgba(255,255,255,0.6)');
  parodyFinePrint(g, 'rgba(255,255,255,0.3)', W - 80, 'right');
  g.textAlign = 'left';
}

/** Trueify Futures (passing): black, a blue glass capsule floating in its light, the size in a monospace face. */
function drawTrueifyFuturesCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data), blue = skin.accent;
  g.fillStyle = '#020305';
  g.fillRect(0, 0, W, H);
  grain(g, 700, 0, W - 700, H, 0.06, 5);
  drawGlassCapsule(g, 1110, 520, 300, 74, -0.75, blue);
  const rnd = seeded(19);
  for (let i = 0; i < 40; i++) { g.fillStyle = alpha(blue, 0.2 + rnd() * 0.5); g.beginPath(); g.arc(820 + rnd() * 620, 160 + rnd() * 760, 0.8 + rnd() * 2, 0, Math.PI * 2); g.fill(); }
  g.textAlign = 'left';
  const mw = firmMark(g, skin, 90, 130, 58, '#FFFFFF', blue);
  g.font = `700 46px ${SANS}`;
  const tw = g.measureText('futures').width + 26;
  roundRect(g, 104 + mw, 84, tw, 62, 12);
  g.fillStyle = '#1FE06A';
  g.fill();
  g.fillStyle = '#062A12';
  g.fillText('futures', 117 + mw, 130);
  g.textAlign = 'right';
  g.fillStyle = '#FFFFFF';
  g.font = `500 32px ${SANS}`;
  g.fillText(data.account || 'Select Flex', W - 90, 125);
  g.textAlign = 'left';
  g.fillStyle = 'rgba(255,255,255,0.88)';
  g.font = `400 52px ${SANS}`;
  g.fillText('Funded Trader Certificate', 92, 330);
  const bw = g.measureText('Funded Trader Certificate').width;
  g.beginPath(); g.arc(130 + bw, 314, 22, 0, Math.PI * 2); g.fillStyle = '#FFFFFF'; g.fill();
  g.strokeStyle = '#020305'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(120 + bw, 315); g.lineTo(128 + bw, 323); g.lineTo(141 + bw, 306); g.stroke();
  g.fillStyle = '#FFFFFF';
  const mono = "'SF Mono', Menlo, Consolas, monospace";
  fitFont(g, `$${(w.amount || 0).toLocaleString('en-US')}`, 700, 150, 760, mono);
  g.fillText(`$${(w.amount || 0).toLocaleString('en-US')}`, 86, 510);
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(0, 565, 760, 2);
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.font = `400 46px ${SANS}`;
  g.fillText('Awarded to', 92, 690);
  g.fillStyle = '#FFFFFF';
  fitFont(g, w.name, 700, 70, 640);
  g.fillText(w.name, 92, 772);
  drawCertSignature(g, 110, 950, '', '#FFFFFF', 'rgba(255,255,255,0.55)');
  g.textAlign = 'right';
  g.fillStyle = '#FFFFFF';
  g.font = `400 34px ${SANS}`;
  g.fillText(w.when, W - 90, 960);
  parodyFinePrint(g, 'rgba(255,255,255,0.3)', W - 90, 'right');
  g.textAlign = 'left';
}

/** My True Futures (payout): navy, a hatched blue frame, a faint laurel and shield, the amount centred, the name in
 *  script, a row of date, number, account and signature, a round seal. */
function drawMyTrueFuturesCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data), blue = skin.accent, cx = W / 2;
  g.fillStyle = '#050816';
  g.fillRect(0, 0, W, H);
  // the frame: a blue band with fine hatching, glowing a little inward
  g.save();
  g.lineWidth = 12;
  g.strokeStyle = blue;
  g.strokeRect(34, 34, W - 68, H - 68);
  g.beginPath(); g.rect(28, 28, W - 56, H - 56); g.rect(40, 40, W - 80, H - 80); g.clip('evenodd');
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.lineWidth = 2;
  for (let i = -H; i < W; i += 22) { g.beginPath(); g.moveTo(i, H); g.lineTo(i + H * 0.25, 0); g.stroke(); }
  g.restore();
  const inner = g.createLinearGradient(0, 40, 0, 140);
  inner.addColorStop(0, alpha(blue, 0.18));
  inner.addColorStop(1, alpha(blue, 0));
  g.fillStyle = inner;
  g.fillRect(46, 46, W - 92, 100);
  // the watermark: two laurel branches and a shield
  g.save();
  g.globalAlpha = 0.07;
  g.fillStyle = '#C9D3FF';
  for (const side of [-1, 1]) for (let i = 0; i < 12; i++) {
    const a = Math.PI * (0.55 + i * 0.075), x = cx + side * Math.cos(a) * -330, y = 560 + Math.sin(a) * 330;
    g.save(); g.translate(x, y); g.rotate(side * (a + Math.PI / 2.4)); g.beginPath(); g.ellipse(0, 0, 22, 54, 0, 0, Math.PI * 2); g.fill(); g.restore();
  }
  g.lineWidth = 40;
  g.strokeStyle = '#C9D3FF';
  g.beginPath(); g.moveTo(cx - 170, 360); g.lineTo(cx + 170, 360); g.lineTo(cx + 170, 560); g.quadraticCurveTo(cx + 170, 720, cx, 790); g.quadraticCurveTo(cx - 170, 720, cx - 170, 560); g.closePath(); g.stroke();
  g.restore();
  // the mark: a gold shield with bars, the name beside it
  const mw = firmMark(g, skin, 0, 0, 52, '', '', true), mx = cx - (mw + 64) / 2;
  g.save();
  g.translate(mx + 22, 150);
  tracePath(g, [[-22, -30], [22, -30], [22, 2], [0, 22], [-22, 2]]);
  g.fillStyle = metal(g, -22, -30, 22, 22, GOLD);
  g.fill();
  g.fillStyle = '#0B1230';
  [[-12, -4, 6, 14], [-3, -10, 6, 20], [6, -16, 6, 26]].forEach(([x, y, bw, bh]) => g.fillRect(x, y, bw, bh));
  g.fillStyle = '#3D7BFF';
  g.fillRect(-14, -40, 28, 6);
  g.restore();
  g.font = `400 52px ${DISPLAY}`;
  firmMark(g, { ...skin, mark: [[skin.name, 400]] }, mx + 64, 170, 52, '#FFFFFF', '#FFFFFF');
  g.textAlign = 'center';
  g.fillStyle = '#FFFFFF';
  const head = `${String(data.account || '').toUpperCase()} PAYOUT`.trim();
  fitFont(g, head, 600, 46, 560);
  g.fillText(head, cx, 300);
  const hw = g.measureText(head).width;
  g.fillStyle = 'rgba(255,255,255,0.4)';
  g.fillRect(cx - hw / 2 - 150, 284, 110, 2);
  g.fillRect(cx + hw / 2 + 40, 284, 110, 2);
  g.fillStyle = '#FFFFFF';
  g.font = `700 82px ${SANS}`;
  g.fillText('CERTIFICATE', cx, 390);
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.font = `500 32px ${SANS}`;
  g.fillText('FOR THE AMOUNT OF', cx, 455);
  g.fillStyle = '#FFFFFF';
  g.font = `800 130px ${SANS}`;
  g.fillText(`$${(w.amount || 0).toLocaleString('en-US')}`, cx, 590);
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.font = `400 26px ${SANS}`;
  wrapWords(g, `${w.story.lines.join(' ')} ${w.story.body.join(' ')}`, 1100).slice(0, 3).forEach((line, i) => g.fillText(line, cx, 650 + i * 34));
  g.fillStyle = '#FFFFFF';
  const script = "'Snell Roundhand', 'Brush Script MT', 'Segoe Script', cursive";
  fitFont(g, w.name, 'italic 400', 76, 900, script);
  g.fillText(w.name, cx, 800);
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.fillRect(150, 825, W - 300, 2);
  // the row along the foot
  g.textAlign = 'left';
  const d = new Date(`${data.date}T12:00:00`);
  const cells = [['Date', isNaN(d) ? '' : `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`], ['Certificate #', String(data.id || '').slice(-6).toUpperCase()], ['Account', String(data.account || '')]];
  cells.forEach(([label, value], i) => {
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.font = `400 26px ${SANS}`;
    g.fillText(label, 100 + i * 270, 910);
    g.fillStyle = '#FFFFFF';
    fitFont(g, value, 700, 32, 240);
    g.fillText(value, 100 + i * 270, 960);
  });
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.font = `400 26px ${SANS}`;
  g.fillText('CEO', 920, 910);
  g.save();
  g.translate(920, 990);
  g.scale(0.62, 0.62);
  drawCertSignature(g, 26, -30, '', '#FFFFFF', 'rgba(255,255,255,0)');
  g.restore();
  // the seal: rings, stars and the shield, embossed in the dark
  g.save();
  g.translate(1330, 920);
  g.strokeStyle = 'rgba(220,228,255,0.7)';
  g.lineWidth = 2;
  [70, 62, 40].forEach((r) => { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); });
  g.fillStyle = 'rgba(220,228,255,0.7)';
  for (let i = 0; i < 20; i++) { const a = Math.PI * (0.65 + i * 0.037); for (const s of [-1, 1]) { g.save(); g.rotate(s * a); g.beginPath(); g.ellipse(0, -51, 3, 7, 0, 0, Math.PI * 2); g.fill(); g.restore(); } }
  tracePath(g, [[-14, -18], [14, -18], [14, 2], [0, 16], [-14, 2]]);
  g.stroke();
  g.restore();
  parodyFinePrint(g, 'rgba(255,255,255,0.3)');
  g.textAlign = 'left';
}

/** These seven by name (skin.design). */
const MORE_DRAWN_CERTS = {
  truedias: drawTruediasCertificate, trumos: drawTrumosCertificate, 'truestep-payout': drawTruestepPayoutCertificate, tru5ers: drawTru5ersCertificate,
  'tjmo-reward': drawTjmoRewardCertificate, 'trueify-futures': drawTrueifyFuturesCertificate, mytruefutures: drawMyTrueFuturesCertificate,
};
