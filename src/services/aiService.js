import Groq from 'groq-sdk';

const client = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

export const getHabitRecommendations = async (habitData) => {
  const { habits } = habitData;

  const habitSummary = habits.map(h => ({
    name:           h.name,
    category:       h.category,
    completionRate: h.completionRate,
    streak:         h.streak || 0,
    unit:           h.unit,
    target:         h.target_value,
    frequency:      h.frequency,
  }));

  // ← Random seed makes AI give different answers each time
  const randomSeed = Math.floor(Math.random() * 10000);
  const focusAreas = [
    'morning routines and energy',
    'evening wind-down and recovery',
    'mental wellness and stress relief',
    'physical strength and endurance',
    'nutrition and healthy eating',
    'social connections and relationships',
    'learning and personal growth',
    'hydration and body care',
  ];
  // ← Pick random focus area each call
  const randomFocus = focusAreas[Math.floor(Math.random() * focusAreas.length)];

  const existingNames = habits.map(h => h.name.toLowerCase()).join(', ');

  const prompt = `
You are a wellness coach AI inside a habit tracking app called HealthyHabits.
Session ID: ${randomSeed}
Current focus theme: ${randomFocus}

Analyze this user's habit data and provide FRESH personalized recommendations:

CURRENT HABITS (DO NOT suggest these again):
${existingNames}

HABIT DATA:
${JSON.stringify(habitSummary, null, 2)}

Rules:
1. NEVER suggest habits the user already has (listed above)
2. Focus on the theme: ${randomFocus}
3. Each refresh must give DIFFERENT suggestions — be creative
4. Identify neglected wellness areas and fill those gaps
5. Suggest 3 specific NEW habits

Respond ONLY with a valid JSON array of exactly 3 recommendations:
[
  {
    "title": "unique habit name different from existing ones",
    "category": "one of: hydration/fitness/nutrition/mindfulness/sleep/reading/productivity/social",
    "reason": "why this specific habit based on their data (1-2 sentences)",
    "suggestion": "specific actionable suggestion",
    "target_value": number,
    "unit": "glasses/mins/pages/times/steps/sets",
    "priority": "high/medium/low",
    "insight": "one key insight about their current pattern"
  }
]

Only return the JSON array, no other text, no markdown, no backticks.
`;

  const response = await client.chat.completions.create({
    model:       'llama-3.3-70b-versatile',
    max_tokens:  1024,
    temperature: 0.9,  // ← higher = more creative/varied responses
    top_p:       0.95, // ← adds more randomness
    messages: [
      {
        role:    'system',
        content: `You are a creative wellness coach. Always respond with valid JSON only. 
                  No markdown, no backticks, no extra text.
                  Be creative and suggest DIFFERENT habits every time you are called.
                  Current session: ${randomSeed}`,
      },
      {
        role:    'user',
        content: prompt,
      },
    ],
  });

  const text    = response.choices[0].message.content.trim();
  const cleaned = text
    .replace(/```json/g, '')
    .replace(/```/g, '')
    .trim();

  return JSON.parse(cleaned);
};