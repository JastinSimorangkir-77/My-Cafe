export type WorldEventType = 'none' | 'hujan' | 'mati_listrik' | 'food_critic' | 'jam_sibuk';

export interface DialogueChoice {
  label: string;
  ratingDelta: number;
  tipBonus: number;
  relationDelta: number;
  reply: string;
}

export interface DialogueNode {
  id: string;
  speaker: string;
  role: string;
  text: string;
  choices: DialogueChoice[];
}

export interface StoryBeatDef {
  level: number;
  title: string;
  speaker: string;
  text: string;
  bonusMoney: number;
}

export const STORY_BEATS: StoryBeatDef[] = [
  {
    level: 3,
    title: 'Babak 1: Langkah Pertama',
    speaker: 'Pak Raka',
    text: '“Wah, makin ramai saja! Kamu sekarang sudah bisa merekrut Kasir dan Waiter. Jangan kerja sendirian terus, ya.”',
    bonusMoney: 150,
  },
  {
    level: 6,
    title: 'Babak 2: Nama Mulai Dikenal',
    speaker: 'Mba Nadia (Pelanggan Tetap)',
    text: '“Teman-teman kantorku semua membicarakan kopimu. Rasanya hangat, bikin rindu rumah.”',
    bonusMoney: 250,
  },
  {
    level: 8,
    title: 'Babak 3: Peluang Drive-Thru',
    speaker: 'Pak Raka',
    text: '“Jalur samping kafe ini pas sekali untuk jendela Drive-Thru! Tabung $2.500 untuk ekspansi besar berikutnya.”',
    bonusMoney: 350,
  },
  {
    level: 10,
    title: 'Babak 4: Kebangkitan',
    speaker: 'Pak Hendra (Mantan Atasan)',
    text: '“Dulu aku ragu kamu bisa bangkit setelah PHK. Ternyata kafe kecil ini jauh lebih hidup daripada kantor lama kita.”',
    bonusMoney: 500,
  },
  {
    level: 15,
    title: 'Babak 5: Legenda Sudut Kota',
    speaker: 'Pak Raka',
    text: '“Dari ruko kosong penuh debu jadi tempat favorit satu kota. Aku bangga sekali padamu, Nak.”',
    bonusMoney: 1000,
  },
];

export const REGULAR_DIALOGUES: DialogueNode[] = [
  {
    id: 'nadia-1',
    speaker: 'Nadia',
    role: 'Pelanggan Tetap • Desainer',
    text: '“Kafe ini makin nyaman! Menurutmu menu apa yang paling cocok buat begadang ngerjain revisi?”',
    choices: [
      {
        label: '“Espresso dobel, biar langsung fokus!”',
        ratingDelta: 0.08,
        tipBonus: 3,
        relationDelta: 15,
        reply: '“Mantap! Pas banget buat deadline malam ini!”',
      },
      {
        label: '“Americano hangat, lebih ramah di lambung.”',
        ratingDelta: 0.1,
        tipBonus: 4,
        relationDelta: 20,
        reply: '“Wah perhatian banget, aku suka di sini!”',
      },
      {
        label: '“Apa saja, yang penting bayar tepat waktu.”',
        ratingDelta: -0.1,
        tipBonus: 0,
        relationDelta: -10,
        reply: '“Haha… agak kaku ya hari ini.”',
      },
    ],
  },
  {
    id: 'bima-1',
    speaker: 'Bima',
    role: 'Pelanggan Tetap • Montir Bengkel',
    text: '“Baru beres servis motor di bengkel seberang. Aromanya kecium sampai luar!”',
    choices: [
      {
        label: '“Silakan duduk santai dulu, Bang Bima.”',
        ratingDelta: 0.08,
        tipBonus: 2.5,
        relationDelta: 15,
        reply: '“Makasih banyak! Langganan terus nih.”',
      },
      {
        label: '“Mau sekalian Croissant hangat?”',
        ratingDelta: 0.06,
        tipBonus: 3.5,
        relationDelta: 12,
        reply: '“Boleh banget, pas banget buat ganjel perut!”',
      },
    ],
  },
  {
    id: 'critic-1',
    speaker: 'Chef Arya',
    role: 'Kritikus Kuliner (Food Critic)',
    text: '“Saya menilai konsistensi crema, suasana ruang, dan keramahan Anda. Ceritakan filosofi kafe ini.”',
    choices: [
      {
        label: '“Setiap cangkir adalah kesempatan baru dari nol.”',
        ratingDelta: 0.25,
        tipBonus: 12,
        relationDelta: 30,
        reply: '“Jujur dan hangat. Ulasan terbaik saya bulan ini!”',
      },
      {
        label: '“Kami fokus cepat dan murah saja.”',
        ratingDelta: 0.02,
        tipBonus: 2,
        relationDelta: 5,
        reply: '“Cukup baik untuk kafe lingkungan.”',
      },
    ],
  },
];

