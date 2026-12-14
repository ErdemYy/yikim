import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, ArrowRight, ArrowUpRight, Aperture, Box, Camera, ChevronDown, EyeOff, FolderOpen, Gauge, Hand, Info, Layers3, Maximize, MousePointer2, Orbit, Pause, Play, RotateCcw, Settings2, SkipForward, Trash2, Volume2, VolumeX, Wind, Zap, MoveDown, Save, Undo2 } from 'lucide-react';
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Studio } from '../engine/studio';
import type { Status } from '../engine/studio';
import { initPhysics } from '../engine/physics';
import { strings } from '../i18n';
import type { TextKey } from '../i18n';
import { draft, download, getSaves, persistPrefs, readPrefs, readScene, removeSave, saveDraft, upsertScene } from '../storage';
import { presets, scenario } from '../scenes';
import type { Preset } from '../scenes';
import type { CameraMode, Mode, Preferences, SceneFile, Tool } from '../model';
import { Choice, IconButton } from './controls';
import { BuildPanel, ObjectPanel, ScenePanel } from './panels';
import { Library, Modal, Saves, SceneTiles, Settings, sceneLabels } from './dialogs';

const tools=[['select',MousePointer2],['grab',Hand],['push',ArrowRight],['drop',MoveDown],['impact',Zap],['wind',Wind],['gravity',Orbit],['build',Box],['delete',Trash2]] as const;
const cameraModes:Record<CameraMode,TextKey>={orbit:'orbit',free:'freeCamera',fixed:'fixedCamera',cinema:'cinemaCamera',debris:'debrisCamera'};
const speeds=[.1,.25,.5,1,2,4];
const modes=['sandbox','build','cinema'] as const;
const clock=(time:number)=>new Intl.NumberFormat('en',{minimumIntegerDigits:2}).format(Math.floor(time/60))+':'+String(Math.floor(time%60)).padStart(2,'0')+'.'+String(Math.floor((time%1)*100)).padStart(2,'0');
const slug=(name:string)=>name.trim().replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,70)||'Yikim';

