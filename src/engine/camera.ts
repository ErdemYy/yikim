import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { defaultShot } from '../model';
import type { CameraMode, Shot } from '../model';

export class CameraEngine {
  readonly camera=new T.PerspectiveCamera(31,1,.09,520);
  readonly orbit:OrbitControls;
  mode:CameraMode='orbit';
  private keys=new Set<string>();
  private target?:T.Vector3;
  private shake=0;
  private phase=0;
  private dragging=false;
  private navigating=true;
  private origin:Shot=defaultShot();
  private yaw=0;
  private pitch=0;
  private removers:(()=>void)[]=[];
  sensitivity=.8;
  reduced=false;
  shakeEnabled=false;
  constructor(private dom:HTMLElement){
    this.orbit=new OrbitControls(this.camera,dom);
    this.orbit.enableDamping=true;
    this.orbit.dampingFactor=.11;
    this.orbit.minDistance=1.6;
    this.orbit.maxDistance=48;
    this.orbit.maxPolarAngle=Math.PI*.49;
    this.orbit.minPolarAngle=.075;
    this.orbit.mouseButtons={LEFT:null,MIDDLE:T.MOUSE.PAN,RIGHT:T.MOUSE.ROTATE};
    this.orbit.touches={ONE:T.TOUCH.ROTATE,TWO:T.TOUCH.DOLLY_PAN};
    this.restore(this.origin);
    const form=(event:Event)=>event.target instanceof HTMLElement&&!!event.target.closest('input, select, textarea, [contenteditable]');
    const down=(event:KeyboardEvent)=>{if(!form(event))this.keys.add(event.code);};
    const up=(event:KeyboardEvent)=>this.keys.delete(event.code);
    const release=()=>{this.dragging=false;};
    const blur=()=>{this.keys.clear();release();};
    const press=(event:PointerEvent)=>{if(this.mode==='free'&&event.button===2&&this.navigating)this.dragging=true;};
    const move=(event:PointerEvent)=>{
      if(!this.dragging||this.mode!=='free')return;
      this.yaw-=event.movementX*.0027*this.sensitivity;
      this.pitch=T.MathUtils.clamp(this.pitch-event.movementY*.0027*this.sensitivity,-1.48,1.48);
      this.camera.rotation.set(this.pitch,this.yaw,0,'YXZ');
    };
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);
    window.addEventListener('blur',blur);window.addEventListener('pointerup',release);
    dom.addEventListener('pointerdown',press);window.addEventListener('pointermove',move);
    this.removers.push(()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);
      window.removeEventListener('blur',blur);window.removeEventListener('pointerup',release);
      dom.removeEventListener('pointerdown',press);window.removeEventListener('pointermove',move);});
  }
  setNavigation(enabled:boolean){this.navigating=enabled;this.orbit.enabled=enabled&&this.mode==='orbit';}
  setMode(mode:CameraMode){
    if(this.mode===mode)return;
    this.mode=mode;
    this.dragging=false;
    const rotation=new T.Euler().setFromQuaternion(this.camera.quaternion,'YXZ');
    this.yaw=rotation.y;this.pitch=rotation.x;
    if(mode==='orbit'||mode==='cinema'||mode==='debris') {
      const offset=this.camera.position.clone().sub(this.orbit.target);
      if(offset.length()<.9)this.orbit.target.copy(this.camera.position).addScaledVector(this.camera.getWorldDirection(new T.Vector3()),4);
    }
    this.setNavigation(this.navigating);
  }
  restore(shot:Shot){
    this.origin=structuredClone(shot);
    this.target=undefined;
    this.camera.position.set(...shot.position);
    this.orbit.target.set(...shot.target);
    this.camera.lookAt(this.orbit.target);
    this.orbit.update();
    this.setMode(shot.mode);
  }
  reset(){this.restore(this.origin);}
  lookAt(point:T.Vector3){this.target=point.clone();}
  jolt(power:number){if(this.shakeEnabled&&!this.reduced)this.shake=Math.min(.11,power*.0025);}
  read():Shot{
    const target=this.mode==='free'||this.mode==='fixed'?
      this.camera.getWorldDirection(new T.Vector3()).multiplyScalar(6).add(this.camera.position):this.orbit.target;
    return {position:this.camera.position.toArray(),target:target.toArray(),mode:this.mode};
  }
  frame(dt:number,follow?:T.Vector3){
    const damp=1-Math.exp(-dt*6);
    this.orbit.rotateSpeed=this.sensitivity;
    this.orbit.zoomSpeed=this.sensitivity;
    if(this.target){
      if(this.mode==='fixed'||this.mode==='free')this.setMode('orbit');
      const shift=this.target.clone().sub(this.orbit.target).multiplyScalar(this.reduced?1:damp);
      this.camera.position.add(shift);this.orbit.target.add(shift);
      if(this.orbit.target.distanceToSquared(this.target)<.0001)this.target=undefined;
    }
    if(this.mode==='free'&&this.navigating){
      const view=this.camera.getWorldDirection(new T.Vector3());
      const side=view.clone().cross(new T.Vector3(0,1,0)).normalize();
      const move=new T.Vector3();
      if(this.keys.has('KeyW'))move.add(view);
      if(this.keys.has('KeyS'))move.sub(view);
      if(this.keys.has('KeyD'))move.add(side);
      if(this.keys.has('KeyA'))move.sub(side);
      if(this.keys.has('KeyE'))move.y++;
      if(this.keys.has('KeyQ'))move.y--;
      this.camera.position.addScaledVector(move.normalize(),dt*(this.keys.has('ShiftLeft')?12:4.8)*this.sensitivity);
      this.camera.position.clamp(new T.Vector3(-60,.25,-60),new T.Vector3(60,55,60));
    }else if(this.mode==='cinema'||this.mode==='debris'){
      if(follow){
        const shift=follow.clone().sub(this.orbit.target).multiplyScalar(damp*(this.mode==='debris'?1:.45));
        this.orbit.target.add(shift);
        this.camera.position.add(shift);
        if(this.mode==='debris'){
          const difference=this.camera.position.clone().sub(this.orbit.target);
          const next=difference.clone().setLength(3.5);
          this.camera.position.addScaledVector(next.sub(difference),damp*.65);
        }
      }
      if(!this.reduced&&this.mode==='cinema')this.camera.position.sub(this.orbit.target)
        .applyAxisAngle(new T.Vector3(0,1,0),-.084*dt).add(this.orbit.target);
      this.camera.lookAt(this.orbit.target);
    }else if(this.mode==='orbit'){
      if(this.keys.has('KeyQ'))this.orbit.rotateLeft(dt*.75);
      if(this.keys.has('KeyE'))this.orbit.rotateLeft(-dt*.75);
      this.orbit.update();
    }
    this.phase+=dt*47;
    this.shake*=Math.exp(-dt*11);
  }
  applyShake(){
    const amount=this.shake;
    const offset=new T.Vector3(Math.cos(this.phase)*amount,Math.sin(this.phase*.81)*amount*.51,0);
    this.camera.position.add(offset);
    return ()=>this.camera.position.sub(offset);
  }
  dispose(){this.orbit.dispose();this.removers.forEach(remove=>remove());}
}
