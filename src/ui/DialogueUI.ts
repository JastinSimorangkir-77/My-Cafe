import type { DialogueChoice, DialogueNode, StoryBeatDef } from '../core/StoryEventSystem';

export interface DialogueUiCallbacks {
  onChoose: (node: DialogueNode, choice: DialogueChoice) => void;
  onClose: () => void;
  onUiSound: () => void;
}

/**
 * UI branching dialogue (2–3 pilihan) untuk pelanggan tetap, kritikus,
 * warga kota, serta story beat Pak Raka di Lv 3, 6, 8, 10, 15.
 */
export class DialogueUI {
  private readonly modalEl = document.getElementById('modal-dialogue')!;
  private readonly roleEl = document.getElementById('dialogue-role')!;
  private readonly speakerEl = document.getElementById('dialogue-speaker')!;
  private readonly textEl = document.getElementById('dialogue-text')!;
  private readonly choicesEl = document.getElementById('dialogue-choices')!;
  private readonly replyEl = document.getElementById('dialogue-reply')!;
  private readonly closeBtn = document.getElementById('btn-dialogue-close')!;

  private readonly callbacks: DialogueUiCallbacks;
  private visible = false;

  constructor(callbacks: DialogueUiCallbacks) {
    this.callbacks = callbacks;
    this.closeBtn.addEventListener('click', () => {
      this.callbacks.onUiSound();
      this.close();
      this.callbacks.onClose();
    });
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public openDialogue(node: DialogueNode): void {
    this.visible = true;
    this.roleEl.textContent = node.role;
    this.speakerEl.textContent = node.speaker;
    this.textEl.textContent = node.text;
    this.replyEl.classList.add('hidden');
    this.replyEl.textContent = '';
    this.closeBtn.classList.add('hidden');
    this.choicesEl.innerHTML = '';

    node.choices.forEach((choice) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-secondary dialogue-choice-btn';
      btn.textContent = choice.label;
      btn.addEventListener('click', () => {
        this.callbacks.onUiSound();
        this.choicesEl.innerHTML = '';
        this.replyEl.textContent = choice.reply;
        this.replyEl.classList.remove('hidden');
        this.closeBtn.classList.remove('hidden');
        this.callbacks.onChoose(node, choice);
      });
      this.choicesEl.appendChild(btn);
    });

    this.modalEl.classList.remove('hidden');
  }

  public openStoryBeat(beat: StoryBeatDef): void {
    this.visible = true;
    this.roleEl.textContent = `STORY BEAT • LV ${beat.level}`;
    this.speakerEl.textContent = `${beat.title} — ${beat.speaker}`;
    this.textEl.textContent = beat.text;
    this.choicesEl.innerHTML = '';
    this.replyEl.textContent = `Bonus cerita: +$${beat.bonusMoney}`;
    this.replyEl.classList.remove('hidden');
    this.closeBtn.classList.remove('hidden');
    this.modalEl.classList.remove('hidden');
  }

  public close(): void {
    this.visible = false;
    this.modalEl.classList.add('hidden');
  }
}
