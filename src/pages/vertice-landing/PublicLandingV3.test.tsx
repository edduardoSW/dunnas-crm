// @vitest-environment jsdom
import { afterEach,describe,expect,it,vi } from 'vitest';
import {render,cleanup,waitFor,fireEvent} from '@testing-library/react';
import PublicLandingV3 from './PublicLandingV3';
import {loadPublicPlans} from '../../services/publicCatalog';
vi.mock('../../services/publicCatalog',()=>({loadPublicPlans:vi.fn()}));
afterEach(()=>{cleanup();vi.clearAllMocks()});
describe('landing Vértice V3',()=>{
 it('uses the real public catalog and preserves the existing login callback',async()=>{
   vi.mocked(loadPublicPlans).mockResolvedValue([{code:'essential',name:'Essencial teste',description:'Plano configurado',monthly_price:427,max_users:3,features:[{key:'customers',enabled:true}],limits:[]}]);
   vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
   const onLogin=vi.fn();
   const {container}=render(<PublicLandingV3 onLogin={onLogin}/>);
   const root=container.querySelector('[data-public-landing]')!.shadowRoot!;
   await waitFor(()=>expect(root.querySelector('[data-catalog="essential"] h3')?.textContent).toBe('Essencial teste'));
   expect(root.querySelector('[data-catalog="essential"] .price strong')?.textContent).toBe('427');
   expect(root.querySelector('[data-catalog="essential"] .member-price')?.textContent).toContain('142,33');
   expect(root.querySelector<HTMLElement>('[data-catalog="complete"] .member-price')?.hidden).toBe(true);
   expect(root.querySelector('[data-catalog="complete"] .price strong')?.textContent).toBe('Sob consulta');
   expect(root.querySelector('[data-catalog="essential"] .clean-list')?.textContent).toContain('Cadastro e histórico');
   fireEvent.click(root.querySelector('[data-login]')!);
   expect(onLogin).toHaveBeenCalledOnce();
   fireEvent.click(root.querySelector('[data-contact]')!);
   expect(onLogin).toHaveBeenCalledTimes(2);
   expect(container.querySelector('.hero')).toBeNull();
 });
 it('shows the per-seat equivalent for all configured plans, without changing totals',async()=>{
   vi.mocked(loadPublicPlans).mockResolvedValue([
     {code:'essential',name:'Essencial',description:'',monthly_price:427,max_users:3,features:[],limits:[]},
     {code:'complete',name:'Completo',description:'',monthly_price:587,max_users:4,features:[],limits:[]},
     {code:'pro',name:'Pro',description:'',monthly_price:747,max_users:6,features:[],limits:[]}
   ]);
   const {container}=render(<PublicLandingV3 onLogin={()=>{}}/>);
   const root=container.querySelector('[data-public-landing]')!.shadowRoot!;
   await waitFor(()=>expect(root.querySelector('[data-catalog="pro"] .member-price')?.textContent).toContain('124,50'));
   expect(root.querySelector('[data-catalog="complete"] .member-price')?.textContent).toContain('146,75');
   expect(root.querySelector('[data-catalog="pro"] .price strong')?.textContent).toBe('747');
 });
 it('does not divide by unavailable or invalid seat limits',async()=>{
   vi.mocked(loadPublicPlans).mockResolvedValue([{code:'essential',name:'Essencial',description:'',monthly_price:427,max_users:0,features:[],limits:[]}]);
   const {container}=render(<PublicLandingV3 onLogin={()=>{}}/>);
   const root=container.querySelector('[data-public-landing]')!.shadowRoot!;
   await waitFor(()=>expect(root.querySelector('[data-catalog="essential"] .price strong')?.textContent).toBe('427'));
   expect(root.querySelector<HTMLElement>('[data-catalog="essential"] .member-price')?.hidden).toBe(true);
 });
 it('advances the active illustration with scroll and reverses when scrolling back',async()=>{
   vi.mocked(loadPublicPlans).mockResolvedValue([]);
   const {container}=render(<PublicLandingV3 onLogin={()=>{}}/>);
   const root=container.querySelector('[data-public-landing]')!.shadowRoot!;
   const steps=Array.from(root.querySelectorAll<HTMLElement>('.journey-step'));
   const stage=root.querySelector<HTMLElement>('.journey-stage')!;
   let offset=0;
   const box=(top:number,height:number)=>({top,bottom:top+height,height,left:0,right:500,width:500,x:0,y:top,toJSON:()=>({})} as DOMRect);
   vi.spyOn(stage,'getBoundingClientRect').mockImplementation(()=>box(92,500));
   steps.forEach((step,i)=>vi.spyOn(step,'getBoundingClientRect').mockImplementation(()=>box(130+i*300-offset,280)));
   for(const index of [0,1,2,3,2,0]){
     offset=index*300;
     fireEvent.scroll(window);
     await waitFor(()=>expect(root.querySelector('.scene-counter')?.textContent).toBe(`0${index+1} / 04`));
     expect(root.querySelector('.scene.is-active')?.getAttribute('data-scene-view')).toBe(String(index));
     expect(root.querySelectorAll('.journey-step.active').length).toBe(1);
   }
 });
 it('switches workflow tabs and supports keyboard navigation',()=>{
   vi.mocked(loadPublicPlans).mockResolvedValue([]);
   const {container}=render(<PublicLandingV3 onLogin={()=>{}}/>);
   const root=container.querySelector('[data-public-landing]')!.shadowRoot!;
   fireEvent.click(root.querySelector('#motion')!);
   fireEvent.click(root.querySelector('[data-workflow-tab="1"]')!);
   expect(root.querySelector('#workflow-title')?.textContent).toBe('Projeto Residencial');
   expect(root.querySelector('[data-workflow-tab="1"]')?.getAttribute('aria-selected')).toBe('true');
   expect(root.querySelectorAll('.workflow-row.is-revealed')).toHaveLength(3);
   fireEvent.keyDown(root.querySelector('[data-workflow-tab="1"]')!,{key:'ArrowRight'});
   expect(root.querySelector('#workflow-title')?.textContent).toBe('Visita ao showroom');
   expect(root.querySelector('#workflow-panel')?.getAttribute('aria-labelledby')).toBe('workflow-tab-2');
 });
 it('pauses the conversation and shows the next illustrative draft without any send action',()=>{
   vi.mocked(loadPublicPlans).mockResolvedValue([]);
   const {container}=render(<PublicLandingV3 onLogin={()=>{}}/>);
   const root=container.querySelector('[data-public-landing]')!.shadowRoot!;
   fireEvent.click(root.querySelector('#assistant-pause')!);
   expect(root.querySelector('#assistant-pause')?.getAttribute('aria-pressed')).toBe('true');
   fireEvent.click(root.querySelector('#assistant-next')!);
   expect(root.querySelector('#assistant-question')?.textContent).toContain('follow-up');
   expect(root.querySelector('#assistant-response')?.textContent).toContain('proposta da cozinha');
   expect(root.querySelector('.assistant-answer')?.classList.contains('answer-visible')).toBe(true);
   expect(root.querySelector('.assistant-caption')?.textContent).toContain('mensagens não são enviadas');
 });
 it('does not advertise sample pricing when the catalog fails',async()=>{
   vi.mocked(loadPublicPlans).mockRejectedValue(new Error('indisponível'));
   const {container}=render(<PublicLandingV3 onLogin={()=>{}}/>);
   const root=container.querySelector('[data-public-landing]')!.shadowRoot!;
   await waitFor(()=>expect(root.querySelector('[data-catalog="pro"] .price strong')?.textContent).toBe('Sob consulta'));
   expect(root.querySelector('[data-catalog="pro"] .clean-list')?.children.length).toBe(0);
   expect(root.querySelector<HTMLElement>('[data-catalog="pro"] .member-price')?.hidden).toBe(true);
 });
});
