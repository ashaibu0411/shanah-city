"use client";

import { CHURCH_DIGITAL_CONTACT } from "@/lib/communications/church-contact";
import { isNativeAppPlatform, openExternalUrl } from "@/lib/native-app";

export type ChurchContactOpenResult = "external" | "shared" | "downloaded" | "cancelled" | "failed";

function appleHandheld() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

function installedApp() {
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || navigatorWithStandalone.standalone === true;
}

/** Hand the vCard to the phone. The contact is saved only after the person confirms. */
export async function openChurchContact(): Promise<ChurchContactOpenResult> {
  const path = CHURCH_DIGITAL_CONTACT.downloadPath;
  const absolute = new URL(path, window.location.origin).href;

  if (isNativeAppPlatform()) {
    await openExternalUrl(absolute);
    return "external";
  }

  if (appleHandheld() && installedApp()) {
    window.open(absolute, "_blank", "noopener,noreferrer");
    return "external";
  }

  if (appleHandheld()) {
    window.location.assign(path);
    return "external";
  }

  try {
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) return "failed";
    const blob = await response.blob();
    const file = new File([blob], CHURCH_DIGITAL_CONTACT.fileName, { type: "text/vcard" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: CHURCH_DIGITAL_CONTACT.name });
      return "shared";
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
  }

  const link = document.createElement("a");
  link.href = path;
  link.download = CHURCH_DIGITAL_CONTACT.fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return "downloaded";
}

export function churchContactStatus(result: ChurchContactOpenResult) {
  if (result === "external") {
    return "Your phone is opening SHANAH CITY. Choose Add Contact, then confirm. It is not saved until you do.";
  }
  if (result === "shared") {
    return "Choose Contacts, then confirm the save. It is not saved until you do.";
  }
  if (result === "downloaded") {
    return "SHANAH-CITY.vcf downloaded. Open that file and confirm the save in your contacts app.";
  }
  if (result === "cancelled") return "The contact was not saved.";
  return "The contact file could not be opened. Use Download Contact, then open SHANAH-CITY.vcf.";
}
