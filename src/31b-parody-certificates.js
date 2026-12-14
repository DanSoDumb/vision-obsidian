// ---------- nine more drawn certificate designs, each a play on a prop firm's own (Trueify, True Guardian, ...) ----------
// Drawn in code like Certified and Breakout: the journal's wordmark and signature, your name, never a firm's logo.

/** Shared bits: what the certificate says, the wordmark's width, a name shrunk to fit, the line of small print. */
function parodyWords(data) {
  const pass = data.kind === 'pass', story = certStory(data);
  const amount = Math.round(Number(data.amount) || 0);
  return { pass, story, name: String(data.name || 'Trader'), amount, size: money(amount), short: amount ? shortMoney(amount) : '', when: longDate(data.date),
    iso: String(data.date || ''), dmy: (() => { const d = new Date(`${data.date}T12:00:00`); return isNaN(d) ? '' : `${d.getDate()} ${d.toLocaleString('en-US', { month: 'short' })} ${d.getFullYear()}`; })() };
}
/** The design's own name as its logo (skin.mark: [text, weight, in the accent?] pieces), left-aligned at (x, y);
 *  returns its width. `measure` only measures. */
function firmMark(g, skin, x, y, px, ink, accent, measure = false) {
  const align = g.textAlign, spacing = g.letterSpacing;
  g.textAlign = 'left';
  g.letterSpacing = '0px';
  let at = x;
  for (const [text, weight, tint] of skin.mark || [[skin.name, 800]]) {
    g.font = `${weight} ${px}px ${SANS}`;
    if (!measure) { g.fillStyle = tint ? accent : ink; g.fillText(text, at, y); }
    at += g.measureText(text).width;
  }
  g.textAlign = align;
  g.letterSpacing = spacing;
  return at - x;
}
function fitFont(g, text, weight, px, max, face = SANS, min = 28) {
  g.font = `${weight} ${px}px ${face}`;
  while (g.measureText(text).width > max && px > min) { px -= 2; g.font = `${weight} ${px}px ${face}`; }
  return px;
}
function parodyFinePrint(g, ink, x = CERT_W / 2, align = 'center') {
  g.textAlign = align;
  g.fillStyle = ink;
  g.font = `500 14px ${SANS}`;
  g.fillText('A keepsake drawn from your own journal, not a certificate issued by a prop firm.', x, CERT_H - 22);
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
/** A seeded random number source, so a design is drawn the same way every time. */
function seeded(seed) {
  return () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
}

/** Trueify: black, a white pill with the size, a red capsule glowing at the right. */
function drawTrueifyCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data), red = skin.accent;
  g.fillStyle = '#050505';
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(1120, 560, 10, 1120, 560, 470);
  glow.addColorStop(0, alpha(red, 0.55));
  glow.addColorStop(0.35, alpha(red, 0.18));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow;
  g.fillRect(560, 0, W - 560, H);
  // the capsule: half red glass, half clear, tilted (see drawGlassCapsule)
  drawGlassCapsule(g, 1130, 470, 250, 62, -0.55, red);
  const rnd = seeded(7);
  for (let i = 0; i < 26; i++) { g.fillStyle = alpha(red, 0.25 + rnd() * 0.6); g.beginPath(); g.arc(800 + rnd() * 640, 150 + rnd() * 760, 1 + rnd() * 2.5, 0, Math.PI * 2); g.fill(); }
  // the words down the left
  g.textAlign = 'left';
  firmMark(g, skin, 110, 150, 52, '#FFFFFF', red);
  g.font = `600 64px ${SANS}`;
  const pillText = w.size || 'FUNDED', pw = g.measureText(pillText).width + 90;
  roundRect(g, 110, 222, pw, 104, 52);
  g.fillStyle = '#FFFFFF';
  g.fill();
  g.fillStyle = '#0A0A0A';
  g.fillText(pillText, 155, 298);
  g.save();
  g.translate(pw + 170, 272);
  g.rotate(-0.8);
  roundRect(g, -22, -8, 44, 16, 8);
  g.fillStyle = red;
  g.fill();
  g.restore();
  g.fillStyle = 'rgba(255,255,255,0.78)';
  g.font = `500 36px ${SANS}`;
  g.fillText('True Daily', pw + 200, 285);
  g.fillStyle = '#FFFFFF';
  g.font = `800 60px ${SANS}`;
  g.fillText(w.pass ? 'Funded Trader Certificate' : 'Payout Certificate', 110, 430);
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.fillRect(110, 480, 760, 2);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.font = `400 36px ${SANS}`;
  g.fillText('This certificate is awarded to', 110, 568);
  fitFont(g, w.name, 500, 70, 740);
  g.fillStyle = '#FFFFFF';
  g.fillText(w.name, 110, 650);
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.fillRect(110, 688, 220, 2);
  drawCertSignature(g, 130, 800, '', '#FFFFFF', 'rgba(255,255,255,0.55)');
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.fillRect(110, 900, 760, 2);
  g.textAlign = 'left';
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.font = `400 34px ${SANS}`;
  g.fillText(w.when, 110, 965);
  parodyFinePrint(g, 'rgba(255,255,255,0.35)', 110, 'left');
  g.textAlign = 'left';
}

