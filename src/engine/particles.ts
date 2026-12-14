import * as T from 'three';
import { clamp, materialData } from '../model';
import type { Preferences } from '../model';
import type { Impact } from './physics';
import vert from './dust.vert.glsl?raw';
import frag from './dust.frag.glsl?raw';

const DUST_MAX=780;
const CHIP_MAX=530;
type Dust={p:T.Vector3;v:T.Vector3;life:number;age:number;size:number;seed:number;color:T.Color};
type Chip={p:T.Vector3;v:T.Vector3;age:number;life:number;spin:T.Vector3;size:number;color:T.Color};
export class ParticleEngine {
  readonly group=new T.Group();
  private geometry=new T.BufferGeometry();
  private shader=new T.ShaderMaterial({vertexShader:vert,fragmentShader:frag,transparent:true,depthWrite:false,
    uniforms:{viewport:{value:700},lightTint:{value:new T.Color('#e7ddca')}}});
  private dots=new T.Points(this.geometry,this.shader);
  private mesh=new T.InstancedMesh(new T.TetrahedronGeometry(1),
    new T.MeshStandardMaterial({color:'#ffffff',roughness:.78}),CHIP_MAX);
  private dust:Dust[]=[];
  private chips:Chip[]=[];
  private positions=new Float32Array(DUST_MAX*3);
  private colors=new Float32Array(DUST_MAX*3);
  private sizes=new Float32Array(DUST_MAX);
  private seeds=new Float32Array(DUST_MAX);
  private opacity=new Float32Array(DUST_MAX);
  private instance=new T.Object3D();
  constructor() {
    this.geometry.setAttribute('position',new T.BufferAttribute(this.positions,3).setUsage(T.DynamicDrawUsage));
    this.geometry.setAttribute('tint',new T.BufferAttribute(this.colors,3).setUsage(T.DynamicDrawUsage));
    this.geometry.setAttribute('extent',new T.BufferAttribute(this.sizes,1).setUsage(T.DynamicDrawUsage));
    this.geometry.setAttribute('opacity',new T.BufferAttribute(this.opacity,1).setUsage(T.DynamicDrawUsage));
    this.geometry.setAttribute('seed',new T.BufferAttribute(this.seeds,1).setUsage(T.DynamicDrawUsage));
    this.dots.frustumCulled=this.mesh.frustumCulled=false;
    this.dots.renderOrder=4;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.geometry.setDrawRange(0,0);
    this.mesh.count=0;
    this.group.add(this.dots,this.mesh);
  }
  emit(e:Impact,p:Preferences) {
    const quality={economy:.28,balanced:.6,high:1,ultra:1.28}[p.quality];
    const reduction=p.reduced?.37:1;
    const style=e.material;
    const color=new T.Color(materialData[style].dust);
    const strength=clamp(e.power*.1,.23,2.2);
    const cloudCount=Math.min(DUST_MAX-this.dust.length,Math.round((e.broken?22:5)*p.dust*quality*reduction*strength));
    const chipCount=Math.min(CHIP_MAX-this.chips.length,Math.round((e.broken?23:3)*p.particles*quality*reduction*strength));
    for(let i=0;i<cloudCount;i++) {
      const angle=Math.random()*Math.PI*2;
      const radial=.3+Math.random()*.95;
      const v=new T.Vector3(Math.sin(angle)*radial,.14+Math.random()*.63,Math.cos(angle)*radial).multiplyScalar(strength);
      const seed=Math.random();
      this.dust.push({p:new T.Vector3(...e.position).addScaledVector(v,Math.random()*.22),v,
        age:0,life:1.25+Math.random()*2.1,size:.33+seed*.64,seed,color:color.clone().multiplyScalar(.6+seed*.58)});
    }
    for(let i=0;i<chipCount;i++){
      const v=new T.Vector3(Math.random()-.5,.38+Math.random()*.72,Math.random()-.5).multiplyScalar(3*strength);
      this.chips.push({p:new T.Vector3(...e.position).addScaledVector(v,.035),v,age:0,
        life:.55+Math.random()*1.75,spin:new T.Vector3(Math.random()*7,Math.random()*7,Math.random()*7),
        size:(.018+Math.random()*.06)*(e.broken?1.45:1),
        color:style==='glass'&&i%3===0?new T.Color('#e5e4c7').multiplyScalar(1.8):color.clone().multiplyScalar(.55+Math.random()*.75)});
    }
  }
  update(dt:number,gravity:number,wind:T.Vector3,pixels:number){
    this.shader.uniforms.viewport.value=pixels;
    this.dust=this.dust.filter(d=>(d.age+=dt)<d.life);
    this.chips=this.chips.filter(c=>(c.age+=dt)<c.life);
    this.dust.forEach((d,i)=>{
      const t=d.age/d.life;
      d.v.multiplyScalar(Math.exp(-dt*1.38)).addScaledVector(wind,dt*.3);
      d.p.addScaledVector(d.v,dt);
      d.p.y=Math.max(.07,d.p.y+dt*.1);
      this.positions.set(d.p.toArray(),i*3);
      this.colors.set(d.color.toArray(),i*3);
      this.sizes[i]=d.size*(.68+t*2.95);
      this.opacity[i]=Math.min(1,t*17)*(1-t)**1.7*.245;
      this.seeds[i]=d.seed;
    });
    this.chips.forEach((c,i)=>{
      c.v.y-=gravity*dt;
      c.p.addScaledVector(c.v,dt).addScaledVector(wind,dt*.07);
      if(c.p.y<c.size){c.p.y=c.size;c.v.y=Math.abs(c.v.y)*.24;c.v.x*=.71;c.v.z*=.71;}
      const size=c.size*Math.min(1,(c.life-c.age)*6);
      this.instance.position.copy(c.p);
      this.instance.rotation.set(c.spin.x*c.age,c.spin.y*c.age,c.spin.z*c.age);
      this.instance.scale.set(size,size*.65,size*1.22);
      this.instance.updateMatrix();
      this.mesh.setMatrixAt(i,this.instance.matrix);
      this.mesh.setColorAt(i,c.color);
    });
    this.geometry.setDrawRange(0,this.dust.length);
    for(const attr of Object.values(this.geometry.attributes)) attr.needsUpdate=true;
    this.mesh.count=this.chips.length;
    this.mesh.instanceMatrix.needsUpdate=true;
    if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;
  }
  clear(){this.dust=[];this.chips=[];this.geometry.setDrawRange(0,0);this.mesh.count=0;}
  dispose(){this.geometry.dispose();this.shader.dispose();this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose();}
}
