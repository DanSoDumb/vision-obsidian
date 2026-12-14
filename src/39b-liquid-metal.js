
// Liquid metal (Settings → Style): a slow, flowing metal surface behind every screen of the plugin, drawn by one small
// WebGL shader per open screen. It sits under the same wash of the theme's colour as a background picture, so the
// cards stay frosted and the text readable in light and dark themes. Only screens you can see are drawn; it holds
// still while Obsidian is hidden, with Reduce motion on, on light motion (a phone, a slower computer), or when you
// pick Still, which draws it once as a picture.
// Each preset is the colour of the metal's shadows and of its highlights (0–1 RGB), and how much it shimmers in
// rainbow colours like oil on water.
const METAL_PRESETS = {
  chrome: { dark: [0.06, 0.07, 0.08], light: [0.88, 0.92, 0.97], iri: 0 },
  mercury: { dark: [0.1, 0.11, 0.13], light: [0.96, 0.97, 0.99], iri: 0 },
  gold: { dark: [0.12, 0.07, 0.02], light: [1, 0.84, 0.5], iri: 0 },
  rose: { dark: [0.14, 0.07, 0.07], light: [1, 0.78, 0.74], iri: 0 },
  copper: { dark: [0.12, 0.05, 0.02], light: [0.98, 0.64, 0.42], iri: 0 },
  titanium: { dark: [0.06, 0.08, 0.12], light: [0.7, 0.78, 0.9], iri: 0.15 },
  graphite: { dark: [0.04, 0.04, 0.05], light: [0.55, 0.58, 0.63], iri: 0 },
  obsidian: { dark: [0.01, 0.01, 0.02], light: [0.34, 0.36, 0.42], iri: 0.1 },
  pearl: { dark: [0.42, 0.4, 0.42], light: [1, 0.98, 0.95], iri: 0.3 },
  holo: { dark: [0.1, 0.1, 0.14], light: [0.92, 0.92, 0.98], iri: 1 },
  ocean: { dark: [0.01, 0.06, 0.1], light: [0.55, 0.9, 0.95], iri: 0 },
  aurora: { dark: [0.03, 0.05, 0.1], light: [0.7, 0.95, 0.8], iri: 0.6 },
  racing: { dark: [0.015, 0.045, 0.045], light: [0.6, 0.84, 0.8], iri: 0, sweep: [[0.03, 0.045, 0.038], [0.085, 0.14, 0.11], [0.25, 0.36, 0.29]] }, // the studio of the Capricorn 01 Zagato photo: black-green fading to deep sage, top to bottom
  // (the older line follows)
  racingOld: { dark: [0.015, 0.045, 0.045], light: [0.6, 0.84, 0.8], iri: 0 }, // the deep blue-green of the Zagato's paint, seen on zagato.it
  silver: { dark: [0.3, 0.31, 0.33], light: [0.94, 0.95, 0.96], iri: 0 }, // a soft studio grey
  sage: { dark: [0.52, 0.64, 0.58], light: [0.9, 0.96, 0.92], iri: 0, bright: true, sweep: [[0.88, 0.92, 0.89], [0.75, 0.82, 0.76], [0.64, 0.72, 0.65]] }, // a pale racing-green paint for light themes
  priority: { dark: [0.02, 0.017, 0.012], light: [0.78, 0.64, 0.38], iri: 0, sweep: [[0.022, 0.02, 0.018], [0.055, 0.045, 0.03], [0.17, 0.13, 0.065]] }, // Vision Priority: black card, a champagne light low down
  gunmetal: { dark: [0.03, 0.04, 0.045], light: [0.44, 0.48, 0.53], iri: 0.05 },
};
const METAL_TINT_CHOICES = [['chrome', 'Chrome'], ['mercury', 'Mercury'], ['gold', 'Gold'], ['rose', 'Rose gold'], ['copper', 'Copper'],
  ['titanium', 'Titanium'], ['graphite', 'Graphite'], ['obsidian', 'Obsidian'], ['pearl', 'Pearl'], ['holo', 'Holographic'],
  ['ocean', 'Ocean'], ['aurora', 'Aurora'], ['racing', 'Racing green'], ['silver', 'Silver'], ['sage', 'Sage'], ['gunmetal', 'Gunmetal'], ['accent', 'Accent']];
