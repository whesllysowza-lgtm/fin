// Only presentation preferences are stored here; no account identifiers or financial data.
export type DevicePalette = { start: string; end: string; angle: number };
export const devicePaletteKey = "finance-device-palette-v2";
export const defaultDevicePalette: DevicePalette = {start:"#08756f",end:"#08756f",angle:135};
const validHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
export function normalizeDevicePalette(value: unknown): DevicePalette {
  const v = value as Partial<DevicePalette> | null;
  return {start:validHex(v?.start)?v.start.toLowerCase():defaultDevicePalette.start,end:validHex(v?.end)?v.end.toLowerCase():defaultDevicePalette.end,angle:[90,135,180].includes(v?.angle ?? 0)?v!.angle!:135};
}
// Map discontinued preset pairs only. Keep the account's saved settings intact.
const retiredPairs = new Set(["56309a9462ce","29074b8e35e9","3d0b78b96bff","19082f7539cb","522099d4a0ff"]);
export function retiredPreset(start?:string,end?:string){
  return !!start && !!end && validHex(start) && validHex(end) &&
    retiredPairs.has((start.slice(1)+end.slice(1)).toLowerCase());
}
export function readDevicePalette(storage: Pick<Storage,"getItem">): DevicePalette {
  try {
    const p=normalizeDevicePalette(JSON.parse(storage.getItem(devicePaletteKey)||"null"));
    return retiredPreset(p.start,p.end)?{...defaultDevicePalette}:p;
  } catch {return {...defaultDevicePalette};}
}
export function saveDevicePalette(storage: Pick<Storage,"setItem">, value: DevicePalette) {
  try {storage.setItem(devicePaletteKey,JSON.stringify(normalizeDevicePalette(value)));} catch {}
}
function rgb(hex: string): number[] {return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));}
function hex(values: number[]): string {return "#"+values.map(n=>Math.round(n).toString(16).padStart(2,"0")).join("");}
function mix(a:string,b:string,t:number) { const B=rgb(b);return hex(rgb(a).map((v,i)=>v+(B[i]-v)*t));}
export function contrastRatio(a:string,b:string): number {
  const lum=(c:string)=>rgb(c).map(n=>{const v=n/255;return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4)}).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
  const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
function readable(color:string,background:string,target:string): string {
  for(let i=0;i<=100;i++){const result=mix(color,target,i/100);if(contrastRatio(result,background)>=4.6)return result;}
  return target;
}
function hsl(color:string) {
  const [r,g,b]=rgb(color).map(v=>v/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2;
  const h=d===0?0:max===r?60*((g-b)/d):max===g?60*((b-r)/d+2):60*((r-g)/d+4);
  return {h:(h+360)%360,s:d===0?0:d/(1-Math.abs(2*l-1)),l};
}
function representative(p:DevicePalette) {
  const end=hsl(p.end),start=hsl(p.start);
  return end.s < .15 && start.s >= .15 ? p.start : p.end;
}
export const launcherTones = ["Original","Red","Orange","Gold","Green","Emerald","Teal","Blue","Indigo","Violet","Pink","Ruby"] as const;
export type LauncherTone = typeof launcherTones[number];
export function launcherTone(value:DevicePalette):LauncherTone {
  const {h,s,l}=hsl(representative(normalizeDevicePalette(value)));
  if(s<.16||l<.04||l>.96)return "Original";
  if(h<15||h>=350)return "Red";
  if(h<34)return "Orange";
  if(h<73)return "Gold";
  if(h<145)return "Green";
  if(h<170)return "Emerald";
  if(h<195)return "Teal";
  if(h<240)return "Blue";
  if(h<263)return "Indigo";
  if(h<300)return "Violet";
  if(h<333)return "Pink";
  return "Ruby";
}
export function presentationTokens(value:DevicePalette) {
  const p=normalizeDevicePalette(value),accent=representative(p);
  const {h,s}=hsl(accent);
  return {"--gradient-start":p.start,"--gradient-end":p.end,"--gradient-angle":p.angle+"deg",
    "--custom-hue":String(Math.round(h)),"--custom-saturation":Math.round(s*100)+"%",
    "--palette-light-accent":readable(accent,"#f5f7f7","#000000"),
    "--palette-dark-accent":accent==="#08756f"?"#6adace":readable(accent,"#17262e","#ffffff"),
    "--palette-button-start":readable(p.start,"#ffffff","#000000"),
    "--palette-button-end":readable(p.end,"#ffffff","#000000")};
}
export function applyPresentationTheme(root: HTMLElement, value:DevicePalette) {
  for(const [key,token] of Object.entries(presentationTokens(value)))root.style.setProperty(key,token);
  root.dataset.userThemeActive="true";
}
