# Devotional Audio V2 — device vs browser verification

| Test | Browser / Playwright | Physical iPhone | Physical Android | Notes |
|------|----------------------|-----------------|------------------|-------|
| Read / Listen toggle | ✅ Simulated | Recommended | Recommended | |
| Uploaded audio seek ±15s | ✅ With Blob smoke + local stream | Recommended | Recommended | |
| Shared Shanah media mini-player | ✅ Partial | Recommended | Recommended | |
| Device TTS fallback | ✅ Chromium speech | Native voice quality differs | |
| Microphone record in Studio | ⚠️ Requires HTTPS + permission UI | **Required** | **Required** | |
| Background playback | ⚠️ Tab background only | **Required** | **Required** | Capacitor bridge on native |
| Lock-screen controls | ❌ Not in browser | **Required** | **Required** | |
| Bluetooth / headphones | ❌ | **Required** | **Required** | |
| Offline download persistence | ⚠️ IndexedDB + static offline page | **Required** cold start | WebView may evict |
| Draft recording privacy | ✅ API auth tests in CI | Spot-check | Unpublished audio 404 for members |

**AI narration:** disabled until owner approves voice + billing (`DEVOTION_NARRATION_ENABLED` unset).