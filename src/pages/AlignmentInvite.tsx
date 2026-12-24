import { nonProduction } from '../../supabase/functions/_shared/profileAlignment';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

export function AlignmentInvite({contractor}:{contractor?:string}) {
  const {user}=useAuth();
  const en=document.documentElement.lang.startsWith('en');
  const {data:count}=useQuery({
    queryKey:['alignment-progress',user?.id,contractor??null],
    enabled:!!user?.id && !nonProduction({email:user?.email}) && !nonProduction(user?.user_metadata) && !nonProduction(user?.app_metadata),
    queryFn:async()=>{
      const query=supabase.from('profile_alignment_answers')
        .select('question_id,alignment_questions!inner(is_active)')
        .eq('alignment_questions.is_active',true).is('property_id',null).eq('source','questionnaire').in('answer_code',['A','B','C']);
      const {data,error}=await (contractor?query.eq('contractor_id',contractor):
        query.eq('user_id',user!.id).is('contractor_id',null));
      if(error)throw error;
      return new Set(data.map(row=>row.question_id)).size;
    }
  });
  if(count==null)return null;
  const message=count===25?(en?'Review my answers':'Revoir mes réponses'):
    count?(en?'Pick up where we left off':'Reprendre avec Clara'):
      (en?'Let me ask you a few questions. One is enough for today.':'Je peux vous poser quelques questions? Une seule suffit pour aujourd’hui.');
  return <Link to={contractor?'/pro/alignment':'/alignment'}
    className="my-4 flex items-center gap-4 rounded-2xl bg-slate-950 p-4 text-sm text-white">
    <span aria-hidden="true" className="h-10 w-10 shrink-0 rounded-full border border-teal-200"
      style={{background:'conic-gradient(#41e9cf '+count*4+'%,#294766 0)'}} />
    <span><strong className="block text-teal-200">Clara · {count}/25 · {count*4}%</strong>{message}</span>
  </Link>;
}
