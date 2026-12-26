import {useEffect,useRef} from 'react';
import {loadPublicPlans,type PublicPlan} from '../../services/publicCatalog';
import markup from './markup.html?raw';
import css from './landing.css?raw';
import './fonts.css';

const PLAN_CODES=['essential','complete','pro'];
const featureLabels:Record<string,string>={
 customers:'Cadastro e histórico de clientes',pipeline:'Funil comercial',calendar:'Agenda e atividades',lead_sources:'Origem dos contatos',basic_indicators:'Indicadores comerciais básicos',whatsapp:'WhatsApp Business',ai_assistant:'Assistente de inteligência artificial',follow_ups:'Follow-ups',google_calendar:'Google Calendar',google_meet:'Google Meet',advanced_reports:'Relatórios comerciais avançados',materials_catalog:'Catálogo de materiais',projects:'Gestão de projetos',environments:'Gestão de ambientes',pdf_quotes:'Orçamentos em PDF'
};
const comparisonGroups=[['customers','pipeline','calendar'],['whatsapp','ai_assistant'],['google_calendar','google_meet'],['advanced_reports'],['projects','environments','materials_catalog'],['pdf_quotes']];
const notices=[['Nova oportunidade','Projeto Residencial · R$ 14.800','Proposta enviada','Em negociação','24'],['Follow-up agendado','Larissa Costa · Amanhã, 10h','Reunião agendada','Em atendimento','25'],['Negócio fechado','Projeto Residencial · R$ 14.800','Contrato fechado','Ganho','25']];
function setText(root:ParentNode,selector:string,value:string){const node=root.querySelector(selector);if(node)node.textContent=value;}
function renderCatalog(root:ShadowRoot,plans:PublicPlan[]){
  for(const code of PLAN_CODES){
    const card=root.querySelector<HTMLElement>(`[data-catalog="${code}"]`);if(!card)continue;
    const plan=plans.find(p=>p.code===code);
    const price=card.querySelector<HTMLElement>('.price')!;
    const list=card.querySelector('.clean-list')!;
    const memberPrice=card.querySelector<HTMLElement>('.member-price')!;
    memberPrice.hidden=true;memberPrice.replaceChildren();
    price.replaceChildren();list.replaceChildren();
    if(!plan){card.dataset.unavailable='true';const strong=document.createElement('strong');strong.className='price-loading';strong.textContent='Sob consulta';price.append(strong);setText(card,'.seats','Disponibilidade a confirmar');continue;}
    delete card.dataset.unavailable;
    setText(card,'h3',plan.name);
    if(plan.description)setText(card,'p',plan.description);
    if(plan.monthly_price!=null&&Number.isFinite(Number(plan.monthly_price))&&Number(plan.monthly_price)>=0){
      const small=document.createElement('small'),strong=document.createElement('strong'),period=document.createElement('span');
      small.textContent='R$';strong.textContent=Number(plan.monthly_price).toLocaleString('pt-BR',{minimumFractionDigits:0,maximumFractionDigits:2});period.textContent='/mês';price.append(small,strong,period);
      const seats=Number(plan.max_users);
      if(Number.isInteger(seats)&&seats>0){
        const amount=document.createElement('strong');
        amount.textContent=(Number(plan.monthly_price)/seats).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
        memberPrice.append(amount,document.createTextNode(' / membro / mês'));
        memberPrice.hidden=false;
      }
    }else{const strong=document.createElement('strong');strong.className='price-loading';strong.textContent='Sob consulta';price.append(strong);}
    setText(card,'.seats',Number.isInteger(Number(plan.max_users))&&Number(plan.max_users)>0?`Até ${plan.max_users} usuários incluídos`:'Limite sob consulta');
    for(const [key,label] of Object.entries(featureLabels)){if(plan.features?.some(f=>f.key===key&&f.enabled)){const li=document.createElement('li');li.textContent=label;list.append(li);}}
  }
  const rows=[...root.querySelectorAll('[data-plan-table] tbody tr')];
  rows.forEach((row,i)=>{
    PLAN_CODES.forEach((code,j)=>{
      const plan=plans.find(p=>p.code===code),cell=row.children[j+1];
      if(!cell)return;
      cell.textContent=!plan?'Sob consulta':i===0?String(plan.max_users??'Sob consulta'):comparisonGroups[i-1]?.every(key=>plan.features?.some(f=>f.key===key&&f.enabled))?'✓':'—';
    });
  });
}
/**
 * Original public prototype, isolated in a ShadowRoot so its generic styles and
 * animations cannot affect the authenticated CRM or platform administration.
 * All markup is a bundled static asset. Live catalog values are textContent only.
 */
