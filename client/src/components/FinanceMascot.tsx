import {useEffect,useRef,useState,useId} from "react";
type Props={leftover:number;activityKey:number;visible?:boolean};
type Action="walk"|"sniff"|"rest"|"happy";
export default function FinanceMascot({leftover,activityKey,visible=true}:Props){
 const stage=useRef<HTMLDivElement>(null), animal=useRef<HTMLButtonElement>(null);
 const state=useRef({x:0,dir:1,action:"rest" as Action,until:0,last:0});
 const [action,setAction]=useState<Action>("rest"),[dir,setDir]=useState(1);
 const id=useId().replace(/:/g,""),positive=leftover>0;
 const react=()=>{state.current.action=positive?"happy":"sniff";state.current.until=performance.now()+1700;setAction(state.current.action)};
 useEffect(()=>{if(!visible)return;const m=window.matchMedia("(prefers-reduced-motion: reduce)");let frame=0;const s=state.current;s.last=0;s.until=0;
 const tick=(now:number)=>{const max=Math.max(0,(stage.current?.clientWidth||0)-(animal.current?.offsetWidth||0));const dt=Math.min(.05,Math.max(0,(now-(s.last||now))/1000));s.last=now;
 if(m.matches){s.x=max/2;if(s.action!=="rest"){s.action="rest";setAction("rest")}}else{
 if(now>=s.until){const r=Math.random();s.action=r<.60?"walk":r<.82?"sniff":r<.95?"rest":positive?"happy":"sniff";s.until=now+(s.action==="walk"?2200+Math.random()*4500:1400+Math.random()*2500);setAction(s.action)}
 if(s.action==="walk"){s.x+=s.dir*34*dt;if(s.x>=max||s.x<=0){s.x=Math.max(0,Math.min(max,s.x));s.dir=s.x>=max?-1:1;setDir(s.dir);s.action="sniff";setAction("sniff");s.until=now+700;}}
 }s.x=Math.max(0,Math.min(max,s.x));if(animal.current)animal.current.style.transform=`translate3d(${s.x}px,0,0)`;frame=requestAnimationFrame(tick)};
 frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)},[visible,positive]);
 useEffect(()=>{if(visible&&activityKey>0){state.current.action=positive?"happy":"sniff";state.current.until=performance.now()+1800;setAction(state.current.action)}},[activityKey,positive,visible]);
 if(!visible)return null;
 return <div className="premium-pet-stage" ref={stage}><button ref={animal} type="button" className={`premium-pet pet-${action}`} onClick={react} aria-label="Interagir com o porquinho financeiro"><svg className="pet-svg" style={{transform:`scaleX(${dir})`}} viewBox="0 0 200 132" aria-hidden="true"><defs><radialGradient id={id+"body"} cx="38%" cy="25%" r="85%"><stop stopColor="#ffdccf"/><stop offset=".62" stopColor="#eaa492"/><stop offset="1" stopColor="#b96661"/></radialGradient><radialGradient id={id+"head"} cx="38%" cy="25%" r="85%"><stop stopColor="#ffe0d4"/><stop offset="1" stopColor="#d98c80"/></radialGradient></defs>
 <ellipse className="pet-shadow" cx="99" cy="119" rx="65" ry="7" fill="#777" opacity=".22"/>
 <g className="pet-body">
 <g fill="#bf7771"><g className="pet-leg pet-leg-b"><path d="M59 83Q55 99 60 112L73 112Q77 100 77 84Z"/><rect x="59" y="107" width="15" height="8" rx="3" fill="#875758"/></g><g className="pet-leg pet-leg-a"><path d="M124 83Q120 99 125 112L138 112Q142 100 142 84Z"/><rect x="124" y="107" width="15" height="8" rx="3" fill="#875758"/></g></g>
 <path className="pet-tail" d="M39 63C12 63 17 40 28 48C38 57 20 63 19 53" fill="none" stroke="#d98c80" strokeWidth="5" strokeLinecap="round"/>
 <ellipse cx="85" cy="69" rx="57" ry="37" fill={`url(#${id}body)`}/>
 <g fill="#e6a08d"><g className="pet-leg pet-leg-a"><path d="M49 86Q44 100 50 115L64 115Q70 101 68 87Z"/><rect x="49" y="109" width="16" height="8" rx="3" fill="#925e5b"/></g><g className="pet-leg pet-leg-b"><path d="M111 88Q107 103 112 115L126 115Q131 101 130 86Z"/><rect x="111" y="109" width="16" height="8" rx="3" fill="#925e5b"/></g></g>
 <g className="pet-head"><path d="M122 43Q116 15 136 18L147 44" fill="#cf8378"/><ellipse cx="142" cy="65" rx="36" ry="32" fill={`url(#${id}head)`}/><g className="pet-ear"><path d="M124 48Q105 22 120 16Q142 13 142 42Z" fill="#e6a08d"/><path d="M125 38Q117 23 122 22Q133 22 135 39Z" fill="#b96e6d"/></g><ellipse cx="170" cy="75" rx="23" ry="17" fill="#efb6a7"/><ellipse cx="164" cy="75" rx="3.2" ry="5" fill="#a45d60"/><ellipse cx="179" cy="75" rx="3.2" ry="5" fill="#a45d60"/><g className="pet-eye"><ellipse cx="150" cy="57" rx="5.2" ry="6.5" fill="#39252b"/><circle cx="151.5" cy="55" r="1.8" fill="#fff"/></g><path d="M143 84q6 5 12 0" fill="none" stroke="#a45d60" strokeWidth="1.8" strokeLinecap="round"/></g>
 </g></svg></button></div>;
}
