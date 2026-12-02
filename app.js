import { FilesetResolver, PoseLandmarker, ImageSegmenter } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";

const $ = id => document.getElementById(id);
const videoFile=$("videoFile"), imageFile=$("imageFile"), sourceVideo=$("sourceVideo"), workVideo=$("workVideo");
const previewCanvas=$("previewCanvas"), previewCtx=previewCanvas.getContext("2d",{alpha:false});
const workCanvas=$("workCanvas"), ctx=workCanvas.getContext("2d",{alpha:false});
let videoURL=null, imageURL=null, replacement=null, replacementCutout=null, poseTask=null, imageTask=null, modelReady=false, raf=0, recorder=null, chunks=[];
const MODEL_POSE="https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const MODEL_SEG="https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite";
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

function setStatus(s,p){$("status").textContent=s;$("progressText").textContent=`${Math.round(p)}%`;$("progressBar").style.width=`${p}%`;}
function showPreview(){ $("previewEmpty").hidden=true; previewCanvas.hidden=false; sourceVideo.style.display="none"; }
function fitCanvas(w,h,max=720){const scale=Math.min(1,max/Math.max(w,h));return [Math.round(w*scale),Math.round(h*scale)];}
function getMaskData(mask){
  const w=mask.width,h=mask.height;
  let values;
  try{values=mask.getAsFloat32Array();}catch(e){values=mask.getAsUint8Array().map(v=>v/255);}
  return {w,h,values};
}
function maskToCanvas(maskData, threshold=.25){
  const c=document.createElement("canvas");c.width=maskData.w;c.height=maskData.h;
  const cctx=c.getContext("2d");const im=cctx.createImageData(c.width,c.height);
  for(let i=0;i<maskData.values.length;i++){const a=clamp((maskData.values[i]-threshold)*5,0,1);const j=i*4;im.data[j]=255;im.data[j+1]=255;im.data[j+2]=255;im.data[j+3]=Math.round(a*255);}
  cctx.putImageData(im,0,0);return c;
}
async function loadModels(){
  if(modelReady)return;
  setStatus("Loading on-device AI models…",3);
  const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
  poseTask=await PoseLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:MODEL_POSE,delegate:"GPU"},runningMode:"VIDEO",numPoses:1,outputSegmentationMasks:true,minPoseDetectionConfidence:.35,minPosePresenceConfidence:.35,minTrackingConfidence:.35});
  imageTask=await ImageSegmenter.createFromOptions(vision,{baseOptions:{modelAssetPath:MODEL_SEG,delegate:"GPU"},runningMode:"IMAGE",outputCategoryMask:true,outputConfidenceMasks:false});
  modelReady=true;
}
async function makeCutout(img){
  if(img.complete===false)await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;});
  if(!$("removeBg").checked)return img;
  const result=imageTask.segment(img);
  const mask=result.categoryMask;
  if(!mask)return img;
  const w=mask.width,h=mask.height;
  const labels=mask.getAsUint8Array();
  const mc=document.createElement("canvas");mc.width=w;mc.height=h;
  const mctx=mc.getContext("2d");const pixels=mctx.createImageData(w,h);
  for(let i=0;i<labels.length;i++){const j=i*4;pixels.data[j]=255;pixels.data[j+1]=255;pixels.data[j+2]=255;pixels.data[j+3]=labels[i]===0?0:255;}
  mctx.putImageData(pixels,0,0);
  const c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;
  const cc=c.getContext("2d");cc.drawImage(img,0,0,c.width,c.height);
  cc.globalCompositeOperation="destination-in";cc.drawImage(mc,0,0,c.width,c.height);cc.globalCompositeOperation="source-over";
  return c;
}
function poseBounds(landmarks,w,h){
  const pts=landmarks.filter(p=>p.visibility===undefined||p.visibility>.25);
  if(!pts.length)return null;
  let x1=1,y1=1,x2=0,y2=0;for(const p of pts){x1=Math.min(x1,p.x);y1=Math.min(y1,p.y);x2=Math.max(x2,p.x);y2=Math.max(y2,p.y);}
  const padX=(x2-x1)*.12,padY=(y2-y1)*.08;
  return {x:clamp((x1-padX)*w,0,w),y:clamp((y1-padY)*h,0,h),w:clamp((x2-x1+2*padX)*w,1,w),h:clamp((y2-y1+2*padY)*h,1,h)};
}
function drawFrame(target, timestamp, destCtx, W,H){
  destCtx.drawImage(target,0,0,W,H);
  let result;
  try{result=poseTask.detectForVideo(target,timestamp);}catch(e){return;}
  const l=result.landmarks?.[0];if(!l)return;
  const b=poseBounds(l,W,H);if(!b)return;
  const masks=result.segmentationMasks||[];
  if(masks.length){
    const md=getMaskData(masks[0]);const maskCanvas=maskToCanvas(md,.2);
    const overlay=document.createElement("canvas");overlay.width=W;overlay.height=H;
    const octx=overlay.getContext("2d");
    const scale=Number($("scale").value)/100, off=Number($("offset").value)/100;
    const iw=b.w*scale, ih=b.h*scale;
    const ix=b.x+(b.w-iw)/2, iy=b.y+(b.h-ih)/2 + b.h*off;
    octx.drawImage(replacementCutout,ix,iy,iw,ih);
    octx.globalCompositeOperation="destination-in";
    octx.drawImage(maskCanvas,0,0,W,H);
    octx.globalCompositeOperation="source-over";
    destCtx.drawImage(overlay,0,0);
    if($("showGuide").checked){destCtx.strokeStyle="#a8f06a";destCtx.lineWidth=Math.max(1,W/400);destCtx.strokeRect(b.x,b.y,b.w,b.h);}
    overlay.width=1;overlay.height=1;maskCanvas.width=1;maskCanvas.height=1;
  }else{
    const scale=Number($("scale").value)/100;
    destCtx.drawImage(replacementCutout,b.x,b.y+b.h*Number($("offset").value)/100,b.w*scale,b.h*scale);
  }
}
async function setupVideo(file){
  if(videoURL)URL.revokeObjectURL(videoURL);videoURL=URL.createObjectURL(file);
  sourceVideo.src=videoURL;workVideo.src=videoURL;
  await new Promise((res,rej)=>{workVideo.onloadedmetadata=res;workVideo.onerror=rej;});
  const [w,h]=fitCanvas(workVideo.videoWidth,workVideo.videoHeight,720);
  workCanvas.width=previewCanvas.width=w;workCanvas.height=previewCanvas.height=h;
  $("videoInfo").textContent=`${file.name} · ${workVideo.videoWidth}×${workVideo.videoHeight} · ${workVideo.duration.toFixed(1)} sec`;
  $("previewBtn").disabled=false;$("exportBtn").disabled=false;
  $("previewEmpty").hidden=true;previewCanvas.hidden=false;
  workVideo.currentTime=0;
}
videoFile.addEventListener("change",async e=>{const f=e.target.files[0];if(!f)return;try{await setupVideo(f);sourceVideo.style.display="block";sourceVideo.hidden=false;previewCanvas.hidden=true;$("previewEmpty").hidden=true;}catch(err){alert("Could not open this video. Try saving it to Photos or Files first.");}});
imageFile.addEventListener("change",async e=>{const f=e.target.files[0];if(!f)return;if(imageURL)URL.revokeObjectURL(imageURL);imageURL=URL.createObjectURL(f);const img=new Image();img.src=imageURL;await img.decode();replacement=img;$("imagePreview").src=imageURL;$("imagePreview").hidden=false;$("imagePlaceholder").hidden=true;$("exportBtn").disabled=!videoFile.files[0];$("previewBtn").disabled=!videoFile.files[0];});
$("scale").addEventListener("input",e=>$("scaleValue").textContent=e.target.value+"%");
$("offset").addEventListener("input",e=>$("offsetValue").textContent=e.target.value+"%");
$("openTikTok").addEventListener("click",()=>{const u=$("tiktokUrl").value.trim();if(!/^https:\/\/(www\.)?tiktok\.com\//i.test(u)){alert("Paste a valid https://www.tiktok.com/ link.");return;}window.open(u,"_blank","noopener");});
async function renderPreview(){
  if(!workVideo.src||!replacement)return alert("Choose both a video and an image first.");
  try{await loadModels();replacementCutout=await makeCutout(replacement);workVideo.pause();workVideo.currentTime=0;await workVideo.play();showPreview();}
  catch(e){console.error(e);alert("The on-device models could not load. Check your internet connection and try again.");return;}
  cancelAnimationFrame(raf);
  const loop=()=>{if(workVideo.paused||workVideo.ended)return;drawFrame(workVideo,performance.now(),previewCtx,previewCanvas.width,previewCanvas.height);raf=requestAnimationFrame(loop);};
  loop();
}
$("previewBtn").addEventListener("click",renderPreview);
$("exportBtn").addEventListener("click",async()=>{
  if(!workVideo.src||!replacement)return alert("Choose both a video and an image first.");
  if(workVideo.duration>20&&!confirm("This clip is over 20 seconds. Processing may be slow or Safari may close the tab. Continue?"))return;
  $("progressWrap").hidden=false;$("downloadLink").hidden=true;$("exportBtn").disabled=true;$("previewBtn").disabled=true;
  try{
    await loadModels();replacementCutout=await makeCutout(replacement);
    workVideo.pause();workVideo.currentTime=0;await new Promise(r=>{if(workVideo.readyState>=2)r();else workVideo.onseeked=r;});
    const stream=workCanvas.captureStream(15);
    const mime=["video/mp4;codecs=avc1.42E01E","video/mp4","video/webm;codecs=vp9","video/webm"].find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t));
    if(!mime)throw new Error("This browser does not support canvas video recording. Try the latest Safari.");
    chunks=[];recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3500000});
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    const stopped=new Promise(resolve=>recorder.onstop=resolve);recorder.start(500);
    const W=workCanvas.width,H=workCanvas.height;let last=-1;
    await workVideo.play();
    const process=async()=>{
      if(workVideo.ended||workVideo.paused)return;
      if(workVideo.currentTime!==last){last=workVideo.currentTime;drawFrame(workVideo,Math.max(1,Math.round(last*1000)),ctx,W,H);setStatus("Rendering video…",last/workVideo.duration*100);}
      if("requestVideoFrameCallback"in workVideo)workVideo.requestVideoFrameCallback(process);else setTimeout(process,66);
    };
    if("requestVideoFrameCallback"in workVideo)workVideo.requestVideoFrameCallback(process);else process();
    await new Promise(resolve=>{const check=()=>{if(workVideo.ended){resolve();}else setTimeout(check,100);};check();});
    recorder.stop();await stopped;stream.getTracks().forEach(t=>t.stop());
    const blob=new Blob(chunks,{type:mime.split(";")[0]});const url=URL.createObjectURL(blob);
    const a=$("downloadLink");a.href=url;a.download=`pocketswap-output.${mime.includes("mp4")?"mp4":"webm"}`;a.textContent=`Save finished ${mime.includes("mp4")?"MP4":"WebM"} video`;a.hidden=false;
    setStatus("Export complete",100);
  }catch(e){console.error(e);alert(e.message||"Export failed. Try a shorter, lower-resolution video.");setStatus("Export failed",0);}
  finally{$("exportBtn").disabled=false;$("previewBtn").disabled=false;}
});
if("serviceWorker"in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.warn));}
