import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Mic, MicOff, Volume2, VolumeX, LoaderCircle, Sparkles } from "lucide-react";
import "./jarvis.css";

const statusLabel = {
  ready: "LISTO PARA ESCUCHAR",
  listening: "ESCUCHANDO",
  processing: "PROCESANDO",
  speaking: "RESPONDIENDO",
  error: "ATENCIÓN"
};

export default function Jarvis() {
  const [status, setStatus] = useState("ready");
  const [config, setConfig] = useState({ configured: false, missing: [] });
  const [transcript, setTranscript] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    fetch("/api/jarvis", { credentials: "same-origin", cache: "no-store" })
      .then(r => r.json())
      .then(data => { if (mountedRef.current) setConfig(data); })
      .catch(() => { if (mountedRef.current) setConfig({ configured: false, missing: ["No se pudo verificar la configuración"] }); });
    return () => {
      mountedRef.current = false;
      window.clearInterval(timerRef.current);
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      streamRef.current?.getTracks().forEach(track => track.stop());
      window.speechSynthesis?.cancel();
    };
  }, []);

  function unlockSpeech() {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(" ");
    utterance.volume = 0;
    window.speechSynthesis.speak(utterance);
  }

  function speak(text) {
    if (muted || !("speechSynthesis" in window) || !text) {
      setStatus("ready");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "es-AR";
    utterance.rate = 1;
    utterance.pitch = 1;
    const voices = window.speechSynthesis.getVoices();
    utterance.voice = voices.find(v => v.lang?.toLowerCase().startsWith("es-ar")) ||
      voices.find(v => v.lang?.toLowerCase().startsWith("es")) || null;
    utterance.onend = () => { if (mountedRef.current) setStatus("ready"); };
    utterance.onerror = () => { if (mountedRef.current) setStatus("ready"); };
    setStatus("speaking");
    window.speechSynthesis.speak(utterance);
  }

  async function sendAudio(blob, mimeType) {
    setStatus("processing");
    setError("");
    try {
      if (blob.size > 2.5 * 1024 * 1024) throw new Error("La grabación superó 2,5 MB. Probá con una consulta más corta.");
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
        reader.onerror = () => reject(new Error("No se pudo preparar el audio."));
        reader.readAsDataURL(blob);
      });
      const response = await fetch("/api/jarvis", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioBase64: base64, mimeType })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo procesar la consulta.");
      setTranscript(data.transcript || "");
      setAnswer(data.answer || "");
      speak(data.answer || "");
    } catch (e) {
      setError(e.message || "No se pudo completar la consulta.");
      setStatus("error");
    }
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("Este navegador no permite capturar audio. Abrí el Workspace en Safari con HTTPS.");
      setStatus("error");
      return;
    }
    try {
      unlockSpeech();
      setError("");
      setTranscript("");
      setAnswer("");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      streamRef.current = stream;
      const candidates = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"];
      const mimeType = candidates.find(type => MediaRecorder.isTypeSupported?.(type)) || "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = event => { if (event.data?.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        const actualType = recorder.mimeType || mimeType || "audio/mp4";
        const blob = new Blob(chunksRef.current, { type: actualType });
        stream.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        window.clearInterval(timerRef.current);
        if (mountedRef.current) sendAudio(blob, actualType);
      };
      recorder.start(250);
      setElapsed(0);
      setStatus("listening");
      timerRef.current = window.setInterval(() => {
        setElapsed(value => {
          if (value >= 29) {
            if (recorderRef.current?.state === "recording") recorderRef.current.stop();
            return 30;
          }
          return value + 1;
        });
      }, 1000);
    } catch (e) {
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      setError(e.name === "NotAllowedError" ? "El micrófono está bloqueado. Habilitá el permiso para este sitio en Safari." : (e.message || "No se pudo activar el micrófono."));
      setStatus("error");
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  const busy = status === "processing" || status === "speaking";
  return (
    <section className="jarvis-page">
      <div className="jarvis-heading">
        <div>
          <span className="jarvis-eyebrow">PITLANE / ASISTENTE OPERATIVO</span>
          <h1>Jarvis</h1>
          <p>Interfaz de voz privada del Workspace.</p>
        </div>
        <div className="jarvis-privacy"><span/><span>SESIÓN PRIVADA</span></div>
      </div>

      <div className="jarvis-console">
        <div className="jarvis-orb-wrap">
          <div className={"jarvis-orb "+status}>
            <div className="jarvis-orb-core"><Sparkles size={27}/></div>
            {status === "listening" && <span className="jarvis-pulse"/>}
          </div>
          <span className={"jarvis-state "+status}>{statusLabel[status] || statusLabel.ready}</span>
          {status === "listening" && <span className="jarvis-timer">{String(Math.floor(elapsed / 60)).padStart(2,"0")}:{String(elapsed % 60).padStart(2,"0")} / 00:30</span>}
        </div>

        <div className="jarvis-controls">
          {status === "listening" ? (
            <button className="jarvis-mic-button recording" onClick={stopRecording} aria-label="Detener y enviar audio">
              <MicOff size={23}/><span>Terminar consulta</span>
            </button>
          ) : (
            <button className="jarvis-mic-button" onClick={startRecording} disabled={busy} aria-label="Empezar consulta por voz">
              {busy ? <LoaderCircle className="jarvis-spin" size={23}/> : <Mic size={23}/>}
              <span>{busy ? "Procesando consulta…" : "Hablar con Jarvis"}</span>
            </button>
          )}
          <button className="jarvis-sound-toggle" onClick={() => { setMuted(value => !value); window.speechSynthesis?.cancel(); }} aria-label={muted ? "Activar voz" : "Silenciar voz"}>
            {muted ? <VolumeX size={17}/> : <Volume2 size={17}/>}
            {muted ? "Voz desactivada" : "Voz activada"}
          </button>
        </div>

        {error && <div className="jarvis-error"><AlertCircle size={16}/><span>{error}</span></div>}
        {!config.configured && (
          <div className="jarvis-config-note">
            <AlertCircle size={16}/>
            <div><b>Configuración pendiente</b><span>Faltan variables de entorno en Vercel: {config.missing.join(", ") || "sin identificar"}.</span></div>
          </div>
        )}
      </div>

      {(transcript || answer) && <div className="jarvis-response">
        {transcript && <div className="jarvis-transcript"><span>LO QUE ESCUCHÉ</span><p>{transcript}</p></div>}
        {answer && <div className="jarvis-answer"><span>JARVIS</span><p>{answer}</p></div>}
      </div>}

      <div className="jarvis-footnote"><Check size={13}/> Notion: {config.capabilities?.notion === "read-write" ? "lectura y escritura" : "pendiente de credencial"} · Google Sheets: {config.capabilities?.googleSheets === "read-write" ? "lectura y escritura" : "solo lectura hasta habilitar el puente"} · El audio no se conserva; el contexto textual se cifra por 8 horas.</div>
    </section>
  );
}
