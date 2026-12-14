import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { dayLight } from '../model';
import type { Environment, LightSettings, V3 } from '../model';
import type { MaterialEngine } from './materials';
import { randomFrom } from './fracture';

export const lightPresets = {
  natural:dayLight,
  warm:{key:4.0,ambient:.53,temperature:3750,angle:55},
  cold:{key:3.1,ambient:.82,temperature:8800,angle:31},
  studio:{key:2.65,ambient:1.24,temperature:6000,angle:36},
  dramatic:{key:4.65,ambient:.26,temperature:6600,angle:74},
};
const palette: Record<Environment,{back:string;floor:string;wall:string;steel:string;sky:string;fog:number}> = {
  industrial:{back:'#262a28',floor:'#8c877d',wall:'#41413b',steel:'#383a36',sky:'#a9a69a',fog:.023},
  outdoor:{back:'#b6b48e',floor:'#a29a85',wall:'#778361',steel:'#595d4d',sky:'#e8d5af',fog:.018},
  white:{back:'#c4c3b9',floor:'#c9c8b9',wall:'#c1bfb6',steel:'#9ea19a',sky:'#fff3dd',fog:.016},
  night:{back:'#141918',floor:'#625c52',wall:'#292d2a',steel:'#252824',sky:'#647b82',fog:.033},
};

function kelvin(value: number) {
  const t=value/100;
  const r=t<=66?255:329.6987*(t-60)**-.1332;
  const g=t<=66?99.4708*Math.log(t)-161.1196:288.1222*(t-60)**-.0755;
  const b=t>=66?255:t<=19?0:138.5177*Math.log(t-10)-305.0448;
  return new T.Color().setRGB(Math.min(255,r)/255,Math.max(0,Math.min(255,g))/255,Math.max(0,Math.min(255,b))/255,T.SRGBColorSpace);
}
function markings() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const context=canvas.getContext('2d')!;
  const rand=randomFrom('paint');
  context.strokeStyle='rgba(216,201,174,.55)';
  context.lineWidth=1.6;
  for(let i=0;i<=8;i++) {
    const offset=32+i*120;
    context.beginPath(); context.moveTo(offset,32); context.lineTo(offset,992);context.stroke();
    context.beginPath(); context.moveTo(32,offset); context.lineTo(992,offset);context.stroke();
  }
  context.strokeStyle='rgba(238,137,67,.9)';
  context.lineWidth=5;
  for (const [x,y,a,b] of [[34,34,1,1],[990,34,-1,1],[990,990,-1,-1],[34,990,1,-1]]) {
    context.beginPath();context.moveTo(x+a*63,y);context.lineTo(x,y);context.lineTo(x,y+b*63);context.stroke();
  }
  context.fillStyle='rgba(213,193,159,.72)';
  context.font='600 34px monospace';
  context.fillText('Y / 01',58,936);
  context.font='14px monospace';
  context.fillText('TEST AREA',60,958);
  context.globalCompositeOperation='destination-out';
  for(let i=0;i<9500;i++) {
    context.globalAlpha=rand()*.84;
    context.fillRect(rand()*1024,rand()*1024,1+rand()*7,1+rand()*3);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}