const METAL_SPEEDS = [[0.5, 'Calm'], [1, 'Normal'], [1.8, 'Lively']];
const METAL_MOTIONS = [['flow', 'Flowing'], ['still', 'Still']];
const METAL_FPS = 60;
const METAL_LENSES = 24; // the most glass panes the shader bends at once (the ones on screen)
const METAL_SCALE = 0.5; // drawn at half the screen's pixels and smoothed up: the metal is soft anyway

/** The colours the metal is drawn in. "accent" is built from the theme's accent (#rrggbb); anything else unknown is
 *  chrome. */
function metalLook(choice, accentHex) {
  if (choice === 'accent') {
    const m = /^#([0-9a-f]{6})$/i.exec(String(accentHex || '').trim());
    if (m) {
      const n = parseInt(m[1], 16), c = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
      return { dark: c.map((v) => Math.round(v * 0.12 * 1000) / 1000), light: c.map((v) => Math.round((v + (1 - v) * 0.3) * 1000) / 1000), iri: 0 };
    }
  }
  return METAL_PRESETS[choice] || METAL_PRESETS.chrome;
}

const METAL_VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}';
// Dark liquid chrome: a smooth height field of domain-warped noise, stretched so it flows in long ribbons, lit as a
// mirror in a dark studio. Flat parts reflect the dark room; only where the surface bends up does it catch the one
// overhead light, as a bright streak that fades off, with a cool rim where it turns away and a small sharp glint. The
// noise eases in and out (quintic), so there are no creases, and a touch of grain keeps the gradients from stepping.
const METAL_FRAG = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;uniform vec2 uWorld;uniform vec2 uOff;uniform float uTime;uniform vec3 uDark;uniform vec3 uLight;uniform float uIri;
uniform vec4 uLens[24];uniform float uLensR[24];uniform int uLensN;uniform float uPx;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.0-15.0)+10.0);
 return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);}
float fbm(vec2 p){return 0.65*noise(p)+0.35*noise(mat2(1.6,1.2,-1.2,1.6)*p+3.7);}
float surface(vec2 p){float t=uTime*0.04;p*=vec2(0.7,1.25);
 vec2 q=vec2(fbm(p*0.8+vec2(0.0,t)),fbm(p*0.8+vec2(5.2,1.3)-t));
 return fbm(p*0.9+1.1*q+vec2(t*0.6,-t*0.35));}
float band(float x,float a,float b,float soft){return smoothstep(a-soft,a+soft,x)*(1.0-smoothstep(b-soft,b+soft,x));}
vec3 metal(vec2 fc){
 float s=min(uWorld.x,uWorld.y);
 vec2 p=(fc-0.5*uWorld)/s*1.4;
 float e=0.004,h=surface(p);
 vec2 g=vec2(surface(p+vec2(e,0.0))-h,surface(p+vec2(0.0,e))-h)/e;
 vec3 n=normalize(vec3(-g*0.85,1.0));
 vec3 r=reflect(vec3(0.0,0.0,-1.0),n);
 float y=r.y+0.25*r.x;
 float env=0.035;
 env+=0.95*smoothstep(0.34,0.62,y)*(1.0-smoothstep(0.7,0.9,y))+0.3*smoothstep(0.7,0.95,y);
 env+=0.22*smoothstep(0.25,0.7,-y)*smoothstep(0.95,0.6,-y);
 float fres=pow(1.0-n.z,2.0);
 env+=fres*0.45;
 vec3 col=mix(uDark,uLight,clamp(env,0.0,1.0));
 vec3 rainbow=0.5+0.5*cos(6.2832*(h*1.3+r.y*0.45+vec3(0.0,0.33,0.67)));
 col=mix(col,col*(0.5+0.8*rainbow),uIri);
 float spec=pow(max(dot(n,normalize(vec3(-0.35,0.5,0.8))),0.0),220.0);
 col+=spec*1.0*uLight;
 return col;}
