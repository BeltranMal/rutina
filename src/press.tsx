import { useEffect, useRef, useState } from "preact/hooks";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const V = T.Vector3;
const graphite = 0x283441, steel = 0x819198, skin = 0xe6ded0, gold = 0xffb518;

function studio(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setSize(780, 780, false);
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-93,93,93,-93,1,800);
  scene.add(new T.HemisphereLight(0xfffafa,0x8595ae,1.65));
  for (const [x,y,z,power] of [[80,170,120,2],[-120,80,-80,3]]) {
    const light = new T.DirectionalLight(0xffffff,power);
    light.position.set(x,y,z); scene.add(light);
  }
  const sphere = new T.SphereGeometry(1,32,24);
  function mesh(g:T.BufferGeometry,c:number,x:number,y:number,z:number) {
    const m = new T.Mesh(g,new T.MeshStandardMaterial({color:c,roughness:.58,metalness:c===steel?.55:0}));
    m.position.set(x,y,z); scene.add(m); return m;
  }
  function oval(c:number,x:number,y:number,z:number,w:number,h:number,d:number) {
    const m=mesh(sphere,c,x,y,z); m.scale.set(w,h,d); return m;
  }
  function box(c:number,x:number,y:number,z:number,w:number,h:number,d:number) {
    return mesh(new RoundedBoxGeometry(w,h,d,3,Math.min(2,w/3,h/3,d/3)),c,x,y,z);
  }
  function align(m:T.Mesh,a:T.Vector3,b:T.Vector3) {
    m.position.lerpVectors(a,b,.5);
    const dir=b.clone().sub(a);
    m.scale.y=dir.length();
    m.quaternion.setFromUnitVectors(new V(0,1,0),dir.normalize());
  }
  function limb(a:T.Vector3,b:T.Vector3,r:number,end:number,c:number) {
    const g=new T.LatheGeometry([[0,-.5],[r*.8,-.48],[r,-.33],[r*.98,-.1],[end,.4],[end*.85,.49],[0,.5]].map(([x,y])=>new T.Vector2(x,y)),28);
    g.computeVertexNormals();
    const m=mesh(g,c,0,0,0); align(m,a,b); return m;
  }
  box(graphite,0,1,12,95,2,133);
  box(steel,0,5,-24,76,5,9); box(steel,0,5,8,8,5,65);
  box(steel,0,24,6,7,38,7); box(graphite,0,44,8,35,7,38);
  box(steel,0,70,-21,6,130,6);
  box(graphite,0,87,-13,35,79,9).rotation.x=-.06;
  box(steel,0,134,-21,85,6,7);
  for(let i=0;i<12;i++) box(0x485966,0,11+i*3.7,-35,30,3,15);
  box(gold,0,28,-27,5,2,3);
  oval(graphite,0,57,1,18,11,14);
  oval(0x455363,0,77,0,15,24,11);
  oval(0x455363,0,96,0,22,18,13);
  oval(gold,0,98,1,22.4,13,12.6);
  oval(skin,0,114,0,7,12,7);
  oval(skin,0,131,1,10,13,11);
  oval(skin,0,125,5,8,8,8);
  oval(skin,0,130,12,1.8,3,2);
  for(const s of [-1,1]) { oval(graphite,3.9*s,132,10.8,1,.8,.6); oval(skin,9.7*s,130,0,1.6,3,2); }
  oval(graphite,0,137,-1,10.5,8,11);
  const sides=[-1,1].map(s=>{

    const hip=new V(s*10,57,2), knee=new V(s*16,52,43), ankle=new V(s*17,10,49);
    limb(hip,knee,11,7,graphite); oval(graphite,knee.x,52,43,7,7,7);
    limb(knee,ankle,7,3.6,0x576776);
    oval(skin,ankle.x,8,55,6,5,13); box(graphite,ankle.x,4,55,12,3,26);
    const shoulder=new V(s*21,102,1);
    oval(skin,shoulder.x,102,1,8,8,8);
    const upper=limb(shoulder,knee,7,4.8,skin), fore=limb(shoulder,knee,5.5,3.5,skin);
    const elbow=oval(skin,0,0,0,4.9,4.9,4.9), hand=oval(skin,0,0,0,5,6,5);
    const lever=box(steel,0,0,0,4,1,4), grip=box(graphite,0,0,0,22,3.5,3.5);
    box(steel,s*43,155,9,5,5,67); box(steel,s*41,144,-21,8,26,6);
    const pivot=new V(s*43,155,40);
    oval(gold,pivot.x,155,40,4,4,4);
    return (t:number)=>{
      const z=21+39*t;
      const wrist=new V(s*29,155-Math.sqrt(63**2-(z-40)**2),z);
      const axis=wrist.clone().sub(shoulder), length=axis.length(); axis.normalize();
      const bend=new V(s,-.72,0); bend.addScaledVector(axis,-bend.dot(axis)).normalize();
      const joint=shoulder.clone().lerp(wrist,.5).addScaledVector(bend,Math.sqrt(31*31-length*length/4));
      align(upper,shoulder,joint); align(fore,joint,wrist);
      elbow.position.copy(joint); hand.position.copy(wrist);
      grip.position.set(s*34,wrist.y,wrist.z);
      align(lever,pivot,new V(s*43,wrist.y,wrist.z));
    };
  });
  return {
    draw(t:number,angle:number) {
      sides.forEach(move=>move(t));
      camera.position.set(300*Math.sin(angle),110,18+300*Math.cos(angle));
      camera.lookAt(0,79,18); renderer.render(scene,camera);
    },
    dispose() {
      scene.traverse(m=>{if(m instanceof T.Mesh){m.geometry.dispose();m.material.dispose();}});
      renderer.dispose();
    }
  };
}

export function Press() {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [angle,rotate]=useState(.61), [playing,play]=useState(()=>!matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [failed,fail]=useState(false);
  const model=useRef<ReturnType<typeof studio>|null>(null), phase=useRef(0);
  useEffect(()=>{
    if(!canvas.current?.getContext("webgl2",{antialias:true,alpha:true})){fail(true);return;}
    model.current=studio(canvas.current);
    return ()=>model.current?.dispose();
  },[]);
  useEffect(()=>{
    let id=0, last=performance.now();
    function draw(now:number){
      if(playing) phase.current+=(now-last)*Math.PI/1850;
      last=now;
      model.current?.draw((1-Math.cos(phase.current))/2,angle);
      if(playing && model.current) id=requestAnimationFrame(draw);
    }
    draw(last); return ()=>cancelAnimationFrame(id);
  },[playing,angle]);
  if(failed) return <p>Este dispositivo no admite 3D. Usá las fotos de inicio y final.</p>;
  return <div class="stage press">
    <canvas ref={canvas} aria-label="Press sentado con respaldo, pies apoyados y pecho resaltado" role="img"/>
    <label>Girar vista<input type="range" min="-1.6" max="1.6" step=".01" value={angle} onInput={e=>rotate(+e.currentTarget.value)}/></label>
    <div class="stage-controls">
      <button onClick={()=>play(!playing)}>{playing?"Pausar":"Reproducir"}</button>
      {["Inicio","Extensión"].map((name,i)=><button key={name} onClick={()=>{play(false);phase.current=i*Math.PI;model.current?.draw(i,angle);}}>{name}</button>)}
    </div>
  </div>;
}
