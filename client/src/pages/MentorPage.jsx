import DeferredLive2D from "../components/DeferredLive2D";
import Header from "../components/Header";
import Footer from "../components/Footer";
import LectureHistory from "../components/LectureHistory";
import { useState, useRef, useEffect, useCallback, useId, lazy, Suspense } from "react";
import api from "../api";
const HinaAvatar = lazy(() => import("../components/HinaAvatar"));
const hasHinaAsset = true;
import "./MentorPage.css";
import { chooseMentorVoice, mentorVoiceOptions, vietnameseVoices } from "./mentorVoicePolicy.mjs";

function VoicePicker({ options, selected, statusLoaded, onChange, onPreview }) {
  const id = useId();
  const root = useRef(null);
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selectedIndex = Math.max(0, options.findIndex(voice => voice.id === selected?.id));
  const expanded = open && options.length > 0;
  const activeIndex = Math.max(0, Math.min(active, options.length - 1));

  useEffect(() => {
    if (!expanded) return;
    const outside = event => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [expanded]);

  useEffect(() => {
    if (expanded) document.getElementById(id + "-option-" + activeIndex)?.scrollIntoView({ block: "nearest" });
  }, [expanded, activeIndex, id]);

  function choose(index) {
    const voice = options[index];
    if (!voice) return;
    onChange(voice.id);
    setOpen(false);
    trigger.current?.focus();
  }

  function handleKeyDown(event) {
    if (!options.length) return;
    if (event.key === "Escape" || event.key === "Tab") {
      if (expanded && event.key === "Escape") { event.preventDefault(); event.stopPropagation(); }
      setOpen(false);
      return;
    }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      if (!expanded) setOpen(true);
      const start = expanded ? activeIndex : selectedIndex;
      setActive(event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
        : expanded ? Math.max(0, Math.min(options.length - 1, start + (event.key === "ArrowDown" ? 1 : -1))) : selectedIndex);
      return;
    }
    if (expanded && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      choose(activeIndex);
    }
  }

  return (
    <div className="mentor-voice-controls">
      <span className="mentor-voice-label" id={id + "-label"}>Giọng đọc</span>
      <div className="mentor-voice-select" ref={root}>
        <button ref={trigger} className="mentor-voice-trigger" type="button" role="combobox"
          aria-labelledby={id + "-label " + id + "-value"} aria-controls={id + "-list"} aria-haspopup="listbox"
          aria-expanded={expanded} aria-activedescendant={expanded ? id + "-option-" + activeIndex : undefined}
          disabled={!options.length} onKeyDown={handleKeyDown} onBlur={() => setOpen(false)}
          onClick={() => { setActive(selectedIndex); setOpen(!expanded); }}>
          <span id={id + "-value"}>{selected?.label || (statusLoaded ? "Chưa có giọng tiếng Việt" : "Đang nhận diện giọng đọc…")}</span>
          <svg className="mentor-voice-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </button>
        <div className="mentor-voice-menu" id={id + "-list"} role="listbox" aria-labelledby={id + "-label"} hidden={!expanded}>
          {options.map((voice, index) => (
            <div key={voice.id} id={id + "-option-" + index} role="option"
              aria-selected={voice.id === selected?.id} className={"mentor-voice-option" + (activeIndex === index ? " is-active" : "")}
              onPointerMove={() => setActive(index)} onPointerDown={event => event.preventDefault()}
              onClick={() => choose(index)}>
              <span>{voice.label}</span>
              {voice.id === selected?.id && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>}
            </div>
          ))}
        </div>
      </div>
      <button className="mentor-secondary mentor-voice-preview" type="button" disabled={!selected} onClick={onPreview}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 9v6h4l5 4V5L9 9H5Zm12 0a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/></svg>Nghe thử
      </button>
    </div>
  );
}

