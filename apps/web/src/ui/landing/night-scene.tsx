'use client';
import { useEffect, useRef } from 'react';

/**
 * One cloud of points with two shapes: the moon over the channel at night, and a landscape cut
 * from a retention curve, with the cliff where viewers leave. Scrolling turns one into the other.
 * Plain WebGL, so the page needs no 3D library.
 */
const VERTEX = `
attribute vec3 moon; attribute vec3 land; attribute float seed;
uniform float time, morph, aspect, scale, fade; uniform vec2 pointer;
varying float light; varying float warm;
float hash(vec3 p){ p=fract(p*0.3183+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float curve(float x){ return 0.95 - 0.16*(x+2.6)/5.2 - 0.42*smoothstep(-0.10,0.16,x) - 0.16*smoothstep(-2.6,-1.9,x); }
void main(){
  float a = time*0.06; mat3 spin = mat3(cos(a),0.0,-sin(a), 0.0,1.0,0.0, sin(a),0.0,cos(a));
  float crater = noise(moon*2.6)*0.65 + noise(moon*6.3)*0.35;
  vec3 n = spin*moon; vec3 m = n*(1.0 + 0.075*(crater-0.5));
  vec3 sun = normalize(vec3(-0.75+pointer.x*0.9, 0.55+pointer.y*0.7, 0.55));
  float day = max(dot(n,sun),0.0);
  float sweep = fract(time*0.055)*3.4-1.7;
  float band = exp(-pow((n.y*0.86+n.x*0.5-sweep)*7.0,2.0));
  float moonLight = 0.10 + 0.95*pow(day,1.5)*(0.35+0.9*crater) + band*0.75;
  float moonWarm = band*(0.45+0.55*crater);

  float y = curve(land.x); float ridge = exp(-land.z*land.z*1.1);
  float swell = 0.05*sin(land.x*3.0+time*0.5+land.z*2.0)+0.035*sin(land.z*5.0-time*0.4);
  vec3 l = vec3(land.x*1.25, (y*ridge*1.75)-0.95+swell, land.z*1.35);
  float cliff = exp(-pow((land.x-0.03)*5.5,2.0))*ridge;
  float run = exp(-pow((land.x-(fract(time*0.09)*6.0-3.0))*2.6,2.0));
  float landLight = 0.13+0.55*ridge*y+cliff*0.95+run*0.4*ridge; float landWarm = clamp(cliff*1.25,0.0,1.0);

  float k = smoothstep(0.0,1.0,clamp(morph*1.5-seed*0.5,0.0,1.0));
  vec3 side = aspect>1.15 ? vec3(0.78,0.10,0.0) : vec3(0.12,0.42,0.0);
  vec3 p = mix(m*(aspect>1.15?1.12:0.86)+side, l, k);
  p += (vec3(hash(moon*91.0),hash(moon.yzx*77.0),hash(moon.zxy*53.0))-0.5)*sin(k*3.14159)*1.1;
  float tilt = mix(0.0,0.36,k)+pointer.y*0.05, turn = pointer.x*0.10*k;
  p = vec3(p.x*cos(turn)-p.z*sin(turn), p.y, p.x*sin(turn)+p.z*cos(turn));
  p = vec3(p.x, p.y*cos(tilt)-p.z*sin(tilt), p.y*sin(tilt)+p.z*cos(tilt));
  float depth = 4.3-p.z; float zoom = aspect>1.15 ? 2.35 : mix(2.2,1.55,k);
  gl_Position = vec4(p.x*zoom/aspect, p.y*zoom, 0.0, depth);
  float back = mix(smoothstep(-0.35,0.15,n.z),1.0,k);
  light = mix(moonLight,landLight,k)*back*fade; warm = mix(moonWarm,landWarm,k);
  gl_PointSize = scale*(1.1+1.7*min(light,1.2)+seed*0.6)*4.3/depth;
}`;
const FRAGMENT = `
precision mediump float; varying float light; varying float warm;
void main(){ float d=length(gl_PointCoord-0.5); float dot_=smoothstep(0.5,0.18,d);
  vec3 cold=mix(vec3(0.30,0.42,0.80),vec3(0.88,0.93,1.0),clamp(light,0.0,1.0));
  gl_FragColor=vec4(mix(cold,vec3(1.0,0.79,0.42),clamp(warm,0.0,1.0))*light*dot_,1.0); }`;

