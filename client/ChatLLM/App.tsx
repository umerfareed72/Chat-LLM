// App.tsx
import React, { useEffect, useRef, useState } from 'react';
import { SafeAreaView, View, Text, FlatList, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE } from './src/config';

type Msg = { id: string; role: 'user'|'assistant'; text: string; ts: number; status?: 'ok'|'pending'|'error' };

const STORAGE_KEY = 'chat_session_v1';

export default function App() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const listRef = useRef<FlatList<Msg>>(null);
  const inFlightCancel = useRef<AbortController | null>(null);

  // restore
  useEffect(() => {
    (async () => {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          setSessionId(parsed.sessionId || null);
          setMessages(parsed.messages || []);
        } catch {}
      }
      if (!sessionId) {
        // create a session
        try {
          const r = await axios.post(`${API_BASE}/api/chat/session`, {});
          setSessionId(r.data.sessionId);
        } catch (e) {
          console.warn('session create failed', e);
        }
      }
    })();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ sessionId, messages }));
  }, [sessionId, messages]);

  function append(m: Msg) { setMessages(prev => [...prev, m]); }

  async function sendMessage(text: string) {
    if (!sessionId || !text.trim()) return;
    // cancel previous
    if (inFlightCancel.current) {
      inFlightCancel.current.abort();
      inFlightCancel.current = null;
    }

    const userMsg: Msg = { id: `u-${Date.now()}`, role: 'user', text, ts: Date.now(), status: 'ok' };
    append(userMsg);

    const pendingMsg: Msg = { id: `p-${Date.now()}`, role: 'assistant', text: 'Assistant is thinking...', ts: Date.now(), status: 'pending' };
    append(pendingMsg);

    setInput('');
    setPending(true);

    const controller = new AbortController();
    inFlightCancel.current = controller;

    try {
      const r = await fetch(`${API_BASE}/api/chat/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ sessionId, message: text, context: { product: null, issue: null, urgency: null, ticketId: null, state: 'greeting' } })
      });
      const data = await r.json();
      setMessages(prev => prev.map(m => m.id === pendingMsg.id ? ({ ...m, text: data.reply, status: 'ok' }) : m));
    } catch (err) {
      setMessages(prev => prev.map(m => m.id === pendingMsg.id ? ({ ...m, text: 'Failed — tap retry', status: 'error' }) : m));
    } finally {
      setPending(false);
      inFlightCancel.current = null;
      listRef.current?.scrollToEnd({ animated: true });
    }
  }

  function renderItem({ item }: { item: Msg }) {
    const isUser = item.role === 'user';
    return (
      <View style={{ alignSelf: isUser ? 'flex-end' : 'flex-start', backgroundColor: isUser ? '#DCF8C6' : '#FFF', margin: 6, padding: 10, borderRadius: 12, maxWidth: '80%' }}>
        <Text>{item.text}</Text>
        {item.status === 'pending' && <Text style={{ fontSize: 10, marginTop: 4 }}>Assistant is thinking…</Text>}
        {item.status === 'error' && <Text style={{ color: 'red', marginTop: 6 }}>Retry</Text>}
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior={Platform.select({ ios: 'padding', android: undefined })} style={{ flex: 1 }}>
        <View style={{ padding: 12 }}>
          <Text style={{ fontSize: 20 }}>Support Assistant</Text>
        </View>
        <FlatList ref={listRef} data={messages} keyExtractor={m => m.id} renderItem={renderItem} contentContainerStyle={{ padding: 10 }} />
        <View style={{ flexDirection: 'row', padding: 8, borderTopWidth: 1, borderColor: '#EEE' }}>
          <TextInput value={input} onChangeText={setInput} placeholder="Type a message..." style={{ flex: 1, borderWidth: 1, borderRadius: 20, paddingHorizontal: 12 }} />
          <TouchableOpacity disabled={!input.trim() || pending} onPress={() => sendMessage(input)} style={{ justifyContent: 'center', marginLeft: 8 }}>
            <Text style={{ padding: 10 }}>{pending ? '...' : 'Send'}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
