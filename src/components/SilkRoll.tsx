"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "./lang";

// The cloth is a continuously advancing texture rather than a pre-rendered video.
// Every strip is projected between two cross sections of the ribbon, so the ink
// follows the changing width, direction and foreshortening of the silk.
const W = 550, H = 680;
type Point = { x: number; y: number; w: number; tilt: number };
type Segment = { points: Point[]; light: (t: number) => number };
const p = (x: number, y: number, w = 115, tilt = -6): Point => ({ x, y, w, tilt });
function line(a: Point, b: Point, n = 36): Point[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return p(a.x + (b.x-a.x)*t, a.y + (b.y-a.y)*t, a.w + (b.w-a.w)*t, a.tilt + (b.tilt-a.tilt)*t);
  });
}
function bezier(a: Point, b: Point, c: Point, d: Point, n = 48): Point[] {
  return Array.from({length:n+1}, (_, i) => {
    const t=i/n,s=1-t, blend=(k:keyof Point)=>s*s*s*a[k]+3*s*s*t*b[k]+3*s*t*t*c[k]+t*t*t*d[k];
    return p(blend("x"),blend("y"),blend("w"),blend("tilt"));
  });
}
// Ordered by the actual feed path: down, curl underneath, wind across to the
// next top, down again, and finally leave the last roller in a hanging sheet.
const run: Segment[] = [
  {points:line(p(100,-40,112,-2),p(87,241,115,-5)),light:t=>0.90+.09*Math.sin(t*Math.PI)},
  {points:bezier(p(87,241),p(65,257),p(66,309),p(102,312)),light:t=>1-.39*Math.sin(Math.PI*t)},
  {points:bezier(p(102,312),p(140,309),p(182,280),p(183,233)),light:t=>.69+.18*t},
  {points:bezier(p(183,233),p(172,197),p(198,200),p(215,219)),light:t=>.8+.20*Math.sin(Math.PI*t)},
  {points:bezier(p(215,219),p(233,252),p(240,300),p(253,369)),light:t=>.97+.03*Math.sin(t*Math.PI)},
  {points:bezier(p(253,369),p(242,392),p(252,451),p(278,454)),light:t=>1-.39*Math.sin(t*Math.PI)},
  {points:bezier(p(278,454),p(327,447),p(353,414),p(353,376)),light:t=>.69+.22*t},
  {points:bezier(p(353,376),p(352,344),p(385,344),p(401,373)),light:t=>.8+.20*Math.sin(t*Math.PI)},
  {points:bezier(p(401,373),p(416,401),p(398,589),p(400,720)),light:t=>.96+.04*Math.sin(t*Math.PI)},
];
const textureHeight = 600;
function texture(): HTMLCanvasElement {
  const c=document.createElement("canvas"); c.width=230; c.height=textureHeight;
  const g=c.getContext("2d")!;
  const grad=g.createLinearGradient(0,0,230,0);
  grad.addColorStop(0,"#c7c4b5"); grad.addColorStop(.035,"#eee9db"); grad.addColorStop(.27,"#fffcf3");
  grad.addColorStop(.5,"#e7e3d7"); grad.addColorStop(.73,"#fbf9ef"); grad.addColorStop(.96,"#e6dfce"); grad.addColorStop(1,"#b9baa9");
  g.fillStyle=grad; g.fillRect(0,0,230,textureHeight);
  // Fine parallel warp and weft threads give the satin its textile grain.
  g.lineWidth=0.5;
  for(let x=2;x<230;x+=3){g.strokeStyle=x%2?"#77796d19":"#ffffff65";g.beginPath();g.moveTo(x,0);g.lineTo(x,textureHeight);g.stroke();}
  for(let y=0;y<textureHeight;y+=4){g.strokeStyle="#a3a18f15";g.beginPath();g.moveTo(0,y);g.lineTo(230,y);g.stroke();}
  const entries=[["MULBERRY SILK","RC–04218","Ivory / S-12","40.00 m","Rack A-03"],["FINE COTTON","RC–04219","Natural / C-08","62.50 m","Rack B-02"],["SATIN WEAVE","RC–04220","Pearl / W-04","25.75 m","Rack A-06"],["SILK BLEND","RC–04221","Cream / S-21","48.20 m","Rack C-01"]];
  for(let i=0;i<entries.length;i++){
    const [title,code,material,len,rack]=entries[i],y=i*150;
    g.fillStyle="#23323b"; g.font="bold 12px Arial";g.fillText(title,12,y+21);
    g.font="10px monospace";g.fillText(code,12,y+35);
    g.fillStyle="#48565a";g.font="10px Arial";g.fillText(material,12,y+51);
    g.fillText("LOCATION",12,y+68);g.fillText("LENGTH",12,y+84);
    g.textAlign="right";g.fillText(rack,218,y+68);g.fillStyle="#25363d";g.font="bold 14px Arial";g.fillText(len,218,y+85);g.textAlign="left";
    g.fillStyle="#1e3c40";
    for(let x=12;x<218;){const w=(x%5===0?3:1.4);g.fillRect(x,y+99,w,13);x+=w+2.2+(x%3)*.35;}
    g.fillStyle="#728572";g.font="bold 8px monospace";g.fillText("•  STOCK VERIFIED",12,y+127);
    g.strokeStyle="#6e817879";g.setLineDash([3,4]);g.beginPath();g.moveTo(12,y+143);g.lineTo(218,y+143);g.stroke();g.setLineDash([]);
  }
  return c;
}
function roller(g: CanvasRenderingContext2D,x:number,y:number,length:number,r:number,kind:"metal"|"green"|"ink",offset:number){
  const colors=kind==="metal"?["#b7c0be","#647780","#d9dbd1","#2b3d47"]:kind==="green"?["#557f71","#204c44","#80a99a","#122e2a"]:["#53636c","#172533","#3e4b55","#101b24"];
  g.save();
  g.shadowColor="#050e1599";g.shadowBlur=18;g.shadowOffsetY=12;
  g.beginPath();g.ellipse(x+length*.48,y+r*.9,length*.64,r*.38,0,0,Math.PI*2);g.fillStyle="#0918208a";g.fill();
  g.shadowBlur=0;g.shadowOffsetY=0;
  const grad=g.createLinearGradient(0,y-r,0,y+r);
  grad.addColorStop(0,colors[3]);grad.addColorStop(.18,colors[0]);grad.addColorStop(.42,colors[2]);grad.addColorStop(.7,colors[1]);grad.addColorStop(1,colors[3]);
  g.fillStyle=grad;g.beginPath();g.moveTo(x,y-r);g.lineTo(x+length,y-r-7);g.ellipse(x+length,y-7,20,r,0,-Math.PI/2,Math.PI/2);g.lineTo(x,y+r);g.closePath();g.fill();
  const cap=g.createLinearGradient(x-22,y-r,x+22,y+r);
  cap.addColorStop(0,colors[0]);cap.addColorStop(.5,colors[1]);cap.addColorStop(1,colors[3]);
  g.fillStyle=cap;g.beginPath();g.ellipse(x,y,23,r,0,0,Math.PI*2);g.fill();
  g.fillStyle="#0a1821";g.beginPath();g.ellipse(x-1,y,14,r*.69,0,0,Math.PI*2);g.fill();
  g.strokeStyle=kind==="green"?"#95c4ad":"#c2a583";g.lineWidth=1.2;g.beginPath();g.ellipse(x-1,y,17,r*.79,0,offset/20,offset/20+Math.PI*.8);g.stroke();
  g.fillStyle="#344650";g.beginPath();g.ellipse(x-2,y,5.8,8,0,0,Math.PI*2);g.fill();
  g.restore();
}
function draw(canvas:HTMLCanvasElement,tex:HTMLCanvasElement,phase:number){
  const g=canvas.getContext("2d")!;
  g.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);g.clearRect(0,0,W,H);
  // Render the cylinders between the near/far ribbon passes for natural occlusion.
  let distance=0;
  function belt(s:Segment){
    for(let i=0;i<s.points.length-1;i++){
      const a=s.points[i],b=s.points[i+1]; const dx=b.x-a.x,dy=b.y-a.y;
      const length=Math.hypot(dx,dy);const sy=((distance*2+phase)%textureHeight+textureHeight)%textureHeight;
      distance+=length;
      const l=Math.max(.6,length*2),src=Math.min(l,textureHeight-sy);
      g.save();
      // Affine mapping of the narrow inked silk slice; 0.5px overlap prevents
      // antialias seams between adjacent cross sections.
      g.transform(a.w/230,a.tilt/230,dx/l,dy/l,a.x,a.y);
      g.drawImage(tex,0,sy,230,src,0,0,230,src+.6);
      if(src<l)g.drawImage(tex,0,0,230,l-src,0,src,230,l-src+.6);
      const shade=1-s.light(i/(s.points.length-1));
      g.fillStyle="rgba(40,48,47,"+shade+")";g.fillRect(0,0,230,l+.4);
      g.restore();
    }
  }
  belt(run[0]); roller(g,76,277,145,35,"metal",phase);
  belt(run[1]);belt(run[2]); roller(g,171,238,146,34,"ink",phase);
  belt(run[3]);belt(run[4]); roller(g,246,418,148,37,"green",phase);
  belt(run[5]);belt(run[6]); roller(g,350,381,152,36,"metal",phase);
  belt(run[7]);belt(run[8]);
  // End caps on the near side stay in front of the draped silk.
  // Soft fade at the open top/bottom edges, like a running feed offscreen.
  const fade=g.createLinearGradient(0,0,0,H);
  fade.addColorStop(0,"#172630");fade.addColorStop(.10,"#17263000");fade.addColorStop(.88,"#17263000");fade.addColorStop(1,"#172630");
  g.fillStyle=fade;g.fillRect(0,0,W,H);
}
export function SilkRoll(){
  const {t}=useT();
  const ref=useRef<HTMLCanvasElement>(null);
  const [paused,setPaused]=useState(false);
  const phase=useRef(0);
  useEffect(()=>{
    const canvas=ref.current;if(!canvas)return;
    const tex=texture();
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf=0,last=0,visible=true;
    const resize=()=>{
      const dpr=Math.min(window.devicePixelRatio||1,2);
      canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);draw(canvas,tex,phase.current);
    };
    const tick=(now:number)=>{
      if(!last)last=now;
      if(!paused&&!reduced.matches&&visible&&!document.hidden)phase.current=(phase.current+Math.min(now-last,50)*.045)%textureHeight;
      last=now;draw(canvas,tex,phase.current);
      if(!paused&&!reduced.matches&&visible&&!document.hidden)raf=requestAnimationFrame(tick);
    };
    const resume=()=>{cancelAnimationFrame(raf);last=0;tick(performance.now());};
    const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resume();});
    resize();io.observe(canvas);
    reduced.addEventListener("change",resume);document.addEventListener("visibilitychange",resume);
    resume();
    return()=>{cancelAnimationFrame(raf);io.disconnect();reduced.removeEventListener("change",resume);document.removeEventListener("visibilitychange",resume);};
  },[paused]);
  return <div className="silk-feed">
    <canvas ref={ref} width={W} height={H} aria-hidden="true" className="silk-feed-canvas"/>
    <div className="silk-tag silk-tag-first" aria-hidden="true"><i/> STOCK VERIFIED <span>40.00 m</span></div>
    <div className="silk-tag silk-tag-second" aria-hidden="true"><i/> LOCATION <span>A-03</span></div>
    <div className="silk-tag silk-tag-third" aria-hidden="true"><i/> TRACEABLE <span>RC-04220</span></div>
    <button type="button" className="silk-pause" onClick={()=>setPaused(v=>!v)} aria-label={t(paused?"Resume silk animation":"Pause silk animation")} aria-pressed={paused}><svg aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="currentColor">{paused ? <path d="M5 2.5 13 8l-8 5.5z" /> : <><rect x="4" y="3" width="3" height="10" rx=".75"/><rect x="9" y="3" width="3" height="10" rx=".75"/></>}</svg></button>
  </div>;
}