/** True Guardian: deep blue, a shield at the top, CHALLENGE PASSED large, the size in bright blue, a chart along the foot. */
function drawGuardianCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data), blue = skin.accent;
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0F3A73');
  bg.addColorStop(1, '#061630');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const lift = g.createRadialGradient(200, 120, 0, 200, 120, 900);
  lift.addColorStop(0, 'rgba(90,160,255,0.22)');
  lift.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = lift;
  g.fillRect(0, 0, W, H);
  // claw marks at the right
  g.save();
  g.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const y0 = 390 + i * 46, rnd = seeded(20 + i);
    g.strokeStyle = i % 2 ? 'rgba(200,220,255,0.35)' : alpha(blue, 0.55);
    g.lineWidth = 7 - i;
    g.beginPath();
    g.moveTo(1150, y0);
    for (let x = 1150; x <= W; x += 30) g.lineTo(x, y0 + (x - 1150) * 0.32 + (rnd() - 0.5) * 18);
    g.stroke();
  }
  g.restore();
  // the chart along the foot
  g.save();
  g.strokeStyle = alpha(blue, 0.3);
  g.lineWidth = 3;
  g.beginPath();
  [[0, 1040], [180, 1010], [300, 1065], [420, 1035], [560, 1070], [700, 985], [820, 1020], [940, 1015], [1060, 1060], [1200, 1030], [1500, 1045]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
  g.setLineDash([3, 10]);
  g.strokeStyle = 'rgba(160,200,255,0.3)';
  g.beginPath(); g.moveTo(W / 2 + 30, 900); g.lineTo(W / 2 + 30, H); g.stroke();
  g.restore();
  // the shield, with the liquid mark in it, and the wordmark beside
  g.save();
  const sx = W / 2 - 200, sy = 70;
  g.beginPath();
  g.moveTo(sx, sy + 30); g.lineTo(sx + 26, sy + 30); g.lineTo(sx + 26, sy + 46); g.lineTo(sx + 52, sy + 46); g.lineTo(sx + 52, sy + 30); g.lineTo(sx + 78, sy + 30); g.lineTo(sx + 78, sy + 46);
  g.lineTo(sx + 104, sy + 46); g.lineTo(sx + 104, sy + 30); g.lineTo(sx + 130, sy + 30); g.lineTo(sx + 130, sy + 120); g.lineTo(sx + 65, sy + 165); g.lineTo(sx, sy + 120); g.closePath();
  g.fillStyle = '#FFFFFF';
  g.fill();
  g.strokeStyle = '#FFFFFF';
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(sx + 65, sy + 30); g.lineTo(sx + 65, sy - 10); g.stroke();
  g.fillStyle = '#FFFFFF';
  g.beginPath(); g.moveTo(sx + 65, sy - 10); g.lineTo(sx + 95, sy - 2); g.lineTo(sx + 65, sy + 6); g.fill();
  drawMonogram(g, sx + 65, sy + 92, 70, '#0F3A73', blue);
  g.restore();
  g.textAlign = 'left';
  firmMark(g, skin, sx + 160, sy + 112, 52, '#FFFFFF', blue);
  // the words, centred
  g.textAlign = 'center';
  g.fillStyle = '#5DB8FF';
  g.font = `600 46px ${SANS}`;
  g.fillText(w.pass ? 'Congrats' : 'Paid out', W / 2, 350);
  fitFont(g, w.pass ? 'CHALLENGE PASSED' : 'PAYOUT RECEIVED', 800, 118, 1100);
  g.fillStyle = '#FFFFFF';
  g.fillText(w.pass ? 'CHALLENGE PASSED' : 'PAYOUT RECEIVED', W / 2, 465);
  g.font = `600 28px ${SANS}`;
  g.fillText('Proudly presented to:', W / 2, 528);
  fitFont(g, w.name, 500, 96, 640);
  g.fillText(w.name, W / 2, 625);
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.fillRect(W / 2 - 310, 655, 620, 2);
  g.fillStyle = '#FFFFFF';
  g.font = `700 38px ${SANS}`;
  g.fillText(w.pass ? 'ACCOUNT SIZE' : 'PAYOUT', W / 2, 735);
  g.fillStyle = blue;
  g.font = `800 118px ${SANS}`;
  g.fillText(`$${(w.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, W / 2, 855);
  // date at the left, signature at the right
  g.fillStyle = '#FFFFFF';
  g.font = `500 28px ${SANS}`;
  g.fillText(w.iso, 300, 930);
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.fillRect(110, 950, 380, 2);
  g.fillStyle = '#FFFFFF';
  g.font = `500 26px ${SANS}`;
  g.fillText('Date', 300, 995);
  drawCertSignature(g, 1040, 935, '', '#FFFFFF', 'rgba(255,255,255,0.6)');
  parodyFinePrint(g, 'rgba(255,255,255,0.4)');
  g.textAlign = 'left';
}

/** A filled polygon through `pts` ([x, y] pairs). */
function poly(g, pts, fill, stroke, width = 1) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
}

/** True Capital: a pale studio, a crystal award at the left, the words centred at the right. */
function drawCapitalCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data), blue = skin.accent;
  const bg = g.createRadialGradient(W * 0.55, H * 0.45, 50, W * 0.55, H * 0.45, 1000);
  bg.addColorStop(0, '#FFFFFF');
  bg.addColorStop(1, '#D5DCE8');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  drawCrystalAward(g, 250, 190, 180, 50, blue);
  // the words
  const cx = 1010;
  g.textAlign = 'right';
  const mw = firmMark(g, skin, 0, 0, 34, '', '', true);
  firmMark(g, skin, W - 90 - mw, 90, 34, '#111317', blue);
  g.textAlign = 'center';
  const tag = w.pass ? 'PASSED' : 'PAYOUT';
  g.font = `500 32px ${SANS}`;
  const tw = g.measureText(tag).width + 44;
  g.fillStyle = blue;
  g.fillRect(cx - tw / 2, 168, tw, 62);
  g.fillStyle = '#FFFFFF';
  g.fillText(tag, cx, 211);
  g.fillStyle = '#0B0B0D';
  g.font = `800 100px ${SANS}`;
  g.fillText('Certificate', cx, 345);
  g.fillText('Of Achievement', cx, 450);
  g.fillStyle = '#26282C';
  g.font = `500 30px ${SANS}`;
  g.fillText('Proudly presented to', cx, 505);
  roundRect(g, cx - 300, 548, 600, 84, 42);
  g.fillStyle = '#E3E6EA';
  g.fill();
  g.fillStyle = '#111317';
  fitFont(g, w.name, 400, 50, 540, CERT_FONTS.serif);
  g.fillText(w.name, cx, 606);
  g.fillStyle = '#2C2E33';
  g.font = `500 27px ${SANS}`;
  const text = `${w.story.lines.join(' ')} ${w.story.body.join(' ')}`;
  wrapWords(g, text, 700).slice(0, 5).forEach((line, i) => g.fillText(line, cx, 715 + i * 34));
  g.fillStyle = '#111317';
  fitFont(g, w.dmy, 400, 44, 260, CERT_FONTS.serif);
  g.fillText(w.dmy, 830, 940);
  g.fillStyle = '#26282C';
  g.fillRect(690, 955, 280, 2);
  g.fillStyle = '#6A6E76';
  g.font = `500 24px ${SANS}`;
  g.fillText('Date', 830, 995);
  drawCertSignature(g, 1080, 930, '', '#111317', 'rgba(17,19,23,0.55)');
  parodyFinePrint(g, 'rgba(17,19,23,0.4)', cx);
  g.textAlign = 'left';
}

/** True Capital, verified: night blue, a glass plaque with a chart in it at the left, the words at the right. */
function drawCapitalVerifiedCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data), blue = skin.accent;
  g.fillStyle = '#040A26';
  g.fillRect(0, 0, W, H);
  const sky = g.createRadialGradient(1250, -80, 40, 1250, -80, 1200);
  sky.addColorStop(0, '#2F5BFF');
  sky.addColorStop(0.45, 'rgba(25,55,190,0.55)');
  sky.addColorStop(1, 'rgba(4,10,38,0)');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  drawGlassPlaque(g, 150, 210, 540, 540);
  // the words
  const cx = 1080;
  const mw = firmMark(g, skin, 0, 0, 34, '', '', true);
  firmMark(g, skin, W - 90 - mw, 90, 34, '#FFFFFF', '#9CC4FF');
  g.textAlign = 'center';
  const tag = w.pass ? 'QUALIFIED' : 'PAID';
  g.font = `500 30px ${SANS}`;
  const tw = g.measureText(tag).width + 44;
  g.fillStyle = blue;
  g.fillRect(cx - tw / 2, 165, tw, 58);
  g.fillStyle = '#FFFFFF';
  g.fillText(tag, cx, 205);
  g.font = `800 96px ${SANS}`;
  g.fillText(w.pass ? 'Passed' : 'Payout', cx, 320);
  g.fillText(w.pass ? 'Verification' : 'Received', cx, 420);
  g.font = `500 28px ${SANS}`;
  g.fillStyle = 'rgba(255,255,255,0.88)';
  g.fillText('Proudly presented to', cx, 470);
  roundRect(g, cx - 300, 508, 600, 84, 42);
  g.fillStyle = 'rgba(255,255,255,0.08)';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.3)';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#FFFFFF';
  fitFont(g, w.name, 300, 54, 540);
  g.fillText(w.name, cx, 568);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.font = `500 26px ${SANS}`;
  wrapWords(g, `${w.story.lines.join(' ')} ${w.story.body.join(' ')}`, 640).slice(0, 5).forEach((line, i) => g.fillText(line, cx, 665 + i * 33));
  g.fillStyle = '#FFFFFF';
  fitFont(g, w.dmy, 'italic 400', 46, 260, CERT_FONTS.serif);
  g.fillText(w.dmy, 900, 925);
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.fillRect(760, 945, 280, 2);
  g.font = `500 24px ${SANS}`;
  g.fillText('Date', 900, 990);
  drawCertSignature(g, 1130, 920, '', '#FFFFFF', 'rgba(255,255,255,0.6)');
  parodyFinePrint(g, 'rgba(255,255,255,0.35)', cx);
  g.textAlign = 'left';
}

/** True Elite: purple night with a blurred magenta and cyan wave, PASS in a gradient over CERTIFICATE. */
function drawEliteCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data);
  g.fillStyle = '#16081F';
  g.fillRect(0, 0, W, H);
  g.save();
  g.filter = 'blur(70px)';
  const blob = (x, y, r, c) => { const k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, c); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); };
  blob(560, 820, 460, 'rgba(190,40,255,0.75)');
  blob(1350, 380, 380, 'rgba(40,200,240,0.6)');
  blob(1000, 560, 360, 'rgba(90,80,255,0.5)');
  g.lineWidth = 120;
  g.strokeStyle = 'rgba(150,120,255,0.35)';
  g.beginPath(); g.moveTo(-100, 980); g.bezierCurveTo(500, 700, 900, 900, 1600, 200); g.stroke();
  g.filter = 'none';
  g.restore();
  g.textAlign = 'center';
  const mw = firmMark(g, skin, 0, 0, 38, '', '', true);
  firmMark(g, skin, W / 2 - mw / 2, 92, 38, '#FFFFFF', '#C9A8FF');
  g.textAlign = 'center';
  const word = w.pass ? 'PASS' : 'PAID';
  g.font = `900 230px ${SANS}`;
  const ww = g.measureText(word).width;
  const grad = g.createLinearGradient(W / 2 - ww / 2, 0, W / 2 + ww / 2, 0);
  grad.addColorStop(0, '#6FA6FF');
  grad.addColorStop(0.5, '#B17DFF');
  grad.addColorStop(1, '#FF3D86');
  g.fillStyle = grad;
  g.fillText(word, W / 2, 315);
  g.fillStyle = '#FFFFFF';
  g.font = `900 150px ${SANS}`;
  g.fillText('CERTIFICATE', W / 2, 470);
  g.font = `500 30px ${SANS}`;
  const a = 'For their outstanding trading results, recognizing them as an ', b = 'ELITE TRADER';
  const aw = g.measureText(a).width;
  g.font = `900 30px ${SANS}`;
  const bw = g.measureText(b).width;
  g.textAlign = 'left';
  g.font = `500 30px ${SANS}`;
  g.fillText(a, W / 2 - (aw + bw) / 2, 545);
  g.font = `900 30px ${SANS}`;
  g.fillText(b, W / 2 - (aw + bw) / 2 + aw, 545);
  g.textAlign = 'center';
  g.font = `900 52px ${SANS}`;
  g.fillText('CONGRATULATIONS!', W / 2, 615);
  g.font = `700 34px ${SANS}`;
  g.fillText(w.iso, W / 2, 710);
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.fillRect(W / 2 - 150, 725, 300, 2);
  g.fillStyle = '#FFFFFF';
  g.font = `500 28px ${SANS}`;
  g.fillText('ISSUED TO', W / 2, 800);
  fitFont(g, w.name, 800, 68, 900);
  g.fillText(w.name, W / 2, 880);
  drawCertSignature(g, W / 2 - 150, 965, '', '#FFFFFF', 'rgba(255,255,255,0.6)');
  parodyFinePrint(g, 'rgba(255,255,255,0.35)');
  g.textAlign = 'left';
}

/** TRU Prop: black over a faint board of numbers, the words stacked at the left, a green wave rolling in at the foot. */
function drawTruPropCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data), green = skin.accent;
  g.fillStyle = '#050806';
  g.fillRect(0, 0, W, H);
  // the board of numbers
  g.save();
  g.font = `500 30px ${CERT_FONTS.mono}`;
  g.textAlign = 'left';
  const rnd = seeded(5);
  for (let x = 520; x < W; x += 110) for (let y = 420; y < 900; y += 52) { g.fillStyle = `rgba(200,220,210,${0.04 + rnd() * 0.1})`; g.fillText(String(Math.floor(rnd() * 990)), x + rnd() * 20, y); }
  const fade = g.createLinearGradient(420, 0, 820, 0);
  fade.addColorStop(0, '#050806');
  fade.addColorStop(1, 'rgba(5,8,6,0)');
  g.fillStyle = fade;
  g.fillRect(420, 0, 400, H);
  g.restore();
  // outlined arrows, thin and green
  g.save();
  g.strokeStyle = alpha(green, 0.45);
  g.lineWidth = 2;
  g.beginPath();
  [[700, 620], [900, 420], [900, 520], [1150, 520], [1150, 720], [900, 720], [900, 820]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.stroke();
  g.beginPath();
  g.moveTo(1200, 360); g.lineTo(1320, 560); g.lineTo(1440, 360); g.lineTo(1440, 640); g.lineTo(1320, 760); g.lineTo(1200, 640); g.closePath();
  g.stroke();
  g.restore();
  // the wave: a few glossy ribbons rising to the right
  g.save();
  for (let i = 0; i < 4; i++) {
    const off = i * 34;
    g.beginPath();
    g.moveTo(560, H);
    g.bezierCurveTo(800, 960 - off, 1050, 880 - off, 1200, 900 - off);
    g.bezierCurveTo(1320, 915 - off, 1420, 860 - off, W, 830 - off);
    g.lineTo(W, H);
    g.closePath();
    const k = g.createLinearGradient(0, 820 - off, 0, H);
    k.addColorStop(0, i === 3 ? '#B9FFD9' : alpha(green, 0.85 - i * 0.12));
    k.addColorStop(1, '#0C3A22');
    g.fillStyle = k;
    g.globalAlpha = i === 3 ? 0.9 : 0.75;
    g.fill();
  }
  g.restore();
  // the words
  g.textAlign = 'left';
  const mw = firmMark(g, skin, 0, 0, 36, '', '', true);
  firmMark(g, skin, W - 80 - mw, 90, 36, '#FFFFFF', green);
  g.fillStyle = green;
  g.beginPath(); g.moveTo(W - 120 - mw, 62); g.lineTo(W - 100 - mw, 82); g.lineTo(W - 80 - mw - 0, 62); g.lineTo(W - 92 - mw, 62); g.lineTo(W - 100 - mw, 70); g.lineTo(W - 108 - mw, 62); g.closePath(); g.fill();
  g.fillStyle = '#FFFFFF';
  g.font = `900 124px ${SANS}`;
  g.fillText('CERTIFIED', 90, 220);
  g.fillText(w.pass ? 'FUNDED TRADER' : 'PAYOUT', 90, 345);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.font = `500 30px ${SANS}`;
  g.fillText('This certificate is proudly presented to:', 90, 470);
  g.fillStyle = '#FFFFFF';
  fitFont(g, w.name, 800, 74, 560);
  g.fillText(w.name, 90, 560);
  g.fillStyle = 'rgba(255,255,255,0.3)';
  g.fillRect(90, 585, 560, 2);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.font = `500 30px ${SANS}`;
  g.fillText('On this date:', 90, 640);
  g.font = `500 24px ${SANS}`;
  g.fillText(w.iso, 290, 640);
  g.fillStyle = 'rgba(255,255,255,0.3)';
  g.fillRect(280, 655, 200, 2);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.font = `500 30px ${SANS}`;
  g.fillText(w.pass ? 'With an account size of:' : 'With a payout of:', 90, 760);
  g.fillStyle = '#FFFFFF';
  g.font = `900 76px ${SANS}`;
  g.fillText(`$${w.amount || 0}`, 90, 850);
  g.fillStyle = 'rgba(255,255,255,0.3)';
  g.fillRect(90, 875, 600, 2);
  drawCertSignature(g, 110, 970, '', '#FFFFFF', 'rgba(255,255,255,0.6)');
  parodyFinePrint(g, 'rgba(255,255,255,0.35)', W - 80, 'right');
  g.textAlign = 'left';
}

/** TJMO: charcoal, PASSED / TJMO CHALLENGE in tall capitals, green tiles at the top right, a decorative QR, the name in gold. */
function drawTjmoCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data), green = skin.accent;
  g.fillStyle = '#1F2225';
  g.fillRect(0, 0, W, H);
  const rnd = seeded(13);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.035})`; g.fillRect(rnd() * W, rnd() * H, 2, 2); }
  // green tiles, top right
  g.save();
  g.translate(1260, 120);
  g.rotate(Math.PI / 4);
  for (const [x, y, a] of [[0, 0, 0.32], [-150, 0, 0.18], [0, -150, 0.22], [-150, -150, 0.12], [150, 0, 0.14], [0, 150, 0.1]]) { g.fillStyle = alpha(green, a); g.fillRect(x, y, 140, 140); }
  g.restore();
  g.textAlign = 'left';
  g.fillStyle = '#FFFFFF';
  g.font = `400 170px ${DISPLAY}`;
  g.fillText(w.pass ? 'PASSED' : 'PAID OUT', 120, 270);
  fitFont(g, 'TJMO CHALLENGE', 400, 170, 900, DISPLAY);
  g.fillText(w.pass ? 'TJMO CHALLENGE' : 'TJMO PAYOUT', 120, 430);
  // the mark: an arrow in a diamond, then the wordmark
  g.save();
  g.translate(1010, 255);
  g.rotate(Math.PI / 4);
  g.strokeStyle = '#FFFFFF';
  g.lineWidth = 9;
  g.strokeRect(-26, -26, 52, 52);
  g.restore();
  g.fillStyle = '#FFFFFF';
  g.beginPath(); g.moveTo(1000, 237); g.lineTo(1026, 255); g.lineTo(1000, 273); g.closePath(); g.fill();
  firmMark(g, skin, 1060, 272, 56, '#FFFFFF', green);
  // the QR, on a white tile
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.5)';
  g.shadowBlur = 20;
  roundRect(g, 1070, 450, 260, 260, 22);
  g.fillStyle = '#FFFFFF';
  g.fill();
  g.restore();
  drawDecorQr(g, 1085, 465, 230, data.id || w.name);
  // the name and what was done
  g.textAlign = 'left';
  g.fillStyle = 'rgba(255,255,255,0.88)';
  g.font = `500 36px ${SANS}`;
  g.fillText('Proudly presented to:', 120, 590);
  g.fillStyle = '#FFD23F';
  fitFont(g, w.name, 600, 74, 860);
  g.fillText(w.name, 120, 675);
  g.fillStyle = 'rgba(255,255,255,0.86)';
  g.font = `500 28px ${SANS}`;
  wrapWords(g, `${w.story.lines.join(' ')} ${w.story.body.join(' ')} ${w.story.close}`, 880).slice(0, 4).forEach((line, i) => g.fillText(line, 120, 745 + i * 38));
  g.textAlign = 'center';
  g.fillStyle = '#FFFFFF';
  g.font = `600 32px ${SANS}`;
  g.fillText(w.dmy, 390, 950);
  g.fillStyle = '#B49A55';
  g.fillRect(210, 968, 360, 2);
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.font = `600 20px ${SANS}`;
  g.fillText('Date', 390, 1005);
  drawCertSignature(g, 760, 950, '', '#FFFFFF', 'rgba(255,255,255,0.6)');
  parodyFinePrint(g, 'rgba(255,255,255,0.3)');
  g.textAlign = 'left';
}

