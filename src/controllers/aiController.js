import { supabase } from '../services/supabaseService.js';
import { getHabitRecommendations } from '../services/aiService.js';

export const getRecommendations = async (req, res) => {
  try {
    const userId  = req.user.id;
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      .toISOString().split('T')[0];

    // Get all user habits
    const { data: habits } = await supabase
      .from('habits')
      .select('*')
      .eq('user_id', userId);

    if (!habits?.length) {
      return res.json({
        recommendations: [],
        message: 'Add some habits first to get AI recommendations!',
      });
    }

    // Get last 7 days logs for each habit
    const habitsWithStats = await Promise.all(
      habits.map(async (habit) => {
        const { data: logs } = await supabase
          .from('habit_logs')
          .select('log_date, completed, value')
          .eq('habit_id', habit.id)
          .gte('log_date', weekAgo);

        const totalLogs      = logs?.length || 0;
        const completedLogs  = logs?.filter(l => l.completed).length || 0;
        const completionRate = totalLogs > 0
          ? Math.round((completedLogs / totalLogs) * 100)
          : 0;

        return { ...habit, completionRate, totalLogs, completedLogs };
      })
    );

    // Call Groq AI
    const recommendations = await getHabitRecommendations({
      habits: habitsWithStats,
    });

    res.json({ recommendations });
  } catch (error) {
    console.error('AI Error:', error);
    res.status(500).json({ error: error.message });
  }
};