function wallType(text: string, sub: string) {
  const canvas=document.createElement('canvas');canvas.width=700;canvas.height=320;
  const context=canvas.getContext('2d')!;
  context.fillStyle='#bcb5a4';
  context.font='900 207px Arial';context.fillText(text,18,216);
  context.font='600 26px monospace';context.fillText(sub,27,263);
  context.strokeStyle='#9c795b';context.lineWidth=5;context.strokeRect(28,286,300,3);
  context.globalCompositeOperation='destination-out';
  const rand=randomFrom(text);
  for(let i=0;i<6500;i++){context.globalAlpha=rand()*.72;context.fillRect(rand()*700,rand()*320,1+rand()*6,2);}
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

export class LightingEngine {
  private objects = new T.Group();
  private key = new T.DirectionalLight('#fff3dc',3);
  private fill = new T.HemisphereLight('#ddd9c7','#302921',.7);
  private bounce = new T.DirectionalLight('#c7d9e4',.4);
  private floor: T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>;
  private floorPaint: T.Mesh;
  private disposable = new Set<T.BufferGeometry|T.Material|T.Texture>();
  private hdri?: T.DataTexture;
  private disposed = false;
  current: Environment = 'industrial';

  constructor(private scene: T.Scene, private materials: MaterialEngine) {
    this.key.castShadow=true;
    const camera=this.key.shadow.camera;
    camera.left=camera.bottom=-9;camera.right=camera.top=9;camera.near=.3;camera.far=45;
    this.key.shadow.mapSize.set(1024,1024);
    this.key.shadow.normalBias=.023;this.key.shadow.bias=-.00014;this.key.shadow.radius=2.8;
    this.bounce.position.set(7,4,-5);
    const floorGeometry=new T.PlaneGeometry(500,500);
    const uv=floorGeometry.getAttribute('uv');
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*115,uv.getY(i)*115);
    this.floor=new T.Mesh(floorGeometry,new T.MeshStandardMaterial({
      map:materials.map('concrete','color'),normalMap:materials.map('concrete','normal'),
      roughnessMap:materials.map('concrete','rough'),roughness:.95,color:'#90877b',normalScale:new T.Vector2(.72,.72),
    }));
    this.floor.rotateX(-Math.PI/2);this.floor.receiveShadow=true;
    this.floorPaint=new T.Mesh(new T.PlaneGeometry(13.4,13.4),new T.MeshStandardMaterial({
      map:markings(),transparent:true,opacity:.69,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,roughness:.94,
    }));
    this.floorPaint.position.y=.007;this.floorPaint.rotateX(-Math.PI/2);this.floorPaint.receiveShadow=true;
    this.scene.add(this.floor,this.floorPaint,this.objects,this.key,this.key.target,this.fill,this.bounce);
    new HDRLoader().load('/assets/environments/studio.hdr', texture=>{
      if(this.disposed){texture.dispose();return;}
      this.hdri=texture;texture.mapping=T.EquirectangularReflectionMapping;
      scene.environment=texture;
    });
  }
  quality(shadows: number) {
    this.key.castShadow=shadows>0;
    const side=shadows>=3?2048:shadows>=2?1536:1024;
    if (this.key.shadow.mapSize.x!==side) {
      this.key.shadow.map?.dispose();this.key.shadow.map=null;
      this.key.shadow.mapSize.set(side,side);
    }
  }
  tune(settings: LightSettings) {
    this.key.color.copy(kelvin(settings.temperature));
    const angle=settings.angle*Math.PI/180;
    this.key.position.set(-Math.sin(angle)*11,10,Math.cos(angle)*8);
    this.key.intensity=settings.key;
    this.fill.intensity=settings.ambient;
    this.bounce.intensity=settings.ambient*.62;
    this.scene.environmentIntensity=settings.ambient*.39;
  }
  setEnvironment(id: Environment) {
    this.current=id;
    this.objects.clear();
    for (const d of this.disposable) d.dispose();
    this.disposable.clear();
    const colors=palette[id];
    this.scene.background=new T.Color(colors.back);
    this.scene.fog=new T.FogExp2(colors.back,colors.fog);
    this.floor.material.color.set(colors.floor);
    this.fill.color.set(colors.sky);
    const material=(color:string,roughness=.8,metalness=0)=> {
      const m=new T.MeshStandardMaterial({color,roughness,metalness});
      this.disposable.add(m);return m;
    };
    const steel=material(colors.steel,.67,.35);
    const trim=material(id==='white'?'#aeb3b1':'#5c5950',.75,.22);
    const dark=material(id==='white'?'#93958a':'#222420',.84,.18);
    const wall=material(colors.wall,.9);
    wall.map=this.materials.map('concrete','color');
    wall.normalMap=this.materials.map('concrete','normal');
    wall.normalScale.setScalar(.42);
    const emissive=new T.MeshBasicMaterial({color:id==='night'?'#a9bfbd':'#d6d2b8'});
    this.disposable.add(emissive);
    const box=(size:V3,position:V3,m:T.Material, cast=false)=>{
      const geometry=new T.BoxGeometry(...size);
      if (m===wall) {
        const uv=geometry.getAttribute('uv');
        for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*Math.max(.8,Math.max(size[0],size[2])/2.8),uv.getY(i)*size[1]/2.8);
      }
      const mesh=new T.Mesh(geometry,m);
      mesh.position.set(...position);
      mesh.receiveShadow=true;
      mesh.castShadow=cast;
      this.disposable.add(geometry);
      this.objects.add(mesh);return mesh;
    };
    if(id==='outdoor') {
      const sky=new Sky();sky.scale.setScalar(430);
      sky.material.uniforms.turbidity.value=5;
      sky.material.uniforms.rayleigh.value=1.55;
      sky.material.uniforms.sunPosition.value.set(-.58,.52,-.42);
      this.objects.add(sky);this.disposable.add(sky.geometry);this.disposable.add(sky.material);
      const rand=randomFrom('quarry');
      const soil=material('#756d53',.94);
      for(let i=0;i<16;i++){
        const x=(i-8)*7;
        const hill=box([9+rand()*6,1.5+rand()*4,13],[x,-1.8,-27-rand()*6],soil);
        hill.rotation.z=(rand()-.5)*.45;
      }
      for(let i=-4;i<=4;i++) box([2.05,.37,.48],[i*2.25,.19,-8.6],wall);
      return;
    }
    box([38,11.5,.36],[0,5.75,-11.85],wall);
    box([.40,11.5,28],[-12,5.75,-1.8],wall);
    box([38,.38,28],[0,11.35,-1.8],dark);
    box([39,.48,.42],[0,.24,-11.55],steel);
    box([.44,.48,28],[-11.75,.24,-2],steel);
    for(let x=-11;x<=15;x+=4.2){
      box([.29,11.3,.61],[x,5.65,-11.28],steel);
      box([.59,.26,.67],[x,.13,-11.02],trim);
      box([.46,.38,26],[x,10.25,-.8],steel);
      box([.58,.21,26],[x,9.94,-.8],trim);
      if(id!=='white') {
        for(let i=0;i<8;i++){
          const rib=box([.13,.20,2.1],[x,10.56,-10+i*2.8],steel);
          rib.rotation.x=i%2===0?.29:-.29;
        }
      }
    }
    for (let z=-10;z<12;z+=4.5){
      box([.66,11.2,.26],[-11.57,5.6,z],steel);
      box([32,.35,.28],[2,9.4,z],steel);
      if(z%2) box([7.5,.13,.42],[-2,9.14,z-.3],emissive);
    }
    if(id==='white'){
      for(const x of [-6,0,6]) box([3.8,.13,4.6],[x,8.7,-3.4],emissive);
    } else {
      for(const x of [-8.6,-4.4,-.2,4,8.2,12.4]) {
        box([3.47,1.83,.17],[x,7.48,-11.57],dark);
        box([3.27,1.59,.05],[x,7.48,-11.44],emissive);
        for(const delta of [-1.08,0,1.08]) box([.074,1.65,.082],[x+delta,7.48,-11.4],steel);
        box([3.35,.08,.084],[x,7.52,-11.39],steel);
      }
      box([28,.14,.25],[1,4.42,-11.3],dark);
      box([28,.08,.25],[1,4.15,-11.24],trim);
      const shutter=box([4.8,4.54,.25],[-6.0,2.29,-11.5],dark);
      shutter.receiveShadow=true;
      for(let i=0;i<22;i++) box([4.52,.052,.07],[-6.0,.22+i*.191,-11.34],trim);
      const sign=new T.Mesh(new T.PlaneGeometry(6.4,2.93),new T.MeshBasicMaterial({map:wallType('01','Y I K I M  /  S T U D I O'),transparent:true,depthWrite:false,opacity:.69}));
      sign.position.set(3.55,2.87,-11.60);
      this.disposable.add(sign.geometry);this.disposable.add(sign.material);this.disposable.add(sign.material.map!);this.objects.add(sign);
      const housing=material('#58574c',.63,.36);
      const safety=material('#a46336',.87,.16);
      for(const z of [-8.1,-3.7,.7]){
        box([.098,1.22,3.29],[-11.71,6.0,z],dark);
        box([.057,1.07,3.11],[-11.64,6.0,z],emissive);
        for(const delta of [-1.02,0,1.02])box([.074,1.08,.068],[-11.59,6,z+delta],steel);
      }
      for(const x of [-9.8,9.1]){
        box([1.12,1.55,.6],[x,.78,-10.96],housing);
        box([1.06,.06,.62],[x,.25,-10.91],dark);
        box([1.06,.06,.62],[x,1.42,-10.91],dark);
        for(let vent=0;vent<6;vent++)box([.66,.025,.054],[x,.82+vent*.065,-10.634],dark);
        box([.14,.25,.035],[x+.3,.58,-10.64],safety);
      }
      for (const x of [-5.5,5.5]){
        const light=new T.PointLight(id==='night'?'#ffc283':'#ffe0b1',id==='night'?102:16,19,2);
        light.position.set(x,4,-7.9);this.objects.add(light);
        box([.44,.09,.35],[x,4.58,-10.83],emissive);
      }
    }
    const rand=randomFrom(id+'details');
    for(let i=0;i<16;i++){
      const x=(rand()-.45)*21,z=-8.4+rand()*1.35;
      if(i%3===0){
        box([.89,.49,.88],[x,.245,z],dark);
        box([.91,.09,.91],[x,.52,z],steel);
      }else{
        box([.5,.14,.75],[x,.07,z],wall).rotation.y=rand()*.5;
      }
    }
  }
  dispose(){
    this.disposed=true;
    this.key.shadow.dispose();
    this.hdri?.dispose();
    for(const d of this.disposable) d.dispose();
    this.floor.geometry.dispose();this.floor.material.dispose();
    this.floorPaint.geometry.dispose();
    const m=this.floorPaint.material as T.MeshStandardMaterial;m.map?.dispose();m.dispose();
  }
}
