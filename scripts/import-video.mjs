// node scripts/import-video.mjs /path/video.mp4 /path/metadata.json
// Metadata follows scripts/video-releases.json. Use a stable topic id and a
// distinct media slug for revisions. Never overwrite source media.
import {readFileSync,writeFileSync,copyFileSync,existsSync,unlinkSync,constants} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
const [input,metadata]=process.argv.slice(2)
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
execFileSync('ffmpeg',['-v','error','-xerror','-i',file,'-f','null','-'])
copyFileSync(file,path+'.mp4',constants.COPYFILE_EXCL)
try {
 execFileSync('ffmpeg',['-v','error','-n','-ss','1','-i',file,'-frames:v','1','-vf','scale=540:-2','-q:v','3',path+'.jpg'])
 writeFileSync(manifest,JSON.stringify([meta,...rows],null,2)+'\n')
 execFileSync(process.execPath,['scripts/video-pages.mjs'])
} catch(e){
 writeFileSync(manifest,original)
 for(const ext of ['.mp4','.jpg']) if(existsSync(path+ext)) unlinkSync(path+ext)
 throw e
}
