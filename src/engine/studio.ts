import { Euler, Plane, Quaternion, Vector3 } from 'three';
import { clamp, dayLight, uid, zero } from '../model';
import type { CameraMode, Environment, LightSettings, Mode, Piece, Preferences, SceneFile, Shape, Tool, V3 } from '../model';
import { piece, structure } from '../scenes';
import type { Structure } from '../scenes';
import { PhysicsEngine, BODY_LIMIT } from './physics';
import type { Entry } from './physics';
import { RenderEngine } from './rendering';
import { AudioEngine } from './audio';
import type { Shard } from './fracture';

export interface Status {
  playing:boolean; time:number; fps:number; objects:number; dynamic:number; debris:number; steps:number;
  selected:string[]; piece?:Piece; mass?:number; asleep?:boolean;
  rate:number; gravity:number; mode:Mode; tool:Tool; camera:CameraMode; environment:Environment;
  name:string; replay:number; rewindable:number; replayPlaying:boolean; snapshot:boolean; lost:boolean;
}
type History = {pieces:Piece[];bonds:SceneFile['bonds']};
type Frame = {time:number;pieces:Piece[]};
export type TransformMode='translate'|'rotate'|'scale';
export class Studio {
  readonly physics=new PhysicsEngine();
  readonly render:RenderEngine;
  readonly audio=new AudioEngine();
  mode:Mode='sandbox';
  tool:Tool='select';
  prefs:Preferences;
  environment:Environment='industrial';
  light:LightSettings={...dayLight};
  intensity=.74;
  snap=true;
  surface=true;
  transformMode:TransformMode='translate';
  placement?:Shape;
  selected=new Set<string>();
  lastDebris?:string;
  private checkpoint?:SceneFile;
  private history:History[]=[];
  private replay:Frame[]=[];
  private recordingTime=0;
  private liveVisuals=new Set<string>();
  private replayIndex=-1;
  private replayClock=0;
  private replayPlaying=false;
  private frame=0;
  private last=0;
  private lastTick=0;
  private lastStats=0;
  private lastDebug=0;
  private smoothFps=0;
  private lastSpeed=1;
  private slowUntil=0;
  private start:SceneFile;
  private sceneId:string;
  private name:string;
  private grabPlane?:Plane;
  private isTransforming=false;
  private editStart?:{center:Vector3;objects:Piece[]};
  private ghost?:Piece;
  private collision=false;
  private pointer?:[number,number];
  private suppressClickUntil=0;
  private disposed=false;
  private eventHandlers:(()=>void)[]=[];

  constructor(host:HTMLElement,scene:SceneFile,prefs:Preferences,private updateUI:(s:Status)=>void,private alert:(code:string)=>void){
    this.prefs=prefs;
    this.start=structuredClone(scene);
    this.sceneId=scene.id;this.name=scene.name;
    try{this.render=new RenderEngine(host);}catch(error){this.physics.dispose();this.audio.dispose();throw error;}
    this.render.status=()=>this.status();
    this.physics.added=e=>{this.liveVisuals.add(e.data.id);this.render.add(e);if(e.data.fragment)this.lastDebris=e.data.id;};
    this.physics.removed=id=>{
      this.liveVisuals.delete(id);this.render.remove(id);
      if(this.selected.delete(id)&&!this.isTransforming)this.syncTransform();
    };
    this.physics.fault=()=>{this.physics.playing=false;this.alert('invalidPhysics');};
    this.physics.impact=event=>{
      if(!event.movement){this.render.particles.emit(event,this.prefs);this.render.camera.jolt(event.power);}
      void this.audio.impact(event,this.physics.rate);
      if(this.prefs.autoSlow&&event.broken&&this.physics.playing&&this.slowUntil<=performance.now()&&this.physics.rate>=1){
        this.lastSpeed=this.physics.rate;this.physics.rate=this.prefs.slow;this.slowUntil=performance.now()+2100;
      }
    };
    this.settings(prefs);
    this.load(scene);
    this.listen();
    this.frame=requestAnimationFrame(this.tick);
  }

