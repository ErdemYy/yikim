import * as T from 'three';
import { materialData } from '../model';
import type { MaterialId, Piece } from '../model';

const aom = new Set(['brick','stone']);
export class MaterialEngine {
  private loader = new T.TextureLoader();
  private textures = new Map<string,T.Texture>();
  private materials = new Map<string,[T.MeshPhysicalMaterial,T.MeshPhysicalMaterial]>();
  constructor(private anisotropy: number) {}

  map(id: string, type: string, repeat=1) {
    const key = [id,type,repeat].join('/');
    const cached = this.textures.get(key);
    if (cached) return cached;
    const texture = this.loader.load('/assets/materials/'+id+'/'+type+'.webp');
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.repeat.setScalar(repeat);
    texture.anisotropy=this.anisotropy;
    if (type==='color') texture.colorSpace=T.SRGBColorSpace;
    this.textures.set(key,texture);
    return texture;
  }
  get(id: MaterialId, style?: Piece['style'], variant=0) {
    const key=[id,style,variant].join(':');
    const existing=this.materials.get(key);
    if (existing) return existing;
    const color = new T.Color(style==='accent'?'#e6793c':style==='charcoal'?'#595c55':
      style==='light'?'#fff4dc':materialData[id].tint);
    color.multiplyScalar(1+variant*.068);
    const material=new T.MeshPhysicalMaterial({color,roughness:.86});
    if (id==='glass') {
      material.roughness=.125;
      material.metalness=.04;
      material.transmission=.78;
      material.thickness=.14;
      material.ior=1.48;
      material.clearcoat=.48;
      material.attenuationColor.set('#d3dfce');
      material.attenuationDistance=2;
    } else {
      material.map=this.map(id,'color');
      material.normalMap=this.map(id,'normal');
      material.normalScale.setScalar(id==='stone'?.6:id==='concrete'?1.15:.7);
      material.roughnessMap=this.map(id,'rough');
      if (aom.has(id)) material.aoMap=this.map(id,'ao');
      if (id==='metal') {
        material.metalness=.86;
        material.metalnessMap=this.map(id,'metal');
        material.roughness=.47;
        material.anisotropy=.62;
      }
      if (id==='ceramic') {
        material.roughness=.62;
        material.clearcoat=.46;
        material.clearcoatRoughness=.22;
      }
    }
    const inner = material.clone();
    if (id==='glass') {
      inner.transmission=.51;
      inner.roughness=.25;
    } else {
      inner.color.set(id==='wood'?'#e4b47e':id==='brick'?'#c97350':'#c8bbad');
      inner.map=this.map(id==='wood'?'wood':'stone','color');
      inner.normalMap=this.map(id==='wood'?'wood':'stone','normal');
      inner.normalScale.setScalar(1.1);
      inner.roughnessMap=null;
      inner.roughness=.94;
      inner.clearcoat=0;
    }
    const pair:[T.MeshPhysicalMaterial,T.MeshPhysicalMaterial]=[material,inner];
    this.materials.set(key,pair);
    return pair;
  }
  dispose() {
    for (const pairs of this.materials.values()) pairs.forEach(m=>m.dispose());
    for (const texture of this.textures.values()) texture.dispose();
  }
}
