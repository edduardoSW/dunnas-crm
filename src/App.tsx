import {QuoteCalculator} from './components/QuoteCalculator';
import {Financial,BusinessHub} from './pages/BusinessModules';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Columns3,
  Users,
  FolderKanban,
  FileText,
  CalendarDays,
  ListChecks,
  Sparkles,
  Megaphone,
  MessageCircle,
  ChartNoAxesCombined,
  Settings,
  ShieldCheck,
  Search,
  Bell,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  LogOut,
  Plus,
  Menu,
  X,
  Loader2,
  RefreshCw,
  CircleHelp,
} from 'lucide-react';
import { toast } from 'sonner';
import { useCRM } from './hooks/useCRM';
import { supabase, demoAllowed } from './services/supabase';
import { entities } from './lib/entities';
import { initials, today } from './lib/utils';
import { Button } from './components/ui/button';
import { Dialog } from './components/ui/dialog';
import { EntityForm } from './components/EntityForm';
import { EntityTable, Empty } from './components/EntityTable';
import { recordSecurityEvent } from './services/platformAdmin';
import { RecordDetail } from './components/RecordDetail';
import { Dashboard } from './pages/Dashboard';
import { Pipeline } from './pages/Pipeline';
import { Calendar } from './pages/Calendar';
import {
  Projects,
  PageHeading,
  FollowUps,
  Assistant,
  Campaigns,
  Settings as SettingsPage,
} from './pages/Operations';
import { ConversationCenter } from './components/ConversationCenter';
import { PlatformAdmin } from './pages/PlatformAdmin';
import PublicLandingV3 from './pages/vertice-landing/PublicLandingV3';
import { loadPublicPlans, type PublicPlan } from './services/publicCatalog';
const groups = [
  {
    title: 'OPERAÇÃO COMERCIAL',
    items: [
      { id: 'overview', label: 'Visão geral', icon: LayoutDashboard },
      { id: 'deals', label: 'Funil de vendas', icon: Columns3 },
      { id: 'customers', label: 'Clientes', icon: Users },
      { id: 'inbox', label: 'Central de atendimento', icon: MessageCircle },
      { id: 'operations', label: 'Montagem e assistência', icon: ListChecks },
      { id: 'catalog', label: 'Catálogo e materiais', icon: FolderKanban },
      { id: 'projects', label: 'Projetos e ambientes', icon: FolderKanban },
      { id: 'quotes', label: 'Orçamentos', icon: FileText },
    ],
  },
  {
    title: 'PRODUTIVIDADE',
    items: [
      { id: 'appointments', label: 'Agendamentos', icon: CalendarDays },
      { id: 'follow_ups', label: 'Follow-ups', icon: ListChecks },
      { id: 'assistant', label: 'Assistente de IA', icon: Sparkles },
    ],
  },
  {
    title: 'INTELIGÊNCIA COMERCIAL',
    items: [
      { id: 'campaigns', label: 'Campanhas e origens', icon: Megaphone },
      { id: 'financial', label: 'Financeiro', icon: ChartNoAxesCombined },
      { id: 'reports', label: 'Relatórios', icon: ChartNoAxesCombined },
    ],
  },
  {
    title: 'ADMINISTRAÇÃO',
    items: [
      { id: 'business', label: 'Regras e dados comerciais', icon: Settings },
      { id: 'settings', label: 'Configurações', icon: Settings },
      { id: 'profiles', label: 'Usuários e permissões', icon: ShieldCheck },
    ],
  },
];
const sellerRestrictedPages = ['operations', 'campaigns', 'reports', 'settings', 'profiles', 'financial', 'business'];
export default function App() {
  const { db, profile, demo, tenant, memberships, platformAdmin, tenantExperience, loading, error, refresh, switchTenant, signOut, save, resetDemo, switchDemoProfile } = useCRM();
  const adminRoute = window.location.pathname === '/admin';
  const [page, setPage] = useState('overview'),
    [collapsed, setCollapsed] = useState(false),
    [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(''),
    [searchOpen, setSearchOpen] = useState(false),
    [notifications, setNotifications] = useState(false),
    [profileMenu, setProfileMenu] = useState(false),
    [selected, setSelected] = useState<{ table: string; id: string } | null>(null),
    [newCustomer, setNewCustomer] = useState(false), [calculator,setCalculator]=useState(false),
    [help, setHelp] = useState(false),
    [recovery, setRecovery] = useState(false),
    [showLogin, setShowLogin] = useState(false),
    [password, setPassword] = useState('');
  useEffect(() => {
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((e) => {
      if (e === 'PASSWORD_RECOVERY') setRecovery(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('calendar') === 'connected') toast.success('Google Calendar conectado. Atualize o estado da integração.');
    const calendarError = params.get('calendar_error');
    if (calendarError) toast.error(`Google Calendar: ${calendarError}`);
    if (params.has('calendar') || params.has('calendar_error')) {
      params.delete('calendar');
      params.delete('calendar_error');
      const query = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    }
  }, []);
  useEffect(() => {
    if (profile?.role !== 'admin' && sellerRestrictedPages.includes(page)) setPage('overview');
  }, [profile?.role, page]);
  useEffect(() => {
    if (platformAdmin && !adminRoute) window.history.replaceState({}, '', '/admin');
    if (!platformAdmin && profile && adminRoute) window.history.replaceState({}, '', '/');
  }, [adminRoute, platformAdmin, profile]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
  function navigate(p: string) {
    setPage(p);
    setMobile(false);
    setSelected(null);
    window.scrollTo(0, 0);
    setProfileMenu(false);
  }
  function open(table: string, id: string) {
    setSelected({ table, id });
    setSearchOpen(false);
    setNotifications(false);
  }
  const pending = db.follow_ups.filter((f) => f.status !== 'Concluído' && f.due_date <= today()),
    unread = db.notifications.filter((n) => !n.read),
    title = groups.flatMap((g) => g.items).find((i) => i.id === page)?.label || 'Visão geral',
    logo = tenantExperience?.published?.theme?.logo || db.settings.find((s) => s.name === 'brand_logo_url')?.value,
    displayName = tenantExperience?.published?.theme?.trade_name || tenant?.name || 'Sua empresa';
  if (platformAdmin) return <PlatformAdmin onSignOut={signOut} />;
  if (!profile)
    return (
      <>
        {!adminRoute && !showLogin ? <PublicLandingV3 onLogin={() => setShowLogin(true)} /> : <Login admin={adminRoute} />}
        {error && (
          <div className="auth-error" role="alert">
            {error}
            <Button variant="outline" onClick={refresh}>
              Tentar novamente
            </Button>
          </div>
        )}
      </>
    );
  const profileRole = profile.name === 'Marcos' ? 'Vendedor' : profile.role === 'admin' ? 'Administradora' : 'Atendimento';
  const actualPage = profile.role !== 'admin' && sellerRestrictedPages.includes(page) ? 'overview' : page;
  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <aside className={`sidebar ${mobile ? 'mobile-open' : ''}`}>
        <div className="brand">
          {logo && /^https:\/\//.test(logo) ? (
            <img src={logo} alt={displayName} />
          ) : (
            <div>
              <span className="brand-name">
                {displayName.toUpperCase()}<span className="brand-dot">.</span>
              </span>
              <span className="brand-sub">GESTÃO COMERCIAL</span>
            </div>
          )}
          <button
            className="sidebar-collapse"
            aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
        <div className="workspace-label">
          <span className="workspace-symbol">{displayName.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>Gestão comercial</strong>
            <span>{displayName}</span>
          </div>
        </div>
        <nav>
          {groups
            .filter(
              (g) =>
                profile.role === 'admin' ||
                !['INTELIGÊNCIA COMERCIAL', 'ADMINISTRAÇÃO'].includes(g.title),
            )
            .map((g) => (
              <div className="nav-group" key={g.title}>
                <span className="nav-group-title">{g.title}</span>
                {g.items.filter((item) => profile.role === 'admin' || item.id !== 'operations').map((item) => (
                  <button
                    title={collapsed ? item.label : undefined}
                    key={item.id}
                    className={`nav-item ${page === item.id ? 'active' : ''}`}
                    onClick={() => navigate(item.id)}
                  >
                    <item.icon size={19} />
                    <span>{item.label}</span>
                    {item.id === 'follow_ups' && pending.length > 0 && (
                      <small>{pending.length}</small>
                    )}
                  </button>
                ))}
              </div>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="help-link" onClick={() => setHelp(true)}>
            <CircleHelp size={18} />
            <span>Guia da operação</span>
          </button>
          <button
            className="profile"
            onClick={() => {
              if (demo) setProfileMenu((value) => !value);
              else if (profile.role === 'admin') open('profiles', profile.id);
              else setHelp(true);
            }}
          >
            <span className="avatar">{initials(profile.name)}</span>
            <div>
              <strong>{profile.name}</strong>
              <span>{profileRole}</span>
            </div>
          </button>
          <button
            className="signout"
            aria-label="Sair da conta"
            title="Sair"
            onClick={() => void signOut()}
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      {mobile && (
        <button
          className="mobile-overlay"
          aria-label="Fechar menu"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-menu btn btn-ghost btn-icon"
              aria-label="Abrir menu"
              onClick={() => setMobile(true)}
            >
              <Menu size={21} />
            </button>
            <span>{displayName}</span>
            <ChevronRight size={13} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-actions">
            <button className="global-search" onClick={() => setSearchOpen(true)}>
              <Search size={17} />
              <span>Buscar no CRM...</span>
              <kbd>Ctrl K</kbd>
            </button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Atualizar informações"
              disabled={loading}
              onClick={refresh}
            >
              <RefreshCw size={17} className={loading ? 'spin' : ''} />
            </Button>
            <button
              className="notification-button"
              aria-label={`Notificações, ${pending.length + unread.length} pendentes`}
              onClick={() => setNotifications(true)}
            >
              <Bell size={19} />
              {pending.length + unread.length > 0 && <i />}
            </button>
            <span className="topbar-divider" />
            {!demo && tenant && <select className="tenant-selector" aria-label="Empresa ativa" value={tenant.id} onChange={(e) => void switchTenant(e.target.value)}>
              {memberships.map((membership) => <option key={membership.tenant_id} value={membership.tenant_id}>{membership.tenant.name}</option>)}
            </select>}
            <div className="profile-menu-anchor">
              <button className={`profile-trigger ${profileMenu ? 'active' : ''}`} aria-label="Selecionar usuario" aria-expanded={profileMenu} onClick={() => demo && setProfileMenu((value) => !value)}>
                <span className="avatar small">{initials(profile.name)}</span><ChevronDown size={14} />
              </button>
              {demo && profileMenu && <div className="profile-menu" role="menu">
                <div className="profile-menu-title">Perfil de demonstracao</div>
                {db.profiles.filter((candidate) => ['Maria Julia', 'Maria Eduarda', 'Marcos'].includes(String(candidate.name))).map((candidate) => { const candidateId = String(candidate.id || ''); const candidateName = String(candidate.name || ''); return <button key={candidateId || candidateName} role="menuitem" className={candidateId === profile.id ? 'selected' : ''} onClick={() => { switchDemoProfile(candidateId); setProfileMenu(false); }}><span className="avatar tiny">{initials(candidateName)}</span><span><strong>{candidateName}</strong><small>{candidateName === 'Marcos' ? 'Vendedor' : 'Administradora'}</small></span>{candidateId === profile.id && <Check size={16} />}</button>; })}
              </div>}
            </div>
          </div>
        </header>
        {demo && (
          <div className="demo-banner">
            <span>AMBIENTE DE DEMONSTRAÇÃO</span>
            <p>Dados fictícios · alterações salvas apenas neste navegador</p>
            <Button variant="ghost" size="sm" onClick={resetDemo}>Restaurar demonstração</Button>
          </div>
        )}
        <main>
          {error && (
            <div className="error-banner" role="alert">
              {error}
              <Button variant="outline" size="sm" onClick={refresh}>
                Tentar novamente
              </Button>
            </div>
          )}
          {loading ? (
            <div className="loading-page">
              <div className="skeleton heading" />
              <div className="stats-grid">
                {[1, 2, 3, 4].map((i) => (
                  <div className="skeleton metric" key={i} />
                ))}
              </div>
              <div className="skeleton tall" />
            </div>
          ) : actualPage === 'overview' ? (
            <Dashboard onOpen={open} navigate={navigate} />
          ) : actualPage === 'inbox' ? (<ConversationCenter onOpen={open} />) : actualPage === 'financial' ? (<Financial onOpen={open}/>) : ['operations','catalog','business'].includes(actualPage) ? (<BusinessHub key={actualPage} module={actualPage} onOpen={open}/>) : actualPage === 'reports' ? (
            <Dashboard report onOpen={open} navigate={navigate} />
          ) : actualPage === 'deals' ? (
            <Pipeline onOpen={open} />
          ) : actualPage === 'projects' ? (
            <Projects onOpen={open} />
          ) : actualPage === 'appointments' ? (
            <Calendar onOpen={open} />
          ) : actualPage === 'follow_ups' ? (
            <FollowUps onOpen={open} />
          ) : actualPage === 'assistant' ? (
            <Assistant onOpen={open} />
          ) : actualPage === 'campaigns' ? (
            <Campaigns onOpen={open} />
          ) : actualPage === 'settings' ? (
            <SettingsPage onOpen={open} />
          ) : (
            <>
              <PageHeading table={actualPage} />
              {actualPage === 'profiles' && (
                <div className="notice">
                  Crie o usuário no painel Supabase Auth. Ele aparecerá aqui com acesso inativo; um
                  administrador deve ativá-lo e definir o perfil.
                </div>
              )}
              {actualPage==='quotes'&&<Button onClick={()=>setCalculator(true)}>Nova proposta</Button>}<EntityTable key={actualPage} table={actualPage} onOpen={open} />
            </>
          )}
          <footer className="app-footer">
            <span>
              {displayName} <span>·</span> Feito para transformar possibilidades em ambientes.
            </span>
            <span>Gestão comercial</span>
          </footer>
        </main>
      </div>
      {calculator&&<QuoteCalculator onClose={()=>setCalculator(false)} onOpen={open}/>}
      {selected && (
        <RecordDetail
          key={`${selected.table}:${selected.id}`}
          {...selected}
          onClose={() => setSelected(null)}
          onOpen={open}
        />
      )}
      {newCustomer && <EntityForm table="customers" onClose={() => setNewCustomer(false)} />}
      {searchOpen && (
        <Dialog
          open
          onOpenChange={setSearchOpen}
          title="Busca global"
          description="Encontre clientes, projetos, propostas e atividades."
        >
          <div className="search-inline dialog-search">
            <Search size={19} />
            <input
              autoFocus
              aria-label="Buscar no CRM"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome, telefone, projeto ou orçamento..."
            />
          </div>
          <div className="global-results">
            {search.length < 2 ? (
              <Empty
                title="O que você está procurando?"
                text="Digite pelo menos dois caracteres para pesquisar."
              />
            ) : (
              ['customers', 'projects', 'deals', 'quotes', 'appointments', 'follow_ups'].flatMap(
                (t) =>
                  db[t]
                    .filter((r) =>
                      Object.values(r).some((v) =>
                        String(v).toLowerCase().includes(search.toLowerCase()),
                      ),
                    )
                    .slice(0, 5)
                    .map((r) => (
                      <button key={r.id} onClick={() => open(t, r.id)}>
                        <span>
                          <strong>{r.name}</strong>
                          <small>{entities[t].title}</small>
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    )),
              )
            )}
          </div>
          <Button
            variant="outline"
            onClick={() => {
              setSearchOpen(false);
              setNewCustomer(true);
            }}
          >
            <Plus size={16} />
            Cadastrar novo cliente
          </Button>
        </Dialog>
      )}
      {notifications && (
        <Dialog
          open
          onOpenChange={setNotifications}
          title="Central de notificações"
          description="Lembretes internos e acompanhamentos que merecem atenção."
        >
          <div className="global-results">
            {pending.map((f) => (
              <button key={f.id} onClick={() => open('follow_ups', f.id)}>
                <span>
                  <strong>{f.name}</strong>
                  <small>
                    {f.due_date < today() ? 'Acompanhamento em atraso' : 'Acompanhamento de hoje'}
                  </small>
                </span>
                <ChevronRight size={17} />
              </button>
            ))}
            {unread.map((n) => (
              <button
                key={n.id}
                onClick={() =>
                  save('notifications', { ...n, read: true }).catch((e) => toast.error(e.message))
                }
              >
                <span>
                  <strong>{n.name}</strong>
                  <small>Marcar como lida</small>
                </span>
              </button>
            ))}
            {!pending.length && !unread.length && (
              <Empty title="Tudo em dia" text="Você não tem notificações pendentes." />
            )}
          </div>
        </Dialog>
      )}
      {help && (
        <Dialog
          open
          onOpenChange={setHelp}
          title="Do primeiro contato ao próximo ambiente"
          description="Um fluxo simples para organizar a operação comercial da sua empresa."
        >
          <ol className="guide-list">
            <li>
              <strong>Conheça o cliente.</strong> Cadastre o contato, a origem e os ambientes de
              interesse.
            </li>
            <li>
              <strong>Organize o projeto.</strong> Vincule o imóvel, registre ambientes e medidas e
              adicione as plantas.
            </li>
            <li>
              <strong>Acompanhe a proposta.</strong> Registre o orçamento do sistema externo e envie
              suas versões em PDF.
            </li>
            <li>
              <strong>Cuide do próximo passo.</strong> Mova a negociação no funil e mantenha a
              agenda e os follow-ups atualizados.
            </li>
            <li>
              <strong>Continue o relacionamento.</strong> Registre entrega, instalação e satisfação
              na aba Pós-venda do cliente.
            </li>
          </ol>
        </Dialog>
      )}
      {recovery && (
        <Dialog
          open
          onOpenChange={() => {}}
          title="Defina sua nova senha"
          description="Use uma senha única com pelo menos 12 caracteres."
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const { error } = await supabase!.auth.updateUser({ password });
              if (error) toast.error(error.message);
              else {
                toast.success('Senha atualizada.');
                setRecovery(false);
              }
            }}
          >
            <label className="field">
              <span>Nova senha</span>
              <input
                type="password"
                minLength={12}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <div className="dialog-footer">
              <Button type="submit">Atualizar senha</Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
function PublicLanding({ onLogin }: { onLogin: () => void }) {
  const features = [
    ['01', 'Funil com contexto', 'Acompanhe cada oportunidade, próxima atividade e histórico sem perder o fio da conversa.'],
    ['02', 'Projetos que avançam', 'Conecte clientes, ambientes, materiais e orçamentos em um fluxo único.'],
    ['03', 'Decisões com clareza', 'Indicadores operacionais e relatórios úteis para a rotina comercial.'],
  ];
  return <div className="public-landing"><header className="landing-nav"><div className="landing-wordmark"><span className="landing-mark">E</span><span>PLATAFORMA</span></div><nav><a href="#recursos">Recursos</a><a href="#como-funciona">Como funciona</a><a href="#planos">Planos</a></nav><Button variant="outline" onClick={onLogin}>Acessar plataforma</Button></header><main className="landing-main"><section className="landing-hero"><div className="landing-hero-copy"><span className="eyebrow">GESTÃO COMERCIAL PARA OPERAÇÕES CONSULTIVAS</span><h1>Mais contexto para cada conversa. Mais clareza para cada decisão.</h1><p>Uma plataforma para organizar vendas, projetos e relacionamento em um ambiente que se adapta à sua empresa.</p><div className="landing-actions"><Button onClick={onLogin}>Entrar na plataforma</Button><a className="landing-text-link" href="#recursos">Conhecer recursos <ChevronRight size={16} /></a></div><div className="landing-proof"><span className="landing-proof-dot" /><span>Dados reais da sua operação, com acesso por perfil e empresa.</span></div></div><div className="landing-visual" aria-label="Prévia visual do painel comercial"><div className="landing-window-bar"><span /><span /><span /><small>visão geral</small></div><div className="landing-window-content"><div className="landing-mini-sidebar"><i /><i /><i /><i /></div><div className="landing-mini-body"><div className="landing-mini-heading"><span /><span /></div><div className="landing-mini-metrics"><i /><i /><i /></div><div className="landing-mini-chart"><b /><b /><b /><b /><b /></div><div className="landing-mini-list"><i /><i /><i /></div></div></div><div className="landing-orbit landing-orbit-one" /><div className="landing-orbit landing-orbit-two" /></div></section><section className="landing-feature-strip" id="recursos">{features.map(([number, title, description]) => <article key={number}><span>{number}</span><h2>{title}</h2><p>{description}</p></article>)}</section><section className="landing-editorial" id="como-funciona"><div><span className="eyebrow">UM ESPAÇO DE TRABALHO, NÃO MAIS UMA PLANILHA</span><h2>Da primeira conversa ao orçamento, o contexto permanece junto.</h2></div><p>Organize a rotina sem criar barreiras entre comercial, atendimento e projetos. Cada empresa define sua identidade, seus módulos e seu jeito de trabalhar.</p></section><section className="landing-plans" id="planos"><div><span className="eyebrow">PLANOS CONFIGURÁVEIS</span><h2>Comece com o essencial. Expanda quando fizer sentido.</h2></div><div className="landing-plan-list"><article><strong>Essencial</strong><span>CRM, agenda e indicadores básicos.</span></article><article className="featured"><strong>Completo</strong><span>IA, follow-ups, integrações e relatórios avançados.</span></article><article><strong>Pro</strong><span>Projetos, materiais e orçamentos em PDF.</span></article></div><p className="landing-note">Preços e limites são configurados pela administração da plataforma.</p></section></main><footer className="landing-footer"><span>Plataforma de gestão comercial</span><span>Construída para crescer com cada empresa.</span></footer></div>;
}

function Login({ admin = false }: { admin?: boolean }) {
  const { startDemo, loading } = useCRM();
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function login(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) void recordSecurityEvent('auth.login_succeeded', null, 'info', { admin_route: admin }).catch(() => undefined);
    if (error) setError('Não foi possível entrar. Confira o e-mail e a senha.');
    setBusy(false);
  }
  return (
    <div className="login-screen">
      <div className="login-story">
        <div className="brand">
          <div>
            <span className="brand-name">
              VÉRTICE<span className="brand-dot">.</span>
            </span>
            <span className="brand-sub">GESTÃO COMERCIAL</span>
          </div>
        </div>
        <div className="login-story-content">
          <span className="eyebrow">{admin ? 'CONTROLE DA PLATAFORMA' : 'GESTÃO COMERCIAL'}</span>
          <h1>
            Cada ambiente começa
            <br />
            com uma boa conversa.
          </h1>
          <p>
            Relacionamentos, ideias e projetos.
            <br />
            Tudo conectado, em um só lugar.
          </p>
          <div className="architectural-lines">
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
        <span className="login-caption">Organização para criar. Inteligência para crescer.</span>
      </div>
      <div className="login-form">
        <div className="eyebrow">BEM-VINDA À SUA CENTRAL</div>
        <h2>
          Vamos transformar
          <br />
          possibilidades?
        </h2>
        <p>{admin ? 'Acesse o controle administrativo da plataforma.' : 'Acesse o ambiente comercial da sua empresa.'}</p>
        {supabase ? (
          <form onSubmit={login}>
            <label className="field">
              <span>E-mail</span>
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Senha</span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy || loading}>
              {(busy || loading) && <Loader2 size={17} className="spin" />}Entrar na minha conta
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={!email || busy}
              onClick={async () => {
                setBusy(true);
                const { error } = await supabase!.auth.resetPasswordForEmail(email, {
                  redirectTo: window.location.origin,
                });
                if (error) toast.error(error.message);
                else toast.success('Se o e-mail estiver cadastrado, você receberá as instruções.');
                setBusy(false);
              }}
            >
              Esqueci minha senha
            </Button>
          </form>
        ) : (
          <div className="setup-message">
            <ShieldCheck size={22} />
            <div>
              <strong>Seu CRM está pronto para configurar</strong>
              <p>
                Conecte seu projeto Supabase para ativar contas, dados compartilhados e documentos
                privados. O passo a passo está no README do projeto.
              </p>
            </div>
          </div>
        )}
        {demoAllowed && (
          <div className="demo-entry">
            <Button variant="outline" onClick={startDemo}>
              Explorar demonstração
            </Button>
            <span>Ambiente separado, com dados fictícios.</span>
          </div>
        )}
        <small className="login-footnote">Acesso exclusivo à equipe autorizada. Administradores EJUVV entram no painel central automaticamente.</small>
      </div>
    </div>
  );
}

function PublicLandingPremium({ onLogin }: { onLogin: () => void }) {
  const modules = [['01', 'CRM e funil', 'O histórico certo no momento certo para conduzir cada negociação.'], ['02', 'Atendimento e agenda', 'Conecte conversas, tarefas e próximos passos sem trocar de contexto.'], ['03', 'Projetos e orçamentos', 'Leve a oportunidade até a entrega com ambientes, materiais e propostas.']];
  const journey = ['Contato', 'Atendimento', 'Projeto', 'Orçamento', 'Negociação', 'Venda'];
  return <div className="public-landing premium-landing">
    <header className="landing-nav"><a className="landing-wordmark" href="#top" aria-label="Vértice, início"><span className="landing-mark">V</span><span>EJUVV Vértice</span></a><nav><a href="#produto">Produto</a><a href="#recursos">Funcionalidades</a><a href="#solucoes">Soluções</a><a href="#planos">Planos</a></nav><div className="landing-nav-actions"><button className="landing-login" onClick={onLogin}>Entrar</button><Button onClick={onLogin}>Solicitar demonstração</Button></div></header>
    <main className="landing-main" id="top">
      <section className="landing-hero landing-hero-premium"><div className="landing-hero-copy"><span className="eyebrow">EJUVV VÉRTICE · GESTÃO COMERCIAL</span><h1>Transforme oportunidades em <em>grandes negócios.</em></h1><p>Centralize clientes, negociações, projetos e atendimento em uma plataforma inteligente para vendas consultivas.</p><div className="landing-actions"><Button onClick={onLogin}>Solicitar demonstração</Button><a className="landing-text-link" href="#produto">Conhecer a plataforma <ChevronRight size={16} /></a></div><div className="landing-hero-meta"><span>Desenvolvido pela EJUVV</span><span>•</span><span>Ambientes por empresa</span></div></div><div className="landing-hero-stage"><div className="landing-stage-label">VISÃO DO NEGÓCIO <span>AO VIVO</span></div><div className="landing-product-frame"><div className="landing-product-top"><span className="landing-product-logo">V</span><span>Visão geral</span><i /><small>12:48</small></div><div className="landing-product-body"><aside><b /><i /><i /><i /><i /><i /></aside><div><div className="landing-product-heading"><span><small>SEGUNDA, 26 DEZ</small><strong>Bom dia, Eduardo.</strong></span><b>+ Novo negócio</b></div><div className="landing-product-kpis"><span><small>Negócios ativos</small><strong>48</strong><i>+12,4%</i></span><span><small>Conversão</small><strong>32,8%</strong><i>+4,2%</i></span><span><small>Em negociação</small><strong>R$ 184k</strong><i>este mês</i></span></div><div className="landing-product-lower"><div className="landing-product-chart"><small>Receita em negociação</small><div><b /><b /><b /><b /><b /><b /><b /></div></div><div className="landing-product-feed"><small>Próximas ações</small><p><i />Reunião com Marina · 14:30</p><p><i />Enviar proposta · hoje</p></div></div></div></div></div><div className="landing-stage-note">Demonstração visual da interface. Os dados reais pertencem ao ambiente da empresa.</div></div></section>
      <section className="landing-proofline"><span>Uma plataforma para acompanhar o ciclo completo</span><i /><span>CRM</span><span>Projetos</span><span>Atendimento</span><span>Indicadores</span></section>
      <section className="landing-product-section" id="produto"><div className="landing-section-intro"><span className="eyebrow">O PRODUTO</span><h2>O trabalho comercial ganha continuidade.</h2><p>Do primeiro contato à venda, cada equipe trabalha com a mesma visão e menos ruído operacional.</p></div><div className="landing-journey" aria-label="Jornada comercial"><div className="landing-journey-line" />{journey.map((step, index) => <div className="landing-journey-step" key={step}><b>0{index + 1}</b><span>{step}</span></div>)}</div></section>
      <section className="landing-modules" id="recursos"><div className="landing-section-head"><span className="eyebrow">FUNCIONALIDADES</span><h2>Menos troca de contexto. Mais tempo para vender.</h2><p>Recursos conectados à rotina de empresas que precisam entender antes de oferecer.</p></div><div className="landing-module-list">{modules.map(([number, title, description], index) => <article key={number} className={`landing-module landing-module-${index + 1}`}><span>{number}</span><div><h3>{title}</h3><p>{description}</p><a href="#produto">Ver no produto <ChevronRight size={15} /></a></div><div className="landing-module-visual"><i /><i /><i /><b /><small>{index === 0 ? 'PIPELINE' : index === 1 ? 'ROTINA' : 'ENTREGA'}</small></div></article>)}</div></section>
      <section className="landing-interiors" id="solucoes"><div className="landing-interiors-photo"><img loading="lazy" src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=82" alt="Ambiente de interiores com acabamento sofisticado" /><span>APLICAÇÃO INICIAL</span></div><div className="landing-interiors-copy"><span className="eyebrow">PARA NEGÓCIOS DE ALTO ENVOLVIMENTO</span><h2>Especializado onde cada escolha importa.</h2><p>O Vértice nasce próximo de operações como móveis planejados e interiores: vendas que exigem repertório, acompanhamento e precisão em cada detalhe.</p><div className="landing-interior-list"><span><b>01</b>Clientes e oportunidades</span><span><b>02</b>Ambientes e projetos</span><span><b>03</b>Materiais e orçamentos</span></div></div></section>
      <section className="landing-integrations"><div><span className="eyebrow">ECOSSISTEMA</span><h2>Conexões que respeitam o seu fluxo.</h2></div><div className="landing-integrations-list"><span><b>WA</b>WhatsApp<small>Disponibilidade conforme configuração da empresa</small></span><span><b>G</b>Google Calendar<small>Integração sujeita à homologação</small></span><span><b>AI</b>Assistente inteligente<small>Uso controlado por plano e limites</small></span></div></section>
      <section className="landing-plans" id="planos"><div className="landing-section-intro"><span className="eyebrow">PLANOS CONFIGURÁVEIS</span><h2>Uma base que acompanha o próximo estágio.</h2><p>Os planos e limites são definidos pela administração da EJUVV Vértice. Nenhum preço é exibido sem configuração comercial.</p></div><div className="landing-plan-list"><article><span>01</span><strong>Essencial</strong><p>Clientes, funil, agenda, origens e indicadores básicos.</p><a href="#top">Conhecer plano <ChevronRight size={15} /></a></article><article className="featured"><span>02 · MAIS COMPLETO</span><strong>Completo</strong><p>IA, WhatsApp, follow-ups, calendário e relatórios avançados.</p><a href="#top">Conhecer plano <ChevronRight size={15} /></a></article><article><span>03</span><strong>Pro</strong><p>Materiais, projetos, ambientes e orçamentos em PDF.</p><a href="#top">Conhecer plano <ChevronRight size={15} /></a></article></div></section>
      <section className="landing-final-cta"><span className="eyebrow">EJUVV VÉRTICE</span><h2>Seu próximo nível de gestão comercial começa aqui.</h2><Button onClick={onLogin}>Solicitar demonstração <ChevronRight size={16} /></Button></section>
    </main><footer className="landing-footer landing-footer-premium"><div><span className="landing-wordmark"><span className="landing-mark">V</span><span>EJUVV Vértice</span></span><small>Plataforma inteligente de gestão comercial.</small></div><div><span>Produto</span><a href="#recursos">Funcionalidades</a><a href="#planos">Planos</a></div><div><span>Empresa</span><a href="#solucoes">Soluções</a><button onClick={onLogin}>Entrar</button></div><div><span>Institucional</span><small>Desenvolvido pela EJUVV</small><small>Privacidade e termos conforme disponibilidade</small></div></footer></div>;
}

function PublicLandingRebuild({ onLogin }: { onLogin: () => void }) {
  const plans = [
    { name: 'Essencial', note: 'Para organizar a base comercial', items: ['Cadastro de clientes', 'Funil comercial', 'Agenda', 'Origens dos contatos', 'Indicadores básicos'] },
    { name: 'Completo', note: 'Para acelerar a operação', items: ['Tudo do Essencial', 'WhatsApp e assistente de IA', 'Follow-ups', 'Google Calendar e Meet', 'Relatórios avançados'] },
    { name: 'Pro', note: 'Para conectar venda e entrega', items: ['Tudo do Completo', 'Catálogo de materiais', 'Projetos e ambientes', 'Orçamentos em PDF', 'Operação sob medida'] },
  ];
  return <div className="landing-rebuild">
    <header className="landing-rebuild-nav">
      <a href="#rebuild-top" className="landing-rebuild-brand" aria-label="Vértice, início"><span className="landing-rebuild-symbol">V</span><span><b>Vértice</b><small>by EJUVV</small></span></a>
      <nav aria-label="Navegação principal"><a href="#rebuild-product">Produto</a><a href="#rebuild-capabilities">Recursos</a><a href="#rebuild-solutions">Soluções</a><a href="#rebuild-plans">Planos</a></nav>
      <div className="landing-rebuild-nav-actions"><button onClick={onLogin} className="landing-rebuild-link">Entrar</button><button onClick={onLogin} className="landing-rebuild-button landing-rebuild-button-dark">Solicitar demonstração <ChevronRight size={16} /></button></div>
    </header>
    <main id="rebuild-top">
      <section className="landing-rebuild-hero">
        <div className="landing-rebuild-hero-copy"><p className="landing-rebuild-kicker">GESTÃO COMERCIAL PARA VENDAS CONSULTIVAS</p><h1>Controle suas vendas. <em>Construa grandes negócios.</em></h1><p className="landing-rebuild-lede">Clientes, conversas, projetos e propostas em uma operação clara — feita para equipes que vendem com contexto.</p><div className="landing-rebuild-hero-actions"><button onClick={onLogin} className="landing-rebuild-button landing-rebuild-button-accent">Solicitar demonstração <ChevronRight size={17} /></button><a href="#rebuild-product" className="landing-rebuild-quiet-link">Conhecer a plataforma <span>↓</span></a></div><p className="landing-rebuild-caption">Ambiente independente por empresa · Configuração comercial pela EJUVV</p></div>
        <div className="landing-rebuild-showcase"><div className="landing-rebuild-showcase-label"><span>DEMONSTRAÇÃO VISUAL</span><b>Visão comercial</b></div><div className="landing-rebuild-ui"><div className="landing-rebuild-ui-top"><span className="landing-rebuild-ui-logo">V</span><span className="landing-rebuild-ui-title">Visão geral</span><span className="landing-rebuild-ui-search">⌕ Pesquisar</span><span className="landing-rebuild-ui-avatar">EV</span></div><div className="landing-rebuild-ui-body"><aside><span className="active">▦</span><span>◫</span><span>♙</span><span>◷</span><span>□</span><i /></aside><div className="landing-rebuild-ui-content"><div className="landing-rebuild-ui-heading"><span><small>SEGUNDA, 26 DEZ</small><strong>Visão do negócio</strong></span><b>+ Novo negócio</b></div><div className="landing-rebuild-ui-metrics"><span><small>Oportunidades</small><strong>—</strong><em>visão por etapa</em></span><span><small>Próximas atividades</small><strong>—</strong><em>agenda conectada</em></span><span><small>Projetos ativos</small><strong>—</strong><em>por empresa</em></span></div><div className="landing-rebuild-ui-grid"><div className="landing-rebuild-ui-pipeline"><div className="ui-section-title"><b>Funil comercial</b><small>Demonstração visual</small></div><div className="ui-pipeline-bars"><i style={{ width: '86%' }}><span>Novos contatos</span><b /></i><i style={{ width: '72%' }}><span>Em atendimento</span><b /></i><i style={{ width: '58%' }}><span>Em negociação</span><b /></i><i style={{ width: '42%' }}><span>Proposta enviada</span><b /></i></div></div><div className="landing-rebuild-ui-next"><div className="ui-section-title"><b>Próximas ações</b><small>Hoje</small></div><p><i />Reuniões e follow-ups</p><p><i />Propostas em andamento</p><p><i />Tarefas da equipe</p></div></div></div></div></div><p className="landing-rebuild-demo-note">Interface demonstrativa · dados reais aparecem somente no ambiente autorizado da empresa</p></div>
      </section>
      <section className="landing-rebuild-product" id="rebuild-product"><div className="landing-rebuild-section-intro"><p className="landing-rebuild-kicker">O PRODUTO</p><h2>O contexto certo, no momento certo.</h2><p>O Vértice acompanha a jornada comercial inteira para que a equipe saiba o que aconteceu, o que importa agora e qual é o próximo passo.</p></div><div className="landing-rebuild-journey"><div className="landing-rebuild-journey-line" />{['Contato', 'Atendimento', 'Projeto', 'Orçamento', 'Negociação', 'Venda'].map((step, i) => <div key={step} className="landing-rebuild-journey-step"><small>0{i + 1}</small><b>{step}</b><span>{i === 0 ? 'capturar' : i === 1 ? 'entender' : i === 2 ? 'projetar' : i === 3 ? 'apresentar' : i === 4 ? 'conduzir' : 'crescer'}</span></div>)}</div></section>
      <section className="landing-rebuild-capabilities" id="rebuild-capabilities"><div className="landing-rebuild-capabilities-head"><p className="landing-rebuild-kicker">RECURSOS QUE TRABALHAM JUNTOS</p><h2>Feito para a rotina real<br /><em>de quem vende.</em></h2><p>Cada tela resolve um momento específico da operação — sem repetir o mesmo painel com outra cor.</p></div><div className="landing-rebuild-feature-grid">
        <article className="landing-rebuild-feature feature-kanban"><div className="feature-copy"><small>01 · FUNIL</small><h3>Veja o negócio avançar.</h3><p>Um Kanban claro para priorizar oportunidades e manter o próximo passo visível.</p></div><div className="demo-kanban"><div className="demo-bar"><b>Funil comercial</b><span>+ Adicionar</span></div><div className="kanban-columns">{['Novos', 'Em atendimento', 'Proposta'].map((col, i) => <div key={col}><small>{col} <b>0{i + 2}</b></small>{[1, 2].map(n => <span key={n}><i />Oportunidade {n}<em>{i === 2 ? 'Proposta' : 'Próximo passo'}</em></span>)}</div>)}</div></div></article>
        <article className="landing-rebuild-feature feature-chat"><div className="feature-copy"><small>02 · ATENDIMENTO</small><h3>Conversa que vira contexto.</h3><p>Centralize o histórico e transforme cada interação em uma ação comercial.</p></div><div className="demo-chat"><div className="chat-list"><b>Conversas</b><span className="selected"><i />Marina Almeida<em>Nova mensagem</em></span><span><i />Carlos Souza<em>Aguardando retorno</em></span><span><i />Ana Lima<em>Proposta enviada</em></span></div><div className="chat-thread"><small>Marina Almeida · Atendimento</small><p className="bubble">Podemos revisar as opções do projeto?</p><p className="bubble mine">Claro. Vou enviar o próximo passo agora.</p><div className="chat-input">Escreva uma mensagem… <b>↑</b></div></div></div></article>
        <article className="landing-rebuild-feature feature-calendar"><div className="feature-copy"><small>03 · AGENDA</small><h3>O próximo passo tem hora.</h3><p>Atividades e compromissos no mesmo lugar para o time não perder o ritmo.</p></div><div className="demo-calendar"><div className="calendar-head"><b>Dezembro 2026</b><span>‹ &nbsp; ›</span></div><div className="calendar-week">{['SEG', 'TER', 'QUA', 'QUI', 'SEX'].map(x => <b key={x}>{x}</b>)}</div><div className="calendar-grid">{Array.from({ length: 15 }, (_, i) => <span key={i} className={i === 8 ? 'today' : ''}>{i + 1}<i /></span>)}</div><div className="calendar-event"><b>14:30</b><span>Reunião de projeto</span><small>Próxima atividade</small></div></div></article>
        <article className="landing-rebuild-feature feature-projects"><div className="feature-copy"><small>04 · PROJETOS</small><h3>Da ideia ao ambiente.</h3><p>Organize referências, ambientes e entregas sem perder a história do cliente.</p></div><div className="demo-projects"><div className="projects-head"><b>Projetos e ambientes</b><span>Visualização · grade</span></div><div className="project-images"><figure><img loading="lazy" src="https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=700&q=80" alt="Sala de estar contemporânea" /><figcaption>Living · Ambiente 01</figcaption></figure><figure><img loading="lazy" src="https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=700&q=80" alt="Cozinha planejada contemporânea" /><figcaption>Cozinha · Ambiente 02</figcaption></figure></div></div></article>
        <article className="landing-rebuild-feature feature-quote"><div className="feature-copy"><small>05 · ORÇAMENTOS</small><h3>Propostas com presença.</h3><p>Apresente escopo, materiais e valores com clareza — no ritmo da negociação.</p></div><div className="demo-quote"><div className="quote-sheet"><div className="quote-sheet-head"><b>VÉRTICE</b><small>PROPOSTA COMERCIAL</small></div><h4>Projeto residencial</h4><p>Ambiente · Materiais · Instalação</p><hr /><span>Escopo do projeto <b>••••••••</b></span><span>Itens e acabamentos <b>••••••••</b></span><span>Condições comerciais <b>••••••••</b></span><strong>Total do projeto <b>—</b></strong></div></div></article>
        <article className="landing-rebuild-feature feature-report"><div className="feature-copy"><small>06 · INDICADORES</small><h3>Decisões com visão.</h3><p>Indicadores para entender o movimento comercial sem transformar a operação em planilha.</p></div><div className="demo-report"><div className="report-head"><b>Indicadores comerciais</b><span>Demonstração</span></div><div className="report-chart"><div className="report-y"><span>alto</span><span>médio</span><span>base</span></div><div className="report-bars">{[35, 62, 46, 78, 58, 90].map((height, i) => <i key={i} style={{ height: `${height}%` }}><b /></i>)}</div></div><div className="report-legend"><span><i />Oportunidades</span><span><i />Conversão</span><span><i />Projetos</span></div></div></article>
      </div></section>
      <section className="landing-rebuild-solutions" id="rebuild-solutions"><div className="solutions-photo"><img loading="lazy" src="https://images.unsplash.com/photo-1600607688969-a5bfcd646154?auto=format&fit=crop&w=1400&q=82" alt="Interior sofisticado com marcenaria planejada" /><span>APLICAÇÃO INICIAL · INTERIORES</span></div><div className="solutions-copy"><p className="landing-rebuild-kicker">PARA VENDAS DE ALTO ENVOLVIMENTO</p><h2>Quando cada escolha importa, o contexto faz diferença.</h2><p>O Vértice nasceu perto de operações como móveis planejados e interiores: vendas em que repertório, acompanhamento e precisão constroem confiança.</p><div className="solutions-list"><span><b>01</b>Clientes e oportunidades</span><span><b>02</b>Projetos e ambientes</span><span><b>03</b>Materiais e propostas</span></div></div></section>
      <section className="landing-rebuild-plans" id="rebuild-plans"><div className="landing-rebuild-plans-intro"><p className="landing-rebuild-kicker">PLANOS CONFIGURÁVEIS</p><h2>Comece com o que sua operação precisa.</h2><p>Planos, preços e limites são configurados pela administração da EJUVV. Consulte a configuração comercial vigente.</p></div><div className="landing-rebuild-plan-table"><div className="plan-table-header"><span>O que está incluído</span>{plans.map(p => <strong key={p.name}>{p.name}</strong>)}</div>{['Cadastro de clientes', 'Funil comercial', 'Agenda e atividades', 'Follow-ups e IA', 'Integrações', 'Projetos e ambientes', 'Orçamentos em PDF'].map((item, index) => <div className="plan-table-row" key={item}><span>{item}</span>{plans.map((p, pIndex) => <b key={p.name}>{index < 3 || (index === 3 && pIndex > 0) || (index === 4 && pIndex > 0) || (index > 4 && pIndex === 2) ? '✓' : '—'}</b>)}</div>)}<div className="plan-table-actions"><span>Valores definidos no ambiente comercial</span>{plans.map(p => <button key={p.name} onClick={onLogin}>Consultar {p.name} <ChevronRight size={14} /></button>)}</div></div></section>
      <section className="landing-rebuild-final"><p className="landing-rebuild-kicker">EJUVV VÉRTICE</p><h2>Seu próximo nível de gestão comercial começa aqui.</h2><button onClick={onLogin} className="landing-rebuild-button landing-rebuild-button-light">Solicitar demonstração <ChevronRight size={17} /></button></section>
    </main>
    <footer className="landing-rebuild-footer"><div className="landing-rebuild-footer-brand"><a href="#rebuild-top" className="landing-rebuild-brand"><span className="landing-rebuild-symbol">V</span><span><b>Vértice</b><small>by EJUVV</small></span></a><p>Plataforma de gestão comercial para vendas consultivas.</p></div><div><b>Produto</b><a href="#rebuild-product">Visão geral</a><a href="#rebuild-capabilities">Recursos</a><a href="#rebuild-plans">Planos</a></div><div><b>Empresa</b><a href="#rebuild-solutions">Soluções</a><button onClick={onLogin}>Entrar</button></div><div><b>Institucional</b><p>Desenvolvido pela EJUVV</p><p>Privacidade e termos conforme disponibilidade</p></div></footer>
  </div>;
}

function PublicLandingInteractive({ onLogin }: { onLogin: () => void }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dealStage, setDealStage] = useState(1);
  const [projectRoom, setProjectRoom] = useState(0);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [plansError, setPlansError] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  useEffect(() => { void loadPublicPlans().then(setPlans).catch(() => setPlansError(true)); }, []);
  const tabs = [['dashboard', 'Dashboard comercial'], ['pipeline', 'Funil de vendas'], ['inbox', 'Atendimento'], ['calendar', 'Agenda'], ['projects', 'Projetos'], ['quotes', 'Orçamentos']];
  const planFeatures: Record<string, string[]> = {
    essential: ['Até 3 usuários', 'Cadastro de clientes', 'Funil comercial', 'Agenda e atividades', 'Registro de origem dos contatos', 'Indicadores comerciais básicos'],
    complete: ['Até 4 usuários', 'Tudo do Essencial', 'Integração com WhatsApp', 'Assistente de inteligência artificial', 'Follow-ups', 'Google Calendar e Google Meet', 'Relatórios comerciais avançados'],
    pro: ['Até 6 usuários', 'Tudo do Completo', 'Catálogo de materiais', 'Gestão de projetos', 'Gestão de ambientes', 'Geração de orçamentos em PDF'],
  };
  const planOrder = ['essential', 'complete', 'pro'];
  const money = (value: number | null) => value == null ? 'Consulte' : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const renderDemo = () => {
    if (activeTab === 'pipeline') return <div className="demo-interactive-board"><div className="demo-interactive-toolbar"><b>Funil de vendas</b><span>Demonstração · clique em uma etapa</span></div><div className="demo-interactive-kanban">{['Novos contatos', 'Em atendimento', 'Proposta enviada'].map((stage, index) => <button key={stage} onClick={() => setDealStage(index)} className={`demo-interactive-column ${dealStage === index ? 'is-selected' : ''}`}><small>{stage}<b>{index + 2}</b></small><span><i />Oportunidade demonstrativa<em>{dealStage === index ? 'Etapa atual' : 'Próximo passo'}</em></span><span><i />Projeto residencial<em>Dados ilustrativos</em></span></button>)}</div></div>;
    if (activeTab === 'inbox') return <div className="demo-interactive-inbox"><aside><b>Conversas</b><button className="is-selected">Marina Almeida<small>Nova mensagem</small></button><button>Diego Martins<small>Aguardando retorno</small></button><button>Paula Souza<small>Proposta enviada</small></button></aside><div><div className="demo-interactive-thread-head"><b>Marina Almeida</b><small>Atendimento comercial · demonstração</small></div><p className="demo-bubble">Podemos revisar as opções do projeto?</p><p className="demo-bubble mine">Claro. Vou enviar o próximo passo agora.</p><div className="demo-message-input">Escreva uma mensagem… <b>↑</b></div></div></div>;
    if (activeTab === 'calendar') return <div className="demo-interactive-calendar"><div className="demo-interactive-toolbar"><b>Agenda comercial</b><span>Dezembro 2026 · semana</span></div><div className="calendar-interactive-grid">{['SEG', 'TER', 'QUA', 'QUI', 'SEX'].map((day, index) => <div key={day}><b>{day}</b><span>{index + 7}</span>{index === 2 ? <em>14:30<br />Reunião de projeto</em> : <small>Sem atividades</small>}</div>)}</div></div>;
    if (activeTab === 'projects') return <div className="demo-interactive-projects"><div className="demo-interactive-toolbar"><b>Projetos e ambientes</b><span>Selecione um ambiente</span></div><div className="demo-project-switcher"><div className="demo-project-preview"><img loading="lazy" src={projectRoom === 0 ? 'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1000&q=80' : 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1000&q=80'} alt="Ambiente demonstrativo de projeto" /><span>Ambiente {projectRoom + 1} · visualização demonstrativa</span></div><div className="demo-project-list"><button onClick={() => setProjectRoom(0)} className={projectRoom === 0 ? 'is-selected' : ''}>Living integrado<small>Projeto residencial</small></button><button onClick={() => setProjectRoom(1)} className={projectRoom === 1 ? 'is-selected' : ''}>Cozinha planejada<small>Projeto residencial</small></button></div></div></div>;
    if (activeTab === 'quotes') return <div className="demo-interactive-quote"><div className="quote-preview-paper"><div><b>VÉRTICE</b><small>PROPOSTA COMERCIAL · DEMONSTRAÇÃO</small></div><h4>Projeto residencial</h4><p>Ambiente, materiais e instalação</p><hr /><span>Escopo do projeto <b>••••••••</b></span><span>Itens e acabamentos <b>••••••••</b></span><strong>Total do projeto <b>—</b></strong></div><div className="quote-preview-actions"><span>Apresentação de proposta</span><button onClick={() => setQuoteOpen(!quoteOpen)}>{quoteOpen ? 'Ocultar detalhes' : 'Visualizar detalhes'} <ChevronRight size={15} /></button>{quoteOpen && <small>Prévia segura: valores reais só aparecem no ambiente autorizado da empresa.</small>}</div></div>;
    return <div className="demo-interactive-dashboard"><div className="demo-interactive-toolbar"><b>Visão geral</b><span>Demonstração · dados ilustrativos</span></div><div className="demo-dashboard-metrics"><span><small>Oportunidades</small><strong>—</strong><em>por etapa</em></span><span><small>Próximas atividades</small><strong>—</strong><em>agenda conectada</em></span><span><small>Projetos ativos</small><strong>—</strong><em>por empresa</em></span></div><div className="demo-dashboard-lower"><div><small>Movimento do funil</small><div className="demo-dashboard-bars">{[42, 66, 53, 78, 61, 88].map((value, index) => <i key={index} style={{ height: `${value}%` }} />)}</div></div><div className="demo-next"><small>Próximas ações</small><p>Reuniões e follow-ups</p><p>Propostas em andamento</p><p>Tarefas da equipe</p></div></div></div>;
  };
  return <div className="landing-rebuild landing-interactive"><header className="landing-rebuild-nav"><a href="#interactive-top" className="landing-rebuild-brand" aria-label="Vértice, início"><span className="landing-rebuild-symbol">V</span><span><b>Vértice</b><small>by EJUVV</small></span></a><nav aria-label="Navegação principal"><a href="#interactive-product">Produto</a><a href="#interactive-integrations">Integrações</a><a href="#interactive-plans">Planos</a></nav><div className="landing-rebuild-nav-actions"><button onClick={onLogin} className="landing-rebuild-link">Entrar</button><button onClick={onLogin} className="landing-rebuild-button landing-rebuild-button-dark">Solicitar demonstração <ChevronRight size={16} /></button></div></header><main id="interactive-top"><section className="landing-interactive-hero"><div><p className="landing-rebuild-kicker">GESTÃO COMERCIAL PARA VENDAS CONSULTIVAS</p><h1>Controle suas vendas. <em>Construa grandes negócios.</em></h1><p>Experimente como o Vértice conecta oportunidades, conversas, agenda, projetos e propostas em uma única operação.</p><div className="landing-rebuild-hero-actions"><button onClick={onLogin} className="landing-rebuild-button landing-rebuild-button-accent">Solicitar demonstração <ChevronRight size={17} /></button><a href="#interactive-product" className="landing-rebuild-quiet-link">Explorar o produto <span>↓</span></a></div></div></section><section className="interactive-product" id="interactive-product"><div className="interactive-product-intro"><p className="landing-rebuild-kicker">EXPLORE O PRODUTO</p><h2>Uma visão real da rotina comercial.</h2><p>Demonstração isolada, sem dados de clientes. Alterne entre os módulos para conhecer o fluxo de trabalho.</p></div><div className="interactive-shell"><div className="interactive-tabs" role="tablist">{tabs.map(([key, label]) => <button key={key} role="tab" aria-selected={activeTab === key} onClick={() => setActiveTab(key)} className={activeTab === key ? 'is-active' : ''}>{label}</button>)}</div><div className="interactive-window"><div className="interactive-window-top"><span className="landing-rebuild-ui-logo">V</span><b>{tabs.find(([key]) => key === activeTab)?.[1]}</b><small>Ambiente demonstrativo</small><span className="landing-rebuild-ui-avatar">EV</span></div><div className="interactive-window-content">{renderDemo()}</div></div></div></section><section className="landing-interactive-integrations" id="interactive-integrations"><div className="interactive-integrations-copy"><p className="landing-rebuild-kicker">INTEGRAÇÕES</p><h2>Conexões que ampliam o contexto.</h2><p>Integrações apresentadas conforme seu estágio real de configuração. Nada é tratado como ativo sem homologação.</p></div><div className="integration-network"><div className="integration-network-center">V<span>Vértice</span></div>{[['WA', 'WhatsApp Business', 'Configurável por empresa'], ['G', 'Google Gemini', 'Configurável por empresa'], ['Cal', 'Google Calendar', 'Configurável por empresa'], ['Meet', 'Google Meet', 'Homologação pendente']].map(([mark, name, status]) => <article key={name}><b>{mark}</b><div><strong>{name}</strong><small>{status}</small></div></article>)}</div></section><section className="landing-interactive-plans" id="interactive-plans"><div className="interactive-plans-head"><div><p className="landing-rebuild-kicker">PLANOS E ASSINATURAS</p><h2>Escolha o próximo estágio da sua operação.</h2></div><p>Valores públicos exibidos a partir do catálogo comercial ativo. Limites e funcionalidades continuam configuráveis pelo Super Admin.</p></div>{plansError && <p className="plans-feedback">Não foi possível carregar o catálogo comercial agora. Consulte a EJUVV.</p>}<div className="interactive-plan-cards">{planOrder.map((code, index) => { const plan = plans.find(item => item.code === code); return <article key={code} className={code === 'complete' ? 'is-recommended' : ''}><div className="plan-card-top"><span>{code === 'complete' ? 'RECOMENDADO' : `0${index + 1}`}</span>{code === 'complete' && <i>Mais escolhido</i>}</div><h3>{plan?.name || (code === 'essential' ? 'Essencial' : code === 'complete' ? 'Completo' : 'Pro')}</h3><p>{plan?.description || 'Plano comercial configurável.'}</p><div className="plan-price"><strong>{money(plan?.monthly_price ?? null)}</strong><small>{plan?.monthly_price == null ? 'valor sob consulta' : '/mês'}</small></div><ul>{planFeatures[code].map(feature => <li key={feature}><Check size={15} />{feature}</li>)}</ul><button onClick={onLogin} className={code === 'complete' ? 'landing-rebuild-button landing-rebuild-button-accent' : 'landing-rebuild-button landing-rebuild-button-dark'}>Consultar este plano <ChevronRight size={15} /></button></article>; })}</div><button className="compare-toggle" onClick={() => setCompareOpen(!compareOpen)}>{compareOpen ? 'Ocultar comparação detalhada' : 'Ver comparação detalhada'} <ChevronDown size={16} /></button>{compareOpen && <div className="interactive-comparison"><div><b>Funcionalidade</b><b>Essencial</b><b>Completo</b><b>Pro</b></div>{['Clientes, funil e agenda', 'Origens e indicadores básicos', 'WhatsApp e assistente de IA', 'Follow-ups e relatórios avançados', 'Projetos, ambientes e materiais', 'Orçamentos em PDF'].map((feature, index) => <div key={feature}><span>{feature}</span><b>{index < 2 ? '✓' : '—'}</b><b>{index < 4 ? '✓' : '—'}</b><b>✓</b></div>)}</div>}</section></main><footer className="landing-rebuild-footer"><div className="landing-rebuild-footer-brand"><a href="#interactive-top" className="landing-rebuild-brand"><span className="landing-rebuild-symbol">V</span><span><b>Vértice</b><small>by EJUVV</small></span></a><p>Plataforma de gestão comercial para vendas consultivas.</p></div><div><b>Produto</b><a href="#interactive-product">Demonstração</a><a href="#interactive-integrations">Integrações</a><a href="#interactive-plans">Planos</a></div><div><b>Conta</b><button onClick={onLogin}>Entrar</button></div><div><b>Institucional</b><p>Desenvolvido pela EJUVV</p></div></footer></div>;
}

function PublicLandingFinal({ onLogin }: { onLogin: () => void }) {
  const [screen, setScreen] = useState(0);
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  useEffect(() => { const timer = window.setInterval(() => setScreen((current) => (current + 1) % 3), 4200); return () => window.clearInterval(timer); }, []);
  useEffect(() => { void loadPublicPlans().then(setPlans).catch(() => setPlans([])); }, []);
  const planFeatures: Record<string, string[]> = {
    essential: ['Até 3 usuários', 'Cadastro de clientes', 'Funil comercial', 'Agenda e atividades', 'Origens dos contatos', 'Indicadores básicos'],
    complete: ['Até 4 usuários', 'Tudo do Essencial', 'WhatsApp Business', 'Assistente Gemini', 'Follow-ups', 'Google Calendar e Meet', 'Relatórios avançados'],
    pro: ['Até 6 usuários', 'Tudo do Completo', 'Catálogo de materiais', 'Projetos e ambientes', 'Orçamentos em PDF'],
  };
  const planOrder = ['essential', 'complete', 'pro'];
  const money = (value: number | null) => value == null ? 'Consulte' : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return <div className="landing-rebuild landing-final-page"><header className="landing-rebuild-nav"><a href="#final-top" className="landing-rebuild-brand" aria-label="Vértice, início"><span className="landing-rebuild-symbol">V</span><span><b>Vértice</b><small>by EJUVV</small></span></a><nav aria-label="Navegação principal"><a href="#final-product">Produto</a><a href="#final-features">Funcionalidades</a><a href="#final-plans">Planos</a></nav><div className="landing-rebuild-nav-actions"><button onClick={onLogin} className="landing-rebuild-link">Entrar</button><button onClick={onLogin} className="landing-rebuild-button landing-rebuild-button-dark">Solicitar demonstração <ChevronRight size={16} /></button></div></header><main id="final-top"><section className="landing-final-hero"><div className="landing-final-hero-copy"><p className="landing-rebuild-kicker">GESTÃO COMERCIAL PARA VENDAS CONSULTIVAS</p><h1>Controle suas vendas. <em>Construa grandes negócios.</em></h1><p>Clientes, conversas, projetos e propostas em uma operação clara — feita para equipes que vendem com contexto.</p><div className="landing-rebuild-hero-actions"><button onClick={onLogin} className="landing-rebuild-button landing-rebuild-button-accent">Solicitar demonstração <ChevronRight size={17} /></button><a href="#final-product" className="landing-rebuild-quiet-link">Conhecer o produto <span>↓</span></a></div><small>Ambiente independente por empresa · Dados protegidos por perfil</small></div><div className="landing-final-stage" aria-label="Demonstração animada da interface Vértice"><div className="landing-final-stage-label"><span>DEMONSTRAÇÃO VISUAL</span><b>Vértice · visão comercial</b></div><div className="landing-final-crm"><div className="landing-final-crm-top"><span className="landing-rebuild-ui-logo">V</span><b>{screen === 0 ? 'Visão geral' : screen === 1 ? 'Funil de vendas' : 'Projetos e ambientes'}</b><small>Ambiente demonstrativo</small><span className="landing-rebuild-ui-avatar">EV</span></div><div className={`landing-final-crm-body screen-${screen}`}><aside><i className="active">▦</i><i>◫</i><i>♙</i><i>◷</i><i>□</i></aside>{screen === 0 && <div className="final-dashboard-view"><small>SEGUNDA, 26 DEZ</small><h3>Visão do negócio</h3><div className="final-kpis"><span><small>Oportunidades</small><b>—</b><em>por etapa</em></span><span><small>Atividades</small><b>—</b><em>agenda conectada</em></span><span><small>Projetos ativos</small><b>—</b><em>por empresa</em></span></div><div className="final-chart"><div>{[45, 63, 52, 78, 58, 88].map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}</div><small>Movimento comercial · demonstração</small></div></div>}{screen === 1 && <div className="final-pipeline-view"><small>FUNIL COMERCIAL · DEMONSTRAÇÃO</small><h3>Oportunidades por etapa</h3><div className="final-pipeline-cols">{['Novos contatos', 'Em atendimento', 'Proposta enviada'].map((label, index) => <div key={label}><b>{label}</b><span><i />Oportunidade demonstrativa<em>{index === 1 ? 'Próximo passo' : 'Dados ilustrativos'}</em></span><span><i />Projeto residencial<em>Em acompanhamento</em></span></div>)}</div></div>}{screen === 2 && <div className="final-project-view"><small>PROJETOS E AMBIENTES · DEMONSTRAÇÃO</small><h3>Da ideia ao ambiente.</h3><div><img src="https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=900&q=80" alt="Ambiente demonstrativo de projeto" /><span><b>Living integrado</b><small>Projeto residencial · Ambiente 01</small></span></div></div>}</div></div><p className="landing-final-demo-note">Interface demonstrativa · nenhum dado de cliente é utilizado</p></div></section><section className="landing-final-product" id="final-product"><div><p className="landing-rebuild-kicker">O PRODUTO</p><h2>O contexto certo, no momento certo.</h2></div><p>O Vértice acompanha o ciclo comercial completo para que sua equipe saiba o que aconteceu, o que importa agora e qual é o próximo passo.</p><div className="landing-final-journey"><span><b>01</b>Contato</span><span><b>02</b>Atendimento</span><span><b>03</b>Projeto</span><span><b>04</b>Orçamento</span><span><b>05</b>Negociação</span><span><b>06</b>Venda</span></div></section><section className="landing-final-features" id="final-features"><div className="landing-final-feature-intro"><p className="landing-rebuild-kicker">DIFERENCIAIS DO PRODUTO</p><h2>Uma operação conectada, sem trocar de contexto.</h2><p>Do primeiro contato à proposta, cada módulo foi desenhado para reduzir ruído e dar clareza ao próximo passo.</p></div><div className="landing-final-feature-grid"><article><span>01</span><h3>Venda com continuidade.</h3><p>Funil, clientes e atividades trabalham juntos para manter a negociação em movimento.</p></article><article><span>02</span><h3>Atendimento com histórico.</h3><p>Conversas e follow-ups organizados, com WhatsApp Business e assistente Gemini conforme configuração.</p></article><article><span>03</span><h3>Do projeto à proposta.</h3><p>Ambientes, materiais e orçamentos conectados, com agenda Google Calendar e Meet conforme homologação.</p></article></div></section><section className="landing-final-plans" id="final-plans"><div className="landing-final-plans-head"><div><p className="landing-rebuild-kicker">PLANOS E ASSINATURAS</p><h2>Comece com o que sua operação precisa.</h2></div><p>Valores carregados do catálogo comercial ativo. Limites e funcionalidades permanecem configuráveis pelo Super Admin.</p></div><div className="landing-final-plan-cards">{planOrder.map((code, index) => { const plan = plans.find((item) => item.code === code); return <article key={code} className={code === 'complete' ? 'is-recommended' : ''}><div><span>{code === 'complete' ? 'RECOMENDADO' : `0${index + 1}`}</span>{code === 'complete' && <i>Mais escolhido</i>}</div><h3>{plan?.name || (code === 'essential' ? 'Essencial' : code === 'complete' ? 'Completo' : 'Pro')}</h3><p>{plan?.description || 'Plano comercial configurável.'}</p><strong>{money(plan?.monthly_price ?? null)}<small>{plan?.monthly_price == null ? ' valor sob consulta' : ' /mês'}</small></strong><ul>{planFeatures[code].map((feature) => <li key={feature}><Check size={15} />{feature}</li>)}</ul><button onClick={onLogin} className={code === 'complete' ? 'landing-rebuild-button landing-rebuild-button-accent' : 'landing-rebuild-button landing-rebuild-button-dark'}>Consultar este plano <ChevronRight size={15} /></button></article>; })}</div></section><section className="landing-final-cta"><p className="landing-rebuild-kicker">EJUVV VÉRTICE</p><h2>Seu próximo nível de gestão comercial começa aqui.</h2><button onClick={onLogin} className="landing-rebuild-button landing-rebuild-button-light">Solicitar demonstração <ChevronRight size={17} /></button></section></main><footer className="landing-final-footer"><div className="landing-final-footer-brand"><a href="#final-top" className="landing-rebuild-brand"><span className="landing-rebuild-symbol">V</span><span><b>Vértice</b><small>by EJUVV</small></span></a><p>Plataforma de gestão comercial para vendas consultivas.</p></div><nav aria-label="Links do rodapé"><a href="#final-product">Produto</a><a href="#final-features">Funcionalidades</a><a href="#final-plans">Planos</a><button onClick={onLogin}>Entrar na plataforma</button></nav><div><b>EJUVV</b><p>Desenvolvido pela EJUVV.</p><p>© 2026 EJUVV. Todos os direitos reservados.</p></div></footer></div>;
}

function PublicLandingHome({ onLogin }: { onLogin: () => void }) {
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [demoStep, setDemoStep] = useState(0);
  useEffect(() => { void loadPublicPlans().then(setPlans).catch(() => setPlans([])); }, []);
  useEffect(() => { const timer = window.setInterval(() => setDemoStep((current) => (current + 1) % 4), 3600); return () => window.clearInterval(timer); }, []);
  const steps = [{ label: 'Contato', Icon: Users }, { label: 'Atendimento', Icon: MessageCircle }, { label: 'Projeto', Icon: FolderKanban }, { label: 'Orçamento', Icon: FileText }, { label: 'Negociação', Icon: ListChecks }, { label: 'Venda', Icon: Check }];
  const features: Record<string, string[]> = {
    essential: ['Até 3 usuários', 'Cadastro de clientes', 'Funil comercial', 'Agenda e atividades', 'Origens dos contatos', 'Indicadores básicos'],
    complete: ['Até 4 usuários', 'Tudo do Essencial', 'WhatsApp Business', 'Assistente Gemini', 'Follow-ups', 'Google Calendar e Meet', 'Relatórios avançados'],
    pro: ['Até 6 usuários', 'Tudo do Completo', 'Catálogo de materiais', 'Projetos e ambientes', 'Orçamentos em PDF'],
  };
  const order = ['essential', 'complete', 'pro'];
  const fallbackNames: Record<string, string> = { essential: 'Essencial', complete: 'Completo', pro: 'Pro' };
  const money = (value: number | null) => value == null ? 'Consulte' : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const closeMenu = () => setMenuOpen(false);
  return <div className="landing-home">
    <header className="landing-home-header">
      <a href="#home" className="landing-rebuild-brand" aria-label="Vértice, início" onClick={closeMenu}><span className="landing-rebuild-symbol">V</span><span><b>Vértice</b><small>by EJUVV</small></span></a>
      <button className="landing-home-menu" aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
      <nav className={menuOpen ? 'is-open' : ''} aria-label="Navegação principal"><a href="#produto" onClick={closeMenu}>Produto</a><a href="#planos" onClick={closeMenu}>Planos</a><button onClick={() => { closeMenu(); onLogin(); }}>Entrar</button><button className="landing-home-nav-cta" onClick={() => { closeMenu(); onLogin(); }}>Ver demo <ChevronRight size={15} /></button></nav>
    </header>
    <svg className="landing-home-route" aria-hidden="true" viewBox="0 0 100 1500" preserveAspectRatio="none"><path pathLength="1" d="M18 30 C76 125 22 190 70 285 S25 430 68 545 S20 700 76 825 S34 975 63 1105 S25 1260 50 1470" /></svg>
    <main id="home">
      <section className="landing-home-hero"><div className="landing-home-hero-copy"><span className="landing-home-eyebrow">GESTÃO COMERCIAL PARA VENDAS CONSULTIVAS</span><h1>Do primeiro contato à venda, <em>em um só lugar.</em></h1><p>Organize clientes, tarefas, projetos e propostas para sua equipe vender com clareza e continuidade.</p><div className="landing-home-actions"><button className="landing-home-button landing-home-button-primary" onClick={onLogin}>Solicitar demonstração <ChevronRight size={17} /></button><a href="#planos">Ver planos <ChevronDown size={15} /></a></div><div className="landing-home-hero-card"><span>NEGÓCIO EM MOVIMENTO</span><strong>Orçamento <ChevronRight size={15} /> Venda</strong><small><i /> próximo passo definido</small></div></div></section>
      <section className="landing-home-section landing-home-funnel" id="produto"><div className="landing-home-section-head"><span className="landing-home-eyebrow">UM FLUXO, TODA A OPERAÇÃO</span><h2>O próximo passo sempre visível.</h2><p>Do contato inicial à venda, cada etapa fica organizada para a equipe agir no momento certo.</p></div><div className="landing-home-steps">{steps.map(({ label, Icon }, index) => <div key={label} className={`landing-home-step${index === steps.length - 1 ? ' is-finished' : ''}`}><span><Icon size={15} /></span><b>{label}</b><i /></div>)}</div></section>
      <section className="landing-home-benefits"><div className="landing-home-section-head"><span className="landing-home-eyebrow">FEITO PARA O TRABALHO REAL</span><h2>Menos ruído. Mais avanço.</h2></div><div className="landing-home-benefit-grid"><article><MessageCircle size={22} /><h3>Não perder follow-ups</h3><p>Centralize atividades e próximos passos para nenhuma oportunidade ficar parada.</p></article><article><Users size={22} /><h3>Ter o histórico do cliente</h3><p>Encontre conversas, decisões e contexto sem depender da memória da equipe.</p></article><article><FileText size={22} /><h3>Transformar projeto em proposta</h3><p>Conecte ambientes, materiais e informações em uma proposta mais consistente.</p></article></div></section>
      <section className="landing-home-plans" id="planos"><div className="landing-home-section-head"><span className="landing-home-eyebrow">PLANOS</span><h2>Escolha o ritmo da sua operação.</h2><p>Planos claros para começar pequeno, ganhar controle e evoluir com a equipe.</p></div><div className="landing-home-plan-grid">{order.map((code) => { const plan = plans.find((item) => item.code === code); return <article key={code} className={code === 'complete' ? 'is-recommended' : ''}><div className="landing-home-plan-label"><span>{code === 'complete' ? 'RECOMENDADO' : fallbackNames[code]}</span>{code === 'complete' && <i>Recomendado</i>}</div><h3>{plan?.name || fallbackNames[code]}</h3><strong>{money(plan?.monthly_price ?? null)}<small>{plan?.monthly_price == null ? ' valor sob consulta' : ' /mês'}</small></strong><ul>{features[code].map((feature) => <li key={feature}><Check size={15} />{feature}</li>)}</ul><button className={code === 'complete' ? 'landing-home-button landing-home-button-primary' : 'landing-home-button landing-home-button-dark'} onClick={onLogin}>Conhecer este plano <ChevronRight size={15} /></button></article>; })}</div></section>
      <section className="landing-home-cta"><span className="landing-home-eyebrow">EJUVV VÉRTICE</span><h2>Uma operação mais clara começa no próximo passo.</h2><button className="landing-home-button landing-home-button-light" onClick={onLogin}>Solicitar demonstração <ChevronRight size={17} /></button></section>
    </main>
    <footer className="landing-home-footer"><div><a href="#home" className="landing-rebuild-brand"><span className="landing-rebuild-symbol">V</span><span><b>Vértice</b><small>by EJUVV</small></span></a><p>CRM para equipes de vendas consultivas.</p></div><nav aria-label="Links do rodapé"><a href="#produto">Produto</a><a href="#planos">Planos</a><button onClick={onLogin}>Entrar</button></nav><div><b>EJUVV</b><p>Desenvolvido pela EJUVV.</p><p>© 2026 EJUVV. Todos os direitos reservados.</p></div></footer>
  </div>;
}

function PublicLandingRD({ onLogin }: { onLogin: () => void }) {
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [demoStep, setDemoStep] = useState(0);
  useEffect(() => { void loadPublicPlans().then(setPlans).catch(() => setPlans([])); }, []);
  useEffect(() => { const timer = window.setInterval(() => setDemoStep((current) => (current + 1) % 4), 3600); return () => window.clearInterval(timer); }, []);
  const steps = [{ label: 'Contato', Icon: Users }, { label: 'Atendimento', Icon: MessageCircle }, { label: 'Projeto', Icon: FolderKanban }, { label: 'Orçamento', Icon: FileText }, { label: 'Negociação', Icon: ListChecks }, { label: 'Venda', Icon: Check }];
  const features: Record<string, string[]> = { essential: ['Até 3 usuários', 'Cadastro de clientes', 'Funil comercial', 'Agenda e atividades', 'Origens dos contatos', 'Indicadores básicos'], complete: ['Até 4 usuários', 'Tudo do Essencial', 'WhatsApp Business', 'Assistente Gemini', 'Follow-ups', 'Google Calendar e Meet', 'Relatórios avançados'], pro: ['Até 6 usuários', 'Tudo do Completo', 'Catálogo de materiais', 'Projetos e ambientes', 'Orçamentos em PDF'] };
  const order = ['essential', 'complete', 'pro'];
  const names: Record<string, string> = { essential: 'Essencial', complete: 'Completo', pro: 'Pro' };
  const money = (value: number | null) => value == null ? 'Consulte' : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const closeMenu = () => setMenuOpen(false);
  const demoTitles = ['Novo cliente', 'Atendimento', 'Funil comercial', 'Orçamento'];
  return <div className="landing-rd"><header className="landing-rd-header"><a href="#rd-home" className="landing-rebuild-brand" onClick={closeMenu} aria-label="Vértice, início"><span className="landing-rebuild-symbol">V</span><span><b>Vértice</b><small>by EJUVV</small></span></a><button className="landing-rd-menu" aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button><nav className={menuOpen ? 'is-open' : ''}><a href="#rd-produto" onClick={closeMenu}>Produto</a><a href="#rd-funcionalidades" onClick={closeMenu}>Funcionalidades</a><a href="#rd-solucoes" onClick={closeMenu}>Soluções</a><a href="#rd-planos" onClick={closeMenu}>Planos</a><button onClick={() => { closeMenu(); onLogin(); }}>Entrar</button><button className="landing-rd-demo-button" onClick={() => { closeMenu(); onLogin(); }}>Solicitar demonstração <ChevronRight size={15} /></button></nav></header><main id="rd-home"><section className="landing-rd-hero"><div className="landing-rd-hero-copy"><span className="landing-rd-eyebrow">VÉRTICE · GESTÃO COMERCIAL</span><h1>Venda com contexto. <em>Avance com clareza.</em></h1><p>Do primeiro contato à proposta, organize a operação comercial da sua equipe em um único fluxo.</p><div className="landing-rd-actions"><button className="landing-rd-button landing-rd-button-primary" onClick={onLogin}>Solicitar demonstração <ChevronRight size={17} /></button><a href="#rd-planos">Conhecer planos <ChevronDown size={15} /></a></div></div><div className="landing-rd-hero-visual"><img src="https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=85" alt="Ambiente planejado demonstrativo" /><div className="landing-rd-product-demo"><div className="landing-rd-product-head"><span className="landing-rebuild-symbol">V</span><b>{demoTitles[demoStep]}</b><small>Exemplo de fluxo</small></div><div className="landing-rd-product-content"><small>{['CADASTRO DE CLIENTE', 'ATENDIMENTO ORGANIZADO', 'OPORTUNIDADE EM MOVIMENTO', 'PROPOSTA COM CONTEXTO'][demoStep]}</small><strong>{['Marina Almeida', 'Próximo passo definido', 'Negociação em andamento', 'Orçamento pronto para revisão'][demoStep]}</strong><span>{['Novo contato · projeto residencial', 'Histórico e atividade reunidos', 'Funil atualizado pela equipe', 'Ambiente e materiais conectados'][demoStep]}</span>{demoStep === 2 ? <div className="landing-rd-demo-track"><i /><i className="active" /><i /><i /></div> : <b className="landing-rd-demo-status"><Check size={14} /> {['Contato registrado', 'Follow-up para hoje', 'Próximo passo definido', 'Enviar para aprovação'][demoStep]}</b>}</div><div className="landing-rd-demo-progress">{[0, 1, 2, 3].map((index) => <i key={index} className={demoStep >= index ? 'active' : ''} />)}</div></div></div></section><section className="landing-rd-proof"><span>Uma jornada comercial conectada</span><i /><b>CRM</b><b>Funil</b><b>Atendimento</b><b>Projetos</b><b>Orçamentos</b></section><section className="landing-rd-section landing-rd-journey" id="rd-produto"><div className="landing-rd-section-intro"><span className="landing-rd-eyebrow">O CAMINHO DA VENDA</span><h2>Cada etapa com um próximo passo.</h2><p>O Vértice dá visibilidade para o que já aconteceu e para o que precisa acontecer agora.</p></div><div className="landing-rd-steps">{steps.map(({ label, Icon }, index) => <div key={label} className={index === steps.length - 1 ? 'is-finished' : ''}><span><Icon size={17} /></span><b>{label}</b><small>{String(index + 1).padStart(2, '0')}</small></div>)}</div></section><section className="landing-rd-capabilities" id="rd-funcionalidades"><div className="landing-rd-section-intro"><span className="landing-rd-eyebrow">UMA OPERAÇÃO COMPLETA</span><h2>Trabalho real, em uma experiência clara.</h2><p>Recursos conectados para equipes que precisam vender, atender e entregar com contexto.</p></div><div className="landing-rd-capability-grid"><article><LayoutDashboard size={22} /><span>01 · CRM</span><h3>Clientes organizados.</h3><p>Cadastro, origem e histórico em uma visão de relacionamento.</p><div className="landing-rd-mini-table"><b>Cliente</b><b>Último passo</b><span>Marina Almeida</span><span>Enviar proposta</span><span>Projeto residencial</span><span>Reunião agendada</span></div></article><article className="is-blue"><Columns3 size={22} /><span>02 · FUNIL</span><h3>Negociações em movimento.</h3><p>Etapas visíveis para priorizar a próxima ação comercial.</p><div className="landing-rd-mini-kanban"><i /><i /><i /><i /></div></article><article><MessageCircle size={22} /><span>03 · ATENDIMENTO</span><h3>Conversas com histórico.</h3><p>Atendimento e follow-ups no mesmo contexto da venda.</p><div className="landing-rd-mini-chat"><span /><span /><span /></div></article><article className="is-photo"><img src="https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=900&q=80" alt="Ambiente planejado demonstrativo" /><div><span>04 · PROJETOS</span><h3>Do ambiente à proposta.</h3><p>Materiais, projetos, ambientes e orçamentos conectados.</p></div></article></div><div className="landing-rd-tech-strip" id="rd-solucoes"><span>Conexões da operação</span><b>WhatsApp Business</b><b>Google Gemini</b><b>Google Calendar</b><b>Google Meet</b><small>Disponibilidade conforme plano e homologação da empresa.</small></div></section><section className="landing-rd-plans" id="rd-planos"><div className="landing-rd-section-intro"><span className="landing-rd-eyebrow">PLANOS</span><h2>Comece no estágio certo.</h2><p>Escolha a estrutura que acompanha o momento da sua equipe.</p></div><div className="landing-rd-plan-grid">{order.map((code) => { const plan = plans.find((item) => item.code === code); return <article key={code} className={code === 'complete' ? 'is-recommended' : ''}><div><span>{code === 'complete' ? 'RECOMENDADO' : names[code]}</span>{code === 'complete' && <i>Recomendado</i>}</div><h3>{plan?.name || names[code]}</h3><strong>{money(plan?.monthly_price ?? null)}<small>{plan?.monthly_price == null ? ' valor sob consulta' : ' /mês'}</small></strong><ul>{features[code].map((feature) => <li key={feature}><Check size={15} />{feature}</li>)}</ul><button className={code === 'complete' ? 'landing-rd-button landing-rd-button-primary' : 'landing-rd-button landing-rd-button-dark'} onClick={onLogin}>Conhecer este plano <ChevronRight size={15} /></button></article>; })}</div></section><section className="landing-rd-security"><div><span className="landing-rd-eyebrow">FEITO PARA CRESCER COM SEGURANÇA</span><h2>Personalize a operação de cada empresa.</h2><p>Identidade, funil, permissões e informações comerciais permanecem no ambiente de cada negócio.</p></div><div className="landing-rd-security-list"><span><ShieldCheck size={18} /><b>Controle por perfil</b><small>Cada equipe acessa o que precisa.</small></span><span><Settings size={18} /><b>Configuração por empresa</b><small>Fluxos que respeitam seu processo.</small></span><span><ChartNoAxesCombined size={18} /><b>Visibilidade comercial</b><small>Decisões guiadas pelo contexto.</small></span></div></section><section className="landing-rd-final"><span className="landing-rd-eyebrow">EJUVV VÉRTICE</span><h2>O próximo passo da sua venda começa agora.</h2><button className="landing-rd-button landing-rd-button-light" onClick={onLogin}>Solicitar demonstração <ChevronRight size={17} /></button></section></main><footer className="landing-rd-footer"><div><a href="#rd-home" className="landing-rebuild-brand"><span className="landing-rebuild-symbol">V</span><span><b>Vértice</b><small>by EJUVV</small></span></a><p>CRM para equipes de vendas consultivas.</p></div><nav><b>Explorar</b><a href="#rd-produto">Produto</a><a href="#rd-funcionalidades">Funcionalidades</a><a href="#rd-planos">Planos</a></nav><nav><b>Conta</b><button onClick={onLogin}>Entrar</button><button onClick={onLogin}>Solicitar demonstração</button></nav><div><b>EJUVV</b><p>Desenvolvido pela EJUVV.</p><p>© 2026 EJUVV. Todos os direitos reservados.</p></div></footer>
  </div>;
}
