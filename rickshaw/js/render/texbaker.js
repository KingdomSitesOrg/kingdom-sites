// Every texture in the game is computed on the GPU at load time from a short
// piece of GLSL: no image files. One `surf` function describes a material's
// colour, height, roughness, metalness and shading; the baker turns it into a
// matching set of tileable maps.

import * as THREE from 'three';

export const NOISE_GLSL = /* glsl */`
uvec3 pcg3(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 rnd3(vec2 c, float s){ return vec3(pcg3(uvec3(ivec3(int(floor(c.x+.5)), int(floor(c.y+.5)), int(s*13.0)+7))))/4294967295.0; }
float rnd(vec2 c, float s){ return rnd3(c,s).x; }
vec2 wrapc(vec2 c, vec2 per){ return mod(c, per); }
// Tileable gradient noise, about 0..1, average 0.5. freq = whole number of cells across the tile.
float tnoise(vec2 uv, vec2 freq, float s){
  vec2 p=uv*freq, i=floor(p), f=p-i, u=f*f*f*(f*(f*6.-15.)+10.);
  vec4 g; for(int k=0;k<4;k++){ vec2 o=vec2(k&1,k>>1); float a=rnd(wrapc(i+o,freq),s)*6.2831853; g[k]=dot(vec2(cos(a),sin(a)),f-o); }
  return clamp(.5+.72*mix(mix(g.x,g.y,u.x),mix(g.z,g.w,u.x),u.y),0.,1.);
}
float tnoise(vec2 uv, float freq, float s){ return tnoise(uv, vec2(freq), s); }
float tfbm(vec2 uv, vec2 freq, int oct, float s){ float a=.5,r=0.,n=0.; for(int i=0;i<8;i++){ if(i>=oct)break; r+=a*tnoise(uv,freq,s+float(i)*3.1); n+=a; a*=.5; freq*=2.; } return r/n; }
float tfbm(vec2 uv, float freq, int oct, float s){ return tfbm(uv, vec2(freq), oct, s); }
float tridge(vec2 uv, float freq, int oct, float s){ float a=.5,r=0.,n=0.; vec2 fr=vec2(freq); for(int i=0;i<8;i++){ if(i>=oct)break; r+=a*(1.-abs(2.*tnoise(uv,fr,s+float(i)*5.3)-1.)); n+=a; a*=.5; fr*=2.; } return r/n; }
// Tileable cells: x = distance to the nearest point, y = to the second, z = random id of the nearest cell.
vec3 tcell(vec2 uv, vec2 freq, float jitter, float s){
  vec2 p=uv*freq, i=floor(p), f=p-i; float a=9.,b=9.,id=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y); vec3 h=rnd3(wrapc(i+o,freq),s); vec2 d=o+.5+(h.xy-.5)*jitter-f; float q=dot(d,d); if(q<a){b=a;a=q;id=h.z;} else if(q<b) b=q; }
  return vec3(sqrt(a),sqrt(b),id);
}
vec3 tcell(vec2 uv, float freq, float jitter, float s){ return tcell(uv, vec2(freq), jitter, s); }
float sat(float x){ return clamp(x,0.,1.); }
float ss(float a,float b,float x){ return smoothstep(a,b,x); }
vec3 srgb(float r,float g,float b){ return pow(vec3(r,g,b)/255.,vec3(2.2)); }
struct Surf { vec3 albedo; float height; float rough; float metal; float ao; float alpha; };
`;

