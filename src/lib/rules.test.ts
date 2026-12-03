import { describe, it, expect } from 'vitest';
import {
  normalizePhone,
  whatsappLink,
  validateRecord,
  metrics,
  csv,
  validateUpload,
} from './rules';
import { entities } from './entities';
import type { Database, RecordRow } from '../types';
const row = (id: string, data: Record<string, unknown> = {}): RecordRow => ({
  id,
  created_at: '2026-11-01T12:00:00Z',
  ...data,
});
const db = (): Database => ({
  ...Object.fromEntries(Object.keys(entities).map((t) => [t, []])),
  customers: [row('c1', { name: 'Ana', phone: '5581999999999', email: 'ana@example.com' })],
  pipeline_stages: [
    row('open', { kind: 'open' }),
    row('won', { kind: 'won' }),
    row('lost', { kind: 'lost' }),
  ],
});
describe('cadastro e integridade comercial', () => {
  it('normaliza telefone brasileiro antes de detectar duplicidade', () => {
    expect(normalizePhone('(81) 99999-9999')).toBe('5581999999999');
    expect(() =>
      validateRecord('customers', { name: 'Duplicada', phone: '(81) 99999-9999' }, db()),
    ).toThrow('Já existe');
  });
  it('permite editar o mesmo cadastro e rejeita e-mail duplicado sem diferença de caixa', () => {
    expect(() =>
      validateRecord('customers', { id: 'c1', name: 'Ana', phone: '5581999999999' }, db()),
    ).not.toThrow();
    expect(() =>
      validateRecord(
        'customers',
        { name: 'Outra', phone: '5581988888888', email: 'ANA@example.com' },
        db(),
      ),
    ).toThrow('Já existe');
  });
  it('exige motivo de perda no funil e recusa do orçamento', () => {
    expect(() =>
      validateRecord('deals', { name: 'Projeto', customer_id: 'c1', stage_id: 'lost' }, db()),
    ).toThrow('motivo');
    expect(() =>
      validateRecord('quotes', { name: 'ORC', customer_id: 'c1', status: 'Recusado' }, db()),
    ).toThrow('motivo');
  });
  it('não aceita valores monetários negativos nem não finitos', () => {
    for (const value of [-1, Infinity, NaN])
      expect(() =>
        validateRecord(
          'deals',
          { name: 'Projeto', customer_id: 'c1', stage_id: 'open', value },
          db(),
        ),
      ).toThrow('positivo');
  });
  it('impede vincular um projeto a outro cliente', () => {
    const data = db();
    data.projects = [row('p1', { customer_id: 'c1' })];
    expect(() =>
      validateRecord('quotes', { name: 'ORC', customer_id: 'c2', project_id: 'p1' }, data),
    ).toThrow('pertencer');
  });
});
describe('agenda', () => {
  const meeting = {
    name: 'Visita',
    customer_id: 'c1',
    responsible_id: 'u1',
    start_at: '2026-12-01T10:00:00-03:00',
    end_at: '2026-12-01T11:00:00-03:00',
    status: 'Agendado',
  };
  it('rejeita intervalo invertido', () =>
    expect(() =>
      validateRecord('appointments', { ...meeting, end_at: meeting.start_at }, db()),
    ).toThrow('posterior'));
  it('impede sobreposição, mas permite horários contíguos', () => {
    const data = db();
    data.appointments = [row('a1', meeting)];
    expect(() =>
      validateRecord('appointments', { ...meeting, start_at: '2026-12-01T10:30:00-03:00' }, data),
    ).toThrow('compromisso');
    expect(() =>
      validateRecord(
        'appointments',
        { ...meeting, start_at: '2026-12-01T11:00:00-03:00', end_at: '2026-12-01T12:00:00-03:00' },
        data,
      ),
    ).not.toThrow();
  });
  it('não conflita com compromisso cancelado ou outro responsável', () => {
    const data = db();
    data.appointments = [row('a1', { ...meeting, status: 'Cancelado' })];
    expect(() => validateRecord('appointments', meeting, data)).not.toThrow();
    data.appointments = [row('a1', { ...meeting, responsible_id: 'u2' })];
    expect(() => validateRecord('appointments', meeting, data)).not.toThrow();
  });
});
describe('relatórios, arquivos e mensagens', () => {
  it('calcula receita pelo fechamento e conversão pelas negociações encerradas', () => {
    const data = db();
    data.deals = [
      row('d1', { customer_id: 'c1', stage_id: 'won', value: 20000, closed_at: '2026-12-01' }),
      row('d2', { customer_id: 'c1', stage_id: 'lost', value: 30000, closed_at: '2026-12-01' }),
      row('d3', { customer_id: 'c1', stage_id: 'open', value: 15000 }),
    ];
    const m = metrics(data, {
      from: '2026-12-01',
      to: '2026-12-31',
      source: '',
      campaign: '',
      responsible: '',
      status: '',
      room: '',
    });
    expect(m.revenue).toBe(20000);
    expect(m.conversion).toBe(50);
    expect(m.pipeline).toBe(15000);
    expect(m.ticket).toBe(20000);
  });
  it('não inventa taxas sem amostra', () => {
    const m = metrics(db(), {
      from: '',
      to: '2026-12-31',
      source: '',
      campaign: '',
      responsible: '',
      status: '',
      room: '',
    });
    expect(m.conversion).toBeNull();
    expect(m.ticket).toBeNull();
  });
  it('codifica a mensagem sem enviá-la', () => {
    expect(whatsappLink('(81) 99999-9999', 'Olá & bom dia')).toBe(
      'https://wa.me/5581999999999?text=Ol%C3%A1%20%26%20bom%20dia',
    );
    expect(() => whatsappLink('123', 'x')).toThrow();
  });
  it('neutraliza fórmulas em CSV e preserva aspas', () => {
    const result = csv([{ name: '=HYPERLINK("x")' }]);
    expect(result).toContain("'=HYPERLINK");
    expect(result).toContain('""x""');
  });
  it('rejeita executáveis e arquivos maiores que 20 MB', () => {
    expect(() =>
      validateUpload({ name: 'x.exe', size: 10, type: 'application/octet-stream' }),
    ).toThrow('Formato');
    expect(() =>
      validateUpload({ name: 'x.pdf', size: 21 * 1024 * 1024, type: 'application/pdf' }),
    ).toThrow('20 MB');
    expect(() =>
      validateUpload({ name: 'planta.pdf', size: 100, type: 'application/pdf' }),
    ).not.toThrow();
  });
});
