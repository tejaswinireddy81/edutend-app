import * as faceLandmarksDetection from '@tensorflow-models/face-landmarks-detection';
import '@tensorflow/tfjs';

let detector: faceLandmarksDetection.FaceLandmarksDetector | null = null;

export const initializeFaceDetector = async () => {
  if (!detector) {
    const model = faceLandmarksDetection.SupportedModels.MediaPipeFaceMesh;
    const detectorConfig = {
      runtime: 'tfjs' as const,
      refineLandmarks: true,
    };
    detector = await faceLandmarksDetection.createDetector(model, detectorConfig);
  }
  return detector;
};

export const detectFace = async (videoElement: HTMLVideoElement) => {
  if (!detector) {
    await initializeFaceDetector();
  }
  
  const faces = await detector!.estimateFaces(videoElement);
  return faces.length > 0 ? faces[0] : null;
};

export const captureFaceImage = async (videoElement: HTMLVideoElement): Promise<string> => {
  const canvas = document.createElement('canvas');
  canvas.width = videoElement.videoWidth;
  canvas.height = videoElement.videoHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(videoElement, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.8);
};

// Simple face comparison based on landmarks
export const compareFaces = (face1Landmarks: any, face2Landmarks: any): number => {
  if (!face1Landmarks || !face2Landmarks) return 0;
  
  const keypoints1 = face1Landmarks.keypoints;
  const keypoints2 = face2Landmarks.keypoints;
  
  if (keypoints1.length !== keypoints2.length) return 0;
  
  let totalDistance = 0;
  for (let i = 0; i < keypoints1.length; i++) {
    const dx = keypoints1[i].x - keypoints2[i].x;
    const dy = keypoints1[i].y - keypoints2[i].y;
    totalDistance += Math.sqrt(dx * dx + dy * dy);
  }
  
  // Normalize and convert to similarity score (0-1)
  const avgDistance = totalDistance / keypoints1.length;
  const similarity = Math.max(0, 1 - (avgDistance / 100));
  
  return similarity;
};