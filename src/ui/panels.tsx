import { useState } from 'react';
import { Box, CircleDot, Copy, Crosshair, Link2, Move, RotateCw, Scaling, Trash2, Unlink, Layers3, PanelTop, PackagePlus, Square, Triangle, Cylinder, Orbit } from 'lucide-react';
import { environments, materialIds, shapeIds } from '../model';
import type { LightSettings, Piece, V3 } from '../model';
import { Euler, Quaternion } from 'three';
import type { Status, Studio, TransformMode } from '../engine/studio';
import { lightPresets } from '../engine/lighting';
import type { TextKey, Translate } from '../i18n';
import { Choice, IconButton, Range, Row, Toggle } from './controls';

const displays:Record<string,TextKey>={glass:'glassPanel',metal:'metalBlock'};
const moduleIcons=[Box,Box,PackagePlus,Orbit,Cylinder,PanelTop,Triangle,Box,Square,Box,Box,Layers3];
const gravity=[0,2.5,9.81,18,-9.81];
export const signed=(n:number)=>n.toFixed(2);
const coords=(v:V3)=>v.map(n=>n.toFixed(1)).join(' / ');

export function ScenePanel({sim,status,t}:{sim:Studio;status:Status;t:Translate}){
  const [expanded,expand]=useState(false);
  const [intensity,setIntensity]=useState(sim.intensity);
  const changeLight=(key:keyof LightSettings,value:number)=>{sim.setLight({...sim.light,[key]:value});sim.status();};
  return <>
    <section className="inspector-section">
      <h3><Layers3 size={14}/>{t('env')}</h3>
      <Choice label={t('env')} value={status.environment} onChange={e=>sim.setEnvironment(e.target.value as Status['environment'])}>
        {environments.map(env=><option key={env} value={env}>{t(env)}</option>)}
      </Choice>
      <button className={'sub-disclosure '+(expanded?'expanded':'')} onClick={()=>expand(!expanded)} aria-expanded={expanded}>{t('lighting')} <span>{expanded?'−':'+'}</span></button>
      {expanded&&<div className="lighting">
        <Choice label={t('lighting')} defaultValue="" onChange={e=>{if(e.target.value){sim.setLight(lightPresets[e.target.value as keyof typeof lightPresets]);sim.status();}}}>
          <option value="" disabled>{t('lighting')}</option>{Object.keys(lightPresets).map(key=><option key={key} value={key}>{t(key as TextKey)}</option>)}
        </Choice>
        <Range label={t('keyLight')} value={sim.light.key} max={9} display={sim.light.key.toFixed(1)} onChange={v=>changeLight('key',v)}/>
        <Range label={t('ambientLight')} value={sim.light.ambient} max={3} display={sim.light.ambient.toFixed(1)} onChange={v=>changeLight('ambient',v)}/>
        <Range label={t('temperature')} value={sim.light.temperature} min={2400} max={11000} step={50} display={sim.light.temperature+' K'} onChange={v=>changeLight('temperature',v)}/>
        <Range label={t('angle')} value={sim.light.angle} min={-180} max={180} step={1} display={sim.light.angle+'°'} onChange={v=>changeLight('angle',v)}/>
      </div>}
    </section>
    <section className="inspector-section gravity-section">
      <h3><Move size={14}/>{t('physics')}</h3>
      <Range label={t('gravity')} value={status.gravity} min={-24} max={30} step={.01} display={signed(status.gravity)+' m/s²'} onChange={v=>sim.setGravity(v)}/>
      <div className="segments gravity-segments">
        {gravity.map((v,index)=><button key={v} aria-label={t('gravity')+' '+v} className={Math.abs(v-status.gravity)<.011?'active':''} onClick={()=>sim.setGravity(v)}>{['0 G','0.25 G','1 G','1.8 G','−1 G'][index]}</button>)}
      </div>
      <Range label={t('intensity')} value={intensity} onChange={v=>{sim.intensity=v;setIntensity(v);}}/>
    </section>
    <section className="inspector-section stats-section">
      <h3><CircleDot size={14}/>{t('stats')}</h3>
      <div className="stat-grid">
        <div><span>{t('objects')}</span><strong>{status.objects}</strong></div>
        <div><span>{t('bodies')}</span><strong>{status.dynamic}</strong></div>
        <div><span>{t('debris')}</span><strong>{status.debris}</strong></div>
      </div>
      <button className="sub-disclosure" onClick={()=>sim.clearDebris()} disabled={!status.debris}>{t('clear')}<Trash2 size={13}/></button>
    </section>
  </>;
}

