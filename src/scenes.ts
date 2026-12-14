import { Euler, Quaternion } from 'three';
import { dayLight, defaultShot, stableRotation, uid, zero } from './model';
import type { Bond, MaterialId, Piece, SceneFile, Shape, V3 } from './model';
import { randomFrom } from './engine/fracture';

export const presets = ['intro','domino','collision','gravity','glass','wood','rubble','empty'] as const;
export const structures = ['tower','wall','woodTower','pavilion','bridge','dominoWall','sculpture','ceramics','balance'] as const;
export type Preset = typeof presets[number];
export type Structure = typeof structures[number];
export const catalog: Record<Shape, { size: V3; material: MaterialId }> = {
  block:{size:[1.45,.55,.83],material:'concrete'}, cube:{size:[.9,.9,.9],material:'concrete'},
  beam:{size:[2.4,.26,.36],material:'wood'}, sphere:{size:[.9,.9,.9],material:'metal'},
  cylinder:{size:[.76,1.04,.76],material:'concrete'}, panel:{size:[1.2,1,.22],material:'wood'},
  ramp:{size:[1.8,.65,1.2],material:'concrete'}, brick:{size:[.78,.32,.46],material:'brick'},
  glass:{size:[1.35,1.55,.095],material:'glass'}, metal:{size:[1,.45,.65],material:'metal'},
  rock:{size:[1,.75,.95],material:'stone'}, module:{size:[.92,.78,.92],material:'ceramic'},
};
export function piece(shape: Shape, position: V3, fields: Partial<Piece> = {}): Piece {
  return {
    id:uid(), name:'', shape, size:[...catalog[shape].size], material:catalog[shape].material, position,
    rotation:stableRotation(), linear:zero(),angular:zero(),kind:'dynamic',breakable:true,...fields,
  };
}
const turn = (yaw: number, pitch=0, roll=0) => new Quaternion().setFromEuler(new Euler(pitch,yaw,roll)).toArray();
export function structure(id: Structure, origin: V3 = [0,0,0]) {
  const pieces: Piece[] = [];
  const bonds: Bond[] = [];
  let previous: Piece[] = [];
  const add = (shape: Shape, pos: V3, options: Partial<Piece> = {}) => {
    const entry = piece(shape,[pos[0]+origin[0],pos[1]+origin[1],pos[2]+origin[2]],options);
    pieces.push(entry);
    return entry;
  };
  if (id==='tower' || id==='woodTower') {
    const wood = id==='woodTower';
    const layers = wood ? 13 : 10;
    const h = wood ? .27 : .48;
    for (let row=0;row<layers;row++) {
      const yaw = row%2===0 ? 0 : Math.PI/2;
      const batch: Piece[] = [];
      for (let col=0;col<3;col++) {
        const gap = (col-1)*(wood?.53:.84);
        const accent = !wood && ((col===2 && (row===2 || row===7)) || (col===0 && row===4));
        batch.push(add(wood?'beam':'block',[
          gap*Math.sin(yaw),h/2+row*(h+.009),gap*Math.cos(yaw),
        ],{
          size:[wood?1.72:2.66,h,wood?.51:.817], material:wood?'wood':'concrete',
          rotation:turn(yaw), style:accent?'accent':!wood && (row===0 || row===8&&col!==2 || row===5&&col===1)?'charcoal':undefined,
        }));
      }
      if (previous[1] && row%3===1) bonds.push({a:previous[1].id,b:batch[1].id,threshold:wood?7:11});
      previous = batch;
    }
  } else if (id==='wall' || id==='dominoWall') {
    for (let row=0;row<(id==='wall'?8:5);row++) for (let col=0;col<9;col++) {
      const shape = id==='wall'?'brick':'block';
      add(shape,[(col-4)*.64+(row%2)*.32,.15+row*.306,0],
        {size:[.624,.3,.55],style:(row+col*3)%7===0?'charcoal':id==='dominoWall'&&col%3===0?'accent':undefined});
    }
  } else if (id==='pavilion') {
    for (const x of [-1.5,0,1.5]) {
      for (const z of [-1,1]) add('metal',[x,1.16,z],{size:[.13,2.32,.13],kind:'fixed'});
      if (x<1) for (const z of [-1,1]) add('glass',[x+.75,1.15,z],{size:[1.34,1.95,.09],kind:'fixed'});
    }
    add('beam',[0,2.37,0],{size:[3.34,.15,2.18],material:'metal',kind:'fixed'});
  } else if (id==='bridge') {
    for (const x of [-2,2]) {
      for (let row=0;row<3;row++) add('block',[x,.24+row*.48,0],{size:[1.05,.48,2.3]});
    }
    for (let i=-2;i<=2;i++) add('beam',[0,1.58,i*.41],{size:[5.6,.28,.39],style:i===0?'accent':undefined});
  } else if (id==='sculpture' || id==='balance') {
    for (let i=0;i<9;i++) {
      const size = (id==='balance'?1.6:1.95)-i*.095;
      add(id==='balance'?'cube':'module',[Math.sin(i)*.15,.24+i*.486,0],
        {size:[size,.48,size],material:i%3===0?'metal':i%3===1?'stone':'concrete',rotation:turn(i*.37),style:i===3?'accent':undefined});
    }
  } else {
    for (let i=0;i<8;i++) add(i%2?'module':'cylinder',[(i%4-1.5)*1.24,.43,Math.floor(i/4)*1.5-.75],
      {size:[.74,.86,.74],material:'ceramic',style:i%3===0?'accent':i%3===1?'charcoal':undefined});
  }
  return {pieces,bonds};
}

