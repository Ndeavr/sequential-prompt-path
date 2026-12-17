import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
const mocks=vi.hoisted(()=>({session:{user:{id:'synthetic-user'}} as unknown,from:vi.fn(),navigate:vi.fn(),saveReturnPath:vi.fn(),mutateAsync:vi.fn(),invoke:vi.fn(),search:'?request=12345678-1234-4234-8234-123456789012'}));
vi.mock('@/stores/authSessionStore',()=>({useAuthSession:()=>({session:mocks.session,loading:false})}));
vi.mock('react-router-dom',()=>({useLocation:()=>({pathname:'/reno-bulles/profile',search:mocks.search}),useNavigate:()=>mocks.navigate}));
vi.mock('@/lib/authReturn',()=>({saveReturnPath:mocks.saveReturnPath}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{from:mocks.from,functions:{invoke:mocks.invoke}}}));
vi.mock('@/hooks/useProperties',()=>({useCreateProperty:()=>({mutateAsync:mocks.mutateAsync,isPending:false})}));
import RenoBullesProfile from '@/pages/RenoBullesProfile';
afterEach(cleanup);
beforeEach(()=>{vi.clearAllMocks();mocks.search='?request=12345678-1234-4234-8234-123456789012';mocks.session={user:{id:'synthetic-user'}};});
describe('shared profile',()=>{
 it('reuses UNPRO login and preserves the return path',()=>{mocks.session=null;render(<RenoBullesProfile/>);expect(mocks.saveReturnPath).toHaveBeenCalled();expect(mocks.navigate).toHaveBeenCalledWith(expect.stringContaining('/login?returnTo='),{replace:true});expect(mocks.from).not.toHaveBeenCalled();});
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


const callQuery='&mode=call&contractor=95751919-a337-4581-b361-cf01fc07e0af&property=643c8929-539f-46c4-a8d2-ea737c0ef797';
it('requires login for call mode and retains contact request',()=>{
 mocks.session=null;mocks.search+=callQuery;render(<RenoBullesProfile/>);
 expect(mocks.navigate).toHaveBeenCalledWith(expect.stringContaining('/login?returnTo='),{replace:true});
 expect(mocks.invoke).not.toHaveBeenCalled();expect(screen.queryByRole('link',{name:'Appeler l’entrepreneur'})).toBeNull();
});
it('only reveals dial link after durable authenticated tracking',async()=>{
 mocks.search+=callQuery;mocks.invoke.mockResolvedValue({data:{recorded:true,phone:'+15145550100'},error:null});
 render(<RenoBullesProfile/>);expect(screen.queryByRole('link',{name:'Appeler l’entrepreneur'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Enregistrer le suivi et continuer'}));
 const link=await screen.findByRole('link',{name:'Appeler l’entrepreneur'});
 expect(link).toHaveAttribute('href','tel:+15145550100');
 expect(mocks.invoke).toHaveBeenCalledWith('entrepreneur-contact',{body:{action:'reno_call_prepare',contractor_id:'95751919-a337-4581-b361-cf01fc07e0af',property_id:'643c8929-539f-46c4-a8d2-ea737c0ef797',intent_id:'12345678-1234-4234-8234-123456789012'}});
});
it('does not dial if the CRM write fails',async()=>{
 mocks.search+=callQuery;mocks.invoke.mockResolvedValue({data:{recorded:false},error:null});
 render(<RenoBullesProfile/>);fireEvent.click(screen.getByRole('button',{name:'Enregistrer le suivi et continuer'}));
 await screen.findByText(/Impossible de confirmer le suivi/);expect(screen.queryByRole('link',{name:'Appeler l’entrepreneur'})).toBeNull();
});
