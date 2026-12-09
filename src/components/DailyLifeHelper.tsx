import React, { useState } from 'react';
import { soundFx } from '../services/soundFx';
import {
  Calendar,
  Wallet,
  GraduationCap,
  Clock,
  HeartPulse,
  ShoppingBag,
  Sparkles,
  ArrowRight,
  Plus,
  Trash2,
} from 'lucide-react';

interface DailyLifeHelperProps {
  onAskJarvis: (prompt: string) => void;
}

interface ExpenseItem {
  id: string;
  item: string;
  amount: number;
  date: string;
}

export const DailyLifeHelper: React.FC<DailyLifeHelperProps> = ({ onAskJarvis }) => {
  const [activeTab, setActiveTab] = useState<'daily' | 'budget' | 'career' | 'health'>('daily');

  // Simple local daily expense tracker
  const [expenses, setExpenses] = useState<ExpenseItem[]>(() => {
    try {
      const saved = localStorage.getItem('jarvis_daily_expenses');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [
      { id: '1', item: 'Sabzi & Dudh', amount: 180, date: 'Aaj' },
      { id: '2', item: 'Mobile Recharge', amount: 299, date: 'Kal' },
    ];
  });

  const [newItem, setNewItem] = useState('');
  const [newAmount, setNewAmount] = useState('');

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.trim() || !newAmount || isNaN(Number(newAmount))) return;

    soundFx.playConfirm();
    const updated = [
      {
        id: String(Date.now()),
        item: newItem.trim(),
        amount: Number(newAmount),
        date: new Date().toLocaleDateString('hi-IN', { day: 'numeric', month: 'short' }),
      },
      ...expenses,
    ];
    setExpenses(updated);
    try {
      localStorage.setItem('jarvis_daily_expenses', JSON.stringify(updated));
    } catch {}
    setNewItem('');
    setNewAmount('');
  };

  const handleDeleteExpense = (id: string) => {
    soundFx.playClick();
    const updated = expenses.filter((e) => e.id !== id);
    setExpenses(updated);
    try {
      localStorage.setItem('jarvis_daily_expenses', JSON.stringify(updated));
    } catch {}
  };

  const totalExpense = expenses.reduce((sum, item) => sum + item.amount, 0);

  const dailyLifePrompts = {
    daily: [
      {
        title: 'Daily Time Table Planner',
        desc: 'Subah uthne se raat tak ka balanced routine plan karo.',
        prompt: 'Mera dainik schedule arrange karo. Main ek aam aadmi hoon jisko padhai/kaam, aaram aur parivaar ke liye balanced time-table chahiye.',
      },
      {
        title: 'Office / College Leave Application',
        desc: 'Bina kisi galti ke formal chutti ki application likhwao.',
        prompt: 'Mujhe office/college se 2 din ki chutti chahiye (urgent kaam ke liye). Ek formal leave application Hindi aur English dono mein likh kar do.',
      },
      {
        title: 'Daily Cooking & Diet Plan',
        desc: 'Ghar ke aam budget mein healthy desi khana.',
        prompt: 'Ghar ke aam budget mein 1 hafte ka simple, tasty aur healthy Indian meal plan suggest karo jisme dal, sabzi, roti shamil ho.',
      },
    ],
    budget: [
      {
        title: 'Monthly Savings Advice',
        desc: 'Kam income mein bhi har mahine paise kaise bachayein?',
        prompt: 'Ek middle-class aam aadmi har mahine apne kharche kaise manage kare aur paise kaise bachaye? 5 aasan practical niyam batao.',
      },
      {
        title: 'Expense Audit by Jarvis',
        desc: 'Jarvis se apne kharche analyze karwao.',
        prompt: `Mera total kharcha abhi tak ₹${totalExpense} hua hai. List: ${expenses.map((e) => `${e.item}: ₹${e.amount}`).join(', ')}. Mujhe kharcha kam karne ka advice do.`,
      },
    ],
    career: [
      {
        title: 'Job Interview Introduction',
        desc: 'Interview mein apna parichay (self-introduction) kaise dein?',
        prompt: 'Mujhe job interview ke liye apna simple, confident aur impressive self-introduction likh kar do Hindi aur English dono mein.',
      },
      {
        title: 'English Speaking Practice',
        desc: 'Daily conversation ke aasan English sentences.',
        prompt: 'Dainik jeevan mein roz bole jaane wale 10 sabse zaroori English sentences aur unka Hindi matlab sikhao.',
      },
      {
        title: 'Govt / Scheme & Document Help',
        desc: 'PAN card, Aadhaar, ya yojanaon se jude sawaal.',
        prompt: 'Aadhaar card aur PAN card se judi aam samasyaon ya zaroori sarkari dainik documents ka dhyan kaise rakhein?',
      },
    ],
    health: [
      {
        title: '15-Minute Home Exercise',
        desc: 'Bina gym ke dainik fitness aur energy.',
        prompt: 'Bina kisi gym equipment ke ghar par roz 15 minute ki simple exercise routine batao jisse din bhar energy bani rahe.',
      },
      {
        title: 'Mental Peace & Stress Relief',
        desc: 'Dainik tanav aur thakan se rahat ke aasan upay.',
        prompt: 'Rozmarra ke kaam aur tanav se dimaag ko shaant rakhne ke liye 3 simple breathing aur relaxation tips batao.',
      },
    ],
  };

  return (
    <div className="rounded-xl bg-slate-950/80 backdrop-blur-md p-4 flex flex-col gap-3 hud-bracket border border-cyan-500/40 relative shadow-2xl overflow-hidden transition-colors duration-500">
      {/* Decorative scanline overlay */}
      <div className="absolute inset-0 hud-scanline pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-900/40 pb-2 z-10">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-md bg-cyan-950/60 border border-cyan-500/60 flex items-center justify-center text-cyan-400">
            <Calendar className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-hud text-xs sm:text-sm font-bold text-white tracking-wider flex items-center gap-1.5">
              <span>DAINIK SAHAYAK (DAILY LIFE TOOLS)</span>
              <span className="text-[10px] font-mono-tech px-1.5 py-0.2 rounded bg-cyan-900/60 text-cyan-300">
                AAM AADMI MODE
              </span>
            </h2>
            <p className="text-[10px] font-mono-tech text-cyan-400/80">
              Kharcha, Schedule, Padhai, Career aur Rozmarra ke Kaam
            </p>
          </div>
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-mono-tech z-10">
        {[
          { id: 'daily', label: 'Rozmarra ke Kaam', icon: <Clock className="w-3.5 h-3.5" /> },
          { id: 'budget', label: 'Hisaab & Kharcha', icon: <Wallet className="w-3.5 h-3.5" /> },
          { id: 'career', label: 'Career & Padhai', icon: <GraduationCap className="w-3.5 h-3.5" /> },
          { id: 'health', label: 'Sehat & Fitness', icon: <HeartPulse className="w-3.5 h-3.5" /> },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              soundFx.playClick();
              setActiveTab(tab.id as any);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-all text-[11px] shrink-0 ${
              activeTab === tab.id
                ? 'bg-cyan-950/80 border-cyan-400 text-white font-bold shadow-md'
                : 'bg-black/40 border-cyan-900/40 text-cyan-300/70 hover:bg-cyan-950/30 hover:text-white'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="z-10 mt-1">
        {/* If Budget tab is selected, show mini Kharcha Tracker */}
        {activeTab === 'budget' && (
          <div className="mb-3 p-3 rounded-lg bg-black/60 border border-cyan-800/50 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs font-mono-tech">
              <span className="text-cyan-400 font-bold flex items-center gap-1">
                <ShoppingBag className="w-3.5 h-3.5" /> Aaj Ka Hisaab-Kitab
              </span>
              <span className="text-white font-bold bg-cyan-950/80 px-2 py-0.5 rounded border border-cyan-700/50">
                Kul Kharcha: ₹{totalExpense}
              </span>
            </div>

            {/* Quick add expense */}
            <form onSubmit={handleAddExpense} className="flex gap-2">
              <input
                type="text"
                placeholder="Item (e.g. Doodh, Petrol, Bill)..."
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded bg-black border border-cyan-900 text-white text-xs font-mono-tech placeholder:text-cyan-700 focus:outline-none focus:border-cyan-400"
              />
              <input
                type="number"
                placeholder="₹ Amount"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                className="w-24 px-2.5 py-1.5 rounded bg-black border border-cyan-900 text-white text-xs font-mono-tech placeholder:text-cyan-700 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded bg-cyan-500 text-black font-bold text-xs font-mono-tech hover:bg-cyan-400 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Jodein</span>
              </button>
            </form>

            {/* Recent list */}
            {expenses.length > 0 && (
              <div className="max-h-28 overflow-y-auto space-y-1.5 font-mono-tech text-xs">
                {expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between px-2 py-1 rounded bg-cyan-950/20 border border-cyan-900/30"
                  >
                    <span className="text-cyan-100">{exp.item}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-cyan-400">₹{exp.amount}</span>
                      <span className="text-[10px] text-cyan-500/70">{exp.date}</span>
                      <button
                        onClick={() => handleDeleteExpense(exp.id)}
                        className="text-cyan-500/70 hover:text-red-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Action Prompt Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {dailyLifePrompts[activeTab].map((item, idx) => (
            <div
              key={idx}
              onClick={() => {
                soundFx.playPowerUp();
                onAskJarvis(item.prompt);
              }}
              className="p-3 rounded-lg bg-black/40 border border-cyan-900/40 hover:border-cyan-400/80 hover:bg-cyan-950/30 transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-white font-semibold text-xs mb-1">
                  <span>{item.title}</span>
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400 group-hover:scale-125 transition-transform" />
                </div>
                <p className="text-[11px] font-mono-tech text-cyan-300/75 leading-relaxed">
                  {item.desc}
                </p>
              </div>

              <div className="mt-2 pt-1.5 border-t border-cyan-950/60 flex items-center justify-end gap-1 text-[10px] font-mono-tech text-cyan-400 group-hover:text-cyan-300">
                <span>Jarvis se poochein</span>
                <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