function VectorField({label,value,change,min,max}:{label:string;value:V3;change:(value:V3)=>void;min:number;max:number}){
  const [draft,setDraft]=useState<{index:number;text:string}>();
  return <fieldset className="vector-field"><legend>{label}</legend>
    <div>{value.map((n,index)=><label key={index}><span>{['X','Y','Z'][index]}</span><input type="number" aria-label={label+' '+['X','Y','Z'][index]} min={min} max={max} step=".05"
      value={draft?.index===index?draft.text:signed(n)} onChange={event=>setDraft({index,text:event.target.value})}
      onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}
      onBlur={event=>{if(draft?.index===index&&event.currentTarget.value){const next=[...value] as V3;next[index]=Math.min(max,Math.max(min,event.currentTarget.valueAsNumber));if(Number.isFinite(next[index]))change(next);}setDraft(undefined);}}/></label>)}</div>
  </fieldset>;
}

export function ObjectPanel({sim,status,t}:{sim:Studio;status:Status;t:Translate}){
  const p=status.piece;
  if(!p)return <div className="panel-empty"><Crosshair size={28}/><p>{t('noSelection')}</p></div>;
  const update=(patch:Partial<Piece>)=>sim.edit(p.id,patch);
  const angles=new Euler().setFromQuaternion(new Quaternion(...p.rotation));
  const degrees=[angles.x,angles.y,angles.z].map(a=>a*180/Math.PI) as V3;
  return <>
    <section className="inspector-section object-section">
      <h3><Box size={14}/>{status.selected.length>1?status.selected.length+' × '+t('object'):t('object')}</h3>
      <input className="name-input" key={p.id} defaultValue={p.name} placeholder={p.fragment?t('debris'):t(displays[p.shape]??p.shape)} aria-label={t('objectName')} maxLength={100} onBlur={e=>{if(e.target.value!==p.name)update({name:e.target.value});}}
        onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>
      <Row label={t('material')}><Choice label={t('material')} value={p.material} disabled={!!p.fragment} onChange={e=>update({material:e.target.value as Piece['material'],style:undefined})}>
        {materialIds.map(m=><option key={m} value={m}>{t(m)}</option>)}
      </Choice></Row>
      <Row label={t('mode')}><Choice label={t('mode')} value={p.kind} disabled={!!p.fragment} onChange={e=>update({kind:e.target.value as Piece['kind']})}>
        {(['dynamic','fixed','kinematic'] as const).map(m=><option key={m} value={m}>{t(m)}</option>)}
      </Choice></Row>
      {!p.fragment&&<Toggle label={t('breakable')} value={p.breakable} onChange={v=>update({breakable:v})}/>}
    </section>
    <section className="inspector-section">
      <h3><Move size={14}/>{t('position')}</h3>
      {p.fragment?<div className="fact-list"><Row label={t('position')}>{coords(p.position)}</Row><Row label={t('size')}>{coords(p.size)}</Row><Row label={t('rotation')}>{coords(degrees)}</Row></div>:<>
        <VectorField key={p.id+'pos'} label={t('position')} value={p.position} min={-100} max={100} change={position=>update({position})}/>
        <VectorField key={p.id+'size'} label={t('size')} value={p.size} min={.04} max={12} change={size=>update({size})}/>
        <VectorField key={p.id+'rot'} label={t('rotation')} value={degrees} min={-360} max={360} change={v=>update({rotation:new Quaternion().setFromEuler(new Euler(...v.map(a=>a*Math.PI/180) as V3)).toArray()})}/>
      </>}
    </section>
    <section className="inspector-section">
      <h3><CircleDot size={14}/>{t('physics')}</h3>
      <div className="fact-list">
        <Row label={t('mass')}>{signed(status.mass??0)}</Row>
        <Row label={t('velocity')}>{coords(p.linear)}</Row>
        <Row label={t('angular')}>{coords(p.angular)}</Row>
        <Row label={t('object')}>{status.asleep?t('sleep'):t('awake')}</Row>
      </div>
      <div className="icon-strip">
        <IconButton label={t('focus')} onClick={()=>sim.focus()}><Crosshair size={16}/></IconButton>
        <IconButton label={t('duplicate')} onClick={()=>sim.duplicate()}><Copy size={16}/></IconButton>
        <IconButton label={t('delete')} onClick={()=>sim.delete()}><Trash2 size={16}/></IconButton>
      </div>
    </section>
  </>;
}

