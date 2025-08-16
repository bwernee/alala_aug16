import { Component, ViewChild, ElementRef, ChangeDetectorRef } from '@angular/core';
import { Platform, ModalController, NavController } from '@ionic/angular';
import { MediaService } from '../services/media.service';

@Component({
  selector: 'app-add-flashcard',
  templateUrl: './add-flashcard.page.html',
  styleUrls: ['./add-flashcard.page.scss'],
  standalone: false,
})
export class AddFlashcardPage {
  name = '';
  image: string | null = null;
  audio: string | null = null;
  category: 'people' | 'objects' | 'places' = 'people';

  isRecording = false;
  recordingTime = '00:00';
  private recordingInterval: any;
  private recordingStartTime = 0;

  isPlaying = false;
  currentTime = 0;
  audioDuration: number = 0;

  isSaving = false;

  @ViewChild('audioPlayer', { static: false }) audioPlayer!: ElementRef<HTMLAudioElement>;

  constructor(
    private platform: Platform,
    private modalCtrl: ModalController,
    private nav: NavController,
    public mediaService: MediaService,
    private cdr: ChangeDetectorRef
  ) {}

  /* ---------- modal ---------- */
  // Add this to AddFlashcardPage
// AddFlashcardPage
private async safeDismiss(result?: any): Promise<void> {
  try {
    const top = await this.modalCtrl.getTop();
    if (top) {
      await top.dismiss(result);
    } else {
      this.nav.back();
    }
  } catch {
    this.nav.back();
  }
}

// ✅ allow passing a result
public closeModal(result?: any): Promise<void> {
  return this.safeDismiss(result);
}



  /* ---------- image ---------- */
  async takePhoto() {
    try { this.image = await this.mediaService.takePhoto(); }
    catch (e) { console.error(e); alert('Failed to take a photo.'); }
  }
  async selectImage() {
    try { this.image = await this.mediaService.chooseFromGallery(); }
    catch (e) { console.error(e); alert('Failed to select image.'); }
  }

  /* ---------- audio: file ---------- */
  async selectAudio() {
    try {
      const asset = await this.mediaService.pickAudioFile();
      this.audio = asset.url;
      await this.updateAccurateDuration(this.audio);   // <— sets this.audioDuration precisely
    } catch (err) {
      console.error('Audio selection failed', err);
      alert('Audio selection failed or was cancelled.');
    }
  }

