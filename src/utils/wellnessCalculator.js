export const calculateWellnessScore = (habits, logs) => {
  const categoryWeights = {
    fitness:       0.3,
    nutrition:     0.25,
    sleep:         0.25,
    mindfulness:   0.15,
    mental_health: 0.05,
    productivity:  0.05,
  };

  let totalScore  = 0;
  let totalWeight = 0;

  habits.forEach(habit => {
    const habitLogs = logs.filter(log => log.habit_id === habit.id);
    const weekAgo   = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const recentLogs     = habitLogs.filter(log => new Date(log.log_date) >= weekAgo);
    const completionRate = recentLogs.length > 0
      ? recentLogs.filter(log => log.completed).length / recentLogs.length
      : 0;

    const weight  = categoryWeights[habit.category] || 0.1;
    totalScore  += completionRate * weight * 100;
    totalWeight += weight;
  });

  return totalWeight > 0 ? Math.round(totalScore / totalWeight) : 0;
};

export const calculateStreak = (logs) => {
  if (!logs || logs.length === 0) return 0;

  // Only keep completed logs, get unique dates, sort newest first
  const completedDates = [...new Set(
    logs
      .filter(l => l.completed)
      .map(l => l.log_date.slice(0, 10)) // ensure "YYYY-MM-DD" format
  )].sort().reverse();

  if (completedDates.length === 0) return 0;

  const today     = new Date();
  const todayStr  = today.toISOString().split('T')[0];

  const yesterday = new Date(Date.now() - 86400000);
  const yestStr   = yesterday.toISOString().split('T')[0];

  // ← Key fix: streak must start from today OR yesterday
  // If newest completed log is older than yesterday → streak is 0
  if (completedDates[0] !== todayStr && completedDates[0] !== yestStr) {
    return 0;
  }

  let streak    = 1;
  let checkDate = completedDates[0];

  for (let i = 1; i < completedDates.length; i++) {
    // What day comes before checkDate?
    const prev = new Date(checkDate);
    prev.setDate(prev.getDate() - 1);
    const prevStr = prev.toISOString().split('T')[0];

    if (completedDates[i] === prevStr) {
      // Consecutive day found — extend streak
      streak++;
      checkDate = prevStr;
    } else {
      // Gap found — streak ends
      break;
    }
  }

  return streak;
};