export function BuildPanel({sim,status,t}:{sim:Studio;status:Status;t:Translate}){
  const [material,setMaterial]=useState<Piece['material']>();
  const [,update]=useState(0);
  const refresh=()=>update(value=>value+1);
  const transforms=[['translate',Move],['rotate',RotateCw],['scale',Scaling]] as const;
  return <>
    <section className="inspector-section">
      <h3><PackagePlus size={14}/>{t('prefab')}</h3>
      <Row label={t('material')}><Choice label={t('material')} value={material??''} onChange={e=>setMaterial((e.target.value||undefined) as Piece['material']|undefined)}>
        <option value="">{t('default')}</option>{materialIds.map(m=><option key={m} value={m}>{t(m)}</option>)}
      </Choice></Row>
      <div className="modules">{shapeIds.map((shape,index)=>{
        const Icon=moduleIcons[index];
        return <button key={shape} className={sim.placement===shape?'active':''} onClick={()=>{sim.place(shape,material);refresh();}}><Icon size={17}/>{t(displays[shape]??shape)}</button>;
      })}</div>
    </section>
    <section className="inspector-section build-tools">
      <h3><Move size={14}/>{t('mode')}</h3>
      <div className="icon-strip">
        {transforms.map(([mode,Icon])=><IconButton key={mode} label={t(mode)} aria-pressed={sim.transformMode===mode} className={sim.transformMode===mode?'active':''}
          onClick={()=>{sim.configureBuild({transformMode:mode as TransformMode});refresh();}}><Icon size={16}/></IconButton>)}
        <IconButton label={t('rotate')+' 15°'} disabled={!status.selected.length} onClick={()=>sim.rotate(Math.PI/12)}><RotateCw size={16}/><small>15°</small></IconButton>
      </div>
      <Toggle label={t('snap')} value={sim.snap} onChange={v=>{sim.configureBuild({snap:v});refresh();}}/>
      <Toggle label={t('surface')} value={sim.surface} onChange={v=>{sim.configureBuild({surface:v});refresh();}}/>
      <Row label={t('align')}><div className="segments">{(['X','Y','Z'] as const).map((v,i)=><button key={v} disabled={status.selected.length<2} onClick={()=>sim.align(i as 0|1|2)}>{v}</button>)}</div></Row>
      <div className="icon-strip">
        <IconButton label={t('link')} onClick={()=>sim.link()} disabled={status.selected.length!==2}><Link2 size={16}/></IconButton>
        <IconButton label={t('unlink')} onClick={()=>sim.unlink()} disabled={!status.selected.length}><Unlink size={16}/></IconButton>
        <IconButton label={t('duplicate')} onClick={()=>sim.duplicate()} disabled={!status.selected.length}><Copy size={16}/></IconButton>
        <IconButton label={t('delete')} onClick={()=>sim.delete()} disabled={!status.selected.length}><Trash2 size={16}/></IconButton>
      </div>
    </section>
  </>;
}