function build(count: number) {
  const moon = new Float32Array(count * 3), land = new Float32Array(count * 3), seed = new Float32Array(count);
  const cols = Math.round(Math.sqrt(count * 1.9)), rows = Math.ceil(count / cols);
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    moon.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    // A step that shares no factor with the count mixes the order, so points cross the whole scene.
    const j = (i * 7919) % count;
    land.set([((j % cols) / (cols - 1) - 0.5) * 5.6, 0, (Math.floor(j / cols) / (rows - 1) - 0.5) * 3.2], i * 3);
    seed[i] = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
  }
  return { moon, land, seed };
}

export function NightScene({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const stage = box.current!, c = canvas.current!;
    const gl = c.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) { stage.dataset.flat = 'true'; return; }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = innerWidth < 800;
    const count = small ? 13001 : 30011;
    let uniforms: Record<string, WebGLUniformLocation | null> = {};
    const setup = () => {
      const program = gl.createProgram()!;
      for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s); }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { stage.dataset.flat = 'true'; return false; }
      gl.useProgram(program);
      const data = build(count);
      for (const [name, size] of [['moon', 3], ['land', 3], ['seed', 1]] as const) { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data[name], gl.STATIC_DRAW); const at = gl.getAttribLocation(program, name); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0); }
      uniforms = Object.fromEntries(['time', 'morph', 'aspect', 'scale', 'fade', 'pointer'].map((n) => [n, gl.getUniformLocation(program, n)]));
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.clearColor(0.0196, 0.0235, 0.0431, 1);
      return true;
    };
    if (!setup()) return;
    let frame = 0, on = true, morph = -1, want = 0, aim = [0, 0], at = [0, 0], dpr = 1;
    const born = performance.now();
    const progress = () => { const r = stage.getBoundingClientRect(); want = Math.max(0, Math.min(1, (-r.top / Math.max(1, r.height - innerHeight) - 0.12) / 0.5)); if (morph < 0) morph = want; if (still) { morph = want; draw(born + 9000); } };
    const size = () => { dpr = Math.min(small ? 1.75 : 2, devicePixelRatio || 1); c.width = Math.round(c.clientWidth * dpr); c.height = Math.round(c.clientHeight * dpr); gl.viewport(0, 0, c.width, c.height); progress(); };
    function draw(now: number) {
      const t = (now - born) / 1000;
      gl!.clear(gl!.COLOR_BUFFER_BIT);
      gl!.uniform1f(uniforms.time!, t + 6); gl!.uniform1f(uniforms.morph!, morph); gl!.uniform1f(uniforms.aspect!, c.width / c.height);
      gl!.uniform1f(uniforms.scale!, dpr * Math.min(1.25, Math.max(0.8, c.clientHeight / 820))); gl!.uniform1f(uniforms.fade!, Math.min(1, t / 1.6)); gl!.uniform2f(uniforms.pointer!, at[0]!, at[1]!);
      gl!.drawArrays(gl!.POINTS, 0, count);
    }
    const loop = (now: number) => { morph += (want - morph) * 0.09; at = at.map((v, i) => v + (aim[i]! - v) * 0.05); draw(now); if (on) frame = requestAnimationFrame(loop); };
    const move = (e: PointerEvent) => { if (e.pointerType === 'mouse') aim = [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2]; };
    const wake = () => { if (on && !still) { cancelAnimationFrame(frame); frame = requestAnimationFrame(loop); } };
    const seen = new IntersectionObserver(([e]) => { on = Boolean(e?.isIntersecting); wake(); });
    const lost = (e: Event) => { e.preventDefault(); on = false; cancelAnimationFrame(frame); };
    const back = () => { on = setup(); size(); wake(); };
    const sizes = new ResizeObserver(size);
    size(); sizes.observe(c); seen.observe(stage); addEventListener('scroll', progress, { passive: true }); addEventListener('pointermove', move, { passive: true }); c.addEventListener('webglcontextlost', lost); c.addEventListener('webglcontextrestored', back);
    return () => { on = false; cancelAnimationFrame(frame); sizes.disconnect(); seen.disconnect(); removeEventListener('scroll', progress); removeEventListener('pointermove', move); c.removeEventListener('webglcontextlost', lost); c.removeEventListener('webglcontextrestored', back); };
  }, []);
  return <div className="night" ref={box}><canvas ref={canvas} aria-hidden="true" />{children}</div>;
}
