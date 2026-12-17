export type RecordRow = {
  id: string;
  name?: string;
  created_at: string;
  updated_at?: string;
  [key: string]: any;
};
export type Database = Record<string, RecordRow[]>;
export type Field = {
  key: string;
  label: string;
  type?:
    | 'text'
    | 'email'
    | 'tel'
    | 'number'
    | 'date'
    | 'datetime-local'
    | 'textarea'
    | 'select'
    | 'checkbox'
    | 'url';
  required?: boolean;
  options?: string[];
  ref?: string;
  hint?: string;
  readonly?: boolean;
};
export type Entity = {
  table: string;
  title: string;
  singular: string;
  description: string;
  fields: Field[];
  columns: string[];
  admin?: boolean;
};
export type Profile = {
  id: string;
  name: string;
  role: 'admin' | 'attendant';
  active: boolean;
  tenant_role?: 'tenant_admin' | 'seller' | 'member';
};
export type Filters = {
  from: string;
  to: string;
  source: string;
  campaign: string;
  responsible: string;
  status: string;
  room: string;
};
