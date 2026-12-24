// Draws the sky. Sparks leave trails in one buffer, glow is a blurred copy, the water mirrors both.
const QUAD = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0,1); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int;
in vec2 uv; out vec4 o; uniform float asp,hor,time; uniform vec2 px;
float hash(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
`;
const SPARK_V = `#version 300 es
layout(location=0) in vec3 a; layout(location=1) in vec4 c; uniform float asp,hor,H,big,gain; out vec4 col;
void main(){ float S=H*(1.-hor); float s=a.z*S*2.2; float m=max(s,1.8);
 col=vec4(c.rgb*(c.a*4.*gain)*min(1.,s*s/(m*m)+.15),1.);
 gl_PointSize=min(m,big); gl_Position=vec4(a.x*2./asp,(hor+a.y*(1.-hor))*2.-1.,0,1); }`;
const SPARK_F = `#version 300 es
precision highp float; in vec4 col; out vec4 o;
void main(){ vec2 d=gl_PointCoord*2.-1.; float r=dot(d,d); if(r>1.) discard; float k=exp(-r*6.)*(1.-r)*1.25; o=vec4(col.rgb*k,1.); }`;
const PUFF_V = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in float seed; uniform float asp,hor,H,big; out float d; out float sd;
void main(){ gl_PointSize=min(a.z*2.4*H*(1.-hor),big); d=a.w; sd=seed; gl_Position=vec4(a.x*2./asp,(hor+a.y*(1.-hor))*2.-1.,0,1); }`;
const PUFF_F = HEAD.replace('in vec2 uv;', 'in float d; in float sd;') + `
void main(){ vec2 p=gl_PointCoord*2.-1.; float r=length(p); if(r>1.) discard;
 float n=noise(p*2.2+sd*40.+time*.05)*.65+noise(p*5.+sd*90.)*.35;
 o=vec4(d*.34*smoothstep(1.,.1,r)*smoothstep(.15,.85,n+.25*(1.-r))); }`;
const COPY_F = HEAD + `uniform sampler2D t; uniform float cut; void main(){ o=vec4(max(texture(t,uv).rgb-cut,0.),1); }`;
const BLUR_F = HEAD + `uniform sampler2D t; uniform vec2 dir;
void main(){ vec3 s=texture(t,uv).rgb*.227; vec2 d=dir*px;
 s+=(texture(t,uv+d*1.385).rgb+texture(t,uv-d*1.385).rgb)*.316;
 s+=(texture(t,uv+d*3.231).rgb+texture(t,uv-d*3.231).rgb)*.0703; o=vec4(s,1); }`;
const FINAL_F = HEAD + `
uniform sampler2D scene,near,far,smoke,land; uniform vec3 lit; uniform vec2 litAt; uniform float landW;
vec2 at(vec2 w){ return vec2(w.x/asp+.5, hor+w.y*(1.-hor)); }
vec3 heaven(vec2 w,bool stars){
 float y=clamp(w.y,0.,1.);
 vec3 c=mix(vec3(.052,.112,.225),vec3(.017,.047,.135),smoothstep(0.,.42,y));
 c=mix(c,vec3(.006,.014,.052),smoothstep(.35,1.,y));
 c+=vec3(.05,.03,.012)*exp(-y*13.);
 if(stars){ vec2 g=w*46.; vec2 i=floor(g); float h=hash(i); if(h>.86){ vec2 q=fract(g)-.5-(vec2(hash(i+7.),hash(i+3.))-.5)*.7;
  float b=(h-.86)/.14; c+=vec3(.75,.85,1.)*b*b*.55*exp(-dot(q,q)*260.)*(.75+.25*sin(time*(1.+h*2.)+h*90.))*smoothstep(.1,.4,y); } }
 vec2 d=w-litAt; c+=lit*(.13*exp(-dot(d,d)*5.)+.035*exp(-y*4.));
 return c; }
vec4 shore(vec2 w){ return texture(land,vec2(w.x/landW+.5,w.y/.25))*step(0.,w.y)*step(w.y,.249); }
void main(){
 vec2 w=vec2((uv.x-.5)*asp,(uv.y-hor)/(1.-hor)); vec3 c;
 if(w.y>=0.){
  c=heaven(w,true); vec3 b=texture(far,uv).rgb;
  float s=clamp(texture(smoke,uv).r,0.,1.); vec2 d=w-litAt;
  vec3 sc=vec3(.03,.05,.1)+b*2.4+lit*.3*exp(-dot(d,d)*7.);
  c=mix(c,sc,s*.62);
  vec4 l=shore(w); c=c*(1.-l.a)+l.rgb*(1.+lit*1.9)+lit*.012*l.a;
  c+=texture(scene,uv).rgb*(1.-l.a*.12)*(1.-s*.3)+texture(near,uv).rgb*.7+b*.6;
 } else {
  float d=-w.y; float dep=d+.012;
  float t=time*.55;
  float wv=noise(vec2(w.x*5./dep*.12,2.2/dep*.35+t))-.5;
  float wv2=noise(vec2(w.x*16./dep*.12+t,6./dep*.35-t*1.3))-.5;
  vec2 m=vec2(w.x+(wv*.09+wv2*.05)*smoothstep(0.,.2,d+.02),d*3.1+(wv+wv2)*.10*smoothstep(0.,.12,d));
  m.y=max(m.y,0.002);
  vec3 r=heaven(m,false); vec4 l=shore(m); r=r*(1.-l.a)+l.rgb*(1.+lit*2.);
  vec3 g=vec3(0); for(int i=0;i<5;i++){ vec2 q=at(m+vec2(0,(float(i)-2.)*.022)); if(q.y<1.) g+=texture(near,q).rgb*1.5+texture(scene,q).rgb*.5; }
  r+=g*.2*(1.-l.a*.8)+texture(far,at(m)).rgb*.9;
  float glint=smoothstep(.12,.42,wv2+wv*.5);
  c=r*mix(.8,.42,smoothstep(0.,.3,d))*(.82+.55*glint)+vec3(.0,.004,.012);
 }
 c=1.-exp(-c*1.35); c=pow(c,vec3(.94));
 c+=(hash(uv*917.+fract(time))-.5)/255.; o=vec4(c,1); }`;

// Far shore: three ranges of hills with snow on top and a village with its lights on.
function shoreline(w, h, span) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); const k = h / 0.25; let n = 11;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
  // ridged peaks: folded triangle waves, finer and lower each time
  const tri = (x) => 1 - 2 * Math.abs(x - Math.floor(x) - .5);
  const wave = (x, s, rough) => { let v = 0, a = .62, f = 1.15; for (let i = 0; i < 7; i++) { v += a * tri(x * f + s * (i + 1.3) + .13 * Math.sin(x * f * 2.6 + i)); f *= 2.13; a *= rough; } return v; };
  for (const [base, amp, s, rough, top, low, snow] of [[.035, .115, 2.37, .5, '#1a3363', '#0f2247', .62], [.02, .062, 5.13, .47, '#0f2246', '#0a1836', .8], [.008, .026, 9.41, .42, '#081329', '#050c1b', 9]]) {
    const v = [], u = (px) => (px / w - .5) * span; for (let x = 0; x <= w; x++) v.push(wave(u(x), s, rough));
    const y = (x) => h - (base + amp * v[x]) * k;
    g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x++) g.lineTo(x, y(x)); g.lineTo(w, h); g.closePath();
    const f = g.createLinearGradient(0, h - (base + amp) * k, 0, h); f.addColorStop(0, top); f.addColorStop(1, low); g.fillStyle = f; g.fill();
    if (snow < 2) for (let x = 0; x < w; x++) { // snow lies above a ragged line, brighter on slopes that face right
      const over = v[x] - snow - .1 * wave(u(x) * 9, s + 4, .6); if (over <= 0) continue;
      const slope = (v[Math.min(w, x + 3)] - v[Math.max(0, x - 3)]) * w / span * .004, d = Math.min(over * 1.1, .5) * amp * k;
      const q = g.createLinearGradient(0, y(x), 0, y(x) + d + 1); const c = slope < 0 ? '150,178,224' : '84,116,172'; const o = snow < .7 ? .6 : .32;
      q.addColorStop(0, `rgba(${c},${o})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x, y(x), 1, d + 1);
    }
  }
  const step = .021 * w / span;
  for (let x = rnd() * step; x < w; x += step * (.5 + rnd() * 2.4)) {
    const u = (x / w - .5) * span; if (Math.sin(u * 4.4 + .6) + rnd() * .9 < .1) continue;
    const bw = k * (.007 + rnd() * .009), bh = k * (.006 + rnd() * .007), y = h - k * .001;
    g.fillStyle = '#050c1c'; g.fillRect(x, y - bh, bw, bh);
    g.beginPath(); g.moveTo(x - bw * .15, y - bh); g.lineTo(x + bw / 2, y - bh * 1.7); g.lineTo(x + bw * 1.15, y - bh); g.fill();
    g.fillStyle = rnd() < .75 ? '#ffc46b' : '#ffe2ac';
    const q = Math.max(1, k * .0019);
    for (let i = 0; i < 3; i++) if (rnd() < .6) g.fillRect(x + bw * (.16 + i * .28), y - bh * .62, q, q * 1.3);
  }
  return c;
}

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}

export function makeRenderer(canvas, keep = false) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: keep });
  if (!gl) return flat(canvas);
  let S, W = 0, H = 0, ready = false;
  function setup() {
    const deep = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    S = { deep, big: gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1], landA: 0,
      spark: program(gl, SPARK_V, SPARK_F), puff: program(gl, PUFF_V, PUFF_F), copy: program(gl, QUAD, COPY_F),
      blur: program(gl, QUAD, BLUR_F), final: program(gl, QUAD, FINAL_F),
      vb: gl.createBuffer(), pb: gl.createBuffer(), none: gl.createVertexArray(), va: gl.createVertexArray(), pa: gl.createVertexArray(), land: gl.createTexture() };
    gl.bindVertexArray(S.va); gl.bindBuffer(gl.ARRAY_BUFFER, S.vb); gl.bufferData(gl.ARRAY_BUFFER, 40000 * 16, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 16, 12);
    gl.bindVertexArray(S.pa); gl.bindBuffer(gl.ARRAY_BUFFER, S.pb); gl.bufferData(gl.ARRAY_BUFFER, 80 * 20, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
    gl.bindVertexArray(null); ready = true;
  }
  const target = (w, h) => {
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (S.deep) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return { t, f, w, h };
  };
  const drop = () => { for (const k of ['trail', 'scene', 'n1', 'n2', 'f1', 'f2', 'smoke']) if (S[k]) { gl.deleteTexture(S[k].t); gl.deleteFramebuffer(S[k].f); S[k] = null; } };
  const on = (p, to, v) => {
    gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null);
    const w = to ? to.w : W, h = to ? to.h : H; gl.viewport(0, 0, w, h);
    gl.uniform1f(p.u.asp, v.aspect); gl.uniform1f(p.u.hor, v.horizon); gl.uniform1f(p.u.time, v.time); gl.uniform1f(p.u.H, h); gl.uniform1f(p.u.big, S.big);
  };
  const bind = (p, name, unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u[name], unit); };
  const quad = () => { gl.bindVertexArray(S.none); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const blur = (from, to, x, y, v) => { gl.disable(gl.BLEND); on(S.blur, to, v); bind(S.blur, 't', 0, from.t); gl.uniform2f(S.blur.u.px, 1 / from.w, 1 / from.h); gl.uniform2f(S.blur.u.dir, x, y); quad(); };
  setup();
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ready = false; });
  canvas.addEventListener('webglcontextrestored', () => { setup(); const w = W, h = H; W = 0; api.size(w, h); });
  const api = {
    flat: false,
    size(w, h) {
      if (w === W && h === H || !ready) return;
      W = canvas.width = w; H = canvas.height = h; drop();
      S.trail = target(w, h); S.scene = target(w, h);
      S.n1 = target(w / 4, h / 4); S.n2 = target(w / 4, h / 4); S.f1 = target(w / 14, h / 14); S.f2 = target(w / 14, h / 14); S.smoke = target(w / 6, h / 6);
      S.landA = 0;
    },
    /** v: aspect, horizon, time, steps; verts, n, puffs, pn: bytes from the module; light: 5 floats */
    draw(v, verts, n, puffs, pn, light) {
      if (!ready || !W) return;
      const span = Math.max(v.aspect * 1.02, .3);
      if (Math.abs(S.landA / span - 1) > .12) {
        S.landA = span; const lw = Math.min(2048, Math.round(W * 1.02));
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.land); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shoreline(lw, Math.max(40, Math.round(lw * .25 / span)), span));
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, S.vb); if (n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);
      gl.bindBuffer(gl.ARRAY_BUFFER, S.pb); if (pn) gl.bufferSubData(gl.ARRAY_BUFFER, 0, puffs);
      if (v.steps) {
        // fade what was there, add the new dots
        const k = Math.exp(-v.steps / 60 / .13);
        gl.enable(gl.BLEND); on(S.copy, S.trail, v); gl.blendColor(k, k, k, 1); gl.blendFunc(gl.ZERO, gl.CONSTANT_COLOR); bind(S.copy, 't', 0, S.n1.t); quad();
        gl.blendFunc(gl.ONE, gl.ONE); on(S.spark, S.trail, v); gl.uniform1f(S.spark.u.gain, .2); gl.bindVertexArray(S.va); gl.drawArrays(gl.POINTS, 0, n);
      }
      gl.disable(gl.BLEND); on(S.copy, S.scene, v); gl.uniform1f(S.copy.u.cut, S.deep ? 0 : .02); bind(S.copy, 't', 0, S.trail.t); quad();
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); on(S.spark, S.scene, v); gl.uniform1f(S.spark.u.gain, 1.1); gl.bindVertexArray(S.va); gl.drawArrays(gl.POINTS, 0, n);
      blur(S.scene, S.n2, 3.2, 0, v); blur(S.n2, S.n1, 0, 1, v); blur(S.n1, S.n2, 1.6, 0, v); blur(S.n2, S.n1, 0, 1.6, v);
      blur(S.n1, S.f2, 3.2, 0, v); blur(S.f2, S.f1, 0, 1.2, v); blur(S.f1, S.f2, 1.8, 0, v); blur(S.f2, S.f1, 0, 1.6, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.smoke.f); gl.viewport(0, 0, S.smoke.w, S.smoke.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (pn) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); on(S.puff, S.smoke, v); gl.bindVertexArray(S.pa); gl.drawArrays(gl.POINTS, 0, pn); }
      gl.disable(gl.BLEND); on(S.final, null, v);
      bind(S.final, 'scene', 0, S.scene.t); bind(S.final, 'near', 1, S.n1.t); bind(S.final, 'far', 2, S.f1.t); bind(S.final, 'smoke', 3, S.smoke.t); bind(S.final, 'land', 4, S.land);
      gl.uniform3f(S.final.u.lit, light[0], light[1], light[2]); gl.uniform2f(S.final.u.litAt, light[3], light[4]); gl.uniform1f(S.final.u.landW, S.landA); quad();
    },
  };
  return api;
}

// Without WebGL 2: the same show, plainer.
function flat(canvas) {
  const g = canvas.getContext('2d', { alpha: false }); let W = 0, H = 0, land = null, la = 0;
  return {
    flat: true,
    size(w, h) { if (w !== W || h !== H) { W = canvas.width = w; H = canvas.height = h; la = 0; } },
    draw(v, verts, n) {
      if (!g || !W) return;
      const S = H * (1 - v.horizon), y0 = S; const f = new Float32Array(verts.buffer, verts.byteOffset, n * 4);
      g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(6,16,42,.24)'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < n; i++) {
        const s = Math.max(1.2, Math.min(f[i * 4 + 2] * S, 6)), k = verts[i * 16 + 15] / 255;
        g.fillStyle = `rgba(${verts[i * 16 + 12]},${verts[i * 16 + 13]},${verts[i * 16 + 14]},${Math.min(1, k * 2.6)})`;
        const x = W / 2 + f[i * 4] * S, y = y0 - f[i * 4 + 1] * S; g.fillRect(x, y, s, s);
        if (i & 1) { g.globalAlpha = .25; g.fillRect(x, y0 + f[i * 4 + 1] * S / 3.1, s * 1.6, s * .6); g.globalAlpha = 1; }
      }
      if (la !== v.aspect) { la = v.aspect; land = shoreline(W, Math.round(S * .25), v.aspect); }
      g.globalCompositeOperation = 'source-over'; g.drawImage(land, 0, y0 - land.height);
    },
  };
}
