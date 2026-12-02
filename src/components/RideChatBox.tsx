import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { useRideMessages } from '../services/dataService';
import { ConnectionMode } from '../types';

interface RideChatBoxProps {
  rideId: string;
  role: 'passenger' | 'driver';
  senderId: string;
  senderName: string;
  otherPartyName: string;
  connectionMode: ConnectionMode;
  onSendMessage: (input: {
    rideId: string;
    senderRole: 'passenger' | 'driver';
    senderId: string;
    senderName: string;
    text: string;
  }) => Promise<void>;
}

const PASSENGER_PRESETS = [
  'আমি মোড়ের কোণায় অপেক্ষা করছি · Waiting at the corner',
  'আমি গেটের সামনে আছি · At the gate',
  'দয়া করে কল দিন · Please call me',
  'একটু তাড়াতাড়ি আসুন · Please hurry',
];

const DRIVER_PRESETS = [
  'আমি আসছি · On my way',
  'পিকআপ স্থানে পৌঁছেছি · Reached pickup spot',
  'আর ২-৩ মিনিট লাগবে · 2-3 mins away',
  'আপনি ঠিক কোন পাশে আছেন? · Where are you waiting?',
];

export const RideChatBox: React.FC<RideChatBoxProps> = ({
  rideId,
  role,
  senderId,
  senderName,
  otherPartyName,
  connectionMode,
  onSendMessage,
}) => {
  const messages = useRideMessages(rideId, connectionMode);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  const presets = role === 'passenger' ? PASSENGER_PRESETS : DRIVER_PRESETS;

  async function handleSend(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;
    setChatError('');
    setSending(true);
    try {
      await onSendMessage({
        rideId,
        senderRole: role,
        senderId,
        senderName,
        text: trimmed,
      });
      if (rawText === text) {
        setText('');
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'মেসেজ পাঠানো যায়নি।');
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-slate-900">
          <MessageSquare className="w-4 h-4 text-emerald-600" />
          <h4 className="text-xs font-bold">
            দ্রুত চ্যাট · Quick Chat ({otherPartyName})
          </h4>
        </div>
        <span className="text-[10px] font-semibold text-emerald-700 font-mono-nums">
          {messages.length} টি মেসেজ
        </span>
      </div>

      {/* Message List */}
      <div
        ref={scrollRef}
        className="max-h-40 overflow-y-auto space-y-2 bg-slate-50 rounded-xl p-2.5 border border-slate-100"
      >
        {messages.length === 0 ? (
          <div className="text-center text-[11px] text-slate-400 py-3">
            নিচের কুইক মেসেজে ট্যাপ করুন বা লিখে পাঠান...
          </div>
        ) : (
          messages.map((m) => {
            const isMine = m.senderRole === role;
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] px-3 py-1.5 rounded-xl text-xs leading-snug ${
                    isMine
                      ? 'bg-emerald-600 text-white rounded-br-xs'
                      : 'bg-white text-slate-800 border border-slate-200 rounded-bl-xs'
                  }`}
                >
                  {m.text}
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 font-mono-nums">
                  {isMine ? 'আপনি' : m.senderName} ·{' '}
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Tap Presets */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {presets.map((preset) => (
          <button
            key={preset}
            type="button"
            disabled={sending}
            onClick={() => handleSend(preset)}
            className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-[11px] font-medium text-emerald-900 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {preset}
          </button>
        ))}
      </div>

      {/* Custom Message Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend(text);
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          maxLength={300}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="মেসেজ লিখুন... Write a message"
          className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>পাঠান</span>
        </button>
      </form>
      {chatError && (
        <div className="text-[11px] font-medium text-rose-600 px-1">{chatError}</div>
      )}
    </section>
  );
};
