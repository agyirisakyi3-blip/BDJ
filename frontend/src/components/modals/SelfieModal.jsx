import { useRef, useState, useCallback, useEffect } from 'react';
import { cameraContextError, describeCameraError } from '../../media';
import { useApp } from '../../hooks/useApp';
import { translate } from '../../i18n';

export default function SelfieModal({ isOpen, onClose, onCapture }) {
  const { language } = useApp();
  const t = (key) => translate(language, key);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  // preview and error are reset to null/'': tracked as state for rendering
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');

  const startCamera = useCallback(async () => {
    const contextError = cameraContextError();
    if (contextError) {
      setError(contextError);
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = s;
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      setError(describeCameraError(err));
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    // oxlint-disable-next-line react/set-state-in-effect -- resetting modal UI state on open is correct here
    setPreview(null);
    // oxlint-disable-next-line react/set-state-in-effect
    setError('');
    const t = setTimeout(startCamera, 100);
    return () => {
      clearTimeout(t);
      stopCamera();
    };
  }, [isOpen, startCamera, stopCamera]);

  if (!isOpen) return null;

  const capture = () => {
    const video = videoRef.current;
    if (!streamRef.current || !video || !video.videoWidth) {
      setError(language === 'en' ? 'The camera is not ready. Try again.' : "La caméra n'est pas prête. Réessayez.");
      return;
    }
    const side = Math.min(video.videoWidth, video.videoHeight);
    const out = 480;
    const canvas = canvasRef.current;
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, out, out);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    stopCamera();
    setPreview(dataUrl);
  };

  const retake = () => {
    setPreview(null);
    startCamera();
  };

  const usePhoto = () => {
    stopCamera();
    onCapture(preview);
    onClose();
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={t('selfieTitle')}>
      <div className="modal-card card scan-card">
        <div className="modal-head">
          <span className="brand-mark sm" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
          </span>
          <div>
            <h3>{t('selfieTitle')}</h3>
            <p className="muted">{language === 'en' ? 'This photo will be attached to your attendance record.' : 'Cette photo sera jointe à votre pointage.'}</p>
          </div>
        </div>
        <div className="scan-frame selfie-frame">
          <video ref={videoRef} playsInline muted style={preview ? { display: 'none' } : {}}></video>
          {preview && <img src={preview} alt={language === 'en' ? 'Photo preview' : 'Aperçu de la photo'} />}
          <canvas ref={canvasRef} style={{ display: 'none' }}></canvas>
        </div>
        {error && <p className="feedback error">{error}</p>}
        {!preview && <button className="primary-btn" type="button" onClick={capture}>{t('takePhoto')}</button>}
        {preview && (
          <div className="btn-row">
            <button className="ghost-btn" type="button" onClick={retake}>{t('retakePhoto')}</button>
            <button className="primary-btn" type="button" onClick={usePhoto}>{t('usePhoto')}</button>
          </div>
        )}
        <button className="ghost-btn" type="button" onClick={() => { stopCamera(); onClose(); }}>{t('cancel')}</button>
      </div>
    </div>
  );
}
