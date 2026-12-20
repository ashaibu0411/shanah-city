"use client";
import { useState, useRef, useEffect } from "react";
import { MAX_RECORDING_BYTES, validRecording } from "@/lib/vision-meeting-policy";
type Plan = {id:string;title:string;ministryKey:string;status:string;leaders:{id:string;name:string}[]};
type Action = {id:string;planId:string;assigneeId:string;title:string;description:string;dueOn:string;sourceRef:string;priority:string;status:string;milestoneId:string|null};
type MeetingRecording = {id:string;fileName:string;contentType:string;byteLength:number;source:string;createdAt:string};
type TranscriptDraft = {id:string;provider:string;model:string;status:string;createdAt:string;extractedJson?:{executiveSummary?:string;ministrySummaries?:Array<{ministryKey:string;summary:string}>;ministries?:string[];decisions?:string[];recommendations?:string[];outstandingQuestions?:string[];followUpItems?:string[];actionItems?:Array<{title:string;detail:string;suggestedOwnerName:string;suggestedDueDate:string;ministryKey:string;priority:string}>;sourceRecordingIds?:string[]}};
type Meeting = {id:string;title:string;meetingOn:string;ministryKey:string;minutes:string;transcript:string;approvedAt:string|null;recordingStatus:string;transcriptStatus:string;minutesStatus:string;actions:Action[];recordings:MeetingRecording[];transcriptDrafts:TranscriptDraft[]};
type MeetingListItem = Pick<Meeting,"id"|"title"|"meetingOn"|"ministryKey"> & {minutesStatus?:string; transcriptStatus?:string};
type AssistantCapabilities = {
  storageReady:boolean;
  aiReady:boolean;
  storageHint:string;
  aiHint:string;
  aiProvider?: { providerKind?: "openai" | "custom"; supportsStructuredChat?: boolean; supportsAudioTranscription?: boolean };
};
const field = "w-full rounded-lg border border-current/20 bg-transparent p-3 text-base";
const btn = "rounded-lg border border-current/30 px-4 py-3 text-sm font-semibold disabled:opacity-40";
const panel = "space-y-4 rounded-xl border border-current/20 p-4 sm:p-6";
const dateLabel = (day:string) => new Date(day+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
const blank = {planId:"",assigneeId:"",title:"",description:"",dueOn:"",sourceRef:"",priority:"medium"};
export function VisionMeetingWorkspace({plans}:{plans:Plan[]}) {
  const [list,setList] = useState<MeetingListItem[]>([]);
  const [meeting,setMeeting] = useState<Meeting|null>(null);
  const [isOwner,setIsOwner] = useState(false);
  const [ministryKey,setMinistryKey] = useState("churchwide");
  const [title,setTitle] = useState(""); const [date,setDate] = useState(""); const [consent,setConsent] = useState(false);
  const [minutes,setMinutes] = useState(""); const [transcript,setTranscript] = useState("");
  const [draft,setDraft] = useState(blank);
  const [busy,setBusy] = useState(false); const [message,setMessage] = useState(""); const [error,setError] = useState("");
  const [capabilities,setCapabilities] = useState<AssistantCapabilities>({storageReady:false,aiReady:false,storageHint:"",aiHint:""});
  const [recording,setRecording] = useState("idle"); const [audio,setAudio] = useState<{url:string;name:string}|null>(null);
  const recorder = useRef<MediaRecorder|null>(null), stream = useRef<MediaStream|null>(null), url = useRef<string|null>(null), alive = useRef(true);
  const dirty = Boolean(meeting && (minutes!==meeting.minutes || transcript!==meeting.transcript));
  useEffect(()=>{
    alive.current = true;
    setDate(new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"America/Denver"}).format(new Date()));
    if(plans.length > 0) setMinistryKey(plans[0].ministryKey);
    void fetch("/api/vision/meetings",{cache:"no-store"}).then(async r=>{
      if(!r.ok) throw Error("Could not load meetings.");
      const d=await r.json();
      if(alive.current){setList(d.meetings);setIsOwner(Boolean(d.isOwner));if(d.capabilities)setCapabilities(d.capabilities);}
    }).catch(()=>{if(alive.current)setError("Could not load meetings.");});
    return()=>{alive.current=false; if(recorder.current && recorder.current.state!=="inactive")recorder.current.stop();stream.current?.getTracks().forEach(t=>t.stop());if(url.current)URL.revokeObjectURL(url.current);};
  },[]);
  useEffect(()=>{
    if(!audio && recording==="idle" && !dirty)return;
    const prevent=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};
    window.addEventListener("beforeunload",prevent); return()=>window.removeEventListener("beforeunload",prevent);
  },[audio,recording,dirty]);
  function preview(blob:Blob,name:string){if(url.current)URL.revokeObjectURL(url.current);url.current=URL.createObjectURL(blob);setAudio({url:url.current,name});}
  async function start(){
    if(!consent || recording!=="idle")return;
    if(audio && !window.confirm("Replace local audio? Download it first to keep it."))return;
    setRecording("starting");setError("");
    try {
      if(!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder==="undefined")throw Error("Recorder unsupported. Open an audio file instead.");
      const mic=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!alive.current){mic.getTracks().forEach(t=>t.stop());return;}
      stream.current=mic;
      const format=["audio/webm;codecs=opus","audio/mp4","audio/webm"].find(t=>MediaRecorder.isTypeSupported(t));
      const r=new MediaRecorder(mic,format?{mimeType:format}:undefined);recorder.current=r;
      let total=0,limited=false;const chunks:Blob[]=[];
      r.ondataavailable=e=>{if(!e.data.size)return;if(total+e.data.size>MAX_RECORDING_BYTES){limited=true;if(r.state!=="inactive")r.stop();return;}chunks.push(e.data);total+=e.data.size;};
      r.onerror=()=>{if(alive.current)setError("Recording interrupted; download available audio.");if(r.state!=="inactive")r.stop();};
      r.onstop=()=>{mic.getTracks().forEach(t=>t.stop());stream.current=null;recorder.current=null;if(!alive.current)return;setRecording("idle");const type=r.mimeType||chunks[0]?.type||"";if(total)preview(new Blob(chunks,{type}),"shanah-meeting-"+Date.now()+(type.includes("mp4")?".m4a":type.includes("ogg")?".ogg":".webm"));if(limited)setError("Recording reached the 100 MB limit. Download the available portion.");else if(!total)setError("No audio captured.");};
      r.start(1000);setRecording("recording");
    }catch(e){stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;recorder.current=null;if(alive.current){setRecording("idle");setError(e instanceof Error?e.message:"Microphone unavailable.");}}
  }
  async function call(action:string,payload:object={},success="Saved."){
    setBusy(true);setError("");setMessage("");
    try{
      const r=await fetch("/api/vision/meetings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,meetingId:meeting?.id,ministryKey,...payload})});
      const d=await r.json();if(!r.ok)throw Error(d.error||"Unable to save.");
      if(d.capabilities)setCapabilities(d.capabilities);
      const m:Meeting=d.meeting;setMeeting(m);
      if(["open","create","save-notes"].includes(action)){setMinutes(m.minutes);setTranscript(m.transcript);}
      if(["generate-minutes-draft","approve-minutes"].includes(action)){setMinutes(m.minutes);setTranscript(m.transcript);}
      if(action==="create"){setList(prev=>[{id:m.id,title:m.title,meetingOn:m.meetingOn,ministryKey:m.ministryKey},...prev]);setTitle("");}
      if(action==="draft-action")setDraft(blank);
      setMessage(d.approvalInvalidated ? `${success} Prior approval was invalidated and must be re-approved before releasing more action steps.` : success);
    }catch(e){setError(e instanceof Error?e.message:"Unable to save.");}finally{setBusy(false);}
  }
  async function uploadRecording(){
    if(!meeting || !audio) return;
    setBusy(true);setError("");setMessage("");
    try{
      const blob=await fetch(audio.url).then(r=>r.blob());
      const file = new File([blob], audio.name || "meeting-audio.webm", { type: blob.type || "audio/webm" });
      const form=new FormData();
      form.append("meetingId",meeting.id);
      form.append("audio",file);
      const r=await fetch("/api/vision/meetings/recordings",{method:"POST",body:form});
      const d=await r.json();
      if(!r.ok) throw Error(d.error||"Could not upload recording.");
      await call("open",{meetingId:meeting.id},"Recording uploaded to secure meeting storage.");
    }catch(e){setError(e instanceof Error?e.message:"Could not upload recording.");}
    finally{setBusy(false);}
  }
  const plan=plans.find(p=>p.id===draft.planId);
  return <div className="space-y-5">
    <header><h1 className="text-2xl font-bold">Meetings &amp; action steps</h1><p className="text-sm opacity-75">{isOwner ? "Senior Pastor workspace" : "Authorized ministry workspace"} · 2027 Vision</p></header>
    {error&&<p role="alert" className="border border-red-700/40 rounded-lg p-3">{error}</p>}{message&&<p role="status">{message}</p>}
    <section className={panel}><h2 className="text-lg font-semibold">Meeting library</h2>
      <label className="block text-sm">Open meeting<select className={field} value={meeting?.id||""} disabled={busy||recording!=="idle"} onChange={e=>{if(!dirty||window.confirm("Discard unsaved notes?"))void call("open",{meetingId:e.target.value},"Meeting opened.");}}><option value="" disabled>Select meeting</option>{list.map(m=><option key={m.id} value={m.id}>{dateLabel(m.meetingOn)} — {m.title} ({m.ministryKey})</option>)}</select></label>
      <form className="space-y-3" onSubmit={e=>{e.preventDefault();if(!dirty||window.confirm("Discard unsaved notes?"))void call("create",{title,meetingOn:date,consent},"Meeting created.");}}>
        <label className="block text-sm">Ministry workspace<select className={field} value={ministryKey} onChange={e=>setMinistryKey(e.target.value)}>{plans.map(p=><option key={p.id} value={p.ministryKey}>{p.title}</option>)}</select></label>
        <label className="block text-sm">Title<input className={field} required maxLength={180} value={title} onChange={e=>setTitle(e.target.value)}/></label>
        <label className="block text-sm">Date<input className={field} type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
        <label className="flex gap-2 text-sm items-start"><input type="checkbox" checked={consent} disabled={recording!=="idle"} onChange={e=>setConsent(e.target.checked)}/>All participants have agreed to recording and private meeting processing.</label>
        <button className={btn} disabled={busy||!consent||!title.trim()||!date||recording!=="idle"}>Create meeting</button>
      </form>
    </section>
    <section className={panel}><h2 className="text-lg font-semibold">Record or review audio</h2><p className="text-sm opacity-75">Audio remains on this device until you upload it. Uploaded files are saved to private storage only after participant consent.</p>
      {!capabilities.storageReady && <p className="text-xs opacity-80">{capabilities.storageHint || "Private recording storage is not configured."}</p>}
      {!capabilities.aiReady && <p className="text-xs opacity-80">{capabilities.aiHint || "AI transcription remains disabled until secure configuration is complete."}</p>}
      {capabilities.aiProvider && <p className="text-xs opacity-70">AI provider: {capabilities.aiProvider.providerKind || "configured"} · structured chat {capabilities.aiProvider.supportsStructuredChat ? "yes" : "no"} · transcription {capabilities.aiProvider.supportsAudioTranscription ? "yes" : "check endpoint"}</p>}
      <div className="flex flex-wrap gap-2"><button className={btn} disabled={!consent||recording!=="idle"} onClick={()=>void start()}>Start recording</button>
      {recording==="recording"&&<button className={btn} onClick={()=>{recorder.current?.pause();setRecording("paused");}}>Pause</button>}
      {recording==="paused"&&<button className={btn} onClick={()=>{recorder.current?.resume();setRecording("recording");}}>Resume</button>}
      {["recording","paused"].includes(recording)&&<button className={btn} onClick={()=>{setRecording("stopping");recorder.current?.stop();}}>Stop</button>}</div>
      {recording!=="idle"&&<p role="status" className="font-semibold">{recording==="recording"?"● Recording — keep this screen open":recording==="paused"?"Paused":"Preparing audio…"}</p>}
      <label className="block text-sm">Open audio file (up to 100 MB per segment)<input className={field} type="file" accept="audio/*" disabled={!consent||recording!=="idle"} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;if(!validRecording(file)){setError("Choose a supported audio file up to 100 MB.");return;}if(audio&&!window.confirm("Replace local audio?"))return;preview(file,file.name);}}/></label>
      {audio&&<div className="space-y-2"><audio controls className="w-full" src={audio.url}/><div className="flex gap-2 flex-wrap"><a className={btn} href={audio.url} download={audio.name}>Download audio</a><button className={btn} disabled={recording!=="idle"} onClick={()=>{if(url.current)URL.revokeObjectURL(url.current);url.current=null;setAudio(null);}}>Remove audio</button></div></div>}
      <p className="text-xs opacity-70">For long meetings, upload multiple sequential audio segments. The AI transcription run combines selected meeting segments in order.</p>
    </section>
    {meeting&&<><section className={panel}><h2 className="text-lg font-semibold">{meeting.title}</h2><p className="text-sm opacity-75">{dateLabel(meeting.meetingOn)} · {meeting.ministryKey}</p>
      <label className="block text-sm">Meeting minutes<textarea className={field} rows={6} value={minutes} maxLength={60000} onChange={e=>setMinutes(e.target.value)}/></label>
      <details><summary className="cursor-pointer">Transcript (paste optional text)</summary><textarea aria-label="Transcript" className={field} rows={6} value={transcript} maxLength={150000} onChange={e=>setTranscript(e.target.value)}/></details>
      <p className="text-xs opacity-70">Minutes helper uses deterministic rules and keyword extraction only. It does not perform AI summarization or speaker attribution.</p>
      <div className="flex flex-wrap gap-2">
        <button className={btn} disabled={busy||!dirty} onClick={()=>void call("save-notes",{minutes,transcript},"Private notes saved.")}>Save notes</button>
        <button className={btn} disabled={busy||!transcript.trim()} onClick={()=>void call("generate-minutes-draft",{transcript},"Rule-based draft minutes generated for review.")}>Generate rule-based draft</button>
        <button className={btn} disabled={busy||!capabilities.storageReady||!consent||!audio||!meeting} onClick={()=>void uploadRecording()}>Upload recording securely</button>
        <button className={btn} disabled={busy||!capabilities.aiReady||!consent||meeting.recordings.length===0} onClick={()=>void call("request-transcription",{recordingIds:[...meeting.recordings].reverse().map((item)=>item.id)},"AI transcription + draft minutes generated for review.")}>Run AI transcription</button>
        {isOwner && <button className={btn} disabled={busy||!minutes.trim()||Boolean(meeting.approvedAt)} onClick={()=>{if(window.confirm("Approve these minutes for release workflow?"))void call("approve-minutes",{},"Meeting minutes approved.");}}>{meeting.approvedAt ? "Minutes approved" : "Approve minutes"}</button>}
      </div>
      <p className="text-xs opacity-70">Recording: {meeting.recordingStatus} · Transcript: {meeting.transcriptStatus} · Minutes: {meeting.minutesStatus}</p>
      {meeting.recordings.length>0 && <details><summary className="cursor-pointer text-sm">Secure recordings ({meeting.recordings.length})</summary><ul className="space-y-1 pt-2">{meeting.recordings.map(recording=><li key={recording.id} className="text-xs opacity-80">{new Date(recording.createdAt).toLocaleString()} · {recording.fileName} · {(recording.byteLength/1024/1024).toFixed(1)} MB</li>)}</ul></details>}
      {meeting.transcriptDrafts.length>0 && <details><summary className="cursor-pointer text-sm">AI draft extraction ({meeting.transcriptDrafts.length})</summary>{meeting.transcriptDrafts.map(draft=><article key={draft.id} className="pt-2 text-xs space-y-1"><p className="opacity-80">{new Date(draft.createdAt).toLocaleString()} · {draft.provider} · {draft.model}</p>{draft.extractedJson?.executiveSummary? <p><strong>Executive summary:</strong> {draft.extractedJson.executiveSummary}</p>:null}{draft.extractedJson?.ministrySummaries?.length? <p><strong>Ministry summaries:</strong> {draft.extractedJson.ministrySummaries.slice(0,3).map(item=>`${item.ministryKey}: ${item.summary}`).join(" | ")}</p>:null}{draft.extractedJson?.decisions?.length? <p><strong>Decisions:</strong> {draft.extractedJson.decisions.slice(0,3).join(" | ")}</p>:null}{draft.extractedJson?.recommendations?.length? <p><strong>Recommendations:</strong> {draft.extractedJson.recommendations.slice(0,3).join(" | ")}</p>:null}{draft.extractedJson?.outstandingQuestions?.length? <p><strong>Outstanding questions:</strong> {draft.extractedJson.outstandingQuestions.slice(0,3).join(" | ")}</p>:null}{draft.extractedJson?.followUpItems?.length? <p><strong>Follow-up:</strong> {draft.extractedJson.followUpItems.slice(0,3).join(" | ")}</p>:null}{draft.extractedJson?.actionItems?.length? <p><strong>Suggested actions:</strong> {draft.extractedJson.actionItems.slice(0,3).map(item=>item.title).join(" | ")}</p>:null}</article>)}</details>}
      {dirty&&<p className="text-sm">Unsaved changes</p>}
    </section><section className={panel}><h2 className="text-lg font-semibold">Action steps</h2><p className="text-sm opacity-75">Only approved actions go to assigned leaders. The ministry vision must be approved before release.</p>
      {meeting.actions.map(a=><article key={a.id} className="space-y-2 border-b border-current/20 pb-3"><h3 className="font-semibold">{a.title}</h3><p className="text-sm opacity-75">{plans.find(p=>p.id===a.planId)?.title} · {plans.find(p=>p.id===a.planId)?.leaders.find(l=>l.id===a.assigneeId)?.name} · {dateLabel(a.dueOn)} · {a.priority}</p><p className="whitespace-pre-wrap text-sm">{a.description}</p>{a.sourceRef&&<p className="text-sm">Source: {a.sourceRef}</p>}{a.milestoneId?<p className="font-semibold text-sm">Released to accountability</p>:<div className="flex flex-wrap gap-2">{isOwner && <button className={btn} disabled={busy||plans.find(p=>p.id===a.planId)?.status!=="approved"||!meeting.approvedAt} onClick={()=>{if(window.confirm("Release this action to the assigned leader?"))void call("approve-action",{draftId:a.id},"Action released.");}}>Approve &amp; assign</button>}{isOwner && <button className={btn} disabled={busy} onClick={()=>void call("review-action",{draftId:a.id},"Action reviewed and ready for release.")}>Mark reviewed</button>}<button className={btn} disabled={busy} onClick={()=>{if(window.confirm("Discard this draft?"))void call("discard-action",{draftId:a.id},"Draft discarded.");}}>Discard</button></div>}<p className="text-xs opacity-70">Status: {a.status}</p></article>)}
      <form className="space-y-3" onSubmit={e=>{e.preventDefault();void call("draft-action",draft,"Private action draft saved.");}}>
        <label className="block text-sm">Ministry<select className={field} required value={draft.planId} onChange={e=>setDraft({...draft,planId:e.target.value,assigneeId:""})}><option value="">Choose ministry</option>{plans.map(p=><option key={p.id} value={p.id}>{p.title}{p.status!=="approved"?" (not approved)":""}</option>)}</select></label>
        <label className="block text-sm">Responsible leader<select className={field} required value={draft.assigneeId} onChange={e=>setDraft({...draft,assigneeId:e.target.value})}><option value="">Choose leader</option>{plan?.leaders.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="block text-sm">Action<input className={field} required maxLength={180} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
        <label className="block text-sm">Details<textarea className={field} rows={3} maxLength={1600} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></label>
        <label className="block text-sm">Priority<select className={field} value={draft.priority} onChange={e=>setDraft({...draft,priority:e.target.value})}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label>
        <label className="block text-sm">Due date<input className={field} type="date" required value={draft.dueOn} onChange={e=>setDraft({...draft,dueOn:e.target.value})}/></label>
        <label className="block text-sm">Source topic or timestamp (optional)<input className={field} maxLength={200} value={draft.sourceRef} onChange={e=>setDraft({...draft,sourceRef:e.target.value})}/></label>
        <button className={btn} disabled={busy||!draft.planId||!draft.assigneeId||!draft.title.trim()||!draft.dueOn}>Save draft action</button>
      </form></section></>}
  </div>;
}
