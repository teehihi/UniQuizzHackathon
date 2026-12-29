// client/src/pages/RAGDocumentsPage.jsx - RAG Documents Page với Header/Footer
import React, { useState } from 'react';
import StudyBanner from "../components/StudyBanner";
import Header from '../components/Header';
import Footer from '../components/Footer';
import RAGDocuments from '../components/RAGDocuments';
import RAGDemo from '../components/RAGDemo';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { 
  faBook, faFlask
} from '@fortawesome/free-solid-svg-icons';
const RAGDocumentsPage = () => {
  const [activeTab, setActiveTab] = useState('documents');

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors duration-300">
      <Header />
      <main className="rag-library-main">
        <div>
          <StudyBanner label="THƯ VIỆN HỌC TẬP" title="Thư viện tài liệu." description="Quản lý tài liệu đã lưu và khám phá khả năng tìm kiếm kiến thức bằng RAG." illustration="mentor" illustrationLabel="RAG" />
          {/* Tab Navigation */}
          <div className="mb-6">
            <div className="rag-tabs flex gap-1">
              <button
                onClick={() => setActiveTab('documents')}
                aria-pressed={activeTab==='documents'}
                className={`flex-1 px-4 py-2 rounded-md transition-colors text-sm font-medium ${
                  activeTab === 'documents'
                    ? 'bg-blue-500 text-white'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
              >
                <FontAwesomeIcon icon={faBook} className="" />
                <i className="fas fa-book mr-2"></i>Thư viện tài liệu
              </button>
              <button
                onClick={() => setActiveTab('demo')}
                aria-pressed={activeTab==='demo'}
                className={`flex-1 px-4 py-2 rounded-md transition-colors text-sm font-medium ${
                  activeTab === 'demo'
                    ? 'bg-blue-500 text-white'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
              >
                <FontAwesomeIcon icon={faFlask} className="" />
                Test RAG
              </button>
            </div>
          </div>

          {/* Tab Content */}
          {activeTab === 'documents' ? <RAGDocuments /> : <RAGDemo />}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default RAGDocumentsPage;