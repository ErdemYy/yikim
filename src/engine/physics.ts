import Rapier from '@dimforge/rapier3d-compat';
import type { Collider, ColliderDesc, ImpulseJoint, RigidBody } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { clamp, materialData, uid } from '../model';
import type { Bond, Piece, Q4, V3 } from '../model';
import { fractureCells, randomFrom, solidPoints } from './fracture';
import type { Shard } from './fracture';

export const STEP = 1/60;
export const BODY_LIMIT = 320;
const q = (v: Q4) => ({x:v[0],y:v[1],z:v[2],w:v[3]});
const vec = (v: V3) => ({x:v[0],y:v[1],z:v[2]});
const arr = (v: { x:number;y:number;z:number }): V3 => [v.x,v.y,v.z];
let init: Promise<void> | undefined;
export const initPhysics = () => init ??= Rapier.init();
type Pose = { pos: Vector3; rot: Quaternion };
export type Entry = { data: Piece; body: RigidBody; collider: Collider; pose: Pose; last: Pose; shard?: Shard; immunity: number; speed: Vector3 };
export type Impact = { position: V3; power: number; material: Piece['material']; broken: boolean; movement?: 'scrape'|'roll' };
type ActiveBond = { spec: Bond; joint: ImpulseJoint };
const pose = (p: Piece): Pose => ({pos:new Vector3(...p.position),rot:new Quaternion(...p.rotation)});

export class PhysicsEngine {
  world: Rapier.World;
  private queue = new Rapier.EventQueue(true);
  entries = new Map<string,Entry>();
  private colliders = new Map<number,Entry>();
  private connections: ActiveBond[] = [];
  private shards = new Map<string,Shard[]>();
  private left = 0;
  private grab?: { entry: Entry; anchor: RigidBody; joint: ImpulseJoint; target: Vector3 };
  playing = false;
  time = 0;
  steps = 0;
  rate = 1;
  wind = new Vector3();
  added: (entry: Entry)=>void = () => {};
  removed: (id: string)=>void = () => {};
  impact: (event: Impact)=>void = () => {};
  contacts: V3[] = [];
  fault: ()=>void = () => {};

