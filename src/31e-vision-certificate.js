// ---------- Vision's certificate: one quiet design for every payout and passed evaluation ----------
// Drawn in the journal's own voice: near-black, one huge thin figure, mono micro-labels, hairlines. No pictures, no firm artwork.

const VISION_CERT = { bg: '#0b0b0c', ink: '#f3f3f3', soft: 'rgba(243,243,243,0.62)', faint: 'rgba(243,243,243,0.4)', line: 'rgba(243,243,243,0.14)' };

/** Draws the certificate on a context already scaled to W × H. data: { kind, name, account, firm, amount, date, id }. */
function drawVisionCertificate(g, data, W, H) {
  const c = VISION_CERT, pad = Math.round(W * 0.07);
  const sans = (weight, size) => `${weight} ${size}px 'TJ Inter', system-ui, sans-serif`;
  const mono = (size) => `400 ${size}px 'TJ Geist Mono', ui-monospace, monospace`;
  const text = (str, x, y, font, colour, opts = {}) => {
    g.font = font;
    g.fillStyle = colour;
    g.textAlign = opts.align || 'left';
    g.textBaseline = 'alphabetic';
    if ('letterSpacing' in g) g.letterSpacing = `${opts.spacing || 0}px`;
    if ('fontKerning' in g) g.fontKerning = 'none';
    g.fillText(str, x, y);
    if ('letterSpacing' in g) g.letterSpacing = '0px';
  };
  const rule = (y) => { g.fillStyle = c.line; g.fillRect(pad, y, W - pad * 2, 1); };
  g.clearRect(0, 0, W, H);
  g.fillStyle = c.bg;
  g.fillRect(0, 0, W, H);
  // one soft light from the upper right, as on the dashboard
  const glow = g.createRadialGradient(W * 0.82, H * 0.08, 0, W * 0.82, H * 0.08, W * 0.7);
  glow.addColorStop(0, 'rgba(255,255,255,0.09)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);

  const small = Math.round(W * 0.0125), passed = data.kind === 'pass';
  // the head: the mark and name on the left, what this is on the right
  g.fillStyle = c.ink;
  g.beginPath(); g.arc(pad + small * 0.7, pad - small * 0.2, small * 0.7, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(pad + small * 1.6, pad - small * 0.95, small * 0.32, 0, Math.PI * 2); g.fill();
  text('VISION', pad + small * 3, pad + small * 0.15, mono(small), c.ink, { spacing: small * 0.28 });
  text(passed ? 'EVALUATION PASSED' : 'PAYOUT CERTIFICATE', W - pad, pad + small * 0.15, mono(small), c.soft, { align: 'right', spacing: small * 0.2 });

  // the figure
  const amount = money(Number(data.amount) || 0);
  let size = Math.round(H * 0.27);
  g.font = sans(200, size);
  const wide = g.measureText(amount).width;
  if (wide > W - pad * 2) size = Math.floor((size * (W - pad * 2)) / wide);
  const mid = Math.round(H * 0.55);
  text(passed ? 'ACCOUNT SIZE' : 'RECEIVED', pad, mid - size * 0.95, mono(small), c.faint, { spacing: small * 0.2 });
  text(amount, pad - size * 0.04, mid, sans(200, size), c.ink);

  // who it is for
  text('Awarded to', pad, mid + H * 0.1, sans(400, small * 1.35), c.soft);
  text(String(data.name || 'Trader').slice(0, 40), pad, mid + H * 0.172, sans(300, Math.round(H * 0.06)), c.ink);

  // the facts, on a hairline grid
  const top = H - pad - H * 0.085;
  rule(top);
  const facts = [['ACCOUNT', data.account], ['FIRM', data.firm], ['DATE', data.date], ['NO.', String(data.id || '').slice(-8).toUpperCase()]].filter(([, v]) => v);
  const step = (W - pad * 2) / Math.max(1, facts.length);
  facts.forEach(([label, value], i) => {
    const x = pad + step * i;
    text(label, x, top + H * 0.045, mono(Math.round(small * 0.85)), c.faint, { spacing: small * 0.18 });
    let v = String(value);
    g.font = sans(500, small * 1.3);
    while (v.length > 4 && g.measureText(v).width > step - 24) v = `${v.slice(0, -2)}…`;
    text(v, x, top + H * 0.09, sans(500, small * 1.3), c.ink);
  });
}
