import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
const displayName=(v:string)=>v.toLocaleLowerCase("pt-BR").replace(/(^|[\s-])\p{L}/gu,s=>s.toLocaleUpperCase("pt-BR"));
export default function EmeraldSelect({value,onChange,options,placeholder="Selecione",label,className=""}: {value:string;onChange:(v:string)=>void;options:string[];placeholder?:string;label:string;className?:string}) {
 return <Select.Root value={value} onValueChange={onChange}>
  <Select.Trigger type="button" aria-label={label} className={className+" emerald-select"} disabled={!options.some(Boolean)}>
   <Select.Value placeholder={placeholder}/><Select.Icon asChild><ChevronDown size={16}/></Select.Icon>
  </Select.Trigger>
  <Select.Portal><Select.Content position="popper" sideOffset={6} collisionPadding={12} className="emerald-select-menu">
   <Select.ScrollUpButton className="emerald-select-scroll"><ChevronUp size={16}/></Select.ScrollUpButton>
   <Select.Viewport className="emerald-select-viewport">{Array.from(new Set(options.filter(Boolean))).map(option=><Select.Item key={option} value={option} className="emerald-select-item"><Select.ItemText>{displayName(option)}</Select.ItemText><Select.ItemIndicator><Check size={18}/></Select.ItemIndicator></Select.Item>)}</Select.Viewport>
   <Select.ScrollDownButton className="emerald-select-scroll"><ChevronDown size={16}/></Select.ScrollDownButton>
  </Select.Content></Select.Portal>
 </Select.Root>;
}