  private listen(){
    const canvas=this.render.canvas;
    const onPointerDown=(event:PointerEvent)=>{
      if(event.button!==0||this.isTransforming||performance.now()<this.suppressClickUntil||this.replayIndex>=0)return;
      void this.audio.unlock().catch(()=>{});
      const hit=this.render.pick(event.clientX,event.clientY);
      const entry=this.physics.entries.get(hit?.object.userData.id as string);
      const dir=this.render.camera.camera.getWorldDirection(new Vector3());
      if(this.placement&&this.mode==='build'){
        this.updateGhost(event.clientX,event.clientY);
        if(this.ghost&&!this.collision){
          this.remember();
          const added=this.physics.add(structuredClone(this.ghost));
          if(added)this.setSelection([added.data.id]);else this.alert('limit');
          this.placement=undefined;this.render.preview();
          this.tool='select';
        }else if(this.collision)this.alert('overlap');
      }else if(this.tool==='wind'){
        this.physics.wind.copy(dir.setY(0).normalize()).multiplyScalar(3.8*this.intensity);
        this.render.showArrow(hit?.point??new Vector3(0,1,0),dir,this.intensity);
        this.play(true);
      }else if(entry&&hit){
        if(this.mode==='build'&&this.tool==='select')this.play(false);
        if(this.tool==='select'||this.mode==='build'){
          const selected=new Set(event.shiftKey?this.selected:[]);
          if(event.shiftKey&&selected.has(entry.data.id))selected.delete(entry.data.id);else selected.add(entry.data.id);
          this.setSelection([...selected]);
        }else{
          this.setSelection([entry.data.id]);
          if(this.tool==='delete')this.delete();
          if(this.tool==='push'){
            this.physics.impulse(entry,dir,1+7*this.intensity,hit.point);
            this.render.showArrow(hit.point,dir,this.intensity);
            this.play(true);
          }
          if(this.tool==='impact'){
            this.remember();
            this.render.showArrow(hit.point,dir,this.intensity);
            this.physics.hit(entry,dir,this.intensity,hit.point);
            this.play(true);
          }
          if(this.tool==='drop')this.drop();
          if(this.tool==='grab'&&this.physics.startGrab(entry,hit.point)){
            this.grabPlane=new Plane().setFromNormalAndCoplanarPoint(dir,hit.point);
            this.render.camera.setNavigation(false);
            canvas.setPointerCapture(event.pointerId);
            this.play(true);
          }
        }
      }else if(this.tool==='select'&&!event.shiftKey)this.setSelection([]);
      this.status();
    };
    const move=(event:PointerEvent)=>{
      this.pointer=[event.clientX,event.clientY];
      if(this.grabPlane){
        const result=this.render.rayAt(...this.pointer).ray.intersectPlane(this.grabPlane,new Vector3());
        if(result)this.physics.moveGrab(result.clamp(new Vector3(-20,.18,-20),new Vector3(20,18,20)));
      }
      if(this.placement)this.updateGhost(...this.pointer);
    };
    const end=()=>{
      if(!this.grabPlane)return;
      this.grabPlane=undefined;this.physics.endGrab();this.render.camera.setNavigation(true);
    };
    const leave=()=>{this.pointer=undefined;if(this.placement)this.render.preview();};
    const visible=()=>{this.audio.visible(!document.hidden);this.last=0;this.lastTick=0;};
    const noMenu=(event:MouseEvent)=>event.preventDefault();
    canvas.addEventListener('pointerdown',onPointerDown);
    canvas.addEventListener('pointermove',move);
    canvas.addEventListener('pointerleave',leave);
    canvas.addEventListener('lostpointercapture',end);
    canvas.addEventListener('contextmenu',noMenu);
    window.addEventListener('pointerup',end);window.addEventListener('blur',end);
    document.addEventListener('visibilitychange',visible);
    this.eventHandlers.push(()=>{
      canvas.removeEventListener('pointerdown',onPointerDown);canvas.removeEventListener('pointermove',move);
      canvas.removeEventListener('pointerleave',leave);canvas.removeEventListener('lostpointercapture',end);
      canvas.removeEventListener('contextmenu',noMenu);window.removeEventListener('pointerup',end);window.removeEventListener('blur',end);
      document.removeEventListener('visibilitychange',visible);
    });
    const controls=this.render.transform;
    const transform=(event:{value:unknown})=>{
      this.isTransforming=!!event.value;
      this.render.camera.setNavigation(!this.isTransforming);
      if(this.isTransforming){
        this.editStart={center:this.render.pivot.position.clone(),objects:this.getSelected().map(e=>this.physics.read(e))};
        this.play(false);
      }else{
        this.suppressClickUntil=performance.now()+90;
        this.commitTransform();
      }
    };
    const preview=()=>{
      const start=this.editStart;
      if(!start||!this.isTransforming)return;
      const pivot=this.render.pivot;
      for(const p of start.objects){
        const mesh=this.render.getMesh(p.id);
        if(!mesh)continue;
        mesh.position.copy(new Vector3(...p.position).sub(start.center).multiply(pivot.scale).applyQuaternion(pivot.quaternion).add(pivot.position));
        mesh.quaternion.copy(pivot.quaternion).multiply(new Quaternion(...p.rotation));
        mesh.scale.copy(pivot.scale);
      }
    };
    controls.addEventListener('dragging-changed',transform);controls.addEventListener('objectChange',preview);
    this.eventHandlers.push(()=>{controls.removeEventListener('dragging-changed',transform);controls.removeEventListener('objectChange',preview);});
  }
  private commitTransform(){
    const start=this.editStart;
    this.editStart=undefined;
    if(!start)return;
    const next=start.objects.flatMap(p=>{
      const mesh=this.render.getMesh(p.id);
      if(!mesh||p.fragment)return [];
      const size=p.size.map((n,i)=>clamp(n*mesh.scale.getComponent(i),.04,12)) as V3;
      const result={...p,size,position:mesh.position.toArray(),rotation:mesh.quaternion.toArray(),linear:zero(),angular:zero(),sleeping:false};
      mesh.scale.setScalar(1);
      return [result];
    });
    this.replace(next);
    this.syncTransform();
  }
  private updateGhost(x:number,y:number){
    const shape=this.placement;
    if(!shape)return;
    const p=this.ghost??piece(shape,[0,0,0]);
    const ray=this.render.rayAt(x,y);
    const floor=ray.ray.intersectPlane(new Plane(new Vector3(0,1,0),0),new Vector3());
    const hit=this.surface?this.render.pick(x,y):undefined;
    const target=hit?.point??floor;
    if(!target){this.render.preview();return;}
    const q=(n:number)=>this.snap?Math.round(n*4)/4:n;
    const size=p.size;
    const top=hit&&hit.face?hit.face.normal.clone().transformDirection(hit.object.matrixWorld):new Vector3(0,1,0);
    const place=target.clone();
    if(top.y>.58)place.y+=size[1]/2+.018;
    else {
      const distance=Math.abs(top.x)*size[0]/2+Math.abs(top.y)*size[1]/2+Math.abs(top.z)*size[2]/2;
      place.addScaledVector(top,distance+.11);
    }
    place.x=q(place.x);place.z=q(place.z);place.y=Math.max(size[1]/2+.012,place.y);
    p.position=place.toArray();
    this.collision=this.physics.overlaps(p)||this.physics.entries.size>=BODY_LIMIT;
    this.ghost=p;this.render.preview(p,this.collision);
  }
  private replayExit(){
    if(this.replayIndex<0)return;
    this.replayPlaying=false;
    this.replayIndex=-1;
    for(const id of this.liveVisuals)this.render.remove(id);
    this.liveVisuals.clear();
    for(const entry of this.physics.entries.values())this.physics.added(entry);
    this.render.select(this.selected);
    this.syncTransform();
  }
  seek(value:number){
    this.replayPlaying=false;
    this.showFrame(value);
  }
  toggleReplay(){
    if(this.replayPlaying){this.replayPlaying=false;this.status();return;}
    if(this.replay.length<2)return;
    if(this.replayIndex<0||this.replayIndex===this.replay.length-1)this.showFrame(0);
    this.replayClock=this.replay[this.replayIndex].time;
    this.replayPlaying=true;this.status();
  }
  private showFrame(value:number){
    this.play(false);
    const index=clamp(Math.round(value),-1,this.replay.length-1);
    if(index<0){this.replayExit();this.status();return;}
    this.replayIndex=index;
    this.render.transform.detach();
    this.render.particles.clear();
    const objects=this.replay[index].pieces;
    const seen=new Set(objects.map(p=>p.id));
    for(const id of this.liveVisuals)if(!seen.has(id)){this.render.remove(id);this.liveVisuals.delete(id);}
    for(const p of objects){
      let mesh=this.render.getMesh(p.id);
      if(!mesh){
        const pose={pos:new Vector3(...p.position),rot:new Quaternion(...p.rotation)};
        const shard:Shard|undefined=this.physics.shardFor(p);
        this.render.add({data:p,pose,shard});this.liveVisuals.add(p.id);
        mesh=this.render.getMesh(p.id);
      }
      mesh?.position.set(...p.position);mesh?.quaternion.set(...p.rotation);
    }
    this.status();
  }
  private tick=(now:number)=>{
    if(this.disposed)return;
    this.frame=requestAnimationFrame(this.tick);
    if(document.hidden||this.render.lost){this.last=0;return;}
    const dt=this.last?(now-this.last)/1000:0;
    this.last=now;
    if(!this.replay.length||this.recordingTime>this.physics.time)this.recordingTime=0;
    if(this.slowUntil&&now>=this.slowUntil){
      this.slowUntil=0;this.physics.rate=this.lastSpeed;
    }
    if(this.replayPlaying){
      this.replayClock+=Math.min(.12,dt);
      const upcoming=this.replay.findIndex(frame=>frame.time>this.replayClock);
      const index=upcoming<0?this.replay.length-1:upcoming-1;
      if(index>=0&&index!==this.replayIndex)this.showFrame(index);
      if(this.replayIndex>=this.replay.length-1){this.replayPlaying=false;this.status();}
    }
    const before=this.physics.time;
    const alpha=this.replayIndex<0?this.physics.advance(dt):1;
    const frameMs=this.prefs.fps?1000/this.prefs.fps:0;
    if(this.lastTick&&now-this.lastTick<frameMs-1.6)return;
    const visualDt=this.lastTick?Math.min(.1,(now-this.lastTick)/1000):0;
    this.lastTick=now;
    if(visualDt)this.smoothFps=this.smoothFps?this.smoothFps*.90+.1/visualDt:1/visualDt;
    if(this.replayIndex<0){
      if(!this.isTransforming)for(const entry of this.physics.entries.values())this.render.matrix(entry,alpha);
      if(this.physics.playing&&this.physics.time-this.recordingTime>=.095){
        this.recordingTime=this.physics.time;
        this.replay.push({time:this.physics.time,pieces:this.physics.snapshot()});
        if(this.replay.length>81)this.replay.shift();
      }
      if(this.mode==='lab'&&now-this.lastDebug>100){
        const debug=this.physics.world.debugRender();
        this.render.showDebug(debug.vertices,debug.colors,this.physics.contacts);
        this.lastDebug=now;
        const selected=this.getSelected()[0];
        if(selected&&selected.speed.lengthSq()>.06)
          this.render.showArrow(selected.pose.pos,selected.speed,Math.min(1,selected.speed.length()/9));
      }
    }
    const target=this.render.camera.mode==='debris'?
      this.physics.entries.get(this.selected.values().next().value??this.lastDebris??''):
      this.getSelected()[0];
    this.audio.camera=this.render.camera.camera.position.toArray();
    this.audio.cameraRight=new Vector3(1,0,0).applyQuaternion(this.render.camera.camera.quaternion).toArray();
    const simDt=this.physics.playing?Math.max(this.physics.time-before,visualDt*this.physics.rate):0;
    this.render.draw(visualDt,simDt,this.physics.gravity,this.physics.wind,target?.pose.pos);
    if(now-this.lastStats>=155){this.lastStats=now;this.status();}
  };
  status(){
    const e=this.getSelected()[0];
    this.updateUI({playing:this.physics.playing,time:this.replayIndex>=0?this.replay[this.replayIndex].time:this.physics.time,
      fps:Math.round(this.smoothFps),objects:this.physics.entries.size,dynamic:this.physics.dynamicCount,
      debris:[...this.physics.entries.values()].filter(e=>e.data.fragment).length,steps:this.physics.steps,
      selected:[...this.selected],piece:e?this.physics.read(e):undefined,mass:e?.body.mass(),asleep:e?.body.isSleeping(),
      rate:this.physics.rate,gravity:this.physics.gravity,mode:this.mode,tool:this.tool,camera:this.render.camera.mode,
      environment:this.environment,name:this.name,replay:this.replayIndex,rewindable:this.replay.length,replayPlaying:this.replayPlaying,
      snapshot:!!this.checkpoint,lost:this.render.lost});
  }
  settings(prefs:Preferences){this.prefs=prefs;this.render.settings(prefs);this.audio.settings(prefs);}
  setEnvironment(environment:Environment,notify=true){
    if(environment!==this.environment||!this.render.scene.background)this.render.lighting.setEnvironment(environment);
    this.environment=environment;this.audio.setEnvironment(environment);
    if(notify)this.status();
  }
  setLight(light:LightSettings){this.light={...light};this.render.lighting.tune(light);}
  setSelection(ids:string[]){this.selected=new Set(ids.filter(id=>this.physics.entries.has(id)));this.render.select(this.selected);this.syncTransform();this.status();}
  getSelected(){return [...this.selected].flatMap(id=>{const e=this.physics.entries.get(id);return e?[e]:[];});}
  private syncTransform(){
    const entries=this.getSelected().filter(e=>!e.data.fragment);
    const transform=this.render.transform;
    if(this.mode!=='build'||!entries.length||this.physics.playing||this.placement||this.replayIndex>=0){transform.detach();return;}
    const center=entries.reduce((v,e)=>v.add(e.pose.pos),new Vector3()).divideScalar(entries.length);
    this.render.pivot.position.copy(center);this.render.pivot.quaternion.identity();this.render.pivot.scale.setScalar(1);
    transform.setMode(this.transformMode);
    transform.setTranslationSnap(this.snap?.25:null);transform.setRotationSnap(this.snap?Math.PI/12:null);
    transform.setScaleSnap(this.snap?.125:null);transform.attach(this.render.pivot);
  }
  configureBuild(data:{snap?:boolean;surface?:boolean;transformMode?:TransformMode}){
    Object.assign(this,data);this.syncTransform();
  }
  setMode(mode:Mode){
    this.replayExit();
    this.cancelPlacement();
    if(mode!==this.mode)this.physics.wind.set(0,0,0);
    this.mode=mode;
    this.render.buildMode(mode==='build');
    if(mode==='build'){this.play(false);this.tool='select';}
    else this.render.transform.detach();
    if(mode==='cinema')this.setCamera('cinema');
    if(mode!=='lab')this.render.showDebug();
    if(mode==='free'){this.setCamera('free');this.setTool('grab');}
    this.status();
  }
  setTool(tool:Tool){
    this.cancelPlacement();
    if(this.tool==='wind'&&tool!=='wind')this.physics.wind.set(0,0,0);
    if(tool==='build'){this.setMode('build');return;}
    if(this.mode==='build'&&tool!=='select'&&tool!=='delete')this.setMode('sandbox');
    this.tool=tool;this.status();
  }
  setCamera(mode:CameraMode){this.render.camera.setMode(mode);this.status();}
  focus(){const e=this.getSelected()[0];if(e)this.render.camera.lookAt(e.pose.pos);}
  setName(name:string){this.name=name.trim().slice(0,100)||'Yıkım';this.status();}
  useId(id:string){this.sceneId=id;}
  live():SceneFile{
    return {version:1,id:this.sceneId,name:this.name,pieces:this.physics.snapshot(),bonds:this.physics.bonds,
      camera:this.render.camera.read(),environment:this.environment,light:{...this.light},gravity:this.physics.gravity,speed:this.physics.rate};
  }
  load(scene:SceneFile,asStart=true){
    this.replayExit();
    this.cancelPlacement();
    this.selected.clear();
    this.history=[];this.replay=[];this.recordingTime=0;this.slowUntil=0;this.lastDebris=undefined;
    if(asStart){this.start=structuredClone(scene);this.checkpoint=undefined;}
    this.sceneId=scene.id;this.name=scene.name;
    this.physics.replaceWorld(scene.pieces.map(p=>structuredClone(p)),scene.bonds,scene.gravity);
    this.physics.rate=scene.speed;
    this.setEnvironment(scene.environment,false);this.setLight(scene.light);
    this.render.camera.restore(scene.camera);
    this.render.particles.clear();
    this.status();
  }
  reset(){this.load({...this.start,id:this.sceneId,name:this.name},false);}
  takeSnapshot(){this.checkpoint=structuredClone(this.live());this.status();}
  restoreSnapshot(){if(this.checkpoint)this.load(this.checkpoint,false);}
  play(playing=!this.physics.playing){
    if(playing)this.replayExit();
    this.physics.playing=playing;
    this.syncTransform();this.status();
  }
  singleStep(){this.replayExit();this.play(false);this.physics.step();this.status();}
  setRate(rate:number){this.slowUntil=0;this.physics.rate=rate;this.status();}
  setGravity(gravity:number){this.physics.setGravity(gravity);this.status();}
  clearDebris(){this.replayExit();this.remember();this.physics.clearDebris();this.render.particles.clear();this.status();}
  private remember(){
    this.history.push({pieces:this.physics.snapshot(),bonds:this.physics.bonds});
    if(this.history.length>24)this.history.shift();
  }
  undo(){
    this.replayExit();
    const prev=this.history.pop();
    if(!prev)return;
    this.physics.replaceWorld(prev.pieces,prev.bonds,this.physics.gravity);
    this.setSelection([]);this.render.particles.clear();this.replay=[];this.status();
  }
  cancelPlacement(){this.placement=undefined;this.ghost=undefined;this.render.preview();}
  place(shape:Shape,material?:Piece['material']){
    this.setMode('build');
    if(this.physics.entries.size>=BODY_LIMIT){this.alert('limit');return;}
    this.placement=shape;
    this.ghost=piece(shape,[0,0,0],material?{material}:{});
    this.syncTransform();
    if(this.pointer)this.updateGhost(...this.pointer);
  }
  addStructure(id:Structure){
    this.setMode('build');
    const origins:V3[]=[[0,0,0],[5.8,0,0],[-5.8,0,0],[0,0,5.8],[0,0,-5.8]];
    for(const origin of origins){
      const set=structure(id,origin);
      if(this.physics.entries.size+set.pieces.length>BODY_LIMIT){this.alert('limit');return;}
      if(set.pieces.some(p=>this.physics.overlaps(p)))continue;
      this.remember();
      for(const p of set.pieces)this.physics.add(p);
      for(const b of set.bonds)this.physics.connect(b);
      this.setSelection([set.pieces[0].id]);return;
    }
    this.alert('overlap');
  }
  private replace(objects:Piece[]){
    if(!objects.length)return false;
    this.replayExit();
    const ignore=new Set(objects.map(p=>p.id));
    if(objects.some(p=>this.physics.overlaps(p,ignore))){
      for(const p of objects){
        const e=this.physics.entries.get(p.id);
        if(e)this.render.matrix(e,1);
      }
      this.alert('overlap');return false;
    }
    const selected=[...this.selected];
    this.remember();
    const bonds=this.physics.bonds.filter(b=>ignore.has(b.a)||ignore.has(b.b));
    for(const p of objects){this.physics.remove(p.id);this.physics.add(p);}
    for(const bond of bonds)this.physics.connect(bond);
    this.setSelection(selected);return true;
  }
  edit(id:string,patch:Partial<Piece>){
    this.replayExit();
    const entry=this.physics.entries.get(id);
    if(!entry)return;
    const p=this.physics.read(entry);
    if(p.fragment){
      if(patch.name!==undefined)entry.data.name=patch.name;
      this.status();return;
    }
    const next={...p,...patch,linear:zero(),angular:zero(),sleeping:false};
    this.play(false);this.replace([next]);
  }
  rotate(angle:number){
    const objects=this.getSelected().filter(e=>!e.data.fragment).map(e=>this.physics.read(e));
    this.play(false);
    this.replace(objects.map(p=>({...p,rotation:new Quaternion().setFromEuler(new Euler(0,angle,0))
      .multiply(new Quaternion(...p.rotation)).toArray()})));
  }
  align(axis:0|1|2){
    const objects=this.getSelected().filter(e=>!e.data.fragment).map(e=>this.physics.read(e));
    if(objects.length<2)return;
    const coordinate=objects[0].position[axis];
    this.play(false);
    this.replace(objects.map(p=>{const position=[...p.position] as V3;position[axis]=coordinate;return {...p,position};}));
  }
  link(){
    const objects=this.getSelected();
    if(objects.length!==2){this.alert('selectTwo');return;}
    this.remember();
    if(!this.physics.connect({a:objects[0].data.id,b:objects[1].data.id,threshold:9}))this.alert('selectPair');
    this.status();
  }
  unlink(){if(!this.selected.size)return;this.remember();this.physics.disconnect(this.selected);this.status();}
  duplicate(){
    this.replayExit();
    const entries=this.getSelected();
    if(!entries.length)return;
    if(this.physics.entries.size+entries.length>BODY_LIMIT){this.alert('limit');return;}
    const originals=entries.map(e=>this.physics.read(e));
    for(let i=1;i<=7;i++){
      const next=originals.map(p=>({...p,id:uid(),position:[p.position[0]+i*1.12,p.position[1]+.012,p.position[2]+i*.31] as V3,
        linear:zero(),angular:zero(),sleeping:false}));
      if(next.some(p=>this.physics.overlaps(p)))continue;
      this.remember();
      for(const p of next)this.physics.add(p);
      this.setSelection(next.map(p=>p.id));return;
    }
    this.alert('overlap');
  }
  delete(){
    this.replayExit();
    if(!this.selected.size)return;
    this.remember();
    for(const id of [...this.selected])this.physics.remove(id);
    this.setSelection([]);
  }
  drop(){
    const entries=this.getSelected();
    if(!entries.length)return;
    this.replayExit();
    const objects=entries.filter(e=>!e.data.fragment).map(e=>{
      const p=this.physics.read(e);
      return {...p,kind:'dynamic' as const,position:[p.position[0],p.position[1]+2+this.intensity*2,p.position[2]] as V3,
        linear:zero(),angular:zero(),sleeping:false};
    });
    if(this.replace(objects))this.play(true);
  }
  dispose(){
    this.disposed=true;cancelAnimationFrame(this.frame);
    this.eventHandlers.forEach(handler=>handler());
    this.render.dispose();this.physics.dispose();this.audio.dispose();
  }
}
