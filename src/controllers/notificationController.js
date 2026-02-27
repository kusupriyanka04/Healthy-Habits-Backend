import nodeCron from 'node-cron';
import { supabase } from '../services/supabaseService.js';

export const sendDailyReminders = async (req, res) => {
  try {
    // This runs daily via cron job
    const { data: habits } = await supabase
      .from('habits')
      .select('*, habit_logs(log_date, completed)')
      .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString());

    const reminders = [];
    
    habits.forEach(habit => {
      const today = new Date().toISOString().split('T')[0];
      const todayLog = habit.habit_logs?.find(log => log.log_date === today);
      
      if (!todayLog || !todayLog.completed) {
        reminders.push({
          userId: habit.user_id,
          habit: habit.name,
          message: `Time to ${habit.name}!`
        });
      }
    });

    // Log reminders (send via email/push in production)
    console.log(`📧 Sending ${reminders.length} reminders`);
    
    res.json({ 
      sent: reminders.length,
      sample: reminders.slice(0, 3)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getNotifications = async (req, res) => {
  try {
    const userId = req.user.id;
    
    // Mock notifications based on habits
    const { data: habits } = await supabase
      .from('habits')
      .select('*')
      .eq('user_id', userId);

    const notifications = habits.map(habit => ({
      id: `${habit.id}-${Date.now()}`,
      title: `Complete ${habit.name}`,
      message: `Your goal: ${habit.goal}`,
      type: 'reminder',
      timestamp: new Date().toISOString()
    }));

    res.json(notifications.slice(0, 10));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Init cron jobs (call once on server start)
export const initCronJobs = () => {
  // Daily reminders at 8AM
  nodeCron.schedule('0 8 * * *', async () => {
    console.log('🔔 Running daily reminders...');
    await sendDailyReminders({}, { json: (data) => console.log(data) });
  });

  // Wellness drop alerts (weekly)
  nodeCron.schedule('0 9 * * 1', async () => {
    console.log('📊 Checking wellness scores...');
  });

  console.log('✅ Cron jobs initialized');
};