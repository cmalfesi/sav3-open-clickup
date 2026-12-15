import type {FieldCatalog,ManagedField} from './custom-field-model';
/** Same names may denote different fields. Show their location instead of guessing equivalence. */
export function fieldLocationLabel(field:Pick<ManagedField,'locations'>,locations:FieldCatalog['locations']):string{
 return field.locations.map(p=>{const l=locations.find(l=>l.id===p.id&&l.type===p.type);if(!l)return p.id;const parent=l.parentId?locations.find(s=>s.type==='SPACE'&&s.id===l.parentId):undefined;return parent?parent.name+' / '+l.name:l.name;}).join(' · ');
}
