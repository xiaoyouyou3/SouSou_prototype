import type { LucideIcon } from 'lucide-react';
import {
  Smile,
  Flame,
  Frown,
  Sparkles,
  AlertTriangle,
  Skull,
  Heart,
  Piano,
  Guitar,
  HelpCircle,
  Clock3,
  Clock,
  User,
  Users,
  Users2,
  BrainCircuit,
  Bot,
} from 'lucide-react';

export type Option = {
  value: string;
  label: string;
  Icon: LucideIcon;
};

export const moods: Option[] = [
  { value: 'joy', label: '喜び', Icon: Smile },
  { value: 'anger', label: '怒り', Icon: Flame },
  { value: 'sadness', label: '悲しみ', Icon: Frown },
  { value: 'surprise', label: '驚き', Icon: Sparkles },
  { value: 'fear', label: '恐れ', Icon: AlertTriangle },
  { value: 'disgust', label: '嫌悪', Icon: Skull },
  { value: 'love', label: '愛情', Icon: Heart },
];

export const genres: Option[] = [
  { value: 'classical', label: 'クラシック', Icon: Piano },
  { value: 'jazz', label: 'ジャズ', Icon: Guitar },
  { value: 'pops', label: 'ポップス', Icon: Sparkles },
  { value: 'omakase', label: 'おまかせ', Icon: HelpCircle },
];

export const durations: Option[] = [
  { value: '25-35', label: '短め', Icon: Clock3 },
  { value: '80-100', label: '長め', Icon: Clock },
];

export const generatorTypes: Option[] = [
  { value: 'emopia-lakh', label: '感情学習AI (EMOPIA/LakhMIDI)', Icon: Heart },
  { value: 'multi-emotion', label: '感情特化AI (EMOPIA/PMEMO)', Icon: Sparkles },
  { value: 'pmemo-lakh', label: '演奏表現AI (PMEMO/LakhMIDI)', Icon: Piano },
  { value: 'standard', label: '楽譜生成AI', Icon: BrainCircuit },
  { value: 'beethoven', label: 'ベートーベンAI', Icon: Bot },
];

export const instrumentCounts: Option[] = [
  { value: '1', label: '1', Icon: User },
  { value: '2', label: '2', Icon: Users2 },
  { value: '3', label: '3', Icon: Users },
];
