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
 it('does not advertise sample pricing when the catalog fails',async()=>{
   vi.mocked(loadPublicPlans).mockRejectedValue(new Error('indisponível'));
   const {container}=render(<PublicLandingV3 onLogin={()=>{}}/>);
   const root=container.querySelector('[data-public-landing]')!.shadowRoot!;
   await waitFor(()=>expect(root.querySelector('[data-catalog="pro"] .price strong')?.textContent).toBe('Sob consulta'));
   expect(root.querySelector('[data-catalog="pro"] .clean-list')?.children.length).toBe(0);
   expect(root.querySelector<HTMLElement>('[data-catalog="pro"] .member-price')?.hidden).toBe(true);
 });
});
