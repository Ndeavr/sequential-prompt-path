// Run with node --experimental-strip-types checks/device-auth.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mobileLogin} from '../src/components/auth/deviceDelivery.ts';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
for (const [userAgent,platform,maxTouchPoints,expected] of [
 ['Android','Linux',5,true],['iPhone','iPhone',5,true],['Safari','MacIntel',5,true],
 ['Chrome','Win32',5,false],['Safari','MacIntel',0,false],['Firefox','Linux',0,false]
]) {
 Object.defineProperty(globalThis,'navigator',{value:{userAgent,platform,maxTouchPoints},configurable:true});
 assert.equal(mobileLogin(),expected);
}
const send=read('supabase/functions/send-otp/index.ts');
const verify=read('supabase/functions/verify-otp/index.ts');
assert.ok(send.includes('crypto.randomUUID()'));
assert.ok(send.includes('message_body: linkMode ?'));
assert.ok(verify.includes('.eq("id", row.id).is("consumed_at", null)'));
assert.ok(verify.includes('if (conflict || !claimed)'));
const hook=read('supabase/functions/auth-email-hook/index.ts');
const decide=new Function('payload','emailType','SITE_URL',hook.slice(hook.indexOf('  let codeOnly ='),hook.indexOf('  const templateProps ='))+';return codeOnly');
for(const type of ['signup','magiclink']) for(const desktop of [true,false]){
 const target='https://unpro.ca/auth/callback'+(desktop?'?delivery=code':'');
 const url='https://example.invalid/verify?redirect_to='+encodeURIComponent(target);
 assert.equal(decide({data:{url,token:'example'}},type,'https://unpro.ca'),desktop);
}
console.log('Device and delivery checks passed');
