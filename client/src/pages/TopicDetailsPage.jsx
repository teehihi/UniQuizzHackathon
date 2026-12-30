import React, { useState, useEffect, useRef } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faVolumeHigh, faStop } from "@fortawesome/free-solid-svg-icons";
import { VOCABULARY_VOICE_LABELS } from "../utils/vocabularySpeech.js";
import "./TopicSpeech.css";
import { useParams, useNavigate } from "react-router-dom";
import Header from "../components/Header.jsx";
import Footer from "../components/Footer.jsx";
import api from "../api.js";
import { getAuthToken } from "../utils/auth.js";

// ================= API GỐC ===================

const fetchFlashcardSetById = async (setId) => {
  const token = getAuthToken();
  if (!token) throw new Error("Unauthorized: Missing token.");

  const response = await api.get(`/flashcards/${setId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

const fetchTopicById = async (topicId) => {
  const token = getAuthToken();
  if (!token) throw new Error("Unauthorized: Missing token.");

  const response = await api.get(`/topics/${topicId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

const normalizeData = (data) => {
  if (data.words) {
    return {
      id: data._id,
      title: data.title,
      courseCode: data.courseCode || "",
      type: "topic",
      items: data.words.map((item) => ({
        front: item.word,
        back: item.definition,
        example: item.example,
      })),
    };
  }

  if (data.flashcards) {
    return {
      id: data._id,
      title: data.title,
      courseCode: data.courseCode || "",
      type: "flashcard-set",
      items: data.flashcards.map((item) => ({
        front: item.front,
        back: item.back,
        example: item.hint || "",
      })),
    };
  }
  return null;
};

const fetchCombinedData = async (id) => {
  try {
    const topicData = await fetchTopicById(id);
    return normalizeData(topicData);
  } catch (topicError) {
    const status = topicError.response?.status;
    if (status === 404 || status === 403) {
      try {
        const setData = await fetchFlashcardSetById(id);
        return normalizeData(setData);
      } catch (setError) {
        throw setError;
      }
    }
    throw topicError;
  }
};

const cleanMarkdown = (text) => {
  if (typeof text !== "string") return text;
  return text.replace(/\*\*/g, "").replace(/\*/g, "");
};

// Use one fixed Azure voice for each accent across devices. Never silently
// switch to Web Speech or a Vietnamese/robotic fallback when playback fails.
function useVocabularySpeech(topicId) {
  const supported = typeof Audio !== "undefined" && typeof URL.createObjectURL === "function";
  const [accent, setAccent] = useState("en-US");
  const [slow, setSlow] = useState(false);
  const [playing, setPlaying] = useState(null);
  const [error, setError] = useState("");
  const current = useRef(null);
  const cache = useRef(new Map());
  const release = (request) => {
    if (!request) return;
    request.controller.abort();
    if (request.audio) {
      request.audio.onended = null;
      request.audio.onerror = null;
      request.audio.pause();
      request.audio.removeAttribute("src");
    }
    if (request.url) URL.revokeObjectURL(request.url);
  };
  const stop = () => {
    const previous = current.current;
    current.current = null;
    release(previous);
    setPlaying(null);
  };
  useEffect(() => () => {
    const previous = current.current;
    current.current = null;
    release(previous);
    cache.current.clear();
  }, [topicId]);

  const speak = async (raw, key) => {
    const text = typeof raw === "string" ? cleanMarkdown(raw).trim() : "";
    if (!text) return;
    if (!supported) {
      setError("Trình duyệt này không hỗ trợ phát âm.");
      return;
    }
    if (current.current && playing === key) { stop(); return; }
    stop();
    setError("");
    if (text.length > 160) {
      setError("Nội dung phát âm chỉ hỗ trợ từ hoặc cụm từ tối đa 160 ký tự.");
      return;
    }
    const request = { controller: new AbortController(), audio: null, url: null };
    const cacheKey = JSON.stringify([accent, slow, text]);
    current.current = request;
    setPlaying(key);
    const finish = (message = "") => {
      if (current.current !== request) return;
      current.current = null;
      release(request);
      setPlaying(null);
      if (message) setError(message);
    };
    try {
      let blob = cache.current.get(cacheKey);
      if (!blob) {
        const response = await api.post("/vocabulary/tts", {text, accent, slow}, {
          responseType: "blob", signal: request.controller.signal, timeout: 15000
        });
        if (current.current !== request) return;
        blob = response.data;
        if (!(blob instanceof Blob) || !/^audio\/mpeg(?:;|$)/i.test(blob.type) || !blob.size || blob.size > 4*1024*1024) {
          throw new Error("Invalid audio");
        }
        if (blob.size <= 128*1024) {
          if (cache.current.size >= 40) cache.current.delete(cache.current.keys().next().value);
          cache.current.set(cacheKey, blob);
        }
      }
      if (current.current !== request) return;
      request.url = URL.createObjectURL(blob);
      const audio = new Audio(request.url);
      request.audio = audio;
      audio.onended = () => finish();
      audio.onerror = () => finish("Không phát được tệp âm thanh. Hãy thử lại.");
      await audio.play();
    } catch (err) {
      if (current.current !== request) return;
      if (err.name === "NotAllowedError") finish("Giọng đọc đã tải. Chạm nút loa lần nữa để phát.");
      else if (err.response?.status === 429) finish("Giọng đọc đang bận. Hãy đợi một chút rồi thử lại.");
      else finish("Giọng đọc chuẩn tạm thời chưa khả dụng. Hãy thử lại; không tự chuyển sang giọng khác.");
    }
  };
  return {supported, accent, setAccent: value => {stop(); setError(""); setAccent(value);},
    slow, setSlow: value => {stop(); setError(""); setSlow(value);},
    voiceLabel: VOCABULARY_VOICE_LABELS[accent], playing, error, speak};
}

// ======================================================
// ⭐️ NEW FEATURE — ADD WORD + AI SUGGESTION
// ======================================================

// API: Thêm từ vào Topic hiện có (dựa trên endpoint POST /topics/:topicId/words)
const addWordToTopic = async (topicId, wordData) => {
  const token = getAuthToken();
  // Endpoint này được gọi khi nhấn LƯU
  const response = await api.post(`/topics/${topicId}/words`, wordData, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

// API: Lấy gợi ý từ AI (chỉ gọi AI, không lưu DB)
const getAISuggestion = async (word) => {
  const token = getAuthToken();
  if (!token) throw new Error("Unauthorized: Missing token.");

  const response = await api.post(
    "/topics/generate-single",
    { title: word },
    { headers: { Authorization: `Bearer ${token}` } }
  );

  // ⭐️ ĐÃ SỬA LỖI: Backend trả về trực tiếp đối tượng từ vựng { word, definition, example } ⭐️
  const suggestion = response.data;

  // Kiểm tra tính hợp lệ cơ bản
  if (!suggestion || !suggestion.definition || !suggestion.example) {
    throw new Error(
      "Server AI không trả về gợi ý hợp lệ (thiếu nghĩa hoặc ví dụ)."
    );
  }

  return {
    definition: suggestion.definition || "",
    example: suggestion.example || "",
  };
};

// ========================================================
// ⭐️ COMPONENT CHÍNH
// ========================================================

function TopicDetailsPage() {
  const { topicId } = useParams();
  const navigate = useNavigate();
  const pronunciation = useVocabularySpeech(topicId);

  const [itemData, setItemData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // State cho form thêm từ
  const [showAddForm, setShowAddForm] = useState(false);
  const [newWord, setNewWord] = useState("");
  const [newDef, setNewDef] = useState("");
  const [newEx, setNewEx] = useState("");

  // AI Suggest
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState(null);
  const [aiError, setAiError] = useState(null);

  // Load Data
  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      try {
        const data = await fetchCombinedData(topicId);
        setItemData(data);
      } catch (error) {
        console.error("Lỗi khi tải chi tiết:", error);
        if (error.response?.status === 401) {
          navigate("/login");
        } else {
          navigate("/vocabulary");
        }
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, [topicId, navigate]);

  // ===============================================
  // Hàm gọi AI (gợi ý)
  // ===============================================
  const handleAISuggest = async () => {
    if (!newWord.trim()) {
      setAiError("Nhập từ cần gợi ý trước.");
      return;
    }

    setAiLoading(true);
    setAiSuggestion(null);
    setAiError(null);

    try {
      const suggestion = await getAISuggestion(newWord.trim());
      setAiSuggestion(suggestion);
    } catch (err) {
      console.error("AI suggestion error:", err);
      const serverMsg =
        err.response?.data?.message || err.message || String(err);
      setAiError(serverMsg);
      alert("Lỗi AI: " + serverMsg);
    } finally {
      setAiLoading(false);
    }
  };

  // ===============================================
  // Lưu từ mới
  // ===============================================
  const handleSaveWord = async () => {
    if (!newWord.trim() || !newDef.trim()) {
      alert("Vui lòng nhập ít nhất từ và nghĩa.");
      return;
    }

    try {
      const payload = {
        word: newWord.trim(),
        definition: newDef.trim(),
        example: newEx.trim(),
      };

      // ⭐️ Gọi API ADD WORD (endpoint POST /topics/:topicId/words) ⭐️
      await addWordToTopic(topicId, payload);

      // reload data để cập nhật danh sách
      const refreshed = await fetchCombinedData(topicId);
      setItemData(refreshed);

      // reset form
      setShowAddForm(false);
      setNewWord("");
      setNewDef("");
      setNewEx("");
      setAiSuggestion(null);
      setAiError(null);
    } catch (err) {
      console.error("Lỗi khi lưu từ:", err);
      const msg = err.response?.data?.message || err.message || String(err);
      alert("Lỗi khi lưu: " + msg);
    }
  };

  // ===============================================
  // Giao diện chính
  // ===============================================

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#fff7f0] flex flex-col">
        <Header />
        <div className="h-20 sm:h-24"></div>
        <div className="grow text-center p-8 text-xl">Đang tải chi tiết...</div>
        <Footer />
      </div>
    );
  }

  if (!itemData) {
    return (
      <div className="min-h-screen bg-[#fff7f0] flex flex-col">
        <Header />
        <div className="h-20 sm:h-24"></div>
        <div className="grow text-center p-8 text-xl text-red-600">
          Không tìm thấy nội dung này.
        </div>
        <Footer />
      </div>
    );
  }

  const { title, type, items } = itemData;

  return (
    <div className="min-h-screen bg-[#fff7f0] relative flex flex-col">
      <Header />
      <main className="grow study-tools-main relative z-10">
        <div className="flex items-start justify-between mb-6">
          <button
            onClick={() =>
              navigate(type === "topic" ? "/vocabulary" : "/flashcard-hub")
            }
            className="study-back px-4 py-2 transition"
          >
            ← Trở về {type === "topic" ? "Chủ đề" : "Hub Flashcard"}
          </button>

          {/* KHỐI NÚT */}
          <div className="flex items-center gap-3">
            {/* Chỉ hiển thị nút Thêm từ mới khi là topic */}
            {type === "topic" && (
              <button
                className={`px-4 py-2 rounded-full font-semibold transition duration-300 shadow-md flex items-center gap-2 
                  ${
                    showAddForm
                      ? "bg-red-100 text-red-700 border-red-400 hover:bg-red-200"
                      : "bg-white text-gray-700 border border-gray-300 hover:border-red-500 hover:text-red-600"
                  }`}
                onClick={() => setShowAddForm((prev) => !prev)}
                aria-expanded={showAddForm}
              >
                {/* Icon + */}
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 640 640"
                  className="h-5 w-5 fill-red-600"
                >
                  <path d="M352 128C352 110.3 337.7 96 320 96C302.3 96 288 110.3 288 128L288 288L128 288C110.3 288 96 302.3 96 320C96 337.7 110.3 352 128 352L288 352L288 512C288 529.7 302.3 544 320 544C337.7 544 352 529.7 352 512L352 352L512 352C529.7 352 544 337.7 544 320C544 302.3 529.7 288 512 288L352 288L352 128z" />
                </svg>
                <span className="text-sm">Thêm từ mới</span>
              </button>
            )}

            {/* Nút Luyện Tập: hiển thị nếu items tồn tại (không phụ thuộc type) */}
            {items?.length > 0 && (
              <button
                onClick={() => navigate(`/flashcard/${itemData.id}`)}
                className="px-5 py-2.5 bg-green-600 text-white rounded-full text-sm font-bold hover:bg-green-700 transition duration-300 shadow-lg flex items-center gap-2"
              >
                Luyện Tập
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M14 5l7 7m0 0l-7 7m7-7H3"
                  />
                </svg>
              </button>
            )}
          </div>
        </div>

        <h1 className="text-4xl font-extrabold mb-4 study-accent">
          {title}
          <span className="text-xl text-gray-500 ml-3">
            ({type === "topic" ? "Từ vựng" : "Bộ Flashcard"})
          </span>
        </h1>

        <p className="text-gray-600 mb-6">
          Tổng cộng: {items?.length || 0} mục.
        </p>

        {/* =============================================
            ⭐️ FORM THÊM TỪ (Đã đồng bộ giao diện)
            ============================================= */}
        {showAddForm && (
          <div className="study-panel p-5 mb-8">
            {" "}
            {/* rounded-xl cho đồng bộ */}
            <h2 className="text-xl font-bold mb-3 text-gray-700">
              Thêm Từ Vựng
            </h2>
            <label className="font-semibold text-gray-600">Từ vựng:</label>
            <input
              className="w-full p-3 border border-gray-300 rounded-lg focus:border-red-500 focus:ring-1 focus:ring-red-500 outline-none mb-4 transition duration-200"
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              placeholder="Ví dụ: abandon"
            />
            <div className="flex items-center gap-3 mb-4">
              <button
                onClick={handleAISuggest}
                // Nút Gợi ý: Đã đồng bộ style
                className="px-5 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 shadow-md transition duration-200 font-semibold text-sm"
                disabled={aiLoading} // Thêm disabled khi đang tải
              >
                {aiLoading ? "Đang gọi AI..." : "Gợi ý bằng AI"}
              </button>

              {aiLoading && (
                <span className="text-red-600 font-medium">
                  AI đang xử lý...
                </span>
              )}
              {aiError && (
                <span className="text-sm text-red-600 font-medium">
                  {aiError}
                </span>
              )}
            </div>
            {/* Hiển thị gợi ý AI */}
            {aiSuggestion && (
              <div className="border p-4 rounded-lg bg-red-50 mb-4 shadow-sm">
                <h3 className="font-bold text-red-700">Gợi ý từ AI:</h3>

                <p className="mt-2 text-gray-700">
                  <b>Nghĩa:</b> {aiSuggestion.definition}
                </p>
                <p className="mt-1 text-gray-500">
                  <b>Ví dụ:</b> {aiSuggestion.example}
                </p>

                <div className="flex gap-3 mt-4">
                  <button
                    onClick={() => {
                      setNewDef(aiSuggestion.definition);
                      setNewEx(aiSuggestion.example);
                    }}
                    // Nút Dùng gợi ý: Đã đồng bộ style
                    className="px-4 py-2 bg-green-600 text-white rounded-xl shadow-md hover:bg-green-700 transition duration-200 font-semibold text-sm"
                  >
                    Dùng gợi ý
                  </button>

                  <button
                    onClick={handleAISuggest}
                    // Nút Tạo lại: Đã đồng bộ style
                    className="px-4 py-2 bg-yellow-600 text-white rounded-xl shadow-md hover:bg-yellow-700 transition duration-200 font-semibold text-sm"
                  >
                    Tạo lại
                  </button>

                  <button
                    onClick={() => {
                      setAiSuggestion(null);
                      setAiError(null);
                    }}
                    // Nút Bỏ qua: Đã đồng bộ style
                    className="px-4 py-2 bg-gray-500 text-white rounded-full shadow-md hover:bg-gray-600 transition duration-200 font-semibold text-sm"
                  >
                    Bỏ qua
                  </button>
                </div>
              </div>
            )}
            <label className="font-semibold mt-4 block text-gray-600">
              Nghĩa:
            </label>
            <input
              className="w-full p-3 border border-gray-300 rounded-lg focus:border-red-500 focus:ring-1 focus:ring-red-500 outline-none mb-4 transition duration-200"
              value={newDef}
              onChange={(e) => setNewDef(e.target.value)}
            />
            <label className="font-semibold text-gray-600">Ví dụ:</label>
            <input
              className="w-full p-3 border border-gray-300 rounded-lg focus:border-red-500 focus:ring-1 focus:ring-red-500 outline-none mb-4 transition duration-200"
              value={newEx}
              onChange={(e) => setNewEx(e.target.value)}
            />
            <div className="flex gap-4 mt-4">
              <button
                onClick={handleSaveWord}
                // Nút Lưu: Đã đồng bộ style
                className="study-primary px-6 py-2.5 rounded-xl transition font-bold"
              >
                Lưu
              </button>

              <button
                onClick={() => {
                  setShowAddForm(false);
                  setAiSuggestion(null);
                  setAiError(null);
                }}
                // Nút Đóng: Đã đồng bộ style
                className="px-6 py-2.5 bg-gray-300 text-gray-700 rounded-full shadow-md hover:bg-gray-400 transition duration-200 font-semibold"
              >
                Đóng
              </button>
            </div>
          </div>
        )}
        {type === "topic" && items?.length > 0 && (
          <section className="vocab-pronunciation" aria-label="Giọng đọc từ vựng">
            <div className="vocab-pronunciation-label">
              <span className="vocab-pronunciation-icon"><FontAwesomeIcon icon={faVolumeHigh} /></span>
              <div><strong>Phát âm tiếng Anh</strong><small>{pronunciation.supported
                ? pronunciation.voiceLabel
                : "Trình duyệt không hỗ trợ phát âm"}</small></div>
            </div>
            {pronunciation.supported && <div className="vocab-pronunciation-controls">
              <div className="vocab-pronunciation-segments" role="group" aria-label="Giọng đọc">
                <button type="button" aria-pressed={pronunciation.accent === "en-US"} onClick={() => pronunciation.setAccent("en-US")}>Mỹ</button>
                <button type="button" aria-pressed={pronunciation.accent === "en-GB"} onClick={() => pronunciation.setAccent("en-GB")}>Anh</button>
              </div>
              <div className="vocab-pronunciation-segments" role="group" aria-label="Tốc độ đọc">
                <button type="button" aria-pressed={!pronunciation.slow} onClick={() => pronunciation.setSlow(false)}>Thường</button>
                <button type="button" aria-pressed={pronunciation.slow} onClick={() => pronunciation.setSlow(true)}>Chậm</button>
              </div>
            </div>}
            {pronunciation.error && <p className="vocab-pronunciation-error" role="alert">{pronunciation.error}</p>}
          </section>
        )}
        {/* DANH SÁCH TỪ */}
        <div className="space-y-3 pb-20">
          {items?.map((item, index) => (
            <div
              key={index}
              className="study-list-card flex justify-between items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-xl font-bold text-gray-800">
                    {cleanMarkdown(item.front)}
                  </p>

                  {type === "topic" && (
                    <button type="button" className="vocab-speak-button"
                      aria-label={pronunciation.playing === index ? `Dừng đọc từ ${cleanMarkdown(item.front)}` : `Đọc từ ${cleanMarkdown(item.front)}`}
                      aria-pressed={pronunciation.playing === index}
                      onClick={() => pronunciation.speak(item.front, index)}>
                      <FontAwesomeIcon icon={pronunciation.playing === index ? faStop : faVolumeHigh} />
                    </button>
                  )}
                </div>

                <p className="text-md text-gray-600 mt-1">
                  <span className="font-semibold">
                    {type === "topic" ? "Định nghĩa:" : "Mặt sau:"}
                  </span>{" "}
                  {cleanMarkdown(item.back)}
                </p>
                {item.example && (
                  <p className="text-sm italic text-gray-500 mt-1">
                    <span className="font-semibold">
                      {type === "topic" ? "Ví dụ:" : "Hint/Ví dụ:"}
                    </span>{" "}
                    {cleanMarkdown(item.example)}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default TopicDetailsPage;
