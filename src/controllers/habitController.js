// import { supabase } from "../services/supabaseService.js";
// import { notificationService } from "../services/notificationService.js";
// import { calculateStreak } from "../utils/wellnessCalculator.js";

// export const createHabit = async (req, res) => {
//   try {
//     const { name, category, goal, frequency } = req.body;
//     const userId = req.user.id;

//     const { data, error } = await supabase
//       .from("habits")
//       .insert({
//         user_id: userId,
//         name,
//         category,
//         goal,
//         frequency,
//       })
//       .select()
//       .single();

//     if (error) return res.status(400).json({ error: error.message });

//     res.status(201).json(data);
//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };

// export const getHabits = async (req, res) => {
//   try {
//     const userId = req.user.id;

//     const { data, error } = await supabase
//       .from("habits")
//       .select("*")
//       .eq("user_id", userId)
//       .order("created_at", { ascending: false });

//     if (error) return res.status(400).json({ error: error.message });

//     // Add streaks to each habit
//     const habitsWithStreaks = await Promise.all(
//       data.map(async (habit) => {
//         const { data: logs } = await supabase
//           .from("habit_logs")
//           .select("log_date, completed")
//           .eq("habit_id", habit.id)
//           .order("log_date", { ascending: false });

//         return {
//           ...habit,
//           streak: calculateStreak(logs || []),
//         };
//       }),
//     );

//     res.json(habitsWithStreaks);
//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };

// export const logHabit = async (req, res) => {
//   try {
//     const { habitId } = req.params;
//     const userId = req.user.id;
//     const logDate = new Date().toISOString().split("T")[0];

//     // Verify ownership
//     const { data: habit } = await supabase
//       .from("habits")
//       .select("id, name")
//       .eq("id", habitId)
//       .eq("user_id", userId)
//       .single();

//     if (!habit) {
//       return res.status(404).json({ error: "Habit not found" });
//     }

//     // Upsert log
//     const { data: log, error } = await supabase
//       .from("habit_logs")
//       .upsert({
//         habit_id: habitId,
//         log_date: logDate,
//         completed: true,
//       })
//       .select()
//       .single();

//     if (error) {
//       return res.status(400).json({ error: error.message });
//     }

//     // Get updated logs
//     const { data: logs } = await supabase
//       .from("habit_logs")
//       .select("log_date, completed")
//       .eq("habit_id", habitId)
//       .order("log_date", { ascending: false });

//     const streakCount = calculateStreak(logs || []);

//     // 🔥 Send notification if streak >= 3
//     if (streakCount >= 3) {
//       await notificationService.sendStreakNotification(
//         userId,
//         habit.name,
//         streakCount,
//       );
//     }

//     res.json({
//       message: "Habit logged successfully",
//       log,
//       streak: streakCount,
//     });
//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };

// export const deleteHabit = async (req, res) => {
//   try {
//     const { habitId } = req.params;
//     const userId = req.user.id;

//     const { data, error } = await supabase
//       .from("habits")
//       .delete()
//       .eq("id", habitId)
//       .eq("user_id", userId);

//     if (error) return res.status(400).json({ error: error.message });

//     res.json({ message: "Habit deleted successfully" });
//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };

import { supabase } from "../services/supabaseService.js";
import { notificationService } from "../services/notificationService.js";
import { calculateStreak } from "../utils/wellnessCalculator.js";

const VALID_CATEGORIES = [
  'fitness',
  'nutrition',
  'sleep',
  'mindfulness',
  'mental_health',
  'productivity',
  'hydration',
  'social',
  'finance',
  'reading',
]
// Helper — ensure profile exists before any habit operation
const ensureProfile = async (user) => {
  await supabase.from("profiles").upsert({
    id:    user.id,
    email: user.email,
    name:  user.name || user.email?.split('@')[0] || 'User',
  });
};

