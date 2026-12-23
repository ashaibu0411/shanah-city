import assert from "node:assert/strict";
import {
  CAPTURE_SOFT_LIMIT_BYTES, MAX_RECORDING_BYTES, CAPTURE_TARGET_BITS_PER_SECOND, MAX_TRANSCRIPTION_BYTES, recordingNeedsTranscriptionPreparation,
  DIRECT_RECORDING_PENDING, DIRECT_RECORDING_CLEANUP, DIRECT_RECORDING_UNPUBLISHED,
  MEETING_PROCESSING_RECOVERY_MS, PENDING_UPLOAD_CLEANUP_MS,
  captureChunk, canRecoverMeetingProcessing, ownsMeetingProcessing, pendingUploadCleanupAction,
} from "../src/lib/vision-meeting-policy";

const chunks: Array<{size:number;label:string}> = [];
const before = {size:CAPTURE_SOFT_LIMIT_BYTES-1,label:"before"};
const boundary = {size:5,label:"boundary"};
// Simulate a browser that emits the final media chunk only after stop().
const final = {size:MAX_RECORDING_BYTES-CAPTURE_SOFT_LIMIT_BYTES+200,label:"final"};
let result=captureChunk(chunks,0,before);
assert(!result.shouldStop);
result=captureChunk(chunks,result.total,boundary);
assert(result.shouldStop);
result=captureChunk(chunks,result.total,final);
assert(result.total>MAX_RECORDING_BYTES);
assert.deepEqual(chunks,[before,boundary,final]);
assert.equal(captureChunk(chunks,result.total,{size:0,label:"empty"}).total,result.total);
assert.equal(chunks.length,3);
// Target bitrate permits two hours below the provider cap if honored by the browser.
assert(CAPTURE_TARGET_BITS_PER_SECOND*2*60*60/8*1.1 < MAX_TRANSCRIPTION_BYTES);
assert(recordingNeedsTranscriptionPreparation({size:MAX_TRANSCRIPTION_BYTES+1,type:"audio/webm;codecs=opus"}));
assert(!recordingNeedsTranscriptionPreparation({size:MAX_TRANSCRIPTION_BYTES,type:"audio/webm"}));
assert(!recordingNeedsTranscriptionPreparation({size:MAX_TRANSCRIPTION_BYTES+1,type:"audio/wav"}));
assert(DIRECT_RECORDING_UNPUBLISHED.includes(DIRECT_RECORDING_PENDING));
assert(DIRECT_RECORDING_UNPUBLISHED.includes(DIRECT_RECORDING_CLEANUP));

const now=Date.parse("2026-12-23T10:00:00Z");
const lease=new Date(now-MEETING_PROCESSING_RECOVERY_MS);
const running={transcriptStatus:"processing",recordingStatus:"processing",updatedAt:lease};
assert(ownsMeetingProcessing(running,lease));
assert(!canRecoverMeetingProcessing(running,now-1));
assert(canRecoverMeetingProcessing(running,now));
const recovered={...running,transcriptStatus:"reviewed",recordingStatus:"uploaded",updatedAt:new Date(now)};
assert(!ownsMeetingProcessing(recovered,lease));
assert(!canRecoverMeetingProcessing(recovered,now));
const newWorker={...running,updatedAt:new Date(now+1000)};
assert(!ownsMeetingProcessing(newWorker,lease));
assert(ownsMeetingProcessing(newWorker,newWorker.updatedAt));
assert(!ownsMeetingProcessing(null,lease));

const retentionMs=90*24*60*60*1000;
const young=new Date(now-PENDING_UPLOAD_CLEANUP_MS+1);
const old=new Date(now-PENDING_UPLOAD_CLEANUP_MS);
const expired=new Date(now-retentionMs);
for(const blob of ["ready","missing","mismatch"] as const) assert.equal(pendingUploadCleanupAction({createdAt:young,now,retentionMs,blob}),"retain");
assert.equal(pendingUploadCleanupAction({createdAt:old,now,retentionMs,blob:"missing"}),"remove-empty");
assert.equal(pendingUploadCleanupAction({createdAt:old,now,retentionMs,blob:"ready"}),"retain");
assert.equal(pendingUploadCleanupAction({createdAt:expired,now,retentionMs,blob:"ready"}),"remove-expired-object");
assert.equal(pendingUploadCleanupAction({createdAt:expired,now,retentionMs,blob:"mismatch"}),"retain");
console.log("vision-meeting-recovery-policy.test.ts OK (synthetic capture, stale lease and retention decisions)");
