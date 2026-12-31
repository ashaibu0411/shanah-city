"use client";

import { useEffect, useState } from "react";
import { getNativePlatform } from "@/lib/native-app";
import { featuredInvitation, featuredSmsHref, featuredWhatsAppHref } from "@/lib/featured-campaign";
import styles from "./featured.module.css";

export function FeaturedShareActions() {
  const [smsHref, setSmsHref] = useState(featuredSmsHref());
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const appleMobile = getNativePlatform() === "ios" ||
      /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setSmsHref(featuredSmsHref(appleMobile));
  }, []);

  async function copyInvitation() {
    try {
      await navigator.clipboard.writeText(featuredInvitation);
      setFeedback("Invitation copied. Paste it in your own message.");
    } catch {
      setFeedback("Copy unavailable. Open Preview the invitation to select and copy the text.");
    }
  }

  return (
    <section className={styles.share} aria-labelledby="featured-share-title">
      <h2 id="featured-share-title">Share the vision.</h2>
      <p>Invite friends and family to take part in the $100 challenge, or give any amount they choose.</p>
      <div className={styles.shareActions}>
        <a className={styles.whatsapp} href={featuredWhatsAppHref} target="_blank" rel="noopener noreferrer">
          Share on WhatsApp <span aria-hidden="true">↗</span>
        </a>
        <a className={styles.text} href={smsHref}>
          Share by text message <span aria-hidden="true">↗</span>
        </a>
        <button className={styles.copy} type="button" onClick={copyInvitation}>Copy invitation</button>
      </div>
      <p className={styles.shareNote}>You choose who receives the message and send it yourself. Nothing is sent automatically.</p>
      <details className={styles.preview}>
        <summary>Preview the invitation</summary>
        <p>{featuredInvitation}</p>
      </details>
      <p role="status" className={styles.feedback}>{feedback}</p>
    </section>
  );
}
