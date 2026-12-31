import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

const V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }'
const LEE = 'uniform sampler2D prof; uniform vec2 plano; float z(vec2 u){ float d=texture2D(prof,u).r; return plano.x*plano.y/(plano.y-d*(plano.y-plano.x)); }'
/** Oclusión ambiental a media resolución, con la normal reconstruida desde la profundidad. */
const AO = `${LEE} uniform vec2 tan2; uniform vec2 px; varying vec2 vUv;
vec3 pos(vec2 u){ float d=z(u); return vec3((u*2.-1.)*tan2*d,-d); }
void main(){ vec3 p=pos(vUv); if(-p.z>90.){ gl_FragColor=vec4(1.); return; }
  vec3 dx=pos(vUv+vec2(px.x,0.))-p, dx2=p-pos(vUv-vec2(px.x,0.)), dy=pos(vUv+vec2(0.,px.y))-p, dy2=p-pos(vUv-vec2(0.,px.y));
  vec3 n=normalize(cross(abs(dx.z)<abs(dx2.z)?dx:dx2,abs(dy.z)<abs(dy2.z)?dy:dy2));
  float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, o=0.;
  for(int i=0;i<14;i++){ float f=(float(i)+.5)/14., g=a+float(i)*2.39996, r=mix(.08,1.05,f*f); vec2 u=vUv+vec2(cos(g),sin(g))*r/(tan2*2.*-p.z); vec3 v=pos(u)-p; float l=length(v)+1e-4; o+=max(0.,dot(n,v/l)-.09)*(1.-smoothstep(.7,1.5,l)); }
  gl_FragColor=vec4(clamp(1.-o/14.*2.7,0.,1.),0.,0.,1.); }`
const BORRA = `${LEE} uniform sampler2D mapa; uniform vec2 dir; varying vec2 vUv; void main(){ float c=z(vUv), s=0., w=0.; for(int i=-3;i<=3;i++){ vec2 u=vUv+dir*float(i); float k=exp(-float(i*i)*.16)*step(abs(z(u)-c),.35); s+=texture2D(mapa,u).r*k; w+=k; } gl_FragColor=vec4(s/max(w,.001),0.,0.,1.); }`
/**
 * Aire con luz dentro. Cada rayo de cámara se recorre en pasos y en cada uno se pregunta al mapa de sombras si le da el sol:
 * los haces se cortan donde hay un muro. Los ventanales reparten la luz en columnas y los braseros tiñen el polvo cercano.
 */
const VOL = `${LEE} uniform sampler2D ruido; uniform sampler2DShadow sombra; uniform mat4 mSombra; uniform mat4 mundo; uniform vec2 tan2; uniform vec3 rumbo; uniform vec3 colSol; uniform vec3 colFuego; uniform vec3 fuego[4]; uniform float t; uniform float conSombra; varying vec2 vUv;
void main(){ vec3 v=vec3((vUv*2.-1.)*tan2,-1.); float d=min(z(vUv),84.); vec3 ro=mundo[3].xyz, rd=(mundo*vec4(v,0.)).xyz; float k=length(rd); rd/=k; float fin=d*k, ini=0.;
  if(rd.y<-.001) ini=max(0.,(13.-ro.y)/rd.y); fin=min(fin,ini+58.); if(fin<=ini){ gl_FragColor=vec4(0.); return; }
  float paso=(fin-ini)/float(PASOS), j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+t*.618); vec3 s=vec3(0.); float mu=dot(rd,rumbo), fase=.32+.9*pow(max(0.,mu*.5+.5),5.);
  vec3 lx=normalize(cross(vec3(0.,1.,0.),rumbo));
  for(int i=0;i<PASOS;i++){ vec3 p=ro+rd*(ini+(float(i)+j)*paso); float n=texture2D(ruido,p.xz*.034+vec2(t*.006,p.y*.05-t*.008)).r; float den=exp(-max(p.y+.4,0.)*.17)*(.25+n*1.25);
    vec4 q=mSombra*vec4(p,1.); q.xyz/=q.w; float da=1.; if(conSombra>.5&&all(greaterThan(q.xyz,vec3(0.)))&&all(lessThan(q.xyz,vec3(1.)))) da=texture(sombra,vec3(q.xy,q.z-.0015));
    float u=dot(p,lx), g=smoothstep(.16,.34,abs(fract(u/8.4+.31)-.5)); s+=colSol*den*da*fase*(.18+g*.95);
    for(int b=0;b<4;b++){ vec3 o=p-fuego[b]; s+=colFuego*den*(1.1/(1.+dot(o,o)*.55)); } }
  gl_FragColor=vec4(s*paso*.0098,1.); }`
