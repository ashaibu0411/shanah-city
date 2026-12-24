import assert from "node:assert/strict";
import { getPayloadFromClientToken } from "@vercel/blob/client";
import { MAX_INLINE_RECORDING_BYTES, MAX_RECORDING_BYTES } from "../src/lib/vision-meeting-policy";
import {
  directRecordingId, directRecordingPath, directRecordingRef, validatedDirectRecordingPath, matchingPrivateBlob,
  matchingUploadMetadata, recordingUploadMetadata, meetingUploadDenial,
} from "../src/lib/vision-meeting-upload-policy";
import { createDirectVisionMeetingUploadToken, isDirectVisionMeetingUploadConfigured } from "../src/lib/vision-meeting-private-storage";

async function main() {
  const id = "a23a4567-e89b-42d3-a456-426614174000";
  assert(directRecordingId(id));
  assert(!directRecordingId("../private/audio.wav"));
  const metadata = recordingUploadMetadata({fileName:"synthetic.webm",contentType:"audio/webm;codecs=opus",byteLength:MAX_RECORDING_BYTES});
  assert(metadata);
  assert.equal(metadata.contentType,"audio/webm");
  assert.equal(recordingUploadMetadata({...metadata,byteLength:0}),null);
  assert.equal(recordingUploadMetadata({...metadata,byteLength:MAX_RECORDING_BYTES+1}),null);
  assert.equal(recordingUploadMetadata({...metadata,byteLength:1.5}),null);
  assert.equal(recordingUploadMetadata({...metadata,contentType:"application/octet-stream"}),null);
  assert.equal(recordingUploadMetadata({...metadata,contentType:"text/html"}),null);
  assert.equal(recordingUploadMetadata({...metadata,fileName:"x".repeat(121)}),null);
  assert(MAX_INLINE_RECORDING_BYTES < 4_500_000);
  assert(matchingUploadMetadata(metadata,{...metadata}));
  assert(!matchingUploadMetadata(metadata,{...metadata,byteLength:metadata.byteLength-1}));
  const nonce="8d8f4567-e89b-42d3-a456-426614174001";
  const otherNonce="8d8f4567-e89b-42d3-a456-426614174002";
  const path=directRecordingPath(id, metadata.contentType, nonce);
  const storageRef=directRecordingRef(id,metadata.contentType,nonce);
  assert.equal(path,"vision/private/meetings/direct/"+id+"-"+nonce+".webm");
  assert.equal(storageRef,"private://vision-meetings/"+path);
  assert.equal(validatedDirectRecordingPath({id,contentType:metadata.contentType,storageRef}),path);
  assert.equal(validatedDirectRecordingPath({id,contentType:metadata.contentType,storageRef:storageRef+"/other"}),null);
  assert.equal(validatedDirectRecordingPath({id,contentType:"audio/mpeg",storageRef}),null);
  assert.notEqual(directRecordingPath(id,metadata.contentType,otherNonce),path);
  const expected={path,storeId:"syntheticstore",contentType:metadata.contentType,byteLength:metadata.byteLength};
  const blob={pathname:path,size:metadata.byteLength,contentType:metadata.contentType,url:"https://syntheticstore.private.blob.vercel-storage.com/"+path};
  assert(matchingPrivateBlob(blob,expected));
  assert(!matchingPrivateBlob({...blob,size:blob.size-1},expected));
  assert(!matchingPrivateBlob({...blob,url:blob.url.replace(".private.",".public.")},expected));
  assert(!matchingPrivateBlob({...blob,url:blob.url.replace("syntheticstore","otherstore")},expected));
  assert(!matchingPrivateBlob({...blob,pathname:path+"/other"},expected));
  assert(!matchingPrivateBlob({...blob,contentType:"audio/mpeg"},expected));
  assert(!matchingPrivateBlob({...blob,url:blob.url+"/other"},expected));

  const meeting = { id: "synthetic", createdById: "creator", participants: [{userId:"participant"}], ministryKey:"worship",
    consentConfirmedAt:new Date("2026-12-22"),transcriptStatus:"draft",recordingStatus:"uploaded" };
  const assigned=new Set(["worship"]);
  assert.equal(meetingUploadDenial(meeting,"participant",false,assigned),null);
  assert.equal(meetingUploadDenial(meeting,"creator",false,assigned),null);
  assert.equal(meetingUploadDenial(meeting,"uninvited",false,assigned)?.status,403);
  assert.equal(meetingUploadDenial(meeting,"participant",false,new Set())?.status,403);
  assert.equal(meetingUploadDenial({...meeting,ministryKey:"cares"},"participant",false,new Set(["cares"]))?.status,403);
  assert.equal(meetingUploadDenial(meeting,"pastor",true,new Set()),null);
  assert.equal(meetingUploadDenial({...meeting,consentConfirmedAt:null},"pastor",true,new Set())?.status,409);
  assert.equal(meetingUploadDenial({...meeting,transcriptStatus:"processing"},"pastor",true,new Set())?.status,409);
  assert.equal(meetingUploadDenial(null,"pastor",true,new Set())?.status,404);

  // SDK token signing is local; these credentials are deliberately fake and
  // never used for a network request. The actual SDK decodes constrained scope.
  const keys=["VISION_MEETING_BLOB_READ_WRITE_TOKEN","VISION_MEETING_BLOB_STORE_ID"] as const;
  const saved=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
  try {
    process.env.VISION_MEETING_BLOB_READ_WRITE_TOKEN="vercel_blob_rw_syntheticstore_testonly";
    process.env.VISION_MEETING_BLOB_STORE_ID="store_otherstore";
    assert(!isDirectVisionMeetingUploadConfigured());
    await assert.rejects(createDirectVisionMeetingUploadToken({id,...metadata,storageRef,validUntil:Date.now()+60_000}),/Dedicated private/);
    process.env.VISION_MEETING_BLOB_STORE_ID="store_syntheticstore";
    assert(isDirectVisionMeetingUploadConfigured());
    const validUntil=Date.now()+60_000;
    const result=await createDirectVisionMeetingUploadToken({id,...metadata,storageRef,validUntil});
    assert.equal(result.pathname,path);
    const decoded=getPayloadFromClientToken(result.clientToken);
    assert.equal(decoded.pathname,path);
    assert.deepEqual(decoded.allowedContentTypes,["audio/webm"]);
    assert.equal(decoded.maximumSizeInBytes,MAX_RECORDING_BYTES);
    assert.equal(decoded.validUntil,validUntil);
    assert.equal(decoded.allowOverwrite,false);
    assert.equal(decoded.addRandomSuffix,false);
  } finally {
    for(const key of keys){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}
  }
  console.log("vision-meeting-upload-policy.test.ts OK (local token signing; no network)");
}
main().catch(error=>{console.error(error);process.exitCode=1;});
