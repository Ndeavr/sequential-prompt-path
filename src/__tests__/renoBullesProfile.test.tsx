import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
const mocks=vi.hoisted(()=>({session:{user:{id:'synthetic-user'}} as unknown,from:vi.fn(),navigate:vi.fn(),saveReturnPath:vi.fn(),saveAuthIntent:vi.fn(),returnToRenoAddress:vi.fn(),mutateAsync:vi.fn(),search:'?request=12345678-1234-4234-8234-123456789012'}));
vi.mock('@/stores/authSessionStore',()=>({useAuthSession:()=>({session:mocks.session,loading:false})}));
vi.mock('react-router-dom',()=>({useLocation:()=>({pathname:'/reno-bulles/profile',search:mocks.search}),useNavigate:()=>mocks.navigate}));
vi.mock('@/lib/authReturn',()=>({saveReturnPath:mocks.saveReturnPath}));
vi.mock('@/services/auth/authIntentService',()=>({saveAuthIntent:mocks.saveAuthIntent}));
vi.mock('@/lib/renoBullesNavigation',()=>({NATIVE_RENO_RETURN:'/reno-bulles#address',returnToRenoAddress:mocks.returnToRenoAddress}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{from:mocks.from}}));
vi.mock('@/hooks/useProperties',()=>({useCreateProperty:()=>({mutateAsync:mocks.mutateAsync,isPending:false})}));
import RenoBullesProfile from '@/pages/RenoBullesProfile';
afterEach(cleanup);
beforeEach(()=>{vi.clearAllMocks();sessionStorage.clear();mocks.search='?request=12345678-1234-4234-8234-123456789012';mocks.session={user:{id:'synthetic-user'}};});
describe('shared profile',()=>{
 it('reuses UNPRO login and preserves the return path',()=>{mocks.session=null;render(<RenoBullesProfile/>);expect(mocks.saveReturnPath).toHaveBeenCalled();expect(mocks.saveAuthIntent).toHaveBeenCalledWith({returnPath:'/reno-bulles/profile'+mocks.search,action:'reno_bulles_address',roleHint:'homeowner'});expect(mocks.navigate).toHaveBeenCalledWith(expect.stringContaining('/login?returnTo='),{replace:true});expect(mocks.from).not.toHaveBeenCalled();});
 it('sends only explicit user-scoped display fields to the fixed origin',async()=>{
  const postMessage=vi.fn();Object.defineProperty(window,'opener',{value:{postMessage},configurable:true});
  const eq=vi.fn(()=>({maybeSingle:async()=>({data:{full_name:'Synthetic'},error:null}),order:async()=>({data:[{id:'p1',address:'Test',city:'Laval',property_type:'house'}],error:null})}));
  mocks.from.mockImplementation(()=>({select:()=>({eq})}));render(<RenoBullesProfile/>);
  expect(mocks.from).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'Afficher mon profil dans Réno-Bulles'}));
  await waitFor(()=>expect(postMessage).toHaveBeenCalled());expect(eq).toHaveBeenCalledWith('user_id','synthetic-user');
  const [payload,origin]=postMessage.mock.calls[0];expect(origin).toBe('https://unpro-bubbles-lancement.roundlark4.chatgpt.site');expect(payload.profile.name).toBe('Synthetic');expect(JSON.stringify(payload)).not.toMatch(/token|session|email/);
 });
 it('does not send data on a failed property read',async()=>{
  const postMessage=vi.fn();Object.defineProperty(window,'opener',{value:{postMessage},configurable:true});
  mocks.from.mockImplementation(()=>({select:()=>({eq:()=>({maybeSingle:async()=>({error:new Error('unavailable')}),order:async()=>({error:new Error('unavailable')})})})}));
  render(<RenoBullesProfile/>);fireEvent.click(screen.getByRole('button',{name:'Afficher mon profil dans Réno-Bulles'}));
  await screen.findByText('Votre profil est momentanément indisponible. Réessayez.');expect(postMessage).not.toHaveBeenCalled();
 });
});