  constructor() {
    this.world = this.makeWorld(9.81);
  }
  private makeWorld(gravity: number) {
    const world = new Rapier.World({x:0,y:-gravity,z:0});
    world.timestep = STEP;
    world.integrationParameters.numSolverIterations = 8;
    world.integrationParameters.maxCcdSubsteps = 3;
    world.createCollider(Rapier.ColliderDesc.cuboid(250,.35,250).setTranslation(0,-.35,0)
      .setFriction(.9).setActiveEvents(Rapier.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(18));
    return world;
  }
  setGravity(value: number) {
    this.world.gravity.y = -clamp(value,-24,30);
    for (const {body} of this.entries.values()) if (body.isDynamic()) body.wakeUp();
  }
  get gravity() {return -this.world.gravity.y;}
  get bonds() {return this.connections.map(b=>b.spec);}
  get dynamicCount() {return [...this.entries.values()].filter(e=>e.body.isDynamic()).length;}

  shardFor(p: Piece) {
    if (!p.fragment) return undefined;
    const f = p.fragment;
    let shards = this.shards.get(f.source);
    if (!shards) {
      shards = fractureCells(f.source,f.shape,f.size,p.material);
      this.shards.set(f.source,shards);
    }
    return shards[f.index];
  }
  private colliderFor(p: Piece, shrink=1, shard?: Shard): ColliderDesc {
    const [x,y,z] = p.size.map(n=>n*shrink);
    if (shard) return Rapier.ColliderDesc.convexHull(shard.vertices) ?? Rapier.ColliderDesc.cuboid(x/2,y/2,z/2);
    if (p.shape==='sphere' && Math.max(x,y,z)-Math.min(x,y,z)<.001) return Rapier.ColliderDesc.ball(x/2);
    if (p.shape==='cylinder' && Math.abs(x-z)<.001) return Rapier.ColliderDesc.cylinder(y/2,x/2);
    if (['ramp','rock','module','sphere','cylinder'].includes(p.shape)) {
      const points = new Float32Array(solidPoints(p.shape,[x,y,z]).flatMap(p=>p.toArray()));
      return Rapier.ColliderDesc.convexHull(points) ?? Rapier.ColliderDesc.cuboid(x/2,y/2,z/2);
    }
    return Rapier.ColliderDesc.cuboid(x/2,y/2,z/2);
  }
  add(p: Piece): Entry | undefined {
    if (this.entries.size >= BODY_LIMIT || this.entries.has(p.id)) return;
    const shard = this.shardFor(p);
    const desc = p.kind==='dynamic'?Rapier.RigidBodyDesc.dynamic():p.kind==='fixed'?
      Rapier.RigidBodyDesc.fixed():Rapier.RigidBodyDesc.kinematicPositionBased();
    const body = this.world.createRigidBody(desc.setTranslation(...p.position).setRotation(q(p.rotation))
      .setLinearDamping(.06).setAngularDamping(.15).setLinvel(...p.linear).setAngvel(vec(p.angular))
      .setCcdEnabled(p.kind==='dynamic').setSleeping(!!p.sleeping));
    const material = materialData[p.material];
    const collider = this.world.createCollider(this.colliderFor(p,1,shard).setDensity(material.density)
      .setFriction(material.friction).setRestitution(material.rebound)
      .setActiveEvents(Rapier.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(22),body);
    const entry: Entry = {data:p,body,collider,pose:pose(p),last:pose(p),shard,immunity:this.steps+10,speed:new Vector3(...p.linear)};
    this.entries.set(p.id,entry);
    this.colliders.set(collider.handle,entry);
    this.added(entry);
    return entry;
  }
  overlaps(p: Piece, ignore = new Set<string>()) {
    const shape = this.colliderFor(p,.965,this.shardFor(p)).shape;
    const pos = vec(p.position);
    const rot = q(p.rotation);
    const intersections = (candidate: Collider) => candidate.intersectsShape(shape,pos,rot);
    const floor = this.world.getCollider(0);
    if (floor && intersections(floor)) return true;
    return [...this.entries.values()].some(e=>!ignore.has(e.data.id) && intersections(e.collider));
  }
  connect(spec: Bond) {
    const a = this.entries.get(spec.a);
    const b = this.entries.get(spec.b);
    if (!a || !b || a===b || this.connections.some(({spec:s})=>(s.a===spec.a&&s.b===spec.b)||(s.a===spec.b&&s.b===spec.a))) return false;
    const ap = new Vector3(...arr(a.body.translation()));
    const bp = new Vector3(...arr(b.body.translation()));
    const ar = a.body.rotation();
    const br = b.body.rotation();
    const ra = new Quaternion(ar.x,ar.y,ar.z,ar.w);
    const rb = new Quaternion(br.x,br.y,br.z,br.w).invert();
    const localOffset = ap.sub(bp).applyQuaternion(rb);
    const relative = rb.multiply(ra);
    const config = Rapier.JointData.fixed(vec([0,0,0]),q([0,0,0,1]),localOffset,relative);
    const joint = this.world.createImpulseJoint(config,a.body,b.body,true);
    joint.setContactsEnabled(false);
    this.connections.push({spec,joint});
    return true;
  }
  private releaseBonds(id: string, power: number) {
    this.connections = this.connections.filter(b=>{
      if ((b.spec.a!==id && b.spec.b!==id) || power<b.spec.threshold) return true;
      this.world.removeImpulseJoint(b.joint,true);
      return false;
    });
  }
  disconnect(ids: Set<string>) {
    for (const id of ids) this.releaseBonds(id,Infinity);
  }
  remove(id: string) {
    const entry = this.entries.get(id);
    if (!entry) return;
    if (this.grab?.entry===entry) this.endGrab();
    this.releaseBonds(id,Infinity);
    this.colliders.delete(entry.collider.handle);
    this.entries.delete(id);
    this.world.removeRigidBody(entry.body);
    this.removed(id);
  }
  clearDebris() {
    for (const [id,e] of this.entries) if (e.data.fragment) this.remove(id);
    this.disposeShards();
  }
  private disposeShards() {
    for (const shards of this.shards.values()) for (const shard of shards) shard.geometry.dispose();
    this.shards.clear();
  }
  snapshot() {
    return [...this.entries.values()].map(entry=>this.read(entry));
  }
  read(e: Entry): Piece {
    const rotation = e.body.rotation();
    return {...e.data,position:arr(e.body.translation()),rotation:[rotation.x,rotation.y,rotation.z,rotation.w],
      linear:arr(e.body.linvel()),angular:arr(e.body.angvel()),sleeping:e.body.isSleeping()};
  }
  replaceWorld(objects: Piece[], bonds: Bond[], gravity: number) {
    this.endGrab();
    for (const id of this.entries.keys()) this.removed(id);
    this.entries.clear();
    this.colliders.clear();
    this.connections=[];
    this.disposeShards();
    this.world.free();
    this.queue.clear();
    this.world=this.makeWorld(gravity);
    this.steps=0;
    this.time=0;
    this.left=0;
    this.contacts=[];
    this.wind.set(0,0,0);
    this.playing=false;
    for (const p of objects) this.add(p);
    for (const b of bonds) this.connect(b);
  }
  startGrab(entry: Entry, at: Vector3) {
    if (!entry.body.isDynamic()) return false;
    this.endGrab();
    const anchor=this.world.createRigidBody(Rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x,at.y,at.z));
    const local = at.clone().sub(entry.pose.pos).applyQuaternion(entry.pose.rot.clone().invert());
    const joint = this.world.createImpulseJoint(Rapier.JointData.spring(0,entry.body.mass()*95,entry.body.mass()*16,
      vec([0,0,0]),local),anchor,entry.body,true);
    this.grab={entry,anchor,joint,target:at.clone()};
    return true;
  }
  moveGrab(target: Vector3) {this.grab?.target.copy(target);}
  endGrab() {
    if (!this.grab) return;
    this.world.removeImpulseJoint(this.grab.joint,true);
    this.world.removeRigidBody(this.grab.anchor);
    this.grab=undefined;
  }
  impulse(e: Entry, direction: Vector3, intensity: number, point?: Vector3) {
    if (!e.body.isDynamic()) return;
    const force = direction.clone().normalize().multiplyScalar(intensity*e.body.mass());
    if (point) e.body.applyImpulseAtPoint(force,point,true);
    else e.body.applyImpulse(force,true);
  }
  hit(e: Entry, direction: Vector3, strength: number, point: Vector3) {
    const power=clamp(strength,0,1)*18;
    if (this.split(e,power,direction,point)) return;
    this.releaseBonds(e.data.id,power);
    this.impulse(e,direction,1.8+power*.38,point);
    this.impact({position:point.toArray(),power,material:e.data.material,broken:false});
  }
  private split(e: Entry, power: number, direction: Vector3, impactPoint: Vector3): boolean {
    const p = this.read(e);
    if (!p.breakable || p.fragment || ['metal'].includes(p.material) || power<materialData[p.material].threshold) return false;
    if (this.entries.size+9>BODY_LIMIT) return false;
    const shards = fractureCells(p.id,p.shape,p.size,p.material);
    if (shards.length<2) {
      for (const shard of shards) shard.geometry.dispose();
      return false;
    }
    this.shards.set(p.id,shards);
    this.remove(p.id);
    const random = randomFrom(p.id);
    const rotation = new Quaternion(...p.rotation);
    const origin = new Vector3(...p.position);
    const kick = clamp(power*.13,.7,3.8);
    shards.forEach((shard,index)=>{
      const offset = new Vector3(...shard.center).applyQuaternion(rotation);
      const localPush = offset.clone().normalize().multiplyScalar(.55+random()*.45).addScaledVector(direction,.7).multiplyScalar(kick);
      const velocity = new Vector3(...p.linear).add(new Vector3(...p.angular).cross(offset)).add(localPush);
      this.add({...p,id:uid(),name:'',fragment:{source:p.id,index,shape:p.shape,size:p.size},size:shard.size,
        position:offset.add(origin).toArray(),linear:velocity.toArray(), angular:p.angular,
        kind:'dynamic',breakable:false,sleeping:false});
    });
    this.impact({position:impactPoint.toArray(),power,material:p.material,broken:true});
    return true;
  }

  advance(dt: number) {
    if (!this.playing) return 1;
    this.left = Math.min(this.left+Math.min(dt,.095)*this.rate,STEP*10);
    while (this.left>=STEP) {
      this.step();
      this.left-=STEP;
    }
    return this.left/STEP;
  }
  step() {
    if (this.grab) {
      const {anchor,target}=this.grab;
      const delta=target.clone().sub(new Vector3(...arr(anchor.translation()))).clampLength(0,.24);
      anchor.setNextKinematicTranslation(delta.add(new Vector3(...arr(anchor.translation()))));
    }
    for (const e of this.entries.values()) {
      e.last.pos.copy(e.pose.pos);
      e.last.rot.copy(e.pose.rot);
      e.speed.fromArray(arr(e.body.linvel()));
      if (this.wind.lengthSq()>.01 && e.body.isDynamic()) {
        const scale=clamp(2.2/Math.cbrt(materialData[e.data.material].density*3+e.body.mass()),.1,1.5);
        e.body.applyImpulse(this.wind.clone().multiplyScalar(scale*STEP*e.body.mass()),true);
      }
    }
    this.world.step(this.queue);
    this.steps++;
    this.time+=STEP;
    this.contacts=[];
    for (const [id,e] of this.entries) {
      const p=e.body.translation();
      const r=e.body.rotation();
      if (![p.x,p.y,p.z,r.x,r.y,r.z,r.w].every(Number.isFinite) || Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>220) {
        e.body.setTranslation(vec(e.last.pos.toArray()),true);
        e.body.setRotation(e.last.rot,true);
        e.body.setLinvel(vec([0,0,0]),true);
        e.body.setAngvel(vec([0,0,0]),true);
        if (!Number.isFinite(p.x+p.y+p.z)) {this.remove(id); this.fault();}
        else e.body.sleep();
        continue;
      }
      e.pose.pos.set(p.x,p.y,p.z);
      e.pose.rot.set(r.x,r.y,r.z,r.w);
    }
    const events = new Map<Entry,{power:number;dir:Vector3;point:Vector3}>();
    const pointFrom = (a: number,b: number, fallback: Vector3) => {
      const point=fallback.clone();
      this.world.contactPair(this.world.getCollider(a),this.world.getCollider(b),manifold=>{
        if (manifold.numSolverContacts()) {
          const p=manifold.solverContactPoint(0);
          if(p)point.set(p.x,p.y,p.z);
        }
      });
      return point;
    };
    this.queue.drainContactForceEvents(event=>{
      const a=this.colliders.get(event.collider1());
      const b=this.colliders.get(event.collider2());
      if (!a && !b) return;
      const e=(a??b)!;
      const relative=(a?.speed.clone()??new Vector3()).sub(b?.speed??new Vector3());
      const magnitude=event.totalForceMagnitude()*STEP;
      if (this.contacts.length<80) this.contacts.push(pointFrom(event.collider1(),event.collider2(),e.pose.pos).toArray());
      if (relative.lengthSq()<1.18 || magnitude<.18) {
        if(this.steps%15===0&&magnitude>.045&&relative.lengthSq()>.32&&Math.abs(relative.y)<.35){
          const surface=[a,b].find(body=>body?.data.material==='metal'||body?.data.material==='stone');
          if(surface)this.impact({position:surface.pose.pos.toArray(),power:1.4,material:surface.data.material,
            broken:false,movement:surface.data.material==='metal'?'scrape':'roll'});
        }
        return;
      }
      const point=pointFrom(event.collider1(),event.collider2(),e.pose.pos);
      for (const target of [a,b]) {
        if (!target || target.immunity>this.steps) continue;
        const mass=target.body.isDynamic()?target.body.mass():.9;
        const power=magnitude/Math.max(.34,Math.sqrt(mass))*2.25;
        if ((events.get(target)?.power??0)>=power) continue;
        const dir=relative.clone().normalize().multiplyScalar(target===a?-1:1);
        events.set(target,{power,dir,point});
      }
    });
    let count=0;
    for (const [e,event] of [...events].sort((a,b)=>b[1].power-a[1].power)) {
      if (count++>=7) break;
      this.releaseBonds(e.data.id,event.power);
      if (!this.split(e,event.power,event.dir,event.point) && event.power>1.7) {
        this.impact({position:event.point.toArray(),power:event.power,material:e.data.material,broken:false});
      }
    }
  }
  dispose() {
    this.endGrab();
    this.disposeShards();
    this.queue.free();
    this.world.free();
  }
}