float sdBox(vec2 q,vec2 c,vec2 b,float r){vec2 d=abs(q-c)-b+r;return length(max(d,0.0))+min(max(d.x,d.y),0.0)-r;}
void main(){
 vec2 fc=gl_FragCoord.xy,w=fc+uOff,off=vec2(0.0);
 float rim=0.0,lift=0.0,cov=0.0;
 for(int i=0;i<24;i++){
  if(i>=uLensN)break;
  vec4 L=uLens[i];vec2 b=0.5*L.zw,c=L.xy+b;float r=min(uLensR[i],min(b.x,b.y));
  float d=sdBox(fc,c,b,r);
  if(d<1.2){
   // a=how much of this pixel the pane covers: the edge is feathered over ~2 canvas pixels, not cut at d=0
   float a=1.0-smoothstep(-0.9,0.9,d);
   float B=min(30.0*uPx,min(b.x,b.y)),k=1.0-clamp(-d/B,0.0,1.0);
   vec2 gr=normalize(vec2(sdBox(fc+vec2(1.0,0.0),c,b,r)-sdBox(fc-vec2(1.0,0.0),c,b,r),sdBox(fc+vec2(0.0,1.0),c,b,r)-sdBox(fc-vec2(0.0,1.0),c,b,r))+1e-5);
   off+=gr*k*k*B*2.4;
   float edge=a*(1.0-smoothstep(0.0,2.2,-d));
   rim+=edge*(0.25+0.75*max(dot(gr,vec2(-0.55,0.83)),0.0))+a*k*k*0.08*max(dot(gr,vec2(0.55,-0.83)),0.0);
   lift+=a*k*k*0.05;
   cov=max(cov,a);
  }
 }
 vec3 col=metal(w+off);
 if(dot(off,off)>0.6){col.r=metal(w+off*1.12).r;col.b=metal(w+off*0.88).b;}
 // blend the bent metal into the plain metal across the feathered edge so the rim is smooth, not a pixel staircase
 if(cov<0.999)col=mix(metal(w),col,cov);
 col=col*(1.0+lift)+lift*0.25*uLight+rim*0.75*uLight;
 col+=(hash(fc+fract(uTime))-0.5)/255.0;
 gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);}`;

/** Sets up the shader on a canvas; null when WebGL is not there (the canvas then shows its CSS gradient). */
function metalRenderer(canvas) {
  const gl = canvas.getContext && canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vert = shader(gl.VERTEX_SHADER, METAL_VERT), frag = shader(gl.FRAGMENT_SHADER, METAL_FRAG);
  if (!vert || !frag) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vert); gl.attachShader(prog, frag); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // one triangle over the screen
  const at = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const u = (name) => gl.getUniformLocation(prog, name);
  const uRes = u('uRes'), uTime = u('uTime'), uDark = u('uDark'), uLight = u('uLight'), uIri = u('uIri');
  const uWorld = u('uWorld'), uOff = u('uOff'), uLens = u('uLens'), uLensR = u('uLensR'), uLensN = u('uLensN'), uPx = u('uPx');
  const rects = new Float32Array(METAL_LENSES * 4), radii = new Float32Array(METAL_LENSES);
  return {
    draw(seconds, look) {
      const w = Math.max(1, Math.round(canvas.clientWidth * METAL_SCALE)), h = Math.max(1, Math.round(canvas.clientHeight * METAL_SCALE));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h); gl.uniform1f(uTime, seconds); gl.uniform1f(uPx, METAL_SCALE);
      // where this canvas sits on the one sheet of metal (Volt Chrome's dock canvas spans the workspace), and the glass on it
      const sheet = metalSheet(canvas, w, h);
      gl.uniform2f(uWorld, sheet.w, sheet.h); gl.uniform2f(uOff, sheet.x, sheet.y);
      const n = metalLenses(canvas, rects, radii);
      gl.uniform1i(uLensN, n);
      if (n) { gl.uniform4fv(uLens, rects); gl.uniform1fv(uLensR, radii); }
      gl.uniform3f(uDark, look.dark[0], look.dark[1], look.dark[2]); gl.uniform3f(uLight, look.light[0], look.light[1], look.light[2]);
      gl.uniform1f(uIri, look.iri);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    free() { const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); },
  };
}

// the glass the shader bends the metal under: the screens' cards and bars; over the docks' sheet the note tab bar,
// the side panels, the ribbon and the panel's search box and picked row. Clear in the middle, bent at the rim
const METAL_SCREEN_GLASS = '.view-header, .tvj-nav, .tvj-tape, .tvj-dashboard > .tvj-tabs, .tvj-glance-card, '
  + '.tvj-dashboard :is(.tvj-card, .tvj-account-card, .tvj-music-card, .tvj-tile):not(.tvj-plain)';
const METAL_DOCK_GLASS = '.mod-root .workspace-tab-header-container, .mod-root .workspace-tab-header.is-active, '
  + '.workspace-split:is(.mod-left-split, .mod-right-split), .workspace-ribbon.mod-left, .tvj-panel-search, .tvj-panel-item.is-active';

/** The sheet this canvas shows a window of, in its drawn pixels with y up: the dock canvas behind the whole workspace
 *  when there is one (Volt Chrome), so the screens' metal and the docks' metal line up as one; else the canvas itself. */
function metalSheet(canvas, w, h) {
  const sheet = canvas.tvjSheet && canvas.tvjSheet();
  if (!sheet || sheet === canvas || !sheet.isConnected) return { w, h, x: 0, y: 0 };
  const a = canvas.getBoundingClientRect(), b = sheet.getBoundingClientRect();
  if (!b.width || !b.height) return { w, h, x: 0, y: 0 };
  return { w: b.width * METAL_SCALE, h: b.height * METAL_SCALE, x: (a.left - b.left) * METAL_SCALE, y: (b.bottom - a.bottom) * METAL_SCALE };
}

/** A lens's box. In the main area a tab group's strip and its open tab's header (back/forward, title) are one slab of
 *  glass, so either one measures as both together: the dock canvas and the screen canvas then bend the same slab. */
function metalLensBox(el) {
  const r = el.getBoundingClientRect();
  const tabs = el.closest && el.closest('.mod-root .workspace-tabs');
  if (!tabs) return r;
  let other = null;
  if (el.matches('.workspace-tab-header-container')) other = tabs.querySelector(':scope > .workspace-tab-container > .workspace-leaf:not([style*="display: none"]) .workspace-leaf-content > .view-header');
  else if (el.matches('.workspace-leaf-content > .view-header')) other = tabs.querySelector(':scope > .workspace-tab-header-container');
  if (!other) return r;
  const o = other.getBoundingClientRect();
  if (!o.width || !o.height) return r;
  const left = Math.min(r.left, o.left), top = Math.min(r.top, o.top), right = Math.max(r.right, o.right), bottom = Math.max(r.bottom, o.bottom);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

/** The glass laid over this canvas (Volt Chrome's cards and bars), as lenses for the shader: rects in drawn pixels with
 *  y up, and their corner radii. The shader bends the metal under each one, most at the rim, as thick clear glass does. */
function metalLenses(canvas, rects, radii) {
  const sel = canvas.tvjGlass && canvas.tvjGlass();
  const host = canvas.parentElement;
  if (!sel || !host) return 0;
  const c = canvas.getBoundingClientRect();
  let n = 0;
  for (const el of host.querySelectorAll(sel)) {
    if (n >= METAL_LENSES) break;
    const r = metalLensBox(el);
    if (r.width < 8 || r.height < 8 || r.bottom < c.top || r.top > c.bottom || r.right < c.left || r.left > c.right) continue;
    if (el.tvjRadius === undefined) el.tvjRadius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    rects[n * 4] = (r.left - c.left) * METAL_SCALE; rects[n * 4 + 1] = (c.bottom - r.bottom) * METAL_SCALE;
    rects[n * 4 + 2] = r.width * METAL_SCALE; rects[n * 4 + 3] = r.height * METAL_SCALE;
    radii[n] = el.tvjRadius * METAL_SCALE;
    n++;
  }
  return n;
}

/** The theme's accent as #rrggbb (whatever colour syntax the theme used), for the Accent preset. */
/** "Paint": no flowing metal, a solid, glossy car-paint colour in the preset's own hues: a soft reflection of the sky near the
 *  top left, a faint sheen band, the shadow side at the bottom right, and fine metallic flake. Drawn by CSS, so it costs nothing. */
function metalPaint(look) {
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')},${a})`;
  if (look.sweep) { // a studio sweep, top to bottom, as in the car's own photograph: smooth, no reflection band
    const [a, b, c] = look.sweep.map((x) => css(x));
    return [`radial-gradient(90% 55% at 50% 100%, ${css(look.sweep[2].map((v) => Math.min(1, v + 0.06)), 0.5)}, transparent 70%)`, `linear-gradient(180deg, ${a} 0%, ${b} 55%, ${c} 100%)`].join(', ');
  }
  const bright = !!look.bright; // a light paint: the body colour sits near the highlight, and the reflection is soft
  const base = mix(look.dark, look.light, bright ? 0.82 : 0.27), deep = mix(look.dark, base, bright ? 0.45 : 0.3), glow = mix(base, look.light, 0.55);
  const flake = 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'160\' height=\'160\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'.9\' numOctaves=\'2\' stitchTiles=\'stitch\'/%3E%3CfeColorMatrix values=\'0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .5 -.17\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\'/%3E%3C/svg%3E")';
  return [
    `radial-gradient(125% 70% at 14% -8%, ${css(glow, 0.8)}, transparent 62%)`,
    `linear-gradient(112deg, transparent 33%, ${css(glow, 0.26)} 46%, ${css(glow, 0.06)} 52%, transparent 60%)`,
    `linear-gradient(158deg, transparent 47%, ${css(deep, bright ? 0.18 : 0.5)} 52%, ${css(deep, bright ? 0.3 : 0.72)} 62%, transparent 67%)`, // a dark reflection sweeping across, like the car's bodywork
    `radial-gradient(100% 80% at 95% 105%, ${css(deep, 0.9)}, transparent 70%)`,
    flake,
    `linear-gradient(165deg, ${css(mix(base, look.light, 0.12))}, ${css(base)} 48%, ${css(deep)})`,
  ].join(', ');
}