export default function PublicLandingV3({onLogin}:{onLogin:()=>void}){
  const host=useRef<HTMLDivElement>(null),login=useRef(onLogin);
  useEffect(()=>{login.current=onLogin},[onLogin]);
  useEffect(()=>{
    const el=host.current;if(!el)return;
    const root=el.shadowRoot??el.attachShadow({mode:'open'});
    root.replaceChildren();
    const style=document.createElement('style');style.textContent=css;
    const content=document.createElement('div');content.innerHTML=markup;root.append(style,content);
    const abort=new window.AbortController(),signal=abort.signal;
    const media=(query:string)=>typeof window.matchMedia==='function'?window.matchMedia(query):{matches:false,addEventListener:()=>{}};
    const reduced=media('(prefers-reduced-motion: reduce)'),fine=media('(hover: hover) and (pointer: fine)');
    const menu=root.querySelector<HTMLButtonElement>('.mobile-toggle')!,header=root.querySelector('.header')!;
    const closeMenu=()=>{header.classList.remove('menu-open');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','Abrir menu')};
    menu.addEventListener('click',()=>{const open=header.classList.toggle('menu-open');menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Fechar menu':'Abrir menu')},{signal});
    const openLogin=(ev:Event)=>{ev.preventDefault();closeMenu();login.current();window.scrollTo(0,0);};
    root.querySelectorAll('[data-login],[data-contact]').forEach(node=>node.addEventListener('click',openLogin,{signal}));
    root.querySelectorAll<HTMLAnchorElement>('a[href^="#"]:not([data-login])').forEach(a=>a.addEventListener('click',ev=>{
      const id=a.getAttribute('href')?.slice(1);const target=id?root.getElementById(id):null;
      if(!target)return;ev.preventDefault();closeMenu();target.scrollIntoView?.({behavior:reduced.matches?'instant':'smooth',block:'start'});window.history.replaceState(null,'',window.location.pathname+window.location.search+'#'+id);
    },{signal}));
    let disposed=false;
    // Do not expose the demo reference price or features as production facts.
    renderCatalog(root,[]);
    void loadPublicPlans().then(plans=>{if(!disposed)renderCatalog(root,plans)}).catch(()=>{if(!disposed)renderCatalog(root,[])});
    const product=root.querySelector('.hero-product')!,motion=root.querySelector<HTMLButtonElement>('#motion')!;
    let paused=reduced.matches,n=0;
    function renderPause(){product.classList.toggle('motion-paused',paused);motion.textContent=paused?'▶':'Ⅱ';motion.setAttribute('aria-pressed',String(paused));motion.setAttribute('aria-label',paused?'Retomar animação':'Pausar animação')}
    renderPause();
    const interval=window.setInterval(()=>{if(paused||document.hidden)return;n=(n+1)%notices.length;['notice-title','notice-desc','lead-status','lead-state','opportunity-count'].forEach((id,i)=>setText(root,'#'+id,notices[n][i]));},4800);
    const states=[...root.querySelectorAll<HTMLElement>('[data-parallax]')].map(el=>({el,x:0,y:0,tx:0,ty:0,px:50,py:50}));
    let motionFrame=0;
    function renderMotion(){
      motionFrame=0;let moving=false;
      for(const s of states){const dx=s.tx-s.x,dy=s.ty-s.y;if(Math.abs(dx)+Math.abs(dy)>.002){s.x+=dx*.12;s.y+=dy*.12;moving=true}else{s.x=s.tx;s.y=s.ty} s.el.style.setProperty('--mx',s.x.toFixed(4));s.el.style.setProperty('--my',s.y.toFixed(4));s.el.style.setProperty('--px',s.px+'%');s.el.style.setProperty('--py',s.py+'%')}
      if(moving)motionFrame=window.requestAnimationFrame(renderMotion);
    }
    const scheduleMotion=()=>{if(!motionFrame)motionFrame=window.requestAnimationFrame(renderMotion)};
    const resetMotion=()=>{for(const s of states){s.tx=s.ty=0;s.px=s.py=50}scheduleMotion()};
    for(const state of states){state.el.addEventListener('pointermove',ev=>{if(paused||reduced.matches||!fine.matches||ev.pointerType!=='mouse')return;const r=state.el.getBoundingClientRect();if(!r.width||!r.height)return;state.px=Math.max(0,Math.min(100,(ev.clientX-r.left)/r.width*100));state.py=Math.max(0,Math.min(100,(ev.clientY-r.top)/r.height*100));state.tx=state.px/50-1;state.ty=state.py/50-1;scheduleMotion()},{signal,passive:true});state.el.addEventListener('pointerleave',()=>{state.tx=state.ty=0;state.px=state.py=50;scheduleMotion()},{signal,passive:true});}
    motion.addEventListener('click',()=>{paused=!paused;renderPause();resetMotion()},{signal});
    reduced.addEventListener('change',()=>{paused=reduced.matches;renderPause();resetMotion()},{signal});fine.addEventListener('change',resetMotion,{signal});window.addEventListener('blur',resetMotion,{signal});
    const steps=[...root.querySelectorAll<HTMLElement>('.journey-step')],scenes=[...root.querySelectorAll<HTMLElement>('[data-scene-view]')],indicators=[...root.querySelectorAll('.scene-progress i')],stage=root.querySelector<HTMLElement>('.journey-stage')!;
    let active=-1,journeyFrame=0;
    function updateJourney(){
      journeyFrame=0;
      const rect=stage.getBoundingClientRect();
      const isMobile=media('(max-width:800px)').matches;
      // Match the active chapter to the pinned preview rather than to an
      // arbitrary fixed fraction of the page, including when it releases.
      const line=Math.max(0,Math.min(window.innerHeight-45,isMobile?rect.bottom+50:rect.top+rect.height*.45));
      let best=0,dist=Infinity;steps.forEach((step,i)=>{const r=step.getBoundingClientRect(),d=r.top<=line&&r.bottom>=line?0:Math.min(Math.abs(r.top-line),Math.abs(r.bottom-line));if(d<dist){dist=d;best=i}});
      if(best===active)return;active=best;steps.forEach((node,i)=>node.classList.toggle('active',i===best));scenes.forEach((node,i)=>{node.classList.toggle('is-active',i===best);node.setAttribute('aria-hidden',String(i!==best))});indicators.forEach((node,i)=>node.classList.toggle('active',i===best));setText(root,'.scene-counter',String(best+1).padStart(2,'0')+' / '+String(steps.length).padStart(2,'0'));
    }
    const scheduleJourney=()=>{if(!journeyFrame)journeyFrame=window.requestAnimationFrame(updateJourney)};
    window.addEventListener('scroll',scheduleJourney,{signal,passive:true});window.addEventListener('resize',scheduleJourney,{signal,passive:true});scheduleJourney();
    let observer:IntersectionObserver|undefined;
    if(!reduced.matches&&'IntersectionObserver'in window){
      const blocks=[...root.querySelectorAll('.value-card,.solution-image,.solution-copy,.pricing-heading,.price-card,.faq>div,.close-inner')];
      observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('reveal-visible');observer?.unobserve(entry.target)}}),{threshold:.08,rootMargin:'0px 0px 15px 0px'});
      blocks.forEach(node=>{if(node.getBoundingClientRect().top>window.innerHeight+50){node.classList.add('reveal-pending');observer?.observe(node)}});
      root.addEventListener('focusin',ev=>(ev.target as Element).closest?.('.reveal-pending')?.classList.add('reveal-visible'),{signal});
    }
    const hash=window.location.hash.slice(1);if(hash){const target=root.getElementById(hash);if(target)target.scrollIntoView?.({block:'start'});}
    return ()=>{disposed=true;abort.abort();window.clearInterval(interval);window.cancelAnimationFrame(motionFrame);window.cancelAnimationFrame(journeyFrame);observer?.disconnect();root.replaceChildren();};
  },[]);
  return <div ref={host} data-public-landing="vertice-v3"/>;
}
