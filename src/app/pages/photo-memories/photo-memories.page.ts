import { Component, OnDestroy, OnInit } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';

type Category = 'people' | 'places' | 'objects';

interface RawCard {
  id?: string;
  label?: string;
  name?: string;
  image?: string;
  photo?: string;
  photoUrl?: string;
  imagePath?: string;
  audio?: string;
  audioUrl?: string;
  audioPath?: string;
  category?: string;
  createdAt?: number | string;
}

interface UnifiedCard {
  id: string;
  label: string;
  image: string;
  audio?: string;
  category: Category;
  createdAt?: number;
  _originKey: 'peopleCards' | 'placesCards' | 'objectsCards';
}

@Component({
  selector: 'app-photo-memories',
  templateUrl: './photo-memories.page.html',
  styleUrls: ['./photo-memories.page.scss'],
  standalone: false
})
export class PhotoMemoriesPage implements OnInit, OnDestroy {
  isPatientMode = false;

  cards: UnifiedCard[] = [];
  idx = -1;

  // Audio/timeline
  private audio?: HTMLAudioElement;
  isPlaying = false;
  duration = 0;  // seconds
  current  = 0;  // seconds

  private onPatientModeChange = (e?: any) => {
    const v = e?.detail ?? localStorage.getItem('patientMode');
    this.isPatientMode = (v === true || v === 'true');
  };

  constructor(
    private alertCtrl: AlertController,
    private toastCtrl: ToastController
  ) {}

  ngOnInit(): void {
    this.isPatientMode = localStorage.getItem('patientMode') === 'true';
    this.loadAll();
    if (this.cards.length > 0) this.idx = 0;

    // React to Patient Mode changes app-wide
    window.addEventListener('patientMode-changed', this.onPatientModeChange as any);
    window.addEventListener('storage', (ev: StorageEvent) => {
      if (ev.key === 'patientMode') this.onPatientModeChange();
    });
  }

  ionViewWillEnter(): void {
    // Refresh patient mode and data each time we enter
    this.isPatientMode = localStorage.getItem('patientMode') === 'true';
    const prev = this.currentCard?.id;
    this.loadAll();
    if (this.cards.length === 0) { this.idx = -1; this.stopAudio(); return; }
    const keep = prev ? this.cards.findIndex(c => c.id === prev) : -1;
    this.idx = keep >= 0 ? keep : Math.min(Math.max(this.idx, 0), this.cards.length - 1);
  }

  ngOnDestroy(): void {
    this.stopAudio();
    window.removeEventListener('patientMode-changed', this.onPatientModeChange as any);
  }

  // ===== Derived =====
  get hasCard(): boolean { return this.idx >= 0 && this.idx < this.cards.length; }
  get currentCard(): UnifiedCard | null { return this.hasCard ? this.cards[this.idx] : null; }

  imgSrc(card: UnifiedCard | null): string {
    return card?.image || 'assets/img/placeholder.png';
  }

  // ===== Load & normalize (People + Places + Objects) =====
  private loadAll() {
    const people  = this.readKey('peopleCards',  'people');
    const places  = this.readKey('placesCards',  'places');
    const objects = this.readKey('objectsCards', 'objects');
    const all = [...people, ...places, ...objects];

    // Newest first if createdAt present
    all.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    this.cards = all;
  }

