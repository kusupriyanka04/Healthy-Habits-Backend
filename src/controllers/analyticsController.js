import { supabase } from '../services/supabaseService.js';
import { calculateWellnessScore } from '../utils/wellnessCalculator.js';

// export const getWellnessScore = async (req, res) => {
//   try {
//     const userId = req.user.id;

//     const { data: habits } = await supabase
//       .from('habits')
//       .select('*')
//       .eq('user_id', userId);

//     if (!habits || habits.length === 0) {
//       return res.json({ score: 0, level: 'Needs Work' });
//     }

//     const habitIds = habits.map(h => h.id);

//     const { data: logs } = await supabase
//       .from('habit_logs')
//       .select('*')
//       .in('habit_id', habitIds)
//       .gte('log_date', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);

//     const score = calculateWellnessScore(habits, logs || []);
//     const level = score >= 70 ? 'Excellent' : score >= 40 ? 'Good' : 'Needs Work';

//     res.json({ score, level });
//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };

export const getWellnessScore = async (req, res) => {
  try {
    const userId = req.user.id;
    const today  = new Date().toISOString().split('T')[0]; // ← today only

    const { data: habits } = await supabase
      .from('habits')
      .select('id, target_value')
      .eq('user_id', userId);

    if (!habits || habits.length === 0) {
      return res.json({ score: 0, level: 'Needs Work' });
    }

    // ← Get only today's logs
    const { data: todayLogs } = await supabase
      .from('habit_logs')
      .select('habit_id, value, completed')
      .in('habit_id', habits.map(h => h.id))
      .eq('log_date', today);   // ← today only, not 7 days

    const totalHabits    = habits.length;
    const completedToday = todayLogs?.filter(l => l.completed).length || 0;

    // Score = what % of today's habits are completed
    const score = Math.round((completedToday / totalHabits) * 100);

    const level = score >= 70 ? 'Excellent' : score >= 40 ? 'Good' : 'Needs Work';

    res.json({ score, level });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};


export const getHabitAnalytics = async (req, res) => {
  try {
    const userId = req.user.id;
    const today  = new Date().toISOString().split('T')[0]; // ← today's date

    const { data: habits } = await supabase
      .from('habits')
      .select('*')
      .eq('user_id', userId);

    if (!habits || habits.length === 0) return res.json([]);

    const analyticsData = await Promise.all(
      habits.map(async (habit) => {
        // ← Get TODAY's log only — not all-time
        const { data: todayLog } = await supabase
          .from('habit_logs')
          .select('value, completed')
          .eq('habit_id', habit.id)
          .eq('log_date', today)   // ← only today
          .maybeSingle();

        // ← Get all-time total logs count
        const { data: allLogs } = await supabase
          .from('habit_logs')
          .select('id')
          .eq('habit_id', habit.id);

        const target         = Number(habit.target_value) || 1;
        const todayValue     = Number(todayLog?.value)    || 0;
        const todayDone      = Boolean(todayLog?.completed);
        const totalLogs      = allLogs?.length            || 0;

        // ← Completion rate = today's progress vs target (not all-time)
        const completionRate = Math.min(
          Math.round((todayValue / target) * 100),
          100
        );

        return {
          habitId:        habit.id,
          id:             habit.id,          // ← needed by calendar
          name:           habit.name,
          category:       habit.category,
          unit:           habit.unit        || 'times',  // ← needed by frontend
          target_value:   target,                        // ← needed by frontend
          created_at:     habit.created_at,              // ← needed by calendar filter
          today_value:    todayValue,        // ← how much done today
          today_done:     todayDone,         // ← target reached today?
          totalLogs,                         // ← all-time log count
          completionRate,                    // ← today's % only
        };
      })
    );

    res.json(analyticsData);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getWeeklySummary = async (req, res) => {
  try {
    const userId  = req.user.id;
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const { data: habits } = await supabase
      .from('habits')
      .select('id')
      .eq('user_id', userId);

    if (!habits || habits.length === 0) {
      return res.json({ totalLogs: 0, completedLogs: 0, completionRate: 0 });
    }

    const habitIds = habits.map(h => h.id);

    const { data: logs } = await supabase
      .from('habit_logs')
      .select('*')
      .in('habit_id', habitIds)
      .gte('log_date', weekAgo);

    const totalLogs      = logs?.length                          || 0;
    const completedLogs  = logs?.filter(l => l.completed).length || 0;
    const completionRate = totalLogs > 0
      ? Math.round((completedLogs / totalLogs) * 100)
      : 0;

    res.json({ totalLogs, completedLogs, completionRate });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};