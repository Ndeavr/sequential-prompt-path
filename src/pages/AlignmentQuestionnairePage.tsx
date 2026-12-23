import { nonProduction } from '../../supabase/functions/_shared/profileAlignment';
import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { useContractorProfile } from '@/hooks/useContractor';
import { useAlignmentQuestions } from '@/hooks/useMatchingEngine';
import { supabase } from '@/integrations/supabase/client';
import { ClaraPreferences } from './ClaraPreferences';

function excluded(user:{email?:string;app_metadata?:unknown;user_metadata?:unknown}){
  return nonProduction({email:user.email}) || nonProduction(user.app_metadata) || nonProduction(user.user_metadata)
    || /^(1|true|yes)$/i.test(new URLSearchParams(window.location.search).get("test")??"");
}
const english = () => document.documentElement.lang.startsWith('en');
export default function AlignmentQuestionnairePage() {
  const {pathname} = useLocation();
  const {user} = useAuth();
  if (!user) return null;
  if (excluded(user)) return <p>{english()?'Preference saving is disabled for internal and test sessions.':'Les préférences ne sont pas enregistrées en mode interne ou test.'}</p>;
  return pathname.startsWith('/pro/') ? <Professional key={user.id} user={user.id}/> :
    <Session key={user.id} user={user.id} contractor={null}/>;
}

export function ConversationPreference({pro=false}:{pro?:boolean}){
  const {user}=useAuth();
  const [dismissed,hide]=React.useState(false);
  if(!user||excluded(user)||dismissed)return null;
  const close=()=>hide(true);
  return pro?<Professional key={user.id} user={user.id} onClose={close}/>:
    <Session key={user.id} user={user.id} contractor={null} onClose={close}/>;
}

function Professional({user,onClose}:{user:string;onClose?:()=>void}) {
  const profile = useContractorProfile();
  if (profile.isLoading) return onClose?null:<p>Clara…</p>;
  if (!profile.data?.id || profile.data.user_id !== user || nonProduction(profile.data))
    return onClose?null:<a href="/pro">{english()?'Return to your professional profile':'Retour à votre profil professionnel'}</a>;
  return <Session key={profile.data.id} user={user} contractor={profile.data.id} onClose={onClose}/>;
}

// The table has a primary key on id only. Concurrent first answers use the same
// stable row id. Keep historical random IDs when revising existing answers.
async function answerId(scope:string,question:string) {
  const bytes = new TextEncoder().encode('unpro:alignment:'+scope+':'+question);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  hash[6]=(hash[6]&15)|128;
  hash[8]=(hash[8]&63)|128;
  const h=Array.from(hash.slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');
  return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}

function Session({user,contractor,onClose}:{user:string;contractor:string|null;onClose?:()=>void}) {
  const navigate=useNavigate();
  const cache=useQueryClient();
  const catalog=useAlignmentQuestions();
  const scope=contractor?'contractor:'+contractor:'homeowner:'+user;
  const key=['alignment-session',user,scope];
  const saved=useQuery({
    queryKey:key,
    queryFn:async()=>{
      const query=supabase.from('profile_alignment_answers')
        .select('id,user_id,question_id,answer_code,updated_at').is('property_id',null).eq('source','questionnaire').in('answer_code',['A','B','C']);
      const scoped=contractor?query.eq('contractor_id',contractor):
        query.eq('user_id',user).is('contractor_id',null);
      const {data,error}=await scoped.order('updated_at',{ascending:true});
      if(error)throw error;
      return Object.fromEntries(data.map(row=>[row.question_id,row]));
    },
    refetchOnMount:'always',
    refetchOnWindowFocus:false,
  });
  if(catalog.isLoading||saved.isLoading||saved.isFetching&&!saved.isFetchedAfterMount)return onClose?null:<p>Clara…</p>;
  if(!saved.data||saved.isError||catalog.isError||catalog.data?.length!==25 ||
    catalog.data.some(q=>!Array.isArray(q.answer_options)||!q.answer_options.length))
    return onClose?null:<button onClick={()=>{void catalog.refetch();void saved.refetch()}}>{english()?'Could not load preferences. Retry':'Préférences indisponibles. Réessayer'}</button>;
  const rows=saved.data;
  async function save(id:string,answer:string){
    const rowId=rows[id]?.id??await answerId(scope,id);
    const {data,error}=await supabase.from('profile_alignment_answers').upsert({
      id:rowId,question_id:id,answer_code:answer,source:'questionnaire',
      updated_at:new Date().toISOString(),confidence:1,
      user_id:contractor?(rows[id]?.user_id??null):user,contractor_id:contractor,property_id:null
    },{onConflict:'id'}).select('id,user_id,question_id,answer_code,updated_at').single();
    if(error||data?.answer_code!==answer)throw error??Error('Answer not confirmed');
    cache.setQueryData(key,{...rows,[id]:data});
    void cache.invalidateQueries({queryKey:["alignment-progress",user,contractor]});
    void cache.invalidateQueries({queryKey:contractor?['contractor-alignment-answers',contractor]:['my-alignment-answers',user]});
  }
  return <ClaraPreferences single={!!onClose}
    questions={catalog.data as unknown as React.ComponentProps<typeof ClaraPreferences>['questions']}
    initial={Object.fromEntries(Object.values(rows).map(r=>[r.question_id,r.answer_code]))}
    pro={!!contractor} english={english()} save={save}
    close={onClose??(()=>navigate(contractor?'/pro':'/dashboard'))}/>;
}
