import { LIC_SYSTEM_PROMPT, SUMMARY_PROMPT } from './agentPrompt.js';

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';

export async function askDeepSeek({ transcript, customerText, lead = {} }) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error('Missing DEEPSEEK_API_KEY in .env');

  const messages = [
    { role: 'system', content: LIC_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `
Lead context:
${JSON.stringify(lead, null, 2)}

Previous transcript:
${transcript || 'No previous transcript.'}

Customer just said:
${customerText || 'No speech detected.'}

Reply in Hinglish for a real phone call. Keep it under 35 words.
`
    }
  ];

  const response = await fetch(DEEPSEEK_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
      messages,
      temperature: 0.7,
      max_tokens: 180
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`DeepSeek API error ${response.status}: ${text}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || 'Sorry ji, mujhe clearly samajh nahi aaya. Kya aap repeat karenge?';
}

export async function summarizeCall(transcript) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error('Missing DEEPSEEK_API_KEY in .env');

  const response = await fetch(DEEPSEEK_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
      messages: [
        { role: 'system', content: SUMMARY_PROMPT },
        { role: 'user', content: transcript || 'No transcript.' }
      ],
      temperature: 0.2,
      max_tokens: 350
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`DeepSeek summary error ${response.status}: ${text}`);
  }

  const data = await response.json();
  const raw = data.choices?.[0]?.message?.content || '{}';
  try {
    return JSON.parse(raw.replace(/```json|```/g, '').trim());
  } catch {
    return {
      customerName: '',
      interestStatus: 'UNKNOWN',
      policyGoal: '',
      age: '',
      budget: '',
      callbackTime: '',
      emotion: 'unknown',
      summary: raw,
      nextAction: 'Review manually'
    };
  }
}
