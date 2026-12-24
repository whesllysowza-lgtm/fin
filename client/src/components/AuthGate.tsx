import { Capacitor } from "@capacitor/core";
import { FinanceBiometric, setVaultUser, unlockOffline, offlineUser, clearOfflineSession } from "@/lib/nativeBiometric";
import { FormEvent, useEffect, useState } from "react";
import { KeyRound, MailCheck, Fingerprint, Eye, EyeOff } from "lucide-react";
import AuroraThemeButton from "@/components/AuroraThemeButton";
import { supabase } from "@/lib/supabase";

type AuthGateProps = { children: React.ReactNode };
type AuthMode = "login" | "signup" | "forgot" | "recovery";

function friendlyAuthError(message: string) {
  if (message.includes("Invalid login")) return "E-mail ou senha incorretos.";
  if (message.toLowerCase().includes("password should be at least")) return "A senha precisa ter pelo menos 6 caracteres.";
  if (message.toLowerCase().includes("user already registered")) return "Este e-mail já está cadastrado. Tente entrar.";
  return message;
}

export default function AuthGate({ children }: AuthGateProps) {
  const [sessionReady, setSessionReady] = useState(() => Capacitor.isNativePlatform());
  const [signedIn, setSignedIn] = useState(false);
  const [nativeLocked,setNativeLocked]=useState(false);
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const native = Capacitor.isNativePlatform();
  const newPasswordMin = native ? 12 : 6;
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [digitalAccounts,setDigitalAccounts]=useState<{userId:string;email:string}[]>([]);
  const [digitalUser,setDigitalUser]=useState("");
  useEffect(()=>{if(!native||signedIn)return;let active=true;void FinanceBiometric.status().then(s=>{if(active){setDigitalAccounts(s.accounts);setDigitalUser(s.accounts.length===1?s.accounts[0].userId:"");}}).catch(()=>{});return()=>{active=false;};},[native,signedIn]);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSignedIn(Boolean(data.session) || Boolean(native && offlineUser()));
      if(active)setSessionReady(true);
    }).catch(() => {
      if (!active) return;
      setSessionReady(true);
      setError("Não foi possível verificar sua sessão. Tente entrar novamente.");
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, currentSession) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY") setMode("recovery");
      setSignedIn(Boolean(currentSession) || Boolean(native && offlineUser()));
      if(!native || event!=="INITIAL_SESSION")setSessionReady(true);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  const resetNotice = () => { setMessage(""); setError(""); };
  const goTo = (nextMode: AuthMode) => { setMode(nextMode); setPassword(""); setPasswordConfirm(""); resetNotice(); };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    resetNotice();
    if (busy) return;
    setBusy(true);
    try {
    if (mode === "forgot") {
      if (!email.trim()) { setBusy(false); setError("Informe o e-mail cadastrado."); return; }
      const redirectTo = native ? "https://fin-eight-gules.vercel.app/" : `${window.location.origin}/`;
      const result = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      setBusy(false);
      if (result.error) setError(friendlyAuthError(result.error.message));
      else setMessage("Enviamos um link de recuperação. Verifique sua caixa de entrada e também o spam.");
      return;
    }
    if (mode === "recovery") {
      if (password.length < newPasswordMin) { setBusy(false); setError(`A nova senha precisa ter pelo menos ${newPasswordMin} caracteres.`); return; }
      if (password !== passwordConfirm) { setBusy(false); setError("As senhas não conferem."); return; }
      const result = await supabase.auth.updateUser({ password });
      setBusy(false);
      if (result.error) setError(friendlyAuthError(result.error.message));
      else { setMessage("Senha alterada com sucesso. Sua conta está protegida."); setPassword(""); setPasswordConfirm(""); setMode("login"); }
      return;
    }
    const minLength = mode === "signup" ? newPasswordMin : 6;
    if (!email.trim() || password.length < minLength) { setBusy(false); setError(`Use um e-mail válido e uma senha com pelo menos ${minLength} caracteres.`); return; }
    if(native){await FinanceBiometric.lock();clearOfflineSession();setVaultUser("");}
    const result = mode === "login"
      ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
      : await supabase.auth.signUp({ email: email.trim(), password });
    setBusy(false);
    if (result.error) { setError(friendlyAuthError(result.error.message)); return; }
    // Password login must not erase the enrolled biometric vault.
    if (mode === "signup" && !result.data.session) setMessage("Cadastro criado. Confirme o e-mail recebido e depois entre na sua conta.");
    else {setNativeLocked(false);setMessage("Conta pronta. Carregando sua planilha...");}
    } catch {
      setError("Não foi possível concluir a solicitação. Verifique sua conexão e tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  const signInDigital = async () => {
    if(native){if(busy)return;resetNotice();setBusy(true);try{if(!digitalUser)throw new Error("Selecione uma conta cadastrada para entrar com digital.");const status=await FinanceBiometric.status({userId:digitalUser});if(status.userId!==digitalUser)throw new Error("Entre com sua senha primeiro e cadastre a digital nas configurações.");const result=await FinanceBiometric.authenticate({enroll:false,userId:digitalUser});if(!result.session)throw new Error("Sessão indisponível.");const session=JSON.parse(result.session);if(session.user?.id!==status.userId)throw new Error("Conta incompatível.");setVaultUser(session.user.id);unlockOffline(session);setSignedIn(true);setNativeLocked(false);return;}catch(e){setVaultUser("");setError(e instanceof Error?e.message:"Digital indisponível. Use sua senha.");}finally{setBusy(false);}return;}
    if (busy) return; resetNotice();
    if (!window.isSecureContext || !window.PublicKeyCredential) {setError("Este navegador não oferece suporte a chaves de acesso. Use sua senha.");return;}
    setBusy(true);try {const {data,error}=await supabase.auth.signInWithPasskey();if(error){setError(error.code==="passkey_disabled"?"A digital ainda precisa ser habilitada no serviço de autenticação. Use sua senha.":"Não foi possível entrar com a chave de acesso. Confira o dispositivo ou use sua senha.");}else if(!data.session){setError("Não foi possível iniciar a sessão. Use sua senha.");}}catch{setError("A autenticação foi cancelada ou não está disponível. Use sua senha.");}finally{setBusy(false);}
  };

  if (!sessionReady) return <div className="auth-loading">Carregando acesso seguro...</div>;
  if (signedIn && !nativeLocked && mode !== "recovery") return <>{children}</>;

  const isRecovery = mode === "recovery";
  const title = isRecovery ? "Criar nova senha" : mode === "forgot" ? "Recuperar acesso" : "Sua conta, seus dados";
  const description = isRecovery ? "Escolha uma nova senha para voltar à sua planilha financeira." : mode === "forgot" ? "Enviaremos um link seguro para o seu e-mail cadastrado." : native ? "Controle suas finanças com segurança e praticidade." : "Cada usuário terá uma planilha individual, sem misturar informações com outras pessoas.";
  return <main className={native ? "auth-screen violet-auth palette-auth" : "auth-screen palette-auth"}><section className="auth-card" aria-labelledby="auth-title"><AuroraThemeButton /><div className={`auth-logo${isRecovery || mode === "forgot" ? "" : " palette-logo"}`}>{isRecovery || mode === "forgot" ? <KeyRound size={24} /> : <img src="/icons/premium-mobile.jpg?v=106" alt="" onError={e=>{e.currentTarget.style.display="none";e.currentTarget.parentElement?.setAttribute("data-logo-error","true")}} style={{width:"100%",height:"100%",objectFit:"cover",borderRadius:12}}/>}</div><span className="modal-kicker">{native ? "FINANÇAS PREMIUM" : "FINANÇAS PREMIUM · WEB"}</span><h1 id="auth-title">{title}</h1><p>{description}</p><form onSubmit={submit} className="auth-form">
    {!isRecovery && <label>E-MAIL<input type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={native ? "Seu e-mail" : "voce@email.com"} /></label>}
    {mode !== "forgot" && <label>{isRecovery ? "NOVA SENHA" : "SENHA"}<div className={native ? "violet-password-field" : "auth-password-field"}><input type={showPassword ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete={isRecovery ? "new-password" : mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={mode==="signup"||isRecovery?`Mínimo de ${newPasswordMin} caracteres`:native?"Sua senha":"Mínimo de 6 caracteres"} />{native && <button className="native-password-toggle" type="button" aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)}>{showPassword ? <EyeOff size={20}/> : <Eye size={20}/>}</button>}</div></label>}
    {isRecovery && <label>CONFIRMAR NOVA SENHA<input type="password" autoComplete="new-password" value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} placeholder="Digite novamente" /></label>}
    <button type="submit" disabled={busy}>{busy ? "Aguarde..." : isRecovery ? "Salvar nova senha" : mode === "forgot" ? "Enviar link por e-mail" : mode === "login" ? "Entrar" : "Criar minha conta"}</button>
  </form>{native && mode==="login" && digitalAccounts.length>0 && <label>Conta para acesso com digital<select aria-label="Conta para acesso com digital" value={digitalUser} disabled={busy} onChange={e=>setDigitalUser(e.target.value)}><option value="">Selecione a conta</option>{digitalAccounts.map(a=><option key={a.userId} value={a.userId}>{a.email||"Digital cadastrada anteriormente"}</option>)}</select></label>}{mode==="login" && <button type="button" className="premium-passkey-button" disabled={busy} onClick={()=>void signInDigital()}><Fingerprint size={23} strokeWidth={1.8} aria-hidden="true"/> Entrar Com Digital</button>}{native && mode==="login" && <small className="native-auth-note">No primeiro acesso, entre com sua senha e ative a digital nas configurações.</small>}{message && <p className="auth-message" role="status"><MailCheck size={15} /> {message}</p>}{error && <p className="auth-error" role="alert">{error}</p>}
  {mode === "login" && <button type="button" className="auth-forgot" onClick={() => goTo("forgot")}>Esqueci minha senha</button>}
  {!isRecovery && <button type="button" className="auth-switch" onClick={() => goTo(mode === "login" || mode === "forgot" ? "signup" : "login")}>{mode === "signup" ? "Já tenho uma conta" : native ? "Criar minha conta" : "Ainda não tenho conta"}</button>}
  {mode === "forgot" && <button type="button" className="auth-back" onClick={() => goTo("login")}>Voltar para entrar</button>}
  </section></main>;
}
