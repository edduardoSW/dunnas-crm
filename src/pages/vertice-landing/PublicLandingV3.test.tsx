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
   expect(root.querySelector('[data-catalog="complete"] .price strong')?.textContent).toBe('Sob consulta');
   expect(root.querySelector('[data-catalog="essential"] .clean-list')?.textContent).toContain('Cadastro e histórico');
   fireEvent.click(root.querySelector('[data-login]')!);
   expect(onLogin).toHaveBeenCalledOnce();
   fireEvent.click(root.querySelector('[data-contact]')!);
   expect(onLogin).toHaveBeenCalledTimes(2);
   expect(container.querySelector('.hero')).toBeNull();
 });
 it('does not advertise sample pricing when the catalog fails',async()=>{
   vi.mocked(loadPublicPlans).mockRejectedValue(new Error('indisponível'));
   const {container}=render(<PublicLandingV3 onLogin={()=>{}}/>);
   const root=container.querySelector('[data-public-landing]')!.shadowRoot!;
   await waitFor(()=>expect(root.querySelector('[data-catalog="pro"] .price strong')?.textContent).toBe('Sob consulta'));
   expect(root.querySelector('[data-catalog="pro"] .clean-list')?.children.length).toBe(0);
 });
});
