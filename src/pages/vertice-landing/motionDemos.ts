const workflows = [
  { category:'NOVO CONTATO', title:'Larissa Costa', summary:'Interesse em cozinha planejada', status:'Em atendimento', rows:[['Histórico do cliente','Preferências e origem do contato'],['Contexto organizado','Dados disponíveis à equipe'],['Sugestão de resposta','Pronta para revisar e enviar']], next:'Preparar uma visita ao showroom.' },
  { category:'OPORTUNIDADE', title:'Projeto Residencial', summary:'Proposta estimada em R$ 14.800', status:'Em negociação', rows:[['Oportunidade no funil','Responsável e etapa registrados'],['Proposta organizada','Valores e ambientes vinculados'],['Retorno planejado','Próxima atividade da equipe']], next:'Revisar proposta antes do follow-up.' },
  { category:'PRÓXIMA ATIVIDADE', title:'Visita ao showroom', summary:'Amanhã, às 10h', status:'Agendamento', rows:[['Horário da visita','Compromisso no calendário'],['Cliente vinculado','Histórico disponível na agenda'],['Lembrete de contato','Preparar confirmação da visita']], next:'Confirmar o horário com a cliente.' },
];
const conversations = [
  { question:'Me ajude a preparar uma mensagem para Larissa.', answer:'Olá, Larissa! Tudo bem? Que tal marcarmos uma visita ao showroom para conversar sobre a sua cozinha e conhecer as opções de materiais?' },
  { question:'Sugira um follow-up sobre a proposta enviada.', answer:'Oi, Larissa! Gostaria de saber se conseguiu olhar a proposta da cozinha. Posso esclarecer alguma dúvida ou conversar sobre os acabamentos com você?' },
  { question:'Como confirmar a visita de amanhã?', answer:'Olá, Larissa! Passando para confirmar nossa visita amanhã, às 10h. Vamos separar as amostras de materiais para você conhecer as opções com calma.' },
];

type Media = { matches: boolean };
/** Illustrative motion only: no external requests, customer data, or actual sends. */
export function mountMotionDemos(root: ShadowRoot, signal: AbortSignal, reduced: Media) {
  const $ = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const set = (selector:string,text:string) => { $(selector).textContent=text; };
  const tabs=[...root.querySelectorAll<HTMLButtonElement>('[data-workflow-tab]')];
  const rows=[...root.querySelectorAll<HTMLElement>('.workflow-row')];
  const dots=[...root.querySelectorAll<HTMLElement>('.workflow-dots i')];
  const card=$('.hero-workflow');
  const assistant=$('.assistant-card');
  const answer=$('.assistant-answer');
  const question=$('#assistant-question');
  const response=$('#assistant-response');
  const pause=$<HTMLButtonElement>('#assistant-pause');
  let wf=0,wfTime=0,wfPaused=reduced.matches,heroVisible=true;
  let chat=0,chatTime=0,chatPaused=reduced.matches,chatVisible=true;
  function setWorkflow(index:number,animate:boolean) {
    wf=(index+workflows.length)%workflows.length;wfTime=0;
    const item=workflows[wf];
    set('#workflow-category',item.category);set('#workflow-title',item.title);set('#workflow-summary',item.summary);set('#workflow-status',item.status);set('#workflow-next',item.next);
    tabs.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===wf));tab.tabIndex=i===wf?0:-1;});
    $('#workflow-panel').setAttribute('aria-labelledby',tabs[wf].id);
    dots.forEach((dot,i)=>dot.classList.toggle('active',i===wf));
    rows.forEach((row,i)=>{row.querySelector('strong')!.textContent=item.rows[i][0];row.querySelector('small')!.textContent=item.rows[i][1];row.classList.toggle('is-revealed',!animate||i===0);});
    card.classList.toggle('workflow-finished',!animate);
  }
  function renderChat(fully=false){
    const item=conversations[chat];
    const count=fully?item.question.length:Math.floor(chatTime/40);
    const answerStart=item.question.length*40+520;
    question.textContent=item.question.slice(0,count);
    answer.classList.toggle('answer-visible',fully||chatTime>=answerStart);
    response.textContent=fully?item.answer:item.answer.slice(0,Math.max(0,Math.floor((chatTime-answerStart)/23)));
    assistant.classList.toggle('is-typing',!fully&&chatTime<item.question.length*40);
  }
  function selectChat(index:number){
    chat=(index+conversations.length)%conversations.length;chatTime=0;
    renderChat(chatPaused||reduced.matches);
  }
  function updateChatPause(){
    pause.textContent=chatPaused?'▶':'Ⅱ';pause.setAttribute('aria-pressed',String(chatPaused));pause.setAttribute('aria-label',chatPaused?'Retomar conversa animada':'Pausar conversa animada');
    assistant.classList.toggle('chat-paused',chatPaused);
  }
  tabs.forEach((tab,i)=>{
    tab.addEventListener('click',()=>setWorkflow(i,!wfPaused),{signal});
    tab.addEventListener('keydown',ev=>{
      const direction=ev.key==='ArrowRight'?1:ev.key==='ArrowLeft'?-1:0;
      if(!direction&&ev.key!=='Home'&&ev.key!=='End')return;
      ev.preventDefault();setWorkflow(direction?i+direction:ev.key==='Home'?0:tabs.length-1,!wfPaused);tabs[wf].focus();
    },{signal});
  });
  $('#assistant-next').addEventListener('click',()=>selectChat(chat+1),{signal});
  pause.addEventListener('click',()=>{chatPaused=!chatPaused;updateChatPause();},{signal});
  setWorkflow(0,!wfPaused);renderChat(true);updateChatPause();
  let observer:IntersectionObserver|undefined;
  if('IntersectionObserver' in window){
    heroVisible=false;chatVisible=false;
    observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
      if(entry.target===card)heroVisible=entry.isIntersecting;
      else {const entering=entry.isIntersecting&&!chatVisible;chatVisible=entry.isIntersecting;if(entering&&chatTime===0&&!chatPaused)renderChat();}
    }),{threshold:.25});
    observer.observe(card);observer.observe(assistant);
  }
  const timer=window.setInterval(()=>{
    if(document.hidden)return;
    if(heroVisible&&!wfPaused&&!reduced.matches){
      wfTime+=80;
      rows.forEach((row,i)=>row.classList.toggle('is-revealed',wfTime>=i*700));
      card.classList.toggle('workflow-finished',wfTime>=2100);
      if(wfTime>=5500)setWorkflow(wf+1,true);
    }
    if(chatVisible&&!chatPaused&&!reduced.matches){
      chatTime+=80;renderChat();
      const item=conversations[chat];
      if(chatTime>=item.question.length*40+520+item.answer.length*23+3000)selectChat(chat+1);
    }
  },80);
  return {
    setHeroPaused(value:boolean){wfPaused=value;if(value){wfTime=Math.max(wfTime,2100);rows.forEach(row=>row.classList.add('is-revealed'));card.classList.add('workflow-finished');}},
    setReduced(value:boolean){wfPaused=value;chatPaused=value;updateChatPause();setWorkflow(wf,!value);renderChat(value);},
    dispose(){window.clearInterval(timer);observer?.disconnect();}
  };
}
