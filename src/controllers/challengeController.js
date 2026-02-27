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

    // Get challenges user created OR joined
    const { data: participations } = await supabase
      .from('challenge_participants')
      .select('challenge_id')
      .eq('user_id', userId);

    const joinedIds = participations?.map(p => p.challenge_id) || [];

    // Get challenges created by user
    const { data: created } = await supabase
      .from('challenges')
      .select('*')
      .eq('creator_id', userId)
      .order('created_at', { ascending: false });

    // Get challenges user joined (but didn't create)
    let joined = [];
    if (joinedIds.length > 0) {
      const { data } = await supabase
        .from('challenges')
        .select('*')
        .in('id', joinedIds)
        .neq('creator_id', userId) // ← exclude own challenges (already fetched)
        .order('created_at', { ascending: false });
      joined = data || [];
    }

    // Merge — own challenges first, then joined ones
    const allChallenges = [...(created || []), ...joined];

    // Add invite codes + participant counts
    const challengesWithMeta = await Promise.all(
      allChallenges.map(async (c) => {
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
          is_owner:          c.creator_id === userId, // ← flag for UI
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

    const challengeStart = challenge?.created_at?.split('T')[0];
    const today          = new Date().toISOString().split('T')[0];

    const leaderboard = await Promise.all(
      participants.map(async (p) => {

        const { data: profile } = await supabase
          .from('profiles')
          .select('name, email')
          .eq('id', p.user_id)
          .single();

        // Get habits matching challenge category
        const { data: habits } = await supabase
          .from('habits')
          .select('id, name, target_value')
          .eq('user_id',  p.user_id)
          .eq('category', challenge?.category || 'fitness');

        let score          = 0;
        let completionRate = 0;
        let completedDays  = 0;

        if (habits && habits.length > 0) {
          const habitIds = habits.map(h => h.id);

          const { data: logs } = await supabase
            .from('habit_logs')
            .select('habit_id, log_date, completed, value')
            .in('habit_id', habitIds)
            .gte('log_date', challengeStart || today)
            .lte('log_date', today);

          const totalLogs     = logs?.length                          || 0;
          const completedLogs = logs?.filter(l => l.completed).length || 0;

          // Score = total value logged
          score = logs?.reduce((sum, l) => sum + (Number(l.value) || 0), 0) || 0;

          // Completed days = unique dates with at least one completion
          const completedDates = new Set(
            logs?.filter(l => l.completed).map(l => l.log_date) || []
          );
          completedDays = completedDates.size;

          completionRate = totalLogs > 0
            ? Math.round((completedLogs / totalLogs) * 100)
            : 0;
        }

        return {
          userId: p.user_id,
          name:   profile?.name || profile?.email?.split('@')[0] || 'User',
          score,
          completionRate,
          completedDays,
          joinedAt: p.joined_at,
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