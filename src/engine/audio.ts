import { clamp } from '../model';
import type { Environment, Preferences, V3 } from '../model';
import type { Impact } from './physics';

export class AudioEngine {
  private context?:AudioContext;
  private master?:GainNode;
  private physics?:GainNode;
  private ambience?:GainNode;
  private ui?:GainNode;
  private loop?:AudioBufferSourceNode;
  private buffers=new Map<string,Promise<AudioBuffer>>();
  private last=new Map<string,number>();
  private active=0;
  private environment:Environment='industrial';
  private running=true;
  private disabled=false;
  private wanted?:Preferences;
  camera:V3=[0,0,0];
  cameraRight:V3=[1,0,0];
  async unlock(){
    if(this.disabled)return;
    if(!this.context){
      this.context=new AudioContext();
      this.master=this.context.createGain();
      this.physics=this.context.createGain();
      this.ambience=this.context.createGain();
      this.ui=this.context.createGain();
      for(const node of [this.physics,this.ambience,this.ui])node.connect(this.master);
      this.master.connect(this.context.destination);
      if(this.wanted)this.settings(this.wanted);
      void this.startLoop();
    }
    if(this.context.state==='suspended') await this.context.resume().catch(()=>{});
  }
  settings(prefs:Preferences){
    this.wanted=prefs;
    const context=this.context;
    if(!context)return;
    this.master?.gain.setTargetAtTime(this.running?prefs.master:0,context.currentTime,.045);
    this.physics?.gain.setTargetAtTime(prefs.physics,context.currentTime,.045);
    this.ambience?.gain.setTargetAtTime(prefs.ambient,context.currentTime,.045);
    this.ui?.gain.setTargetAtTime(prefs.ui,context.currentTime,.045);
  }
  visible(on:boolean){this.running=on;if(this.wanted)this.settings(this.wanted);}
  private buffer(name:string) {
    let buffer=this.buffers.get(name);
    if(!buffer){
      const context=this.context!;
      buffer=fetch('/assets/audio/'+name+'.wav').then(r=>r.arrayBuffer()).then(b=>context.decodeAudioData(b));
      this.buffers.set(name,buffer);
    }
    return buffer;
  }
  setEnvironment(env:Environment){
    if(this.environment===env)return;
    this.environment=env;
    this.loop?.stop();
    this.loop=undefined;
    void this.startLoop();
  }
  private async startLoop(){
    const context=this.context;
    const environment=this.environment;
    if(!context||!this.ambience)return;
    try{
      const buffer=await this.buffer(environment);
      if(this.disabled||this.environment!==environment||this.loop)return;
      this.loop=context.createBufferSource();
      this.loop.buffer=buffer;this.loop.loop=true;this.loop.connect(this.ambience);
      this.loop.start();
    }catch{/* Audio remains optional if the device is unavailable. */}
  }
  async click(){
    if(!this.context||!this.ui||!this.running)return;
    try{
      const buffer=await this.buffer('click');
      if(this.disabled)return;
      const source=this.context.createBufferSource();
      source.buffer=buffer;source.connect(this.ui);source.start();
    }catch{/* A UI action remains usable with the audio device unavailable. */}
  }
  async impact(event:Impact,rate:number){
    const context=this.context;
    if(!context||!this.physics||!this.running||this.active>=15)return;
    const key=event.movement??event.material;
    const last=this.last.get(key)??-1;
    if(context.currentTime-last<(event.movement?.25:event.broken?.026:.062))return;
    this.last.set(key,context.currentTime);
    this.active++;
    try{
      const buffer=await this.buffer(event.movement??event.material+'-'+Math.floor(Math.random()*3));
      if(this.disabled||!this.running){this.active--;return;}
      const source=context.createBufferSource();
      const volume=context.createGain();
      const pan=context.createStereoPanner();
      const offset=event.position.map((n,i)=>n-this.camera[i]);
      const distance=Math.hypot(...offset);
      source.buffer=buffer;source.playbackRate.value=(.85+Math.random()*.32)*clamp(Math.sqrt(rate),.58,1.35);
      volume.gain.value=clamp(event.power*.095,.09,1.12)*clamp(22/Math.max(1,distance),.2,1);
      pan.pan.value=clamp(offset.reduce((sum,n,i)=>sum+n*this.cameraRight[i],0)/Math.max(6,distance*.8),-.88,.88);
      source.connect(volume).connect(pan).connect(this.physics);
      source.onended=()=>{this.active--;source.disconnect();volume.disconnect();pan.disconnect();};
      source.start();
    }catch{this.active--;}
  }
  dispose(){this.disabled=true;void this.context?.close();}
}
