export function wakeCommand(text:string):string|null {
 const match=text.trim().match(/^(?:(?:oi|ei|olá|ola|hey|ok|bom dia|boa tarde|boa noite)[\s,!.:-]+)?batata(?=$|[\s,!.?:;…-])([\s\S]*)$/i);
 return match?match[1].replace(/^[\s,!.?:;…-]+/,"").trim():null;
}
export function greetingName(account:string,profile:string):string {
 const clean=(s:string)=>s.trim()&&!s.includes("@")&&!/^(usuário|usuario|user)$/i.test(s.trim())?s.trim():"";
 return clean(account)||clean(profile);
}

export function heardDelay(emptyCycles:number):number{return Math.min(5000,1200+Math.max(0,emptyCycles)*600);}