it('saves through the canonical writer and returns the selected property after success',async()=>{
 mocks.search+='&mode=add';
 const postMessage=vi.fn();Object.defineProperty(window,'opener',{value:{postMessage},configurable:true});
 mocks.mutateAsync.mockResolvedValue({id:'new-property'});
 mocks.from.mockImplementation(()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{full_name:'Synthetic'},error:null}),order:async()=>({data:[{id:'new-property',address:'12 Test',city:'Laval'}],error:null})})})}));
 render(<RenoBullesProfile/>);
 fireEvent.change(screen.getByLabelText('Adresse'),{target:{value:'12 Test'}});
 fireEvent.change(screen.getByLabelText('Ville'),{target:{value:'Laval'}});
 fireEvent.click(screen.getByRole('button',{name:'Enregistrer et revenir aux bulles'}));
 await waitFor(()=>expect(postMessage).toHaveBeenCalled());
 expect(mocks.mutateAsync).toHaveBeenCalledWith({address:'12 Test',city:'Laval',province:'QC'});
 expect(postMessage.mock.calls[0][0].selectedPropertyId).toBe('new-property');
});
it('keeps the address form open when saving fails',async()=>{
 mocks.search+='&mode=add';mocks.mutateAsync.mockRejectedValue(new Error('offline'));
 const postMessage=vi.fn();Object.defineProperty(window,'opener',{value:{postMessage},configurable:true});
 render(<RenoBullesProfile/>);
 fireEvent.change(screen.getByLabelText('Adresse'),{target:{value:'12 Test'}});
 fireEvent.change(screen.getByLabelText('Ville'),{target:{value:'Laval'}});
 fireEvent.click(screen.getByRole('button',{name:'Enregistrer et revenir aux bulles'}));
 await screen.findByText('L’adresse n’a pas été enregistrée. Réessayez.');expect(postMessage).not.toHaveBeenCalled();
 expect(screen.getByLabelText('Adresse')).toHaveValue('12 Test');
});

it('preserves the native mode and nonce through account creation, without contacting a database',()=>{
 mocks.session=null;
 mocks.search+='&source=unpro&flow=address&mode=choose';
 sessionStorage.setItem('reno-address-handoff-v1',JSON.stringify({request:'12345678-1234-4234-8234-123456789012',mode:'choose',expires:Date.now()+60000}));
 render(<RenoBullesProfile/>);
 const path='/reno-bulles/profile'+mocks.search;
 expect(mocks.saveAuthIntent).toHaveBeenCalledWith({returnPath:path,action:'reno_bulles_address',roleHint:'homeowner'});
 expect(mocks.navigate).toHaveBeenCalledWith('/login?returnTo='+encodeURIComponent(path),{replace:true});
 expect(mocks.from).not.toHaveBeenCalled();expect(mocks.mutateAsync).not.toHaveBeenCalled();
});
it('rejects a native address handoff without the original tab or matching account',()=>{
 mocks.search+='&source=unpro&flow=address&mode=add';
 render(<RenoBullesProfile/>);
 expect(screen.getByRole('alert')).toHaveTextContent('onglet');
 expect(screen.queryByLabelText('Adresse')).toBeNull();
 expect(mocks.mutateAsync).not.toHaveBeenCalled();
});
it('prefills a profile address and preserves the server plan limit',async()=>{
 mocks.search+='&source=unpro&flow=address&mode=add';
 sessionStorage.setItem('reno-address-handoff-v1',JSON.stringify({request:'12345678-1234-4234-8234-123456789012',mode:'add',ownerId:'synthetic-user',expires:Date.now()+60000,address:'12 Rue Exemple',city:'Laval'}));
 mocks.mutateAsync.mockRejectedValue(Object.assign(new Error('Limite de propriété atteinte.'),{name:'PropertyLimitError'}));
 render(<RenoBullesProfile/>);
 expect(screen.getByLabelText('Adresse')).toHaveValue('12 Rue Exemple');
 expect(screen.getByLabelText('Ville')).toHaveValue('Laval');
 fireEvent.change(screen.getByLabelText('Code postal'),{target:{value:'H0H 0H0'}});
 fireEvent.click(screen.getByRole('button',{name:'Enregistrer et revenir aux bulles'}));
 await screen.findByText('Limite de propriété atteinte.');
 expect(mocks.mutateAsync).toHaveBeenCalledWith({address:'12 Rue Exemple',city:'Laval',province:'QC',postal_code:'H0H 0H0'});
 expect(screen.getByLabelText('Adresse')).toHaveValue('12 Rue Exemple');
});
it('retries a failed transmission without creating the property twice',async()=>{
 mocks.search+='&mode=add';
 const postMessage=vi.fn();Object.defineProperty(window,'opener',{value:{postMessage},configurable:true});
 mocks.mutateAsync.mockResolvedValue({id:'new-property'});
 let fail=true;
 mocks.from.mockImplementation(()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{full_name:'Synthetic'},error:null}),order:async()=>fail?({error:new Error('offline')}):({data:[{id:'new-property',address:'12 Test',city:'Laval'}],error:null})})})}));
 render(<RenoBullesProfile/>);
 fireEvent.change(screen.getByLabelText('Adresse'),{target:{value:'12 Test'}});
 fireEvent.change(screen.getByLabelText('Ville'),{target:{value:'Laval'}});
 const submit=screen.getByRole('button',{name:'Enregistrer et revenir aux bulles'});
 fireEvent.click(submit);
 await screen.findByText('Votre profil est momentanément indisponible. Réessayez.');
 expect(postMessage).not.toHaveBeenCalled();fail=false;
 fireEvent.click(submit);await waitFor(()=>expect(postMessage).toHaveBeenCalledTimes(1));
 expect(mocks.mutateAsync).toHaveBeenCalledTimes(1);
 expect(postMessage.mock.calls[0][0].selectedPropertyId).toBe('new-property');
});

