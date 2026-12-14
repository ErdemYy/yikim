import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage();
  await page.goto('http://127.0.0.1:1420/scripts/icon.html');
  const result=await page.evaluate(async()=>{
    const {PhysicsEngine,STEP,initPhysics}=await import('/src/engine/physics.ts');
    const {piece,scenario}=await import('/src/scenes.ts');
    const {Vector3}=await import('/node_modules/.vite/deps/three.js');
    await initPhysics();
    const engine=new PhysicsEngine();
    const reports={};
    const drop=piece('cube',[0,12,0],{breakable:false});
    engine.add(drop);
    engine.playing=true;
    engine.advance(STEP/2);
    if(engine.steps!==0)throw Error('Accumulator advanced early');
    engine.advance(STEP/2);
    if(engine.steps!==1)throw Error('Fixed step');
    for(let i=0;i<419;i++)engine.step();
    const floor=engine.snapshot()[0];
    if(Math.abs(floor.position[1]-.45)>.02)throw Error('CCD or floor contact failed');
    reports.finalCubeY=floor.position[1];
    engine.replaceWorld([drop],[],0);
    for(let i=0;i<120;i++)engine.step();
    if(Math.abs(engine.snapshot()[0].position[1]-12)>.002)throw Error('Zero gravity failed');

    const slider=piece('sphere',[0,.45,-7],{linear:[0,0,24],breakable:false});
    const target=piece('cube',[0,.45,0],{breakable:false});
    engine.replaceWorld([slider,target],[],9.81);
    for(let i=0;i<45;i++)engine.step();
    const slid=engine.snapshot().find(p=>p.id===target.id).position[2];
    if(slid<.6)throw Error('Collision did not transfer momentum');
    reports.targetDeltaZ=slid;

    const source=piece('block',[0,1,0]);
    engine.replaceWorld([source],[],9.81);
    const right={x:1,y:0,z:0};
    engine.hit(engine.entries.get(source.id),new Vector3(right.x,right.y,right.z),1,new Vector3(0,1,0));
    const pieces=engine.snapshot();
    if(pieces.length<5||!pieces.every(p=>p.fragment))throw Error('Fracture failed');
    reports.fragments=pieces.length;
    for(let i=0;i<180;i++)engine.step();
    if(engine.snapshot().some(p=>!p.position.every(Number.isFinite)||p.position[1]<-.12))throw Error('Invalid debris pose');

    const intro=scenario('intro','test');
    engine.replaceWorld(intro.pieces,intro.bonds,9.81);
    for(let i=0;i<180;i++)engine.step();
    if(engine.entries.size!==35)throw Error('Idle tower fractured');
    reports.idleTowerTop=Math.max(...engine.snapshot().map(p=>p.position[1]));
    if(reports.idleTowerTop<4.2)throw Error('Idle tower collapsed');
    const stones=Array.from({length:180},(_,i)=>piece('rock',[(i%15-7)*1.15,3+Math.floor(i/90)*2,(Math.floor(i/15)%6-3)*1.22],{breakable:false}));
    engine.replaceWorld(stones,[],9.81);
    const start=performance.now();
    for(let i=0;i<240;i++)engine.step();
    reports.msPerPhysicsStep=(performance.now()-start)/240;
    reports.benchmarkBodies=stones.length;
    engine.dispose();
    return reports;
  });
  assert.equal(result.benchmarkBodies,180);
  console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
