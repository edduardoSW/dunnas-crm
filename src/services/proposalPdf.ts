import type {Database,RecordRow} from '../types';
import {money,day} from '../lib/utils';
export async function proposalPdf(db:Database,quote:RecordRow){
 const [{jsPDF},{default:autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')]);
 const company=db.business_profile[0];if(!company?.name)throw new Error('Cadastre os dados comerciais da empresa antes de gerar a proposta.');
 const customer=db.customers.find(c=>c.id===quote.customer_id),project=db.projects.find(p=>p.id===quote.project_id);
 const pdf=new jsPDF();let y=20;
 if(company.logo_url){try{const response=await fetch(company.logo_url,{signal:AbortSignal.timeout(8000)});if(!response.ok)throw new Error();const blob=await response.blob();if(!/^image\/(png|jpeg|webp)$/.test(blob.type)||blob.size>2e6)throw new Error();const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(blob);});pdf.addImage(data,'PNG',155,12,35,20);}catch{throw new Error('Não foi possível carregar a logomarca. Verifique o endereço e a permissão de acesso à imagem.');}}
 pdf.setFontSize(20);pdf.text(company.name,16,y);y+=8;pdf.setFontSize(9);for(const text of [company.tax_id,company.address,[company.phone,company.email].filter(Boolean).join(' • ')].filter(Boolean)){const lines=pdf.splitTextToSize(text,130);pdf.text(lines,16,y);y+=lines.length*5;}
 y+=8;pdf.setFontSize(15);pdf.text(`${quote.kind==='Estimativa'?'Estimativa comercial':'Proposta comercial'} — ${quote.name}`,16,y,{maxWidth:180});y+=14;pdf.setFontSize(10);
 for(const line of [`Cliente: ${customer?.name||''}`,`Projeto: ${project?.name||''}`,`Validade: ${day(quote.valid_until)}`,`Versão: ${db.quote_versions.filter(v=>v.quote_id===quote.id).length||1}`]){pdf.text(line,16,y);y+=6;}
 const items=quote.items_snapshot?.length?quote.items_snapshot:db.quote_items.filter(i=>i.quote_id===quote.id);
 autoTable(pdf,{startY:y+4,head:[['Ambiente / item','Quantidade','Unitário','Subtotal']],body:items.map((i:RecordRow)=>[[db.project_rooms.find(r=>r.id===i.room_id)?.name,i.name,i.materials,i.finish].filter(Boolean).join('\n'),i.quantity,money(i.unit_value),money(Number(i.quantity)*Number(i.unit_value))]),styles:{fontSize:9,cellPadding:4},headStyles:{fillColor:[54,76,64]},margin:{left:16,right:16}});
 y=(pdf as unknown as {lastAutoTable:{finalY:number}}).lastAutoTable.finalY+12;
 const block=(text:string)=>{const lines=pdf.splitTextToSize(text,178);for(const line of lines){if(y>274){pdf.addPage();y=20;}pdf.text(line,16,y);y+=6;}y+=4;};
 block(`Desconto: ${money(quote.discount)}    Total: ${money(quote.total)}`);
 for(const [label,value] of [['Pagamento',quote.payment_terms],['Entrega',quote.delivery_terms],['Garantia',quote.warranty_terms],['Observações',quote.notes]])if(value)block(`${label}: ${value}`);
 if(quote.kind==='Estimativa')block('Estimativa sujeita à confirmação técnica das medidas, materiais e escopo.');
 block('Aceite do cliente: ____________________________________');block('Data: ____ / ____ / ________');
 for(let page=1;page<=pdf.getNumberOfPages();page++){pdf.setPage(page);pdf.setFontSize(8);pdf.text(`${company.name} · ${page}/${pdf.getNumberOfPages()}`,16,289);}
 return new File([pdf.output('blob')],`proposta-${quote.id}.pdf`,{type:'application/pdf'});
}
