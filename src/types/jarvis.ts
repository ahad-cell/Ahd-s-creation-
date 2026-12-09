export type ThemeColor = 'cyan' | 'crimson' | 'emerald' | 'amber' | 'lightning_gold';

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'jarvis' | 'system';
  text: string;
  timestamp: string;
  protocol?: string;
  persona?: 'jarvis' | 'friday';
  commandLabel?: string;
  status?: 'sending' | 'sent' | 'error';
  sources?: GroundingSource[];
}

export interface SystemTelemetry {
  coreTempK: number;
  reactorOutputGigaWatts: number;
  shieldIntegrityPct: number;
  synapticLoadPct: number;
  quantumBandwidthGbps: number;
  defenseStatus: 'SECURE' | 'COMBAT READY' | 'DEFENSE ELEVATED' | 'STEALTH';
  currentProtocol: string;
  satelliteUplink: boolean;
}

export interface StarkProtocol {
  id: string;
  name: string;
  code: string;
  description: string;
  category: 'tactical' | 'defense' | 'utility' | 'entertainment';
  dangerLevel: 'low' | 'medium' | 'high';
}

export interface MissionNote {
  id: string;
  title: string;
  content: string;
  category: 'tactical' | 'intel' | 'reminder';
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
  completed: boolean;
}
