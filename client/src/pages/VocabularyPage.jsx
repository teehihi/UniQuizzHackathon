// client/src/pages/VocabularyPage.jsx

import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBookOpen, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import './VocabularyPage.css';
import StudyBanner from "../components/StudyBanner";
import Header from "../components/Header.jsx"; 
import Footer from "../components/Footer.jsx"; 
import { getAuthToken } from '../utils/auth.js';
import FallingBlossoms from '../components/FallingBlossoms.jsx';

// ⭐ IMPORT FRAMER MOTION
import { motion, AnimatePresence } from 'framer-motion';

// ⚠️ MOCK/INLINE LOGIC (Giữ nguyên API logic)
const mockToken = getAuthToken(); 
const API_BASE_URL = import.meta.env.VITE_API_URL 
    ? `${import.meta.env.VITE_API_URL}/api` 
    : 'http://localhost:5002/api';

const fetchTopics = async (token) => {
    const response = await fetch(`${API_BASE_URL}/topics`, {
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    });
    if (!response.ok) {
        if (response.status === 401) throw new Error("Unauthorized");
        throw new Error("Lỗi khi tải danh sách chủ đề.");
    }
    return response.json();
};

const generateNewTopic = async (title, token) => {
    const response = await fetch(`${API_BASE_URL}/topics/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ title }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Lỗi khi tạo chủ đề AI.");
    return data;
};
// --------------------------------------------------------------------------------

// ⭐ 1. COMPONENT MODAL SỬ DỤNG FRAMER MOTION ⭐
const NotificationModal = ({ message, type, onClose }) => {
    const bgColor = type === 'success' ? 'bg-green-600' : 'bg-red-600';
    const title = type === 'success' ? 'Thành công!' : 'Lỗi!';

    const backdropVariants = {
        visible: { opacity: 1, backdropFilter: 'blur(2px)' },
        hidden: { opacity: 0, backdropFilter: 'blur(0px)' }
    };

    const modalVariants = {
        hidden: { y: "-100vh", opacity: 0 },
        visible: { y: "0", opacity: 1, transition: { delay: 0.1, duration: 0.3 } },
    };

    return (
        <AnimatePresence>
            {message && (
                <motion.div
                    className="fixed inset-0 bg-black/50 flex items-center justify-center z-1000"
                    variants={backdropVariants}
                    initial="hidden"
                    animate="visible"
                    exit="hidden"
                    onClick={onClose} 
                >
                    <motion.div
                        className="bg-white p-6 rounded-xl shadow-2xl w-full max-w-sm transform transition-all duration-300"
                        variants={modalVariants}
                        onClick={(e) => e.stopPropagation()} 
                    >
                        <div className={`py-2 px-4 rounded-t-lg ${bgColor} text-white font-bold text-center -mx-6 -mt-6 mb-4`}>
                            {title}
                        </div>
                        <p className="text-gray-700 mb-6 text-center">{message}</p>
                        <button
                            onClick={onClose}
                            className="w-full py-4 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 transition"
                        >
                            OK
                        </button>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
// --------------------------------------------------------------------------------

function VocabularyPage() {
    const token = typeof window !== 'undefined' ? (window.localStorage.getItem("token") || mockToken) : mockToken; 
    const isAuthenticated = !!token;
    const navigate = useNavigate();
    
    const [topics, setTopics] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [newTopicTitle, setNewTopicTitle] = useState('');
    const [isGenerating, setIsGenerating] = useState(false);
    
    // ⭐ 2. STATE CHO MODAL
    const [modalMessage, setModalMessage] = useState(null);
    const [modalType, setModalType] = useState('success'); 
    
    useEffect(() => {
        if (!isAuthenticated) {
            navigate('/login');
            return;
        }
        const loadTopics = async () => {
            try {
                const data = await fetchTopics(token);
                setTopics(data);
            } catch (error) {
                console.error("Lỗi khi tải chủ đề:", error);
            } finally {
                setIsLoading(false);
            }
        };
        loadTopics();
    }, [isAuthenticated, token, navigate]);

    const handleGenerate = async (e) => {
        e.preventDefault();
        if (!newTopicTitle.trim()) return;
        setIsGenerating(true);
        try {
            const topicTitle = newTopicTitle;
            const newTopic = await generateNewTopic(topicTitle, token);
            setTopics([newTopic, ...topics]); 
            setNewTopicTitle('');
            
            // ⭐ 3. HIỂN THỊ MODAL THÀNH CÔNG
            setModalMessage(`Tạo chủ đề "${topicTitle}" thành công!`);
            setModalType('success');

        } catch (error) {
            console.error("Lỗi khi tạo chủ đề AI:", error);
            
            // ⭐ 4. HIỂN THỊ MODAL THẤT BẠI
            setModalMessage(`Lỗi: Không thể tạo chủ đề. ${error.message}`);
            setModalType('error');

        } finally {
            setIsGenerating(false);
        }
    };
    
    // ⭐ HÀM ĐÓNG MODAL
    const handleCloseModal = () => {
        setModalMessage(null);
    };


    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#fff7f0] flex flex-col">
                <Header />
                <div className="grow text-center p-8 text-xl">Đang tải danh sách chủ đề...</div>
                <Footer />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#fff7f0] relative flex flex-col">
            <FallingBlossoms ambient />
            <Header />
            <main className="grow study-tools-main relative z-10">
                <StudyBanner label="FLASHCARD STUDIO" title="Học từ vựng" highlight="theo chủ đề." description="Tạo chủ đề mới bằng AI hoặc chọn bộ từ vựng có sẵn để luyện tập theo nhịp của mình." illustration="flashcard" link="/flashcard-hub" linkLabel="Về Flashcard Hub" />
                
                {/* Form Tạo Chủ Đề Mới */}
                <form onSubmit={handleGenerate} className="study-panel p-5 sm:p-6 mb-6">
                    <div className="study-section-label">TẠO BẰNG AI</div><h2 className="study-tool-head mb-3">Tạo chủ đề mới</h2>
                    <input
                        type="text"
                        value={newTopicTitle}
                        onChange={(e) => setNewTopicTitle(e.target.value)}
                        placeholder="Nhập tên chủ đề bạn muốn học..." aria-label="Tên chủ đề"
                        className="w-full p-4 border border-gray-300 rounded-lg mb-3"
                        required
                    />
                    <button
                        type="submit"
                        className="study-primary w-full py-3 rounded-xl font-bold transition"
                        disabled={isGenerating}
                    >
                        {isGenerating ? 'Đang tạo (vui lòng chờ 10-20s)...' : 'Tạo Chủ Đề Từ Vựng Ngay'}
                    </button>
                </form>

                <section className="vocab-library" aria-labelledby="vocab-library-heading">
                    <div className="vocab-library-heading">
                        <h2 id="vocab-library-heading">Danh sách chủ đề hiện có <span>{topics.length}</span></h2>
                    </div>
                    {topics.length ? (
                        <div className="vocab-library-list">
                            <div className="vocab-library-columns" aria-hidden="true">
                                <span>Chủ đề</span><span>Số từ</span><span />
                            </div>
                            <ul className="vocab-library-rows">
                                {topics.map(topic => (
                                    <li key={topic._id}>
                                        <Link className="vocab-library-row" to={`/topic-details/${topic._id}`}>
                                            <div className="vocab-library-topic">
                                                <span className="vocab-library-icon" aria-hidden="true"><FontAwesomeIcon icon={faBookOpen} /></span>
                                                <div className="vocab-library-name">
                                                    <h3>{topic.title}</h3>
                                                    <p>{topic.isSystem ? 'Chủ đề hệ thống' : `Tác giả: ${topic.author || 'Bạn'}`}</p>
                                                </div>
                                            </div>
                                            <span className="vocab-library-count">{Array.isArray(topic.words) ? `${topic.words.length} từ` : 'Đang tải…'}</span>
                                            <FontAwesomeIcon className="vocab-library-arrow" icon={faChevronRight} aria-hidden="true" />
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ) : (
                        <div className="vocab-library-empty">
                            <FontAwesomeIcon icon={faBookOpen} aria-hidden="true" />
                            <div><strong>Chưa có chủ đề nào</strong><p>Tạo chủ đề đầu tiên ở trên để bắt đầu học từ vựng.</p></div>
                        </div>
                    )}
                </section>
            </main>
            <Footer />
            
            {/* ⭐ 5. RENDER MODAL ⭐ */}
            <NotificationModal 
                message={modalMessage} 
                type={modalType} 
                onClose={handleCloseModal} 
            />
        </div>
    );
}

export default VocabularyPage;