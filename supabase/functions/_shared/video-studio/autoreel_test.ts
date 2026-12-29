import { makeAutoReelAdapter, type PilotConfig, type StudioRequest } from "./autoreel.ts";
// Runtime-neutral mock tests; run from repository root: node --experimental-strip-types --test <test file>
// Deno's npm: compatibility is not required for the production adapter.
import { test } from "node:test";
import assert from "node:assert/strict";
const jobId = "a2d456e3-f9ef-4b63-87d3-dcf6c93e4d24";
const providerId = "9734b67c-54c6-454d-8874-120063af4a07";
const config: PilotConfig = { enabled: true, complimentaryPilotConfirmed: true, providerNoOverageConfirmed: true,
  apiKey: "FAKE_TEST_KEY", authScheme: "raw", signedPhotoOrigin: "https://test.supabase.co",
  signedPhotoPathPrefix: "/storage/v1/object/sign/broker-test/", maxPhotosPerJob: 5 };
const input: StudioRequest = { jobId, orientation: "landscape",
  photos: [{ signedUrl: "https://test.supabase.co/storage/v1/object/sign/broker-test/a.jpg?token=synthetic", motion: "push-in" }] };
const response = (status = "queued", video_url = "") => new Response(JSON.stringify({uuid:providerId,status,video_url}), {status:200});
test("disabled pilot and unconfirmed no-overage make zero calls", async () => {
  let count=0;
  const no = (()=>{count++;throw Error("network prohibited");}) as typeof fetch;
  for (const guard of [{enabled:false},{complimentaryPilotConfirmed:false},{providerNoOverageConfirmed:false},{apiKey:""}]) {
    const a=makeAutoReelAdapter({...config,...guard},{reserveOnce:async()=>true},no);
    await assert.rejects(a.create(input),/PILOT_DISABLED/);
  }
  assert.equal(count,0);
});
test("reject foreign photo URLs before reservation and network", async()=>{
  let touched=0;
  const a=makeAutoReelAdapter(config,{reserveOnce:async()=>{touched++;return true;}},(()=>{touched++;return Promise.resolve(response());}) as typeof fetch);
  await assert.rejects(a.create({...input,photos:[{signedUrl:"https://evil.example/a.jpg?token=x"}]}),/PHOTO_URL_REJECTED/);
  assert.equal(touched,0);
});
test("server reservation is enforced and one POST matches docs",async()=>{
  let calls=0;const used=new Set<string>();
  const a=makeAutoReelAdapter(config,{reserveOnce:async(id,n)=>{assert.equal(n,1);if(used.has(id))return false;used.add(id);return true;}},(async(url,opts)=>{
    calls++;assert.equal(url,"https://api.autoreelapp.com/api/v1/create_video");
    assert.equal(opts?.method,"POST");assert.equal((opts?.headers as Record<string,string>).Authorization,"FAKE_TEST_KEY");
    const body=JSON.parse(String(opts?.body));assert.equal(body.image_inputs[0].camera_motion,"push-in");
    assert.equal(body.resolution,"720p");assert.equal(body.audio_url,undefined);
    return response();
  }) as typeof fetch);
  assert.deepEqual(await a.create(input),{providerId,status:"queued"});
  await assert.rejects(a.create(input),/FREE_CLIP_RESERVATION_REFUSED/);assert.equal(calls,1);
});
test("uncertain vendor POST is not retried or released", async()=>{
  let calls=0,claimed=false;
  const a=makeAutoReelAdapter(config,{reserveOnce:async()=>{if(claimed)return false;claimed=true;return true;}},(async()=>{calls++;throw Error("timeout with private URL");}) as typeof fetch);
  await assert.rejects(a.create(input),{message:"PROVIDER_REQUEST_FAILED",uncertain:true});
  await assert.rejects(a.create(input),/FREE_CLIP_RESERVATION_REFUSED/);assert.equal(calls,1);
});
test("GET status validates UUID and returns only normalized job",async()=>{
  const a=makeAutoReelAdapter({...config,authScheme:"bearer"},{reserveOnce:async()=>false},(async(url,opts)=>{
    assert.equal(url,"https://api.autoreelapp.com/api/v1/get_video/"+providerId);
    assert.equal(opts?.method,"GET");assert.equal((opts?.headers as Record<string,string>).Authorization,"Bearer FAKE_TEST_KEY");
    return response("complete","https://cdn.example/video.mp4");
  }) as typeof fetch);
  await assert.rejects(a.status("../other"),/PROVIDER_ID_INVALID/);
  assert.deepEqual(await a.status(providerId),{providerId,status:"complete",outputUrl:"https://cdn.example/video.mp4"});
});
