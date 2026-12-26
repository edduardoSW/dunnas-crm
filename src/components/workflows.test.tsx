// @vitest-environment jsdom
import { beforeEach,afterEach,describe,it,expect,vi } from 'vitest';
import { render,screen,fireEvent,waitFor,cleanup,within } from '@testing-library/react';
import App from '../App';
import { CRMProvider } from '../hooks/useCRM';
vi.mock('../services/supabase',()=>({supabase:null,demoAllowed:true}));
vi.mock('recharts',()=>({ResponsiveContainer:()=>null,AreaChart:()=>null,Area:()=>null,XAxis:()=>null,YAxis:()=>null,CartesianGrid:()=>null,Tooltip:()=>null,BarChart:()=>null,Bar:()=>null,Cell:()=>null}));
beforeEach(()=>{vi.stubGlobal("ResizeObserver",class { observe(){} disconnect(){} unobserve(){} });localStorage.clear();window.scrollTo=vi.fn();});
afterEach(cleanup);
async function demo(){render(<CRMProvider><App/></CRMProvider>);await screen.findByRole('heading',{name:'Olá, Maria.'});}
function stored(){return JSON.parse(localStorage.getItem('dunnas-demo-v2')!);}
describe('fluxos da interface',()=>{
 it('navega pelo workspace atualizado e recolhe o menu sem alterar os dados',async()=>{
   await demo();
   const data=stored();
   fireEvent.click(screen.getByRole('button',{name:'Recolher menu'}));
   expect(document.querySelector('.app-shell.sidebar-collapsed')).toBeTruthy();
   fireEvent.click(screen.getByRole('button',{name:'Expandir menu'}));
   for(const name of ['Central de atendimento','Agendamentos','Relatórios','Clientes','Funil de vendas','Projetos e ambientes','Visão geral']){
     const button=screen.getByRole('button',{name});
     fireEvent.click(button);
     expect(button.classList.contains('active')).toBe(true);
     expect(document.querySelector('.main-shell main')).toBeTruthy();
   }
   expect(stored().customers).toEqual(data.customers);
 });

 it('cadastra cliente, persiste e encontra pela busca',async()=>{await demo();fireEvent.click(screen.getByRole('button',{name:'Novo cliente'}));const dialog=screen.getByRole('dialog');fireEvent.change(within(dialog).getByLabelText(/Nome completo/),{target:{value:'Cliente de homologação'}});fireEvent.change(within(dialog).getByLabelText(/Telefone/),{target:{value:'81988887777'}});fireEvent.click(within(dialog).getByRole('button',{name:'Salvar cliente'}));await waitFor(()=>expect(stored().customers.some((c:any)=>c.name==='Cliente de homologação'&&c.phone==='5581988887777')).toBe(true));fireEvent.click(screen.getByRole('button',{name:'Clientes'}));fireEvent.change(screen.getByLabelText('Buscar em Clientes'),{target:{value:'homologação'}});expect(screen.getByRole('button',{name:'Cliente de homologação'})).toBeTruthy();});
 it('exige motivo antes de mover para venda perdida e registra histórico',async()=>{await demo();fireEvent.click(screen.getByRole('button',{name:'Funil de vendas'}));const before=stored();const deal=before.deals[0],customer=before.customers.find((c:any)=>c.id===deal.customer_id),lost=before.pipeline_stages.find((s:any)=>s.kind==='lost');fireEvent.change(screen.getByLabelText(`Etapa de ${customer.name}`),{target:{value:lost.id}});const dialog=screen.getByRole('dialog');expect(within(dialog).getByRole('heading',{name:'Registrar venda perdida'})).toBeTruthy();expect(stored().deals.find((d:any)=>d.id===deal.id).stage_id).toBe(deal.stage_id);fireEvent.change(within(dialog).getByLabelText('Motivo da perda'),{target:{value:'Preço'}});fireEvent.click(within(dialog).getByRole('button',{name:'Confirmar perda'}));await waitFor(()=>expect(stored().deals.find((d:any)=>d.id===deal.id).loss_reason).toBe('Preço'));expect(stored().deal_stage_history.some((h:any)=>h.deal_id===deal.id&&h.to_stage===lost.id)).toBe(true);});
 it('cria um ambiente ligado ao projeto selecionado',async()=>{await demo();fireEvent.click(screen.getByRole('button',{name:'Projetos e ambientes'}));const project=stored().projects[0];fireEvent.click(screen.getByRole('button',{name:new RegExp(project.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))}));fireEvent.click(screen.getByRole('button',{name:/^Ambientes/}));fireEvent.click(screen.getByRole('button',{name:'Adicionar'}));const dialogs=screen.getAllByRole('dialog'),form=dialogs[dialogs.length-1];fireEvent.change(within(form).getByLabelText(/Nome do ambiente/),{target:{value:'Cozinha de homologação'}});fireEvent.click(within(form).getByRole('button',{name:'Salvar ambiente'}));await waitFor(()=>expect(stored().project_rooms.some((r:any)=>r.name==='Cozinha de homologação'&&r.project_id===project.id)).toBe(true));});
 it('preparar mensagem não registra envio sem confirmação humana',async()=>{await demo();fireEvent.click(screen.getByRole('button',{name:'Assistente de IA'}));const customer=stored().customers[0];fireEvent.change(screen.getByLabelText('Cliente'),{target:{value:customer.id}});fireEvent.click(screen.getByRole('button',{name:'Primeiro contato'}));expect((screen.getByLabelText('Revise e edite antes de abrir o WhatsApp') as HTMLTextAreaElement).value).toContain(customer.name.split(' ')[0]);expect(stored().customer_notes.length).toBe(0);expect((screen.getByRole('button',{name:'Registrar contato'}) as HTMLButtonElement).disabled).toBe(true);fireEvent.click(screen.getByLabelText('Confirmo que realizei o envio manualmente'));fireEvent.click(screen.getByRole('button',{name:'Registrar contato'}));await waitFor(()=>expect(stored().customer_notes.length).toBe(1));});
});
