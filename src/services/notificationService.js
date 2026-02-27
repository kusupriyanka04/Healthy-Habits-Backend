import nodeCron from "node-cron";
import { supabase } from "./supabaseService.js";

export class NotificationService {
  constructor() {
    this.notifications = new Map(); // In-memory queue (Redis production)
    this.initCronJobs();
    console.log("🔔 NotificationService initialized");
  }

  // 🔥 Streak notifications (3+ days)
  async sendStreakNotification(userId, habitName, streak) {
    const notification = {
      id: `streak-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      type: "streak",
      title: `🎉 ${streak} Day Streak!`,
      message: `You've completed "${habitName}" for ${streak} days in a row! 🔥`,
      habitName,
      streak,
      timestamp: new Date().toISOString(),
      read: false,
      priority: streak >= 7 ? "high" : "normal",
    };

    await this.saveNotification(notification);
    this.emitWebSocket(userId, "streak-notification", notification);

    console.log(`🔔 Streak ${streak} sent to ${userId}`);
    return notification;
  }

  // ⏰ Daily habit reminders
  async sendDailyReminder(userId, habit) {
    const notification = {
      id: `reminder-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      type: "reminder",
      title: "⏰ Habit Time!",
      message: `Time to complete "${habit.name}" (${habit.goal})`,
      habitId: habit.id,
      habitName: habit.name,
      timestamp: new Date().toISOString(),
      read: false,
    };

    await this.saveNotification(notification);
    this.emitWebSocket(userId, "habit-reminder", notification);

    return notification;
  }

  // ⚠️ Wellness score drop alerts
  async sendWellnessAlert(userId, currentScore, previousScore) {
    const notification = {
      id: `wellness-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      type: "alert",
      title: "⚠️ Wellness Score Alert",
      message: `Score dropped ${previousScore - currentScore}%! Focus on sleep/nutrition.`,
      currentScore,
      previousScore,
      timestamp: new Date().toISOString(),
      read: false,
      priority: "high",
    };

    await this.saveNotification(notification);
    this.emitWebSocket(userId, "wellness-alert", notification);

    return notification;
  }

  // Challenge notifications
  async sendChallengeNotification(userId, challengeName, action, actorName) {
    const notification = {
      id: `challenge-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      type: "challenge",
      title: `🏆 ${challengeName}`,
      message: `${actorName} ${action} the challenge!`,
      challengeName,
      action, // 'joined', 'completed-day'
      actorName,
      timestamp: new Date().toISOString(),
      read: false,
    };

    await this.saveNotification(notification);
    this.emitWebSocket(userId, "challenge-update", notification);

    return notification;
  }

  // Save to Supabase (with fallback)
  async saveNotification(notification) {
    try {
      const { error } = await supabase
        .from("notifications")
        .insert(notification);

      if (error) throw error;
    } catch (error) {
      console.error("❌ DB save failed, using memory:", error.message);
      this.notifications.set(notification.id, notification);
    }
  }

  // Get user notifications
  async getUserNotifications(userId, limit = 50, unreadOnly = false) {
    try {
      let query = supabase
        .from("notifications")
        .select("*")
        .eq("userId", userId)
        .order("timestamp", { ascending: false })
        .limit(limit);

      if (unreadOnly) query = query.eq("read", false);

      const { data, error } = await query;

      if (error) {
        // Fallback to memory
        return Array.from(this.notifications.values())
          .filter((n) => n.userId === userId && (!unreadOnly || !n.read))
          .slice(0, limit);
      }

      return data;
    } catch (error) {
      console.error("Notification fetch error:", error);
      return [];
    }
  }

  // Mark as read
  async markAsRead(notificationId, userId) {
    try {
      const { error } = await supabase
        .from("notifications")
        .update({ read: true })
        .eq("id", notificationId)
        .eq("userId", userId);

      if (!error) {
        // Update memory cache
        const notification = this.notifications.get(notificationId);
        if (notification) {
          notification.read = true;
          this.notifications.set(notificationId, notification);
        }
      }
    } catch (error) {
      console.error("Mark read error:", error);
    }
  }

  // Delete notification
  async deleteNotification(notificationId, userId) {
    try {
      const { error } = await supabase
        .from("notifications")
        .delete()
        .eq("id", notificationId)
        .eq("userId", userId);

      if (!error) {
        this.notifications.delete(notificationId);
      }
    } catch (error) {
      console.error("Delete error:", error);
    }
  }

  // WebSocket emit (Socket.io integration)
  emitWebSocket(userId, event, data) {
    try {
      // Replace with your Socket.io instance
      // io.to(`user:${userId}`).emit(event, data);
      console.log(`📡 WS → ${userId}: ${event}`, data);
    } catch (error) {
      console.error("WebSocket emit failed:", error);
    }
  }

  // CRON Jobs
  initCronJobs() {
    // Daily reminders at 8:00 AM
    nodeCron.schedule("0 8 * * *", async () => {
      console.log("🔔 Starting daily reminders...");
      await this.dailyHabitReminders();
    });

    // Wellness checks Sunday 9:00 AM
    nodeCron.schedule("0 9 * * 0", async () => {
      console.log("📊 Running weekly wellness checks...");
      await this.weeklyWellnessCheck();
    });

    // Cleanup old notifications (monthly)
    nodeCron.schedule("0 0 1 * *", async () => {
      console.log("🧹 Cleaning old notifications...");
      await this.cleanupOldNotifications();
    });

    console.log("✅ All cron jobs scheduled");
  }

  // Daily reminders logic
  async dailyHabitReminders() {
    const today = new Date().toISOString().split("T")[0];

    const { data: habits } = await supabase
      .from("habits")
      .select("id, name, goal, user_id, habit_logs(log_date, completed)");

    for (const habit of habits || []) {
      // Check if this habit has a completed log for today
      const todayLog = habit.habit_logs?.find(
        (log) => log.log_date === today && log.completed,
      );

      // If NOT completed today, send reminder
      if (!todayLog) {
        await this.sendDailyReminder(habit.user_id, habit);
      }
    }
  }

  // Weekly wellness monitoring
  async weeklyWellnessCheck() {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id")
      .limit(50);

    for (const profile of profiles) {
      const currentScore = await this.getUserWellnessScore(profile.id);
      const weekAgoScore = await this.getWellnessScoreWeekAgo(profile.id);

      if (weekAgoScore && currentScore < weekAgoScore - 15) {
        await this.sendWellnessAlert(profile.id, currentScore, weekAgoScore);
      }
    }
  }

  // Wellness score helpers
  async getUserWellnessScore(userId) {
    // Integrate your wellness calculator
    return Math.floor(Math.random() * 40) + 60; // Mock 60-100
  }

  async getWellnessScoreWeekAgo(userId) {
    return Math.floor(Math.random() * 40) + 75; // Mock 75-115
  }

  // Cleanup notifications older than 30 days
  async cleanupOldNotifications() {
    const thirtyDaysAgo = new Date(
      Date.now() - 30 * 24 * 60 * 60 * 1000,
    ).toISOString();

    const { error } = await supabase
      .from("notifications")
      .delete()
      .lt("timestamp", thirtyDaysAgo);

    if (!error) {
      console.log("🧹 Old notifications cleaned");
    }
  }
}

// Single global instance
export const notificationService = new NotificationService();