export interface ActiveWorldEvent {
  type: WorldEventType;
  label: string;
  warningSec: number;
  activeSec: number;
  inWarning: boolean;
}

const EVENT_LABELS: Record<Exclude<WorldEventType, 'none'>, string> = {
  hujan: 'Hujan Deras',
  mati_listrik: 'Mati Listrik',
  food_critic: 'Food Critic Datang!',
  jam_sibuk: 'Jam Sibuk Dadakan',
};

export interface StoryEventCallbacks {
  onWarning: (label: string, sec: number) => void;
  onEventStart: (type: Exclude<WorldEventType, 'none'>, label: string) => void;
  onEventEnd: (type: Exclude<WorldEventType, 'none'>) => void;
}

export class StoryEventSystem {
  private readonly callbacks: StoryEventCallbacks;
  private readonly seenBeats = new Set<number>();
  private readonly relations = new Map<string, number>();

  private cooldownSec = 75;
  private current: ActiveWorldEvent | null = null;

  constructor(callbacks: StoryEventCallbacks) {
    this.callbacks = callbacks;
  }

  public getCurrentEvent(): WorldEventType {
    if (!this.current || this.current.inWarning) return 'none';
    return this.current.type;
  }

  public getRelation(name: string): number {
    return this.relations.get(name) ?? 0;
  }

  public addRelation(name: string, delta: number): number {
    const next = Math.max(0, Math.min(100, this.getRelation(name) + delta));
    this.relations.set(name, next);
    return next;
  }

  public checkStoryBeat(level: number): StoryBeatDef | null {
    const beat = STORY_BEATS.find((b) => b.level === level && !this.seenBeats.has(b.level));
    if (!beat) return null;
    this.seenBeats.add(beat.level);
    return beat;
  }

  public triggerSpecificEvent(type: Exclude<WorldEventType, 'none'>): void {
    const label = EVENT_LABELS[type];
    this.current = {
      type,
      label,
      warningSec: 6.0,
      activeSec: type === 'hujan' ? 40 : type === 'mati_listrik' ? 24 : 35,
      inWarning: true,
    };
    this.callbacks.onWarning(label, 6);
  }

  public update(dt: number, cafeOpen: boolean): void {
    if (!cafeOpen) return;

    if (this.current) {
      if (this.current.inWarning) {
        this.current.warningSec -= dt;
        if (this.current.warningSec <= 0) {
          this.current.inWarning = false;
          if (this.current.type !== 'none') {
            this.callbacks.onEventStart(this.current.type, this.current.label);
          }
        }
      } else {
        this.current.activeSec -= dt;
        if (this.current.activeSec <= 0) {
          const endedType = this.current.type;
          this.current = null;
          this.cooldownSec = 85 + Math.random() * 45;
          if (endedType !== 'none') {
            this.callbacks.onEventEnd(endedType);
          }
        }
      }
      return;
    }

    this.cooldownSec -= dt;
    if (this.cooldownSec <= 0) {
      const pool: Array<Exclude<WorldEventType, 'none'>> = [
        'hujan',
        'jam_sibuk',
        'food_critic',
        'mati_listrik',
      ];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      this.triggerSpecificEvent(pick);
    }
  }
}
