import { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useCRM } from '../hooks/useCRM';
import { supabase, demoAllowed } from '../services/supabase';
import { recordSecurityEvent } from '../services/platformAdmin';
import { Button } from '../components/ui/button';

export default function VerticeLogin({ admin = false, onBack }: { admin?: boolean; onBack: () => void }) {
  const { startDemo, loading } = useCRM();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function login(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError('');
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (!error) void recordSecurityEvent('auth.login_succeeded', null, 'info', { admin_route: admin }).catch(() => undefined);
      else setError('Não foi possível entrar. Confira o e-mail e a senha.');
    } catch {
      setError('Não foi possível conectar. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }
  async function recover() {
    if (!supabase || busy || !email) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      if (error) toast.error(error.message);
      else toast.success('Se o e-mail estiver cadastrado, você receberá as instruções.');
    } catch {
      toast.error('Não foi possível enviar as instruções. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="vertice-login">
      <section className="vertice-login-main" aria-label="Acesso à plataforma">
        <header className="vertice-login-header">
          <div className="vertice-wordmark">Vértice<span>by EJUVV</span></div>
          {admin ? <a className="vertice-back" href="/"><ArrowLeft size={17}/> Voltar ao site</a> : <button type="button" className="vertice-back" onClick={onBack}><ArrowLeft size={17}/> Voltar ao site</button>}
        </header>
        <div className="vertice-login-body">
          {admin && <span className="vertice-admin-label"><ShieldCheck size={15}/> Administração da plataforma</span>}
          <h1>Bem-vindo ao Vértice<span>.</span></h1>
          <p className="vertice-login-intro">{admin ? 'Entre com sua conta administrativa autorizada.' : 'Entre para acessar o espaço de trabalho da sua empresa.'}</p>
          {supabase ? (
            <form onSubmit={login} className="vertice-login-fields">
              <label htmlFor="vertice-email">E-mail</label>
              <div className="vertice-login-input"><Mail size={19} aria-hidden="true"/><input id="vertice-email" type="email" autoComplete="username" required placeholder="voce@empresa.com.br" value={email} onChange={e=>setEmail(e.target.value)}/></div>
              <label htmlFor="vertice-password">Senha</label>
              <div className="vertice-login-input"><LockKeyhole size={19} aria-hidden="true"/><input id="vertice-password" type={showPassword?'text':'password'} autoComplete="current-password" required placeholder="Digite sua senha" value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" aria-label={showPassword?'Ocultar senha':'Mostrar senha'} aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>
              <button type="button" className="vertice-recovery" disabled={!email || busy} onClick={()=>void recover()}>Esqueci minha senha</button>
              {error && <p className="error" role="alert">{error}</p>}
              <Button className="vertice-login-submit" type="submit" disabled={busy||loading}>{(busy||loading)?<Loader2 size={18} className="spin"/>:null}Entrar na minha conta <ArrowRight size={18}/></Button>
            </form>
          ) : (
            <div className="vertice-login-setup"><ShieldCheck size={22}/><div><strong>Conexão com Supabase necessária</strong><p>Configure o ambiente conforme o README do projeto para acessar contas e dados privados.</p></div></div>
          )}
          {demoAllowed && !admin && <div className="vertice-login-demo"><Button variant="outline" onClick={startDemo}>Explorar demonstração <ArrowRight size={16}/></Button><small>Dados fictícios, apenas no ambiente de desenvolvimento.</small></div>}
          <div className="vertice-login-security"><LockKeyhole size={15}/> Acesso exclusivo à equipe autorizada.</div>
        </div>
        <footer className="vertice-login-footer"><span>© {new Date().getFullYear()} EJUVV</span><span>Gestão comercial</span></footer>
      </section>
      <aside className="vertice-login-visual">
        <div className="vertice-login-photo" aria-hidden="true"/>
        <div className="vertice-login-visual-content">
          <h2>{admin ? <>Uma plataforma.<br/><em>Múltiplas empresas.</em></> : <>De uma conversa<br/>a grandes <em>negócios.</em></>}</h2>
          <p>{admin ? 'Acompanhe empresas, assinaturas e operações com clareza.' : 'Clientes, oportunidades e projetos conectados em um único lugar.'}</p>
          <div className="vertice-login-visual-line" aria-hidden="true"/>
        </div>
      </aside>
    </div>
  );
}
