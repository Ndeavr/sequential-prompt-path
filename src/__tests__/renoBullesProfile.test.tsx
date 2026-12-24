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
  const eq=vi.fn(()=>({maybeSingle:async()=>({data:{full_name:'Synthetic'},error:null}),order:async()=>({data:[{id:'p1',address:'Test',city:'Laval',property_type:'house',is_active:true}],error:null})}));
  mocks.from.mockImplementation(()=>({select:()=>({eq})}));render(<RenoBullesProfile/>);
  expect(mocks.from).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'Se connecter'}));
  await waitFor(()=>expect(postMessage).toHaveBeenCalled());expect(eq).toHaveBeenCalledWith('user_id','synthetic-user');
  const [payload,origin]=postMessage.mock.calls[0];expect(origin).toBe('https://unpro-bubbles-lancement.roundlark4.chatgpt.site');expect(payload.profile.name).toBe('Synthetic');expect(JSON.stringify(payload)).not.toMatch(/token|session|email/);
 });
 it('does not send data on a failed property read',async()=>{
  const postMessage=vi.fn();Object.defineProperty(window,'opener',{value:{postMessage},configurable:true});
  mocks.from.mockImplementation(()=>({select:()=>({eq:()=>({maybeSingle:async()=>({error:new Error('unavailable')}),order:async()=>({error:new Error('unavailable')})})})}));
  render(<RenoBullesProfile/>);fireEvent.click(screen.getByRole('button',{name:'Se connecter'}));
  await screen.findByText('Votre profil est momentanément indisponible. Réessayez.');expect(postMessage).not.toHaveBeenCalled();
 });
});

it('saves through the canonical writer and returns the selected property after success',async()=>{
 mocks.search+='&mode=add';
 const postMessage=vi.fn();Object.defineProperty(window,'opener',{value:{postMessage},configurable:true});
 mocks.mutateAsync.mockResolvedValue({id:'new-property'});
 mocks.from.mockImplementation(()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{full_name:'Synthetic'},error:null}),order:async()=>({data:[{id:'new-property',address:'12 Test',city:'Laval',is_active:true}],error:null})})})}));
 render(<RenoBullesProfile/>);
 fireEvent.change(screen.getByLabelText('Adresse'),{target:{value:'12 Test'}});
 fireEvent.change(screen.getByLabelText('Ville'),{target:{value:'Laval'}});
 fireEvent.click(screen.getByRole('button',{name:'Enregistrer'}));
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
 fireEvent.click(screen.getByRole('button',{name:'Enregistrer'}));
 await screen.findByText('L’adresse n’a pas été enregistrée. Réessayez.');expect(postMessage).not.toHaveBeenCalled();
 expect(screen.getByLabelText('Adresse')).toHaveValue('12 Test');
});



it('connects automatically after the explicitly requested entry login; no second action',async()=>{
 mocks.search+='&mode=entry';
 const postMessage=vi.fn();Object.defineProperty(window,'opener',{value:{postMessage},configurable:true});
 mocks.from.mockImplementation(()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{full_name:'Synthetic'},error:null}),order:async()=>({data:[{id:'p1',address:'Test',city:'Laval',is_active:true}],error:null})})})}));
 render(<RenoBullesProfile/>);
 await waitFor(()=>expect(postMessage).toHaveBeenCalledTimes(1));
 expect(screen.queryByRole('button',{name:'Se connecter'})).toBeNull();
 expect(postMessage.mock.calls[0][1]).toBe('https://unpro-bubbles-lancement.roundlark4.chatgpt.site');
 expect(mocks.invoke).not.toHaveBeenCalled();
});
it('entry without a session preserves the canonical login return path and shares nothing',()=>{
 mocks.search+='&mode=entry';mocks.session=null;
 const postMessage=vi.fn();Object.defineProperty(window,'opener',{value:{postMessage},configurable:true});
 render(<RenoBullesProfile/>);
 expect(mocks.navigate).toHaveBeenCalledWith(expect.stringContaining('/login?returnTo='),{replace:true});
 expect(postMessage).not.toHaveBeenCalled();expect(mocks.from).not.toHaveBeenCalled();
});