export const createHabit = async (req, res) => {
  try {
    const { name, category, goal, frequency, unit, target_value, selected_days, reminder_enabled, reminder_time } = req.body;
    const userId = req.user.id;

    if(!VALID_CATEGORIES. includes(category)) {
      return res.status(400).json({ error: 'Invalid category' });
    }

    // Make sure profile exists first
    await ensureProfile(req.user);

    const { data, error } = await supabase
      .from("habits")
      .insert({
        user_id: userId,
        name,
        category,
        goal,
        frequency,
        unit,
        target_value,
        selected_days: selected_days || [],
        reminder_enabled: reminder_enabled || false,
        reminder_time: reminder_time || null,
      })
      .select()
      .single();

    if (error) return res.status(400).json({ error: error.message });

    res.status(201).json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getHabits = async (req, res) => {
  try {
    const userId = req.user.id;
    const today = new Date().toISOString().split("T")[0];
    // Make sure profile exists first
    await ensureProfile(req.user);

    const { data, error } = await supabase
      .from("habits")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) return res.status(400).json({ error: error.message });

    const habitsWithData = await Promise.all(
      data.map(async (habit) => {

        // Get all logs for streak calculation
        const { data: allLogs } = await supabase
          .from("habit_logs")
          .select("log_date, completed, value")
          .eq("habit_id", habit.id)
          .order("log_date", { ascending: false });

        // Get today's log specifically
        const { data: todayLog } = await supabase
          .from("habit_logs")
          .select("value, completed")
          .eq("habit_id", habit.id)
          .eq("log_date", today)   // ← exact match for today
          .maybeSingle();          // ← returns null if no row, no error

        return {
          ...habit,
          streak:      calculateStreak(allLogs || []),
          today_value: todayLog?.value     ?? 0,     // ← how many logged today
          today_done:  todayLog?.completed ?? false,  // ← is target reached today
        };
      })
    );

    res.json(habitsWithData);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const logHabit = async (req, res) => {
  try {
    const { habitId } = req.params;
    const userId      = req.user.id;
    const logDate     = new Date().toISOString().split("T")[0];

    // Verify ownership
    const { data: habit } = await supabase
      .from("habits")
      .select("id, name, target_value, unit")
      .eq("id", habitId)
      .eq("user_id", userId)
      .single();

    if (!habit) return res.status(404).json({ error: "Habit not found" });

    // Get existing log for today to increment
    const { data: existingLog } = await supabase
      .from("habit_logs")
      .select("id, value")
      .eq("habit_id", habitId)
      .eq("log_date", logDate)
      .maybeSingle();  // ← maybeSingle won't error if no row found

    const newValue    = (existingLog?.value || 0) + 1;
    const targetValue = habit.target_value || 1;
    const isCompleted = newValue >= targetValue;

    let log, error;

    if (existingLog) {
      // Row exists → UPDATE
      const result = await supabase
        .from("habit_logs")
        .update({ value: newValue, completed: isCompleted })
        .eq("habit_id", habitId)
        .eq("log_date", logDate)
        .select()
        .single();
      log   = result.data;
      error = result.error;
    } else {
      // No row yet → INSERT
      const result = await supabase
        .from("habit_logs")
        .insert({ habit_id: habitId, log_date: logDate, value: newValue, completed: isCompleted })
        .select()
        .single();
      log   = result.data;
      error = result.error;
    }

    if (error) return res.status(400).json({ error: error.message });

    // Get streak
    const { data: logs } = await supabase
      .from("habit_logs")
      .select("log_date, completed")
      .eq("habit_id", habitId)
      .order("log_date", { ascending: false });

    const streakCount = calculateStreak(logs || []);

    if (streakCount >= 3) {
      await notificationService.sendStreakNotification(userId, habit.name, streakCount);
    }

    res.json({
      message:      "Habit logged successfully",
      log,
      streak:       streakCount,
      today_value:  newValue,
      completed:    isCompleted,
      target_value: targetValue,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getHabitLogs = async (req, res) => {
  try {
    const { habitId } = req.params;
    const { start, end } = req.query;
    const userId = req.user.id;

    // Verify ownership
    const { data: habit } = await supabase
      .from('habits')
      .select('id')
      .eq('id', habitId)
      .eq('user_id', userId)
      .single();

    if (!habit) return res.status(404).json({ error: 'Habit not found' });

    let query = supabase
      .from('habit_logs')
      .select('log_date, completed, value')
      .eq('habit_id', habitId);

    if (start) query = query.gte('log_date', start);
    if (end)   query = query.lte('log_date', end);

    const { data, error } = await query;
    if (error) return res.status(400).json({ error: error.message });

    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const updateHabit = async (req, res) => {
  try {
    const { habitId } = req.params;
    const userId = req.user.id;
    const { name, category, goal, frequency, unit, target_value, selected_days, reminder_time, reminder_enabled,  } = req.body;

    const { data, error } = await supabase
      .from('habits')
      .update({ name, category, goal, frequency, unit, target_value, selected_days: selected_days || [], reminder_enabled: reminder_enabled ?? false, reminder_time: reminder_time || null, })
      .eq('id', habitId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) return res.status(400).json({ error: error.message });
    if (!data)  return res.status(404).json({ error: 'Habit not found' });

    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const deleteHabit = async (req, res) => {
  try {
    const { habitId } = req.params;
    const userId = req.user.id;

    const { error } = await supabase
      .from("habits")
      .delete()
      .eq("id", habitId)
      .eq("user_id", userId);

    if (error) return res.status(400).json({ error: error.message });

    res.json({ message: "Habit deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};