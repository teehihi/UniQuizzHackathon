import { motion } from 'framer-motion';
import { useState } from 'react';

export default function Leaderboard({ data = {} }) {
  const [timeRange, setTimeRange] = useState('week'); // week, month, all

  const { rows: leaderboardData = [], currentUser = null } = data[timeRange] || {};
  const getRankColor = (rank) => {
    if (rank === 1) return 'text-yellow-500';
    if (rank === 2) return 'text-gray-400';
    if (rank === 3) return 'text-orange-600';
    return 'text-gray-600 dark:text-gray-400';
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100">
          Bảng Xếp Hạng 🏆
        </h2>

        {/* Time Range Selector */}
        <div className="flex gap-2">
          {['week', 'month', 'all'].map((range) => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all duration-200 ${
                timeRange === range
                  ? 'bg-red-600 text-white shadow-md'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
            >
              {range === 'week' ? 'Tuần' : range === 'month' ? 'Tháng' : 'Tất cả'}
            </button>
          ))}
        </div>
      </div>

      <p className="mb-4 text-xs text-gray-500 dark:text-gray-400">Tổng điểm luyện tập tốt nhất của từng quiz; người học khác được ẩn danh.</p>
      {!leaderboardData.length && <p className="text-center text-gray-500 py-8">Chưa có lượt làm quiz.</p>}
      {/* Leaderboard List */}
      <div className="space-y-2">
        {leaderboardData.map((user, index) => (
          <motion.div
            key={index}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.05 }}
            className={`flex items-center gap-4 p-3 rounded-lg transition-all duration-200 ${
              user.isCurrentUser
                ? 'bg-gradient-to-r from-red-50 to-orange-50 dark:from-red-900/20 dark:to-orange-900/20 border-2 border-red-300 dark:border-red-700 shadow-md'
                : 'bg-gray-50 dark:bg-gray-900/50 hover:bg-gray-100 dark:hover:bg-gray-900'
            }`}
          >
            {/* Rank */}
            <div className={`text-2xl font-bold ${getRankColor(user.rank)} w-8 text-center`}>
              {user.rank}
            </div>

            {/* Avatar */}
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-red-400 to-orange-400 flex items-center justify-center text-white font-bold text-sm">
              {user.name.charAt(0)}
            </div>

            {/* User Info */}
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h3 className={`font-semibold ${user.isCurrentUser ? 'text-red-600 dark:text-red-400' : 'text-gray-800 dark:text-gray-100'}`}>
                  {user.name}
                </h3>
                {user.isCurrentUser && (
                  <span className="px-2 py-0.5 bg-red-600 text-white text-xs rounded-full">Bạn</span>
                )}
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400">
                {user.quizzes} quiz khác nhau
              </p>
            </div>

            {/* Score & Trend */}
            <div className="text-right">
              <div className="flex items-center gap-1 justify-end">
                <span className="text-lg font-bold text-gray-800 dark:text-gray-100">
                  {user.score.toLocaleString()}
                </span>
                
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400">điểm</p>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Your Stats Summary */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
        className="mt-6 p-4 bg-gradient-to-r from-red-50 to-orange-50 dark:from-red-900/20 dark:to-orange-900/20 rounded-lg border border-red-200 dark:border-red-800"
      >
        <div className="text-center">
          <div className="text-2xl font-bold text-red-600 dark:text-red-400">{currentUser ? '#' + currentUser.rank : '—'}</div>
          <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">Hạng của bạn</div>
        </div>
      </motion.div>

      {/* Motivational Message */}
      <div className="mt-4 text-center">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Hoàn thành quiz để cập nhật bảng xếp hạng.
        </p>
      </div>
    </div>
  );
}