  private readKey(key: 'peopleCards' | 'placesCards' | 'objectsCards', cat: Category): UnifiedCard[] {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw) as RawCard[];
      return arr
        .map((c, i) => this.normalize(c, cat, key, i))
        .filter((x): x is UnifiedCard => !!x && !!x.label && !!x.image);
    } catch {
      return [];
    }
  }

  private normalize(
    c: RawCard,
    category: Category,
    origin: UnifiedCard['_originKey'],
    i: number
  ): UnifiedCard | null {
    const id    = (c.id || `${origin}-${i}-${Date.now()}`).toString();
    const label = (c.label || c.name || '').toString().trim();
    const image = (c.image || c.photo || c.photoUrl || c.imagePath || '').toString().trim();
    const audio = (c.audio || c.audioUrl || c.audioPath || '').toString().trim();
    if (!label || !image) return null;

    let createdAt: number | undefined;
    if (c.createdAt) {
      const n = typeof c.createdAt === 'string' ? Date.parse(c.createdAt) : c.createdAt;
      if (!Number.isNaN(n)) createdAt = typeof n === 'number' ? n : undefined;
    }
    return { id, label, image, audio: audio || undefined, category, createdAt, _originKey: origin };
  }

  // ===== Navigation =====
  prev() {
    if (!this.hasCard) return;
    this.stopAudio();
    this.idx = (this.idx - 1 + this.cards.length) % this.cards.length;
  }

  next() {
    if (!this.hasCard) return;
    this.stopAudio();
    this.idx = (this.idx + 1) % this.cards.length;
  }

  // ===== Audio + timeline (matches People) =====
  async togglePlay() {
    const card = this.currentCard;
    if (!card?.audio) { await this.toast('No audio for this memory', 'warning'); return; }

    // Recreate audio when switching cards
    if (!this.audio || this.audio.src !== card.audio) {
      this.stopAudio();
      this.audio = new Audio(card.audio);
      this.audio.preload = 'metadata';
      this.audio.addEventListener('loadedmetadata', () => {
        this.duration = this.audio?.duration ?? 0;
      });
      this.audio.addEventListener('timeupdate', () => {
        this.current = this.audio?.currentTime ?? 0;
      });
      this.audio.addEventListener('ended', () => {
        this.isPlaying = false;
        this.current = 0;
      });
    }

    if (this.isPlaying) {
      this.audio.pause();
      this.isPlaying = false;
    } else {
      try {
        await this.audio.play();
        this.isPlaying = true;
      } catch {
        this.isPlaying = false;
        await this.toast('Unable to play audio', 'danger');
      }
    }
  }

  onSeek(ev: CustomEvent) {
    if (!this.audio) return;
    const val = Number((ev as any).detail?.value || 0);
    this.audio.currentTime = val;
    this.current = val;
  }

  private stopAudio() {
    if (this.audio) {
      try { this.audio.pause(); } catch {}
      try { this.audio.src = ''; } catch {}
      this.audio = undefined;
    }
    this.isPlaying = false;
    this.duration = 0;
    this.current = 0;
  }

  // ===== Delete (overlay ×, hidden in Patient Mode) =====
  async deleteCurrent() {
    if (this.isPatientMode || !this.currentCard) return;

    const alert = await this.alertCtrl.create({
      header: 'Delete Memory',
      message: `Remove "${this.currentCard.label}" from its category?`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive', handler: () => this.performDelete() }
      ]
    });
    await alert.present();
  }

  private async performDelete() {
    const card = this.currentCard;
    if (!card) return;

    const raw = localStorage.getItem(card._originKey);
    if (!raw) return;

    try {
      const arr = JSON.parse(raw) as RawCard[];
      const i = arr.findIndex(x =>
        (x.id && x.id === card.id) ||
        ((x.label || x.name) === card.label &&
         (x.image || x.photo || x.photoUrl || x.imagePath) === card.image)
      );
      if (i >= 0) {
        arr.splice(i, 1);
        localStorage.setItem(card._originKey, JSON.stringify(arr));
      }

      // Update in-memory list/index
      this.cards.splice(this.idx, 1);
      if (this.cards.length === 0) {
        this.idx = -1;
        this.stopAudio();
      } else if (this.idx >= this.cards.length) {
        this.idx = 0;
      }

      await this.toast('Memory deleted', 'success');
    } catch {
      await this.toast('Delete failed', 'danger');
    }
  }

  // ===== Toast helper =====
  private async toast(message: string, color: 'success' | 'warning' | 'danger' | 'primary' = 'primary') {
    const t = await this.toastCtrl.create({
      message,
      color,
      duration: 1700,
      position: 'bottom'
    });
    await t.present();
  }
}
