"use client";
import { useState, useRef, useEffect } from "react";
import { MAX_RECORDING_BYTES, MAX_INLINE_RECORDING_BYTES, MEETING_PROCESSING_RECOVERY_MS, CAPTURE_TARGET_BITS_PER_SECOND, DIRECT_RECORDING_CLEANUP, captureChunk, validRecording, isMeetingProcessing, recordingNeedsTranscriptionPreparation } from "@/lib/vision-meeting-policy";
type Plan = {id:string;title:string;ministryKey:string;status:string;leaders:{id:string;name:string}[]};
type Action = {id:string;planId:string;assigneeId:string;title:string;description:string;dueOn:string;sourceRef:string;priority:string;status:string;milestoneId:string|null};
type MeetingRecording = {id:string;fileName:string;contentType:string;byteLength:number;source:string;createdAt:string};
type PendingUpload = Pick<MeetingRecording, "id" | "source" | "fileName" | "contentType" | "byteLength" | "createdAt">;
type TranscriptDraft = {id:string;provider:string;model:string;status:string;createdAt:string;extractedJson?:{executiveSummary?:string;ministrySummaries?:Array<{ministryKey:string;summary:string}>;ministries?:string[];decisions?:string[];recommendations?:string[];outstandingQuestions?:string[];followUpItems?:string[];actionItems?:Array<{title:string;detail:string;suggestedOwnerName:string;suggestedDueDate:string;ministryKey:string;priority:string}>;sourceRecordingIds?:string[]}};
type TranscriptionJob = {id:string;completedRecordings:number;totalRecordings:number;completedParts:number;readyForAnalysis:boolean;leaseAt:string|null};
type Meeting = {transcriptionJob?:TranscriptionJob|null;id:string;title:string;meetingOn:string;ministryKey:string;sourcePlatform?:string;sourceFormat?:string;sourceLabel?:string;minutes:string;transcript:string;approvedAt:string|null;recordingStatus:string;transcriptStatus:string;minutesStatus:string;actions:Action[];recordings:MeetingRecording[];transcriptDrafts:TranscriptDraft[]};
type MeetingListItem = Pick<Meeting,"id"|"title"|"meetingOn"|"ministryKey"> & {sourcePlatform?:string;sourceFormat?:string;approvedAt?:string|null;minutesStatus?:string; transcriptStatus?:string; actionSummary?:{total:number;open:number;overdue:number;released:number}};
type Continuity = {decisions:string[]; outstanding:Array<{title:string;dueOn:string;status:string}>};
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
  const [continuity,setContinuity] = useState<Continuity>({ decisions: [], outstanding: [] });
  const [capabilities,setCapabilities] = useState<AssistantCapabilities>({storageReady:false,aiReady:false,storageHint:"",aiHint:""});
  const [libraryQuery,setLibraryQuery] = useState("");
  const [libraryMinistry,setLibraryMinistry] = useState("all");
  const [librarySource,setLibrarySource] = useState("all");
  const [libraryApproval,setLibraryApproval] = useState("all");
  const [importSource,setImportSource] = useState("pasted");
  const [importMode,setImportMode] = useState<"transcript"|"actions">("transcript");
  const [importText,setImportText] = useState("");
  const [importFile,setImportFile] = useState<File|null>(null);
  const [importedActions,setImportedActions] = useState<Array<{title:string;detail:string;suggestedOwnerName:string;suggestedDueDate:string;ministryKey:string;priority:string}>>([]);
  const [recording,setRecording] = useState("idle"); const [audio,setAudio] = useState<{url:string;name:string;size:number;type:string}|null>(null);
  const recorder = useRef<MediaRecorder|null>(null), stream = useRef<MediaStream|null>(null), url = useRef<string|null>(null), alive = useRef(true);
  const [pending,setPending] = useState<{meetingId:string;uploads:PendingUpload[]}>({meetingId:"",uploads:[]});
  const uploadAttempt = useRef<{meetingId:string;audioUrl:string;id:string}|null>(null);
  const [uploadedAudio,setUploadedAudio] = useState<{meetingId:string;audioUrl:string}|null>(null);
  const pendingUploads = pending.meetingId === meeting?.id ? pending.uploads : [];
  async function loadPendingUploads(meetingId:string, signal?:AbortSignal){
    try {
      const response=await fetch("/api/vision/meetings/recordings?meetingId="+encodeURIComponent(meetingId),{cache:"no-store",signal});
      if(response.ok && !signal?.aborted){const data=await response.json();if(!signal?.aborted && alive.current)setPending({meetingId,uploads:data.pendingUploads||[]});}
    } catch { /* failed metadata read never changes the local recording */ }
  }
  useEffect(()=>{
    const controller=new AbortController();
    if(meeting?.id)void loadPendingUploads(meeting.id,controller.signal);
    return()=>controller.abort();
  },[meeting?.id]);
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
  function preview(blob:Blob,name:string){if(url.current)URL.revokeObjectURL(url.current);url.current=URL.createObjectURL(blob);setAudio({url:url.current,name,size:blob.size,type:blob.type});}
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
      const r=new MediaRecorder(mic,{...(format?{mimeType:format}:{}),audioBitsPerSecond:CAPTURE_TARGET_BITS_PER_SECOND});recorder.current=r;
      let total=0,limited=false,interrupted=false;const chunks:Blob[]=[];
      r.ondataavailable=e=>{
        // Never discard the last chunk, even when the browser overshoots the size target.
        const next=captureChunk(chunks,total,e.data);total=next.total;
        if(next.shouldStop&&r.state!=="inactive"){limited=true;if(alive.current)setRecording("stopping");r.stop();}
      };
      r.onerror=()=>{interrupted=true;if(alive.current)setError("Recording interrupted; download the captured audio before continuing.");if(r.state!=="inactive")r.stop();};
      r.onstop=()=>{
        mic.getTracks().forEach(t=>t.stop());stream.current=null;recorder.current=null;
        if(!alive.current)return;
        setRecording("idle");
        const type=r.mimeType||chunks[0]?.type||"";
        if(total)preview(new Blob(chunks,{type}),"shanah-meeting-"+Date.now()+(type.includes("mp4")?".m4a":type.includes("ogg")?".ogg":".webm"));
        if(!total)setError("No audio captured.");
        else if(total>MAX_RECORDING_BYTES)setError("The browser produced more than 100 MiB. All captured audio is available for download; split or convert the original before upload.");
        else if(interrupted)setError("Recording was interrupted. Review and download captured audio before continuing.");
        else if(limited)setMessage("Recording stopped at the size safety limit. Download or upload this complete captured segment, then start the next segment.");
      };
      r.start(1000);setRecording("recording");
    }catch(e){stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;recorder.current=null;if(alive.current){setRecording("idle");setError(e instanceof Error?e.message:"Microphone unavailable.");}}
  }
  async function call(action:string,payload:object={},success="Saved."){
    setBusy(true);setError("");setMessage("");
    try{
      const r=action==="open"
        ? await fetch("/api/vision/meetings?meetingId="+encodeURIComponent((payload as {meetingId?:string}).meetingId||meeting?.id||""),{cache:"no-store"})
        : await fetch("/api/vision/meetings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,meetingId:meeting?.id,ministryKey,...payload})});
      const d=await r.json();if(!r.ok)throw Error(d.error||"Unable to save.");
      if(d.capabilities)setCapabilities(d.capabilities);
      if(d.continuity) setContinuity(d.continuity);
      else if(action==="open"||action==="create") setContinuity({decisions:[],outstanding:[]});
      const m:Meeting=d.meeting;setMeeting(m);
      if(["open","create","save-notes"].includes(action)){setMinutes(m.minutes);setTranscript(m.transcript);}
      if(["generate-minutes-draft","approve-minutes","request-transcription","analyze-transcript","recover-processing"].includes(action)){setMinutes(m.minutes);setTranscript(m.transcript);}
      if(action==="create"){setList(prev=>[{id:m.id,title:m.title,meetingOn:m.meetingOn,ministryKey:m.ministryKey},...prev]);setTitle("");}
      if(action==="draft-action")setDraft(blank);
      setMessage(d.approvalInvalidated ? `${success} Prior approval was invalidated and must be re-approved before releasing more action steps.` : success);
    }catch(e){setError(e instanceof Error?e.message:"Unable to save.");}finally{setBusy(false);}
  }
  async function runTranscription(resume:boolean){
    if(!meeting || busy || dirty || !capabilities.aiReady || !consent)return;
    const meetingId=meeting.id;
    let current=meeting;
    setBusy(true);setError("");setMessage("");
    try{
      async function step(action:string,payload:object){
        const r=await fetch("/api/vision/meetings",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({action,meetingId,...payload}),
        });
        const d=await r.json().catch(()=>null);
        if(!r.ok||!d?.meeting)throw Error(d?.error||"Unable to continue transcription. Re-open the meeting to check saved progress.");
        current=d.meeting as Meeting;
        if(alive.current){
          setMeeting(current);if(d.capabilities)setCapabilities(d.capabilities);
          if(current.transcriptionJob){
            setMessage(`Saved ${current.transcriptionJob.completedParts} audio parts; ${current.transcriptionJob.completedRecordings} of ${current.transcriptionJob.totalRecordings} recordings complete.`);
          }else{
            setMinutes(current.minutes);setTranscript(current.transcript);
            setMessage("AI transcription and draft minutes generated for review."+(d.approvalInvalidated?" Prior approval was invalidated; re-approve before releasing more actions.":""));
          }
        }
      }
      if(!resume)await step("request-transcription",{allRecordings:true});
      // No background operation. If this page is left, stop sending more requests.
      // The current bounded request may finish; its private progress can be resumed.
      while(alive.current && current.transcriptionJob){
        await step("advance-transcription",{jobId:current.transcriptionJob.id});
      }
    }catch(e){
      if(alive.current){
        setError(e instanceof Error?e.message:"Transcription interrupted. Re-open the meeting and resume saved progress.");
        // A network timeout can occur after the server committed the part. Refresh
        // from the server, never assume the last submitted request was lost.
        try{
          const r=await fetch("/api/vision/meetings?meetingId="+encodeURIComponent(meetingId),{cache:"no-store"});
          if(r.ok&&alive.current){const d=await r.json();if(alive.current&&d.meeting){setMeeting(d.meeting);setMinutes(d.meeting.minutes);setTranscript(d.meeting.transcript);}}
        }catch{ /* Keep local approved notes; re-open manually if unavailable. */ }
      }
    }finally{if(alive.current)setBusy(false);}
  }
  async function directUploadRequest(meetingId:string, uploadId:string, action:string, payload:object={}){
    const response=await fetch("/api/vision/meetings/recordings",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({meetingId,uploadId,action,...payload}),
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok || !data)throw Error(data?.error||"Could not complete the private recording upload.");
    return data;
  }
  async function recoverUpload(item:PendingUpload, discard:boolean){
    if(!meeting || busy || !consent)return;
    const meetingId=meeting.id;
    if(discard&&!window.confirm("Discard this unfinished private upload? Keep a local copy of the recording first."))return;
    setBusy(true);setError("");setMessage("");
    try {
      await directUploadRequest(meetingId,item.id,discard?"discard-upload":"complete-upload");
      if(uploadAttempt.current?.id===item.id){if(!discard&&audio&&uploadAttempt.current.audioUrl===audio.url)setUploadedAudio({meetingId,audioUrl:audio.url});uploadAttempt.current=null;}
      await call("open",{meetingId},discard?"Unfinished upload discarded.":"Recording uploaded to secure meeting storage.");
    }catch(e){setError(e instanceof Error?e.message:"Unable to complete the private upload.");}
    finally{await loadPendingUploads(meetingId);setBusy(false);}
  }
  async function uploadRecording(){
    if(!meeting || !audio || (uploadedAudio?.meetingId===meeting.id && uploadedAudio.audioUrl===audio.url)) return;
    const meetingId=meeting.id;
    setBusy(true);setError("");setMessage("");
    try{
      const blob=await fetch(audio.url).then(r=>r.blob());
      const file = new File([blob], audio.name || "meeting-audio.webm", { type: blob.type || "audio/webm" });
      if(!validRecording(file))throw Error("Choose a supported audio file of up to 100 MiB.");
      if(file.size<=MAX_INLINE_RECORDING_BYTES){
        const form=new FormData();
        form.append("meetingId",meetingId);
        form.append("audio",file);
        const r=await fetch("/api/vision/meetings/recordings",{method:"POST",body:form});
        const d=await r.json().catch(()=>null);
        if(!r.ok) throw Error(d?.error||"Could not upload recording.");
      }else{
        const contentType=file.type.split(";")[0]!.trim().toLowerCase();
        let attempt=uploadAttempt.current;
        if(!attempt||attempt.meetingId!==meetingId||attempt.audioUrl!==audio.url){
          const previous=pendingUploads[0];
          if(previous){
            if(previous.source===DIRECT_RECORDING_CLEANUP)throw Error("Finish discarding the unfinished upload before starting another.");
            if(previous.fileName!==file.name || previous.contentType!==contentType || previous.byteLength!==file.size ||
              !window.confirm("Retry the unfinished upload with this original recording?"))throw Error("Finish or discard the unfinished upload before starting a different recording.");
            attempt={meetingId,audioUrl:audio.url,id:previous.id};
          }else attempt={meetingId,audioUrl:audio.url,id:crypto.randomUUID()};
          uploadAttempt.current=attempt;
        }
        const started=await directUploadRequest(meetingId,attempt.id,"start-upload",{fileName:file.name,contentType,byteLength:file.size});
        if(!started.completed){
          if(!started.uploaded){
            if(typeof started.clientToken!=="string"||typeof started.pathname!=="string")throw Error("Private upload authorization was unavailable.");
            const {put}=await import("@vercel/blob/client");
            try{
              await put(started.pathname,file,{access:"private",token:started.clientToken,contentType,multipart:true,
                onUploadProgress:({percentage})=>setMessage("Uploading privately: "+Math.round(percentage)+"%")});
            }catch{throw Error("The private upload was interrupted. Keep the original recording and retry it; no incomplete recording was submitted.");}
          }
          await directUploadRequest(meetingId,attempt.id,"complete-upload");
        }
        uploadAttempt.current=null;
      }
      setUploadedAudio({meetingId,audioUrl:audio.url});
      await call("open",{meetingId},"Recording uploaded to secure meeting storage.");
    }catch(e){setError(e instanceof Error?e.message:"Could not upload recording.");setMessage("");}
    finally{await loadPendingUploads(meetingId);setBusy(false);}
  }
  async function importMeetingContent(){
    if(!meeting) return;
    if(!importText.trim() && !importFile){setError("Paste transcript/action text or choose a file.");return;}
    setBusy(true);setError("");setMessage("");
    try{
      const form=new FormData();
      form.append("meetingId",meeting.id);
      form.append("mode",importMode);
      form.append("sourcePlatform",importSource);
      form.append("sourceLabel",importSource==="zoom"?"Zoom import":importSource==="microsoft-teams"?"Microsoft Teams import":"Manual import");
      if(importText.trim()) form.append("text",importText);
      if(importFile) form.append("file",importFile);
      const r=await fetch("/api/vision/meetings/imports",{method:"POST",body:form});
      const d=await r.json();
      if(!r.ok) throw Error(d.error||"Import failed.");
      if(importMode==="actions"){
        setImportedActions(d.actionItems || []);
        setMessage("Action items imported as editable draft suggestions.");
      }else{
        setImportedActions([]);
        setImportText("");
        setImportFile(null);
        setMessage("Transcript import saved. Review and run AI analysis when ready.");
        await call("open",{meetingId:meeting.id},"Meeting opened.");
      }
    }catch(e){setError(e instanceof Error?e.message:"Import failed.");}
    finally{setBusy(false);}
  }
  async function applyImportedAction(actionItem:{title:string;detail:string;suggestedOwnerName:string;suggestedDueDate:string;ministryKey:string;priority:string}){
    const plan = plans.find((p)=>p.ministryKey===actionItem.ministryKey) || plans.find((p)=>p.ministryKey===meeting?.ministryKey) || plans[0];
    if(!plan || !plan.leaders.length){setError("No assigned leaders are available for this ministry."); return;}
    const assignee = plan.leaders.find((l)=>l.name.toLowerCase()===actionItem.suggestedOwnerName.toLowerCase()) || plan.leaders[0];
    const dueOn = /^\d{4}-\d{2}-\d{2}$/.test(actionItem.suggestedDueDate) ? actionItem.suggestedDueDate : date;
    await call("draft-action",{
      planId: plan.id,
      assigneeId: assignee.id,
      title: actionItem.title,
      description: actionItem.detail,
      dueOn,
      sourceRef: `Imported ${importSource}`,
      priority: actionItem.priority,
    },"Imported action drafted for review.");
  }
  const plan=plans.find(p=>p.id===draft.planId);
  const filteredMeetings=list.filter((item)=>{
    if(libraryQuery.trim() && !`${item.title} ${item.ministryKey}`.toLowerCase().includes(libraryQuery.trim().toLowerCase())) return false;
    if(libraryMinistry!=="all" && item.ministryKey!==libraryMinistry) return false;
    if(librarySource!=="all" && (item.sourcePlatform || "native")!==librarySource) return false;
    if(libraryApproval==="approved" && !item.approvedAt) return false;
    if(libraryApproval==="draft" && item.approvedAt) return false;
    return true;
  });
  const meetingMetrics = {
    total: list.length,
    pendingApproval: list.filter((item) => !item.approvedAt).length,
    overdueActions: list.reduce((sum, item) => sum + (item.actionSummary?.overdue || 0), 0),
    openActions: list.reduce((sum, item) => sum + (item.actionSummary?.open || 0), 0),
  };
  return <div className="space-y-5">
    <header className="rounded-xl border border-current/20 bg-[#f7f3ea] p-4 dark:bg-slate-900">
      <h1 className="text-2xl font-bold">Meeting Library &amp; Action Releases</h1>
      <p className="text-sm opacity-75">{isOwner ? "Senior Pastor workspace" : "Authorized ministry workspace"} · 2027 Vision</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <article className="rounded-lg border border-current/20 bg-white p-2 dark:bg-slate-800"><p className="text-xs opacity-70">Meetings</p><p className="text-lg font-bold">{meetingMetrics.total}</p></article>
        <article className="rounded-lg border border-current/20 bg-white p-2 dark:bg-slate-800"><p className="text-xs opacity-70">Pending approval</p><p className="text-lg font-bold">{meetingMetrics.pendingApproval}</p></article>
        <article className="rounded-lg border border-current/20 bg-white p-2 dark:bg-slate-800"><p className="text-xs opacity-70">Open actions</p><p className="text-lg font-bold">{meetingMetrics.openActions}</p></article>
        <article className="rounded-lg border border-current/20 bg-white p-2 dark:bg-slate-800"><p className="text-xs opacity-70">Overdue actions</p><p className="text-lg font-bold">{meetingMetrics.overdueActions}</p></article>
      </div>
    </header>
    {error&&<p role="alert" className="border border-red-700/40 rounded-lg p-3">{error}</p>}{message&&<p role="status">{message}</p>}
    <section className={panel}><h2 className="text-lg font-semibold">Meeting library</h2>
      <p className="text-sm opacity-75">Search and filter by ministry, source, approval state, and action progress.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-sm">Search meetings<input className={field} value={libraryQuery} onChange={e=>setLibraryQuery(e.target.value)} placeholder="Title or ministry"/></label>
        <label className="block text-sm">Ministry filter<select className={field} value={libraryMinistry} onChange={e=>setLibraryMinistry(e.target.value)}><option value="all">All ministries</option>{[...new Set(list.map(item=>item.ministryKey))].sort().map(key=><option key={key} value={key}>{key}</option>)}</select></label>
        <label className="block text-sm">Source platform<select className={field} value={librarySource} onChange={e=>setLibrarySource(e.target.value)}><option value="all">All sources</option><option value="native">Native recording</option><option value="microsoft-teams">Microsoft Teams</option><option value="zoom">Zoom</option><option value="text">Text transcript</option><option value="document">Document import</option><option value="pasted">Pasted transcript</option></select></label>
        <label className="block text-sm">Approval status<select className={field} value={libraryApproval} onChange={e=>setLibraryApproval(e.target.value)}><option value="all">All</option><option value="approved">Approved</option><option value="draft">Pending approval</option></select></label>
      </div>
      <label className="block text-sm">Open meeting<select className={field} value={meeting?.id||""} disabled={busy||recording!=="idle"} onChange={e=>{if(!dirty||window.confirm("Discard unsaved notes?"))void call("open",{meetingId:e.target.value},"Meeting opened.");}}><option value="" disabled>Select meeting</option>{filteredMeetings.map(m=><option key={m.id} value={m.id}>{dateLabel(m.meetingOn)} — {m.title} ({m.ministryKey}) · {(m.sourcePlatform||"native")} · {m.actionSummary ? `${m.actionSummary.released}/${m.actionSummary.total} actions released` : "no actions"}</option>)}</select></label>
      <div className="max-h-72 space-y-2 overflow-auto rounded-lg border border-current/20 p-2">
        {filteredMeetings.length === 0 && <p className="text-sm opacity-70">No meetings match the selected filters.</p>}
        {filteredMeetings.map((item) => <button key={item.id} type="button" className="w-full rounded-lg border border-current/20 p-3 text-left hover:bg-black/5 dark:hover:bg-white/5" disabled={busy||recording!=="idle"} onClick={()=>{if(!dirty||window.confirm("Discard unsaved notes?"))void call("open",{meetingId:item.id},"Meeting opened.");}}>
          <p className="text-sm font-semibold">{item.title}</p>
          <p className="text-xs opacity-75">{dateLabel(item.meetingOn)} · {item.ministryKey} · {(item.sourcePlatform || "native")} / {(item.sourceFormat || "manual")}</p>
          <p className="text-xs opacity-75">{item.actionSummary ? `${item.actionSummary.overdue} overdue · ${item.actionSummary.open} open · ${item.actionSummary.released} released` : "No action summary"}</p>
        </button>)}
      </div>
    </section>
    <section className={panel}><h2 className="text-lg font-semibold">Create focused meeting</h2>
      <p className="text-sm opacity-75">Start a ministry meeting with explicit consent before any recording, upload, or transcription workflow.</p>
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
      {audio&&<div className="space-y-2">{recordingNeedsTranscriptionPreparation(audio)&&<p className="text-sm">This compressed file exceeds the current AI transcription size limit. Keep the original and split or convert it to supported WAV segments before requesting AI transcription; it can still be stored privately if within 100 MiB.</p>}<audio controls className="w-full" src={audio.url}/><div className="flex gap-2 flex-wrap"><a className={btn} href={audio.url} download={audio.name}>Download audio</a><button className={btn} disabled={recording!=="idle"} onClick={()=>{if(url.current)URL.revokeObjectURL(url.current);url.current=null;setAudio(null);}}>Remove audio</button></div></div>}
      <p className="text-xs opacity-70">For long meetings, keep a local copy and upload sequential audio segments in order. Recording stops before the storage limit when possible; no captured chunk is discarded.</p>
    </section>
    {meeting && <section className={panel}><h2 className="text-lg font-semibold">Unified meeting import</h2>
      <p className="text-sm opacity-75">Import Microsoft Teams or Zoom exports, TXT/VTT/SRT/DOCX/PDF files, or pasted transcript/action summaries without requiring audio processing.</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-sm">Source platform<select className={field} value={importSource} onChange={e=>setImportSource(e.target.value)}><option value="pasted">Pasted / manual</option><option value="microsoft-teams">Microsoft Teams</option><option value="zoom">Zoom</option><option value="text">TXT or subtitle export</option><option value="document">DOCX / PDF</option></select></label>
        <label className="text-sm">Import mode<select className={field} value={importMode} onChange={e=>setImportMode(e.target.value as "transcript"|"actions")}><option value="transcript">Transcript / summary</option><option value="actions">Action items only</option></select></label>
        <label className="text-sm">Optional file<input className={field} type="file" accept=".txt,.md,.vtt,.srt,.docx,.pdf,text/plain,text/vtt,application/x-subrip,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e=>setImportFile(e.target.files?.[0] || null)} /></label>
      </div>
      <label className="block text-sm">{importMode==="actions"?"Paste action export":"Paste transcript or summary"}<textarea className={field} rows={5} value={importText} maxLength={180000} onChange={e=>setImportText(e.target.value)} placeholder={importMode==="actions"?"- Action: ... Owner: ... Due: YYYY-MM-DD":"Paste transcript text if you are not uploading a file."}/></label>
      <div className="flex flex-wrap gap-2">
        <button className={btn} disabled={busy||(!importText.trim()&&!importFile)} onClick={()=>void importMeetingContent()}>{importMode==="actions"?"Import actions":"Import transcript"}</button>
        {importMode==="transcript" && <button className={btn} disabled={busy||dirty||!capabilities.aiReady||!(meeting.transcript||importText.trim())||isMeetingProcessing(meeting)} onClick={()=>void call("analyze-transcript",{transcript: importText.trim() || meeting.transcript},"AI draft analysis generated.")}>Analyze imported transcript with Ask Shepherd</button>}
      </div>
      {importedActions.length>0 && <div className="space-y-2">
        <p className="text-sm font-semibold">Imported action suggestions ({importedActions.length})</p>
        <div className="space-y-2 max-h-72 overflow-auto">{importedActions.map((item,idx)=><article key={idx} className="rounded-lg border border-current/20 p-3 text-sm">
          <p className="font-semibold">{item.title}</p>
          <p className="opacity-75">{item.detail}</p>
          <p className="text-xs opacity-70">Owner: {item.suggestedOwnerName || "unassigned"} · Due: {item.suggestedDueDate || "not set"} · Ministry: {item.ministryKey || "meeting ministry"}</p>
          <button className={btn + " mt-2"} disabled={busy} onClick={()=>void applyImportedAction(item)}>Draft into workspace assignment</button>
        </article>)}</div>
      </div>}
    </section>}
    {meeting&&<><section className={panel}><h2 className="text-lg font-semibold">{meeting.title}</h2><p className="text-sm opacity-75">{dateLabel(meeting.meetingOn)} · {meeting.ministryKey} · source {(meeting.sourcePlatform||"native")} / {(meeting.sourceFormat||"manual")}</p>
      {(continuity.decisions.length>0 || continuity.outstanding.length>0) && <details className="rounded-lg border border-current/20 p-3"><summary className="cursor-pointer font-semibold">Start-with-briefing for this ministry</summary>
        {continuity.decisions.length>0 && <div className="pt-2"><p className="text-sm font-semibold">Previous decisions</p><ul className="list-disc pl-5 text-sm">{continuity.decisions.map((item,idx)=><li key={idx}>{item}</li>)}</ul></div>}
        {continuity.outstanding.length>0 && <div className="pt-2"><p className="text-sm font-semibold">Outstanding actions</p><ul className="list-disc pl-5 text-sm">{continuity.outstanding.map((item,idx)=><li key={idx}>{item.title} · due {dateLabel(item.dueOn)} · {item.status}</li>)}</ul></div>}
      </details>}
      <label className="block text-sm">Meeting minutes<textarea className={field} rows={6} value={minutes} maxLength={60000} readOnly={busy||isMeetingProcessing(meeting)} onChange={e=>setMinutes(e.target.value)}/></label>
      <details><summary className="cursor-pointer">Transcript (paste optional text)</summary><textarea aria-label="Transcript" className={field} rows={6} value={transcript} maxLength={150000} readOnly={busy||isMeetingProcessing(meeting)} onChange={e=>setTranscript(e.target.value)}/></details>
      <p className="text-xs opacity-70">Rule-based draft is deterministic only. Ask Shepherd analysis is a separate draft workflow and always requires pastoral review before release.</p>
      <div className="flex flex-wrap gap-2">
        <button className={btn} disabled={busy||!dirty} onClick={()=>void call("save-notes",{minutes,transcript},"Private notes saved.")}>Save notes</button>
        <button className={btn} disabled={busy||!transcript.trim()} onClick={()=>void call("generate-minutes-draft",{transcript},"Rule-based draft minutes generated for review.")}>Generate rule-based draft</button>
        <button className={btn} disabled={busy||dirty||!capabilities.storageReady||!consent||!audio||!validRecording(audio)||!meeting||isMeetingProcessing(meeting)||(uploadedAudio?.meetingId===meeting.id&&uploadedAudio.audioUrl===audio.url)} onClick={()=>void uploadRecording()}>Upload recording securely</button>
        <button className={btn} disabled={busy||dirty||!capabilities.aiReady||!consent||pendingUploads.length>0||meeting.recordings.length===0||isMeetingProcessing(meeting)} onClick={()=>void runTranscription(false)}>Run AI transcription</button>
        {isOwner && <button className={btn} disabled={busy||!minutes.trim()||Boolean(meeting.approvedAt)} onClick={()=>{if(window.confirm("Approve these minutes for release workflow?"))void call("approve-minutes",{},"Meeting minutes approved.");}}>{meeting.approvedAt ? "Minutes approved" : "Approve minutes"}</button>}
      </div>
      <p className="text-xs opacity-70">Recording: {meeting.recordingStatus} · Transcript: {meeting.transcriptStatus} · Minutes: {meeting.minutesStatus}</p>
      {meeting.transcriptionJob && <div className="space-y-2 rounded-lg border border-current/20 p-3"><p className="text-sm font-semibold">Transcription progress</p><p className="text-sm" role="status">{meeting.transcriptionJob.completedRecordings} of {meeting.transcriptionJob.totalRecordings} recordings complete · {meeting.transcriptionJob.completedParts} audio parts saved{meeting.transcriptionJob.readyForAnalysis?" · Ready to generate draft minutes":""}.</p><p className="text-xs opacity-75">Progress is private and unpublished. You can leave this page and resume later; prior minutes and approvals remain until the complete draft is ready.</p><div className="flex flex-wrap gap-2"><button className={btn} disabled={busy||dirty||!consent||!capabilities.aiReady||Boolean(meeting.transcriptionJob.leaseAt&&Date.now()-Date.parse(meeting.transcriptionJob.leaseAt)<MEETING_PROCESSING_RECOVERY_MS)} onClick={()=>void runTranscription(true)}>Resume transcription</button><button className={btn} disabled={busy||dirty||Boolean(meeting.transcriptionJob.leaseAt&&Date.now()-Date.parse(meeting.transcriptionJob.leaseAt)<MEETING_PROCESSING_RECOVERY_MS)} onClick={()=>{if(window.confirm("Discard unpublished transcription progress? Existing recordings, notes and approvals are kept."))void call("discard-transcription",{jobId:meeting.transcriptionJob?.id,confirm:true},"Transcription progress discarded. Existing recordings and notes retained.");}}>Discard progress</button><button className={btn} disabled={busy||dirty} onClick={()=>void call("open",{meetingId:meeting.id},"Meeting refreshed.")}>Refresh progress</button></div></div>}
      {isMeetingProcessing(meeting) && !meeting.transcriptionJob && <div className="space-y-2"><p className="text-sm">Processing in progress. Re-open the meeting to refresh. If a previous run was interrupted, recovery is available after 15 minutes; recordings and reviewed notes are retained.</p><button className={btn} disabled={busy||dirty} onClick={()=>{if(window.confirm("Recover an interrupted meeting processing run? Existing recordings, notes and approvals will not be removed."))void call("recover-processing",{},"Interrupted processing recovered. Retry the complete recording when ready.");}}>Recover interrupted processing</button></div>}
      {pendingUploads.length>0 && <div className="space-y-2 rounded-lg border border-current/20 p-3"><p className="text-sm font-semibold">Unfinished private upload</p>{pendingUploads.map(item=><div key={item.id} className="space-y-2"><p className="break-words text-sm">{item.fileName} · {(item.byteLength/1024/1024).toFixed(1)} MB</p><p className="text-xs opacity-75">{item.source===DIRECT_RECORDING_CLEANUP?"Private cleanup is pending. Retry discard; it cannot be submitted for transcription.":"Retry with the original file, finish an already uploaded recording, or discard after its upload authorization expires."}</p><div className="flex flex-wrap gap-2">{item.source!==DIRECT_RECORDING_CLEANUP&&<button className={btn} disabled={busy||dirty||!consent} onClick={()=>void recoverUpload(item,false)}>Finish upload</button>}<button className={btn} disabled={busy||!consent} onClick={()=>void recoverUpload(item,true)}>Discard unfinished upload</button></div></div>)}</div>}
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
