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
for (const name of ['signup','magic-link']) {
 const template=read('supabase/functions/_shared/email-templates/'+name+'.tsx');
 assert.ok(template.includes('href={confirmationUrl}'));
 assert.ok(!template.includes('{token}'));
}
const email=read('src/components/auth/LoginMagicLinkForm.tsx');
assert.ok(!email.includes('mobileLogin') && !email.includes('email-code'));
assert.ok(read('src/components/auth/PhoneOtpForm.tsx').includes('delivery: mobile ? "link" : "code"'));
console.log('Device and delivery checks passed');

const phoneForm=read('src/components/auth/PhoneOtpForm.tsx');
assert.ok(phoneForm.includes('body: { action: "delivery_capabilities" }'));
assert.ok(phoneForm.includes('mobile && data.delivery !== "link"'));
assert.ok(send.indexOf('body?.action === "delivery_capabilities"') >= 0);
assert.ok(send.indexOf('body?.action === "delivery_capabilities"') < send.indexOf('const phone = normalizePhone'));
