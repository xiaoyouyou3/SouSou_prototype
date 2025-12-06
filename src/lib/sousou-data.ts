import type { LucideIcon } from 'lucide-react';
import {
  Smile,
  Frown,
  Zap,
  Cloud,
  Sunrise,
  Moon,
  Heart,
  BrainCircuit,
  Rocket,
  Guitar,
  Piano,
  Drum,
  Waves,
  Sparkles,
  Leaf,
  Castle,
  Clock3,
  Clock,
  Bot,
  Turtle,
  Rabbit,
  Wind,
  User,
  Users,
  Users2,
} from 'lucide-react';

export type Option = {
  value: string;
  label: string;
  Icon: LucideIcon;
};

export const moods: Option[] = [
  { value: 'happy', label: 'ハッピー', Icon: Smile },
  { value: 'sad', label: '悲しい', Icon: Frown },
  { value: 'energetic', label: 'エネルギッシュ', Icon: Zap },
  { value: 'calm', label: '穏やか', Icon: Cloud },
  { value: 'romantic', label: 'ロマンチック', Icon: Heart },
  { value: 'epic', label: '壮大', Icon: Castle },
  { value: 'mysterious', label: 'ミステリアス', Icon: Moon },
  { value: 'uplifting', label: '高揚感', Icon: Sunrise },
];

export const genres: Option[] = [
  { value: 'pop', label: 'ポップ', Icon: Sparkles },
  { value: 'classical', label: 'クラシック', Icon: Piano },
  { value: 'jazz', label: 'ジャズ', Icon: Guitar },
  { value: 'rock', label: 'ロック', Icon: Drum },
  { value: 'electronic', label: 'エレクトロニック', Icon: BrainCircuit },
  { value: 'ambient', label: 'アンビエント', Icon: Waves },
  { value: 'lo-fi', label: 'ローファイ', Icon: Leaf },
  { value: 'sci-fi', label: 'SF', Icon: Rocket },
];

export const durations: Option[] = [
    { value: '15-30', label: '15秒～30秒', Icon: Clock3 },
    { value: '30-60', label: '30秒～1分', Icon: Clock },
];

export const tempos: Option[] = [
  { value: 'slow', label: 'ゆっくり', Icon: Turtle },
  { value: 'normal', label: '普通', Icon: Rabbit },
  { value: 'fast', label: '早い', Icon: Wind },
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
