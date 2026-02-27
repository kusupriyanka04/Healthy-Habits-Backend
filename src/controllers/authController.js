import { supabase } from '../services/supabaseService.js';
import jwt from 'jsonwebtoken';

export const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    });

    if (error) return res.status(400).json({ error: error.message });

    // Auto create profile immediately after register
    if (data.user) {
      await supabase.from('profiles').upsert({
        id:    data.user.id,
        email: data.user.email,
        name:  name,
      });
    }

    res.status(201).json({ message: 'Account created successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) return res.status(400).json({ error: error.message });

    const name = data.user.user_metadata?.name || email.split('@')[0];

    // Auto create profile on every login so it always exists
    await supabase.from('profiles').upsert({
      id:    data.user.id,
      email: data.user.email,
      name:  name,
    });

    // Include name in JWT so middleware can recreate profile if needed
    const token = jwt.sign(
      {
        userId: data.user.id,
        email:  data.user.email,
        name:   name,
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        id:    data.user.id,
        email: data.user.email,
        name:  name,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const googleLogin = async (req, res) => {
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/auth/callback`,
      },
    });

    if (error) return res.status(400).json({ error: error.message });

    res.json({ url: data.url });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const googleCallback = async (req, res) => {
  try {
    const { access_token, refresh_token } = req.body;

    const { data, error } = await supabase.auth.setSession({
      access_token,
      refresh_token,
    });

    if (error || !data.user) {
      return res.status(400).json({ error: error?.message || 'Invalid session' });
    }

    const name  = data.user.user_metadata?.full_name ||
                  data.user.user_metadata?.name ||
                  data.user.email.split('@')[0];
    const email = data.user.email;

    await supabase.from('profiles').upsert({
      id: data.user.id,
      email,
      name,
    });

    const token = jwt.sign(
      { userId: data.user.id, email, name },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: { id: data.user.id, email, name },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const { name, email } = req.body;
    const userId = req.user.id;

    // Update Supabase auth email if changed
    if (email && email !== req.user.email) {
      const { error: authError } = await supabase.auth.admin.updateUserById(
        userId, { email }
      );
      if (authError) return res.status(400).json({ error: authError.message });
    }

    // Update profiles table
    const { data, error } = await supabase
      .from('profiles')
      .update({ name, email })
      .eq('id', userId)
      .select('id, name, email')
      .single();

    if (error) return res.status(400).json({ error: error.message });

    // Return new token with updated info
    const token = jwt.sign(
      { userId: data.id, email: data.email, name: data.name },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({ user: data, token });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const logout = async (req, res) => {
  res.json({ message: 'Logged out successfully' });
};

export const getMe = async (req, res) => {
  res.json(req.user);
};

