// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import VerticeLogin from './VerticeLogin';
const mocks = vi.hoisted(() => ({
  signIn: vi.fn(), reset: vi.fn(), audit: vi.fn(), demo: vi.fn()
}));
vi.mock('../hooks/useCRM', () => ({ useCRM: () => ({ startDemo: mocks.demo, loading: false }) }));
vi.mock('../services/supabase', () => ({ supabase: { auth: { signInWithPassword: mocks.signIn, resetPasswordForEmail: mocks.reset } }, demoAllowed: true }));
vi.mock('../services/platformAdmin', () => ({ recordSecurityEvent: mocks.audit }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
describe('Vértice login', () => {
  it('preserves password authentication, security audit and returning to the landing', async () => {
    mocks.signIn.mockResolvedValue({ error: null });
    mocks.audit.mockResolvedValue(undefined);
    const back=vi.fn();
    render(<VerticeLogin onBack={back}/>);
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'teste@example.com' } });
    const password=screen.getByLabelText('Senha');
    fireEvent.change(password, { target: { value: 'test-password' } });
    fireEvent.click(screen.getByRole('button',{name:'Mostrar senha'}));
    expect(password.getAttribute('type')).toBe('text');
    fireEvent.click(screen.getByRole('button',{name:'Ocultar senha'}));
    expect(password.getAttribute('type')).toBe('password');
    fireEvent.click(screen.getByRole('button',{name:'Entrar na minha conta'}));
    await waitFor(()=>expect(mocks.signIn).toHaveBeenCalledWith({email:'teste@example.com',password:'test-password'}));
    expect(mocks.audit).toHaveBeenCalledWith('auth.login_succeeded',null,'info',{admin_route:false});
    fireEvent.click(screen.getByRole('button',{name:'Voltar ao site'}));
    expect(back).toHaveBeenCalledOnce();
  });
  it('does not expose the development demo on the administrative login and preserves recovery',async()=>{
    mocks.reset.mockResolvedValue({error:null});
    render(<VerticeLogin admin onBack={()=>{}}/>);
    expect(screen.queryByText('Explorar demonstração')).toBeNull();
    expect(screen.getByRole('link',{name:'Voltar ao site'}).getAttribute('href')).toBe('/');
    fireEvent.change(screen.getByLabelText('E-mail'),{target:{value:'admin@example.com'}});
    fireEvent.click(screen.getByRole('button',{name:'Esqueci minha senha'}));
    await waitFor(()=>expect(mocks.reset).toHaveBeenCalledWith('admin@example.com',{redirectTo:window.location.origin}));
  });
});
