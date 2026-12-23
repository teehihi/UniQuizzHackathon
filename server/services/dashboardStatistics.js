// Personal quiz practice statistics (Vietnam time, UTC+7).
const DAY = 86400000;
const OFFSET = 7 * 3600000;
const dayKey = (date) => new Date(new Date(date).getTime() + OFFSET).toISOString().slice(0, 10);
const dateOffset = (key, days) => new Date(Date.parse(key) + days * DAY).toISOString().slice(0, 10);
const average = (items) => items.length ? Math.round(items.reduce((sum, item) => sum + item.score, 0) / items.length) : null;
function grade(questions, answers) {
  if (!questions.length || !Array.isArray(answers) || answers.length !== questions.length) return null;
  let correct = 0;
  for (let i = 0; i < questions.length; i++) {
    const answer = answers[i];
    if (answer !== null && (typeof answer !== 'string' || !questions[i].options.includes(answer))) return null;
    if (answer !== null && answer === questions[i].answer) correct++;
  }
  return { correct, total: questions.length, score: Math.round(correct * 100 / questions.length) };
}
function summarize(attempts, now = new Date()) {
  const today = dayKey(now);
  const byDay = new Map();
  for (const attempt of attempts) {
    const key = dayKey(attempt.finishedAt);
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(attempt);
  }
  let cursor = byDay.has(today) ? today : dateOffset(today, -1);
  let studyStreak = 0;
  while (byDay.has(cursor)) {
    studyStreak++;
    cursor = dateOffset(cursor, -1);
  }
  let longestStreak = 0, running = 0, previous = null;
  for (const key of [...byDay.keys()].sort()) {
    running = previous && dateOffset(previous, 1) === key ? running + 1 : 1;
    longestStreak = Math.max(longestStreak, running);
    previous = key;
  }
  const statsForDay = (key) => {
    const items = byDay.get(key) || [];
    return { date: key, day: key.slice(8) + '/' + key.slice(5, 7), count: items.length, quizzes: items.length, level: Math.min(4, items.length), score: average(items) };
  };
  return {
    completedQuizzes: new Set(attempts.map(a => String(a.deckId))).size,
    totalAttempts: attempts.length,
    averageScore: average(attempts),
    studyStreak, longestStreak,
    perfectScore: attempts.some(a => a.correct === a.total && a.total > 0),
    progress: Array.from({ length: 7 }, (_, i) => statsForDay(dateOffset(today, i - 6))),
    studyData: Array.from({ length: 84 }, (_, i) => statsForDay(dateOffset(today, i - 83))),
  };
}
module.exports = { grade, summarize, dayKey, dateOffset };