function metalAccentHex() {
  try {
    const raw = window.getComputedStyle(document.body).getPropertyValue('--tvj-accent').trim() || window.getComputedStyle(document.body).getPropertyValue('--interactive-accent').trim();
    const c = document.createElement('canvas').getContext('2d');
    c.fillStyle = '#000000'; c.fillStyle = raw;
    return c.fillStyle;
  } catch (e) { return ''; }
}

/** Whether the liquid metal shows: on Graphite, and on Volt only in its Chrome flavour (Archive keeps its flat black).
 *  applyWallpaper (which sets body.tvj-metal and clears the page) and syncMetal (which adds the canvas) both ask this,
 *  so the page never goes clear without the metal behind it. */
/** A theme can bring its own paint (Zagato: racing green, Zagato Light: silver) without the metal being switched on: '' if it has none.
 *  Turning the metal on yourself overrides it. */
function themePaint(settings) {
  const t = typeof THEMES === 'object' ? THEMES[settings.theme] : null;
  return !settings.liquidMetal && t && t.paint ? t.paint : '';
}

function metalOn(settings) {
  const scheme = neoSchemeOf(settings);
  return (!!settings.liquidMetal || !!themePaint(settings)) && scheme !== 'archive' && (scheme !== 'volt' || voltFlavorOf(settings) === 'chrome');
}