export function scenario(id: Preset, name: string): SceneFile {
  const scene: SceneFile = {version:1,id:uid(),name,pieces:[],bonds:[],environment:'industrial',
    camera:defaultShot(),light:{...dayLight},gravity:9.81,speed:1};
  if (id==='intro') {
    Object.assign(scene,structure('tower'));
    scene.pieces.push(
      piece('block',[-2.9,.24,1.42],{size:[1.22,.48,1.0],style:'charcoal',rotation:turn(-.18)}),
      piece('block',[-2.9,.59,1.42],{size:[1.22,.22,1.0],style:'accent',rotation:turn(-.18)}),
      piece('cube',[2.68,.42,1.05],{size:[.83,.83,.83],rotation:turn(.3)}),
      piece('cube',[3.45,.26,.22],{size:[.52,.52,.52],style:'charcoal',rotation:turn(.32)}),
      piece('sphere',[-3.06,.51,-.8],{size:[1.02,1.02,1.02],style:'charcoal'}),
    );
  } else if (id==='wood' || id==='glass') {
    Object.assign(scene,structure(id==='wood'?'woodTower':'pavilion'));
    if (id==='glass') scene.pieces.push(piece('sphere',[2.8,.46,2.8]));
  } else if (id==='domino') {
    scene.camera = {position:[10,8,13],target:[0,.45,0],mode:'orbit'};
    for (let i=0;i<50;i++) {
      const angle = -.4+4.35*i/49;
      scene.pieces.push(piece('panel',[5.25*Math.cos(angle)-.35,.56,5.25*Math.sin(angle)-.5],{
        size:[.63,1.12,.16],material:i%4===0?'wood':'concrete',rotation:turn(-angle),
        style:i%7===0?'accent':undefined,
      }));
    }
  } else if (id==='collision' || id==='gravity' || id==='rubble') {
    const random = randomFrom(id);
    const count = id==='rubble'?32:id==='gravity'?14:7;
    scene.gravity=id==='gravity'?1.9:9.81;
    scene.environment=id==='gravity'?'white':id==='collision'?'outdoor':'night';
    for (let i=0;i<count;i++) {
      const shapes: Shape[] = ['rock','sphere','metal','brick','cube','module','ramp'];
      const shape = shapes[i%shapes.length];
      const scale = id==='rubble'?.28+random()*.55:.9+random()*.45;
      const size = catalog[shape].size.map(v=>v*scale) as V3;
      scene.pieces.push(piece(shape,[(i%7-3)*1.4,size[1]/2+(id==='gravity'?random()*4:0),(Math.floor(i/7)-1)*1.45],
        {size,rotation:turn(random()*6),style:i%6===0?'accent':undefined}));
    }
  }
  return scene;
}