/** The amount as the certificate writes it: $10,000.00. */
function centsMoney(amount) {
  return `$${(Number(amount) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** QTrue Funded: bright green with soft arcs at the right, the name and the amount huge and centred, a crystal award
 *  standing in the lower right, a QR on a white tile in the lower left. */
function drawQtrueCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data), cx = 610;
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#22D6A4');
  bg.addColorStop(0.55, '#06B98E');
  bg.addColorStop(1, '#03A17E');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // the arcs: big soft discs at the right, each a little lighter than the green
  g.save();
  for (const [x, y, r, a] of [[1520, 520, 760, 0.07], [1560, 900, 520, 0.08], [1480, 1060, 300, 0.1]]) {
    const k = g.createRadialGradient(x, y, r * 0.6, x, y, r);
    k.addColorStop(0, `rgba(160,255,225,${a})`);
    k.addColorStop(0.98, `rgba(160,255,225,${a * 1.6})`);
    k.addColorStop(1, 'rgba(160,255,225,0)');
    g.fillStyle = k;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  // a faint rosette in the lower left, like a banknote's
  g.save();
  g.strokeStyle = 'rgba(255,255,255,0.07)';
  g.lineWidth = 1;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    g.beginPath(); g.ellipse(150 + Math.cos(a) * 60, 960 + Math.sin(a) * 60, 150, 60, a, 0, Math.PI * 2); g.stroke();
  }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  g.lineWidth = 2;
  g.strokeRect(26, 26, W - 52, H - 52);
  // the words, centred over the left two thirds
  g.save();
  g.shadowColor = 'rgba(0,70,50,0.35)';
  g.shadowBlur = 10;
  g.shadowOffsetY = 3;
  const mw = firmMark(g, skin, 0, 0, 46, '', '', true);
  firmMark(g, skin, cx - mw / 2, 130, 46, '#FFFFFF', '#FFFFFF');
  g.textAlign = 'center';
  g.fillStyle = '#FFFFFF';
  g.font = `700 28px ${SANS}`;
  g.fillText('THIS CERTIFICATE IS TO CERTIFY', cx, 250);
  fitFont(g, w.name.toUpperCase(), 800, 130, 900);
  g.fillText(w.name.toUpperCase(), cx, 385);
  g.font = `700 28px ${SANS}`;
  g.fillText(w.pass ? 'FUNDED ACCOUNT OF' : 'PERFORMANCE FEE OF', cx, 492);
  const amount = centsMoney(data.amount);
  fitFont(g, amount, 800, 156, 900);
  g.fillText(amount, cx, 650);
  g.font = `700 28px ${SANS}`;
  g.fillText(w.pass ? 'EARNED BY PASSING YOUR QTRUE CHALLENGE' : 'AWARDED ON YOUR QTRUE FUNDED ACCOUNT', cx, 762);
  g.restore();
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.fillRect(110, 420, 1000, 2);
  g.fillRect(110, 705, 1000, 2);
  drawCertSignature(g, cx - 150, 905, '', '#FFFFFF', 'rgba(255,255,255,0.7)');
  // the QR on its white tile
  g.fillStyle = '#FFFFFF';
  g.fillRect(70, 820, 170, 170);
  drawDecorQr(g, 80, 830, 150, data.id || w.name);
  const d = new Date(`${data.date}T12:00:00`), dated = isNaN(d) ? '' : `DATED ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  drawHexAward(g, 1250, 400, 330, 520, { mark: 'QTRUE | FUNDED', title: w.pass ? ['OFFICIAL', 'FUNDED', 'TRADER'] : ['OFFICIAL', 'PAID', 'TRADER'], what: w.pass ? 'CHALLENGE PASSED' : 'PERFORMANCE FEE', date: dated });
  parodyFinePrint(g, 'rgba(255,255,255,0.55)', cx);
  g.textAlign = 'left';
}