export default function App(){
  const [prefs,setPrefs]=useState(readPrefs);
  const prefsRef=useRef(prefs);prefsRef.current=prefs;
  const [status,setStatus]=useState<Status>();
  const [modal,setModal]=useState<'settings'|'files'|'library'|'about'>();
  const [panel,setPanel]=useState<'scene'|'object'|'build'>('scene');
  const [active,setActive]=useState<Preset|undefined>('intro');
  const [hidden,setHidden]=useState(false);
  const [pin,setPin]=useState(false);
  const [toast,setToast]=useState<TextKey>();
  const [saves,setSaves]=useState(getSaves);
  const [startError,setStartError]=useState(false);
  const [attempt,tryAgain]=useState(0);
  const [timeOpen,setTimeOpen]=useState(false);
  const [strip,setStrip]=useState(false);
  const [smallPanel,setSmallPanel]=useState(false);
  const wasSelected=useRef('');
  const host=useRef<HTMLDivElement>(null);
  const sim=useRef<Studio|undefined>(undefined);
  const toastTimer=useRef<number|undefined>(undefined);
  const beforeMute=useRef(.45);
  const close=()=>setModal(undefined);
  const t=(key:TextKey)=>strings[prefs.language][key];
  const notify=useCallback((key:TextKey)=>{
    window.clearTimeout(toastTimer.current);
    setToast(key);toastTimer.current=window.setTimeout(()=>setToast(undefined),3000);
  },[]);

  useEffect(()=>{
    let cancelled=false;
    let studio:Studio|undefined;
    setStartError(false);
    initPhysics().then(()=>{
      if(cancelled||!host.current)return;
      const settings=prefsRef.current;
      const autosaved=settings.autoSave?draft():undefined;
      const scene=autosaved??scenario('intro',strings[settings.language].intro);
      if(autosaved)setActive(undefined);
      studio=new Studio(host.current,scene,settings,setStatus,code=>notify(code as TextKey));
      sim.current=studio;
      const finish=()=>{if(prefsRef.current.autoSave&&studio){try{saveDraft(studio.live());}catch{/* The explicit save path reports quota errors. */}}};
      window.addEventListener('pagehide',finish,{once:true});
      return ()=>window.removeEventListener('pagehide',finish);
    }).then(cleanup=>{if(cancelled)cleanup?.();else pageCleanup=cleanup;}).catch(error=>{
      console.error(error);
      if(!cancelled)setStartError(true);
    });
    let pageCleanup:(()=>void)|undefined;
    return ()=>{cancelled=true;pageCleanup?.();studio?.dispose();sim.current=undefined;};
  },[attempt,notify]);

  useEffect(()=>{
    document.documentElement.lang=prefs.language;
    document.documentElement.classList.toggle('reduced',prefs.reduced);
    sim.current?.settings(prefs);
    try{persistPrefs(prefs);}catch{/* A full local store does not interrupt editing. */}
  },[prefs]);

  useEffect(()=>{
    if(!prefs.autoSave)return;
    const timer=window.setInterval(()=>{
      if(sim.current){
        try{saveDraft(sim.current.live());}catch{/* Explicit saves report quota errors. */}
      }
    },14000);
    return ()=>window.clearInterval(timer);
  },[prefs.autoSave]);

  const selected=status?.selected.join('|')??'';
  useEffect(()=>{
    if(selected&&selected!==wasSelected.current&&status?.mode!=='build'){
      setPanel('object');
    }
    if(!selected&&wasSelected.current&&status?.mode!=='build')setPanel('scene');
    wasSelected.current=selected;
  },[selected,status?.mode]);

  const play=()=>{void sim.current?.audio.unlock().catch(()=>{});sim.current?.play();};
  const mode=(next:Mode)=>{
    sim.current?.setMode(next);
    setPanel(next==='build'?'build':'scene');
    setHidden(next==='cinema');setSmallPanel(next==='build');
  };
  const choose=(id:Preset)=>{
    sim.current?.setMode('sandbox');
    sim.current?.load(scenario(id,t(sceneLabels[id])));
    setActive(id);setPanel('scene');setHidden(false);close();
  };
  const load=(file:SceneFile)=>{
    sim.current?.setMode('sandbox');sim.current?.load(file);
    setActive(undefined);setPanel('scene');close();
  };
  const persist=(asNew=false)=>{
    const studio=sim.current;
    if(!studio)return;
    try{
      const saved=upsertScene(studio.live(),asNew);
      if(asNew)studio.useId(saved.id);
      setSaves(getSaves());notify('saved');
    }catch{notify('saveFailed');}
  };
  const capture=async(scale=1)=>{
    const studio=sim.current;
    if(!studio)return;
    try{
      const scene=studio.live();
      const output=await studio.render.capture(scale);
      download(output,slug(scene.name)+'.png');notify('captureDone');
    }catch{notify('captureFailed');}
  };
  const fullscreen=async()=>{
    try{
      if(isTauri()){
        const window=getCurrentWindow();await window.setFullscreen(!await window.isFullscreen());
      }else if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch(error){console.error(error);}
  };
  const toggleMute=()=>{
    void sim.current?.audio.unlock().catch(()=>{});
    if(prefs.master>0)beforeMute.current=prefs.master;
    setPrefs({...prefs,master:prefs.master>0?0:beforeMute.current});
  };
  const timeSnapshot=()=>{sim.current?.takeSnapshot();notify('snapshotDone');};
  const keyboard=useRef<((event:KeyboardEvent)=>void)|undefined>(undefined);
  keyboard.current=(event)=>{
    const studio=sim.current;
    if(!studio||event.repeat)return;
    const form=event.target instanceof HTMLElement&&!!event.target.closest('input,textarea,select,[contenteditable]');
    if(event.code==='Escape'&&!modal){
      studio.cancelPlacement();setSmallPanel(false);setHidden(false);setTimeOpen(false);studio.status();return;
    }
    if(form||modal)return;
    const ctrl=event.ctrlKey||event.metaKey;
    const key=event.code;
    if(key==='Space'&&!(event.target instanceof HTMLButtonElement)){event.preventDefault();play();}
    if(key==='F11'){event.preventDefault();void fullscreen();}
    if(key==='KeyH'&&!ctrl)setHidden(value=>!value);
    if(key==='KeyR'&&!ctrl)studio.render.camera.reset();
    if(key==='KeyF'&&!ctrl)studio.focus();
    if(key==='KeyS'&&ctrl){event.preventDefault();persist();}
    if(key==='KeyZ'&&ctrl){event.preventDefault();studio.undo();}
    if(key==='KeyD'&&ctrl){event.preventDefault();studio.duplicate();}
    if(key==='Delete')studio.delete();
  };
  useEffect(()=>{
    const onKey=(event:KeyboardEvent)=>keyboard.current?.(event);
    document.addEventListener('keydown',onKey);
    return ()=>document.removeEventListener('keydown',onKey);
  },[]);

  const studio=sim.current;
  const clickable=(tool:Tool|'gravity')=>{
    if(tool==='build'){mode('build');return;}
    if(tool==='gravity'){
      setPanel('scene');setSmallPanel(true);
      requestAnimationFrame(()=>document.querySelector<HTMLElement>('.gravity-section input')?.focus());
      return;
    }
    studio?.setTool(tool);
    if(tool==='select'&&status?.mode==='build')setPanel('build');
  };
  const studioHidden=hidden;
  const hint=studio?.placement?'placeHint':status?.camera==='free'?'freeHint':status?.tool==='wind'?'windHint':
    status?.mode==='build'?'buildHint':status?.tool&&status.tool!=='select'?'toolHint':'selectHint';
  const stateText=status&&status.replay>=0?'replay':status?.playing?'running':status?.steps?'paused':'ready';

  return <div className={'app '+(studioHidden?'ui-hidden ':'')+(status?.mode==='free'?'experience ':'')+(smallPanel?'mobile-panel-open':'')}
    onPointerDown={()=>{void studio?.audio.unlock().catch(()=>{});}}>
    <header className="app-header">
      <button className="brand" aria-label={t('about')} onClick={()=>setModal('about')}>
        <img src="/assets/branding/logo.svg" alt=""/><span><strong>YIKIM</strong><small>THE ART OF DESTRUCTION</small></span>
      </button>
      <nav className="main-nav" aria-label={t('mode')}>
        {modes.map(next=><button key={next} className={status?.mode===next?'active':''} onClick={()=>mode(next)}>{t(next)}</button>)}
        <Choice label={t('mode')} value={status?.mode==='lab'||status?.mode==='free'?status.mode:''} onChange={e=>mode(e.target.value as Mode)}>
          <option value="" disabled>···</option><option value="lab">{t('lab')}</option><option value="free">{t('free')}</option>
        </Choice>
      </nav>
      <div className="header-tools">
        <button className="standard file-button" onClick={()=>setModal('files')}><FolderOpen size={16}/><span>{t('sceneFile')}</span></button>
        <IconButton label={prefs.master?t('mute'):t('unmute')} onClick={toggleMute}>{prefs.master?<Volume2 size={18}/>:<VolumeX size={18}/>}</IconButton>
        <IconButton label={t('settings')} onClick={()=>setModal('settings')}><Settings2 size={18}/></IconButton>
        <IconButton label={t('full')} onClick={()=>void fullscreen()}><Maximize size={17}/></IconButton>
      </div>
    </header>

    <main className="workbench">
      <section className="stage-column">
        <div className="stage-header">
          <div className="scene-title">
            <div className="scene-kicker"><span className={'run-dot '+(status?.playing?'live':'')}/>{t(stateText)}<span className="kicker-separator"/> {t(status?.environment??'industrial')}</div>
            <h1>{status?.name??t('intro')}</h1>
          </div>
          <div className="stage-actions">
            <IconButton label={t('back')} onClick={()=>studio?.undo()} disabled={!studio}><Undo2 size={17}/></IconButton>
            <IconButton label={t('save')} onClick={()=>persist()} disabled={!studio}><Save size={17}/></IconButton>
            <IconButton label={t('screenshot')} onClick={()=>void capture()} disabled={!studio}><Camera size={17}/></IconButton>
            <IconButton label={t('hideUi')} onClick={()=>setHidden(true)}><EyeOff size={17}/></IconButton>
            <IconButton className="mobile-inspector" label={t('scene')} aria-pressed={smallPanel} onClick={()=>setSmallPanel(v=>!v)}><Layers3 size={17}/></IconButton>
          </div>
        </div>

        <div className="viewport">
          <div ref={host} className="viewport-host"/>
          <div className="viewport-corners" aria-hidden="true"><i/><i/><i/><i/></div>
          {!studioHidden&&<div className="view-chip"><Aperture size={13}/>{t(cameraModes[status?.camera??'orbit'])}</div>}
          {!studioHidden&&<div className="toolbox" aria-label={t('physics')}>
            {tools.map(([id,Icon])=><IconButton key={id} className={(status?.tool===id||id==='build'&&status?.mode==='build'?'active ':'')+(id==='build'?'tool-separator':'')}
              label={t(id)} aria-pressed={status?.tool===id||id==='build'&&status?.mode==='build'} onClick={()=>clickable(id)} disabled={!studio}><Icon size={18}/></IconButton>)}
          </div>}
          {!studioHidden&&<div className="view-hint">{t(hint)}</div>}
          {studioHidden&&<button className="cinema-restore" onClick={()=>setHidden(false)}>{t('cineHint')}</button>}
          {(!status||status.lost||startError)&&<div className="startup">
            <img src="/assets/branding/logo.svg" alt=""/>
            <p>{t(startError?'unavailable':status?.lost?'contextLost':'loading')}</p>
            {startError&&<button className="standard" onClick={()=>tryAgain(i=>i+1)}>{t('retry')}</button>}
          </div>}
          {toast&&<div className="toast" role="status">{t(toast)}</div>}
        </div>

        <div className="transport">
          <div className="transport-left">
            <IconButton label={t(status?.playing?'pause':'play')} className="transport-play" onClick={play} disabled={!studio}>
              {status?.playing?<Pause size={20} fill="currentColor"/>:<Play size={19} fill="currentColor"/>}
            </IconButton>
            <IconButton label={t('step')} onClick={()=>studio?.singleStep()} disabled={!studio}><SkipForward size={18}/></IconButton>
            <IconButton label={t('reset')} onClick={()=>studio?.reset()} disabled={!studio}><RotateCcw size={17}/></IconButton>
            <span className="transport-divider"/>
            <time>{clock(status?.time??0)}</time>
          </div>
          <div className="transport-right">
            <IconButton label={t('slow')} className={status&&status.rate<1?'active':''} onClick={()=>studio?.setRate(status&&status.rate<1?1:prefs.slow)} disabled={!studio}><Gauge size={18}/></IconButton>
            <Choice className="speed-choice" label={t('speed')} value={status?.rate??1} onChange={e=>studio?.setRate(Number(e.target.value))}>
              {speeds.map(speed=><option key={speed} value={speed}>{speed.toFixed(speed===.25?2:1)}×</option>)}
            </Choice>
            <Choice className="camera-choice" label={t('camera')} value={status?.camera??'orbit'} onChange={e=>studio?.setCamera(e.target.value as CameraMode)}>
              {Object.entries(cameraModes).map(([id,key])=><option key={id} value={id}>{t(key)}</option>)}
            </Choice>
            <IconButton label={t('replay')} aria-expanded={timeOpen} className={timeOpen?'active':''} onClick={()=>setTimeOpen(v=>!v)}><Activity size={18}/></IconButton>
          </div>
          {timeOpen&&<div className="replay-popover">
            <strong>{t('replay')}</strong>
            <input type="range" min="-1" max={Math.max(0,(status?.rewindable??1)-1)} step="1" value={status?.replay??-1} aria-label={t('replay')}
              disabled={!status?.rewindable} onChange={e=>studio?.seek(Number(e.target.value))}/>
            <div><button className="standard" onClick={()=>studio?.toggleReplay()} disabled={(status?.rewindable??0)<2}>{status?.replayPlaying?<Pause size={12}/>:<Play size={12}/>} {t(status?.replayPlaying?'pause':'replay')}</button>
            <button className="standard" onClick={()=>studio?.seek(-1)} disabled={status?.replay===-1}>{t('resumeLive')}</button>
            <button className="standard" onClick={timeSnapshot}>{t('snapshot')}</button>
            <button className="standard" onClick={()=>studio?.restoreSnapshot()} disabled={!status?.snapshot}>{t('restore')}</button></div>
          </div>}
        </div>
      </section>

      <aside className="inspector" aria-label={t('scene')}>
        <div className="panel-header"><Layers3 size={17}/><h2>{t('scene')}</h2>
          <IconButton label={t('close')} className="mobile-only" onClick={()=>setSmallPanel(false)}><ChevronDown size={16}/></IconButton>
        </div>
        <div className="tabs inspector-tabs">
          <button className={panel==='scene'?'active':''} onClick={()=>setPanel('scene')}>{t('scene')}</button>
          <button className={panel==='object'?'active':''} onClick={()=>setPanel('object')}>{t('object')}</button>
          {status?.mode==='build'&&<button className={panel==='build'?'active':''} onClick={()=>setPanel('build')}>{t('prefab')}</button>}
        </div>
        <div className="panel-content">
          {studio&&status&&panel==='scene'&&<ScenePanel sim={studio} status={status} t={t}/>}
          {studio&&status&&panel==='object'&&<ObjectPanel sim={studio} status={status} t={t}/>}
          {studio&&status&&panel==='build'&&<BuildPanel sim={studio} status={status} t={t}/>}
        </div>
      </aside>

      <section className={'library-strip '+(strip?'strip-closed':'')}>
        <header><button className="section-title" aria-expanded={!strip} onClick={()=>setStrip(v=>!v)}><FolderOpen size={17}/><h2>{t('library')}</h2><ChevronDown size={13}/></button>
          <button className="text-button" onClick={()=>setModal('library')}>{t('allScenarios')} <ArrowUpRight size={14}/></button></header>
        {!strip&&<SceneTiles items={presets.slice(0,4)} active={active} t={t} onSelect={choose}/>}
      </section>
    </main>

    <footer className="statusbar">
      <span><span className={'status-dot '+(status?.playing?'live':'')}/>{t(stateText)}</span>
      <span><Box size={12}/>{status?.objects??0} {t('objects')}</span>
      <span><Activity size={12}/>{status?.steps??0} {prefs.language==='tr'?'adım':'steps'}</span>
      <span className="status-right"><span>{status?.rate??1}×</span><span>{status?.fps??0} FPS</span><span>WebGL2</span></span>
    </footer>

    {modal==='library'&&<Modal title={t('library')} close={close} t={t} className="library-modal">
      <Library active={active} t={t} choose={choose} insert={id=>{studio?.addStructure(id);setPanel('build');setSmallPanel(true);close();}}/>
    </Modal>}
    {modal==='settings'&&<Modal title={t('settings')} close={close} t={t}>
      <Settings prefs={prefs} t={t} patch={p=>setPrefs(previous=>({...previous,...p}))} pin={isTauri()?pin:undefined}
        onPin={()=>{void getCurrentWindow().setAlwaysOnTop(!pin).then(()=>setPin(!pin)).catch(console.error);}}
        capture={()=>void capture(2)}/>
    </Modal>}
    {modal==='files'&&<Modal title={t('sceneFile')} close={close} t={t}>
      <Saves t={t} name={status?.name??''} saves={saves} rename={name=>studio?.setName(name)}
        create={()=>choose('empty')} save={()=>persist()} saveAs={()=>persist(true)} open={load}
        duplicate={s=>{try{upsertScene({...s,name:s.name+' '+(prefs.language==='tr'?'(kopya)':'(copy)')},true);setSaves(getSaves());}catch{notify('saveFailed');}}}
        remove={id=>{try{removeSave(id);setSaves(getSaves());}catch{notify('saveFailed');}}}
        renameSaved={(s,name)=>{try{upsertScene({...s,name});if(studio?.live().id===s.id)studio.setName(name);setSaves(getSaves());}catch{notify('saveFailed');}}}
        exported={()=>{if(studio){const scene=studio.live();download(new Blob([JSON.stringify(scene,null,2)],{type:'application/json'}),slug(scene.name)+'.yikim.json');}}}
        imported={file=>{void readScene(file).then(load).catch(()=>notify('invalid'));}}/>
    </Modal>}
    {modal==='about'&&<Modal title={t('about')} close={close} t={t}>
      <div className="about"><img src="/assets/branding/icon.png" alt=""/><h2>YIKIM</h2><p>The Art of Destruction</p><small><Info size={13}/> 1.0.0 · Three.js · Rapier · Tauri</small></div>
    </Modal>}
  </div>;
}