function ChatPanel({
  messages,
  onSendMessage,
  chatInput,
  setChatInput,
  isPaused,
  isProcessing,
  lecture,
  isPlaying,
}) {
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const formatText = (text) => String(text || "").split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, i) => part.startsWith("**") ? <strong key={i}>{part.slice(2,-2)}</strong> : part.startsWith("*") && part.endsWith("*") ? <em key={i}>{part.slice(1,-1)}</em> : part);

  return (
    <div className="mentor-panel mentor-chat flex flex-col gap-4 p-5">
      <div className="flex items-center gap-2 pb-3 border-b border-gray-200">
        <div className="w-10 h-10 rounded-full bg-linear-to-br from-red-500 to-red-600 flex items-center justify-center">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 640 512"
            className="h-6 w-6 text-white"
            fill="currentColor"
          >
            <path d="M352 0c0-17.7-14.3-32-32-32S288-17.7 288 0l0 64-96 0c-53 0-96 43-96 96l0 224c0 53 43 96 96 96l256 0c53 0 96-43 96-96l0-224c0-53-43-96-96-96l-96 0 0-64zM160 368c0-13.3 10.7-24 24-24l32 0c13.3 0 24 10.7 24 24s-10.7 24-24 24l-32 0c-13.3 0-24-10.7-24-24zm120 0c0-13.3 10.7-24 24-24l32 0c13.3 0 24 10.7 24 24s-10.7 24-24 24l-32 0c-13.3 0-24-10.7-24-24zm120 0c0-13.3 10.7-24 24-24l32 0c13.3 0 24 10.7 24 24s-10.7 24-24 24l-32 0c-13.3 0-24-10.7-24-24zM224 176a48 48 0 1 1 0 96 48 48 0 1 1 0-96zm144 48a48 48 0 1 1 96 0 48 48 0 1 1 -96 0zM64 224c0-17.7-14.3-32-32-32S0 206.3 0 224l0 96c0 17.7 14.3 32 32 32s32-14.3 32-32l0-96zm544-32c-17.7 0-32 14.3-32 32l0 96c0 17.7 14.3 32 32 32s32-14.3 32-32l0-96c0-17.7-14.3-32-32-32z" />
          </svg>
        </div>
        <div>
          <h2 className="font-bold text-lg text-gray-800">Chat với Mentor</h2>
          <p className="text-xs text-gray-500">Hỏi đáp trực tiếp với AI</p>
        </div>
      </div>

      <div
        className="flex-1 border border-gray-200 rounded-lg p-4 overflow-y-auto bg-linear-to-b from-gray-50 to-white"
        style={{ minHeight: "320px", maxHeight: "540px" }}
      >
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="mentor-empty-icon w-16 h-16 rounded-full flex items-center justify-center mb-3">
              <svg viewBox="0 0 24 24" className="w-7 h-7 text-gray-500" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.5 11.5a8.5 8.5 0 0 1-8.8 8.3 10 10 0 0 1-3.3-.6l-4.6 1.3 1.2-4A8 8 0 0 1 3.5 11.5a8.5 8.5 0 0 1 17 0Z"/><path d="M8 11.5h.01m4 0h.01m4 0h.01"/></svg>
            </div>
            <p className="text-gray-500 text-sm">Chưa có tin nhắn nào...</p>
            <p className="text-gray-400 text-xs mt-1">
              Đặt câu hỏi sau khi tải tài liệu
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex gap-2 ${
                  msg.type === "user" ? "flex-row-reverse" : "flex-row"
                }`}
              >
                <div
                  className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                    msg.type === "user"
                      ? "bg-blue-500"
                      : "bg-linear-to-br from-red-500 to-red-600"
                  }`}
                >
                  <span className="text-white text-xs">
                    {msg.type === "user" ? (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 480 512"
                        className="h-6 w-6 text-white"
                        fill="currentColor"
                      >
                        <path d="M224 248a120 120 0 1 1 0-240 120 120 0 1 1 0 240zm-30.5 56l61 0c9.7 0 17.5 7.8 17.5 17.5 0 4.2-1.5 8.2-4.2 11.4l-27.4 32 31 115.1 .6 0 34.6-138.5c2.2-8.7 11.1-14 19.5-10.8 61.9 23.6 105.9 83.6 105.9 153.8 0 15.1-12.3 27.4-27.4 27.4L43.4 512c-15.1 0-27.4-12.3-27.4-27.4 0-70.2 44-130.2 105.9-153.8 8.4-3.2 17.3 2.1 19.5 10.8l34.6 138.5 .6 0 31-115.1-27.4-32c-2.7-3.2-4.2-7.2-4.2-11.4 0-9.7 7.8-17.5 17.5-17.5z" />
                      </svg>
                    ) : (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 640 512"
                        className="h-6 w-6 text-white"
                        fill="currentColor"
                      >
                        <path d="M352 0c0-17.7-14.3-32-32-32S288-17.7 288 0l0 64-96 0c-53 0-96 43-96 96l0 224c0 53 43 96 96 96l256 0c53 0 96-43 96-96l0-224c0-53-43-96-96-96l-96 0 0-64zM160 368c0-13.3 10.7-24 24-24l32 0c13.3 0 24 10.7 24 24s-10.7 24-24 24l-32 0c-13.3 0-24-10.7-24-24zm120 0c0-13.3 10.7-24 24-24l32 0c13.3 0 24 10.7 24 24s-10.7 24-24 24l-32 0c-13.3 0-24-10.7-24-24zm120 0c0-13.3 10.7-24 24-24l32 0c13.3 0 24 10.7 24 24s-10.7 24-24 24l-32 0c-13.3 0-24-10.7-24-24zM224 176a48 48 0 1 1 0 96 48 48 0 1 1 0-96zm144 48a48 48 0 1 1 96 0 48 48 0 1 1 -96 0zM64 224c0-17.7-14.3-32-32-32S0 206.3 0 224l0 96c0 17.7 14.3 32 32 32s32-14.3 32-32l0-96zm544-32c-17.7 0-32 14.3-32 32l0 96c0 17.7 14.3 32 32 32s32-14.3 32-32l0-96c0-17.7-14.3-32-32-32z" />
                      </svg>
                    )}
                  </span>
                </div>
                <div
                  className={`flex flex-col max-w-[75%] ${
                    msg.type === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`px-4 py-2.5 rounded-2xl shadow-sm ${
                      msg.type === "user"
                        ? "bg-red-700 text-white rounded-tr-none"
                        : "bg-white border border-gray-200 text-gray-800 rounded-tl-none"
                    }`}
                  >
                    {msg.type === "mentor" ? (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{formatText(msg.text)}</p>
                    ) : (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        {msg.text}
                      </p>
                    )}
                  </div>
                  {msg.type === "mentor" && (
                    <span className="text-xs text-gray-400 mt-1 px-2">
                      Mentor AI
                    </span>
                  )}
                </div>
              </div>
            ))}
            {isProcessing && (
              <div className="flex gap-2">
                <div className="w-8 h-8 rounded-full bg-linear-to-br from-red-500 to-red-600 flex items-center justify-center shrink-0">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 640 512"
                    className="h-6 w-6 text-white"
                    fill="currentColor"
                  >
                    <path d="M352 0c0-17.7-14.3-32-32-32S288-17.7 288 0l0 64-96 0c-53 0-96 43-96 96l0 224c0 53 43 96 96 96l256 0c53 0 96-43 96-96l0-224c0-53-43-96-96-96l-96 0 0-64zM160 368c0-13.3 10.7-24 24-24l32 0c13.3 0 24 10.7 24 24s-10.7 24-24 24l-32 0c-13.3 0-24-10.7-24-24zm120 0c0-13.3 10.7-24 24-24l32 0c13.3 0 24 10.7 24 24s-10.7 24-24 24l-32 0c-13.3 0-24-10.7-24-24zm120 0c0-13.3 10.7-24 24-24l32 0c13.3 0 24 10.7 24 24s-10.7 24-24 24l-32 0c-13.3 0-24-10.7-24-24zM224 176a48 48 0 1 1 0 96 48 48 0 1 1 0-96zm144 48a48 48 0 1 1 96 0 48 48 0 1 1 -96 0zM64 224c0-17.7-14.3-32-32-32S0 206.3 0 224l0 96c0 17.7 14.3 32 32 32s32-14.3 32-32l0-96zm544-32c-17.7 0-32 14.3-32 32l0 96c0 17.7 14.3 32 32 32s32-14.3 32-32l0-96c0-17.7-14.3-32-32-32z" />
                  </svg>
                </div>
                <div className="bg-white border border-gray-200 px-4 py-2.5 rounded-2xl rounded-tl-none shadow-sm">
                  <div className="flex gap-1">
                    <div
                      className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
                      style={{ animationDelay: "0ms" }}
                    ></div>
                    <div
                      className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
                      style={{ animationDelay: "150ms" }}
                    ></div>
                    <div
                      className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
                      style={{ animationDelay: "300ms" }}
                    ></div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Chat input - hiển thị khi có bài giảng */}
      {lecture && (
        <div className="flex flex-col gap-2 pt-3 border-t border-gray-200">
          <div className="flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === "Enter" && !isProcessing && chatInput.trim()) {
                  onSendMessage();
                }
              }}
              placeholder={
                isPlaying && !isPaused
                  ? "Tạm dừng để chat với mentor..."
                  : "Nhập câu hỏi của bạn..."
              }
              className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-400 focus:border-transparent text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
              disabled={isProcessing || (isPlaying && !isPaused)}
            />
            <button
              onClick={onSendMessage}
              disabled={isProcessing || !chatInput.trim() || (isPlaying && !isPaused)}
              className="px-6 py-2.5 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            >
              {isProcessing ? "..." : "Gửi"}
            </button>
          </div>
          
          {/* Thông báo khi đang phát */}
          {isPlaying && !isPaused && (
            <div className="text-sm text-center p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-800 animate-pulse">
              <svg viewBox="0 0 24 24" className="inline-block w-4 h-4 mr-1 align-text-bottom" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg><span className="font-medium text-red-600">Tạm dừng</span> bài giảng để chat với mentor
            </div>
          )}
          
          {/* Thông báo khi chưa có bài giảng */}
          {!lecture && (
            <div className="text-sm text-center p-3 bg-blue-50 border border-blue-200 rounded-lg text-blue-800">
              <svg viewBox="0 0 24 24" className="inline-block w-4 h-4 mr-1 align-text-bottom" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/></svg><span className="font-medium">Tải tài liệu</span> để bắt đầu chat với mentor
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function MentorPage() {
  const [lecture, setLecture] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState("");
  const loadingDialogRef = useRef(null);
  const loadingRequestRef = useRef(null);
  const chatRequestRef = useRef(null);
  const processingRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [isProcessingChat, setIsProcessingChat] = useState(false);
  useEffect(() => {
    processingRef.current = isLoading || isProcessingChat;
  }, [isLoading, isProcessingChat]);
  useEffect(() => {
    const dialog = loadingDialogRef.current;
    if (!dialog) return;
    if (isLoading && !dialog.open) dialog.showModal();
    if (!isLoading && dialog.open) dialog.close();
  }, [isLoading]);
  useEffect(() => () => {
    loadingRequestRef.current?.abort();
    chatRequestRef.current?.abort();
  }, []);

  // TTS states - Web Speech API
  const [ttsConfig, setTtsConfig] = useState({
    engine: "web-speech", // 'web-speech', 'google-translate', 'google-cloud'
    gender: "female", // 'female' hoặc 'male'
    voiceName: "", // Tên giọng cụ thể (auto nếu rỗng)
    rate: 1.0,
    pitch: 1.0, // Web Speech API: 0-2
    volume: 1.0,
  });
  const [webSpeechVoices, setWebSpeechVoices] = useState([]);
  const [vieNeuAvailable, setVieNeuAvailable] = useState(false);
  const [vieNeuVoice, setVieNeuVoice] = useState("");
  const [voiceNotice, setVoiceNotice] = useState("");
  const [avatarMode, setAvatarMode] = useState(hasHinaAsset ? "loading" : "miku");
  const [mouthReady, setMouthReady] = useState(false);
  const onAvatarReady = useCallback(({mouth}) => { setAvatarMode("hina"); setMouthReady(mouth); }, []);
  const onAvatarError = useCallback(() => setAvatarMode("miku"), []);
  const [webSpeechAvailable, setWebSpeechAvailable] = useState(false);
  const [voiceStatusLoaded, setVoiceStatusLoaded] = useState(false);
  const [azureAvailable, setAzureAvailable] = useState(false);
  const [azureVoices, setAzureVoices] = useState([]);
  const voiceCapabilities = {
    azureVoices: azureAvailable ? azureVoices : [],
    vieNeuVoice: vieNeuAvailable ? vieNeuVoice : "",
    browserVoices: webSpeechAvailable ? webSpeechVoices : [],
  };
  const voiceOptions = mentorVoiceOptions(voiceCapabilities);
  const chosenVoice = chooseMentorVoice(ttsConfig, voiceCapabilities);

  const lectureContextRef = useRef("");
  const live2dRef = useRef(null);
  const audioRef = useRef(null);
  const audioContext = useRef(null);
  const analyserRef = useRef(null);
  const audioGraph = useRef(null);
  const generation = useRef(0);
  const timer = useRef(null);
  const pausedRef = useRef(false);
  const utteranceRef = useRef(null);
  const pendingAudio = useRef(false);
  const requestRef = useRef(null);

  const unlockAudio = () => {
    try {
      const AudioContextType = window.AudioContext || window.webkitAudioContext;
      if (AudioContextType && !audioContext.current) audioContext.current = new AudioContextType();
      audioContext.current?.resume().catch(() => {});
    } catch { /* playback can work without an analyser */ }
  };

  const disposeAudio = () => {
    analyserRef.current = null;
    if (audioGraph.current) {
      audioGraph.current.source.disconnect();
      audioGraph.current.analyser.disconnect();
      audioGraph.current = null;
    }
    if (audioRef.current) {
      const audio = audioRef.current;
      audioRef.current = null;
      audio.onended = audio.onerror = audio.onplaying = audio.onpause = null;
      audio.pause();
      URL.revokeObjectURL(audio.src);
      audio.removeAttribute("src");
    }
    live2dRef.current?.stopSpeaking();
  };

  const cancelSpeech = () => {
    generation.current++;
    pausedRef.current = false;
    pendingAudio.current = false;
    clearTimeout(timer.current);
    requestRef.current?.abort();
    requestRef.current = null;
    if (utteranceRef.current) {
      utteranceRef.current.onend = utteranceRef.current.onerror = null;
      utteranceRef.current = null;
    }
    window.speechSynthesis?.cancel();
    disposeAudio();
  };

  useEffect(() => () => {
    cancelSpeech();
    audioContext.current?.close().catch(() => {});
    audioContext.current = null;
  }, []);

  // Load Web Speech API voices
  useEffect(() => {
    // Check Web Speech API support
    if ('speechSynthesis' in window) {
      setWebSpeechAvailable(true);
      console.log("✅ Web Speech API available");

      // Load voices
      const loadVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        // Filter Vietnamese voices
        const viVoices = vietnameseVoices(voices);
        setWebSpeechVoices(viVoices);
        console.log(`📋 Loaded ${viVoices.length} Vietnamese voices`);
      };

      // Load immediately
      loadVoices();

      // Also load when voices change (some browsers load async)
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
      }
      return () => window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
    } else {
      console.warn("⚠️ Web Speech API not supported");
      setWebSpeechAvailable(false);
    }
  }, []);

  // Load voice config và check Google Cloud TTS status
  useEffect(() => {
    let active = true;
    const loadVoiceConfig = async () => {
      try {
        // Check Google Cloud TTS status
        const statusResponse = await api.get("/mentor/tts/status");
        if (!active) return;
        setVoiceStatusLoaded(true);
        setAzureAvailable(Boolean(statusResponse.data.azureTTS));
        setAzureVoices(statusResponse.data.azureVoices || []);
        setVieNeuAvailable(Boolean(statusResponse.data.vieNeuTTS));
        setVieNeuVoice(statusResponse.data.vieNeuVoice || "");
        console.log("🎤 TTS Status:", statusResponse.data);

        // Load voice config
        const response = await api.get("/mentor/voice-config");
        if (!active) return;
        const config = response.data;
        // Keep the saved preference; capability changes (including voices loaded
        // asynchronously) are handled separately for rendering and playback.
        setTtsConfig({
          engine: config.engine || (statusResponse.data.vieNeuTTS ? "vieneu" : "web-speech"),
          gender: config.gender || "female",
          voiceName: config.voiceName || "",
          rate: config.rate || 1.0,
          pitch: config.pitch ?? 1.0,
          volume: config.volume ?? 1.0,
        });

      } catch (error) {
        console.error("Lỗi khi load voice config:", error);
        if (active) setVoiceStatusLoaded(false);
      }
    };

    loadVoiceConfig();
    return () => { active = false; };
  }, []);

  const selectVoice = async (voiceId) => {
    const selected = voiceOptions.find(voice => voice.id === voiceId);
    if (!selected) return;
    cancelSpeech();
    setIsPlaying(false); setIsPaused(false);
    const config = { ...ttsConfig, engine: selected.engine, voiceName: selected.voiceName, gender: "female", pitch: selected.engine === "web-speech" ? 1 : 0 };
    setTtsConfig(config);
    try {
      await api.put("/mentor/voice-config", { ...config, language: "vi" });
      setVoiceNotice("Đã chọn giọng " + selected.label + ".");
    } catch {
      setVoiceNotice("Đã đổi giọng cho phiên này, nhưng chưa lưu được lựa chọn.");
    }
  };

  // SpeechSynthesis cannot expose PCM; Hina stays at a neutral mouth for that engine.
  const speakWithWebSpeech = (text, onEnd, id, voiceName) => {
    const voices = vietnameseVoices(window.speechSynthesis?.getVoices() || []);
    if (!voices.length) { setVoiceNotice("Thiết bị chưa có giọng tiếng Việt."); setIsPlaying(false); setIsPaused(false); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    utteranceRef.current = utterance;
    utterance.lang = "vi-VN";
    const voice = voices.find(v => v.name === voiceName) ||
      voices.find(v => /HoaiMy|Hoài My|Linh|female/i.test(v.name)) || voices[0];
    utterance.voice = voice;
    utterance.rate = ttsConfig.rate;
    utterance.pitch = 1;
    utterance.volume = ttsConfig.volume;
    utterance.onstart = () => { if (id === generation.current) live2dRef.current?.startSpeaking(); };
    utterance.onend = () => {
      if (id !== generation.current) return;
      utteranceRef.current = null;
      live2dRef.current?.stopSpeaking();
      onEnd?.();
    };
    utterance.onerror = () => {
      if (id !== generation.current) return;
      utteranceRef.current = null;
      live2dRef.current?.stopSpeaking();
      setVoiceNotice("Không phát được giọng tiếng Việt trên thiết bị này. Hãy chọn giọng đọc khác.");
      setIsPlaying(false); setIsPaused(false);
    };
    window.speechSynthesis.speak(utterance);
  };

  const speakText = async (text, onEnd) => {
    if (!text) return;
    cancelSpeech();
    const id = generation.current;
    unlockAudio();
    setVoiceNotice("");
    const browserVoices = vietnameseVoices(window.speechSynthesis?.getVoices() || []);
    const selected = chooseMentorVoice(ttsConfig, { ...voiceCapabilities, browserVoices });
    const engine = selected?.engine;
    if (!engine) {
      setVoiceNotice("Chưa có giọng đọc tiếng Việt khả dụng trên thiết bị.");
      setIsPlaying(false); setIsPaused(false);
      return;
    }
    if (engine === "web-speech") {
      setVoiceNotice("Đang dùng giọng tiếng Việt của thiết bị; khẩu hình 3D không đồng bộ ở chế độ này.");
    }
    if (engine === "web-speech") {
      speakWithWebSpeech(text, onEnd, id, selected.voiceName);
      return;
    }
    const path = engine === "azure" ? "/mentor/tts/azure-synthesize" : "/mentor/tts/vieneu-synthesize";
    const controller = new AbortController();
    requestRef.current = controller;
    pendingAudio.current = true;
    try {
      const response = await api.post(path, {
        text,
        ...(engine === "azure" ? { voiceId: selected.voiceName } : {}),
      }, { responseType: "arraybuffer", headers: { Accept: "audio/*" }, timeout: 90000, signal: controller.signal });
      if (id !== generation.current) return;
      const type = response.headers["content-type"];
      if (!response.data?.byteLength || !type?.startsWith("audio/")) throw new Error("Âm thanh không hợp lệ");
      const audio = new Audio(URL.createObjectURL(new Blob([response.data], { type })));
      audioRef.current = audio;
      audio.volume = ttsConfig.volume;
      audio.playbackRate = ttsConfig.rate;
      const context = audioContext.current;
      if (context?.state === "running") {
        const source = context.createMediaElementSource(audio);
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        analyser.connect(context.destination);
        audioGraph.current = { source, analyser };
      }
      audio.onplaying = () => {
        if (id !== generation.current) return;
        analyserRef.current = audioGraph.current?.analyser || null;
        live2dRef.current?.startSpeaking();
      };
      audio.onpause = () => { analyserRef.current = null; live2dRef.current?.stopSpeaking(); };
      audio.onended = () => { if (id === generation.current) { disposeAudio(); onEnd?.(); } };
      audio.onerror = () => { if (id === generation.current) { disposeAudio(); setVoiceNotice("Không thể phát giọng đọc này."); setIsPlaying(false); setIsPaused(false); } };
      pendingAudio.current = false;
      if (!pausedRef.current) {
        try { await audio.play(); } catch {
          setVoiceNotice("Nhấn Tiếp tục để cho phép phát âm thanh.");
          setIsPaused(true); pausedRef.current = true;
        }
      }
    } catch (error) {
      if (id !== generation.current) return;
      pendingAudio.current = false;
      disposeAudio();
      if (vietnameseVoices(window.speechSynthesis?.getVoices() || []).length > 0 && !pausedRef.current) {
        setVoiceNotice("Giọng máy chủ không khả dụng; đang dùng giọng tiếng Việt của trình duyệt. Khẩu hình 3D không đồng bộ ở chế độ này.");
        speakWithWebSpeech(text, onEnd, id);
      } else {
        setVoiceNotice("Giọng đọc chưa khả dụng. Vui lòng thử lại."); setIsPlaying(false); setIsPaused(false);
      }
    }
  };

  const speakCurrentSection = (index = currentSectionIndex) => {
    const section = lecture?.sections?.[index];
    if (!section) { setIsPlaying(false); setIsPaused(false); return; }
    setCurrentSectionIndex(index);
    speakText(section.title + ". " + section.content, () => {
      if (index + 1 < lecture.sections.length) {
        setCurrentSectionIndex(index + 1);
        timer.current = setTimeout(() => speakCurrentSection(index + 1), 350);
      } else {
        setIsPlaying(false); setIsPaused(false);
      }
    });
  };

  // Hàm xử lý upload file
  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file || loadingRequestRef.current) return;
    event.target.value = "";

    // Kiểm tra định dạng file được hỗ trợ
    const allowedExtensions = ['.docx', '.pdf', '.txt', '.pptx'];
    const fileExtension = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    
    if (!allowedExtensions.includes(fileExtension)) {
      alert(`Vui lòng chọn file có định dạng: ${allowedExtensions.join(', ')}`);
      return;
    }

    const controller = new AbortController();
    loadingRequestRef.current = controller;
    setLoadingLabel("Đang phân tích tài liệu");
    setIsLoading(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await api.post("/mentor/upload", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
        signal: controller.signal, timeout: 120000,
      });
      if (controller.signal.aborted) return;

      cancelSpeech(); setIsPlaying(false); setIsPaused(false);
      chatRequestRef.current?.abort();
      setLecture(response.data);
      lectureContextRef.current = JSON.stringify(response.data);
      setCurrentSectionIndex(0);
      setMessages([]);
      
      // Thông báo thành công với số phần đã tạo
      const sectionCount = response.data.sections?.length || 0;
      alert(`Tải bài giảng thành công.\nĐã tạo ${sectionCount} phần nội dung.\nNhấn nút phát để bắt đầu.`);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error("Lỗi upload:", error);
      const errorMsg = error.response?.data?.message || error.message;
      alert(`Lỗi khi tải bài giảng:\n${errorMsg}\n\nVui lòng thử lại hoặc chọn file khác.`);
    } finally {
      if (loadingRequestRef.current === controller) { loadingRequestRef.current = null; setIsLoading(false); }
    }
  };

  // Hàm load bài giảng từ lịch sử
  const handleLoadLecture = async (lectureId) => {
    if (loadingRequestRef.current) return;
    const controller = new AbortController();
    loadingRequestRef.current = controller;
    setLoadingLabel("Đang mở bài giảng");
    setIsLoading(true);
    try {
      const response = await api.get(`/mentor/lectures/${lectureId}`, {signal: controller.signal, timeout: 30000});
      if (controller.signal.aborted) return;
      const lectureData = response.data;
      
      chatRequestRef.current?.abort();
      setLecture(lectureData);
      lectureContextRef.current = JSON.stringify(lectureData);
      setCurrentSectionIndex(0);
      setMessages([]);
      
      cancelSpeech();
      setIsPlaying(false);
      setIsPaused(false);
      
      console.log(`✅ Loaded lecture: ${lectureData.title}`);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error("Lỗi khi load bài giảng:", error);
      alert(`Lỗi khi tải bài giảng:\n${error.response?.data?.message || error.message}`);
    } finally {
      if (loadingRequestRef.current === controller) { loadingRequestRef.current = null; setIsLoading(false); }
    }
  };

  const startLecture = (index = 0) => {
    if (!lecture) return;
    unlockAudio();
    setIsPlaying(true); setIsPaused(false);
    speakCurrentSection(index);
  };
  const pauseLecture = () => {
    pausedRef.current = true;
    clearTimeout(timer.current);
    if (utteranceRef.current) window.speechSynthesis.pause();
    audioRef.current?.pause();
    analyserRef.current = null;
    live2dRef.current?.stopSpeaking();
    setIsPaused(true);
  };
  const resumeLecture = async () => {
    unlockAudio();
    pausedRef.current = false;
    setIsPaused(false); setIsPlaying(true);
    if (utteranceRef.current) { window.speechSynthesis.resume(); return; }
    if (audioRef.current) {
      try { await audioRef.current.play(); } catch { setIsPaused(true); pausedRef.current = true; }
      return;
    }
    if (!pendingAudio.current) speakCurrentSection();
  };
  const stopLecture = () => {
    cancelSpeech(); setIsPlaying(false); setIsPaused(false); setCurrentSectionIndex(0);
  };

  // Hàm gửi câu hỏi
  const handleSendMessage = async () => {
    if (!chatInput.trim() || isProcessingChat || chatRequestRef.current || loadingRequestRef.current) return;
    const controller = new AbortController();
    chatRequestRef.current = controller;

    const question = chatInput.trim();
    setChatInput("");
    setMessages((prev) => [...prev, { type: "user", text: question }]);
    setIsProcessingChat(true);

    try {
      const response = await api.post("/mentor/chat", {
        question,
        lectureContext: lectureContextRef.current,
      }, { signal: controller.signal, timeout: 115000 });
      if (controller.signal.aborted) return;

      const payload = response.data.response;
      const mentorResponse = typeof payload === 'string' ? payload : payload?.answer;
      if (!mentorResponse?.trim()) throw new Error('Không có nội dung trả lời.');

      // Thêm câu trả lời vào messages
      setMessages((prev) => [
        ...prev,
        { type: "mentor", text: mentorResponse },
      ]);

      cancelSpeech();
      setIsPlaying(false); setIsPaused(false);
      // Đọc câu trả lời của mentor
      speakText(mentorResponse);
    } catch (error) {
      if (controller.signal.aborted) return;
      setChatInput(prev => prev || question);
      const errorMessage = error.response?.data?.message 
        ? `Xin lỗi, ${error.response.data.message}` 
        : "Xin lỗi, tôi gặp lỗi khi trả lời. Vui lòng thử lại sau.";
      
      setMessages((prev) => [
        ...prev,
        {
          type: "mentor",
          text: errorMessage,
        },
      ]);
    } finally {
      if (chatRequestRef.current === controller) {
        chatRequestRef.current = null;
        setIsProcessingChat(false);
      }
    }
  };

  const sectionCount = lecture?.sections?.length || 0;
  const activeSection = lecture?.sections?.[currentSectionIndex];
  const reading = isPlaying && !isPaused;
  return (
    <div className="mentor-page min-h-screen flex flex-col">
      <Header />
      <main className="mentor-shell grow">
        <div className="mentor-heading">
          <div><p className="mentor-eyebrow">UNIQUIZZ / GÓC HỌC TẬP</p><h1>Mentor AI</h1><p>Biến tài liệu thành một buổi học có thể trò chuyện.</p></div>
          <VoicePicker options={voiceOptions} selected={chosenVoice} statusLoaded={voiceStatusLoaded} onChange={selectVoice}
            onPreview={() => {setIsPlaying(false); setIsPaused(false); speakText("Xin chào, mình là Hina, trợ giảng của UniQuizz.");}} />
        </div>
        <div className="mentor-layout">
          <section className="mentor-main">
            <article className="mentor-studio">
              <div className="mentor-stage">
                <div className="mentor-stage-grid" />
                <div className="mentor-stage-title"><span className="mentor-live-dot" /> {isLoading || isProcessingChat ? "Đang suy nghĩ" : reading ? "Đang giảng bài" : "Sẵn sàng học cùng bạn"}</div>
                <div className="mentor-character-name"><small>TRỢ GIẢNG CÁ NHÂN</small><strong>{avatarMode === "miku" ? "Miku" : "Hina"}</strong><span>AI MENTOR</span></div>
                {avatarMode !== "miku" && <Suspense fallback={null}><HinaAvatar analyserRef={analyserRef} processingRef={processingRef} onReady={onAvatarReady} onError={onAvatarError} /></Suspense>}
                {avatarMode === "miku" && <div className="mentor-live2d"><DeferredLive2D ref={live2dRef} /></div>}
                {avatarMode === "loading" && <p className="avatar-loading">Đang tải nhân vật 3D…</p>}
                <div className="mentor-stage-caption">
                  <span>{activeSection ? "PHẦN " + (currentSectionIndex + 1) + " / " + sectionCount : "BUỔI HỌC MỚI"}</span>
                  <p>{activeSection?.title || "Hôm nay mình học gì?"}</p>
                  <small>{avatarMode === "hina" && mouthReady ? "Khẩu hình theo âm thanh máy chủ" : avatarMode === "hina" ? "Model chưa có morph mở miệng nhận diện được" : avatarMode === "loading" ? "Nhân vật 3D" : "Nhân vật Live2D"}</small>
                </div>
              </div>
              <div className="mentor-transport">
                <div><span className="mentor-eyebrow">BÀI GIẢNG</span><strong>{lecture?.title || "Chưa có tài liệu"}</strong></div>
                <div className="mentor-actions">
                  {lecture ? <>{reading ? <button className="mentor-primary" onClick={pauseLecture}>Tạm dừng</button> : <button className="mentor-primary" onClick={() => isPaused ? resumeLecture() : startLecture(currentSectionIndex)}>{isPaused ? "Tiếp tục" : "Phát bài giảng"}</button>}<button className="mentor-secondary" onClick={stopLecture}>Dừng</button><button className="mentor-secondary" onClick={() => startLecture(0)}>Từ đầu</button></> : <span className="mentor-subtle">Thêm tài liệu để bắt đầu</span>}
                </div>
              </div>
              {voiceNotice && <p role="status" className="mentor-notice">{voiceNotice}</p>}
            </article>
            <article className="mentor-panel">
              <div className="mentor-card-heading"><div><p className="mentor-eyebrow">01 / TÀI LIỆU</p><h2>Tài liệu học</h2><p>Chọn tệp PDF, Word, PowerPoint hoặc văn bản.</p></div></div>
              <label className="mentor-upload"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/></svg><span><strong>{isLoading ? "Đang xử lý…" : "Chọn tài liệu"}</strong><small>.pdf · .docx · .pptx · .txt</small></span><input type="file" accept=".pdf,.docx,.pptx,.txt" onChange={handleFileUpload} disabled={isLoading} /></label>
            </article>
            {lecture && <article className="mentor-panel">
              <div className="mentor-card-heading"><div><p className="mentor-eyebrow">02 / NỘI DUNG</p><h2>{lecture.title}</h2></div><span className="mentor-subtle">{sectionCount} phần</span></div>
              <div className="mentor-sections">{lecture.sections.map((section, idx) => <div key={idx} className={idx === currentSectionIndex ? "mentor-section active" : "mentor-section"}><button onClick={() => {cancelSpeech();setCurrentSectionIndex(idx);setIsPlaying(false);setIsPaused(false);}}><span>{String(idx+1).padStart(2,"0")}</span><strong>{section.title}</strong><span>{idx === currentSectionIndex ? "Đang chọn" : "Mở"}</span></button>{idx === currentSectionIndex && <p>{section.content}</p>}</div>)}</div>
            </article>}
            <LectureHistory onSelectLecture={handleLoadLecture} currentLectureId={lecture?._id} />
          </section>
          <aside className="mentor-side"><ChatPanel messages={messages} onSendMessage={() => {unlockAudio();handleSendMessage();}} chatInput={chatInput} setChatInput={setChatInput} isPaused={isPaused} isProcessing={isProcessingChat} lecture={lecture} isPlaying={isPlaying} /><div className="mentor-panel mentor-tip"><p className="mentor-eyebrow">GỢI Ý HỌC TẬP</p><h3>Đọc, nghe, rồi hỏi lại.</h3><p>Bạn có thể chọn từng mục trong bài giảng, dừng lại và hỏi Mentor điều chưa hiểu.</p></div></aside>
        </div>
      </main>
      <Footer />
      <dialog ref={loadingDialogRef} className="mentor-loading-dialog" aria-labelledby="mentor-loading-title" aria-describedby="mentor-loading-description" onCancel={event => event.preventDefault()}>
        <div className="mentor-loader-orbit" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6M8 13h8m-8 4h6"/></svg>
        </div>
        <p className="mentor-eyebrow">UNIQUIZZ / MENTOR AI</p>
        <h2 id="mentor-loading-title" role="status">{loadingLabel || "Đang xử lý"}</h2>
        <p id="mentor-loading-description">Mentor đang chuẩn bị nội dung cho bạn. Quá trình này có thể mất một chút thời gian.</p>
        <button type="button" className="mentor-secondary" onClick={() => {loadingRequestRef.current?.abort();setVoiceNotice("Đã dừng chờ. Tác vụ phía máy chủ có thể vẫn tiếp tục.");}}>Dừng chờ</button>
      </dialog>
    </div>
  );
}