const VERT = /* glsl */`in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;

const frag = (body) => /* glsl */`precision highp float; precision highp int;
in vec2 vUv; out vec4 o; uniform int uPass; uniform float uSeed; uniform float uTexel; uniform float uNormal;
${NOISE_GLSL}
${body}
Surf S(vec2 uv){ Surf s; s.albedo=vec3(.5); s.height=.5; s.rough=.8; s.metal=0.; s.ao=1.; s.alpha=1.; surf(uv,s); return s; }
void main(){
  vec2 uv=vUv;
  if(uPass==0){ Surf s=S(uv); o=vec4(max(s.albedo,0.),s.alpha); }
  else if(uPass==1){ float e=uTexel; float hx=S(uv+vec2(e,0.)).height-S(uv-vec2(e,0.)).height, hy=S(uv+vec2(0.,e)).height-S(uv-vec2(0.,e)).height;
    vec3 n=normalize(vec3(-hx*uNormal,-hy*uNormal,2.*e*32.)); o=vec4(n*.5+.5,1.); }
  else if(uPass==2){ Surf s=S(uv); o=vec4(s.ao,s.rough,s.metal,s.height); }
  else if(uPass==3){ Surf s=S(uv); o=vec4(sqrt(clamp(s.albedo,0.,1.)),s.height); }
  else { float e=uTexel; Surf s=S(uv); float hx=S(uv+vec2(e,0.)).height-S(uv-vec2(e,0.)).height, hy=S(uv+vec2(0.,e)).height-S(uv-vec2(0.,e)).height;
    vec3 n=normalize(vec3(-hx*uNormal,-hy*uNormal,2.*e*32.)); o=vec4(n.xy*.5+.5,s.rough,s.ao); }
}`;

export class TexBaker {
  constructor(renderer, q) {
    this.renderer = renderer;
    this.q = q;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.mesh = new THREE.Mesh(g);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
    this.bytes = 0;
  }

  _size(size) { return Math.max(64, Math.round(size * this.q.texScale)); }

  _material(body, seed) {
    return new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: frag(body), depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { uPass: { value: 0 }, uSeed: { value: seed }, uTexel: { value: 0 }, uNormal: { value: 1 } },
    });
  }

  _draw(material, target, layer = 0) {
    const r = this.renderer, prev = r.getRenderTarget(), auto = r.autoClear;
    this.mesh.material = material;
    r.autoClear = false;
    r.setRenderTarget(target, layer);
    r.render(this.scene, this.cam);
    r.setRenderTarget(prev);
    r.autoClear = auto;
  }

  _target(w, h, srgb, clampEdges) {
    const wrap = clampEdges ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    const rt = new THREE.WebGLRenderTarget(w, h, {
      depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace,
      generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: wrap, wrapT: wrap, anisotropy: this.q.aniso,
    });
    this.bytes += w * h * 5.33;
    return rt;
  }

  /**
   * Bakes a tileable material. `surf` is GLSL defining
   *   void surf(vec2 uv, inout Surf s)
   * uv runs 0..1 over one tile. Returns { map, normalMap, ormMap } ready to
   * spread into MeshStandardMaterial via `baker.props(set)`.
   * `tile` is the size of one tile in metres (mesh UVs are in metres).
   */
  bake({ size = 512, surf, normal = 1, seed = 1, tile = 1, tileY = tile, alpha = false, clamp = false }) {
    const n = this._size(size), m = this._material(surf, seed);
    m.uniforms.uTexel.value = 1 / n;
    m.uniforms.uNormal.value = normal;
    const out = {};
    for (const [key, pass, srgb] of [['map', 0, true], ['normalMap', 1, false], ['ormMap', 2, false]]) {
      const rt = this._target(n, n, srgb, clamp);
      m.uniforms.uPass.value = pass;
      this._draw(m, rt);
      out[key] = rt.texture;
      rt.texture.repeat.set(1 / tile, 1 / tileY);
    }
    m.dispose();
    out.alpha = alpha;
    return out;
  }

  /** Material properties for a baked set. */
  props(set, extra = {}) {
    return { map: set.map, normalMap: set.normalMap, roughnessMap: set.ormMap, metalnessMap: set.ormMap, aoMap: set.ormMap, roughness: 1, metalness: 1, ...extra };
  }

  /**
   * Bakes one texture from GLSL defining `vec4 pixel(vec2 uv)` in linear colour.
   * For masks, decals, leaf cards and one-off images.
   */
  image({ width = 512, height = width, pixel, srgb = true, seed = 1, clamp = true, exact = false }) {
    const w = exact ? width : this._size(width), h = exact ? height : this._size(height);
    const m = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      fragmentShader: `precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform float uSeed;\n${NOISE_GLSL}\n${pixel}\nvoid main(){ o=pixel(vUv); }`,
      uniforms: { uSeed: { value: seed } },
    });
    const rt = this._target(w, h, srgb, clamp);
    this._draw(m, rt);
    m.dispose();
    return rt.texture;
  }

  /**
   * Bakes several surfaces into two texture arrays (for the terrain splatting).
   * albedo: rgb = sqrt(colour), a = height. detail: rg = normal, b = rough, a = ao.
   */
  bakeArray({ size = 1024, layers }) {
    const n = this._size(size);
    const make = () => {
      const rt = new THREE.WebGLArrayRenderTarget(n, n, layers.length, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat });
      Object.assign(rt.texture, { generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: this.q.aniso });
      this.bytes += n * n * 5.33 * layers.length;
      return rt;
    };
    const A = make(), D = make();
    layers.forEach((l, i) => {
      const m = this._material(l.surf, l.seed ?? i + 1);
      m.uniforms.uTexel.value = 1 / n;
      m.uniforms.uNormal.value = l.normal ?? 1;
      if (i === layers.length - 1) A.texture.generateMipmaps = D.texture.generateMipmaps = true;
      m.uniforms.uPass.value = 3; this._draw(m, A, i);
      m.uniforms.uPass.value = 4; this._draw(m, D, i);
      m.dispose();
    });
    return { albedo: A.texture, detail: D.texture };
  }
}

/** A canvas-drawn texture (signs, painted panels, posters). */
export function canvasTexture(width, height, draw, { srgb = true, aniso = 8, repeat = false } = {}) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  draw(c.getContext('2d'), width, height);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
