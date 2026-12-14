import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import type { Piece, Preferences, V3 } from '../model';
import { CameraEngine } from './camera';
import { LightingEngine } from './lighting';
import { MaterialEngine } from './materials';
import { clearSolidCache, randomFrom, solidGeometry } from './fracture';
import { ParticleEngine } from './particles';
import type { Entry } from './physics';

const scales={economy:.65,balanced:.93,high:1,ultra:1.55};
const gradeShader={
  uniforms:{tDiffuse:{value:null}},
  vertexShader:'varying vec2 p; void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:
    'uniform sampler2D tDiffuse; varying vec2 p; void main(){vec4 c=texture2D(tDiffuse,p);'+
    'float edge=smoothstep(.19,.75,length((p-.5)*vec2(1.0,.87)));'+
    'float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.55)-.5;'+
    'c.rgb=max(vec3(0.0),c.rgb*(1.0-edge*.123)*vec3(1.025,1.0,.969)+vec3(grain*.006));gl_FragColor=c;}',
};
class StudioAmbientOcclusion extends GTAOPass {
  resolutionScale=.62;
  override setSize(width:number,height:number){
    const scale=this.resolutionScale??.62;
    super.setSize(Math.max(1,Math.floor(width*scale)),Math.max(1,Math.floor(height*scale)));
  }
}
const paint=(text:string)=>{
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=128;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#1d1e1a';ctx.font='bold 76px monospace';ctx.fillText(text,10,87);
  ctx.font='bold 18px monospace';ctx.fillText('YIKIM   /   STUDIO',17,113);
  const rnd=randomFrom(text);
  ctx.globalCompositeOperation='destination-out';
  for(let i=0;i<600;i++){ctx.globalAlpha=rnd()*.8;ctx.fillRect(rnd()*384,rnd()*128,1+rnd()*4,1+rnd()*2);}
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  return texture;
};
export class RenderEngine {
  readonly renderer:T.WebGLRenderer;
  readonly scene=new T.Scene();
  readonly camera:CameraEngine;
  readonly materials:MaterialEngine;
  readonly lighting:LightingEngine;
  readonly particles=new ParticleEngine();
  readonly canvas:HTMLCanvasElement;
  readonly transform:TransformControls;
  readonly pivot=new T.Object3D();
  private readonly objects=new T.Group();
  private readonly meshes=new Map<string,T.Mesh>();
  private readonly picks:T.Mesh[]=[];
  private readonly selections=new Map<string,T.LineSegments>();
  private readonly edges=new WeakMap<T.BufferGeometry,T.EdgesGeometry>();
  private readonly lightEdge=new T.LineBasicMaterial({color:'#f69a58',transparent:true,opacity:.85,depthTest:true});
  private readonly grid=new T.GridHelper(30,60,'#a76e46','#79766c');
  private readonly ghost=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({color:'#ff9c5d',transparent:true,opacity:.34,depthWrite:false}));
  private readonly arrow=new T.ArrowHelper(new T.Vector3(1,0,0),new T.Vector3(),2,0xf29557);
  private arrowTime=0;
  private readonly debug=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({vertexColors:true,depthTest:false,transparent:true,opacity:.65}));
  private readonly contact=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({color:'#ffd29a',size:5,sizeAttenuation:false,depthTest:false}));
  private readonly ray=new T.Raycaster();
  private readonly pointer=new T.Vector2();
  private readonly observer:ResizeObserver;
  private readonly decals=new Map<string,T.Texture>();
  private composer?:EffectComposer;
  private ao?:StudioAmbientOcclusion;
  private bokeh?:BokehPass;
  private output?:OutputPass;
  private grade?:ShaderPass;
  private prefs?:Preferences;
  private width=0;
  private height=0;
  lost=false;
  status:(lost:boolean)=>void=()=>{};
  private onLost=(event:Event)=>{event.preventDefault();this.lost=true;this.status(true);};
  private onRestored=()=>{this.lost=false;this.resize();this.status(false);};

  constructor(host:HTMLElement){
    this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.setClearColor('#262824');
    this.renderer.toneMapping=T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.12;
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=T.PCFShadowMap;
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.canvas=this.renderer.domElement;
    this.canvas.className='scene-canvas';this.canvas.setAttribute('aria-label','Yıkım 3D');
    host.append(this.canvas);
    this.canvas.addEventListener('webglcontextlost',this.onLost);
    this.canvas.addEventListener('webglcontextrestored',this.onRestored);
    this.camera=new CameraEngine(this.canvas);
    this.materials=new MaterialEngine(Math.min(8,this.renderer.capabilities.getMaxAnisotropy()));
    this.lighting=new LightingEngine(this.scene,this.materials);
    this.transform=new TransformControls(this.camera.camera,this.canvas);
    this.transform.setSize(.77);
    this.scene.add(this.transform.getHelper(),this.pivot);
    this.grid.position.y=.018;
    const gridMaterial=this.grid.material as T.LineBasicMaterial;
    gridMaterial.transparent=true;gridMaterial.opacity=.39;gridMaterial.depthWrite=false;
    this.grid.visible=this.ghost.visible=this.arrow.visible=false;
    this.ghost.renderOrder=2;
    this.debug.frustumCulled=this.contact.frustumCulled=false;
    this.debug.renderOrder=this.contact.renderOrder=9;
    this.scene.add(this.objects,this.grid,this.ghost,this.arrow,this.debug,this.contact,this.particles.group);
    this.observer=new ResizeObserver(()=>this.resize());
    this.observer.observe(host);
    this.resize();
  }
  add(e:Pick<Entry,'data'|'pose'|'shard'>){
    const p=e.data;
    const variant=p.style?0:Math.floor(randomFrom(p.id)()*5)-2;
    const pair=this.materials.get(p.material,p.style,variant);
    const geometry=e.shard?.geometry??solidGeometry(p.shape,p.size);
    const mesh=new T.Mesh(geometry,e.shard?pair:pair[0]);
    mesh.position.copy(e.pose.pos);mesh.quaternion.copy(e.pose.rot);
    mesh.userData.id=p.id;
    mesh.castShadow=p.material!=='glass';mesh.receiveShadow=true;
    if(p.style==='accent'&&!p.fragment&&p.material==='concrete'&&p.size[0]>.96&&p.size[1]>.24){
      const key=p.size[0]>2?'Y–01':'Y–02';
      let map=this.decals.get(key);
      if(!map){map=paint(key);this.decals.set(key,map);}
      const decal=new T.Mesh(new T.PlaneGeometry(Math.min(.72,p.size[0]*.44),p.size[1]*.64),
        new T.MeshBasicMaterial({map,transparent:true,opacity:.72,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}));
      decal.position.set(-p.size[0]*.27,0,p.size[2]/2+.0013);
      mesh.add(decal);
    }
    this.meshes.set(p.id,mesh);
    this.picks.push(mesh);
    this.objects.add(mesh);
  }
  remove(id:string){
    const mesh=this.meshes.get(id);
    if(!mesh)return;
    const edge=this.selections.get(id);
    if(edge){mesh.remove(edge);this.selections.delete(id);}
    for (const child of mesh.children) if(child instanceof T.Mesh){child.geometry.dispose();child.material.dispose();}
    this.meshes.delete(id);
    this.picks.splice(this.picks.indexOf(mesh),1);
    this.objects.remove(mesh);
  }
  select(ids:Set<string>){
    for(const [id,outline] of this.selections) if(!ids.has(id)){outline.removeFromParent();this.selections.delete(id);}
    for(const id of ids){
      const mesh=this.meshes.get(id);
      if(!mesh||this.selections.has(id))continue;
      let geometry=this.edges.get(mesh.geometry);
      if(!geometry){geometry=new T.EdgesGeometry(mesh.geometry,22);this.edges.set(mesh.geometry,geometry);}
      const outline=new T.LineSegments(geometry,this.lightEdge);
      outline.scale.setScalar(1.003);outline.renderOrder=3;
      mesh.add(outline);this.selections.set(id,outline);
    }
  }
  matrix(e:Entry,alpha:number){
    const mesh=this.meshes.get(e.data.id);
    if(!mesh)return;
    mesh.position.lerpVectors(e.last.pos,e.pose.pos,alpha);
    mesh.quaternion.slerpQuaternions(e.last.rot,e.pose.rot,alpha);
  }
  getMesh(id:string){return this.meshes.get(id);}
  buildMode(enabled:boolean){this.grid.visible=enabled;if(!enabled)this.preview();}
  preview(p?:Piece,blocked=false){
    this.ghost.visible=!!p;
    if(!p)return;
    this.ghost.geometry=solidGeometry(p.shape,p.size);
    this.ghost.position.set(...p.position);
    this.ghost.quaternion.set(...p.rotation);
    this.ghost.material.color.set(blocked?'#ec584a':'#f6ae68');
  }
  showArrow(point:T.Vector3,direction:T.Vector3,intensity:number) {
    this.arrow.position.copy(point);this.arrow.setDirection(direction.clone().normalize());
    this.arrow.setLength(.8+intensity*2,.24,.13);this.arrow.visible=true;this.arrowTime=1.28;
  }
  showDebug(vertices?:Float32Array, colors?:Float32Array, points:V3[]=[]){
    this.debug.visible=!!vertices;
    this.contact.visible=points.length>0;
    if(vertices&&colors){
      const rgba=colors;
      const rgb=new Float32Array(vertices.length);
      for(let i=0;i<vertices.length/3;i++)rgb.set(rgba.subarray(i*4,i*4+3),i*3);
      const next=new T.BufferGeometry();
      next.setAttribute('position',new T.BufferAttribute(vertices,3));
      next.setAttribute('color',new T.BufferAttribute(rgb,3));
      this.debug.geometry.dispose();this.debug.geometry=next;
    }
    if(points.length){
      const next=new T.BufferGeometry().setFromPoints(points.map(p=>new T.Vector3(...p)));
      this.contact.geometry.dispose();this.contact.geometry=next;
    }
  }
  rayAt(x:number,y:number){
    const rect=this.canvas.getBoundingClientRect();
    this.pointer.set((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2);
    this.ray.setFromCamera(this.pointer,this.camera.camera);
    return this.ray;
  }
  pick(x:number,y:number){
    return this.rayAt(x,y).intersectObjects(this.picks,false)[0];
  }
  private configurePost(){
    const needAO=this.prefs?.quality==='high'||this.prefs?.quality==='ultra';
    const needDof=this.prefs?.quality==='ultra'&&this.camera.mode==='cinema'&&!this.prefs.reduced;
    if(!needAO&&!needDof){
      if(this.ao)this.ao.enabled=false;
      if(this.bokeh)this.bokeh.enabled=false;
      return false;
    }
    if(!this.composer){
      const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:2});
      this.composer=new EffectComposer(this.renderer,target);
      this.composer.addPass(new RenderPass(this.scene,this.camera.camera));
      this.grade=new ShaderPass(gradeShader);
      this.composer.addPass(this.grade);
      this.output=new OutputPass();
      this.composer.addPass(this.output);
      this.sizeComposer();
    }
    if(needAO&&!this.ao){
      this.ao=new StudioAmbientOcclusion(this.scene,this.camera.camera,this.width,this.height);
      this.ao.updateGtaoMaterial({radius:.43,samples:8});
      this.ao.blendIntensity=.63;
      this.composer.insertPass(this.ao,1);
      this.sizeComposer();
    }
    if(needDof&&!this.bokeh){
      this.bokeh=new BokehPass(this.scene,this.camera.camera,{focus:12,aperture:.00011,maxblur:.0045});
      this.composer.insertPass(this.bokeh,this.ao?2:1);
      this.sizeComposer();
    }
    if(this.ao)this.ao.enabled=needAO;
    if(this.grade)this.grade.enabled=this.prefs?.quality==='ultra'&&!this.prefs.reduced;
    if(this.ao){
      const scale=this.prefs?.quality==='ultra'?.82:.62;
      if(this.ao.resolutionScale!==scale){this.ao.resolutionScale=scale;this.sizeComposer();}
    }
    if(this.bokeh)this.bokeh.enabled=needDof;
    if(this.bokeh&&needDof){
      const uniforms=this.bokeh.uniforms as {focus:{value:number}};
      uniforms.focus.value=this.camera.camera.position.distanceTo(this.camera.orbit.target);
    }
    return true;
  }
  private sizeComposer(){
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(this.width,this.height);
  }
  settings(prefs:Preferences){
    this.prefs=prefs;
    this.camera.sensitivity=prefs.sensitivity;
    this.camera.shakeEnabled=prefs.shake;
    this.camera.reduced=prefs.reduced;
    this.lighting.quality(prefs.shadows>0?({economy:0,balanced:1,high:2,ultra:3}[prefs.quality]+(prefs.shadows===2?1:0)):0);
    this.resize();
  }
  resize(){
    const rect=this.canvas.parentElement?.getBoundingClientRect();
    if(!rect?.width||!rect.height)return;
    this.width=Math.floor(rect.width);
    this.height=Math.floor(rect.height);
    const ratio=Math.min(window.devicePixelRatio||1,2)*scales[this.prefs?.quality??'high'];
    this.renderer.setPixelRatio(Math.min(ratio,2.2));
    this.renderer.setSize(this.width,this.height,false);
    this.camera.camera.aspect=this.width/this.height;
    this.camera.camera.updateProjectionMatrix();
    this.sizeComposer();
  }
  draw(dt:number,simDt:number,gravity:number,wind:T.Vector3,follow?:T.Vector3){
    if(this.lost)return;
    this.arrowTime-=dt;
    if(this.arrowTime<=0)this.arrow.visible=false;
    this.camera.frame(dt,follow);
    this.particles.update(simDt,gravity,wind,this.canvas.height);
    const undo=this.camera.applyShake();
    this.render();
    undo();
  }
  private render(){
    if(this.configurePost())this.composer!.render();
    else this.renderer.render(this.scene,this.camera.camera);
  }
  async capture(scale:number) {
    if(this.lost)throw new Error('WebGL');
    const pixelRatio=this.renderer.getPixelRatio();
    const max=this.renderer.capabilities.maxTextureSize;
    const target=Math.min(pixelRatio*scale,4096/Math.max(this.width,this.height),max/Math.max(this.width,this.height));
    const helper=this.transform.getHelper();
    const overlays=[helper,this.grid,this.ghost,this.arrow,this.debug,this.contact,...this.selections.values()];
    const visible=overlays.map(object=>object.visible);
    overlays.forEach(object=>object.visible=false);
    try{
      this.renderer.setPixelRatio(target);this.renderer.setSize(this.width,this.height,false);this.sizeComposer();
      this.particles.update(0,0,new T.Vector3(),this.canvas.height);
      this.render();
      const data=this.canvas.toDataURL('image/png');
      if(data==='data:,')throw new Error('PNG');
      const binary=atob(data.slice(data.indexOf(',')+1));
      return new Blob([Uint8Array.from(binary,char=>char.charCodeAt(0))],{type:'image/png'});
    }finally{
      overlays.forEach((object,index)=>object.visible=visible[index]);
      this.renderer.setPixelRatio(pixelRatio);this.renderer.setSize(this.width,this.height,false);this.sizeComposer();
      this.render();
    }
  }
  dispose(){
    this.observer.disconnect();
    this.canvas.removeEventListener('webglcontextlost',this.onLost);this.canvas.removeEventListener('webglcontextrestored',this.onRestored);
    for(const id of this.meshes.keys())this.remove(id);
    this.transform.dispose();this.camera.dispose();this.lighting.dispose();this.materials.dispose();this.particles.dispose();
    this.ao?.dispose();this.bokeh?.dispose();this.grade?.dispose();this.output?.dispose();this.composer?.dispose();
    this.grid.geometry.dispose();(this.grid.material as T.Material).dispose();
    this.ghost.material.dispose();this.lightEdge.dispose();this.debug.geometry.dispose();this.debug.material.dispose();
    this.contact.geometry.dispose();this.contact.material.dispose();
    for(const texture of this.decals.values())texture.dispose();
    clearSolidCache();this.renderer.dispose();this.canvas.remove();
  }
}
