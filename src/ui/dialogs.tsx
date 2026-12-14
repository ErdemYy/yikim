import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Copy, FilePlus2, FolderOpen, Save, Trash2, X } from 'lucide-react';
import { qualities } from '../model';
import type { Preferences, SceneFile } from '../model';
import { presets, structures } from '../scenes';
import type { Preset, Structure } from '../scenes';
import type { TextKey, Translate } from '../i18n';
import { Choice, IconButton, Range, Row, Toggle } from './controls';

export const sceneLabels:Record<Preset,TextKey>={intro:'intro',domino:'domino',collision:'collision',gravity:'zeroGravity',glass:'glassScene',wood:'woodScene',rubble:'rubble',empty:'empty'};
export function SceneTiles({items,active,t,onSelect}:{items:readonly Preset[];active?:Preset;t:Translate;onSelect:(id:Preset)=>void}){
  return <div className="scene-tiles">{items.map(id=><button key={id} className={'scene-tile '+(active===id?'active':'')} onClick={()=>onSelect(id)} aria-pressed={active===id}>
    <div className={'thumb thumb-'+id}><img src={'/assets/previews/'+id+'.webp'} alt="" draggable={false} onError={e=>{e.currentTarget.hidden=true;}}/></div>
    <span>{t(sceneLabels[id])}</span>
  </button>)}</div>;
}

export function Modal({title,close,children,t,className=''}:{title:string;close:()=>void;children:ReactNode;t:Translate;className?:string}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current;
    dialog?.showModal();
    return ()=>{dialog?.close();};
  },[]);
  return <dialog ref={ref} className={'modal '+className} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <section className="modal-inner">
      <header><h2>{title}</h2><IconButton label={t('close')} onClick={close}><X size={19}/></IconButton></header>
      <div className="modal-body">{children}</div>
    </section>
  </dialog>;
}

export function Library({active,t,choose,insert}:{active?:Preset;t:Translate;choose:(id:Preset)=>void;insert:(id:Structure)=>void}){
  const [tab,setTab]=useState<'scenarios'|'structures'>('scenarios');
  return <>
    <div className="tabs"><button className={tab==='scenarios'?'active':''} onClick={()=>setTab('scenarios')}>{t('scenarios')}</button><button className={tab==='structures'?'active':''} onClick={()=>setTab('structures')}>{t('structures')}</button></div>
    {tab==='scenarios'?<SceneTiles items={presets} active={active} t={t} onSelect={choose}/>:
      <div className="structure-list">{structures.map(id=><button key={id} onClick={()=>insert(id)}>{t(id)} <span>+</span></button>)}</div>}
  </>;
}

export function Settings({prefs,t,patch,pin,onPin,capture}:{prefs:Preferences;t:Translate;patch:(value:Partial<Preferences>)=>void;pin?:boolean;onPin:()=>void;capture:()=>void}){
  const [tab,setTab]=useState<'graphics'|'sound'|'camera'|'settings'>('graphics');
  const range=(key:'master'|'physics'|'ambient'|'ui'|'dust'|'particles'|'sensitivity', label:TextKey,max=1,min=0)=>
    <Range key={key} label={t(label)} value={prefs[key]} max={max} min={min} onChange={value=>patch({[key]:value})}/>;
  const toggle=(key:'shake'|'reduced'|'autoSave'|'autoSlow',label:TextKey)=><Toggle label={t(label)} value={prefs[key]} onChange={value=>patch({[key]:value})}/>;
  return <>
    <div className="tabs">{(['graphics','sound','camera','settings'] as const).map(k=><button key={k} className={k===tab?'active':''} onClick={()=>setTab(k)}>{t(k)}</button>)}</div>
    <div className="settings-rows">
      {tab==='graphics'&&<>
        <Row label={t('quality')}><Choice label={t('quality')} value={prefs.quality} onChange={e=>patch({quality:e.target.value as Preferences['quality']})}>{qualities.map(id=><option key={id} value={id}>{t(id)}</option>)}</Choice></Row>
        <Row label={t('fpsCap')}><Choice label={t('fpsCap')} value={prefs.fps} onChange={e=>patch({fps:Number(e.target.value) as Preferences['fps']})}>
          <option value="30">30 FPS</option><option value="60">60 FPS</option><option value="0">{t('unlimited')}</option>
        </Choice></Row>
        <Row label={t('shadows')}><Choice label={t('shadows')} value={prefs.shadows} onChange={e=>patch({shadows:Number(e.target.value)})}>
          <option value="0">—</option><option value="1">{t('balanced')}</option><option value="2">{t('high')}</option>
        </Choice></Row>
        {range('dust','dust')}{range('particles','particles')}
        <button className="standard" onClick={capture}>{t('highRes')}</button>
      </>}
      {tab==='sound'&&<>{range('master','master')}{range('physics','physicsSound')}{range('ambient','ambientSound')}{range('ui','uiSound')}</>}
      {tab==='camera'&&<>{range('sensitivity','sensitivity',2,.2)}{toggle('shake','shake')}{toggle('reduced','reduced')}{toggle('autoSlow','autosl')}
        <Row label={t('defaultSlow')}><Choice label={t('defaultSlow')} value={prefs.slow} onChange={e=>patch({slow:Number(e.target.value)})}>
          {[.1,.25,.5].map(s=><option key={s} value={s}>{s}×</option>)}
        </Choice></Row>
      </>}
      {tab==='settings'&&<>
        <Row label={t('language')}><Choice label={t('language')} value={prefs.language} onChange={e=>patch({language:e.target.value as Preferences['language']})}>
          <option value="tr">Türkçe</option><option value="en">English</option>
        </Choice></Row>
        {toggle('autoSave','autosave')}{pin!==undefined&&<Toggle label={t('pin')} value={pin} onChange={onPin}/>}
        <h3>{t('shortcuts')}</h3><div className="shortcut-grid">
          {([['Space','play'],['F11','full'],['H','hideUi'],['R','reset'],['F','focus'],['Ctrl+S','save'],['Ctrl+Z','back'],['Ctrl+D','duplicate'],['Del','delete'],['Esc','close']] as const)
            .map(([key,label])=><Row key={key} label={t(label)}><kbd>{key}</kbd></Row>)}
        </div>
      </>}
    </div>
  </>;
}

