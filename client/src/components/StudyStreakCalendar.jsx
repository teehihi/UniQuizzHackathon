import { motion } from 'framer-motion';
import { useState } from 'react';

export default function StudyStreakCalendar({ studyData = [] }) {
  const [hoveredDay, setHoveredDay] = useState(null);

  const weeks = [];
  for (let i = 0; i < studyData.length; i += 7) {
    weeks.push(studyData.slice(i, i + 7).map(item => ({
      ...item,
      date: new Date(item.date + 'T00:00:00Z')
    })));
  }

  const getColorClass = (level) => {
    const colors = {
      0: 'bg-gray-100 dark:bg-gray-700',
      1: 'bg-green-200 dark:bg-green-900',
      2: 'bg-green-400 dark:bg-green-700',
      3: 'bg-green-600 dark:bg-green-500',
      4: 'bg-green-800 dark:bg-green-400'
    };
    return colors[level] || colors[0];
  };

  const monthLabels = weeks[0]?.map(day => day.date.toLocaleDateString('vi-VN', { weekday: 'short', timeZone: 'UTC' })) || [];

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
      <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-4">
        Chuỗi Học Tập 🔥
      </h2>
      
      <div className="overflow-x-auto">
        <div className="inline-flex gap-1">
          {/* Day labels */}
          <div className="flex flex-col gap-1 mr-2">
            
            {monthLabels.map((label, i) => (
              <div key={i} className="h-3 text-xs text-gray-500 dark:text-gray-400 flex items-center">
                {label}
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="flex flex-col gap-1">
              {week.map((day, dayIndex) => (
                <div
                  key={dayIndex}
                  className="relative w-3 h-3"
                >
                  <motion.div
                    className={`absolute inset-0 rounded-sm ${getColorClass(day.level)} cursor-pointer`}
                    whileHover={{ 
                      scale: 1.8,
                      zIndex: 50
                    }}
                    transition={{ duration: 0.15, ease: "easeOut" }}
                    onMouseEnter={() => setHoveredDay(day)}
                    onMouseLeave={() => setHoveredDay(null)}
                    title={`${day.date.toLocaleDateString('vi-VN', { timeZone: 'UTC' })}: ${day.count} lượt làm quiz`}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Tooltip */}
      {hoveredDay && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 p-3 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700"
        >
          <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
            {hoveredDay.date.toLocaleDateString('vi-VN', { 
              weekday: 'long', 
              year: 'numeric', 
              month: 'long', 
              day: 'numeric', timeZone: 'UTC' 
            })}
          </p>
          <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
            {hoveredDay.count} lượt làm quiz
          </p>
        </motion.div>
      )}

      {!studyData.some(day => day.count) && <p className="text-sm text-gray-500 dark:text-gray-400 mt-3">Chưa có lượt làm quiz trong 12 tuần qua.</p>}
      {/* Legend */}
      <div className="flex items-center gap-2 mt-4 text-xs text-gray-600 dark:text-gray-400">
        <span>Ít</span>
        <div className="flex gap-1">
          {[0, 1, 2, 3, 4].map(level => (
            <div key={level} className={`w-3 h-3 rounded-sm ${getColorClass(level)}`}></div>
          ))}
        </div>
        <span>Nhiều</span>
      </div>
    </div>
  );
}
