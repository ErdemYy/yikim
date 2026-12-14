import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';

export function IconButton({label,children,className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>&{label:string;children:ReactNode}){
  return <button {...props} className={'icon-button '+className} title={label} aria-label={label}>{children}</button>;
}
export function Choice({label,children,className='',...props}:SelectHTMLAttributes<HTMLSelectElement>&{label:string;children:ReactNode}){
  return <div className={'choice '+className}><select {...props} title={label} aria-label={label}>{children}</select><ChevronDown size={13}/></div>;
}
export function Range({label,value, min=0,max=1,step=.01,onChange,display}:{label:string;value:number;min?:number;max?:number;step?:number;onChange:(value:number)=>void;display?:string}){
  return <label className="range"><span>{label}<output>{display??Math.round(value*100)+'%'}</output></span><input type="range" value={value} min={min} max={max} step={step} onChange={event=>onChange(event.target.valueAsNumber)} style={{'--progress':((value-min)/(max-min)*100)+'%'} as React.CSSProperties}/></label>;
}
export function Toggle({label,value,onChange}:{label:string;value:boolean;onChange:(value:boolean)=>void}){
  return <label className="toggle"><span>{label}</span><input type="checkbox" checked={value} onChange={event=>onChange(event.target.checked)}/><i/></label>;
}
export function Row({label,children}:{label:string;children:ReactNode}){
  return <div className="form-row"><span>{label}</span>{children}</div>;
}