export function Saves({t,name,saves,rename,create,save,saveAs,open,duplicate,remove,exported,imported,renameSaved}:{
  t:Translate;name:string;saves:SceneFile[];rename:(name:string)=>void;create:()=>void;save:()=>void;saveAs:()=>void;
  open:(scene:SceneFile)=>void;duplicate:(scene:SceneFile)=>void;remove:(id:string)=>void;exported:()=>void;imported:(file:File)=>void;renameSaved:(scene:SceneFile,name:string)=>void;
}){
  const input=useRef<HTMLInputElement>(null);
  const [deleting,setDeleting]=useState<string>();
  return <>
    <label className="scene-name-field"><span>{t('sceneName')}</span><input key={name} aria-label={t('sceneName')} defaultValue={name} maxLength={100} onBlur={e=>rename(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/></label>
    <div className="file-actions">
      <button className="standard primary" onClick={save}><Save size={15}/>{t('save')}</button>
      <button className="standard" onClick={saveAs}><Copy size={15}/>{t('saveAs')}</button>
      <button className="standard" onClick={create}><FilePlus2 size={15}/>{t('newScene')}</button>
      <button className="standard" onClick={()=>input.current?.click()}><ArrowDownToLine size={15}/>{t('import')}</button>
      <button className="standard" onClick={exported}><ArrowUpFromLine size={15}/>{t('export')}</button>
      <input ref={input} type="file" accept=".json,application/json" aria-label={t('import')} hidden onChange={e=>{const file=e.target.files?.[0];if(file)imported(file);e.target.value='';}}/>
    </div>
    <h3 className="saved-title">{t('localSaves')}</h3>
    {!saves.length&&<p className="muted">{t('noSaves')}</p>}
    <ul className="saved-files">{saves.map(s=><li key={s.id}>
      {deleting===s.id?<><span>{t('deleteSave')}</span><button className="standard" onClick={()=>{remove(s.id);setDeleting(undefined);}}>{t('confirm')}</button><button className="standard" onClick={()=>setDeleting(undefined)}>{t('cancel')}</button></>:<>
        <input defaultValue={s.name} aria-label={t('rename')+' '+s.name} maxLength={100} onBlur={e=>{const name=e.target.value.trim();if(name&&name!==s.name)renameSaved(s,name);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>
        <IconButton label={t('open')+' '+s.name} onClick={()=>open(s)}><FolderOpen size={16}/></IconButton>
        <IconButton label={t('duplicate')+' '+s.name} onClick={()=>duplicate(s)}><Copy size={16}/></IconButton>
        <IconButton label={t('delete')+' '+s.name} onClick={()=>setDeleting(s.id)}><Trash2 size={16}/></IconButton>
      </>}
    </li>)}</ul>
  </>;
}
