import { clamp, defaultPrefs, environments, materialIds, qualities, shapeIds, uid } from './model';
import type { Bond, Piece, Preferences, Q4, SceneFile, V3 } from './model';

const prefix='yikim.v1.';
const safeGet=(key:string)=>{try{return localStorage.getItem(prefix+key);}catch{return null;}};
function read(key:string):unknown {try{return JSON.parse(safeGet(key)??'null');}catch{return null;}}
function write(key:string,value:unknown){localStorage.setItem(prefix+key,JSON.stringify(value));}
const plain=(x:unknown):x is Record<string,unknown>=>typeof x==='object'&&x!==null&&!Array.isArray(x);
function num(n:unknown,lower:number,upper:number):n is number{
  return typeof n==='number'&&Number.isFinite(n)&&n>=lower&&n<=upper;
}
function text(s:unknown,limit=100):s is string{
  return typeof s==='string'&&s.length<=limit;
}
function one<T>(choices:readonly T[],value:unknown):value is T{return choices.includes(value as T);}
function tuple(x:unknown,count:number,low:number,high:number):x is number[]{
  return Array.isArray(x)&&x.length===count&&x.every(v=>num(v,low,high));
}
const v3=(x:unknown,lo=-220,hi=220):x is V3=>tuple(x,3,lo,hi);
const rotation=(x:unknown):x is Q4=>tuple(x,4,-1.0001,1.0001)&&Math.abs(Math.hypot(...x)-1)<.01;

export function validate(value:unknown):SceneFile{
  if(!plain(value)||value.version!==1||!text(value.id)||!text(value.name)||
    !Array.isArray(value.pieces)||value.pieces.length>320||
    !Array.isArray(value.bonds)||value.bonds.length>640||
    !one(environments,value.environment)||!num(value.gravity,-24,30)||
    !one([.1,.25,.5,1,2,4],value.speed))throw new Error('Scene');
  const seen=new Set<string>();
  const pieces=value.pieces.map((p):Piece=>{
    if(!plain(p)||!text(p.id)||seen.has(p.id)||!text(p.name)||!one(shapeIds,p.shape)||!one(materialIds,p.material)||
      !v3(p.size,.015,14)||!v3(p.position)||!rotation(p.rotation)||!v3(p.linear,-300,300)||!v3(p.angular,-400,400)||
      !one(['dynamic','fixed','kinematic'] as const,p.kind)||typeof p.breakable!=='boolean'||
      (p.style!==undefined&&!one(['accent','charcoal','light'] as const,p.style))) throw new Error('Piece');
    seen.add(p.id);
    const fragment=p.fragment;
    if(fragment!==undefined&&(!plain(fragment)||!text(fragment.source)||!one(shapeIds,fragment.shape)||
        !v3(fragment.size,.04,14)||!num(fragment.index,0,8)||!Number.isInteger(fragment.index)))throw new Error('Fragment');
    return {id:p.id,name:p.name,shape:p.shape,material:p.material,size:p.size,position:p.position,rotation:p.rotation,
      linear:p.linear,angular:p.angular,kind:p.kind,breakable:p.breakable,style:p.style,
      fragment:fragment as Piece['fragment'],sleeping:p.sleeping===true};
  });
  const bonds=value.bonds.map((b):Bond=>{
    if(!plain(b)||!text(b.a)||!seen.has(b.a)||!text(b.b)||b.a===b.b||!seen.has(b.b)||!num(b.threshold,.1,100))
      throw new Error('Bond');
    return {a:b.a,b:b.b,threshold:b.threshold};
  });
  const camera=value.camera;
  const light=value.light;
  if(!plain(camera)||!v3(camera.position)||!v3(camera.target)||
    !one(['orbit','free','fixed','cinema','debris'] as const,camera.mode)||!plain(light)||
    !num(light.key,0,9)||!num(light.ambient,0,3)||!num(light.temperature,2400,11000)||!num(light.angle,-180,180))
    throw new Error('Camera / Light');
  return {version:1,id:value.id,name:value.name.trim()||'Yıkım',pieces,bonds,camera:{
    position:camera.position,target:camera.target,mode:camera.mode,
  },environment:value.environment,light:{key:light.key,ambient:light.ambient,temperature:light.temperature,angle:light.angle},
  gravity:value.gravity,speed:value.speed};
}

export function readPrefs():Preferences{
  const value=read('preferences');
  const prefs={...defaultPrefs};
  if(!plain(value))return prefs;
  if(one(['tr','en'],value.language))prefs.language=value.language as Preferences['language'];
  if(one(qualities,value.quality))prefs.quality=value.quality;
  if(one([0,30,60],value.fps))prefs.fps=value.fps as Preferences['fps'];
  for(const key of ['master','physics','ambient','ui','dust','particles','shadows','sensitivity'] as const){
    if(typeof value[key]==='number'&&Number.isFinite(value[key]))prefs[key]=clamp(value[key],key==='sensitivity'?.2:0,key==='shadows'||key==='sensitivity'?2:1);
  }
  for(const key of ['shake','reduced','autoSave','autoSlow'] as const){
    if(typeof value[key]==='boolean')prefs[key]=value[key];
  }
  if(one([.1,.25,.5],value.slow))prefs.slow=value.slow as number;
  return prefs;
}
export const persistPrefs=(prefs:Preferences)=>write('preferences',prefs);
export const draft=()=>{try{return validate(read('draft'));}catch{return undefined;}};
export const saveDraft=(scene:SceneFile)=>write('draft',scene);
export function getSaves(){
  const entries=read('scenes');
  if(!Array.isArray(entries))return [];
  return entries.slice(0,12).flatMap(entry=>{try{return [validate(entry)];}catch{return [];}});
}
export function upsertScene(scene:SceneFile, saveAs=false){
  const entry={...scene,id:saveAs?uid():scene.id};
  const list=getSaves().filter(s=>s.id!==entry.id);
  if(list.length>=12)throw new Error('Capacity');
  write('scenes',[entry,...list]);
  return entry;
}
export function removeSave(id:string){write('scenes',getSaves().filter(s=>s.id!==id));}
export function download(content:Blob,name:string){
  const url=URL.createObjectURL(content);
  const link=document.createElement('a');
  link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
export async function readScene(file:File){
  if(file.size>2_500_000)throw new Error('File size');
  return validate(JSON.parse(await file.text()));
}
