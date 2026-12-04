import type { Database, Profile, RecordRow } from '../types';
import { tables, stages, sources, losses } from '../lib/entities';
import { today } from '../lib/utils';
export const DEMO_DATA_VERSION = 3;
export const demoProfile = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Maria Julia',
  role: 'admin' as const,
  active: true,
};
export const demoProfiles = [
  demoProfile,
  { id: '00000000-0000-4000-8000-000000000002', name: 'Maria Eduarda', role: 'admin' as const, active: true },
  { id: '00000000-0000-4000-8000-000000000003', name: 'Marcos', role: 'attendant' as const, active: true },
];
export const DEMO_PROFILE_KEY = 'dunnas-demo-profile';
export function selectedDemoProfile(profiles: Profile[] = demoProfiles) {
  let id = '';
  try { id = localStorage.getItem(DEMO_PROFILE_KEY) || ''; } catch { /* storage unavailable */ }
  return profiles.find((profile) => profile.id === id) || profiles.find((profile) => profile.id === demoProfile.id) || demoProfile;
}
const ago = (days: number) => {
  const d = new Date(`${today()}T12:00:00-03:00`);
  d.setDate(d.getDate() - days);
  return d.toISOString();
};
export function demoSeed(): Database {
  const db = Object.fromEntries(tables.map((t) => [t, []])) as Database;
  const make = (row: Partial<RecordRow>, days = 0): RecordRow => ({
    id: crypto.randomUUID(),
    created_at: ago(days),
    ...row,
  });
  const project = db.projects[0];
  const room = db.project_rooms[0];
  const quote = db.quotes[0];
  const firstCustomer = db.customers[0];
  db.catalog_items = [
    make({ name: 'MDF Carvalho Natural 18 mm', category: 'MDF', price: 289.9, supplier: 'Fornecedor demonstrativo', status: 'Disponível' }),
    make({ name: 'Dobradiça com amortecimento', category: 'Ferragem', price: 18.5, supplier: 'Fornecedor demonstrativo', status: 'Disponível' }),
    make({ name: 'Puxador cava champagne', category: 'Puxador', price: 42, supplier: 'Fornecedor demonstrativo', status: 'Sob encomenda' }),
    make({ name: 'Fita de borda Carvalho', category: 'Acabamento', price: 8.9, supplier: 'Fornecedor demonstrativo', status: 'Disponível' }),
  ];
  db.price_packages = [make({ name: 'Cozinha Essencial', category: 'Ambiente', max_area: 18, price: 24900, active: true }), make({ name: 'Suíte Completa', category: 'Ambiente', max_area: 22, price: 31900, active: true })];
  db.room_materials = [make({ room_id: room?.id, catalog_item_id: db.catalog_items[0].id, name: 'Portas e caixas', quantity: 14, notes: 'Item demonstrativo' }), make({ room_id: room?.id, catalog_item_id: db.catalog_items[1].id, name: 'Portas superiores', quantity: 12 })];
  db.contracts = quote && project ? [make({ name: 'CT-2026-001', customer_id: quote.customer_id, project_id: project.id, quote_id: quote.id, total: quote.total, signed_at: today() })] : [];
  db.installments = db.contracts.length ? [make({ name: 'Entrada', contract_id: db.contracts[0].id, amount: Number(db.contracts[0].total) * 0.3, due_date: today(), kind: 'Entrada' }), make({ name: 'Parcela 01', contract_id: db.contracts[0].id, amount: Number(db.contracts[0].total) * 0.35, due_date: ago(-30).slice(0, 10), kind: 'Parcela' }), make({ name: 'Parcela 02', contract_id: db.contracts[0].id, amount: Number(db.contracts[0].total) * 0.35, due_date: ago(-60).slice(0, 10), kind: 'Parcela' })] : [];
  db.receipts = db.installments.length ? [make({ name: 'REC-001', installment_id: db.installments[0].id, amount: db.installments[0].amount, paid_at: today(), method: 'Pix' })] : [];
  db.installations = project ? [make({ name: 'Montagem · ' + project.name, customer_id: project.customer_id, project_id: project.id, responsible_id: demoProfile.id, status: 'Em andamento', installation_date: ago(-12).slice(0, 10), occurrences: 'Ajustar alinhamento de uma porta', pending_items: 'Conferir puxadores', customer_approved: false })] : [];
  db.installation_members = db.installations.length ? [make({ installation_id: db.installations[0].id, responsible_id: demoProfile.id, name: 'Montador principal' })] : [];
  db.installation_checks = db.installations.length ? [make({ installation_id: db.installations[0].id, name: 'Conferir nivelamento', responsible_id: demoProfile.id, completed: true, completed_at: today() }), make({ installation_id: db.installations[0].id, name: 'Registrar aceite do cliente', responsible_id: demoProfile.id, completed: false })] : [];
  db.warranties = project ? [make({ name: 'Garantia · ' + project.name, customer_id: project.customer_id, project_id: project.id, starts_at: today(), years: 5, expires_at: ago(-1825).slice(0, 10), start_basis: 'Data de instalação', terms: 'Cobertura demonstrativa para ferragens e montagem.' })] : [];
  db.service_tickets = project ? [make({ name: 'Ajuste de porta', customer_id: project.customer_id, project_id: project.id, room_id: room?.id, warranty_id: db.warranties[0]?.id, description: 'Cliente solicitou ajuste fino após a montagem.', priority: 'Normal', responsible_id: demoProfile.id, status: 'Em atendimento', resolution: '' })] : [];
  db.partners = [make({ name: 'Arq. Beatriz Lima', company: 'Ateliê BL', phone: '5581999887766', commission_percent: 5 }), make({ name: 'Studio Norte', company: 'Studio Norte Arquitetura', phone: '5581999776655', commission_percent: 4 })];
  db.partner_referrals = project ? [make({ name: 'Indicação · ' + project.name, partner_id: db.partners[0].id, customer_id: project.customer_id, project_id: project.id, deal_id: db.deals[0]?.id })] : [];
  db.commissions = db.contracts.length ? [make({ name: 'Comissão CT-2026-001', partner_id: db.partners[0].id, contract_id: db.contracts[0].id, percent: 5, amount: Number(db.contracts[0].total) * 0.05, paid_amount: 0 })] : [];
  db.availability_rules = [make({ name: 'Atendimento comercial · segunda a sexta', responsible_id: demoProfile.id, weekday: '1-5', start_time: '08:00', end_time: '18:00', duration_minutes: 60, buffer_minutes: 15, active: true })];
  db.schedule_blocks = [make({ name: 'Reunião interna da equipe', responsible_id: demoProfile.id, start_at: `${today()}T13:00`, end_at: `${today()}T14:00` })];
  db.briefings = project ? [make({ name: 'Briefing inicial · ' + project.name, customer_id: project.customer_id, project_id: project.id, content: 'Cliente busca soluções de armazenamento, acabamento amadeirado e entrega coordenada com a obra. Revisar medidas em visita técnica.' })] : [];
  db.business_profile = [make({ name: 'Dunnas Planejados · Demonstração', tax_id: '00.000.000/0000-00', address: 'Endereço comercial demonstrativo', phone: '5581999000000', email: 'comercial@demo.dunnas.local', warranty_terms: 'Condições demonstrativas. Substituir pelos termos oficiais.', default_warranty_years: 5, ai_daily_limit: 50 })];
  db.ai_usage = [make({ user_id: demoProfile.id, day: today(), count: 4 })];
  db.ai_generations = [make({ name: 'Briefing demonstrativo', user_id: demoProfile.id, customer_id: firstCustomer?.id, content: 'Rascunho gerado para demonstração. Requer revisão humana.', model: 'gemini-3.5-flash-lite', request_status: 'success', input_tokens: 320, output_tokens: 180 })];
  const mariaEduarda = make(demoProfiles[1]);
  const marcos = make(demoProfiles[2]);
  db.profiles = [make(demoProfile), mariaEduarda, marcos];
  db.pipeline_stages = stages.map((name, i) =>
    make({ name, position: i, kind: i === 7 ? 'won' : i === 8 ? 'lost' : 'open' }),
  );
  db.lead_sources = sources.map((name) => make({ name }));
  db.loss_reasons = losses.map((name) => make({ name }));
  db.campaigns = [
    make({
      name: 'Ambientes para viver',
      channel: 'Instagram',
      investment: 2400,
      start_date: ago(90).slice(0, 10),
      end_date: today(),
      utm_source: 'instagram',
      utm_medium: 'paid_social',
      utm_campaign: 'ambientes_para_viver',
    }),
    make({
      name: 'Seu novo lar',
      channel: 'Google Ads',
      investment: 1800,
      start_date: ago(90).slice(0, 10),
      end_date: today(),
      utm_source: 'google',
      utm_medium: 'cpc',
      utm_campaign: 'seu_novo_lar',
    }),
  ];
  const names = ['Beatriz Almeida', 'Rafael e Mariana Lopes', 'Fernanda Oliveira', 'Gustavo Nascimento', 'Camila e Pedro Souza', 'Luciana Ribeiro', 'Bruno Carvalho', 'Helena Santos', 'João Mendes', 'Patrícia Lima', 'Eduardo Costa', 'Isabela Rocha'];
  names.forEach((name, i) => {
    const customer = make(
      {
        name,
        phone: `552799990${String(i).padStart(4, '0')}`,
        email: `cliente${i + 1}@example.com`,
        city: ['Vila Velha', 'Vitória', 'Cariacica', 'Serra'][i % 4],
        neighborhood: ['Praia da Costa', 'Jardim da Penha', 'Jardim América', 'Manguinhos'][i % 4],
        address: `${['Rua João da Cruz', 'Avenida Nossa Senhora da Penha', 'Rua Expedicionário', 'Avenida Central'][i % 4]}, ${120 + i}`,
        source: sources[i % 5],
        campaign_id: i % 2 === 0 ? db.campaigns[i % 2].id : null,
        responsible_id: [demoProfile.id, mariaEduarda.id, marcos.id][i % 3],
        interests: i % 2 ? 'Cozinha, Área gourmet' : 'Quarto, Closet',
        investment_min: 18000,
        investment_max: 60000,
        first_contact: ago(i * 8 + 3).slice(0, 10),
        notes: 'Registro fictício para explorar os recursos do CRM.',
      },
      i * 8 + 3,
    );
    db.customers.push(customer);
    db.leads.push(
      make(
        {
          name: `Interesse de ${name}`,
          customer_id: customer.id,
          source: customer.source,
          campaign_id: customer.campaign_id,
        },
        i * 8 + 3,
      ),
    );
    const project = make(
      {
        name:
          ['Apartamento Jardim', 'Casa Boa Vista', 'Residência Aurora', 'Studio Essencial'][i % 4] +
          ` · ${name.split(' ')[0]}`,
        customer_id: customer.id,
        status: ['Em elaboração', 'Aguardando planta', 'Aguardando aprovação', 'Aprovado'][i % 4],
        area: 65 + i * 9,
        estimated_value: 22000 + i * 3500,
        responsible_id: [demoProfile.id, mariaEduarda.id, marcos.id][i % 3],
        due_date: ago(-7 - i).slice(0, 10),
        start_date: ago(i * 6 + 2).slice(0, 10),
      },
      i * 6 + 2,
    );
    db.projects.push(project);
    const room = make({
      project_id: project.id,
      name: i % 2 ? 'Cozinha integrada' : 'Suíte principal',
      category: i % 2 ? 'Cozinha' : 'Quarto',
      area: 16 + i,
      length: 4,
      width: 4,
      height: 2.7,
      unit: 'm',
      materials: 'MDF amadeirado',
      color: 'Carvalho natural',
      finish: 'Fosco',
      estimated_value: project.estimated_value,
      approved_value: i > 8 ? project.estimated_value : 0,
    });
    db.project_rooms.push(room);
    db.room_measurements.push(
      make({
        name: 'Parede principal',
        project_id: project.id,
        room_id: room.id,
        length: 3.2,
        unit: 'm',
        confirmation: 'Preliminar',
        type: 'Parede',
        measured_at: today(),
        responsible_id: [demoProfile.id, mariaEduarda.id, marcos.id][i % 3],
      }),
    );
    const si = [0, 1, 3, 4, 4, 5, 6, 6, 7, 7, 7, 8][i];
    db.deals.push(
      make(
        {
          name: project.name,
          customer_id: customer.id,
          project_id: project.id,
          stage_id: db.pipeline_stages[si].id,
          value: project.estimated_value,
          responsible_id: [demoProfile.id, mariaEduarda.id, marcos.id][i % 3],
          interests: customer.interests,
          last_contact: ago(i % 6).slice(0, 10),
          next_activity: 'Apresentar proposta de ambientes',
          next_activity_at: ago((i % 3) - 1).slice(0, 10),
          closed_at: si >= 7 ? ago(i * 2).slice(0, 10) : null,
          loss_reason: si === 8 ? 'Prazo de entrega' : null,
          updated_at: ago(i * 2),
        },
        i * 8 + 3,
      ),
    );
    if (i > 2)
      db.quotes.push(
        make(
          {
            name: `ORC-2026-${String(i + 1).padStart(3, '0')}`,
            customer_id: customer.id,
            project_id: project.id,
            total: project.estimated_value,
            status: si === 7 ? 'Aprovado' : si === 8 ? 'Recusado' : 'Aguardando resposta',
            loss_reason: si === 8 ? 'Prazo de entrega' : null,
            sent_at: ago(i).slice(0, 10),
            valid_until: ago(-i).slice(0, 10),
            payment_terms: 'Condições a confirmar com a equipe',
          },
          i * 4,
        ),
      );
    if (i < 5)
      db.follow_ups.push(
        make({
          name: [
            'Solicitar planta do imóvel',
            'Retomar orçamento enviado',
            'Confirmar visita técnica',
            'Revisar briefing da cozinha',
            'Apresentar opções de acabamento',
          ][i],
          customer_id: customer.id,
          project_id: project.id,
          priority: i < 2 ? 'Alta' : 'Normal',
          due_date: ago(i < 2 ? 1 : -i + 2).slice(0, 10),
          status: 'Pendente',
          responsible_id: [demoProfile.id, mariaEduarda.id, marcos.id][i % 3],
        }),
      );
    if (i < 3)
      db.appointments.push(
        make({
          name: ['Apresentação do projeto', 'Visita ao showroom', 'Visita técnica'][i],
          type: ['Apresentação de projeto', 'Visita ao showroom', 'Visita técnica'][i],
          customer_id: customer.id,
          project_id: project.id,
          start_at: `${today()}T${String(10 + i * 2).padStart(2, '0')}:00:00-03:00`,
          end_at: `${today()}T${String(11 + i * 2).padStart(2, '0')}:00:00-03:00`,
          status: 'Agendado',
          responsible_id: demoProfile.id,
          address: 'Showroom Dunnas',
        }),
      );
  });
  const projectData = db.projects[0];
  const roomData = db.project_rooms[0];
  const quoteData = db.quotes[0];
  db.contracts = quoteData && projectData ? [make({ name: 'CT-DEMO-001', customer_id: quoteData.customer_id, project_id: projectData.id, quote_id: quoteData.id, total: quoteData.total, signed_at: today() })] : [];
  db.installments = db.contracts.length ? [make({ name: 'Entrada demonstrativa', contract_id: db.contracts[0].id, amount: Number(db.contracts[0].total) * 0.3, due_date: today(), kind: 'Entrada' }), make({ name: 'Parcela demonstrativa', contract_id: db.contracts[0].id, amount: Number(db.contracts[0].total) * 0.7, due_date: ago(-30).slice(0, 10), kind: 'Parcela' })] : [];
  db.receipts = db.installments.length ? [make({ name: 'REC-DEMO-001', installment_id: db.installments[0].id, amount: db.installments[0].amount, paid_at: today(), method: 'Pix' })] : [];
  db.installations = projectData ? [make({ name: 'Montagem demonstrativa', customer_id: projectData.customer_id, project_id: projectData.id, responsible_id: demoProfile.id, status: 'Em andamento', installation_date: today(), pending_items: 'Conferir puxadores', customer_approved: false })] : [];
  db.installation_members = db.installations.length ? [make({ installation_id: db.installations[0].id, responsible_id: demoProfile.id, name: 'Montador principal' })] : [];
  db.installation_checks = db.installations.length ? [make({ installation_id: db.installations[0].id, name: 'Conferir nivelamento', responsible_id: demoProfile.id, completed: true, completed_at: today() }), make({ installation_id: db.installations[0].id, name: 'Registrar aceite', responsible_id: demoProfile.id, completed: false })] : [];
  db.warranties = projectData ? [make({ name: 'Garantia demonstrativa', customer_id: projectData.customer_id, project_id: projectData.id, starts_at: today(), years: 5, expires_at: ago(-1825).slice(0, 10), start_basis: 'Data de instalação', terms: 'Cobertura demonstrativa.' })] : [];
  db.service_tickets = projectData ? [make({ name: 'Ajuste de porta', customer_id: projectData.customer_id, project_id: projectData.id, room_id: roomData?.id, warranty_id: db.warranties[0]?.id, description: 'Solicitação demonstrativa de assistência.', priority: 'Normal', responsible_id: demoProfile.id, status: 'Em atendimento' })] : [];
  db.partners = [make({ name: 'Arq. Beatriz Lima', company: 'Atelie BL', phone: '5581999887766', commission_percent: 5 }), make({ name: 'Studio Norte', company: 'Studio Norte Arquitetura', phone: '5581999776655', commission_percent: 4 })];
  db.partner_referrals = projectData ? [make({ name: 'Indicacao demonstrativa', partner_id: db.partners[0].id, customer_id: projectData.customer_id, project_id: projectData.id, deal_id: db.deals[0]?.id })] : [];
  db.commissions = db.contracts.length ? [make({ name: 'Comissao demonstrativa', partner_id: db.partners[0].id, contract_id: db.contracts[0].id, percent: 5, amount: Number(db.contracts[0].total) * 0.05, paid_amount: 0 })] : [];
  db.availability_rules = [make({ name: 'Atendimento comercial', responsible_id: demoProfile.id, weekday: '1-5', start_time: '08:00', end_time: '18:00', duration_minutes: 60, buffer_minutes: 15, active: true })];
  db.schedule_blocks = [make({ name: 'Reuniao interna', responsible_id: demoProfile.id, start_at: `${today()}T13:00`, end_at: `${today()}T14:00` })];
  db.briefings = projectData ? [make({ name: 'Briefing inicial', customer_id: projectData.customer_id, project_id: projectData.id, content: 'Briefing demonstrativo. Confirmar medidas e materiais na visita técnica.' })] : [];
  db.ai_usage = [make({ user_id: demoProfile.id, day: today(), count: 4 })];
  db.ai_generations = [make({ name: 'Briefing demonstrativo', user_id: demoProfile.id, customer_id: firstCustomer?.id, content: 'Rascunho gerado para demonstração. Requer revisão humana.', model: 'gemini-2.5-flash', request_status: 'success', input_tokens: 320, output_tokens: 180 })];
  db.message_templates = [
    make({
      name: 'Primeiro contato',
      content:
        'Olá, {nome}! Sou da Dunnas Planejados. Obrigada pelo interesse! Quais ambientes você gostaria de transformar?',
    }),
    make({
      name: 'Solicitar planta',
      content:
        'Olá, {nome}! Para avançarmos com o seu projeto, você pode compartilhar a planta ou as medidas preliminares dos ambientes? As medidas serão confirmadas em visita técnica.',
    }),
    make({
      name: 'Acompanhar orçamento',
      content:
        'Olá, {nome}! Gostaria de saber se conseguiu avaliar a proposta. Estou à disposição para conversar sobre os detalhes do seu projeto.',
    }),
  ];
  const conversationScenarios = [
    ['Primeiro contato', 'Olá! Vi o trabalho da Dunnas e gostaria de conhecer as opções para minha cozinha.', 'pending'],
    ['Solicitação de orçamento', 'Podem preparar um orçamento para cozinha e lavanderia?', 'pending'],
    ['Cliente com planta pronta', 'Já tenho a planta do apartamento. Posso enviar para vocês?', 'open'],
    ['Aguardando projeto arquitetônico', 'O arquiteto ainda não liberou a planta final. Aviso assim que receber.', 'pending'],
    ['Aguardando conclusão da obra', 'A obra está na fase de revestimentos. Podemos alinhar a medição depois?', 'open'],
    ['Solicitação de visita técnica', 'Gostaria de agendar uma visita técnica para confirmar as medidas.', 'pending'],
    ['Agendamento de medição', 'A medição ficou confirmada para quinta-feira à tarde?', 'open'],
    ['Materiais e acabamentos', 'Qual acabamento amadeirado vocês recomendam para uma cozinha clara?', 'pending'],
    ['Condição de pagamento', 'Existe possibilidade de dividir a entrada em duas etapas?', 'open'],
    ['Acompanhamento de orçamento', 'Conseguiram verificar se a proposta enviada ainda está válida?', 'pending'],
    ['Cliente sem retorno', 'Vou organizar as informações e retorno com uma decisão na próxima semana.', 'pending'],
    ['Contrato fechado', 'Perfeito, vamos seguir com a contratação. Qual é o próximo passo?', 'closed'],
  ] as const;
  db.conversations = conversationScenarios.map(([label, message, status], i) => make({ customer_id: db.customers[i]?.id, channel: 'WhatsApp', external_id: `demo-wa-${String(i + 1).padStart(3, '0')}`, status, assigned_to: [demoProfile.id, mariaEduarda.id, marcos.id][i % 3], label, last_message_at: new Date(Date.now() - i * 3600000).toISOString(), last_message_preview: message }));
  db.messages = db.conversations.flatMap((conversation, i) => [
    make({ conversation_id: conversation.id, direction: 'inbound', body: conversation.last_message_preview, sent_at: new Date(Date.now() - (i + 2) * 3600000).toISOString() }),
    make({ conversation_id: conversation.id, direction: 'outbound', body: i === 11 ? 'Que alegria! Vamos revisar o contrato e combinar a próxima etapa.' : 'Obrigada pela mensagem. Vou revisar seu contexto e retorno com os próximos passos.', author_id: conversation.assigned_to, sent_at: new Date(Date.now() - (i + 1) * 3600000).toISOString() }),
  ]);
  db.settings = [
    make({ name: 'follow_up_days', value: '5' }),
    make({ name: 'quote_expiry_days', value: '3' }),
    make({ name: 'stalled_deal_days', value: '7' }),
  ];
  return db;
}
export function loadDemo(): Database {
  try {
    const saved = localStorage.getItem('dunnas-demo-v2');
    const version = Number(localStorage.getItem('dunnas-demo-version') || 0);
    if (saved && version >= DEMO_DATA_VERSION) return { ...Object.fromEntries(tables.map((t) => [t, []])), ...JSON.parse(saved) };
    if (saved) {
      const previous = JSON.parse(saved) as Database;
      const fresh = demoSeed();
      const legacyCustomerIds = new Set((previous.customers || []).filter((row) => /^cliente\d+@example\.com$/.test(String(row.email || ''))).map((row) => row.id));
      for (const table of tables) {
        const existing = fresh[table] || [];
        const preserved = (previous[table] || []).filter((row) => {
          if (table === 'profiles') return !['Marina Costa', 'Rafael Almeida'].includes(String(row.name));
          if (/^cliente\d+@example\.com$/.test(String(row.email || ''))) return false;
          return !['customer_id', 'lead_id'].some((key) => legacyCustomerIds.has(String(row[key] || '')));
        }).filter((row) => !existing.some((current) => current.name && row.name && current.name === row.name));
        fresh[table] = [...existing, ...preserved];
      }
      localStorage.setItem('dunnas-demo-version', String(DEMO_DATA_VERSION));
      return fresh;
    }
  } catch {
    /* recover invalid demo only */
  }
  const fresh = demoSeed();
  try { localStorage.setItem('dunnas-demo-version', String(DEMO_DATA_VERSION)); } catch { /* storage unavailable */ }
  return fresh;
}
