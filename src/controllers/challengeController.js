import { supabase } from '../services/supabaseService.js';
import crypto from 'crypto';

const ensureProfile = async (user) => {
  await supabase.from('profiles').upsert({
    id:    user.id,
    email: user.email,
    name:  user.name || user.email?.split('@')[0] || 'User',
  });
};

// ─── Create Challenge ─────────────────────────────────────
export const createChallenge = async (req, res) => {
  try {
    const {
      name, description, duration_days,
      target_value, unit, category,
    } = req.body;
    const creatorId = req.user.id;

    await ensureProfile(req.user);

    // Generate unique invite code
    const inviteCode = crypto.randomBytes(4).toString('hex').toUpperCase();

    const { data, error } = await supabase
      .from('challenges')
      .insert({
        name,
        description:   description   || '',
        creator_id:    creatorId,
        duration_days: duration_days || 30,
        target_value:  target_value  || 1,
        unit:          unit          || 'times',
        category:      category      || 'fitness',
      })
      .select()
      .single();

    if (error) return res.status(400).json({ error: error.message });

    // Save invite code
    await supabase.from('challenge_invites').insert({
      challenge_id: data.id,
      invited_by:   creatorId,
      invite_code:  inviteCode,
    });

    // Auto-join creator
    await supabase.from('challenge_participants').upsert({
      challenge_id: data.id,
      user_id:      creatorId,
    });

    res.status(201).json({ ...data, invite_code: inviteCode });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ─── Get All Challenges ───────────────────────────────────
export const getChallenges = async (req, res) => {
  try {
    const userId = req.user.id;

    // Get ALL challenge IDs this user is a participant of
    const { data: participations } = await supabase
      .from('challenge_participants')
      .select('challenge_id')
      .eq('user_id', userId);

    const joinedIds = participations?.map(p => p.challenge_id) || [];

    // ← Only fetch challenges where user is a participant OR creator
    // NOT all challenges from any creator they happen to share
    let challenges = [];

    if (joinedIds.length > 0) {
      const { data, error } = await supabase
        .from('challenges')
        .select('*')
        .in('id', joinedIds)  // ← ONLY joined challenge IDs, nothing else
        .order('created_at', { ascending: false });

      if (error) return res.status(400).json({ error: error.message });
      challenges = data || [];
    }

    // Add invite codes + participant counts
    const challengesWithMeta = await Promise.all(
      challenges.map(async (c) => {
        const { data: invite } = await supabase
          .from('challenge_invites')
          .select('invite_code')
          .eq('challenge_id', c.id)
          .single();

        const { count } = await supabase
          .from('challenge_participants')
          .select('*', { count: 'exact', head: true })
          .eq('challenge_id', c.id);

        return {
          ...c,
          invite_code:       invite?.invite_code || null,
          participant_count: count || 0,
          is_owner:          c.creator_id === userId,
        };
      })
    );

    res.json(challengesWithMeta);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ─── Join by Invite Code ──────────────────────────────────
export const joinByInviteCode = async (req, res) => {
  try {
    const { inviteCode } = req.body;
    const userId = req.user.id;

    await ensureProfile(req.user);

    // Find challenge by invite code
    const { data: invite, error: inviteError } = await supabase
      .from('challenge_invites')
      .select('challenge_id')
      .eq('invite_code', inviteCode.toUpperCase().trim())
      .single();

    if (inviteError || !invite) {
      return res.status(404).json({ error: 'Invalid invite code' });
    }

    // Join challenge
    const { error } = await supabase
      .from('challenge_participants')
      .upsert({
        challenge_id: invite.challenge_id,
        user_id:      userId,
      });

    if (error) return res.status(400).json({ error: error.message });

    // Return challenge details
    const { data: challenge } = await supabase
      .from('challenges')
      .select('*')
      .eq('id', invite.challenge_id)
      .single();

    res.json({ message: 'Joined successfully!', challenge });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ─── Join Challenge ───────────────────────────────────────
export const joinChallenge = async (req, res) => {
  try {
    const { challengeId } = req.params;
    const userId = req.user.id;

    await ensureProfile(req.user);

    const { error } = await supabase
      .from('challenge_participants')
      .upsert({ challenge_id: challengeId, user_id: userId });

    if (error) return res.status(400).json({ error: error.message });

    res.json({ message: 'Joined challenge successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
// ─── Log Challenge Progress ───────────────────────────────
export const logChallengeProgress = async (req, res) => {
  try {
    const { challengeId } = req.params;
    const userId  = req.user.id;
    const today   = new Date().toISOString().split('T')[0];

    // Verify user is a participant
    const { data: participant } = await supabase
      .from('challenge_participants')
      .select('user_id')
      .eq('challenge_id', challengeId)
      .eq('user_id', userId)
      .single();

    if (!participant) {
      return res.status(403).json({ error: 'You are not a participant of this challenge' });
    }

    // Check if already logged today
    const { data: existingLog } = await supabase
      .from('challenge_logs')
      .select('id, value')
      .eq('challenge_id', challengeId)
      .eq('user_id', userId)
      .eq('log_date', today)
      .maybeSingle();

    // Get challenge target
    const { data: challenge } = await supabase
      .from('challenges')
      .select('target_value, unit')
      .eq('id', challengeId)
      .single();

    const targetValue = challenge?.target_value || 1;
    const newValue    = (existingLog?.value || 0) + 1;
    const isCompleted = newValue >= targetValue;

    let log, error;

    if (existingLog) {
      // Update existing log
      const result = await supabase
        .from('challenge_logs')
        .update({ value: newValue, completed: isCompleted })
        .eq('id', existingLog.id)
        .select()
        .single();
      log   = result.data;
      error = result.error;
    } else {
      // Insert new log
      const result = await supabase
        .from('challenge_logs')
        .insert({
          challenge_id: challengeId,
          user_id:      userId,
          log_date:     today,
          value:        newValue,
          completed:    isCompleted,
        })
        .select()
        .single();
      log   = result.data;
      error = result.error;
    }

    if (error) return res.status(400).json({ error: error.message });

    res.json({
      message:      isCompleted ? 'Challenge completed for today! 🎉' : 'Progress logged!',
      value:        newValue,
      target:       targetValue,
      completed:    isCompleted,
      log,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
// ─── Get Leaderboard ──────────────────────────────────────
export const getLeaderboard = async (req, res) => {
  try {
    const { challengeId } = req.params;

    const { data: challenge } = await supabase
      .from('challenges')
      .select('created_at, duration_days, target_value, unit, category')
      .eq('id', challengeId)
      .single();

    const { data: participants, error: pError } = await supabase
      .from('challenge_participants')
      .select('user_id, joined_at')
      .eq('challenge_id', challengeId);

    if (pError) return res.status(400).json({ error: pError.message });
    if (!participants || participants.length === 0) return res.json([]);

    const leaderboard = await Promise.all(
      participants.map(async (p) => {

        const { data: profile } = await supabase
          .from('profiles')
          .select('name, email')
          .eq('id', p.user_id)
          .single();

        // ← Read from challenge_logs directly
        const { data: logs } = await supabase
          .from('challenge_logs')
          .select('log_date, value, completed')
          .eq('challenge_id', challengeId)
          .eq('user_id', p.user_id);

        const totalLogs      = logs?.length || 0;
        const completedLogs  = logs?.filter(l => l.completed).length || 0;
        const score          = logs?.reduce((sum, l) => sum + (Number(l.value) || 0), 0) || 0;
        const completedDays  = new Set(logs?.filter(l => l.completed).map(l => l.log_date) || []).size;
        const completionRate = totalLogs > 0
          ? Math.round((completedLogs / totalLogs) * 100)
          : 0;

        // Check if logged today
        const today    = new Date().toISOString().split('T')[0];
        const todayLog = logs?.find(l => l.log_date === today);

        return {
          userId:         p.user_id,
          name:           profile?.name || profile?.email?.split('@')[0] || 'User',
          score,
          completionRate,
          completedDays,
          todayValue:     todayLog?.value    || 0,
          todayCompleted: todayLog?.completed || false,
        };
      })
    );

    leaderboard.sort((a, b) => b.score - a.score);
    res.json(leaderboard);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ─── Get My Challenges ────────────────────────────────────
export const getMyChallenges = async (req, res) => {
  try {
    const userId = req.user.id;

    const { data: participations } = await supabase
      .from('challenge_participants')
      .select('challenge_id')
      .eq('user_id', userId);

    if (!participations?.length) return res.json([]);

    const ids = participations.map(p => p.challenge_id);

    const { data, error } = await supabase
      .from('challenges')
      .select('*')
      .in('id', ids)
      .order('created_at', { ascending: false });

    if (error) return res.status(400).json({ error: error.message });

    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};