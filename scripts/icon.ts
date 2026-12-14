import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MaterialEngine } from '../src/engine/materials';
import { fractureCells } from '../src/engine/fracture';
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(1024,1024);
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.13;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFShadowMap;
document.body.append(renderer.domElement);
const scene=new T.Scene();
const camera=new T.PerspectiveCamera(28,1,.1,30);
camera.position.set(4.6,3.6,6.3);
camera.lookAt(.06,.92,0);
const env=await new HDRLoader().loadAsync('/assets/environments/studio.hdr');
env.mapping=T.EquirectangularReflectionMapping;
scene.environment=env;
scene.environmentIntensity=.38;

const materials=new MaterialEngine(8);
const [concrete,inner]=materials.get('concrete', 'light');
inner.color.set('#b7a68d');
const shards=fractureCells('yikim-brand-edition','cube',[1.64,1.64,1.64],'concrete');
const core=new T.Group();
core.position.set(-.14,.93,0);
scene.add(core);
shards.forEach((shard,index)=>{
  const mesh=new T.Mesh(shard.geometry,[concrete,inner]);
  const center=new T.Vector3(...shard.center);
  mesh.position.copy(center).multiplyScalar(1.045);
  if(index===3||index===5||index===6){
    const amount=index===3?.43:index===5?.28:.19;
    mesh.position.addScaledVector(center.clone().normalize(),amount);
    mesh.rotation.set((index-4)*.085,index*.042,-index*.059);
  }
  mesh.castShadow=mesh.receiveShadow=true;
  core.add(mesh);
});
core.rotation.y=.15;
const floor=new T.Mesh(new T.PlaneGeometry(120,120),new T.MeshStandardMaterial({color:'#1b1c1b',roughness:.88}));
floor.rotation.x=-Math.PI/2;
floor.receiveShadow=true;
scene.add(floor);
scene.background=new T.Color('#20211e');
scene.add(new T.HemisphereLight('#a4a89d','#252016',.9));
const key=new T.DirectionalLight('#ece7d9',3.4);
key.position.set(-4,6,5);
key.castShadow=true;
key.shadow.mapSize.set(2048,2048);
key.shadow.camera.left=key.shadow.camera.bottom=-3;
key.shadow.camera.right=key.shadow.camera.top=3;
key.shadow.normalBias=.018;
scene.add(key);
const rim=new T.PointLight('#ff7738',17,10,2);
rim.position.set(2,.8,-1.3);scene.add(rim);
const fractureLight=new T.PointLight('#ff7839',1.1,2.4,2);
fractureLight.position.set(.36,.96,.92);scene.add(fractureLight);
let draws=0;
function frame(){
  renderer.render(scene,camera);
  if(++draws===16)document.body.dataset.ready='true';
  if(draws<32)requestAnimationFrame(frame);
}
frame();
