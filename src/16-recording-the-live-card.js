// ---------- recording the live card: a short video, or a GIF ----------

/** Records `seconds` of a canvas that is already being redrawn each frame, preferring a format the device can
 *  mux as MP4 and falling back to WebM when it cannot. Uses an even-sized mirror canvas when needed (H.264 rejects
 *  odd widths/heights like 1200×675) and keeps frames pumping for the full duration so held frames never stall. */
async function recordCanvasVideo(canvas, seconds, fps = 30) {
  if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') throw new Error('this device cannot record a canvas');
  const odd = (canvas.width & 1) || (canvas.height & 1);
  let target = canvas, mirror = null;
  if (odd) {
    mirror = document.createElement('canvas');
    mirror.width = Math.max(2, canvas.width & ~1);
    mirror.height = Math.max(2, canvas.height & ~1);
    mirror.getContext('2d').drawImage(canvas, 0, 0, mirror.width, mirror.height);
    target = mirror;
  }
  const stream = target.captureStream(fps);
  const candidates = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const mimeType = candidates.find((t) => MediaRecorder.isTypeSupported(t));
  if (!mimeType) { for (const track of stream.getTracks()) track.stop(); throw new Error('this device cannot encode a video'); }
  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise((resolve) => { rec.onstop = resolve; });
  const track = stream.getVideoTracks()[0];
  const mctx = mirror ? mirror.getContext('2d') : null;
  const pump = setInterval(() => {
    if (mctx) mctx.drawImage(canvas, 0, 0, mirror.width, mirror.height);
    if (track && typeof track.requestFrame === 'function') track.requestFrame();
  }, Math.max(16, Math.round(1000 / fps)));
  rec.start();
  try {
    await new Promise((r) => setTimeout(r, seconds * 1000));
    rec.stop();
    await stopped;
  } finally {
    clearInterval(pump);
    for (const t of stream.getTracks()) t.stop();
  }
  return { blob: new Blob(chunks, { type: mimeType }), ext: mimeType.includes('mp4') ? 'mp4' : 'webm' };
}