it('new homeowner: returns from synthetic authentication, creates the first property and preserves the selected ID for Clara',async()=>{
 const nonce='12345678-1234-4234-8234-123456789012';
 const key='reno-address-handoff-v1';
 const facts={service:'isolation',surface:'entretoit',timing:'cet hiver'};
 sessionStorage.setItem('clara-dialogue-v1',JSON.stringify({facts,history:[{role:'user',content:'Isoler mon entretoit'}]}));
 mocks.search+='&source=unpro&flow=address&mode=choose';
 sessionStorage.setItem(key,JSON.stringify({request:nonce,mode:'choose',expires:Date.now()+60000}));
 mocks.session=null;
 const view=render(<RenoBullesProfile/>);
 expect(mocks.navigate).toHaveBeenCalledWith(expect.stringContaining('/login?returnTo='),{replace:true});
 // The real authentication provider is intentionally replaced by its successful session result.
 mocks.session={user:{id:'synthetic-user'}};
 view.rerender(<RenoBullesProfile/>);
 await waitFor(()=>expect(mocks.returnToRenoAddress).toHaveBeenCalledTimes(1));
 view.unmount();
 // The static gate has no active property; it enters the canonical add form.
 mocks.search=mocks.search.replace('mode=choose','mode=add');
 sessionStorage.setItem(key,JSON.stringify({request:nonce,mode:'add',ownerId:'synthetic-user',expires:Date.now()+60000}));
 mocks.mutateAsync.mockResolvedValue({id:'first-property'});
 render(<RenoBullesProfile/>);
 fireEvent.change(screen.getByLabelText('Adresse'),{target:{value:'12 Rue Exemple'}});
 fireEvent.change(screen.getByLabelText('Ville'),{target:{value:'Laval'}});
 fireEvent.change(screen.getByLabelText('Code postal'),{target:{value:'H0H 0H0'}});
 fireEvent.click(screen.getByRole('button',{name:'Enregistrer et revenir aux bulles'}));
 await waitFor(()=>expect(mocks.returnToRenoAddress).toHaveBeenCalledTimes(2));
 expect(mocks.mutateAsync).toHaveBeenCalledTimes(1);
 expect(JSON.parse(sessionStorage.getItem(key)!)).toMatchObject({request:nonce,mode:'add',ownerId:'synthetic-user',selectedPropertyId:'first-property'});
 expect(JSON.parse(sessionStorage.getItem('clara-dialogue-v1')!).facts).toEqual(facts);
 expect(mocks.from).not.toHaveBeenCalled();
});
it('does not restore a different account’s private address draft',()=>{
 mocks.search+='&source=unpro&flow=address&mode=add';
 sessionStorage.setItem('reno-address-handoff-v1',JSON.stringify({request:'12345678-1234-4234-8234-123456789012',mode:'add',ownerId:'another-synthetic-user',expires:Date.now()+60000,address:'12 Rue Exemple',city:'Laval'}));
 render(<RenoBullesProfile/>);
 expect(screen.getByRole('alert')).toHaveTextContent('onglet');
 expect(screen.queryByLabelText('Adresse')).toBeNull();expect(mocks.mutateAsync).not.toHaveBeenCalled();
});