/** TrueLeveraged: deep green over a field of faint currency signs, thin mint words, the amount in yellow, a mint QR. */
function drawLeveragedCertificate(g, data, skin) {
  const W = CERT_W, H = CERT_H, w = parodyWords(data), mint = skin.accent, yellow = '#FFF01F';
  g.fillStyle = '#04281D';
  g.fillRect(0, 0, W, H);
  // the field: currency signs at the edges, dots where the words sit
  const rnd = seeded(21), signs = ['$', '€', '£', '฿'];
  g.textAlign = 'center';
  for (let x = 50; x < W; x += 92) for (let y = 60; y < H; y += 84) {
    const nx = (x - W / 2) / (W / 2), ny = (y - H / 2) / (H / 2), edge = Math.min(1, Math.hypot(nx, ny));
    const jx = x + (rnd() - 0.5) * 10, jy = y + (rnd() - 0.5) * 8;
    if (rnd() < edge * 0.95) {
      g.fillStyle = `rgba(158,245,195,${0.08 + edge * 0.1})`;
      g.font = `500 ${14 + Math.round(edge * 8)}px ${SANS}`;
      g.fillText(signs[Math.floor(rnd() * 4)], jx, jy);
    } else {
      g.fillStyle = 'rgba(158,245,195,0.12)';
      g.beginPath(); g.arc(jx, jy - 5, 1.6, 0, Math.PI * 2); g.fill();
    }
  }
  // the mark: rising bars on a slant, then the name and the motto
  g.fillStyle = mint;
  for (let i = 0; i < 8; i++) {
    const bx = 80 + i * 9, tall = 30 + i * 6;
    g.fillRect(bx, 130 - tall + (7 - i) * 3, i < 6 ? 2 : 5, tall);
  }
  poly(g, [[80, 128], [150, 152], [150, 160], [80, 136]], mint);
  g.textAlign = 'left';
  firmMark(g, skin, 168, 118, 46, mint, yellow);
  g.font = `400 22px ${SANS}`;
  g.fillStyle = mint;
  g.fillText('Everyone’s a True Trader', 170, 154);
  // the date, top right
  g.textAlign = 'right';
  g.font = `400 46px ${SANS}`;
  g.fillText(w.dmy, W - 90, 125);
  const dw = g.measureText(w.dmy).width;
  g.fillRect(W - 90 - dw, 142, dw, 2);
  g.font = `400 28px ${SANS}`;
  g.fillText('Date:', W - 110 - dw, 122);
  // the words
  g.textAlign = 'center';
  g.font = `400 66px ${SANS}`;
  g.fillText('Certificate', W / 2, 330);
  const title = w.pass ? 'Official Portfolio Manager' : 'Official Payout Earner';
  fitFont(g, title, 400, 108, 1260);
  g.fillText(title, W / 2, 450);
  // the sentence, with the role in yellow
  g.font = `400 31px ${SANS}`;
  const pieces = w.pass
    ? [['We hereby confirm that you have successfully passed the simulation to', mint], null, ['become a ', mint], ['True Portfolio Manager', yellow], [' with an account balance of:', mint]]
    : [['We hereby confirm that your account as a', mint], null, ['True Portfolio Manager', yellow], [' has paid you out:', mint]];
  const lines = [[]];
  pieces.forEach((p) => (p ? lines[lines.length - 1].push(p) : lines.push([])));
  lines.forEach((line, i) => {
    const total = line.reduce((s, [t]) => s + g.measureText(t).width, 0);
    let x = W / 2 - total / 2;
    g.textAlign = 'left';
    line.forEach(([t, c]) => { g.fillStyle = c; g.fillText(t, x, 540 + i * 46); x += g.measureText(t).width; });
  });
  g.textAlign = 'center';
  g.fillStyle = yellow;
  const amount = centsMoney(data.amount);
  fitFont(g, amount, 400, 150, 900);
  g.fillText(amount, W / 2, 755);
  g.fillStyle = mint;
  g.fillRect(W / 2 - 300, 782, 600, 2);
  // the name and the signature, lower left
  g.textAlign = 'left';
  g.font = `400 34px ${SANS}`;
  g.fillText('Proudly presented to:', 90, 870);
  fitFont(g, w.name, 400, 66, 640);
  g.fillText(w.name, 90, 950);
  g.fillRect(90, 968, Math.min(640, g.measureText(w.name).width + 20), 2);
  // the QR, dark on a mint tile
  g.save();
  drawDecorQr(g, W - 290, 790, 200, data.id || w.name);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = mint;
  g.fillRect(W - 290, 790, 200, 200);
  g.restore();
  drawCertSignature(g, 820, 960, '', mint, alpha(mint, 0.7));
  parodyFinePrint(g, alpha(mint, 0.45));
  g.textAlign = 'left';
}

/** The drawn designs by name (skin.design). */
const DRAWN_CERTS = {
  trueify: drawTrueifyCertificate, guardian: drawGuardianCertificate, capital: drawCapitalCertificate, 'capital-verified': drawCapitalVerifiedCertificate,
  elite: drawEliteCertificate, truprop: drawTruPropCertificate, tjmo: drawTjmoCertificate, qtrue: drawQtrueCertificate, leveraged: drawLeveragedCertificate,
};
