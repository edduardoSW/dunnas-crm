import type {Database,RecordRow} from '../types';
export function calculateItems(db:Database,items:Partial<RecordRow>[],discount:number){
 if(!items.length)throw new Error('Adicione ao menos um item.');
 const rows=items.map(i=>{const source=i.package_id?db.price_packages.find(p=>p.id===i.package_id&&p.active):db.catalog_items.find(p=>p.id===i.catalog_item_id&&p.status!=='Indispon?vel');if(!source||source.price==null)throw new Error('Selecione um item ou pacote ativo com preço cadastrado.');const quantity=Number(i.quantity);if(!Number.isFinite(quantity)||quantity<=0)throw new Error('Informe uma quantidade positiva.');return {...i,name:i.name||source.name,unit_value:Number(source.price),quantity,line_total:Math.round(quantity*Number(source.price)*100)/100};});
 const subtotal=Math.round(rows.reduce((s,r)=>s+r.line_total,0)*100)/100;if(!Number.isFinite(discount)||discount<0||discount>subtotal)throw new Error('Desconto deve estar entre zero e o subtotal.');return {items:rows,subtotal,total:Math.round((subtotal-discount)*100)/100};
}