  /* ---------- audio: record ---------- */
  async recordAudio() {
    if (this.isRecording) {
      try {
        clearInterval(this.recordingInterval);
        const stopAt = Date.now();
        const url = await this.mediaService.stopRecording();

        this.isRecording = false;
        this.recordingTime = '00:00';
        this.audio = url;

        const measured = (stopAt - this.recordingStartTime) / 1000;
        await this.updateAccurateDuration(this.audio, measured); // <— sets this.audioDuration
      } catch (e) {
        // ...unchanged...
      }
      return;
    }
    // start branch unchanged except we start timer AFTER recordAudio resolves
    try {
      await this.mediaService.recordAudio(); // waits until it actually starts
      this.isRecording = true;
      this.recordingStartTime = Date.now();
      // reset UI...
      this.recordingInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - this.recordingStartTime) / 1000);
        const mm = Math.floor(elapsed / 60).toString().padStart(2, '0');
        const ss = (elapsed % 60).toString().padStart(2, '0');
        this.recordingTime = `${mm}:${ss}`;
      }, 250);
    } catch (e) {
      // ...unchanged...
    }
  }

  startNewRecording() {
    this.audio = null;
    this.isPlaying = false;
    this.currentTime = 0;
    this.audioDuration = 0;
    this.recordAudio();
  }

  /* ---------- player ---------- */
  togglePlayback() {
    if (!this.audioPlayer) return;
    const el = this.audioPlayer.nativeElement;
    if (this.isPlaying) {
      el.pause();
      this.isPlaying = false;
    } else {
      el.play().then(() => this.isPlaying = true).catch(err => {
        console.error('Audio play failed:', err);
        this.isPlaying = false;
      });
    }
  }
  seekAudio(ev: any) {
    if (!this.audioPlayer) return;
    const t = Number(ev.detail.value ?? 0);
    if (isFinite(t)) this.audioPlayer.nativeElement.currentTime = t;
  }
  onAudioLoaded() {
    // we rely on accurate decoder-based duration; keep this as soft fallback only
    const d = this.audioPlayer?.nativeElement?.duration ?? 0;
    if (isFinite(d) && d > 0) { this.audioDuration = d; this.cdr.markForCheck(); }
  }
  onTimeUpdate() {
    if (this.audioPlayer) {
      const t = this.audioPlayer.nativeElement.currentTime;
      this.currentTime = isFinite(t) ? t : 0;
    }
  }
  onAudioEnded() {
    this.isPlaying = false;
    this.currentTime = 0;
    if (this.audioPlayer) this.audioPlayer.nativeElement.currentTime = 0;
  }
  onAudioPause() { this.isPlaying = false; }
  onAudioPlay()  { this.isPlaying = true;  }
  removeAudio() {
    this.audio = null;
    this.isPlaying = false;
    this.currentTime = 0;
    this.audioDuration = 0;
  }
  formatTime(n: number) {
    if (!isFinite(n) || isNaN(n) || n < 0) return '00:00';
    const m = Math.floor(n / 60);
    const s = Math.floor(n % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  /* ---------- accurate duration (no muting) ---------- */
  private async updateAccurateDuration(url: string, measuredSeconds?: number) {
    // WebAudio decode preferred
    const decoded = await this.tryDecodeDuration(url);
    if (decoded && isFinite(decoded) && decoded > 0) {
      this.audioDuration = decoded;
    } else {
      // fallback WITHOUT touching the live player
      const meta = await this.computeDetachedDuration(url);
      this.audioDuration = meta ?? 0;
    }
    if (measuredSeconds && isFinite(this.audioDuration)) {
      if (measuredSeconds - this.audioDuration > 0.25) {
        this.audioDuration = Math.max(this.audioDuration, measuredSeconds);
      }
    }
  }
  
  private async tryDecodeDuration(url: string): Promise<number | null> {
    try {
      const res = await fetch(url);
      const buf = await res.arrayBuffer();
      const AC: any = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      const decode = (data: ArrayBuffer) =>
        new Promise<AudioBuffer>((resolve, reject) => {
          const ret = (ctx as any).decodeAudioData(
            data,
            (b: AudioBuffer) => resolve(b),
            (e: any) => reject(e)
          );
          if (ret && typeof (ret as Promise<AudioBuffer>).then === 'function') {
            (ret as Promise<AudioBuffer>).then(resolve).catch(reject);
          }
        });
      const audioBuffer = await decode(buf);
      const dur = audioBuffer?.duration ?? 0;
      try { ctx.close(); } catch {}
      return dur && isFinite(dur) ? dur : null;
    } catch {
      return null;
    }
  }

  // Get duration without touching the live <audio> element (prevents 00:01 mute)
  private async computeDetachedDuration(url: string): Promise<number | null> {
    return new Promise<number | null>((resolve) => {
      const el = new Audio();
      el.preload = 'metadata';
      el.src = url;

      const cleanup = () => { el.src = ''; };

      el.onloadedmetadata = () => {
        if (isFinite(el.duration) && el.duration > 0) {
          const d = el.duration; cleanup(); resolve(d);
        } else {
          // last resort: force-seek on the detached element only
          el.onseeked = () => {
            const d = isFinite(el.duration) ? el.duration : 0;
            cleanup(); resolve(d || null);
          };
          try { el.currentTime = 1e6; }
          catch { cleanup(); resolve(null); }
        }
      };
      el.onerror = () => { cleanup(); resolve(null); };
    });
  }

  /* ---------- save ---------- */
  async saveFlashcard() {
    if (this.isSaving) return;
    if (!this.name || !this.image) {
      alert('Please enter a name and select a photo.');
      return;
    }
    this.isSaving = true;

    const newCard = {
      label: this.name,
      image: this.image,
      audio: this.audio || null,
      duration: this.audio ? this.audioDuration : 0   // <— store precise duration
    };

    const storageKey = `${this.category}Cards`;
    try {
      const existing = JSON.parse(localStorage.getItem(storageKey) || '[]');
      existing.push(newCard);
      localStorage.setItem(storageKey, JSON.stringify(existing));
      await this.closeModal({ card: newCard, category: this.category });
    } catch (e: any) {
      // ...unchanged...
    } finally {
      this.isSaving = false;
    }
  }
}