const SUAVIZA = `${LEE} uniform sampler2D mapa; uniform vec2 dir; varying vec2 vUv; void main(){ float c=z(vUv); vec3 s=vec3(0.); float w=0.; for(int i=-4;i<=4;i++){ vec2 u=vUv+dir*float(i); float k=exp(-float(i*i)*.11)*(1./(1.+abs(z(u)-c)*1.4)); s+=texture2D(mapa,u).rgb*k; w+=k; } gl_FragColor=vec4(s/w,1.); }`
/** Lo que necesita el aire para saber de dónde viene la luz. */
export interface LuzDelAire { pasos: number; sol: T.DirectionalLight; ruido: T.Texture; fuegos: T.Vector3[] }
/** Revelado final: oclusión, profundidad de campo, viñeta, etalonaje frío-cálido, grano y tono. */
const FIN = `${LEE} uniform sampler2D mapa; uniform sampler2D ao; uniform float conAo; uniform float campo; uniform float foco; uniform vec2 px; uniform float t; uniform float aspecto; uniform sampler2D aire; uniform float conAire; uniform float lente; varying vec2 vUv;
float coc(float d){ return clamp((abs(d-foco)-foco*.24)/(foco*.62),0.,1.)*campo; }
void main(){ vec3 c=texture2D(mapa,vUv).rgb; vec2 q0=vUv-.5;
  if(lente>.5){ vec2 ca=q0*dot(q0,q0)*px*3.2; c.r=texture2D(mapa,vUv+ca).r; c.b=texture2D(mapa,vUv-ca).b; vec3 m=(texture2D(mapa,vUv+vec2(px.x,0.)).rgb+texture2D(mapa,vUv-vec2(px.x,0.)).rgb+texture2D(mapa,vUv+vec2(0.,px.y)).rgb+texture2D(mapa,vUv-vec2(0.,px.y)).rgb)*.25; vec3 e=clamp(c-m,-.12,.12); c=max(vec3(0.),c+e*.42); }
  float o=conAo>.5?texture2D(ao,vUv).r:1.; c*=mix(vec3(.2,.16,.14),vec3(1.),o);
  if(campo>0.){ float r=coc(z(vUv)); if(r>.02){ vec3 s=c; float w=1.; for(int i=0;i<18;i++){ float f=sqrt((float(i)+.5)/18.), g=float(i)*2.39996; vec2 u=vUv+vec2(cos(g),sin(g))*f*r*7.*px; float k=step(.02,coc(z(u))); s+=min(texture2D(mapa,u).rgb,vec3(4.))*k; w+=k; } c=mix(c,s/w,min(1.,r*3.)); } }
  if(conAire>.5) c+=texture2D(aire,vUv).rgb;
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.09); c=mix(c*vec3(.86,.97,1.14),c*vec3(1.03,1.,.965),smoothstep(.02,.55,l));
  vec2 q=(vUv-.5)*vec2(min(aspecto,1.5),1.); c*=1.-smoothstep(.36,.98,length(q))*.52;
  c+=(fract(sin(dot(gl_FragCoord.xy+fract(t)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.012*(.3+l);
  gl_FragColor=vec4(max(c,0.),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const mat = (f: string, u: Record<string, T.IUniform>, tono = false) => new T.ShaderMaterial({ vertexShader: V, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: tono })

/**
 * Postprocesado propio en pocas pasadas: la escena se dibuja en alto rango con suavizado de bordes,
 * y luego se aplican oclusión, resplandor y revelado. Todo se puede apagar sin tocar la escena.
 */
export class Revelado {
  private esc: T.WebGLRenderTarget; private a: T.WebGLRenderTarget | null = null; private b: T.WebGLRenderTarget | null = null
  private brillo: UnrealBloomPass
  private q = new FullScreenQuad()
  private plano = { value: new T.Vector2() }; private tan2 = { value: new T.Vector2() }; private prof: T.IUniform = { value: null }
  private v1: T.WebGLRenderTarget | null = null; private v2: T.WebGLRenderTarget | null = null; private mVol: T.ShaderMaterial | null = null; private mSua: T.ShaderMaterial | null = null
  /** Cuánta luz se ve en el aire: 0 lo apaga */
  aire = 1
  private mAo: T.ShaderMaterial | null = null; private mBorra: T.ShaderMaterial | null = null; private mFin: T.ShaderMaterial
  /** Distancia a la que se enfoca, y cuánto se desenfoca el resto (0 lo apaga) */
  foco = 40; campo = 0
  constructor(private r: T.WebGLRenderer, private w: number, private h: number, oclusion: boolean, private luz: LuzDelAire | null = null, lente = false) {
    this.esc = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 4 })
    this.esc.depthTexture = new T.DepthTexture(w, h)
    this.prof.value = this.esc.depthTexture
    this.brillo = new UnrealBloomPass(new T.Vector2(w / 2, h / 2), 0.34, 0.62, 1.05)
    if (oclusion) {
      const w2 = Math.ceil(w / 2), h2 = Math.ceil(h / 2), op = { type: T.UnsignedByteType, format: T.RedFormat, depthBuffer: false } as const
      this.a = new T.WebGLRenderTarget(w2, h2, op); this.b = new T.WebGLRenderTarget(w2, h2, op)
      this.mAo = mat(AO, { prof: this.prof, plano: this.plano, tan2: this.tan2, px: { value: new T.Vector2(1 / w, 1 / h) } })
      this.mBorra = mat(BORRA, { prof: this.prof, plano: this.plano, mapa: { value: null }, dir: { value: new T.Vector2() } })
    }
    if (luz) {
      const w2 = Math.ceil(w / 2), h2 = Math.ceil(h / 2), op = { type: T.HalfFloatType, depthBuffer: false } as const
      this.v1 = new T.WebGLRenderTarget(w2, h2, op); this.v2 = new T.WebGLRenderTarget(w2, h2, op)
      this.mVol = mat(VOL, { prof: this.prof, plano: this.plano, tan2: this.tan2, ruido: { value: luz.ruido }, sombra: { value: null }, conSombra: { value: 0 }, mSombra: { value: new T.Matrix4() }, mundo: { value: new T.Matrix4() }, rumbo: { value: luz.sol.position.clone().normalize() }, colSol: { value: new T.Color() }, colFuego: { value: new T.Color(0xff7a2c) }, fuego: { value: luz.fuegos }, t: { value: 0 } })
      this.mVol.defines = { PASOS: luz.pasos }
      this.mSua = mat(SUAVIZA, { prof: this.prof, plano: this.plano, mapa: { value: null }, dir: { value: new T.Vector2() } })
    }
    this.mFin = mat(FIN, { prof: this.prof, plano: this.plano, mapa: { value: this.esc.texture }, ao: { value: this.a?.texture ?? null }, conAo: { value: oclusion ? 1 : 0 }, campo: { value: 0 }, foco: { value: 40 }, px: { value: new T.Vector2(1 / w, 1 / h) }, t: { value: 0 }, aspecto: { value: w / h }, aire: { value: this.v1?.texture ?? null }, conAire: { value: luz ? 1 : 0 }, lente: { value: lente ? 1 : 0 } }, true)
  }
  private pasa(m: T.ShaderMaterial, a: T.WebGLRenderTarget | null) { this.q.material = m; this.r.setRenderTarget(a); this.q.render(this.r) }
  pintar(e: T.Scene, c: T.PerspectiveCamera, t: number) {
    const r = this.r
    r.setRenderTarget(this.esc); r.clear(); r.render(e, c)
    this.plano.value.set(c.near, c.far); const k = Math.tan((c.fov * Math.PI) / 360); this.tan2.value.set(k * c.aspect, k)
    if (this.mAo && this.mBorra && this.a && this.b) {
      this.pasa(this.mAo, this.a)
      this.mBorra.uniforms.mapa.value = this.a.texture; this.mBorra.uniforms.dir.value.set(2 / this.w, 0); this.pasa(this.mBorra, this.b)
      this.mBorra.uniforms.mapa.value = this.b.texture; this.mBorra.uniforms.dir.value.set(0, 2 / this.h); this.pasa(this.mBorra, this.a)
    }
    if (this.mVol && this.mSua && this.v1 && this.v2 && this.luz && this.aire > 0) {
      const u = this.mVol.uniforms, s = this.luz.sol.shadow, d = s.map?.depthTexture ?? null
      u.sombra.value = d; u.conSombra.value = d ? 1 : 0; u.mSombra.value = s.matrix; u.mundo.value = c.matrixWorld; u.t.value = t
      u.colSol.value.copy(this.luz.sol.color).multiplyScalar(this.luz.sol.intensity * 0.62 * this.aire)
      this.pasa(this.mVol, this.v1)
      this.mSua.uniforms.mapa.value = this.v1.texture; this.mSua.uniforms.dir.value.set(2.2 / this.w, 0); this.pasa(this.mSua, this.v2)
      this.mSua.uniforms.mapa.value = this.v2.texture; this.mSua.uniforms.dir.value.set(0, 2.2 / this.h); this.pasa(this.mSua, this.v1)
    }
    this.brillo.render(r, this.esc, this.esc, 0, false)
    const u = this.mFin.uniforms
    u.conAire.value = this.luz && this.aire > 0 ? 1 : 0
    u.campo.value = this.campo; u.foco.value = this.foco; u.t.value = t
    this.pasa(this.mFin, null)
  }
  dispose() { this.esc.depthTexture?.dispose(); this.esc.dispose(); this.a?.dispose(); this.b?.dispose(); this.brillo.dispose(); this.v1?.dispose(); this.v2?.dispose(); this.mVol?.dispose(); this.mSua?.dispose(); this.mAo?.dispose(); this.mBorra?.dispose(); this.mFin.dispose(); this.q.dispose() }
}
