import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApiBaseUrl } from '@/services/uploadService';

export interface AiChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiChatResponse {
  reply: string;
  provider: 'groq' | 'openai' | 'claude';
  model: string;
}

export async function fetchAiMessages(): Promise<AiChatMessageInput[]> {
  const token = await AsyncStorage.getItem('@minichat_access_token');
  if (!token) return [];
  const response = await fetch(`${getApiBaseUrl()}/ai/messages`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return [];
  const data = (await response.json()) as { messages?: AiChatMessageInput[] };
  return data.messages ?? [];
}

export async function chatWithAi(
  messages: AiChatMessageInput[],
  provider?: 'groq' | 'openai' | 'claude',
): Promise<AiChatResponse> {
  const token = await AsyncStorage.getItem('@minichat_access_token');
  if (!token) throw new Error('You must be signed in to chat with Gil.');

  const response = await fetch(`${getApiBaseUrl()}/ai/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ messages, provider }),
  });

  if (!response.ok) {
    const text = await response.text();
    let detail = `AI request failed (${response.status})`;
    try {
      const parsed = JSON.parse(text);
      if (parsed?.detail) detail = parsed.detail;
    } catch {
      if (text) detail = text;
    }
    throw new Error(detail);
  }

  return response.json() as Promise<AiChatResponse>;
}
