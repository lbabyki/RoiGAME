let landmarker = null;

self.onmessage = async ({ data }) => {
  if (data.type === 'INIT') {
    try {
      const { FilesetResolver, HandLandmarker } = await import('/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs');
      const vision = await FilesetResolver.forVisionTasks('/node_modules/@mediapipe/tasks-vision/wasm');
      const options = (delegate) => ({
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
          delegate,
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.45,
        minHandPresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
      try {
        landmarker = await HandLandmarker.createFromOptions(vision, options('GPU'));
        self.postMessage({ type: 'READY', delegate: 'GPU' });
      } catch {
        landmarker = await HandLandmarker.createFromOptions(vision, options('CPU'));
        self.postMessage({ type: 'READY', delegate: 'CPU' });
      }
    } catch (error) {
      self.postMessage({ type: 'INIT_ERROR', message: String(error) });
    }
    return;
  }

  if (data.type !== 'FRAME') return;
  const { bitmap, timestampMs, generation } = data;
  try {
    if (!landmarker) throw new Error('Hand Landmarker is not ready');
    const started = performance.now();
    const result = landmarker.detectForVideo(bitmap, timestampMs);
    const durationMs = performance.now() - started;
    self.postMessage({
      type: 'RESULT', generation, timestampMs, durationMs,
      landmarks: (result.landmarks ?? []).map((hand) => hand.map((point) => ({ x: point.x, y: point.y }))),
      handedness: (result.handedness ?? result.handednesses ?? []).map((entries) =>
        entries.map((entry) => ({ categoryName: entry.categoryName, score: entry.score }))),
    });
  } catch (error) {
    self.postMessage({ type: 'FRAME_ERROR', generation, message: String(error) });
  } finally {
    bitmap.close();
  }
};
