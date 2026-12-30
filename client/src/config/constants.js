// App Configuration
export const APP_CONFIG = {
  getBaseUrl: () => (import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/+$/, '')
};

// App Info
export const APP_INFO = {
  name: 'UniQuizz',
  tagline: 'Học nhanh, nhớ lâu, tiết kiệm thời gian',
  description: 'Tạo quiz tự động từ file .docx bằng AI',
  email: 'teeforwork21@gmail.com',
  facebook: 'https://www.facebook.com/nhatthien.nguyen.566'
};
