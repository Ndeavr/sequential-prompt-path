// node scripts/import-video.mjs /path/video.mp4 /path/metadata.json /path/cover.jpg
// Metadata follows scripts/video-releases.json. Use a stable topic id and a
// distinct media slug for revisions. Never overwrite source media.
import {readFileSync,writeFileSync,copyFileSync,existsSync,unlinkSync,constants} from 'node:fs'
import {execFileSync,spawnSync} from 'node:child_process'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
const [input,metadata,cover]=process.argv.slice(2)
const file=resolve(input), meta=JSON.parse(readFileSync(metadata,'utf8'))
const manifest='scripts/video-releases.json'
const original=readFileSync(manifest,'utf8'), rows=JSON.parse(original)
const slug=meta.media??meta.id
if(![meta.id,slug].every(x=>typeof x==='string'&&/^[a-z0-9]+(-[a-z0-9]+)*$/.test(x))) throw Error('Invalid slug')
const path='public/videos/'+slug
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex')
const digest=hash(file)
for(const v of rows){
 if(hash('public/videos/'+(v.media??v.id)+'.mp4')===digest){
  console.log('Already published in manifest: '+v.id)
  process.exit(0)
 }
}
if(existsSync(path+'.mp4')||existsSync(path+'.jpg')||existsSync('public/videos/'+meta.id+'.html')||rows.some(r=>r.id===meta.id)) throw Error('Topic or media exists. Review revision on its canonical page.')
const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file]))
if(!info.streams.some(s=>s.codec_name==='h264')||!info.streams.some(s=>s.codec_name==='aac')) throw Error('Expected H264 and AAC')
meta.duration=Math.round(Number(info.format.duration))
meta.date=new Date().toISOString()
// Require a designed poster instead of an arbitrary frame from the intro.
if (!cover) throw Error('Provide a custom 1280x720 YouTube-style JPEG as the third argument')
const poster=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',resolve(cover)])).streams[0]
if (poster?.codec_name!=='mjpeg'||poster.width!==1280||poster.height!==720) throw Error('Expected a 1280x720 JPEG')
const check=spawnSync('ffmpeg',['-nostats','-hide_banner','-xerror','-i',file,'-map','0:v:0','-map','0:a:0','-af','volumedetect','-f','null','-'],{encoding:'utf8'})
const peak=Number(check.stderr?.match(/max_volume:\s*(-?[0-9.]+) dB/)?.[1])
if(check.status!==0||!Number.isFinite(peak)||peak < -50) throw Error('Failed decoding or inaudible audio')
copyFileSync(file,path+'.mp4',constants.COPYFILE_EXCL)
try {
 copyFileSync(resolve(cover),path+'.jpg',constants.COPYFILE_EXCL)
 writeFileSync(manifest,JSON.stringify([meta,...rows],null,2)+'\n')
 execFileSync(process.execPath,['scripts/video-pages.mjs'])
} catch(e){
 writeFileSync(manifest,original)
 for(const ext of ['.mp4','.jpg']) if(existsSync(path+ext)) unlinkSync(path+ext)
 throw e
}
