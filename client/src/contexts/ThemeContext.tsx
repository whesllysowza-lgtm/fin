import React,{createContext,useContext,useEffect,useState} from "react";
import {setNativeSystemBars} from "@/lib/nativeAppearance";
type Theme="light"|"dark";type Mode=Theme|"auto";
const ThemeContext=createContext<{theme:Theme;mode:Mode;setMode:(v:Mode)=>void;toggleTheme?:()=>void;switchable:boolean}|undefined>(undefined);
export function ThemeProvider({children,defaultTheme="light",switchable=false}:{children:React.ReactNode;defaultTheme?:Theme;switchable?:boolean}){
const [mode,setMode]=useState<Mode>(()=>{try{const v=localStorage.getItem("finance-theme-mode");return v==="light"||v==="dark"?v:"auto"}catch{return "auto"}});
const [system,setSystem]=useState<Theme>(()=>typeof window!=="undefined"&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");
useEffect(()=>{const q=window.matchMedia("(prefers-color-scheme: dark)");const update=()=>setSystem(q.matches?"dark":"light");q.addEventListener("change",update);update();return()=>q.removeEventListener("change",update)},[]);
const theme=switchable?(mode==="auto"?system:mode):defaultTheme;
useEffect(()=>{document.documentElement.classList.toggle("dark",theme==="dark");document.documentElement.style.colorScheme=theme;void setNativeSystemBars(theme==="dark").catch(()=>{});document.querySelector('meta[name="theme-color"]')?.setAttribute("content",theme==="dark"?"#000000":document.documentElement.classList.contains("android-native")?"#e6ebec":"#ffffff");try{localStorage.setItem("finance-theme-mode",mode)}catch{}},[theme,mode]);
return <ThemeContext.Provider value={{theme,mode,setMode,toggleTheme:switchable?()=>setMode(theme==="dark"?"light":"dark"):undefined,switchable}}>{children}</ThemeContext.Provider>}
export function useTheme(){const c=useContext(ThemeContext);if(!c)throw new Error("ThemeProvider ausente");return c;}
