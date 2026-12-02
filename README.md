# PocketSwap

A phone-first, static Progressive Web App for a deliberately simple tracked-cutout overlay effect. It uses MediaPipe Tasks Vision in the browser; there is no application backend, cloud GPU, or per-generation API.

## What it does

- Select a local video from iPhone Photos/Files or desktop.
- Select a replacement image.
- Optionally attempts person-background removal on the replacement image.
- Runs MediaPipe Pose Landmarker locally in the browser and uses its person segmentation mask to clip the replacement cutout to the tracked subject silhouette.
- Preview and record the canvas output using the browser's MediaRecorder API.

## Important limitations

This is an experimental MVP, not Viggle. It does not synthesize missing body parts, rotate a flat image in 3D, reconstruct occluded backgrounds, or guarantee stable tracking through cuts/occlusions. A single still image clipped to a moving silhouette can look like a moving sticker.

**TikTok URLs:** Safari web pages cannot reliably fetch arbitrary TikTok video files because of login, CORS, DRM, and platform restrictions. The URL field opens the TikTok page; save/download the clip when the creator permits it, then import the saved video from Photos or Files. Do not use this app to bypass creator download settings.

**iPhone export:** Browser support for MediaRecorder codecs varies by iOS version. The app chooses a supported MP4 or WebM recording format. If Safari cannot record a canvas stream on your device, export will fail; use a current iOS/Safari version. Keep Safari open and prevent the phone from sleeping while rendering.

**Performance:** Start with a 5–15 second, 720p-or-lower clip. Model loading requires an internet connection the first time. Video/image pixels are processed in the browser and are not uploaded to an application server. The MediaPipe library and model files are downloaded from public CDNs/model hosting.

## Publish with GitHub Pages

1. Create a new public GitHub repository, e.g. `pocketswap`.
2. Upload the contents of this folder (not the ZIP itself).
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Choose branch `main`, folder `/ (root)`, then Save.
6. Wait for GitHub Pages to publish the HTTPS site.
7. Open the published URL in Safari on your iPhone.

GitHub Pages serves the static app over HTTPS. No computer needs to stay on after publishing.

## Add to iPhone Home Screen

1. Open the GitHub Pages URL in Safari.
2. Tap Share.
3. Choose **Add to Home Screen**.
4. Name it PocketSwap and tap Add.

## Privacy

Local video and image files are processed in the browser. No upload endpoint exists in this project. MediaPipe assets are downloaded from Google's public model hosting and jsDelivr. Browser/network telemetry and platform behavior are outside this app's control.

## Technical notes

- MediaPipe Tasks Vision JS 0.10.14 (CDN)
- Pose Landmarker Lite, with segmentation masks enabled
- Selfie Segmenter model for optional replacement-image cutout
- Canvas compositing + MediaRecorder
- Static PWA: HTML/CSS/JavaScript only

The app source is provided under the MIT License. Third-party libraries and model assets remain subject to their own licenses and terms.