/** Puts a metal canvas behind each open screen of the plugin (or takes them out when it is off), and runs or stops the
 *  one animation loop that draws the ones you can see. The metal keeps its own clock, which runs at the chosen speed
 *  and stops while it is still, so changing either never makes it jump. */
function syncMetal(plugin, off) {
  const on = !off && metalOn(plugin.settings);
  const canvases = [];
  const shown = (c) => c.metal && c.offsetParent !== null; // a tab in the background is display: none
  const still = (c) => { if (!plugin.metalFrame && shown(c)) c.metal.draw(plugin.metalClock, plugin.metalLook); };
  const themed = themePaint(plugin.settings);
  plugin.metalLook = metalLook(themed || plugin.settings.metalTint || 'chrome', !themed && plugin.settings.metalTint === 'accent' ? metalAccentHex() : '');
  // a screen opened in the same tab is a new view: the metal of the one it replaced moves over to it, already drawn,
  // instead of a blank new canvas (and a new WebGL context) appearing a moment later, which showed as a grey flash
  const live = new Set();
  plugin.app.workspace.iterateAllLeaves((leaf) => { const h = leaf.view && leaf.view.containerEl; if (h && h.tvjMetal) live.add(h.tvjMetal); });
  if (plugin.metalDock) live.add(plugin.metalDock);
  const finish = themed || plugin.settings.metalFinish === 'paint' ? 'paint' : 'flow';
  const makeCanvas = (cls) => {
    const canvas = document.createElement('canvas');
    canvas.className = cls;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.tvjFinish = finish;
    if (finish === 'paint') canvas.dataset.finish = 'paint';
    if (finish === 'paint') { canvas.style.background = metalPaint(plugin.metalLook); return canvas; } // paint is CSS: no WebGL, nothing to draw
    canvas.metal = metalRenderer(canvas);
    // a still picture is drawn again when its screen changes size or comes to the front
    if (canvas.metal && typeof ResizeObserver === 'function') { canvas.tvjSize = new ResizeObserver(() => still(canvas)); canvas.tvjSize.observe(canvas); }
    return canvas;
  };
  const spare = on ? (plugin.metalCanvases || []).filter((c) => !live.has(c) && c.tvjFinish === finish) : [];
  plugin.app.workspace.iterateAllLeaves((leaf) => {
    const view = leaf.view, host = view && view.containerEl;
    if (!host) return;
    let canvas = host.tvjMetal;
    if (canvas && canvas.tvjFinish !== finish) { if (canvas.metal) canvas.metal.free(); if (canvas.tvjSize) canvas.tvjSize.disconnect(); canvas.remove(); host.tvjMetal = null; canvas = null; } // the finish changed: start over
    const ours = !!(view.contentEl && view.contentEl.classList.contains('tvj-dashboard'));
    if (!on || !ours) {
      if (canvas) {
        if (canvas.metal) canvas.metal.free();
        if (canvas.tvjSize) canvas.tvjSize.disconnect();
        canvas.remove(); host.tvjMetal = null;
      }
      return;
    }
    if (!canvas && spare.length) {
      canvas = spare.pop();
      host.prepend(canvas);
      host.tvjMetal = canvas;
      if (shown(canvas)) canvas.metal.draw(plugin.metalClock, plugin.metalLook);
    }
    if (!canvas) {
      canvas = makeCanvas('tvj-metal');
      host.prepend(canvas);
      host.tvjMetal = canvas;
    }
    if (finish === 'paint') canvas.style.background = metalPaint(plugin.metalLook); // a new preset repaints it
    canvases.push(canvas);
  });
  // Volt Chrome: the side docks are glass too, so one more sheet of metal lies behind the whole workspace (the note tabs stay opaque over it)
  const look = document.body.dataset, ws = plugin.app.workspace.containerEl;
  const docks = on && !!ws && look.tvjLook === 'neo' && look.tvjNeoScheme === 'volt' && look.tvjVoltFlavor === 'chrome';
  if (!docks && plugin.metalDock) { const d = plugin.metalDock; if (d.metal) d.metal.free(); if (d.tvjSize) d.tvjSize.disconnect(); d.remove(); plugin.metalDock = null; }
  if (docks) {
    if (!plugin.metalDock) plugin.metalDock = makeCanvas('tvj-metal tvj-metal-dock');
    if (plugin.metalDock.parentElement !== ws) ws.prepend(plugin.metalDock);
    canvases.push(plugin.metalDock);
  }
  // Volt Chrome: every canvas is a window on the dock's sheet, and bends it under the glass laid over it
  for (const c of canvases) {
    c.tvjSheet = docks ? () => plugin.metalDock : null;
    c.tvjGlass = docks ? () => (c === plugin.metalDock ? METAL_DOCK_GLASS : METAL_SCREEN_GLASS) : null;
  }
  // a still picture follows the glass as the screen scrolls (a moving one is drawn every frame anyway)
  if (docks && !plugin.metalScrollHooked && plugin.registerDomEvent) {
    plugin.metalScrollHooked = true;
    let queued = 0;
    plugin.registerDomEvent(ws, 'scroll', () => {
      if (plugin.metalFrame || queued) return;
      queued = window.requestAnimationFrame(() => { queued = 0; if (!plugin.metalFrame) for (const c of plugin.metalCanvases || []) if (c.tvjGlass && shown(c)) c.metal.draw(plugin.metalClock, plugin.metalLook); });
    }, { capture: true, passive: true });
  }
  for (const c of spare) { if (c.metal) c.metal.free(); if (c.tvjSize) c.tvjSize.disconnect(); c.remove(); }
  plugin.metalCanvases = canvases;
  if (plugin.metalClock === undefined) plugin.metalClock = 20;
  const moving = canvases.some((c) => c.metal) && plugin.settings.metalMotion !== 'still' && document.visibilityState !== 'hidden' && motionLevel() === 'full';
  if (plugin.metalFrame) { window.cancelAnimationFrame(plugin.metalFrame); plugin.metalFrame = 0; }
  if (!moving) { for (const c of canvases) still(c); return; } // a still picture
  const speed = Number(plugin.settings.metalSpeed) || 1;
  let last = 0;
  const frame = (now) => {
    plugin.metalFrame = window.requestAnimationFrame(frame);
    if (now - last < 1000 / METAL_FPS - 3) return; // a 120 Hz screen is drawn at 60
    plugin.metalClock += last ? Math.min(now - last, 100) / 1000 * speed : 0; // a long pause does not make it leap
    last = now;
    for (const c of plugin.metalCanvases) if (shown(c)) c.metal.draw(plugin.metalClock, plugin.metalLook);
  };
  plugin.metalFrame = window.requestAnimationFrame(frame);
}
