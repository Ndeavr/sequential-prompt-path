import {supabase} from "@/integrations/supabase/client";
export interface Windows {
  busy:{start_at:string;end_at:string;reason:null}[];
  route:{from:string;to:string;extra:boolean}[];
}
export async function readWindows(id:string):Promise<Windows|null>{
  if(import.meta.env.VITE_BOOKING_WINDOWS!=="enabled")return null;
  const {data,error}=await supabase.rpc("booking_exception_windows" as never,{p_contractor_id:id} as never);
  
  if(error)throw error;
  return data as unknown as Windows;
}
export function nextDay(day:string){
  return new Date(Date.parse(day+"T12:00:00Z")+86400000).toISOString().slice(0,10);
}
